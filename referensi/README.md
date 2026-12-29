# Referensi Desain UI/UX — Clean Ur Drive v2.0

Folder ini berisi koleksi riset desain sistem, audit anti-AI-slop, katalog skill, dan 3 kandidat blueprint `DESIGN.md` untuk merancang ulang antarmuka **Clean Ur Drive** agar terasa seperti aplikasi desktop komersial kelas dunia — bukan template SaaS generik buatan AI.

---

## 1. Sumber Referensi Utama

| Sumber | URL | Peran untuk Clean Ur Drive |
| :--- | :--- | :--- |
| **DESIGN.md Directory** | https://designmd.ai/ | Katalog sistem desain terbuka (`DESIGN.md`) untuk aplikasi desktop & web modern (Linear, Raycast, Vercel, Stripe, Apple). |
| **DESIGN.md Pro** | https://getdesign.md/design-md-pro | Pola struktur token `DESIGN.md` (surface ladder, border hairlines, typography scale, component anatomy) agar kode konsisten dengan sistem desain. |
| **Dribbble UI/UX** | https://dribbble.com/tags/ui-ux-design | Inspirasi visualisasi *disk cleaner*, *storage analyzer*, dan *system monitor* (radial storage ring, breakdown proporsional, status health, collector dock). |
| **Refero Styles** | https://styles.refero.design/ | Koleksi gaya antarmuka produk nyata (*Quiet Luxury*, *Precision Dark*, *Tactile Utility*, *Bento Structure*) dengan disiplin warna & spasi ketat. |
| **MotionSites.ai** | https://www.motionsites.ai/ | Referensi koreografi gerak & micro-interaction (*spatial continuity*, kurva Apple-like `cubic-bezier(0.16, 1, 0.3, 1)`, feedback taktil sub-200ms). |
| **The Agent Skills Directory** | https://www.skills.sh/ | Direktori skill desain agen (`pbakaus/impeccable`, `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines`). |

---

## 2. Produk Desktop Panutan (Category Benchmarks)

| Produk | Apa yang Kita Pelajari | Yang Tidak Kita Tiru |
| :--- | :--- | :--- |
| **DaisyDisk** | Peta penyimpanan interaktif (*Sunburst / Proportional Storage Ribbon*) & *Collector Dock* di bawah layar — pengguna langsung paham ruang SSD habis di mana dalam 1 detik. | Treemap kotak bertumpuk yang terlalu ramai untuk pengguna awam. |
| **CleanMyMac** | Bahasa manusia yang ramah, *progressive disclosure* (bukan langsung membuang path folder teknis ke wajah pengguna), dan momen perayaan hasil yang memuaskan. | Dekorasi visual yang terlalu "gamified" atau penuh gradien mengilap. |
| **Raycast** | Surface ladder gelap presisi, tombol aksi primer kontras tajam (`#FFFFFF` di atas gelap), *Command Palette (`Ctrl+K`)*, dan *keycap* shortcut. | Antarmuka yang hanya bisa dipahami power-user keyboard. |
| **Linear** | Kedalaman lewat tangga luminansi (bukan bayangan tebal), hairline `1px` tajam, kepadatan tabel yang enak dipindai, dan kecepatan transisi instan (`150ms`). | Terlalu banyak jargon manajemen proyek; di sini kita terapkan pada telemetri disk & proses. |
| **Braun / Teenage Engineering** | Permukaan matte taktil ala instrumen fisik presisi, satu warna sinyal fungsional (*Signal Orange*), struktur grid jujur, dan kontrol fisik yang jelas statusnya. | Skeuomorphism berlebihan yang mengorbankan aksesibilitas. |

---

## 3. Isi Folder `referensi/`

1. **[anti-ai-slop-audit.md](anti-ai-slop-audit.md)** — Bedah jujur 6 hal yang membuat UI v1 terlihat seperti *AI slop* berdasarkan rubrik `impeccable` & `ui-ux-pro-max`.
2. **[skills-directory.md](skills-directory.md)** — Peta skill desain dari `skills.sh` yang sudah terpasang di mesin ini + panduan keamanan.
3. **[01-obsidian-studio.DESIGN.md](01-obsidian-studio.DESIGN.md)** — **Kandidat A:** *Obsidian Precision Studio* (Linear + Raycast + DaisyDisk).
4. **[02-braun-tactile.DESIGN.md](02-braun-tactile.DESIGN.md)** — **Kandidat B:** *Tactile Industrial Instrument* (Dieter Rams / Braun / Teenage Engineering).
5. **[03-macos-spatial-clean.DESIGN.md](03-macos-spatial-clean.DESIGN.md)** — **Kandidat C:** *Spatial Care Studio* (CleanMyMac + macOS Sequoia + Refero).
6. **[preview-3-arah.html](preview-3-arah.html)** — **Papan Pratinjau Visual Interaktif** (klik ganda untuk membuka di browser secara offline dan membandingkan langsung 3 arah desain!).
