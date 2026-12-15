# Dokumentasi Solution Repository - JalanHalus (Dry-Run Juri)

## Ringkasan

Repositori ini merupakan implementasi solusi lengkap Modul 1 (JalanHalus) untuk keperluan pengujian Proof of Concept (PoC) dan dry-run tim juri pada lingkungan AWS Academy Learner Lab. Seluruh bagian `TODO:` telah dilengkapi dan seluruh 3 kesalahan konfigurasi telah diperbaiki sehingga sistem siap di-deploy melalui GitHub Actions.

## Prasyarat

1. Akun AWS Academy Learner Lab dalam status aktif pada region `us-east-1`.
2. Akun GitHub dengan akses pembuatan repositori privat.
3. Git terpasang pada perangkat lokal.
4. OpenTofu (`tofu`) atau Terraform (`terraform`) versi 1.6 atau lebih baru untuk proses penghapusan resource (`destroy`) pasca pengujian.

## Struktur Direktori

| Direktori / Berkas | Deskripsi |
| :--- | :--- |
| `.github/workflows/deploy.yml` | Pipeline GitHub Actions 4 job (`validate`, `build_push`, `deploy_infra`, `smoke_test`) |
| `backend/` | Layanan REST API berbasis Node.js 24 LTS, Express, `pg`, `multer`, dan `@aws-sdk/client-s3` beserta `Dockerfile` (`node:24-alpine`) |
| `frontend/` | Antarmuka web statis bergaya AWS Cloudscape Design System di atas Nginx (`nginx:1.27-alpine`) |
| `infra/` | 13 berkas konfigurasi Terraform datar untuk infrastruktur 3-tier menggunakan `LabRole` |

## Prosedur Uji Coba (Dry-Run)

### 1. Menyiapkan Sesi AWS Academy Learner Lab

1. Masuk ke kelas AWS Academy Learner Lab dan pilih **Start Lab**.
2. Tunggu hingga indikator **AWS** berwarna hijau solid.
3. Segarkan halaman browser AWS Academy (F5), pilih **AWS Details**, lalu pilih **Show** pada bagian **AWS CLI**.
4. Salin nilai `aws_access_key_id`, `aws_secret_access_key`, dan `aws_session_token`.

### 2. Membuat Bucket S3 Remote State Terraform

Buka **AWS CloudShell** pada AWS Management Console (pastikan region `us-east-1`), lalu jalankan perintah berikut:

```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
STUDENT_NAME="juripoc"
TF_STATE_BUCKET="jalanhalus-tfstate-${STUDENT_NAME}-${ACCOUNT_ID}"

aws s3api create-bucket \
  --bucket "$TF_STATE_BUCKET" \
  --region us-east-1

aws s3api put-bucket-versioning \
  --bucket "$TF_STATE_BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption \
  --bucket "$TF_STATE_BUCKET" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

aws s3api put-public-access-block \
  --bucket "$TF_STATE_BUCKET" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo "TF_STATE_BUCKET=$TF_STATE_BUCKET"
```

### 3. Mengonfigurasi Repositori GitHub dan Repository Secrets

Buat satu repositori GitHub privat kosong, lalu tambahkan 7 secret pada menu **Settings -> Secrets and variables -> Actions -> Repository secrets**:

| Nama Secret | Nilai |
| :--- | :--- |
| `AWS_ACCESS_KEY_ID` | Nilai `aws_access_key_id` dari AWS Details |
| `AWS_SECRET_ACCESS_KEY` | Nilai `aws_secret_access_key` dari AWS Details |
| `AWS_SESSION_TOKEN` | Nilai `aws_session_token` dari AWS Details |
| `AWS_REGION` | `us-east-1` |
| `TF_STATE_BUCKET` | Nama bucket state yang dihasilkan pada Langkah 2 |
| `DB_PASSWORD` | Password master RDS minimal 8 karakter (contoh: `JalanHalus2026`) |
| `STUDENT_NAME` | `juripoc` (konsisten dengan penamaan bucket) |

### 4. Menjalankan Deployment melalui GitHub Actions

Dorong isi direktori `solution-repo/` ke branch `main`:

```bash
git init -b main
git add .
git commit -m "Initial PoC JalanHalus solution"
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```

Pantau eksekusi pada tab **Actions** hingga keempat job (`validate`, `build_push`, `deploy_infra`, dan `smoke_test`) berstatus Success. Estimasi waktu pada deployment perdana adalah 8 sampai 12 menit, sedangkan deployment pembaruan berikutnya sekitar 3 sampai 4 menit.

### 5. Verifikasi Aplikasi dan Auto-Grader

1. Ambil DNS Name `jalanhalus-alb` melalui AWS Management Console (EC2 -> Load Balancers -> `jalanhalus-alb`).
2. Verifikasi endpoint health dengan `curl http://<alb-dns>/api/health` (harus mengembalikan HTTP `200`, `app_version: "1.1.0"`, `database: "connected"`, `storage: "connected"`).
3. Buka `http://<alb-dns>/` pada peramban web dan uji alur CRUD beserta unggah foto bukti ke S3 privat.
4. Jalankan `./grader/run_grader.sh juripoc` dari direktori induk proyek untuk memverifikasi skor otomatis `80/80`.

### 6. Pembersihan Resource Setelah Pengujian

Jalankan perintah berikut setelah pengujian selesai untuk menghentikan pemakaian kredit lab:

```bash
cd infra

export AWS_ACCESS_KEY_ID="<access-key>"
export AWS_SECRET_ACCESS_KEY="<secret-key>"
export AWS_SESSION_TOKEN="<session-token>"
export AWS_DEFAULT_REGION="us-east-1"

tofu init -reconfigure \
  -backend-config="bucket=<nama-tf-state-bucket>" \
  -backend-config="key=jalanhalus/terraform.tfstate" \
  -backend-config="region=us-east-1" \
  -backend-config="encrypt=true"

tofu destroy -auto-approve \
  -var="aws_region=us-east-1" \
  -var="student_name=juripoc" \
  -var="db_password=JalanHalus2026"
```

## Catatan Teknis Lingkungan AWS Academy

1. Pembatasan SCP S3: kebijakan SCP bawaan AWS Academy memblokir `s3:GetBucketObjectLockConfiguration` pada resource `aws_s3_bucket`. Bucket kosong `jalanhalus-photos-*` dibuat secara idempoten melalui AWS CLI di job `deploy_infra`, sedangkan seluruh konfigurasi keamanan dan lifecycle dikelola oleh Terraform di `infra/s3.tf`.
2. Kedaluwarsa sesi 4 jam: apabila terjadi error `explicit deny in a service control policy` atau `policy/voc-cancel-cred`, mulai ulang sesi Lab, segarkan halaman browser AWS Academy (F5), perbarui ketiga secret kredensial AWS di GitHub Repository Secrets, lalu jalankan ulang workflow.
3. Koneksi TLS RDS PostgreSQL 16: Amazon RDS PostgreSQL 16 menerapkan `rds.force_ssl = 1` secara default. Driver `pg` pada `backend/src/server.js` telah mengaktifkan opsi SSL sehingga koneksi terbentuk tanpa konfigurasi tambahan.
4. Akses HTTP pada peramban web: karena ALB hanya melayani HTTP port `80`, nonaktifkan sementara HTTPS-First Mode atau hapus cache HSTS untuk `elb.amazonaws.com` apabila peramban mengarahkan `http://` ke `https://`.
