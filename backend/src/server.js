const crypto = require("crypto");
const path = require("path");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { Pool } = require("pg");
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} = require("@aws-sdk/client-s3");

const APP_VERSION = "1.1.0";
const PORT = Number(process.env.PORT || 3000);
const AWS_REGION = process.env.AWS_REGION || "us-east-1";
const S3_BUCKET_NAME = process.env.S3_BUCKET_NAME || "";

const ALLOWED_SEVERITIES = new Set(["Ringan", "Sedang", "Berat"]);
const ALLOWED_STATUSES = new Set(["Baru", "Diproses", "Selesai"]);
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 10,
});

const s3Client = new S3Client({ region: AWS_REGION });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Format foto harus JPG, PNG, atau WEBP."));
    }
  },
});

const app = express();
app.use(cors());
app.use(express.json());

let dbInitialized = false;

async function ensureSchema() {
  if (dbInitialized) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      location VARCHAR(200) NOT NULL,
      severity VARCHAR(20) NOT NULL DEFAULT 'Sedang',
      description TEXT DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'Baru',
      photo_key VARCHAR(300),
      photo_content_type VARCHAR(100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  dbInitialized = true;
}

function getExtensionFromMime(mimeType, originalName) {
  if (mimeType === "image/jpeg") return ".jpg";
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/webp") return ".webp";
  return path.extname(originalName || "").toLowerCase() || ".bin";
}

function formatReport(row) {
  return {
    id: row.id,
    title: row.title,
    location: row.location,
    severity: row.severity,
    description: row.description,
    status: row.status,
    has_photo: Boolean(row.photo_key),
    photo_url: row.photo_key ? `/api/reports/${row.id}/photo` : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

app.get("/api/health", async (_req, res) => {
  const result = {
    status: "healthy",
    service: "jalanhalus-backend",
    app_version: APP_VERSION,
    database: "disconnected",
    storage: "disconnected",
    timestamp: new Date().toISOString(),
  };

  let allOk = true;

  try {
    await ensureSchema();
    await pool.query("SELECT 1");
    result.database = "connected";
  } catch (err) {
    allOk = false;
    result.database_error = err.message;
  }

  if (!S3_BUCKET_NAME) {
    allOk = false;
    result.storage_error = "S3_BUCKET_NAME belum dikonfigurasi";
  } else {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET_NAME }));
      result.storage = "connected";
    } catch (err) {
      allOk = false;
      result.storage_error = err.message;
    }
  }

  if (!allOk) {
    result.status = "degraded";
    return res.status(503).json(result);
  }

  return res.status(200).json(result);
});

app.get("/api/reports", async (req, res) => {
  try {
    await ensureSchema();
    const { status } = req.query;
    let queryText = "SELECT * FROM reports ORDER BY created_at DESC";
    const params = [];

    if (status && ALLOWED_STATUSES.has(String(status))) {
      queryText = "SELECT * FROM reports WHERE status = $1 ORDER BY created_at DESC";
      params.push(String(status));
    }

    const { rows } = await pool.query(queryText, params);
    return res.json({
      app_version: APP_VERSION,
      count: rows.length,
      data: rows.map(formatReport),
    });
  } catch (err) {
    console.error("Gagal mengambil daftar laporan:", err.message);
    return res.status(500).json({ error: "Gagal mengambil daftar laporan" });
  }
});

app.post("/api/reports", upload.single("photo"), async (req, res) => {
  try {
    await ensureSchema();
    const title = String(req.body.title || "").trim();
    const location = String(req.body.location || "").trim();
    const severity = String(req.body.severity || "Sedang").trim();
    const description = String(req.body.description || "").trim();

    if (!title || !location) {
      return res.status(400).json({ error: "Judul dan lokasi wajib diisi." });
    }

    if (!ALLOWED_SEVERITIES.has(severity)) {
      return res.status(400).json({ error: "Tingkat kerusakan harus Ringan, Sedang, atau Berat." });
    }

    let photoKey = null;
    let photoContentType = null;

    if (req.file) {
      if (!S3_BUCKET_NAME) {
        return res.status(500).json({ error: "S3_BUCKET_NAME belum dikonfigurasi." });
      }
      const ext = getExtensionFromMime(req.file.mimetype, req.file.originalname);
      photoKey = `reports/${Date.now()}-${crypto.randomUUID()}${ext}`;
      photoContentType = req.file.mimetype;

      await s3Client.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: photoKey,
          Body: req.file.buffer,
          ContentType: photoContentType,
        })
      );
    }

    const { rows } = await pool.query(
      `INSERT INTO reports (title, location, severity, description, status, photo_key, photo_content_type)
       VALUES ($1, $2, $3, $4, 'Baru', $5, $6)
       RETURNING *`,
      [title, location, severity, description, photoKey, photoContentType]
    );

    return res.status(201).json({
      message: "Laporan berhasil disimpan.",
      data: formatReport(rows[0]),
    });
  } catch (err) {
    console.error("Gagal menyimpan laporan:", err.message);
    return res.status(500).json({ error: "Gagal menyimpan laporan." });
  }
});

