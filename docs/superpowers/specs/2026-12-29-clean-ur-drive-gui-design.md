# Clean Ur Drive GUI — Design Document

**Date:** 2026-12-29  
**Status:** Approved  
**Project Size:** Full Project  
**Target Platform:** Windows 10 & Windows 11 (x64)

---

## 1. Intent & The Why

Banyak pengguna laptop Windows — baik pengguna umum/mahasiswa maupun developer — mengalami SSD penuh dan RAM sesak (terutama pada laptop 8 GB RAM), tetapi tidak tahu di mana lokasi sampah sebenarnya berada dan takut menghapus file sistem atau dokumen pribadi secara tidak sengaja. Alat pembersih komersial sering penuh iklan, agresif (seperti registry cleaner berbahaya), atau justru berat di RAM.

**Clean Ur Drive** adalah aplikasi GUI desktop lokal yang **simpel, visualnya menarik, ringan, 100% offline, dan aman secara struktural** untuk membantu siapa pun:
1. Melihat kesehatan laptop secara otomatis seperti Task Manager yang jauh lebih ramah dibaca (CPU, RAM fisik, Commit/Pagefile, Disk per partisi, dan aplikasi pemakan RAM terbesar).
2. Memindai dan menemukan di mana saja sampah/cache menumpuk di drive, lengkap dengan penjelasan bahasa manusia yang mudah dipahami.
3. Membersihkan sampah dan melegakan RAM/startup dengan **preview transparan dan konfirmasi eksplisit**, serta jaminan keras bahwa dokumen pribadi, foto/video, proyek kerja, password, dan file inti Windows tidak akan pernah terhapus.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Live Task Manager & System Health Dashboard:**
   - Metrik real-time (auto-refresh 2–3 detik via Server-Sent Events / polling ringan): CPU usage, RAM fisik (terpakai/bebas/%), Virtual Commit & Pagefile size, kapasitas semua drive lokal (`C:`, `D:`, dll.), dan sistem uptime.
   - Grafik tren ringan (sparkline/area chart CPU & RAM 60 detik terakhir).
   - Peringatan kesehatan otomatis (misalnya saat RAM ≥ 80% atau Disk ≥ 85%) dengan saran tindakan konkret.
   - Tabel Top Aplikasi pemakan RAM (dikelompokkan per nama aplikasi seperti Task Manager, menampilkan jumlah proses, Working Set MB, Commit MB, dan CPU time).
   - Tombol **"Legakan RAM (Aman)"** yang memanggil Win32 `EmptyWorkingSet` pada proses user tanpa menutup aplikasi yang sedang berjalan, lalu menampilkan perubahan RAM sebelum vs sesudah.
