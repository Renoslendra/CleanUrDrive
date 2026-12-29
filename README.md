<div align="center">

<img src="docs/assets/logo.svg" alt="Clean Ur Drive Logo" width="92" height="92" />

# Clean Ur Drive v2.0

**Utilitas GUI desktop lokal bergaya *Obsidian Precision Studio* untuk membersihkan disk, melegakan RAM & startup, serta memantau Task Manager secara otomatis di Windows 10/11 — tanpa risiko menghapus file penting.**

![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20(x64)-191D27?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-065F46?style=flat-square&logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-1D4ED8?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Tailwind%204-0369A1?style=flat-square&logo=react&logoColor=white)
![Privacy](https://img.shields.io/badge/Mode-100%25%20Offline%20%E2%80%A2%20Lokal-047857?style=flat-square)

[Fitur Utama](#fitur-utama) · [Sistem Keamanan 3-Tier](#sistem-keamanan-3-tier) · [Cara Pakai](#cara-pakai) · [Arsitektur](#arsitektur--keamanan-lokal) · [Perintah Developer](#perintah-developer) · [FAQ](#pertanyaan-umum-faq)

</div>

---

## Ringkasan

Banyak laptop Windows — terutama dengan RAM 8 GB dan SSD 256–512 GB — melambat karena penumpukan cache tersembunyi (browser, shader GPU, aplikasi editing, cache developer) dan aplikasi latar belakang yang menyala otomatis sejak boot.

**Clean Ur Drive v2.0** dirancang dengan antarmuka desktop gelap **Obsidian Precision Studio** (plus varian terang **Precision Alabaster** terkalibrasi WCAG 2.2 AA) agar perawatan laptop terasa **cepat, presisi, transparan, dan aman secara struktural**:

- **Tanpa iklan & tanpa telemetri:** berjalan 100% lokal di `127.0.0.1`.
- **Tanpa registry cleaner agresif:** tidak menghapus kunci registry acak yang merusak Windows.
- **Anti salah hapus:** dokumen pribadi, proyek kerja, password browser, dan file inti Windows diblokir keras langsung di sisi backend (`server/pathGuard.ts`).

---

## Fitur Utama

| Modul | Kemampuan Utama |
| :--- | :--- |
| **Pembersih Disk 3-Tier (Master-Detail + Storage Ribbon)** | Dilengkapi **Peta Penyimpanan Interaktif (*Storage Ribbon*)** bergaya DaisyDisk yang memetakan ruang disk berdasarkan kategori (Sistem/Pribadi, Browser, Temp/GPU/Aplikasi, Developer, Tier 2). Daftar target di sisi kiri dapat dicari/difilter dan diakses penuh lewat keyboard, sementara **Path & Safety Inspector** di sisi kanan menampilkan *"Apa ini?"*, *"Dampak jika dibersihkan"*, dan path asli sebelum eksekusi. **Bottom Collector Dock** memisahkan ruang langsung bebas vs Recycle Bin, dilengkapi **Mode Simulasi (Dry-Run)** dan **Modal Konfirmasi Eksplisit**. |
| **Task Monitor & Top Telemetry Strip** | Bilah telemetri atas (*Top Live Telemetry Strip*) menampilkan CPU, RAM, ruang bebas drive utama, dan tombol **Legakan RAM** (Win32 `EmptyWorkingSet`) di setiap tab. Tab **Task Monitor** menyajikan skor kesehatan `0–100`, **grafik garis dual-axis CPU & RAM real-time** (update 2,5 detik via SSE, jeda otomatis saat jendela tersembunyi), diagnosa otomatis (RAM ≥ 80% / Disk ≥ 85%), kapasitas seluruh drive, serta tabel Top 15 proses yang dapat dicari dan diurutkan. |
| **Command Palette (`Ctrl+K`)** | Palet perintah cepat bergaya Raycast untuk berpindah tab, memindai disk, melegakan RAM, atau mengganti Mode Simulasi, Tema (Gelap/Terang), dan Bahasa (`ID`/`EN`) secara instan lewat keyboard. |
| **Startup & Background Services** | Mengatur aplikasi startup `HKCU` langsung **1-klik tanpa hak Administrator** (100% reversible di Task Manager). Menyediakan katalog terkurasi service non-esensial pihak ketiga (bloatware, updater, database lokal) lengkap dengan backup otomatis, tombol **Pulihkan Asli**, dan eksekusi terpusat **Terapkan via UAC**. |
| **Riwayat & Aksesibilitas WCAG 2.2 AA** | Mencatat riwayat lokal setiap sesi pembersihan nyata dan simulasi (termasuk ruang yang dipindah ke Recycle Bin). Mendukung Bahasa **Indonesia** (default) & **Inggris**, tema **Gelap (default)** & **Terang**, navigasi keyboard penuh, dan kontras warna terverifikasi WCAG 2.2 AA. |

---

## Sistem Keamanan 3-Tier

Clean Ur Drive memisahkan seluruh lokasi penyimpanan menjadi tiga tingkat risiko yang ketat:

| Tingkat | Warna | Cakupan Target | Perilaku Penghapusan |
| :--- | :--- | :--- | :--- |
| **Tier 1 — Aman** | Hijau | Cache murni & file sementara (`%TEMP%`, `CrashDumps`, cache `Edge`/`Chrome`/`Brave`, shader GPU `NVIDIA`/`AMD`, cache `CapCut` & versi lama yang diverifikasi ketat lewat `ProductInfo.xml`, cache & `.vsix` lama `VS Code`, cache `npm`/`pip`/`uv`/`gradle`/`Composer`, `pnpm store prune`, serta target Admin opsional `Windows\Temp` & installer NVIDIA lama). | Target Tier 1 non-Admin dicentang otomatis saat pemindaian; 2 target Tier 1 Admin dimasukkan ke antrean UAC secara eksplisit. File yang sedang dipakai dilewati otomatis. |
| **Tier 2 — Tinjau Dulu** | Kuning | File installer `.exe`/`.msi` lama di **folder utama** `Downloads`, browser otomasi `Playwright`/`Puppeteer`, cache model AI lokal, cache aset `Roblox`, dan `Recycle Bin`. | **Tidak pernah dicentang otomatis.** Khusus installer `Downloads` **dipindah ke Recycle Bin** agar tetap bisa dipulihkan jika salah pilih. |
| **Tier 3 — Zona Dilindungi** | Merah | `Documents`, `Desktop`, `Pictures`, `Videos`, `Music`, `OneDrive`, seluruh subfolder pribadi di `Downloads`, `CapCut Projects` & `Videos`, profil login/password/cookies/bookmark/IndexedDB/Preferences/Sessions browser, `VS Code User`, dan `System32`/`SysWOW64`/`WinSxS`. | **Diblokir keras (*hard-blocked*) di backend** (`server/pathGuard.ts`). Aplikasi menolak path traversal, nama pendek Windows 8.3, symlink, dan NTFS junction (termasuk dangling junction) dengan prinsip *fail-closed*. |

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
3. Pada pemakaian pertama, skrip akan otomatis memeriksa Node.js v20+ & npm, memasang dependensi, dan membangun GUI. Setelah selesai, jendela aplikasi **Clean Ur Drive v2.0** langsung terbuka dalam mode aplikasi desktop mandiri.

> [!TIP]
> Baru pertama kali mencoba? Aktifkan toggle **Mode Simulasi** di sidebar kiri bawah (atau tekan `Ctrl+K` → *Mode Simulasi*) untuk memindai dan mensimulasikan pembersihan terlebih dahulu tanpa menghapus satu file pun.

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
    Launcher["CleanUrDrive.bat"] -->|"Bind 127.0.0.1 + 256-bit Token"| Server["Node.js Local API & SSE Server"]
    Launcher -->|"Edge/Chrome --app Mode"| UI["React 19 + Tailwind 4 Obsidian GUI"]
    UI -->|"X-CleanUrDrive-Token + Origin Guard"| Server
    Server --> Metrics["SystemMetrics & Win32 RAM Trimmer"]
    Server --> Guard["Tier 3 Path Security Guard (Fail-Closed)"]
    Guard --> Cleaner["Safe Disk Scanner & Cleaner"]
    Server --> Startup["HKCU Startup & Curated Services"]
    Server --> UAC["On-Demand Admin UAC Helper"]
    Server --> Store["Atomic JSON Store (.data/)"]
```

**Lapisan Perlindungan Utama:**
- **Bind Lokal Ketat & CSP:** Server hanya mendengarkan `127.0.0.1` pada port dinamis (`3847` atau port kosong otomatis) dengan header `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, serta proteksi traversal & sibling-prefix statis.
- **Anti-CSRF & Token Sesi:** Setiap sesi membuat token acak 256-bit yang divalidasi dengan `crypto.timingSafeEqual` bersama pemeriksaan ketat header `Host` dan `Origin`.
- **Elevasi UAC On-Demand:** Aplikasi berjalan tanpa hak Administrator saat dibuka. Perubahan sistem (`HKLM` startup, service terkurasi, `Windows\Temp`, installer driver NVIDIA lama) digabung dan dideduplikasi (maks 32 aksi) dalam skrip allowlist melalui jendela UAC resmi Windows dengan traversal anti-reparse-point (termasuk pemeriksaan rantai ancestor) dan penulisan hasil eksklusif `CreateNew`.
- **Fail-Closed Guards:** Jika `ProductInfo.xml` CapCut hilang/rusak, ada versi baru yang menunggu restart, atau reparse point tidak dapat diverifikasi, sistem otomatis membatalkan penghapusan target tersebut.

---

## Struktur Proyek

```text
Clean Ur Drive/
├── CleanUrDrive.bat                 # Peluncur 1-klik jendela aplikasi desktop (validasi Node v20+)
├── Buka-Monitor-TaskManager.bat     # Peluncur monitor Task Manager versi terminal (CLI)
├── monitor-taskmanager.ps1          # Skrip PowerShell monitor CPU/RAM/Disk otomatis
├── DESIGN.md                        # Sistem desain Obsidian Precision Studio & token WCAG 2.2 AA
├── scripts/
│   ├── Jalankan-Optimasi-Admin-C2.bat
│   └── apply_admin_optimizations.ps1
├── shared/
│   └── types.ts                     # Kontrak tipe TypeScript bersama (API & UI)
├── server/
│   ├── index.ts                     # Entrypoint server lokal & deteksi App Window
│   ├── app.ts                       # Router HTTP/SSE, validasi ketat & penyaji statis aman
│   ├── security.ts                  # Token sesi 256-bit & guard Host/Origin
│   ├── pathGuard.ts                 # Tier 3 denylist, 8.3 canonicalization, reparse & CapCut guard
│   ├── targetRegistry.ts            # Katalog 3-Tier target disk (ID & EN)
│   ├── diskScanner.ts               # Pemindai direktori async & Win32 SHQueryRecycleBin 64-bit
│   ├── safeCleaner.ts               # Pembersih aman, Dry-Run, deduplikasi & SendToRecycleBin
│   ├── systemMetrics.ts             # Kolektor Task Manager, cache epoch & Win32 EmptyWorkingSet
│   ├── startupServices.ts           # Inspektor Startup literal & Katalog Service terkurasi
│   ├── adminHelper.ts               # Generator skrip UAC allowlist, anti-reparse & backup/restore
│   └── historyStore.ts              # Penyimpanan lokal atomic JSON ter-serialisasi (.data/)
├── client/                          # Frontend React 19 + Vite 6 + Tailwind CSS 4 (v2.0)
├── tests/                           # 6 suite automated test (30 tes unit, keamanan, API & UI/A11y)
├── referensi/                       # Arsip riset desain & 3 arah DESIGN.md + pratinjau interaktif
└── docs/
    ├── assets/                      # Logo SVG Obsidian Precision Studio
    ├── agents/                      # Konvensi engineering & issue tracker lokal
    └── superpowers/                 # Dokumen spesifikasi & rencana implementasi
```

---

## Skrip Utilitas CLI

Selain antarmuka GUI, utilitas terminal ringan berikut tetap tersedia untuk penggunaan cepat:

- **`Buka-Monitor-TaskManager.bat`** / **`monitor-taskmanager.ps1`**: Monitor performa CPU, RAM, Pagefile, Disk, dan Top Proses langsung di terminal PowerShell (gunakan `powershell -ExecutionPolicy Bypass -File .\monitor-taskmanager.ps1 -Once` untuk snapshot tunggal).
- **`scripts/Jalankan-Optimasi-Admin-C2.bat`**: Optimasi cepat service non-esensial dari `Automatic` ke `Manual` (dengan backup otomatis & tanpa mengubah service `Disabled`), pembersihan cache installer NVIDIA lama & `Windows\Temp` dengan traversal anti-reparse-point, serta flush DNS via UAC.

---

## Perintah Developer

| Perintah | Fungsi |
| :--- | :--- |
| `npm install` | Memasang seluruh dependensi proyek. |
| `npm test` | Menjalankan seluruh 6 suite tes (30 tes: security, pathGuard, cleaner/history, adminHelper/scripts, API integration, dan UI/WCAG A11y). |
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

Tidak. Pembersih browser hanya menyentuh folder `Cache`, `Code Cache`, `GPUCache`, `Service Worker\CacheStorage`, `Service Worker\ScriptCache`, dan `component_crx_cache`. File sensitif seperti `Login Data`, `Cookies`, `Bookmarks`, `History`, `Preferences`, `Sessions`, `Extensions`, `IndexedDB`, dan `WebStorage` diblokir dari penghapusan.
</details>

<details>
<summary><strong>Mengapa aplikasi tidak langsung meminta izin Administrator saat dibuka?</strong></summary>

Untuk keamanan dan kenyamanan, seluruh fitur utama (Task Monitor, pemindaian disk, pembersihan cache user, trim RAM, dan toggle startup `HKCU`) berjalan tanpa hak Administrator. Izin Administrator (jendela UAC Windows resmi) hanya diminta ketika Anda secara sadar menekan tombol **Terapkan via UAC**.
</details>

<details>
<summary><strong>Apakah Clean Ur Drive mengirim data sistem saya ke internet?</strong></summary>

Tidak sama sekali. Aplikasi berjalan 100% offline di `127.0.0.1` dan seluruh riwayat hanya disimpan di folder lokal `.data/` pada komputer Anda.
</details>
