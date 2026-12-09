<p align="center">
  <img src="public/assets/brand/logo-emblem.png" width="112" height="112" alt="Logo Posyandu Desa Alastengah">
</p>

<h1 align="center">MBG DataReader — Posyandu Desa Alastengah</h1>

Sistem informasi manajemen penerima manfaat program **Makan Bergizi Gratis (MBG)** dan portal verifikasi NIK publik untuk **Posyandu Desa Alastengah**, dibangun menggunakan **Go (Laravel for Go)** dan **Inertia v3 + React 19 + TypeScript + Tailwind CSS v4**.

Aplikasi ini dirancang untuk menangani ribuan data penerima manfaat secara cepat dan aman, meminimalkan kesalahan input kader di lapangan melalui validasi anatomi NIK real-time, serta menjaga privasi data kependudukan (PII) lintas dusun maupun pada pencarian publik.

---

## Fitur Utama

### 1. Portal Verifikasi Publik Ramah Privasi (`/`)
- Pencarian status kepesertaan berdasarkan **NIK 16 digit** dengan masking identitas otomatis di sisi server (nama disingkat, NIK dimask, data sensitif tidak pernah dikirim ke browser publik).
- Tampilan ringan, responsif mobile-first, tanpa auto-zoom pada perangkat iOS, lengkap dengan indikator status kepesertaan (*Terdaftar Aktif*, *Perlu Verifikasi*, atau *Belum Terdaftar*).

### 2. Siklus Hidup Penerima Manfaat 4 Tahap & Master Data Ibu
- **Transisi 1-arah terstruktur:** `Ibu Hamil → Ibu Menyusui → Batita → Balita` beserta kalkulasi usia otomatis dan pendeteksi kesiapan pindah kategori (*merah/kuning*).
- **Master Data Ibu:** Arsip permanen profil ibu dengan proteksi duplikasi berbasis NIK, pembaruan cascade otomatis ke data penerima aktif, serta visualisasi **Peta Relasi Keluarga (ERD interaktif)** untuk melihat keterhubungan ibu dengan kategori menyusui maupun anak di Batita/Balita.

### 3. Validasi Anatomi NIK Indonesia Real-Time
- Input NIK terformat `XXXX XXXX XXXX XXXX` yang mempertahankan posisi kursor saat mengedit angka di tengah.
- Dekode langsung kode wilayah Kemendagri (provinsi/kabupaten/kecamatan), ekstraksi tanggal lahir, serta verifikasi aturan jenis kelamin (`+40` pada tanggal lahir untuk perempuan) dengan pencocokan silang terhadap kolom Nama, Tanggal Lahir, dan Jenis Kelamin.

### 4. Kontrol Akses & Isolasi Wilayah (RBAC)
- **`super_admin`:** Akses penuh seluruh dusun, manajemen akun petugas, kolom dinamis, ekspor/impor, dan audit log.
- **`petugas_dusun`:** Terisolasi pada dusun masing-masing; deteksi duplikasi NIK lintas dusun tetap berjalan aman dengan masking nama warga dari dusun lain.
- **`developer` (Monitor-Only / Stealth):** Panel pemantauan sistem, log server, backup database terenkripsi AES-256 ZIP, mode Maintenance 503, dan notifikasi/perintah Telegram Bot.

### 5. Performa Skala Besar, Ekspor & Operasional
- **Optimasi Big Data:** 11 indeks komposit database, streaming ekspor menggunakan `ChunkByID`, hidrasi relasi per halaman (*page-scoped*), dan *batched upsert* untuk kolom dinamis.
- **Ekspor Presisi:**
  - **Template 04 Excel (`.xlsx`):** Native XML patching sehingga formula dinamis, gaya sel, dan struktur lembar asli tetap terjaga 100%.
  - **Laporan Lengkap Multi-Sheet (`.xlsx`)** & **Dokumen Cetak PDF A4 Landscape**.
- **Keamanan & Backup:** Backup database streaming SQL-to-ZIP berpassword AES-256 dengan retensi otomatis, jadwal cron terintegrasi, dan laporan error 500 asinkron ke Telegram.

