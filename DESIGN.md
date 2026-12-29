# DESIGN.md — Clean Ur Drive v2.0 (Obsidian Precision Studio)

**Mode:** Operate (High-Precision Windows Desktop Utility)  
**Visual Lineage:** Linear luminance layering + Raycast command chrome + DaisyDisk proportional storage mapping  
**Reference Archive:** `referensi/01-obsidian-studio.DESIGN.md`

---

## 1. Visual Thesis

Clean Ur Drive v2.0 replaces generic light-gray SaaS cards with a calibrated dark-first desktop instrument shell (with an equally disciplined crisp Light Mode toggle). Depth comes from subtle luminance steps and `1px` specular hairlines rather than heavy drop shadows. Every visual element earns its place by answering one question fast: *"Where is my SSD and RAM going right now, and what is 100% safe to reclaim?"*

### Signature Moves
1. **Interactive Proportional Storage Ribbon (DaisyDisk-inspired):** A live horizontal segmented storage map breaking down the primary drive into System/Protected, Browser Cache, GPU/App Cache, Developer Cache, Tier 2 Review, and Free Space. Hover shows exact byte telemetry; clicking a segment filters the cleaner list.
2. **Master-Detail Split Cleaner + Bottom Collector Dock:** Replaces long card stacks with a dense, size-sorted master list on the left, a live Path & Safety Inspector on the right, and a persistent Collector Dock at the bottom tracking immediate freed bytes separately from Recycle Bin bytes.
3. **Command Palette (`Ctrl+K`, Raycast-inspired):** Instant keyboard-driven navigation, scan/RAM-trim actions, Dry-Run/theme/language toggles, and live process search.
4. **Top Live Telemetry Strip:** Keeps live CPU, RAM, and Free Disk readouts visible in one compact bar without wasting half the viewport on three uniform metric cards.

---

## 2. Color System

### Dark Theme (Default — Obsidian Luminance Ladder)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090A0D` | Deepest app floor (cool charcoal, never flat `#000000`) |
| `--bg-rail` | `#0D0F14` | Sidebar navigation & top telemetry strip |
| `--bg-surface` | `#12151C` | Primary panels, split panes, tables |
| `--bg-elevated` | `#191D27` | Active rows, hover states, Command Palette, keycaps |
| `--bg-inset` | `#0A0C10` | Code/path boxes, chart well, inputs |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | Universal `1px` structural hairline |
| `--border-strong` | `rgba(255, 255, 255, 0.14)` | Focused inputs, elevated panels |
| `--specular-top` | `inset 0 1px 0 rgba(255, 255, 255, 0.07)` | Crisp top-edge elevation cue |
| `--ink-primary` | `#F4F5F8` | Primary headings & active text |
| `--ink-secondary` | `#9CA3B2` | Descriptions & table metadata |
| `--ink-muted` | `#636A79` | Passive labels, secondary units |
| `--cta-bg` / `--cta-ink` | `#F7F8FA` / `#090A0D` | Single high-contrast primary action per view |
| `--tier-safe` | `#34D399` | Tier 1 Safe Caches & healthy signals |
| `--tier-review` | `#FBBF24` | Tier 2 Review / Recycle Bin & warning states |
| `--tier-locked` | `#FB7185` | Tier 3 Hard-Blocked Protected Zones & critical alerts |
| `--series-ram` | `#60A5FA` | RAM telemetry & browser cache segment |
| `--series-dev` | `#A78BFA` | Developer cache segment |

### Light Theme (Precision Alabaster Variant)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F5F6F8` | Clean neutral canvas |
| `--bg-rail` | `#ECEEF2` | Slightly cooler sidebar rail |
| `--bg-surface` | `#FFFFFF` | Primary panels & tables |
| `--bg-elevated` | `#F1F3F6` | Hover & active surfaces |
| `--bg-inset` | `#F7F8FA` | Path boxes & chart well |
| `--border-hairline` | `#DFE3EA` | Crisp `1px` hairline |
| `--ink-primary` | `#0E1116` | Primary text |
| `--ink-secondary` | `#4C5564` | Body & secondary text |
| `--cta-bg` / `--cta-ink` | `#111318` / `#FFFFFF` | Single high-contrast primary action |

---

## 3. Typography & Browser Chrome

- **UI Sans:** `'Segoe UI Variable Text', 'Inter', system-ui, -apple-system, sans-serif` with OpenType `cv01`, `ss03`.
- **Headings:** `'Segoe UI Variable Display', 'Inter', system-ui, sans-serif`, tight tracking `-0.025em`, fixed rem scale (`20px` view title, `14px` panel header, `13px` body/rows).
- **Telemetry & Paths:** `'Cascadia Mono', 'JetBrains Mono', Consolas, monospace` with `font-variant-numeric: tabular-nums`.
- **Browser Surfaces:** Custom slim scrollbars (`8px`), themed text selection tint, crisp `2px` focus-visible rings, and `prefers-reduced-motion` support.

---

## 4. Motion Grammar

- Standard transitions: `150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)`.
- No gratuitous page-load choreography; motion communicates state (live storage ribbon expansion, Command Palette reveal, Collector Dock slide-up, smooth progress updates).
