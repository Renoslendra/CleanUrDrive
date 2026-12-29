# Audit Anti-AI-Slop — Mengapa GUI v1 Terasa Generik & Cara Merombaknya

Evaluasi objektif terhadap `client/src/` v1.0 menggunakan rubrik `impeccable` (`craft-floor.md` + `mode-operate.md`) dan `ui-ux-pro-max`:

---

## 6 Pola "AI Slop" yang Terdeteksi pada GUI v1.0

| # | Masalah di GUI v1.0 | Mengapa Terasa AI Slop | Pengganti di GUI v2.0 |
| :--- | :--- | :--- | :--- |
| **1** | **Kanvas abu-abu `#F6F8FA` + kartu putih + 1 aksen teal `#0D9488`** | Ini pola *default* hampir semua dashboard SaaS buatan AI (*"grey screen with one accent colour"*). Tidak punya kepribadian produk desktop Windows. | Ganti total dengan **Committed Visual World** (pilih dari 3 kandidat `DESIGN.md`: Obsidian Studio, Braun Tactile, atau Spatial Care Studio). |
| **2** | **3 kartu metrik sama besar di atas (Ring Skor + CPU Sparkline + RAM Sparkline)** | Persis pola *hero-metric template* yang dilarang `craft-floor.md`: angka besar + label kecil + cincin + sparkline berdiri menggantikan konten nyata. | Ganti dengan **Unified Hardware Telemetry Strip** yang ringkas dan **Interactive Proportional Storage Map** (*Signature Move*) yang langsung menjawab "SSD saya habis untuk apa?". |
| **3** | **Tumpukan 24 kartu putih seragam di halaman Pembersih Disk** | *"Same-size cards of icon plus heading plus text as the page structure."* Pengguna harus scroll panjang dan tidak melihat proporsi ukuran antar kategori secara visual. | Ganti dengan **Master-Detail Split Workspace + Storage Proportion Bar** (kiri: daftar padat berurut berdasarkan ukuran dengan bar proporsional instan; kanan: panel inspeksi detail & daftar file tanpa perlu scroll jauh!). |
| **4** | **Modal pop-up untuk setiap konfirmasi & bar melayang kaku** | Modal memutus alur (*"Modal as first thought"*). Tombol konfirmasi terasa seperti dialog web biasa, bukan aplikasi desktop native. | Gunakan **Bottom Collector Dock** (ala DaisyDisk) yang hidup: memperlihatkan jumlah item terpilih, breakdown ukuran real-time, dan konfirmasi 2-tahap inline / slide-up yang tegas namun mulus. |
| **5** | **Tidak ada *Command Palette* & interaksi desktop nyata** | Aplikasi terasa seperti web form biasa. Tidak ada pencarian cepat (`Ctrl+K`), filter kategori instan, atau keyboard navigation. | Tambahkan **Command Bar (`Ctrl+K`)** untuk loncat antar tab, pindai disk, trim RAM, cari proses Task Manager, atau cari aplikasi startup dalam 1 detik! |
| **6** | **Permukaan browser default & motion datar** | Scrollbar default Windows kasar, transisi generik, tidak ada *spatial continuity* atau *tactile feedback* saat memindai / melegakan RAM. | Kustomisasi scrollbar halus sesuai palet, *selection tint*, kurva transisi `cubic-bezier(0.16, 1, 0.3, 1)`, dan *live scanning sweep* yang bermakna. |

---

## Prinsip Mutlak Redesign v2.0

1. **Product Truth Tetap 100% Sama:** Seluruh sistem keamanan backend (`127.0.0.1`, 256-bit session token, Tier 3 hard-block, CapCut `ProductInfo.xml` guard, Recycle Bin untuk `Downloads`, UAC allowlist) **tidak dikurangi sedikit pun**.
2. **Ramah Pemula Sekaligus Memuaskan Power User:** Orang awam langsung paham tombol pertama yang harus ditekan dan melihat peta penyimpanan yang jelas; power user mendapatkan `Ctrl+K`, tabel proses padat dengan filter/sort, dan inspektor path detail.
3. **Nol Dekorasi Kosong:** Setiap warna, animasi, dan grafik mengomunikasikan data atau status nyata — bukan hiasan.