2. **Smart Safe Disk Scanner & Cleaner (3-Tier Risk System):**
   - Pemindaian cepat multi-threaded (berbasis .NET `DirectoryInfo.EnumerateFiles`, melewati reparse points/junctions agar aman dan cepat).
   - Setiap target pembersihan dikelompokkan dalam sistem keamanan 3 tingkat:
     - **Tier 1 — Aman (Hijau, centang default saat Quick Safe Scan):** murni cache & file sementara yang dapat diregenerasi otomatis oleh aplikasi/Windows:
       - User Temp (`%TEMP%`), CrashDumps, AMD/NVIDIA GPU shader caches (`DXCache`, `GLCache`, `AMD\*Cache`)
       - Cache browser (`Edge`, `Chrome`, `Brave` multi-profile) — **hanya** `Cache`, `Code Cache`, `GPUCache`, `Service Worker\CacheStorage`, `Service Worker\ScriptCache`, `component_crx_cache` (**tidak pernah** menyentuh Cookies, Login Data, Bookmarks, History, Extensions, IndexedDB, WebStorage)
       - Cache aplikasi populer & dev: `npm-cache`, `pip\cache`, `uv\cache`, `.gradle\caches`, `Composer\files|repo`, `VS Code` (`Cache`, `CachedData`, `CachedExtensionVSIXs`, `Crashpad`, `GPUCache`), `CapCut` (`User Data\Cache` + versi lama di `CapCut\Apps` dengan guard wajib membaca versi aktif dari `ProductInfo.xml`), `pnpm store prune`
       - Cache sistem (ditandai butuh elevasi Admin opsional): `C:\Windows\Temp`, `C:\ProgramData\NVIDIA Corporation\Downloader`, `C:\Program Files\NVIDIA Corporation\Installer2`
     - **Tier 2 — Perlu Tinjauan (Kuning, TIDAK dicentang otomatis):**
       - File installer `.exe`/`.msi` lama di root `Downloads` (strictly file di level root `Downloads` saja; subfolder pribadi tidak pernah dipindai untuk hapus). *Keputusan desain:* penghapusan installer Tier 2 ini menggunakan **Send to Recycle Bin** (via Win32/VisualBasic `FileSystem.DeleteFile` dengan `RecycleOption.SendToRecycleBin`) agar pengguna masih bisa memulihkan jika salah pilih, dan UI menjelaskan secara jujur bahwa ruang bebas penuh baru tercatat setelah Recycle Bin dikosongkan.
       - Cache otomasi & AI (`ms-playwright`, `.cache\puppeteer`, `.cache\huggingface`, `.cache\codex-runtimes`) — hapus permanen (mudah diunduh ulang).
       - Cache aset game (`Roblox\rbx-storage`, `Roblox\Downloads`) — hapus permanen (otomatis terunduh ulang saat game dijalankan).
       - `Recycle Bin` (toggle terpisah di Tier 2 agar pengguna sadar penuh sebelum mengosongkan tempat sampah Windows).
       - *(Catatan v1.0 — keputusan desain: pemindaian `node_modules`/`.venv` kustom di dalam folder proyek pribadi sengaja ditunda ke v1.1 dengan folder picker eksplisit agar **Tier 3 Denylist 100% mutlak tanpa pengecualian** di v1.0).*
     - **Tier 3 — Zona Dilindungi (Merah / Hard-Blocked di Backend):**
       - Seluruh folder dokumen pribadi (`Documents`, `Pictures`, `Videos`, `Music`, `Desktop`, `OneDrive`, subfolder di `Downloads`), proyek `CapCut\User Data\Projects`, `CapCut\Videos`, `VS Code\User`, profil login browser, serta folder inti OS (`C:\Windows\System32`, `SysWOW64`, `WinSxS`, `Program Files` selain path cache spesifik).
       - Backend memiliki **Path Security Guard** yang secara mutlak menolak penghapusan di luar registry target yang terverifikasi.
   - **Preview & Konfirmasi Eksplisit:**
     - Setiap item menampilkan: nama ramah pengguna, penjelasan singkat ("Apa ini?" & "Dampak jika dihapus"), lokasi folder, ukuran (MB/GB), dan jumlah file.
     - Modal konfirmasi akhir sebelum menghapus yang merangkum daftar item terpilih & total ruang yang akan dibebaskan.
     - Dukungan **Mode Simulasi (Dry-Run)** agar pengguna baru bisa mencoba alur pembersihan tanpa menghapus 1 byte pun.
