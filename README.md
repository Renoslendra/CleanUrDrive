<div align="center">

<img src="docs/assets/logo.svg" alt="Clean Ur Drive Logo" width="92" height="92" />

# Clean Ur Drive

**Utilitas GUI desktop lokal untuk membersihkan disk, melegakan RAM & startup, serta memantau Task Manager secara otomatis di Windows 10/11 — tanpa risiko menghapus file penting.**

![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20(x64)-0D9488?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Tailwind%204-0284C7?style=flat-square&logo=react&logoColor=white)
![Privacy](https://img.shields.io/badge/Mode-100%25%20Offline%20%E2%80%A2%20Lokal-059669?style=flat-square)

[Fitur Utama](#fitur-utama) · [Sistem Keamanan 3-Tier](#sistem-keamanan-3-tier) · [Cara Pakai](#cara-pakai) · [Arsitektur](#arsitektur--keamanan-lokal) · [Perintah Developer](#perintah-developer) · [FAQ](#pertanyaan-umum-faq)

</div>

---

## Ringkasan

Banyak laptop Windows — terutama dengan RAM 8 GB dan SSD 256–512 GB — melambat karena penumpukan cache tersembunyi (browser, shader GPU, aplikasi editing, cache developer) dan aplikasi latar belakang yang menyala otomatis sejak boot.

**Clean Ur Drive** dirancang untuk pengguna umum, mahasiswa, hingga developer agar dapat merawat performa laptop dengan **transparan, ringan, dan aman secara struktural**:

- **Tanpa iklan & tanpa telemetri:** berjalan 100% lokal di `127.0.0.1`.
- **Tanpa registry cleaner agresif:** tidak menghapus kunci registry acak yang merusak Windows.
- **Anti salah hapus:** dokumen pribadi, proyek kerja, password browser, dan file inti Windows diblokir keras langsung di sisi backend.

---

## Fitur Utama

| Modul | Kemampuan Utama |
| :--- | :--- |
| **Ringkasan & Task Manager Live** | Memantau CPU, RAM fisik, Commit/Pagefile, dan kapasitas seluruh drive setiap **2,5 detik** (jeda otomatis saat jendela tersembunyi). Dilengkapi skor kesehatan `0–100`, grafik Sparkline real-time, peringatan otomatis (RAM ≥ 80% / Disk ≥ 85%), tabel Top 15 aplikasi pemakan RAM, serta tombol **Legakan RAM (Aman)** via Win32 `EmptyWorkingSet` tanpa menutup aplikasi aktif. |
| **Pembersih Disk 3-Tier Aman** | Memindai cache browser, GPU, aplikasi, developer, temp Windows, hingga installer lama di `Downloads`. Setiap kategori menampilkan ukuran aktual, jumlah file, dan penjelasan bahasa manusia (*"Apa ini?"* dan *"Dampak jika dihapus"*). Dilengkapi **Mode Simulasi (Dry-Run)** dan **Modal Konfirmasi Eksplisit** sebelum eksekusi. |
| **Startup & Background Services** | Mengatur aplikasi startup `HKCU` langsung **1-klik tanpa hak Administrator** (100% reversible di Task Manager). Menyediakan katalog terkurasi service non-esensial pihak ketiga (bloatware, updater, database lokal) lengkap dengan tombol **Pulihkan Asli** dan satu tombol terpusat **Terapkan Perubahan Admin (UAC)**. |
| **Riwayat & Preferensi** | Mencatat riwayat lokal setiap sesi pembersihan (ruang dibebaskan, file diproses, mode simulasi vs nyata). Mendukung Bahasa **Indonesia** (default) & **Inggris**, serta tema **Terang** dan **Gelap**. |

---

## Sistem Keamanan 3-Tier

Clean Ur Drive memisahkan seluruh lokasi penyimpanan menjadi tiga tingkat risiko yang ketat:

| Tingkat | Warna | Cakupan Target | Perilaku Penghapusan |
| :--- | :--- | :--- | :--- |
| **Tier 1 — Aman** | Hijau | Cache murni & file sementara (`%TEMP%`, `CrashDumps`, cache `Edge`/`Chrome`/`Brave`, shader GPU `NVIDIA`/`AMD`, cache `CapCut` & versi lama yang diverifikasi lewat `ProductInfo.xml`, cache & `.vsix` lama `VS Code`, serta cache `npm`/`pip`/`uv`/`gradle`/`Composer`/`pnpm`). | Dicentang otomatis saat pemindaian aman; dihapus langsung untuk langsung melegakan SSD. File yang sedang dipakai dilewati otomatis. |
| **Tier 2 — Tinjau Dulu** | Kuning | File installer `.exe`/`.msi` lama di **folder utama** `Downloads`, browser otomasi `Playwright`/`Puppeteer`, cache model AI lokal, cache aset `Roblox`, dan `Recycle Bin`. | **Tidak pernah dicentang otomatis.** Khusus installer `Downloads` **dipindah ke Recycle Bin** agar tetap bisa dipulihkan jika salah pilih. |
| **Tier 3 — Zona Dilindungi** | Merah | `Documents`, `Desktop`, `Pictures`, `Videos`, `Music`, `OneDrive`, seluruh subfolder pribadi di `Downloads`, `CapCut Projects` & `Videos`, profil login/password/bookmark/IndexedDB browser, `VS Code User`, dan `C:\Windows\System32`. | **Diblokir keras (*hard-blocked*) di backend** (`server/pathGuard.ts`). Aplikasi menolak path traversal, symlink, dan NTFS junction yang mengarah ke zona ini. |

> [!IMPORTANT]
> Frontend **tidak pernah** mengirimkan path file sembarangan ke backend. Backend hanya menerima `targetId` dari katalog resmi (atau nama file `.exe`/`.msi` tunggal di root `Downloads`) dan memvalidasi setiap target terhadap Path Security Guard sebelum menyentuh disk.

---

## Cara Pakai

### Prasyarat
- **OS:** Windows 10 atau Windows 11 (64-bit)
- **Runtime:** [Node.js LTS v20 atau lebih baru](https://nodejs.org)

### Jalur 1 — Peluncur 1-Klik (Direkomendasikan untuk Semua Pengguna)

1. Unduh repositori ini (*Code → Download ZIP* lalu ekstrak, atau jalankan `git clone`):
   ```powershell
   git clone https://github.com/Renoslendra/CleanUrDrive.git
   cd CleanUrDrive
   ```
2. Klik ganda file **`CleanUrDrive.bat`**.
3. Pada pemakaian pertama, skrip akan otomatis memasang dependensi dan membangun antarmuka GUI. Setelah selesai, jendela aplikasi **Clean Ur Drive** langsung terbuka dalam mode aplikasi desktop mandiri.

> [!TIP]
> Baru pertama kali mencoba? Aktifkan toggle **Mode Simulasi (Dry-Run)** di panel kiri bawah untuk memindai dan mensimulasikan pembersihan terlebih dahulu tanpa menghapus satu file pun.

### Jalur 2 — Menjalankan via Terminal

```powershell
npm install
npm run build
npm start
```

---

## Arsitektur & Keamanan Lokal

```mermaid
flowchart LR
    Launcher["CleanUrDrive.bat"] -->|"Bind 127.0.0.1 + 32-byte Token"| Server["Node.js Local API & SSE Server"]
    Launcher -->|"Edge/Chrome --app Mode"| UI["React 19 + Tailwind 4 GUI"]
    UI -->|"X-CleanUrDrive-Token + Origin Guard"| Server
    Server --> Metrics["SystemMetrics & Win32 RAM Trimmer"]
    Server --> Guard["Tier 3 Path Security Guard"]
    Guard --> Cleaner["Safe Disk Scanner & Cleaner"]
    Server --> Startup["HKCU Startup & Curated Services"]
    Server --> UAC["On-Demand Admin UAC Helper"]
    Server --> Store["Local JSON Store (.data/)"]
```

**Lapisan Perlindungan Utama:**
- **Bind Lokal Ketat:** Server hanya mendengarkan `127.0.0.1` pada port dinamis (`3847` atau port kosong otomatis).
- **Anti-CSRF & Token Sesi:** Setiap sesi membuat token acak 256-bit yang divalidasi dengan `crypto.timingSafeEqual` bersama pemeriksaan ketat header `Host` dan `Origin`.
- **Elevasi UAC On-Demand:** Aplikasi berjalan tanpa hak Administrator saat dibuka. Perubahan sistem (`HKLM` startup, service terkurasi, `C:\Windows\Temp`, installer driver NVIDIA lama) digabung dalam satu skrip allowlist melalui jendela UAC resmi Windows dengan traversal anti-reparse-point.
- **Fail-Closed Guards:** Jika `ProductInfo.xml` CapCut hilang/rusak atau reparse point tidak dapat diverifikasi, sistem otomatis membatalkan penghapusan target tersebut.

---

## Struktur Proyek

```text
Clean Ur Drive/
├── CleanUrDrive.bat                 # Peluncur 1-klik jendela aplikasi desktop
├── Buka-Monitor-TaskManager.bat     # Peluncur monitor Task Manager versi terminal (CLI)
├── monitor-taskmanager.ps1          # Skrip PowerShell monitor CPU/RAM/Disk otomatis
├── scripts/
│   ├── Jalankan-Optimasi-Admin-C2.bat
│   └── apply_admin_optimizations.ps1
├── shared/
│   └── types.ts                     # Kontrak tipe TypeScript bersama (API & UI)
├── server/
│   ├── index.ts                     # Entrypoint server lokal & deteksi App Window
│   ├── app.ts                       # Router HTTP/SSE & penyaji aset statis
│   ├── security.ts                  # Token sesi 256-bit & guard Host/Origin
│   ├── pathGuard.ts                 # Tier 3 denylist, reparse-point & CapCut guard
│   ├── targetRegistry.ts            # Katalog 3-Tier target disk (ID & EN)
│   ├── diskScanner.ts               # Pemindai direktori async & Recycle Bin
│   ├── safeCleaner.ts               # Pembersih aman, Dry-Run & SendToRecycleBin
│   ├── systemMetrics.ts             # Kolektor Task Manager & Win32 EmptyWorkingSet
│   ├── startupServices.ts           # Inspektor Startup & Katalog Service terkurasi
│   ├── adminHelper.ts               # Generator skrip UAC ketat & backup/restore service
│   └── historyStore.ts              # Penyimpanan lokal atomic JSON (.data/)
├── client/                          # Frontend React 19 + Vite 6 + Tailwind CSS 4
├── tests/                           # 6 suite automated test (22 tes unit, keamanan, API & UI)
└── docs/
    └── superpowers/                 # Dokumen desain & rencana implementasi
```

---

## Skrip Utilitas CLI

Selain antarmuka GUI, utilitas terminal ringan berikut tetap tersedia untuk penggunaan cepat:

- **`Buka-Monitor-TaskManager.bat`** / **`monitor-taskmanager.ps1`**: Monitor performa CPU, RAM, Pagefile, Disk, dan Top Proses langsung di terminal PowerShell (gunakan `-Once` untuk snapshot tunggal).
- **`scripts/Jalankan-Optimasi-Admin-C2.bat`**: Optimasi cepat service non-esensial ke `Manual`, pembersihan cache installer NVIDIA lama, `C:\Windows\Temp`, dan flush DNS via UAC.

---

## Perintah Developer

| Perintah | Fungsi |
| :--- | :--- |
| `npm install` | Memasang seluruh dependensi proyek. |
| `npm test` | Menjalankan seluruh 6 suite tes (22 tes: security, pathGuard, cleaner, adminHelper, API integration, UI). |
| `npm run typecheck` | Memeriksa tipe TypeScript ketat untuk client (`tsconfig.json`) dan server (`tsconfig.server.json`). |
| `npm run build` | Membangun bundle produksi client (`dist/client/`) dan server (`dist/server/`). |
| `npm start` | Menjalankan server produksi dan membuka jendela aplikasi secara otomatis. |
| `npm run start:headless` | Menjalankan server produksi tanpa membuka jendela browser secara otomatis. |
| `npm run dev:server` / `npm run dev:client` | Menjalankan mode pengembangan (*hot reload*) untuk backend dan frontend. |

> [!NOTE]
> Arsitektur `dist/client` dan `dist/server` dipisahkan secara bersih sehingga siap dibundel menjadi installer `.exe` standalone (via Electron atau Tauri) pada iterasi berikutnya tanpa mengubah inti keamanan maupun antarmuka GUI.

---

## Pertanyaan Umum (FAQ)

<details>
<summary><strong>Apakah dokumen pribadi, skripsi, foto, atau proyek saya bisa ikut terhapus?</strong></summary>

Tidak. Seluruh folder pribadi (`Documents`, `Desktop`, `Pictures`, `Videos`, `Music`, `OneDrive`, seluruh subfolder di `Downloads`, `CapCut Projects`, dan `VS Code User`) dikunci di dalam **Tier 3 Denylist** pada `server/pathGuard.ts`. Selain itu, setiap aksi pembersihan selalu melewati preview daftar item dan modal konfirmasi eksplisit.
</details>

<details>
<summary><strong>Apakah membersihkan cache browser akan menghapus password, login, atau bookmark?</strong></summary>

Tidak. Pembersih browser hanya menyentuh folder `Cache`, `Code Cache`, `GPUCache`, `Service Worker\CacheStorage`, `Service Worker\ScriptCache`, dan `component_crx_cache`. File sensitif seperti `Login Data`, `Cookies`, `Bookmarks`, `History`, `Extensions`, `IndexedDB`, dan `WebStorage` diblokir dari penghapusan.
</details>

<details>
<summary><strong>Mengapa aplikasi tidak langsung meminta izin Administrator saat dibuka?</strong></summary>

Untuk keamanan dan kenyamanan, seluruh fitur utama (monitor Task Manager, pemindaian disk, pembersihan cache user, trim RAM, dan toggle startup `HKCU`) berjalan tanpa hak Administrator. Izin Administrator (jendela UAC Windows resmi) hanya diminta ketika Anda secara sadar menekan tombol **Terapkan Perubahan Admin (UAC)**.
</details>

<details>
<summary><strong>Apakah Clean Ur Drive mengirim data sistem saya ke internet?</strong></summary>

Tidak sama sekali. Aplikasi berjalan 100% offline di `127.0.0.1` dan seluruh riwayat hanya disimpan di folder lokal `.data/` pada komputer Anda.
</details>
