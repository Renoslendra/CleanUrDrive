# DESIGN.md — Clean Ur Drive v2.0 (Obsidian Precision Studio)

**Mode:** Operate (High-Precision Windows Desktop Utility)  
**Visual Lineage:** Linear luminance layering + Raycast command chrome + DaisyDisk proportional storage mapping  
**Reference Archive:** `referensi/01-obsidian-studio.DESIGN.md`

---

## 1. Visual Thesis

Clean Ur Drive v2.0 replaces generic light-gray SaaS cards with a calibrated dark-first desktop instrument shell (with an equally disciplined WCAG 2.2 AA Light Mode toggle). Depth comes from subtle luminance steps and `1px` specular hairlines rather than heavy drop shadows. Every visual element earns its place by answering one question fast: *"Where is my SSD and RAM going right now, and what is 100% safe to reclaim?"*

### Signature Moves
1. **Interactive Proportional Storage Ribbon (DaisyDisk-inspired):** A live horizontal segmented storage map breaking down the primary drive into System & Personal Files, Browser Caches, Temp/GPU & App Caches, Developer Caches, Tier 2 Review, and remaining Free Space. Hover or keyboard focus shows exact byte telemetry; clicking a segment filters the Disk Cleaner list directly (including jumping from Task Monitor into Disk Cleaner with that filter active).
2. **Master-Detail Split Cleaner + Bottom Collector Dock:** Replaces long card stacks with a dense, keyboard-accessible, size-sorted master list on the left, a live Path & Safety Inspector on the right (with synced Admin UAC queue toggle & direct Apply button), and a persistent Collector Dock at the bottom tracking immediate freed bytes separately from Recycle Bin bytes.
3. **Command Palette (`Ctrl+K`, Raycast-inspired):** Instant keyboard-driven combobox/listbox palette for navigation, disk scan, RAM trim, Dry-Run toggle, theme switch, and language switch (`ID` ↔ `EN`), with focus trapping and restoration.
4. **Top Live Telemetry Strip:** Keeps live CPU, RAM, and primary drive Free Space readouts visible in one compact sticky bar across every tab, paired with a 1-click **Free RAM** action and global dismissible status toast.

---

## 2. Color System (WCAG 2.2 AA Calibrated)

All text tokens maintain `>= 4.5:1` contrast on their target surfaces, and UI controls/graphical segments maintain `>= 3.0:1` across both themes (`client/src/index.css`).

### Dark Theme (Default — Obsidian Luminance Ladder)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090a0d` | Deepest app floor (cool charcoal, never flat `#000000`) |
| `--bg-rail` | `#0d0f14` | Sidebar navigation & top telemetry strip |
| `--bg-surface` | `#12151c` | Primary panels, split panes, tables |
| `--bg-elevated` | `#191d27` | Active rows, hover states, Command Palette, keycaps |
| `--bg-inset` | `#0a0c10` | Code/path boxes, chart well, inputs |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | Universal `1px` structural hairline |
| `--border-strong` | `rgba(255, 255, 255, 0.15)` | Focused inputs, elevated panels |
| `--specular-top` | `inset 0 1px 0 rgba(255, 255, 255, 0.075)` | Crisp top-edge elevation cue |
| `--ink-primary` | `#f4f5f8` | Primary headings & active text |
| `--ink-secondary` | `#a8b0bf` | Descriptions & table metadata |
| `--ink-muted` | `#8b94a7` | Passive labels, secondary units (`>= 5.5:1` AA) |
| `--cta-bg` / `--cta-ink` | `#f7f8fa` / `#090a0d` | Single high-contrast primary action per view |
| `--tier-safe` | `#34d399` | Tier 1 Safe Caches & healthy signals |
| `--tier-review` | `#fbbf24` | Tier 2 Review / Recycle Bin & warning states |
| `--tier-locked` | `#fb7185` | Tier 3 Hard-Blocked Protected Zones & critical alerts |
| `--series-ram` / `--series-browser` | `#60a5fa` / `#38bdf8` | RAM telemetry & browser cache segment |
| `--series-gpu-app` / `--series-dev` | `#34d399` / `#a78bfa` | Temp/GPU/App & Developer cache segments |
| `--series-system` | `#64748b` | System & personal files storage segment |
| `--badge-queued-ink` | `#a5b4fc` | Queued Admin UAC pill text |
| `--switch-knob-active` | `#090a0d` | High-contrast dark knob on bright active switches |

### Light Theme (Precision Alabaster Variant)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#f5f6f8` | Clean neutral canvas |
| `--bg-rail` | `#eceef2` | Slightly cooler sidebar rail |
| `--bg-surface` | `#ffffff` | Primary panels & tables |
| `--bg-elevated` | `#f1f3f6` | Hover & active surfaces |
| `--bg-inset` | `#f7f8fa` | Path boxes & chart well |
| `--border-hairline` | `#dfe3ea` | Crisp `1px` hairline |
| `--border-strong` | `#c2cbd6` | Focused inputs & elevated controls |
| `--specular-top` | `inset 0 1px 0 rgba(255, 255, 255, 0.9)` | Subtle bright top highlight |
| `--ink-primary` | `#0e1116` | Primary text |
| `--ink-secondary` | `#3f4857` | Body & secondary text |
| `--ink-muted` | `#525c6e` | Passive labels (`>= 5.7:1` AA on all light surfaces) |
| `--cta-bg` / `--cta-ink` | `#111318` / `#ffffff` | Single high-contrast primary action |
| `--tier-safe` | `#065f46` | Tier 1 Safe & healthy text (`>= 5.6:1` on soft pills) |
| `--tier-review` | `#92400e` | Tier 2 Review & warning text (`>= 5.8:1` on soft pills) |
| `--tier-locked` | `#be123c` | Tier 3 Protected & critical alert text |
| `--series-ram` / `--series-browser` | `#1d4ed8` / `#0369a1` | RAM telemetry & browser segment |
| `--series-gpu-app` / `--series-dev` | `#047857` / `#6d28d9` | Temp/GPU/App & Developer segments |
| `--series-review` / `--series-system` | `#b45309` / `#475569` | Tier 2 & System storage segments |
| `--badge-queued-ink` | `#3730a3` | Queued Admin UAC pill text |
| `--selection-bg` | `rgba(29, 78, 216, 0.18)` | Crisp text selection tint |

---

## 3. Typography & Browser Chrome

- **UI Sans:** `'Segoe UI Variable Text', 'Inter', system-ui, -apple-system, sans-serif` with OpenType `cv01`, `ss03`.
- **Headings:** `'Segoe UI Variable Display', 'Inter', system-ui, sans-serif`, tight tracking `-0.024em`, fixed rem scale (`20px` view title, `14px` panel header, `13px` body/rows).
- **Telemetry & Paths:** `'Cascadia Mono', 'JetBrains Mono', Consolas, monospace` with `font-variant-numeric: tabular-nums`.
- **Browser Surfaces:** Custom slim scrollbars (`8px`), themed text selection tint, crisp `2px` `:focus-visible` and `:focus-within` rings, minimum `24×24px` interactive targets (WCAG 2.5.8), and full `prefers-reduced-motion` support (`animation-iteration-count: 1`).

---

## 4. Motion Grammar

- Standard transitions: `150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)`.
- No gratuitous page-load choreography; motion communicates state (live storage ribbon expansion, Command Palette reveal, Collector Dock & Admin Deck slide-up, smooth progress updates).