3. **Startup Apps & Background Services Manager (Reversible):**
   - **Startup Apps (`HKCU` & `HKLM` Run + `StartupApproved`):**
     - Menampilkan seluruh entri Startup `HKCU` dan `HKLM` lengkap dengan status Aktif/Nonaktif, lokasi, dan badge apakah butuh hak Admin.
     - *Keputusan desain:* Entri **`HKCU`** dapat di-toggle **langsung 1-klik tanpa Admin** (menulis `HKCU\...\StartupApproved\Run`, 100% reversible di Task Manager). Entri **`HKLM`** ditampilkan beserta tombol toggle yang masuk antrean **"Terapkan Perubahan Admin (UAC)"** agar tidak memunculkan pop-up UAC berulang-ulang dan tidak meminta Admin saat aplikasi dibuka.
   - **Background Services Manager (Curated Known-Safe Catalog + In-App Restore):**
     - *Keputusan desain:* Menggunakan **Curated Known-Safe Service Catalog** lintas laptop Windows (service bloatware, updater, dan server dev opsional yang terverifikasi aman diubah ke `Manual`, seperti Wondershare Push, McAfee WebAdvisor, Cloudflare WARP, ASUS GlideX/Aura/ROG Live, PostgreSQL/MySQL lokal, updater third-party non-kritis) — hanya menampilkan service yang benar-benar terpasang di laptop pengguna, disertai penjelasan bahasa Indonesia yang jelas. Pendekatan ini mencegah risiko mematikan service vital OEM/driver (kipas, audio, jaringan, keamanan) di berbagai merek laptop.
     - Sebelum mengubah `StartMode` service, aplikasi menyimpan status aslinya (`originalStartMode`, mis. `Automatic` / `AutomaticDelayedStart`) di `.data/service-backups.json` sehingga pengguna dapat **memulihkan (Restore)** kapan saja langsung dari aplikasi.
   - Untuk aksi yang memerlukan hak Administrator (ubah service sistem, toggle `HKLM` startup, atau hapus `C:\Windows\Temp` / installer NVIDIA sistem), aplikasi tidak memaksa Admin saat startup — melainkan menyediakan alur terpusat **"Terapkan Perubahan Admin (UAC)"** on-demand melalui jendela UAC Windows resmi.
4. **Riwayat & Laporan Pembersihan (Activity Log):**
   - Menyimpan riwayat sesi pembersihan secara lokal (JSON di folder data lokal proyek/user): tanggal, item yang dibersihkan, jumlah file, total GB yang dibebaskan, dan ruang bebas Disk sebelum vs sesudah.
5. **Simpel & Mudah Dibagikan ke Banyak Orang:**
   - Bahasa Indonesia yang hangat, jelas, bebas jargon menakutkan sebagai bahasa utama (dengan toggle Bahasa Inggris opsional).
   - Launcher 1-klik (`CleanUrDrive.bat`) yang menyalakan backend lokal di port dinamis dan membuka UI langsung dalam mode jendela aplikasi desktop (`msedge --app=...` / `chrome --app=...`, fallback ke browser default).
   - Arsitektur frontend & backend terpisah bersih sehingga nanti mudah dibundel menjadi 1 file `.exe` (via Electron/Tauri) tanpa menulis ulang tampilan maupun mesin pemindai.

### Non-Goals
- Bukan pemindai antivirus / anti-malware.
- Bukan registry cleaner agresif (menghapus kunci registry acak sering merusak stabilitas Windows).
- Bukan "RAM Booster" yang membunuh proses sistem atau memaksa paging secara destruktif.
- Tidak mengirim data, analitik, atau telemetri apa pun ke server eksternal (100% offline/lokal).
- Tidak mendukung macOS/Linux pada versi 1.0 (fokus penuh pada Windows 10/11 agar deteksi & keamanannya akurat).

### Anti-Goals (Failure Conditions)
- Menghapus satu pun file pribadi, tugas kuliah, proyek, password, bookmark, atau file inti OS.
- Konsumsi RAM aplikasi Clean Ur Drive sendiri berlebihan (>250 MB) sehingga memperberat laptop 8 GB RAM.
- Tampilan rumit seperti panel admin jadul penuh angka mentah tanpa panduan bagi pengguna awam.
- Membuka celah keamanan lokal (misalnya API hapus file yang bisa dipanggil dari tab web lain melalui CSRF atau binding ke `0.0.0.0`).

---

## 3. Constraints & Security Architecture

