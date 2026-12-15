const statusApiEl = document.getElementById("statusApi");
const statusDbEl = document.getElementById("statusDb");
const statusS3El = document.getElementById("statusS3");
const statusVersionEl = document.getElementById("statusVersion");
const topbarVersionEl = document.getElementById("topbarVersion");
const healthUpdatedEl = document.getElementById("healthUpdated");
const refreshBtn = document.getElementById("refreshBtn");
const reportForm = document.getElementById("reportForm");
const resetBtn = document.getElementById("resetBtn");
const photoInput = document.getElementById("photoInput");
const photoFileName = document.getElementById("photoFileName");
const photoPreview = document.getElementById("photoPreview");
const formFeedback = document.getElementById("formFeedback");
const submitBtn = document.getElementById("submitBtn");
const reportsGrid = document.getElementById("reportsGrid");
const reportCount = document.getElementById("reportCount");
const filterButtons = document.querySelectorAll(".awsui-seg-btn");
const photoDialog = document.getElementById("photoDialog");
const dialogTitle = document.getElementById("dialogTitle");
const dialogImg = document.getElementById("dialogImg");
const closeDialogBtn = document.getElementById("closeDialogBtn");
const closeDialogFooterBtn = document.getElementById("closeDialogFooterBtn");

let currentFilter = "";

function setStatus(el, text, state) {
  el.textContent = text;
  el.className = `awsui-status awsui-status-${state}`;
}

function showFeedback(message, isError) {
  formFeedback.textContent = message;
  formFeedback.className = isError ? "awsui-alert awsui-alert-err" : "awsui-alert awsui-alert-ok";
}

function clearPhotoSelection() {
  photoFileName.textContent = "Belum ada file dipilih";
  photoPreview.classList.add("hidden");
  photoPreview.removeAttribute("src");
}

function formatDate(isoString) {
  if (!isoString) return "-";
  const dt = new Date(isoString);
  return dt.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function severityClass(severity) {
  if (severity === "Berat") return "awsui-badge awsui-badge-high";
  if (severity === "Sedang") return "awsui-badge awsui-badge-mid";
  return "awsui-badge awsui-badge-low";
}

function reportStatusClass(status) {
  if (status === "Selesai") return "awsui-report-status awsui-report-status-done";
  if (status === "Diproses") return "awsui-report-status awsui-report-status-progress";
  return "awsui-report-status awsui-report-status-new";
}

async function checkHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();

    setStatus(statusApiEl, res.ok ? "Aktif" : "Gangguan", res.ok ? "ok" : "err");
    setStatus(
      statusDbEl,
      data.database === "connected" ? "Terhubung" : "Terputus",
      data.database === "connected" ? "ok" : "err"
    );
    setStatus(
      statusS3El,
      data.storage === "connected" ? "Terhubung" : "Terputus",
      data.storage === "connected" ? "ok" : "err"
    );

    const ver = data.app_version ? `v${data.app_version}` : "-";
    statusVersionEl.textContent = ver;
    topbarVersionEl.textContent = ver;
    healthUpdatedEl.textContent = `Diperbarui: ${formatDate(data.timestamp || new Date().toISOString())}`;
  } catch (_err) {
    setStatus(statusApiEl, "Offline", "err");
    setStatus(statusDbEl, "Offline", "err");
    setStatus(statusS3El, "Offline", "err");
    statusVersionEl.textContent = "-";
    topbarVersionEl.textContent = "v-";
    healthUpdatedEl.textContent = "Gagal menghubungi /api/health";
  }
}

function openPhotoDialog(title, photoUrl) {
  dialogTitle.textContent = title;
  dialogImg.src = photoUrl;
  photoDialog.showModal();
}

function buildEmptyState(titleText, descText) {
  const empty = document.createElement("div");
  empty.className = "awsui-empty";

  const title = document.createElement("p");
  title.className = "awsui-empty-title";
  title.textContent = titleText;

  const desc = document.createElement("p");
  desc.className = "awsui-empty-desc";
  desc.textContent = descText;

  empty.appendChild(title);
  empty.appendChild(desc);
  return empty;
}

