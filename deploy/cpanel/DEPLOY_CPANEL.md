# Panduan Deploy cPanel via GitHub (`deploy` branch)

Panduan ini menjelaskan cara men-deploy **MBG DataReader (Laravel for Go + Inertia React)** ke shared hosting cPanel yang memiliki fitur **Setup Node.js App (CloudLinux Passenger)** dan **Git™ Version Control**, tanpa perlu compiler Go atau proses `npm run build` di server cPanel.

## Arsitektur 2-Branch

| Branch | Isi | Tujuan |
|---|---|---|
| `main` | Kode sumber Go + React/TypeScript (bersih tanpa binary) | Portofolio publik & pengembangan utama |
| `deploy` | Dibangun otomatis oleh GitHub Actions (`mbg-server` Linux `amd64`, `app.js` bridge Passenger, `public/build`, `docs/`, `.cpanel.yml`) | Branch yang ditarik langsung oleh **cPanel Git™ Version Control** |

Setiap kali Anda melakukan `git push origin main`, GitHub Actions otomatis menjalankan lint, typecheck, `go test -race`, membangun aset Vite + biner Linux statis, lalu mem-push commit fast-forward terbaru ke branch `deploy`.

---

## Langkah Setup Awal di cPanel (Cukup 1 Kali)

### 1. Buat Subdomain & Database MySQL
1. Buka **Domains** → buat subdomain baru (contoh: `beta.domainanda.id`).
2. Pastikan SSL **AutoSSL / Let's Encrypt** aktif untuk subdomain tersebut.
3. Buka **MySQL® Databases**:
   - Buat database baru (misal `user_mbg_beta`).
   - Buat user MySQL baru dengan password kuat (hindari karakter `@`, `/`, `#`, `%` pada password agar tidak perlu URL-encoding di `DATABASE_URL`).
   - Hubungkan user ke database dengan **ALL PRIVILEGES**.

### 2. Tarik Repository di cPanel Git™ Version Control
1. Buka **Git™ Version Control** → klik **Create**.
2. Aktifkan **Clone a Repository**:
   - **Clone URL:** `https://github.com/<username>/<nama-repo>.git`
   - **Repository Path:** `/home/<user-cpanel>/mbg-beta` *(folder di luar `public_html`)*
   - **Repository Name:** `mbg-beta`
3. Klik **Create**.
4. Setelah clone selesai, klik **Manage** → pada **Checked-Out Branch**, ubah dari `main` ke **`deploy`** → klik **Update**.
5. Pindah ke tab **Pull or Deploy** → klik **Update from Remote** lalu **Deploy HEAD Commit**.

### 3. Buat File `.env` Produksi
1. Buka **File Manager** → masuk ke `/home/<user-cpanel>/mbg-beta`.
2. Salin `.env.example` menjadi `.env`, lalu edit nilai berikut:
   ```ini
   APP_NAME="Posyandu Desa Alastengah"
   APP_ENV=production
   APP_KEY=base64:ISI_DARI_KEY_GENERATE
   APP_DEBUG=false
   APP_URL=https://beta.domainanda.id
   APP_TIMEZONE=Asia/Jakarta
   TRUSTED_PROXIES=*

   DATABASE_URL=mysql://DB_USER:DB_PASSWORD@127.0.0.1:3306/DB_NAME
   DB_TIME_PRECISION=0
   SERVER_MAX_CONNECTIONS=1024

   # Penting untuk shared hosting MariaDB: gunakan file/memory/sync (bukan database)
   SESSION_DRIVER=file
   CACHE_STORE=memory
   QUEUE_CONNECTION=sync
   ```
3. Generate `APP_KEY` yang aman melalui **Terminal** cPanel (atau buat secara lokal):
   ```bash
   cd ~/mbg-beta
   chmod 755 mbg-server
   ./mbg-server key:generate --show
   ```
   Tempel hasil `base64:...` ke `APP_KEY` di `.env`.

### 4. Jalankan Migrasi, Seeder & Akun Awal
Di **Terminal** cPanel (atau klik ulang **Deploy HEAD Commit** setelah `.env` tersimpan):
```bash
cd ~/mbg-beta
./mbg-server migrate --force
./mbg-server db:seed --force
./mbg-server mbg:make-developer --email="dev@domainanda.id" --password="GantiPasswordKuat123!"
```
> Jika ingin mengimpor data existing dari MySQL lama, impor dump `.sql` lewat **phpMyAdmin** terlebih dahulu, lalu jalankan `./mbg-server migrate --force` agar seluruh tabel & indeks performa terbaru tersinkron.

### 5. Hubungkan ke Setup Node.js App (CloudLinux Passenger)
1. Buka **Setup Node.js App** → klik **Create Application**.
2. Isi konfigurasi:
   - **Node.js version:** `20.x` atau `22.x`
   - **Application mode:** `Production`
   - **Application root:** `mbg-beta` *(harus sama dengan Repository Path di Langkah 2)*
   - **Application URL:** pilih subdomain `beta.domainanda.id`
   - **Application startup file:** `app.js`
3. Klik **Create** *(tidak perlu klik Run NPM Install karena `app.js` tidak memakai dependency npm eksternal)*.
4. Buka `https://beta.domainanda.id` — portal publik dan `/up` health check langsung aktif!

### 6. (Opsional) Jadwal Cron Backup Otomatis
Di menu **Cron Jobs** cPanel, tambahkan 1 jadwal setiap 5 menit (`*/5 * * * *`):
```bash
cd /home/<user-cpanel>/mbg-beta && ./mbg-server schedule:run >/dev/null 2>&1
```

---

## Cara Update Aplikasi ke Depan (Cukup 2 Klik!)
1. Dari komputer lokal Anda:
   ```bash
   git add .
   git commit -m "feat: pembaruan fitur"
   git push origin main
   ```
2. Tunggu ~1–2 menit hingga workflow **CI & Build Deploy Branch** di tab **Actions** GitHub berstatus hijau.
3. Buka cPanel → **Git™ Version Control** → **Manage** → tab **Pull or Deploy**:
   - Klik **Update from Remote**
   - Klik **Deploy HEAD Commit**
4. `.cpanel.yml` otomatis memperbarui permission, menjalankan `migrate --force`, dan me-restart Passenger via `tmp/restart.txt` tanpa menimpa `.env` atau `storage/`.
