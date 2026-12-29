# DESIGN.md — Kandidat B: Tactile Industrial Instrument

> **Inspirasi:** Dieter Rams (Braun) + Teenage Engineering + Apple Hardware Utilities  
> **Mode:** Operate (Precision Tactile Desktop Instrument)  
> **Pesan Visual:** *"Seperti instrumen fisik presisi tinggi di meja kerja — jujur, terang matte yang sejuk di mata, sangat mudah dipahami orang awam, dan 0% mirip AI slop."*

---

## 1. Visual Thesis & Signature Move

- **Thesis:** Menolak total estetika "SaaS web dashboard" (baik putih polos maupun gelap neon). Antarmuka diperlakukan seperti **panel instrumen aluminium matte presisi** di mana setiap kontrol terasa kokoh, nyata, dan tidak ambigu.
- **Signature Move:**
  1. **Segmented Hardware Storage Gauge:** Pita kapasitas disk bergaya instrumen terkalibrasi (garis skala presisi `0% — 25% — 50% — 75% — 100%`) yang memisahkan ruang *Terpakai Sistem*, *Cache Aman (Hijau)*, *Tinjau Dulu (Amber)*, dan *Ruang Kosong*.
  2. **Single Signal Action (*Braun Signal Orange* `#E85D04`):** Seluruh antarmuka memakai netral aluminium matte & grafit; hanya **1 aksi primer** yang memakai tombol fisik oranye-sinyal dengan bevel halus dan efek tekan `translateY(1px)`.
  3. **Split-Pane Master-Detail + Recessed Telemetry Strip:** Tidak ada kartu besar seragam! Di atas ada *recessed LCD-inspired strip* padat (CPU, RAM, Pagefile, Uptime dalam satu baris presisi), di bawahnya langsung area kerja inti.

---

## 2. Color Tokens (Anodized Matte Chassis)

| Token | Hex / Value | Penggunaan |
| :--- | :--- | :--- |
| `--bg-chassis` | `#E8EAE6` | Rangka luar & rail navigasi (anodized matte aluminum) |
| `--bg-surface` | `#F4F5F2` | Permukaan panel kerja utama (off-white mineral, bukan cream) |
| `--bg-recessed` | `#DFE2DC` | Strip telemetri & kotak inset terukur |
| `--border-seam` | `#C7CCC3` | Garis sambungan mekanis `1px solid` yang tegas |
| `--border-subtle` | `#D7DBD3` | Pembatas baris tabel |
| `--ink-primary` | `#121517` | Tinta grafit pekat (kontras tinggi >12:1) |
| `--ink-secondary` | `#4A5250` | Teks deskripsi |
| `--ink-muted` | `#6E7774` | Skala & label sekunder |
| `--signal-orange` | `#E85D04` | **Satu warna aksi primer** (Scan / Bersihkan) — tidak untuk dekorasi |
| `--tier1-safe` | `#15803D` | Hijau instrumen untuk Tier 1 Aman |
| `--tier2-review` | `#B45309` | Amber hangat untuk Tier 2 Tinjau Dulu |
| `--tier3-locked` | `#BE123C` | Crimson untuk Zona Dilindungi & alert kritis |

*(Varian Dark Mode: Graphite Chassis `#161817`, Panel `#1E211F`, Recessed `#121413`, Seam `#2F3431`, Signal Orange `#F97316`).*

---

## 3. Typography & Controls

- **UI Sans:** `'Archivo', 'Segoe UI Variable', system-ui, sans-serif` — geometris-fungsional khas industrial signage, label kategori kecil `11px` uppercase `tracking-[0.08em]`.
- **Data / Readouts:** `'IBM Plex Mono', 'Cascadia Mono', Consolas, monospace` untuk semua angka GB, MB, %, dan path.
- **Tactile Buttons:** Bevel ringan (`box-shadow: 0 1px 0 rgba(255,255,255,0.6) inset, 0 1px 2px rgba(18,21,23,0.12)`), saat ditekan turun `1px` dengan transisi `90ms`.

---

## 4. Motion Grammar

- **Kurva:** Snappy mechanical `cubic-bezier(0.2, 0.8, 0.2, 1)` (`100ms–180ms`).
- **Momen Terkarya:** LED status hijau berkedip lembut saat koneksi lokal aktif; *segmented meter* mengisi petak demi petak secara presisi saat pemindaian berlangsung.

---

## 5. Honest Risk
- Tampilan industrial-tactile sangat orisinal dan paling anti-AI-slop, namun terasa lebih "mekanis/serius" dibanding tampilan glossy consumer seperti CleanMyMac.
