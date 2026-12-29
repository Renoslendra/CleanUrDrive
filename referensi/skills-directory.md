# Katalog Skill Desain (`skills.sh` & Instalasi Lokal)

Hasil audit `/find-skills` untuk meningkatkan kualitas UI/UX Clean Ur Drive v2.0:

## Skill Desain Berreputasi Tinggi yang Sudah Terpasang di Laptop Anda

| Skill | Sumber Reputasi | Status Lokal | Kegunaan di Redesign v2.0 |
| :--- | :--- | :--- | :--- |
| **`impeccable`** (v4.12.1) | `pbakaus/impeccable` (Top UI/UX skill di `skills.sh`) | **Terpasang** (`.gemini/config/skills/impeccable`) | Rubrik anti-AI-slop (`craft-floor.md`), aturan `Operate` mode (`mode-operate.md`), disiplin tipografi, warna, dan tata letak. |
| **`ui-ux-pro-max`** | `nextlevelbuilder/ui-ux-pro-max` | **Terpasang** (`.agents/skills/ui-ux-pro-max`) | Database 79 styles, 192 product palettes, 74 font pairings, 119 UX guidelines, dan pre-delivery checklist. |
| **`frontend-design`** | `anthropics/skills` | **Terpasang** (`.agents/skills/frontend-design`) | Arah estetika berkarakter, penulisan copy antarmuka, dan penolakan template generik. |
| **`web-design-guidelines`** | `vercel-labs/agent-skills` | **Terpasang** (`.agents/skills/web-design-guidelines`) | Audit kesesuaian interaksi web, responsivitas, dan detail komponen. |
| **`accessibility`** | Standar WCAG 2.2 | **Terpasang** (`.gemini/config/skills/accessibility`) | Kontras ≥ 4.5:1, navigasi keyboard, focus ring jelas, dan `prefers-reduced-motion`. |

## Catatan Keamanan `skills.sh`
- Seluruh skill inti UI/UX papan atas di atas **sudah tersedia lokal** dan berasal dari sumber resmi/bereputasi (`pbakaus`, `anthropics`, `vercel-labs`).
- Terkait insiden keamanan *supply chain* (**LeaderboardCoup**) pada skill pihak ketiga tidak dikenal di `skills.sh`, kita **tidak perlu** menginstal paket skill tak terverifikasi baru dari sumber asing.
- Untuk format `DESIGN.md` (dari ekosistem `designmd.ai` / `getdesign.md`), kita menyusun file `DESIGN.md` asli dan transparan langsung di dalam repositori ini.