function buildReportCard(report) {
  const card = document.createElement("article");
  card.className = "awsui-card";

  if (report.has_photo && report.photo_url) {
    const photoBtn = document.createElement("button");
    photoBtn.type = "button";
    photoBtn.className = "awsui-card-photo-btn";
    photoBtn.title = "Klik untuk memperbesar foto";
    photoBtn.addEventListener("click", () => openPhotoDialog(report.title, report.photo_url));

    const img = document.createElement("img");
    img.className = "awsui-card-photo";
    img.src = report.photo_url;
    img.alt = `Foto bukti: ${report.title}`;
    img.loading = "lazy";
    photoBtn.appendChild(img);
    card.appendChild(photoBtn);
  } else {
    const emptyPhoto = document.createElement("div");
    emptyPhoto.className = "awsui-card-photo-empty";
    emptyPhoto.textContent = "Tidak ada foto bukti";
    card.appendChild(emptyPhoto);
  }

  const body = document.createElement("div");
  body.className = "awsui-card-body";

  const title = document.createElement("h3");
  title.className = "awsui-card-title";
  title.textContent = report.title;

  const loc = document.createElement("p");
  loc.className = "awsui-card-loc";
  loc.textContent = report.location;

  body.appendChild(title);
  body.appendChild(loc);

  if (report.description) {
    const desc = document.createElement("p");
    desc.className = "awsui-card-desc";
    desc.textContent = report.description;
    body.appendChild(desc);
  }

  const metaGrid = document.createElement("div");
  metaGrid.className = "awsui-card-meta-grid";

  const sevItem = document.createElement("div");
  sevItem.className = "awsui-card-meta-item";
  const sevLabel = document.createElement("span");
  sevLabel.className = "awsui-card-meta-label";
  sevLabel.textContent = "Tingkat kerusakan";
  const sevBadge = document.createElement("span");
  sevBadge.className = severityClass(report.severity);
  sevBadge.textContent = report.severity;
  sevItem.appendChild(sevLabel);
  sevItem.appendChild(sevBadge);

  const statusItem = document.createElement("div");
  statusItem.className = "awsui-card-meta-item";
  const statusLabel = document.createElement("span");
  statusLabel.className = "awsui-card-meta-label";
  statusLabel.textContent = "Status";
  const statusText = document.createElement("span");
  statusText.className = reportStatusClass(report.status);
  statusText.textContent = report.status;
  statusItem.appendChild(statusLabel);
  statusItem.appendChild(statusText);

  metaGrid.appendChild(sevItem);
  metaGrid.appendChild(statusItem);
  body.appendChild(metaGrid);

  const dateEl = document.createElement("p");
  dateEl.className = "awsui-card-date";
  dateEl.textContent = `Dilaporkan: ${formatDate(report.created_at)}`;
  body.appendChild(dateEl);

  const actions = document.createElement("div");
  actions.className = "awsui-card-actions";

  const statusSelect = document.createElement("select");
  statusSelect.className = "awsui-status-select";
  statusSelect.setAttribute("aria-label", `Ubah status laporan ${report.title}`);
  ["Baru", "Diproses", "Selesai"].forEach((optVal) => {
    const opt = document.createElement("option");
    opt.value = optVal;
    opt.textContent = optVal;
    if (optVal === report.status) opt.selected = true;
    statusSelect.appendChild(opt);
  });

  statusSelect.addEventListener("change", async () => {
    await updateReportStatus(report.id, statusSelect.value);
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "awsui-btn awsui-btn-normal awsui-btn-sm";
  deleteBtn.textContent = "Hapus";
  deleteBtn.addEventListener("click", async () => {
    await deleteReport(report.id);
  });

  actions.appendChild(statusSelect);
  actions.appendChild(deleteBtn);
  body.appendChild(actions);

  card.appendChild(body);
  return card;
}

async function loadReports() {
  try {
    const query = currentFilter ? `?status=${encodeURIComponent(currentFilter)}` : "";
    const res = await fetch(`/api/reports${query}`);
    if (!res.ok) throw new Error("Gagal memuat data dari server");
    const payload = await res.json();
    const list = payload.data || [];

    reportCount.textContent = `(${list.length})`;
    reportsGrid.replaceChildren();

    if (list.length === 0) {
      reportsGrid.appendChild(
        buildEmptyState("Belum ada laporan", "Tambahkan laporan baru melalui formulir atau ubah filter status.")
      );
      return;
    }

    list.forEach((item) => {
      reportsGrid.appendChild(buildReportCard(item));
    });
  } catch (err) {
    reportCount.textContent = "(0)";
    reportsGrid.replaceChildren();
    reportsGrid.appendChild(buildEmptyState("Gagal memuat laporan", err.message));
  }
}

async function updateReportStatus(id, newStatus) {
  try {
    const res = await fetch(`/api/reports/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) throw new Error("Gagal memperbarui status laporan");
    await loadReports();
  } catch (err) {
    showFeedback(err.message, true);
  }
}

async function deleteReport(id) {
  try {
    const res = await fetch(`/api/reports/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Gagal menghapus laporan");
    await loadReports();
  } catch (err) {
    showFeedback(err.message, true);
  }
}

photoInput.addEventListener("change", () => {
  const file = photoInput.files[0];
  if (!file) {
    clearPhotoSelection();
    return;
  }
  photoFileName.textContent = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    photoPreview.src = reader.result;
    photoPreview.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
});

resetBtn.addEventListener("click", () => {
  clearPhotoSelection();
  formFeedback.classList.add("hidden");
});

reportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formFeedback.classList.add("hidden");

  const title = document.getElementById("titleInput").value.trim();
  const district = document.getElementById("districtSelect").value.trim();
  const address = document.getElementById("addressInput").value.trim();
  const severity = document.getElementById("severitySelect").value;
  const description = document.getElementById("descriptionInput").value.trim();

  if (!title || !district || !address) {
    showFeedback("Judul laporan, kecamatan, dan alamat lokasi wajib diisi.", true);
    return;
  }

  const formData = new FormData();
  formData.append("title", title);
  formData.append("location", `Kec. ${district}, ${address}`);
  formData.append("severity", severity);
  formData.append("description", description);
  if (photoInput.files[0]) {
    formData.append("photo", photoInput.files[0]);
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Mengirim...";

  try {
    const res = await fetch("/api/reports", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Gagal menyimpan laporan");
    }
    reportForm.reset();
    clearPhotoSelection();
    showFeedback("Laporan berhasil dikirim dan tersimpan.", false);
    await loadReports();
  } catch (err) {
    showFeedback(err.message, true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Kirim laporan";
  }
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.status || "";
    loadReports();
  });
});

refreshBtn.addEventListener("click", () => {
  checkHealth();
  loadReports();
});

closeDialogBtn.addEventListener("click", () => photoDialog.close());
closeDialogFooterBtn.addEventListener("click", () => photoDialog.close());
photoDialog.addEventListener("click", (event) => {
  if (event.target === photoDialog) {
    photoDialog.close();
  }
});

checkHealth();
loadReports();