1. **Local-Only Binding + Session Auth Token:**
   - Backend HTTP hanya bind ke `127.0.0.1` pada port kosong dinamis (default mencoba `3847` lalu fallback port acak tersedia).
   - Setiap kali server menyala, backend menghasilkan `SESSION_TOKEN` acak 32-byte (crypto). Token dikirim ke launcher URL fragment/initial bootstrap dan wajib dikirim sebagai header `X-CleanUrDrive-Token` pada setiap request mutasi (`POST`/`DELETE`), plus validasi ketat header `Origin`/`Host` (`127.0.0.1` / `localhost` saja) untuk mencegah serangan CSRF/DNS rebinding dari situs eksternal di browser.
2. **Strict Target Registry & Path Guard (Defense in Depth):**
   - Frontend **tidak pernah** mengirim path arbitrer untuk dihapus! Frontend hanya mengirim daftar `targetId` (misal `["npm-cache", "capcut-cache", "edge-cache"]`) atau untuk Tier 2 `downloads-installers`, daftar nama file `.exe`/`.msi` yang terverifikasi berada tepat di root `%USERPROFILE%\Downloads`.
   - Backend menyelesaikan path aktual secara internal, memvalidasi tidak ada path traversal (`..`), menolak symlink/reparse point, dan memverifikasi terhadap hard-coded Denylist (`System32`, `Documents`, `Pictures`, `Videos`, `Desktop`, `CapCut\User Data\Projects`, `Code\User`, dll.).
3. **Graceful File Locking:**
   - File cache yang sedang digunakan aplikasi lain otomatis dilewati (*skipped*) tanpa menghentikan proses pembersihan atau melempar crash.
4. **No External Heavy Binaries Required:**
   - Memanfaatkan toolchain lokal yang sudah tersedia (`Node.js v24.11.1`, `npm`, serta PowerShell + .NET bawaan Windows 10/11).
   - Kompatibel dengan skrip Fase 1 yang sudah ada (`monitor-taskmanager.ps1` & `scripts/apply_admin_optimizations.ps1`) tanpa merusaknya.

---

## 4. Approaches Considered

| Pendekatan | Kelebihan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **1. Web Desktop GUI Modern (React + Vite + Tailwind + Backend Node.js/PowerShell + App Window Mode)** | UI sangat modern, interaktif, & mudah dipakai orang awam; hemat RAM di laptop 8 GB (memakai WebView/Edge bawaan Windows); langsung jalan di `Node.js v24` tanpa instal Rust/VS Build Tools; siap dibundel ke `.exe` (Electron/Tauri) nanti tanpa tulis ulang | Untuk dibagikan ke komputer tanpa Node.js, pengguna perlu Node.js atau menunggu paket `.exe` di tahap packaging | **Dipilih oleh User** |
| **2. Electron Standalone `.exe`** | Langsung 1 file installer `.exe` tanpa prasyarat bagi penerima | Ukuran build ~100 MB, butuh unduh binary Electron, & konsumsi RAM lebih tinggi (~150–250 MB) di laptop 8 GB | Tidak dipilih untuk v1 (opsi packaging masa depan) |
| **3. Python + PyWebView + PyInstaller** | Ukuran relatif kecil & hemat RAM | Setup packaging PyInstaller + ekosistem frontend kurang seamless dibanding React/Vite/Tailwind | Tidak dipilih |

---

## 5. Architecture & User Experience Design

### High-Level Architecture
```
[Launcher: CleanUrDrive.bat]
       │  starts Node server on 127.0.0.1:<port> with random SESSION_TOKEN
       │  opens Edge/Chrome in --app=http://127.0.0.1:<port>/?token=...
       ▼
[Frontend: React + Vite + Tailwind CSS (built static assets served by Node)]
   ├── Tab 1: Ringkasan & Task Manager Live (CPU, RAM, Disk, Sparkline, Top Apps, Legakan RAM)
   ├── Tab 2: Pembersih Disk (Scan 3-Tier, Filter Aman/Opsional, Preview Detail, Dry-Run, Modal Konfirmasi)
   ├── Tab 3: Startup & Service (Toggle Startup Reversible, Daftar Service Non-Esensial + Opsi Admin UAC)
   └── Tab 4: Riwayat & Pengaturan (Log sesi pembersihan, Bahasa ID/EN, Mode Simulasi)
       │  REST API + SSE (X-CleanUrDrive-Token + Origin check)
       ▼
[Backend: Node.js Local API Server (server/)]
   ├── SystemMetricsService  ──▶ PowerShell/CIM/Process collector (cached & throttled)
   ├── DiskScannerService    ──▶ .NET Ultra-fast read-only scanner via Target Registry
   ├── SafeCleanerService    ──▶ Strict Allowlist + Path Guard + CapCut Active-Version Guard + Dry-Run
   ├── StartupRamService     ──▶ HKCU StartupApproved toggle + Win32 EmptyWorkingSet + Curated Service & HKLM Admin UAC helper
   └── HistoryStore          ──▶ Local JSON log (.data/history.json & .data/service-backups.json)
```