app.put("/api/reports/:id", async (req, res) => {
  try {
    await ensureSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID laporan tidak valid." });
    }

    const existing = await pool.query("SELECT * FROM reports WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }

    const current = existing.rows[0];
    const title = req.body.title !== undefined ? String(req.body.title).trim() : current.title;
    const location = req.body.location !== undefined ? String(req.body.location).trim() : current.location;
    const severity = req.body.severity !== undefined ? String(req.body.severity).trim() : current.severity;
    const description = req.body.description !== undefined ? String(req.body.description).trim() : current.description;
    const status = req.body.status !== undefined ? String(req.body.status).trim() : current.status;

    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ error: "Status harus Baru, Diproses, atau Selesai." });
    }
    if (!ALLOWED_SEVERITIES.has(severity)) {
      return res.status(400).json({ error: "Tingkat kerusakan harus Ringan, Sedang, atau Berat." });
    }

    const { rows } = await pool.query(
      `UPDATE reports
       SET title = $1, location = $2, severity = $3, description = $4, status = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [title, location, severity, description, status, id]
    );

    return res.json({
      message: "Laporan berhasil diperbarui.",
      data: formatReport(rows[0]),
    });
  } catch (err) {
    console.error("Gagal memperbarui laporan:", err.message);
    return res.status(500).json({ error: "Gagal memperbarui laporan." });
  }
});

app.delete("/api/reports/:id", async (req, res) => {
  try {
    await ensureSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID laporan tidak valid." });
    }

    const { rows } = await pool.query("DELETE FROM reports WHERE id = $1 RETURNING *", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }

    const deleted = rows[0];
    if (deleted.photo_key && S3_BUCKET_NAME) {
      try {
        await s3Client.send(
          new DeleteObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: deleted.photo_key,
          })
        );
      } catch (s3Err) {
        console.error("Gagal menghapus foto di S3:", s3Err.message);
      }
    }

    return res.status(200).json({ message: "Laporan berhasil dihapus.", id });
  } catch (err) {
    console.error("Gagal menghapus laporan:", err.message);
    return res.status(500).json({ error: "Gagal menghapus laporan." });
  }
});

app.get("/api/reports/:id/photo", async (req, res) => {
  try {
    await ensureSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID laporan tidak valid." });
    }

    const { rows } = await pool.query(
      "SELECT photo_key, photo_content_type FROM reports WHERE id = $1",
      [id]
    );
    if (rows.length === 0 || !rows[0].photo_key) {
      return res.status(404).json({ error: "Foto tidak ditemukan." });
    }

    const s3Response = await s3Client.send(
      new GetObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: rows[0].photo_key,
      })
    );

    res.setHeader("Content-Type", rows[0].photo_content_type || s3Response.ContentType || "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=300");
    s3Response.Body.pipe(res);
  } catch (err) {
    console.error("Gagal mengambil foto dari S3:", err.message);
    return res.status(500).json({ error: "Gagal mengambil foto." });
  }
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Kesalahan upload file: ${err.message}` });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(500).json({ error: "Terjadi kesalahan pada server." });
});

const server = app.listen(PORT, "0.0.0.0", async () => {
  console.log(`JalanHalus Backend v${APP_VERSION} berjalan pada port ${PORT}`);
  try {
    await ensureSchema();
    console.log("Skema database reports siap digunakan.");
  } catch (err) {
    console.error("Inisialisasi skema awal tertunda:", err.message);
  }
});

function shutdown() {
  console.log("Menerima sinyal berhenti, menutup server...");
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
