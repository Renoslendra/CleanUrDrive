# DESIGN.md — Kandidat C: Spatial Care Studio

> **Inspirasi:** CleanMyMac + Apple macOS Sequoia Storage + Refero Quiet Luxury  
> **Mode:** Operate + Guided Consumer Care  
> **Pesan Visual:** *"Paling ramah untuk orang awam & keluarga — terasa mahal, jernih, menenangkan, dengan alur 1-panggung yang langsung membimbing pengguna langkah demi langkah."*

---

## 1. Visual Thesis & Signature Move

- **Thesis:** Menggabungkan **sidebar kontras gelap-elegans** (*Committed Deep Navy-Slate Rail*) dengan **panggung kerja porcelen cerah-sejuk** yang sangat mudah dibaca siapa pun (termasuk pengguna non-teknis).
- **Signature Move:**
  1. **Unified Smart-Care Stage + Interactive Storage Donut & Legend:** Panggung utama menampilkan peta visual penyimpanan (donat bersegmen dengan interaksi hover + rincian ruang terpakai vs bebas) berdampingan dengan aksi langsung *Smart Scan* dan *Legakan RAM* — tidak terpecah jadi kartu kecil-kecil!
  2. **Progressive Disclosure 3-Tier Vault:** Di layar Pembersih Disk, pengguna awam cukup melihat 3 grup ramah (*Aman Dibersihkan*, *Perlu Cek Dulu*, *Dijamin Aman/Terkunci*), dan bisa membuka rincian file per kategori secara halus dengan *accordion* rapi.
  3. **Bottom Collector Bar (ala DaisyDisk):** Bilah kaca halus di bagian bawah yang otomatis muncul saat ada item dipilih, memperlihatkan estimasi ruang yang akan kembali + tombol konfirmasi tegas.

---

## 2. Color Tokens (High-Contrast Committed Shell)

| Token | Hex / Value | Penggunaan |
| :--- | :--- | :--- |
| `--bg-rail` | `#131824` | Sidebar navigasi gelap-navy berkarakter (*Committed Shell*) |
| `--rail-active` | `rgba(255, 255, 255, 0.11)` | Pill menu aktif di sidebar gelap |
| `--bg-canvas` | `#EFF2F7` | Latar kanvas porcelen dingin |
| `--bg-surface` | `#FFFFFF` | Panel kerja bersih dengan radius `16px` & shadow lembut ber-offset |
| `--border-subtle` | `#DCE2EC` | Pembatas halus |
| `--ink-primary` | `#0F172A` | Teks utama |
| `--ink-secondary` | `#4B5565` | Deskripsi hangat |
| `--accent-cobalt` | `#2563EB` | Aksi utama (Pindai / Bersihkan) |
| `--accent-cobalt-hover` | `#1D4ED8` | Hover tombol utama |
| `--tier1-safe` | `#059669` | Emerald untuk Tier 1 Aman |
| `--tier2-review` | `#D97706` | Amber untuk Tier 2 Tinjau Dulu |
| `--tier3-locked` | `#E11D48` | Rose untuk Zona Dilindungi |

*(Varian Dark Mode: Rail `#0B0F17`, Canvas `#101520`, Surface `#161D2C`, Border `#232D42`, Cobalt `#3B82F6`).*

---

## 3. Typography & Spacing

- **UI Sans:** `'Satoshi', 'Segoe UI Variable Display', 'Inter', system-ui, sans-serif` — modern, ramah, lembut tapi tetap presisi.
- **Data / Numbers:** `'JetBrains Mono', 'Cascadia Mono', Consolas, monospace` (`tabular-nums`).
- **Spacing:** Lapang (`24px` gutter utama, `16px` padding kartu), fokus kuat pada keterbacaan bagi pengguna awam yang takut salah klik.

---

## 4. Motion Grammar

- **Kurva:** Smooth spatial spring `cubic-bezier(0.22, 1, 0.36, 1)` (`220ms–320ms`).
- **Momen Terkarya:** Transisi halus dari tampilan *Idle Smart-Care* ke *Scan Result Breakdown*, serta kemunculan lembut *Bottom Collector Bar* saat pengguna mencentang kategori.

---

## 5. Honest Risk
- Lebih dekat ke bahasa visual aplikasi konsumen mainstream (CleanMyMac / macOS), sehingga sangat mudah diterima pengguna awam, meski tidak se-eksperimental Kandidat B (Braun) atau se-tajam Kandidat A (Linear/Raycast).