### Visual & UX Direction
- **Gaya Desain:** *Clean Utility / Modern Nordic Light & Crisp Dark* — terang dan menenangkan secara default (atau ikut tema OS), aksen warna fungsional yang jelas (Biru/Teal untuk kesehatan sistem, Hijau Emerald untuk **Tier 1 Aman**, Kuning Amber untuk **Tier 2 Tinjau Dulu**, Merah Rose hanya untuk peringatan kritis / **Zona Dilindungi**). Tidak ada efek neon gelap yang melelahkan mata.
- **Ramah Pemula:**
  - Di halaman utama ada kartu **Skor Kesehatan Laptop** + tombol utama **"Pindai Sampah Aman"** agar orang awam tahu langkah pertama dalam 1 detik.
  - Setiap kategori sampah disertai badge keamanan + kalimat singkat dalam bahasa sehari-hari (contoh: *"Cache sementara browser Edge. Password, bookmark, dan akun login Anda tetap aman."*).
  - Saat pembersihan berjalan, tampil progress real-time per kategori + perayaan hasil yang jelas ("Berhasil membebaskan X GB — Disk C: kini Y% bebas!").

### Decided vs. Left to the Builder
**Sudah diputuskan (jangan diubah tanpa konfirmasi user):**
- Pendekatan 1: React + Vite + Tailwind CSS frontend + Node.js lokal backend + launcher App Window (`CleanUrDrive.bat`).
- Sistem keamanan 3-Tier + strict `targetId` allowlist + Path Guard + `127.0.0.1` + session token.
- 4 area navigasi utama: *Dashboard/Task Manager*, *Pembersih Disk*, *Startup & RAM*, dan *Riwayat*.
- Bahasa Indonesia sebagai bahasa utama UI.
- Tidak merusak skrip Fase 1 yang sudah dibuat (`monitor-taskmanager.ps1`, `scripts/apply_admin_optimizations.ps1`).
- Konfigurasi repo mengikuti `setup-matt-pocock-skills` (`AGENTS.md`, `docs/agents/issue-tracker.md` Local Markdown `.scratch/`, `docs/agents/domain.md` single-context).

**Diserahkan kepada Builder:**
- Struktur folder internal (`client/`, `server/`, `shared/`) dan pemilihan TypeScript vs JavaScript (disarankan TypeScript untuk keamanan tipe pada `TargetRegistry` dan API contract).
- Pemilihan pustaka ikon & chart ringan (misalnya `lucide-react` + custom SVG sparkline agar bundle tetap super kecil dan cepat).
- Desain detail endpoint REST/SSE, format respons JSON, interval throttle polling metrik (disarankan 2–3 detik, pause otomatis saat tab tidak terlihat / `document.hidden`).
- Strategi penulisan unit & integration test (menggunakan `node:test` atau `vitest`) khususnya untuk **Path Security Guard**, **Dry-Run**, **CapCut Active-Version Guard**, **Token/Origin Auth middleware**, dan **Target Registry**.
- Penanganan pembersihan item yang butuh Admin (misalnya membuat helper elevation UAC on-demand yang menjalankan hanya target admin terpilih dan mengembalikan hasilnya ke UI).