---

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| **Backend** | Go 1.27, [Laravel for Go](https://go.laravel.com) (`v0.2.0`), SQL ORM & Migrations |
| **Frontend** | Inertia v3, React 19, TypeScript, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons |
| **Build Tooling** | Vite Plus (`vp`), Oxlint / Oxfmt |
| **Database** | MySQL 8 / MariaDB (produksi) & SQLite in-memory (automated testing) |
| **Dokumen & Arsip** | `excelize/v2`, native ZIP/XML patching, `gofpdf`, `yeka/zip` (AES-256) |
| **CI/CD** | GitHub Actions → auto-build static Linux `amd64` binary & `deploy` branch untuk cPanel |

---

## Struktur Proyek

```text
├── bootstrap/           # Konfigurasi aplikasi, middleware, shared Inertia props
├── commands/            # Console commands (mbg:make-developer, backup, schedule)
├── database/            # Migrations, seeders, factories
├── deploy/cpanel/       # Bridge Passenger Node.js (app.cjs), .cpanel.yml & panduan deploy
├── docs/                # Template Excel resmi (kosong tanpa data warga)
├── handlers/            # Resource-oriented HTTP handlers (public, admin, dusun, devmonitor, dll.)
├── mbg/                 # Domain rules, NIK parser, security headers, middleware maintenance
├── models/              # Model database & relasi
├── resources/js/        # Halaman Inertia React, komponen UI, utilitas TypeScript
├── routes/              # Definisi route web & API
├── services/            # Excel/PDF exporter, backup ZIP terenkripsi, Telegram Bot, maintenance
└── tests/feature/       # Automated HTTP feature & regression tests
```

---

## Menjalankan Secara Lokal

### Prasyarat
- **Go** `1.27+`
- **Node.js** `22+` / `24+`
- **MySQL / MariaDB** (atau SQLite untuk pengujian cepat)

### Langkah Instalasi

```bash
# 1. Salin konfigurasi lingkungan
cp .env.example .env

# 2. Instal dependensi frontend
npm install

# 3. Generate APP_KEY baru ke .env
go run . key:generate

# 4. Atur DATABASE_URL di .env, lalu jalankan migrasi & seeder awal
go run . migrate --seed

# 5. Buat akun developer / admin awal
go run . mbg:make-developer --email="dev@example.com" --password="PasswordKuat123!"

# 6. Jalankan frontend (Vite dev server) dan backend Go secara paralel
npm run dev
# Di terminal lain:
go run . serve
```

### Pengujian & Kualitas Kode

```bash
# Format, lint & typecheck frontend
npm run check
npm run types:check

# Build produksi frontend
npm run build

# Vet & jalankan seluruh feature test Go (SQLite in-memory)
go vet ./...
go test -race ./...
```

---

## Deployment ke cPanel via GitHub (2-Branch Workflow)

Repositori ini menggunakan arsitektur 2-branch agar branch `main` tetap bersih sebagai portofolio publik, sementara shared hosting cPanel (dengan **Setup Node.js App / CloudLinux Passenger**) cukup menarik hasil build siap jalan:

1. **`main`:** Hanya berisi kode sumber bersih tanpa binary, tanpa `.env`, dan tanpa data warga.
2. **`deploy`:** Dibangun otomatis oleh GitHub Actions (`.github/workflows/ci-deploy.yml`) setiap kali push ke `main` lulus seluruh lint, typecheck, dan test. Berisi binary statis Linux `amd64` (`mbg-server`), bridge Passenger zero-dependency (`app.js`), aset Vite terkompilasi (`public/build/`), dan `.cpanel.yml`.

Lihat panduan lengkap langkah demi langkah (setup awal & update 2-klik di cPanel) di:
**[deploy/cpanel/DEPLOY_CPANEL.md](deploy/cpanel/DEPLOY_CPANEL.md)**

---

## Lisensi

Proyek ini menggunakan lisensi [MIT](LICENSE.md).
