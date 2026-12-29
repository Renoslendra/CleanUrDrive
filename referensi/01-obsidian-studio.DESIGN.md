# DESIGN.md — Kandidat A: Obsidian Precision Studio

> **Inspirasi:** Linear + Raycast + DaisyDisk (`designmd.ai` / `getdesign.md` / `styles.refero.design`)  
> **Mode:** Operate (High-Precision Desktop Utility)  
> **Pesan Visual:** *"Cepat, tajam, gelap berlapis seperti instrumen pro macOS/Windows modern — zero clutter, kontrol penuh di ujung jari."*

---

## 1. Visual Thesis & Signature Move

- **Thesis:** Membuang total kartu abu-abu SaaS dan menggantinya dengan **desktop shell gelap berlapis luminansi** (bukan hitam polos + neon!) tempat seluruh penyimpanan disk terlihat dalam satu pandangan visual yang hidup.
- **Signature Move:**
  1. **Interactive Storage Sunburst / Segmented Ribbon (ala DaisyDisk):** Visualisasi proporsional yang memecah penyimpanan Anda berdasarkan keluarga kategori (*Browser*, *Developer*, *GPU Shader*, *CapCut/App*, *Installers*, *Sistem & Pribadi*, *Ruang Bebas*). Hover langsung menampilkan tooltip presisi & menyorot barisnya; klik langsung memfilter daftar!
  2. **Master-Detail Split Cleaner + Bottom Collector Dock:** Daftar kategori padat di kiri (diurutkan dari terbesar), panel inspeksi & preview file/path di kanan, serta *Collector Dock* di bawah layar yang menghitung total ruang siap dibebaskan secara real-time.
  3. **Command Palette (`Ctrl+K`) ala Raycast:** Akses instan ke Pindai Disk, Legakan RAM, ganti bahasa, cari proses Task Manager, atau loncat ke kategori mana pun.

---

## 2. Color Tokens (Luminance Ladder — Bukan True Black)

| Token | Hex / Value | Penggunaan |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090A0D` | Lantai dasar aplikasi (arang dingin sangat dalam) |
| `--bg-rail` | `#0E1015` | Sidebar navigasi & top command strip |
| `--bg-surface` | `#13161D` | Panel utama, inspector, tabel |
| `--bg-elevated` | `#1B1F29` | Hover baris, dropdown, Command Palette, keycap |
| `--border-hairline` | `rgba(255, 255, 255, 0.075)` | Garis pemisah presisi `1px` |
| `--border-specular` | `rgba(255, 255, 255, 0.14)` | Highlight tepi atas `inset 0 1px 0` ala macOS/Raycast |
| `--ink-primary` | `#F4F5F8` | Teks utama & judul |
| `--ink-secondary` | `#9CA3B2` | Deskripsi & metadata |
| `--ink-muted` | `#636A79` | Label pasif, timestamp |
| `--cta-primary-bg` | `#F7F8FA` | Tombol primer kontras tinggi (teks `#090A0D`, maks 1 per layar!) |
| `--tier1-safe` | `#34D399` | Hijau emerald lembut untuk Tier 1 Aman |
| `--tier2-review` | `#FBBF24` | Amber presisi untuk Tier 2 Tinjau Dulu |
| `--tier3-locked` | `#FB7185` | Rose untuk Zona Dilindungi & alert kritis |
| `--data-cobalt` | `#60A5FA` | Seri data RAM / Sistem |
| `--data-violet` | `#A78BFA` | Seri data Developer Cache (hanya pada peta segmen) |

*(Tersedia pula varian Light Mode presisi `#F7F8FA` / `#FFFFFF` / border `#E4E7EC` / CTA `#111318` apabila pengguna menekan toggle tema).*

---

## 3. Typography & Density

- **UI Sans:** `'Geist', 'Segoe UI Variable', 'Inter', system-ui, sans-serif` (fitur OpenType `cv01`, `ss03`, tracking judul `-0.025em`, skala rapat 1.15x).
- **Data / Telemetry / Path:** `'Geist Mono', 'Cascadia Mono', Consolas, monospace` dengan `font-variant-numeric: tabular-nums`.
- **Skala tetap (`Operate` mode):** Judul layar `20px` SemiBold, judul panel `13px` SemiBold, body `13.5px`, tabel proses `12.5px`, angka telemetri utama `26–32px` SemiBold mono.

---

## 4. Motion Grammar (Terinspirasi MotionSites & Raycast)

- **Kurva:** `cubic-bezier(0.16, 1, 0.3, 1)` durasi `160ms–220ms` (cepat, presisi, tanpa lamban).
- **Momen Terkarya:** Saat memindai disk, bar segmen storage meluas proporsional mengikuti byte yang ditemukan; saat tombol **Legakan RAM** ditekan, bar RAM menyusut mulus dengan delta badge `+XXX MB`.

---

## 5. Honest Risk
- Estetika gelap-presisi sangat disukai developer dan pengguna modern, namun beberapa pengguna awam yang terbiasa tema terang mungkin perlu menemukan toggle *Light Mode* (yang tetap kita sediakan jelas di rail bawah).
