# Clean Ur Drive

Aplikasi GUI desktop lokal yang ringan, modern, dan aman untuk **membersihkan sampah disk**, **melegakan RAM & aplikasi startup**, serta **memantau performa Task Manager secara otomatis** di **Windows 10 & Windows 11**.

Dibuat agar siapa pun — baik pengguna umum maupun developer — dapat menjaga laptop tetap lancar **tanpa takut menghapus dokumen penting, proyek, atau file inti Windows**.

---

## Fitur Utama

1. **Ringkasan & Task Manager Live (Auto-refresh 2,5 detik)**
   - Skor kesehatan laptop, grafik tren CPU & RAM real-time, kapasitas seluruh drive, peringatan otomatis saat RAM ≥ 80% atau Disk ≥ 85%, serta tabel aplikasi pemakan RAM terbesar (dikelompokkan per nama aplikasi seperti Task Manager).
   - Tombol **Legakan RAM (Aman)** menggunakan Win32 `EmptyWorkingSet` tanpa menutup aplikasi yang sedang Anda pakai.

2. **Pembersih Disk 3-Tier Aman**
   - **Tier 1 — Hijau (100% Aman):** Cache murni & file sementara (`%TEMP%`, CrashDumps, cache browser Edge/Chrome/Brave *tanpa* menyentuh password/bookmark/login, shader GPU NVIDIA/AMD, cache CapCut & versi CapCut lama yang diverifikasi lewat `ProductInfo.xml`, cache VS Code tanpa menyentuh `User`, serta cache dev `npm`/`pip`/`uv`/`gradle`/`Composer`/`pnpm`).
   - **Tier 2 — Kuning (Perlu Tinjauan Anda):** File installer `.exe`/`.msi` lama di folder utama `Downloads` (**dipindah ke Recycle Bin** agar tetap bisa dipulihkan), cache browser otomasi (`Playwright`/`Puppeteer`), cache model AI lokal, cache aset `Roblox`, dan `Recycle Bin`.
   - **Tier 3 — Merah (Zona Dilindungi Permanen):** Dokumen pribadi (`Documents`, `Desktop`, `Pictures`, `Videos`, `OneDrive`), seluruh subfolder pribadi di `Downloads`, proyek `CapCut Projects` & `Videos`, profil login browser, `VS Code User`, serta folder inti `C:\Windows\System32` **diblokir keras di backend** sehingga mustahil terhapus.
   - Dilengkapi **Mode Simulasi (Dry-Run)** dan **Modal Konfirmasi Eksplisit** sebelum membersihkan.

3. **Startup & Curated Background Services (100% Reversible)**
   - Toggle startup aplikasi user (`HKCU`) langsung 1-klik tanpa hak Administrator.
   - Katalog terkurasi service pihak ketiga non-esensial (bloatware, updater, dan database dev lokal) yang aman diubah ke `Manual`, lengkap dengan backup status asli untuk tombol **Pulihkan Asli** — tanpa menyentuh service vital (kipas laptop, audio, jaringan, Windows Security).
   - Seluruh aksi yang memerlukan Administrator dikumpulkan dalam satu tombol **Terapkan Perubahan Admin (UAC)**.

4. **100% Offline & Keamanan Lokal Ketat**
   - Tidak mengirim data atau telemetri ke internet.
   - Server lokal hanya berjalan di `127.0.0.1` dengan *session token* acak 32-byte dan proteksi `Origin`/`Host` anti-CSRF.
   - Bahasa Indonesia (default) + Bahasa Inggris (`EN`), tema Terang & Gelap.

---

## Cara Pakai (1-Klik)

### Prasyarat
- **Windows 10 / Windows 11 (64-bit)**
- **Node.js v20 atau lebih baru** ([nodejs.org](https://nodejs.org))

### Menjalankan Aplikasi GUI
1. Klik ganda file **`CleanUrDrive.bat`** di folder ini.
2. Pada pemakaian pertama, skrip akan otomatis memasang dependensi dan membangun antarmuka GUI.
3. Jendela aplikasi **Clean Ur Drive** akan langsung terbuka otomatis dalam mode aplikasi desktop mandiri.

> **Tip untuk pemula:** Aktifkan toggle **Mode Simulasi (Dry-Run)** di kiri bawah jika ingin mencoba memindai dan mensimulasikan pembersihan terlebih dahulu tanpa menghapus satu file pun.

---

## Skrip Utilitas CLI (Bawaan Fase 1)

Selain aplikasi GUI utama, skrip ringan berikut tetap tersedia dan dapat dijalankan langsung:
- `Buka-Monitor-TaskManager.bat` / `monitor-taskmanager.ps1` — Monitor Task Manager otomatis di terminal PowerShell.
- `scripts/Jalankan-Optimasi-Admin-C2.bat` — Optimasi cepat service non-esensial & cache sistem NVIDIA via UAC.

---

## Perintah Developer

```powershell
# Pasang dependensi
npm install

# Jalankan seluruh automated test (unit, security guard, API integration, UI)
npm test

# Periksa tipe TypeScript (client & server)
npm run typecheck

# Bangun produksi (client + server)
npm run build

# Jalankan server produksi dan buka jendela aplikasi
npm start
```

---

## Rencana Distribusi Standalone `.exe` (Opsional)

Arsitektur frontend (`dist/client`) dan backend (`dist/server`) terpisah bersih, sehingga di iterasi berikutnya dapat dibungkus langsung dengan Electron atau Tauri menjadi installer `.exe` mandiri tanpa mengubah logika keamanan maupun tampilan GUI.
