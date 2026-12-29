# Clean Ur Drive GUI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the v1.0 Windows 10/11 local desktop GUI application for **Clean Ur Drive** — combining live Task Manager monitoring, a structurally safe 3-tier disk cleaner with Dry-Run and Recycle Bin support, reversible Startup & Curated Service management, and a 1-click App Window launcher.

**Architecture:** A TypeScript Node.js v24 local backend bound strictly to `127.0.0.1` with a per-session random crypto token and `Origin`/`Host` anti-CSRF guards serves a built React + Vite + Tailwind CSS frontend. System metrics, ultra-fast .NET directory scanning, safe cache deletion, Win32 RAM working-set trimming, and on-demand UAC batch scripts are isolated behind strict allowlists and a hard-blocked Tier 3 Path Security Guard so the frontend can never pass arbitrary filesystem paths or shell strings.

**Tech Stack:** Node.js v24 (TypeScript via `tsx` / `tsc`), Express 5 (or native `http` + lightweight router), React 19, Vite 6, Tailwind CSS 4, `lucide-react`, Vitest, Windows PowerShell + .NET Win32 APIs.

**Spec:** [docs/superpowers/specs/2026-12-29-clean-ur-drive-gui-design.md](../specs/2026-12-29-clean-ur-drive-gui-design.md)

## Global Constraints

- Target OS: Windows 10 & Windows 11 (x64) using built-in PowerShell/.NET APIs; zero third-party kernel drivers and zero external telemetry (100% offline/local).
- Backend MUST bind strictly to `127.0.0.1` (default port `3847`, fallback dynamic free port) with a 32-byte random `SESSION_TOKEN` passed via URL fragment `#token=...` (stripped immediately via `history.replaceState`) and required as header `X-CleanUrDrive-Token` on mutating endpoints, plus strict `Host`/`Origin` validation.
- Frontend NEVER submits arbitrary deletion paths: only allowlisted `targetId` strings (or single root filenames `*.exe`/`*.msi` for `downloads-installers`).
- Tier 3 Denylist is 100% absolute in v1.0 (no `node_modules`/`.venv` carve-out inside personal folders).
- Tier 2 `downloads-installers` deletions MUST go to Windows Recycle Bin (`SendToRecycleBin`), with UI copy honestly noting full disk space is reclaimed after emptying Recycle Bin; Tier 1 pure caches delete directly.
- CapCut old-version deletion MUST read active `<full_appver>` from `ProductInfo.xml` and verify that active folder exists; fail closed (skip all versions) if missing or unreadable.
- Startup `HKCU` toggles work 1-click without Admin; `HKLM` startup toggles, Curated Known-Safe Services (`Auto -> Manual` + restore via `.data/service-backups.json`), and Admin caches (`C:\Windows\Temp`, NVIDIA system installer caches) batch into one on-demand Windows UAC elevation flow.
- Default UI language: warm, plain Indonesian (`id`) with optional English (`en`) toggle; memory footprint of the app itself should stay lean (<250 MB) and existing Phase 1 scripts (`monitor-taskmanager.ps1`, `Buka-Monitor-TaskManager.bat`, `scripts/apply_admin_optimizations.ps1`) MUST remain untouched and functional.

## Review Focus

1. **Path Traversal & Symlink Escape into Tier 3 Protected Data:** A crafted filename (e.g., `..\SKRIPSI\file.exe`, `sub\app.exe`) or NTFS junction/symlink pointing to `Documents` or `CapCut\User Data\Projects` must be rejected by `pathGuard` before any delete call. *(Pinned in Task 2 tests)*
2. **Corrupt or Missing CapCut `ProductInfo.xml`:** If `ProductInfo.xml` is missing, malformed XML, or references a folder that does not exist on disk, `resolveCapCutOldVersions` must return `[]` rather than deleting the user's active CapCut app. *(Pinned in Task 2 tests)*
3. **Locked Files & Partial Cleanup Failure:** Files currently held open by Edge/GPU/Defender (`EBUSY`/`EPERM`/`EACCES`) must be gracefully counted as `skipped` while remaining files finish cleaning and accurate before/after byte deltas are reported. *(Pinned in Task 3 tests)*
4. **Cross-Origin / Missing Token CSRF Attack from Another Browser Tab:** A `POST /api/clean` or `POST /api/admin/apply` request from `Origin: https://evil.example` or without matching `X-CleanUrDrive-Token` must be rejected with HTTP `403` before touching the filesystem or registry. *(Pinned in Task 1 & Task 5 tests)*
5. **Command Injection via Admin UAC Helper & Corrupt Local JSON Store:** Malicious or non-catalog service names / HKLM keys passed to `buildAdminBatchScript` must throw and never reach PowerShell; a corrupt `.data/history.json` or `.data/service-backups.json` must recover cleanly to empty state instead of crashing the UI. *(Pinned in Task 3 & Task 4 tests)*

---

## File Structure

```
Clean Ur Drive/
├── package.json                       # Scripts (dev, build, start, test, typecheck) & lean deps
├── tsconfig.json                      # Shared TS config (strict mode)
├── tsconfig.server.json               # Server build config
├── vite.config.ts                     # Frontend Vite + Tailwind CSS v4 + dev proxy
├── vitest.config.ts                   # Test runner config
├── .gitignore                         # Ignore node_modules, dist, .data, .scratch logs
├── CleanUrDrive.bat                   # 1-click Windows App Window launcher (Edge/Chrome --app)
├── README.md                          # User-friendly setup, usage & safety guide
├── shared/
│   └── types.ts                       # Single source of truth for API & UI TypeScript contracts
├── server/
│   ├── security.ts                    # Session token generator, timing-safe auth & Origin/Host guard
│   ├── pathGuard.ts                   # Tier 3 absolute denylist, symlink guard, CapCut & Downloads guards
│   ├── targetRegistry.ts              # 3-Tier safe disk target catalog (ID/EN copy, browser profile discovery)
│   ├── diskScanner.ts                 # Read-only fast scanner (PowerShell/.NET + injectable runner)
│   ├── safeCleaner.ts                 # Dry-run, permanent cache cleaner & Recycle Bin mover
│   ├── historyStore.ts                # Local JSON store for cleanup history & service backup states
│   ├── systemMetrics.ts               # Live Task Manager metrics collector, alerts & Win32 RAM trimmer
│   ├── startupServices.ts             # HKCU/HKLM Startup inspector, HKCU toggle & Curated Service catalog
│   ├── adminHelper.ts                 # Strict allowlisted PowerShell UAC batch script builder & runner
│   ├── app.ts                         # HTTP/SSE API router + static frontend serving
│   └── index.ts                       # 127.0.0.1 dynamic port binder & graceful shutdown entrypoint
├── client/
│   ├── index.html                     # App shell (Indonesian title, Plus Jakarta Sans / Inter font stack)
│   └── src/
│       ├── main.tsx                   # React root mount
│       ├── index.css                  # Tailwind v4 theme tokens (Nordic Light & Crisp Dark)
│       ├── lib/
│       │   ├── api.ts                 # Session token extractor (#token= -> replaceState), typed fetch & SSE
│       │   ├── format.ts              # Human-readable bytes, percentages & relative dates
│       │   └── i18n.ts                # Indonesian (default) & English dictionary
│       ├── components/
│       │   ├── Layout.tsx             # Sidebar nav, offline badge, theme/lang/dry-run toggles
│       │   ├── Sparkline.tsx          # Lightweight SVG real-time trend chart (CPU/RAM)
│       │   ├── DashboardTab.tsx       # Health score, CPU/RAM/Disk meters, Top Apps, Trim RAM CTA
│       │   ├── CleanerTab.tsx         # 3-Tier scanner, checkboxes, Downloads list, Confirmation Modal, Results
│       │   ├── StartupServicesTab.tsx # HKCU instant toggle, HKLM & Curated Services + Floating Admin UAC bar
│       │   └── HistoryTab.tsx         # Cleanup history timeline & cumulative freed stats
│       └── App.tsx                    # Top-level state, SSE subscription (pauses on document.hidden) & routing
└── tests/
    ├── security.test.ts               # Task 1: Token, Host, Origin CSRF tests
    ├── pathGuard.test.ts              # Task 2: Denylist, traversal, symlink, CapCut & Downloads tests
    ├── cleanerAndHistory.test.ts      # Task 3: Scanner, Dry-Run, locked file skip, Recycle Bin & HistoryStore tests
    ├── systemAndAdmin.test.ts         # Task 4: Metrics alerts, Curated Services backup & Admin script injection tests
    ├── api.integration.test.ts        # Task 5: Full HTTP/SSE endpoint integration tests on ephemeral port
    └── ui.smoke.test.tsx              # Task 6: Frontend confirmation gate, Dry-Run banner & i18n tests
```

---

### Task 1: Project Scaffolding, Shared Contracts & Security Middleware

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.server.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`
- Create: `shared/types.ts`
- Create: `server/security.ts`
- Test: `tests/security.test.ts`

**Interfaces:**
- Consumes: Node built-in `crypto`
- Produces:
  - `shared/types.ts`: `Language`, `RiskTier`, `DeleteMode`, `SystemSnapshot`, `ProcessGroupMetric`, `DiskDriveMetric`, `HealthAlert`, `DiskTargetDescriptor`, `DownloadInstallerItem`, `ScanTargetResult`, `ScanSummary`, `CleanRequest`, `CleanTargetOutcome`, `CleanResult`, `StartupEntry`, `ServiceCatalogItem`, `AdminAction`, `ActivityLogEntry`, `ServiceBackupRecord`
  - `server/security.ts`:
    - `createSessionToken(): string` (64 hex chars from 32 random bytes)
    - `validateHostHeader(hostHeader: string | undefined, expectedPort: number): boolean`
    - `validateOriginHeader(originHeader: string | undefined, expectedPort: number): boolean`
    - `validateSessionToken(provided: string | undefined, expected: string): boolean` (uses `crypto.timingSafeEqual`)
    - `createSecurityGuard(expectedToken: string, getPort: () => number): (req: SecurityCheckRequest) => { ok: true } | { ok: false; status: 403; reason: string }`

- [ ] **Step 1: Initialize Git repo (if missing), scaffold `package.json`, configs, `.gitignore`, and install dependencies**
  - Create `.gitignore` ignoring `node_modules/`, `dist/`, `.data/`, `*.log`, preserving Phase 1 scripts.
  - Create `package.json` (`"type": "module"`, scripts: `dev`, `build`, `start`, `test`, `typecheck`) with lean dependencies: `react`, `react-dom`, `lucide-react` and devDependencies: `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `tsx`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@types/react`, `@types/react-dom`, `@types/node`.
  - Run `npm install` (outside sandbox if network blocked).

- [ ] **Step 2: Create `shared/types.ts` defining all API and UI TypeScript contracts**

- [ ] **Step 3: Write failing security tests in `tests/security.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { createSessionToken, createSecurityGuard } from '../server/security.js';

describe('security guard', () => {
  it('generates 64-char hex token and rejects missing/wrong token on POST', () => {
    const token = createSessionToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const guard = createSecurityGuard(token, () => 3847);

    expect(guard({ method: 'POST', host: '127.0.0.1:3847', origin: 'http://127.0.0.1:3847', token: undefined })).toEqual({
      ok: false, status: 403, reason: 'INVALID_TOKEN',
    });
    expect(guard({ method: 'POST', host: '127.0.0.1:3847', origin: 'http://127.0.0.1:3847', token: 'wrong' })).toEqual({
      ok: false, status: 403, reason: 'INVALID_TOKEN',
    });
  });

  it('rejects cross-origin CSRF and invalid Host headers (Review Focus #4)', () => {
    const token = createSessionToken();
    const guard = createSecurityGuard(token, () => 3847);

    expect(guard({ method: 'POST', host: '127.0.0.1:3847', origin: 'https://evil.example', token })).toEqual({
      ok: false, status: 403, reason: 'INVALID_ORIGIN',
    });
    expect(guard({ method: 'GET', host: 'evil.example:3847', origin: undefined, token })).toEqual({
      ok: false, status: 403, reason: 'INVALID_HOST',
    });
    expect(guard({ method: 'POST', host: '127.0.0.1:3847', origin: 'http://127.0.0.1:3847', token })).toEqual({ ok: true });
  });
});
```

- [ ] **Step 4: Run test to verify it fails**
  - Run: `npx vitest run tests/security.test.ts`
  - Expected: FAIL (`server/security.js` does not exist)

- [ ] **Step 5: Implement `server/security.ts`**
  - Implement `createSessionToken`, `validateHostHeader`, `validateOriginHeader`, `validateSessionToken` (length check + `crypto.timingSafeEqual`), and `createSecurityGuard` (enforces Host on all requests, Origin if present on any request, and Token on all `/api/*` requests except static assets).

- [ ] **Step 6: Run test to verify it passes**
  - Run: `npx vitest run tests/security.test.ts`
  - Expected: PASS (all tests green)

- [ ] **Step 7: Commit**
  - `git add .gitignore package.json package-lock.json tsconfig.json tsconfig.server.json vite.config.ts vitest.config.ts shared/types.ts server/security.ts tests/security.test.ts`
  - `git commit -m "chore: scaffold project, shared types, and local-only security guard"`

---

### Task 2: Path Security Guard & Strict 3-Tier Target Registry

**Files:**
- Create: `server/pathGuard.ts`
- Create: `server/targetRegistry.ts`
- Test: `tests/pathGuard.test.ts`

**Interfaces:**
- Consumes: `shared/types.ts` (`DiskTargetDescriptor`, `RiskTier`, `DeleteMode`)
- Produces:
  - `server/pathGuard.ts`:
    - `isHardBlockedPath(targetPath: string, env: WindowsEnvPaths): boolean`
    - `assertSafeTargetPath(candidatePath: string, allowedRoot: string, env: WindowsEnvPaths): string` (throws `SecurityViolationError` on traversal, UNC/device prefix, Tier 3 denylist match, or symlink/reparse point)
    - `validateDownloadsInstallerName(fileName: string, downloadsDir: string, env: WindowsEnvPaths): string` (allows only bare filename ending in `.exe`/`.msi` directly inside `downloadsDir`, no path separators, not a symlink)
    - `resolveCapCutOldVersions(appsDir: string): string[]` (parses `ProductInfo.xml` `<full_appver value="..." />`, verifies active version dir exists, returns only other version subdir names; returns `[]` if missing/corrupt)
  - `server/targetRegistry.ts`:
    - `getWindowsEnvPaths(rawEnv?: NodeJS.ProcessEnv): WindowsEnvPaths`
    - `buildTargetCatalog(env: WindowsEnvPaths, options?: { discoverChromeProfiles?: (root: string) => string[] }): DiskTargetDescriptor[]`
    - `getProtectedZones(env: WindowsEnvPaths): Array<{ id: string; labelId: string; labelEn: string; path: string }>`

- [ ] **Step 1: Write failing tests in `tests/pathGuard.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isHardBlockedPath,
  assertSafeTargetPath,
  validateDownloadsInstallerName,
  resolveCapCutOldVersions,
} from '../server/pathGuard.js';
import { buildTargetCatalog } from '../server/targetRegistry.js';

describe('pathGuard & targetRegistry', () => {
  let tmpRoot: string;
  let env: any;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cud-guard-'));
    env = {
      userProfile: path.join(tmpRoot, 'Users', 'tester'),
      localAppData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local'),
      appData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Roaming'),
      tempDir: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local', 'Temp'),
      systemRoot: path.join(tmpRoot, 'Windows'),
      programData: path.join(tmpRoot, 'ProgramData'),
      programFiles: path.join(tmpRoot, 'Program Files'),
    };
    fs.mkdirSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'Apps', '9.8.0.4213'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'Apps', '9.5.0.4049'), { recursive: true });
  });

  afterEach(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  it('blocks Tier 3 protected paths and path traversal (Review Focus #1)', () => {
    expect(isHardBlockedPath(path.join(env.userProfile, 'Documents'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.appData, 'Code', 'User'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.systemRoot, 'System32'), env)).toBe(true);

    const cacheRoot = path.join(env.localAppData, 'CapCut', 'User Data', 'Cache');
    fs.mkdirSync(cacheRoot, { recursive: true });
    expect(() =>
      assertSafeTargetPath(path.join(cacheRoot, '..', 'Projects'), cacheRoot, env)
    ).toThrow(/SECURITY_BLOCKED/);
  });

  it('rejects symlinks/junctions pointing outside or to Tier 3 (Review Focus #1)', () => {
    const cacheRoot = path.join(env.localAppData, 'npm-cache');
    fs.mkdirSync(cacheRoot, { recursive: true });
    const linkPath = path.join(cacheRoot, 'escape-link');
    fs.symlinkSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), linkPath, 'junction');
    expect(() => assertSafeTargetPath(linkPath, cacheRoot, env)).toThrow(/REPARSE_POINT/);
  });

  it('validates Downloads installers strictly at root with .exe/.msi only', () => {
    const dl = path.join(env.userProfile, 'Downloads');
    fs.writeFileSync(path.join(dl, 'setup.exe'), 'bin');
    fs.writeFileSync(path.join(dl, 'notes.pdf'), 'doc');
    fs.writeFileSync(path.join(dl, 'SKRIPSI', 'tool.exe'), 'bin');

    expect(validateDownloadsInstallerName('setup.exe', dl, env)).toBe(path.join(dl, 'setup.exe'));
    expect(() => validateDownloadsInstallerName('notes.pdf', dl, env)).toThrow();
    expect(() => validateDownloadsInstallerName('SKRIPSI\\tool.exe', dl, env)).toThrow();
    expect(() => validateDownloadsInstallerName('..\\setup.exe', dl, env)).toThrow();
  });

  it('resolves CapCut old versions safely and fails closed on missing/corrupt XML (Review Focus #2)', () => {
    const appsDir = path.join(env.localAppData, 'CapCut', 'Apps');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]); // missing ProductInfo.xml -> fail closed

    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<packet><full_appver value="9.9.9.9999" /></packet>');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]); // active folder missing -> fail closed

    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<packet><full_appver value="9.8.0.4213" /></packet>');
    expect(resolveCapCutOldVersions(appsDir)).toEqual(['9.5.0.4049']);
  });

  it('builds complete Tier 1 and Tier 2 catalog with no Tier 3 paths', () => {
    const catalog = buildTargetCatalog(env);
    expect(catalog.some((t) => t.id === 'npm-cache' && t.tier === 1)).toBe(true);
    expect(catalog.some((t) => t.id === 'downloads-installers' && t.tier === 2 && t.deleteMode === 'recycle-bin')).toBe(true);
    for (const item of catalog) {
      for (const p of item.paths) {
        expect(isHardBlockedPath(p, env)).toBe(false);
      }
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/pathGuard.test.ts`
  - Expected: FAIL (`server/pathGuard.js` does not exist)

- [ ] **Step 3: Implement `server/pathGuard.ts` and `server/targetRegistry.ts`**
  - In `server/pathGuard.ts`: implement normalized case-insensitive Windows path comparison, hard-blocked Tier 3 list (Documents, Pictures, Videos, Music, Desktop, OneDrive, `Downloads\<any-subfolder>`, `CapCut\User Data\Projects`, `CapCut\Videos`, `Code\User`, `System32`, `SysWOW64`, `WinSxS`, browser `Login Data`/`Cookies`/`Bookmarks`/`IndexedDB`/`WebStorage`), `lstatSync().isSymbolicLink()` check, strict `ProductInfo.xml` regex/XML parser with active-dir existence guard, and root-only `.exe`/`.msi` validator.
  - In `server/targetRegistry.ts`: define all Tier 1 targets (`npm-cache`, `capcut-cache`, `capcut-old-versions`, `nvidia-shader-cache`, `gradle-caches`, `pip-cache`, `uv-cache`, `composer-cache`, `pnpm-store-prune` [runs `pnpm store prune` only when `pnpm` CLI is installed], `edge-cache`, `chrome-cache`, `brave-cache`, `vscode-cache`, `amd-shader-cache`, `user-temp`, `crash-dumps`, `downloaded-installations`, `admin-windows-temp`, `admin-nvidia-installers`) and Tier 2 targets (`downloads-installers` with `deleteMode: 'recycle-bin'`, `playwright-puppeteer-cache`, `ai-model-cache`, `roblox-cache`, `recycle-bin`), each with clear Indonesian & English descriptions ("Apa ini?" + "Dampak jika dihapus").

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run tests/pathGuard.test.ts`
  - Expected: PASS

- [ ] **Step 5: Commit**
  - `git add server/pathGuard.ts server/targetRegistry.ts tests/pathGuard.test.ts`
  - `git commit -m "feat: add Tier 3 Path Security Guard and 3-tier Target Registry"`

---

### Task 3: Fast Disk Scanner, Safe Cleaner (Dry-Run + Recycle Bin) & Local History Store

**Files:**
- Create: `server/diskScanner.ts`
- Create: `server/safeCleaner.ts`
- Create: `server/historyStore.ts`
- Test: `tests/cleanerAndHistory.test.ts`

**Interfaces:**
- Consumes: `shared/types.ts`, `server/pathGuard.ts`, `server/targetRegistry.ts`
- Produces:
  - `server/diskScanner.ts`:
    - `measureDirectorySafe(dirPath: string): Promise<{ bytes: number; fileCount: number }>` (skips reparse points/symlinks & inaccessible files)
    - `scanAllTargets(env: WindowsEnvPaths, options?: { catalog?: DiskTargetDescriptor[]; getRecycleBinStats?: () => Promise<{ bytes: number; fileCount: number }> }): Promise<ScanSummary>`
  - `server/safeCleaner.ts`:
    - `executeCleanup(req: CleanRequest, env: WindowsEnvPaths, deps?: { catalog?: DiskTargetDescriptor[]; sendToRecycleBin?: (filePath: string) => Promise<void>; emptyRecycleBin?: () => Promise<void>; getFreeDiskBytes?: () => Promise<number>; deleteFile?: (p: string) => Promise<void> }): Promise<CleanResult>`
  - `server/historyStore.ts`:
    - `createHistoryStore(dataDir: string)` returning `{ readHistory(): Promise<ActivityLogEntry[]>; appendHistory(entry: ActivityLogEntry): Promise<void>; readServiceBackups(): Promise<Record<string, ServiceBackupRecord>>; saveServiceBackup(record: ServiceBackupRecord): Promise<void>; removeServiceBackup(serviceName: string): Promise<void> }`

- [ ] **Step 1: Write failing tests in `tests/cleanerAndHistory.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanAllTargets } from '../server/diskScanner.js';
import { executeCleanup } from '../server/safeCleaner.js';
import { createHistoryStore } from '../server/historyStore.js';

describe('diskScanner, safeCleaner & historyStore', () => {
  let tmpRoot: string;
  let env: any;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cud-clean-'));
    env = {
      userProfile: path.join(tmpRoot, 'Users', 'tester'),
      localAppData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local'),
      appData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Roaming'),
      tempDir: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local', 'Temp'),
      systemRoot: path.join(tmpRoot, 'Windows'),
      programData: path.join(tmpRoot, 'ProgramData'),
      programFiles: path.join(tmpRoot, 'Program Files'),
    };
    fs.mkdirSync(path.join(env.localAppData, 'npm-cache', 'sub'), { recursive: true });
    fs.writeFileSync(path.join(env.localAppData, 'npm-cache', 'a.tgz'), Buffer.alloc(4096));
    fs.writeFileSync(path.join(env.localAppData, 'npm-cache', 'sub', 'locked.tgz'), Buffer.alloc(2048));
    fs.mkdirSync(path.join(env.userProfile, 'Downloads'), { recursive: true });
    fs.writeFileSync(path.join(env.userProfile, 'Downloads', 'old-setup.exe'), Buffer.alloc(8192));
  });

  afterEach(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  it('scans targets accurately and leaves all files untouched in dryRun mode', async () => {
    const scan = await scanAllTargets(env, { getRecycleBinStats: async () => ({ bytes: 0, fileCount: 0 }) });
    const npmItem = scan.targets.find((t) => t.id === 'npm-cache');
    expect(npmItem?.bytes).toBe(6144);
    expect(npmItem?.fileCount).toBe(2);

    const dry = await executeCleanup(
      { targetIds: ['npm-cache'], dryRun: true },
      env,
      { getFreeDiskBytes: async () => 100_000 }
    );
    expect(dry.dryRun).toBe(true);
    expect(dry.totalFreedBytes).toBe(6144);
    expect(fs.existsSync(path.join(env.localAppData, 'npm-cache', 'a.tgz'))).toBe(true);
  });

  it('gracefully skips locked files and sends Downloads installers to Recycle Bin (Review Focus #3)', async () => {
    const recycled: string[] = [];
    const lockedPath = path.join(env.localAppData, 'npm-cache', 'sub', 'locked.tgz');
    const result = await executeCleanup(
      { targetIds: ['npm-cache', 'downloads-installers'], downloadFiles: ['old-setup.exe'], dryRun: false },
      env,
      {
        getFreeDiskBytes: async () => 100_000,
        sendToRecycleBin: async (p) => { recycled.push(p); fs.unlinkSync(p); },
        deleteFile: async (p) => {
          if (p === lockedPath) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
          fs.unlinkSync(p);
        },
      }
    );
    const npmOutcome = result.outcomes.find((o) => o.targetId === 'npm-cache');
    expect(npmOutcome?.deletedFiles).toBe(1);
    expect(npmOutcome?.skippedFiles).toBe(1);
    expect(npmOutcome?.freedBytes).toBe(4096);
    expect(recycled).toEqual([path.join(env.userProfile, 'Downloads', 'old-setup.exe')]);
  });

  it('recovers cleanly when history.json is corrupt (Review Focus #5)', async () => {
    const dataDir = path.join(tmpRoot, '.data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'history.json'), '{broken json');
    const store = createHistoryStore(dataDir);
    expect(await store.readHistory()).toEqual([]);

    await store.appendHistory({
      id: 'run-1',
      timestamp: '2026-12-29T14:00:00Z',
      dryRun: false,
      totalFreedBytes: 4096,
      totalDeletedFiles: 1,
      totalSkippedFiles: 0,
      freeBeforeBytes: 1000,
      freeAfterBytes: 5096,
      targetIds: ['npm-cache'],
    });
    expect((await store.readHistory()).length).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/cleanerAndHistory.test.ts`
  - Expected: FAIL

- [ ] **Step 3: Implement `server/diskScanner.ts`, `server/safeCleaner.ts`, and `server/historyStore.ts`**
  - In `server/diskScanner.ts`: fast concurrent directory traversal skipping reparse points (`lstat`), plus root `Downloads` `.exe`/`.msi` enumerator and Windows Recycle Bin COM query helper.
  - In `server/safeCleaner.ts`: rejects unknown `targetId` and Admin-only targets (Admin targets are returned with `requiresAdmin: true` so the UI queues them for UAC); enforces `assertSafeTargetPath` before every delete; supports `dryRun`, graceful `EBUSY`/`EPERM`/`EACCES` skip, and Win32 `SendToRecycleBin` for `downloads-installers`.
  - In `server/historyStore.ts`: atomic write (temp file + rename) with corrupt JSON fallback and max 100 recent entries.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run tests/cleanerAndHistory.test.ts`
  - Expected: PASS

- [ ] **Step 5: Commit**
  - `git add server/diskScanner.ts server/safeCleaner.ts server/historyStore.ts tests/cleanerAndHistory.test.ts`
  - `git commit -m "feat: add Disk Scanner, Safe Cleaner with Dry-Run/Recycle Bin, and HistoryStore"`

---

### Task 4: Live System Metrics, Safe RAM Trimmer, Startup & Curated Services + Admin UAC Helper

**Files:**
- Create: `server/systemMetrics.ts`
- Create: `server/startupServices.ts`
- Create: `server/adminHelper.ts`
- Test: `tests/systemAndAdmin.test.ts`

**Interfaces:**
- Consumes: `shared/types.ts`, `server/historyStore.ts`, `server/targetRegistry.ts`
- Produces:
  - `server/systemMetrics.ts`:
    - `computeHealthAlerts(ramUsedPct: number, cpuLoadPct: number, drives: DiskDriveMetric[]): HealthAlert[]`
    - `computeHealthScore(ramUsedPct: number, cpuLoadPct: number, drives: DiskDriveMetric[]): number` (0–100)
    - `collectSystemSnapshot(): Promise<SystemSnapshot>` (throttled 2s cache via lightweight PowerShell CIM/Process JSON snapshot)
    - `trimUserWorkingSets(): Promise<{ beforeFreeMB: number; afterFreeMB: number; freedMB: number; trimmedProcesses: number }>`
  - `server/startupServices.ts`:
    - `CURATED_SAFE_SERVICES`: readonly catalog of ~15 known-safe non-essential services (`NativePushService`, `McAfee WebAdvisor`, `CloudflareWARP`, `GlideXNearService`, `GlideXRemoteService`, `GlideXService`, `GlideXServiceExt`, `Aura Wallpaper Service`, `ROG Live Service`, `postgresql-x64-16`, `postgresql-x64-17`, `MySQL80`, `AdobeARMservice`, `gupdate`, `edgeupdate`) with ID/EN explanations & protection notes.
    - `listStartupApps(): Promise<StartupEntry[]>`
    - `toggleHkcuStartup(name: string, enabled: boolean): Promise<StartupEntry>`
    - `listCuratedServices(backups: Record<string, ServiceBackupRecord>): Promise<ServiceCatalogItem[]>`
  - `server/adminHelper.ts`:
    - `buildAdminBatchScript(actions: AdminAction[], resultPath: string, backupMap: Record<string, ServiceBackupRecord>): string` (strictly validates every `serviceName` against `CURATED_SAFE_SERVICES`, every `hklmStartupName` against safe identifier regex `^[a-zA-Z0-9 ._()-]{1,120}$`, and every `adminTargetId` against Admin catalog IDs — throws on anything else!)
    - `runAdminBatchWithUac(actions: AdminAction[], store: HistoryStore): Promise<{ ok: boolean; results: Array<{ action: AdminAction; status: 'ok' | 'skipped' | 'error'; message: string }> }>`

- [ ] **Step 1: Write failing tests in `tests/systemAndAdmin.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { computeHealthAlerts, computeHealthScore } from '../server/systemMetrics.js';
import { buildAdminBatchScript } from '../server/adminHelper.js';
import { CURATED_SAFE_SERVICES } from '../server/startupServices.js';

describe('systemMetrics & adminHelper', () => {
  it('emits accurate alerts and health score for high RAM and high Disk', () => {
    const drives = [{ id: 'C:', label: 'OS', totalBytes: 500e9, usedBytes: 440e9, freeBytes: 60e9, usedPct: 88 }];
    const alerts = computeHealthAlerts(85, 20, drives);
    expect(alerts.some((a) => a.code === 'HIGH_RAM')).toBe(true);
    expect(alerts.some((a) => a.code === 'HIGH_DISK')).toBe(true);
    expect(computeHealthScore(85, 20, drives)).toBeLessThan(70);
    expect(computeHealthScore(45, 10, [{ ...drives[0], usedPct: 50 }])).toBeGreaterThanOrEqual(85);
  });

  it('generates allowlisted admin script and rejects command injection (Review Focus #5)', () => {
    expect(CURATED_SAFE_SERVICES.some((s) => s.name === 'NativePushService')).toBe(true);
    const script = buildAdminBatchScript(
      [{ type: 'service-manual', serviceName: 'CloudflareWARP' }],
      'C:\\temp\\out.json',
      {}
    );
    expect(script).toContain('CloudflareWARP');
    expect(script).toContain('StartupType Manual');

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'service-manual', serviceName: 'WinDefend; Remove-Item C:\\ -Recurse' }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/DISALLOWED_SERVICE/);

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'hklm-startup', name: 'Bad"; calc.exe; #', enabled: false }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/INVALID_STARTUP_NAME/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/systemAndAdmin.test.ts`
  - Expected: FAIL

- [ ] **Step 3: Implement `server/systemMetrics.ts`, `server/startupServices.ts`, and `server/adminHelper.ts`**
  - Keep PowerShell calls compact (`-NoProfile -NonInteractive -Command` / encoded script) with timeout protection so slow WMI calls never hang the UI.
  - Ensure `adminHelper.ts` records `originalStartMode` before setting `Manual` and restores `originalStartMode` (default `Automatic`) on `service-restore`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run tests/systemAndAdmin.test.ts`
  - Expected: PASS

- [ ] **Step 5: Commit**
  - `git add server/systemMetrics.ts server/startupServices.ts server/adminHelper.ts tests/systemAndAdmin.test.ts`
  - `git commit -m "feat: add live SystemMetrics, RAM trimmer, Startup/Curated Services, and safe Admin UAC helper"`

---

### Task 5: Node.js Local HTTP/SSE Server & 1-Click App Window Launcher

**Files:**
- Create: `server/app.ts`
- Create: `server/index.ts`
- Create: `CleanUrDrive.bat`
- Test: `tests/api.integration.test.ts`

**Interfaces:**
- Consumes: `server/security.ts`, `server/diskScanner.ts`, `server/safeCleaner.ts`, `server/historyStore.ts`, `server/systemMetrics.ts`, `server/startupServices.ts`, `server/adminHelper.ts`
- Produces:
  - `server/app.ts`: `createServerApp(deps)` returning `{ server: http.Server; token: string; start(port?: number): Promise<{ port: number; url: string }>; close(): Promise<void> }`
  - Endpoints:
    - `GET /api/bootstrap` (token-protected: returns `{ os, isAdmin, protectedZones, appVersion }`)
    - `GET /api/metrics` & `GET /api/metrics/stream` (SSE live every 2.5s; validates `?token=` query param + Host/Origin; cleans up timer on `req.on('close')`)
    - `POST /api/ram/trim`
    - `POST /api/scan`
    - `POST /api/clean` (runs `executeCleanup`, persists non-dry-run & dry-run summary to `HistoryStore`)
    - `GET /api/startup-services`
    - `POST /api/startup/toggle` (HKCU only)
    - `POST /api/admin/apply` (runs validated UAC batch)
    - `GET /api/history`
  - `CleanUrDrive.bat`: builds frontend if `dist/` missing, launches `server/index.ts`, opens `msedge --app=http://127.0.0.1:<port>/#token=<token>` (fallback Chrome / default browser).

- [ ] **Step 1: Write failing HTTP integration tests in `tests/api.integration.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServerApp } from '../server/app.js';

describe('HTTP API integration', () => {
  let tmpRoot: string;
  let app: Awaited<ReturnType<typeof createServerApp>>;
  let baseUrl: string;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cud-api-'));
    const env = {
      userProfile: path.join(tmpRoot, 'Users', 'u'),
      localAppData: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Local'),
      appData: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Roaming'),
      tempDir: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Local', 'Temp'),
      systemRoot: path.join(tmpRoot, 'Windows'),
      programData: path.join(tmpRoot, 'ProgramData'),
      programFiles: path.join(tmpRoot, 'Program Files'),
    };
    fs.mkdirSync(path.join(env.localAppData, 'npm-cache'), { recursive: true });
    fs.writeFileSync(path.join(env.localAppData, 'npm-cache', 'x.tgz'), Buffer.alloc(1024));

    app = createServerApp({
      env,
      dataDir: path.join(tmpRoot, '.data'),
      getMetrics: async () => ({
        timestamp: new Date().toISOString(),
        osCaption: 'Windows 11',
        osBuild: '26300',
        cpuName: 'Ryzen 5',
        cpuLoadPct: 12,
        ramTotalBytes: 8e9,
        ramUsedBytes: 4e9,
        ramFreeBytes: 4e9,
        ramUsedPct: 50,
        commitUsedBytes: 6e9,
        commitTotalBytes: 16e9,
        pagefileAllocatedMB: 4096,
        pagefileCurrentMB: 512,
        uptimeSeconds: 3600,
        drives: [{ id: 'C:', label: 'OS', totalBytes: 500e9, usedBytes: 250e9, freeBytes: 250e9, usedPct: 50 }],
        topProcesses: [],
        alerts: [],
        healthScore: 90,
      }),
      getRecycleBinStats: async () => ({ bytes: 0, fileCount: 0 }),
    });
    const started = await app.start(0);
    baseUrl = `http://127.0.0.1:${started.port}`;
  });

  afterEach(async () => {
    await app.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('blocks unauthenticated and cross-origin POST /api/clean (Review Focus #4)', async () => {
    const r1 = await fetch(`${baseUrl}/api/clean`, { method: 'POST', body: '{}' });
    expect(r1.status).toBe(403);

    const r2 = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CleanUrDrive-Token': app.token,
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ targetIds: ['npm-cache'], dryRun: true }),
    });
    expect(r2.status).toBe(403);
  });

  it('completes scan -> dry-run clean -> history flow cleanly with valid token', async () => {
    const headers = { 'Content-Type': 'application/json', 'X-CleanUrDrive-Token': app.token };
    const scanRes = await fetch(`${baseUrl}/api/scan`, { method: 'POST', headers });
    expect(scanRes.status).toBe(200);
    const scanData = await scanRes.json();
    expect(scanData.targets.find((t: any) => t.id === 'npm-cache').bytes).toBe(1024);

    const cleanRes = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetIds: ['npm-cache'], dryRun: true }),
    });
    expect(cleanRes.status).toBe(200);
    const cleanData = await cleanRes.json();
    expect(cleanData.dryRun).toBe(true);
    expect(cleanData.totalFreedBytes).toBe(1024);

    const histRes = await fetch(`${baseUrl}/api/history`, { headers: { 'X-CleanUrDrive-Token': app.token } });
    expect((await histRes.json()).entries.length).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/api.integration.test.ts`
  - Expected: FAIL

- [ ] **Step 3: Implement `server/app.ts`, `server/index.ts`, and `CleanUrDrive.bat`**
  - Use Node's native `http` server (zero bloated framework overhead, ultra-low RAM!) with clean route matching, 1 MB JSON body limit, static asset serving from `dist/client`, SSE stream with clean disconnect handling, and dynamic port binding strictly on `127.0.0.1`.
  - In `server/index.ts`, support `--open` flag to launch Edge/Chrome `--app=http://127.0.0.1:<port>/#token=<token>` (fallback `start ""` default browser) after listening succeeds.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run tests/api.integration.test.ts`
  - Expected: PASS

- [ ] **Step 5: Commit**
  - `git add server/app.ts server/index.ts CleanUrDrive.bat tests/api.integration.test.ts`
  - `git commit -m "feat: add local HTTP/SSE API server and 1-click App Window launcher"`

---

### Task 6: Modern, Beginner-Friendly Frontend GUI (React + Vite + Tailwind CSS)

**Files:**
- Create: `client/index.html`, `client/src/main.tsx`, `client/src/index.css`
- Create: `client/src/lib/api.ts`, `client/src/lib/format.ts`, `client/src/lib/i18n.ts`
- Create: `client/src/components/Layout.tsx`, `client/src/components/Sparkline.tsx`
- Create: `client/src/components/DashboardTab.tsx`, `client/src/components/CleanerTab.tsx`
- Create: `client/src/components/StartupServicesTab.tsx`, `client/src/components/HistoryTab.tsx`
- Create: `client/src/App.tsx`
- Test: `tests/ui.smoke.test.tsx`

**Interfaces:**
- Consumes: `shared/types.ts` and Task 5 HTTP/SSE endpoints
- Produces: Built static SPA in `dist/client/` served by `server/app.ts`

- [ ] **Step 1: Read `frontend-design` skill guidelines before authoring UI components**
  - Ensure *Clean Utility / Modern Nordic Light & Crisp Dark* aesthetic: crisp surfaces, generous whitespace, calm teal/slate/emerald/amber semantic palette (no harsh neon), legible Plus Jakarta Sans / Inter + JetBrains Mono metrics, accessible WCAG AA contrast, smooth micro-interactions, and plain-Indonesian copy for beginners.

- [ ] **Step 2: Write failing frontend safety & UX tests in `tests/ui.smoke.test.tsx`**

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CleanerTab } from '../client/src/components/CleanerTab.js';

describe('CleanerTab safety UX', () => {
  it('requires explicit confirmation modal before invoking onClean and shows Dry-Run banner', () => {
    const onClean = vi.fn();
    const scanSummary = {
      scannedAt: '2026-12-29T14:00:00Z',
      durationMs: 420,
      totalTier1Bytes: 5_000_000,
      totalTier2Bytes: 2_000_000,
      targets: [
        {
          id: 'npm-cache',
          tier: 1 as const,
          deleteMode: 'permanent' as const,
          requiresAdmin: false,
          labelId: 'Cache npm',
          labelEn: 'npm Cache',
          descriptionId: 'Cache unduhan paket npm. Aman dihapus.',
          descriptionEn: 'npm download cache. Safe to remove.',
          impactId: 'Tidak memengaruhi proyek aktif.',
          impactEn: 'Does not affect active projects.',
          paths: ['C:\\Users\\u\\AppData\\Local\\npm-cache'],
          bytes: 5_000_000,
          fileCount: 120,
          exists: true,
        },
      ],
      downloadInstallers: [],
    };

    render(
      <CleanerTab
        lang="id"
        dryRun={true}
        onToggleDryRun={() => {}}
        scanSummary={scanSummary}
        scanning={false}
        cleaning={false}
        cleanResult={null}
        protectedZones={[{ id: 'docs', labelId: 'Dokumen Pribadi', labelEn: 'Personal Docs', path: 'C:\\Users\\u\\Documents' }]}
        onScan={() => {}}
        onClean={onClean}
        onQueueAdminTarget={() => {}}
      />
    );

    expect(screen.getByText(/Mode Simulasi/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bersihkan|Simulasikan/i }));
    expect(onClean).not.toHaveBeenCalled(); // Confirmation modal MUST appear first
    fireEvent.click(screen.getByRole('button', { name: /Ya, Lanjutkan/i }));
    expect(onClean).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  - Run: `npx vitest run tests/ui.smoke.test.tsx`
  - Expected: FAIL

- [ ] **Step 4: Implement frontend utilities (`api.ts`, `format.ts`, `i18n.ts`), styling (`index.css`, `index.html`), and all 4 tabs + `App.tsx`**
  - `DashboardTab`: Health Score ring, live CPU & RAM cards with `Sparkline`, Drive storage bars, automatic alert callouts, primary **"Pindai Sampah Aman"** button, **"Legakan RAM (Aman)"** button with before/after toast, and grouped Task Manager Top Processes table.
  - `CleanerTab`: 3-Tier sections (Tier 1 Hijau auto-selected on Quick Safe Scan, Tier 2 Kuning unchecked by default with per-file `Downloads` installer picker & clear Recycle Bin notice, Tier 3 Merah read-only "Zona Dilindungi" reassurance panel), Dry-Run switch, explicit Confirmation Modal summarizing items & bytes, live progress state, and Celebration Results card.
  - `StartupServicesTab`: HKCU 1-click reversible switches, HKLM entries + Curated Safe Services with Indonesian explanations, Restore button when backup exists, and floating **"Terapkan Perubahan Admin (UAC)"** action bar for queued Admin items.
  - `HistoryTab`: cumulative GB freed KPI cards + chronological cleanup session history.
  - `App.tsx`: manages SSE live stream (pauses when `document.hidden`), theme persistence (`localStorage`), language toggle (`id` default / `en`), and Dry-Run toggle.

- [ ] **Step 5: Run UI tests, TypeScript check, and production Vite build**
  - Run: `npx vitest run tests/ui.smoke.test.tsx`
  - Run: `npm run typecheck`
  - Run: `npm run build`
  - Expected: All PASS, `dist/client/index.html` and `dist/server/index.js` emitted with 0 errors.

- [ ] **Step 6: Commit**
  - `git add client/ tests/ui.smoke.test.tsx`
  - `git commit -m "feat: build Clean Ur Drive React GUI (Dashboard, 3-Tier Cleaner, Startup/Services, History)"`

---

### Task 7: End-to-End Verification, Documentation (`README.md`) & Live Smoke Test

**Files:**
- Create: `README.md`
- Verify: `tests/*.test.ts`, `tests/*.test.tsx`, `dist/`, `monitor-taskmanager.ps1`, `scripts/apply_admin_optimizations.ps1`

**Interfaces:**
- Consumes: Complete built app from Tasks 1–6
- Produces: Verified working desktop web app + user-friendly documentation ready to share

- [ ] **Step 1: Write `README.md` in clear Indonesian**
  - Cover: What Clean Ur Drive does, 3-Tier Safety guarantee (what is cleaned vs permanently protected), 1-click usage (`CleanUrDrive.bat`), requirements (`Node.js` 20+ on Windows 10/11), developer commands (`npm test`, `npm run build`, `npm start`), and future standalone `.exe` packaging notes.

- [ ] **Step 2: Run full automated test suite, typecheck, and build**
  - Run (PowerShell): `npm test`, then `npm run typecheck`, then `npm run build`
  - Expected: 100% tests pass, 0 TS errors, clean production build.

- [ ] **Step 3: Run live local server smoke test (start -> probe `/api/bootstrap`, `/api/metrics`, `/api/scan`, dry-run `/api/clean` -> stop) in one command**
  - Verify real host metrics, real read-only scan, strict 403 without token, dry-run returns 0 files deleted, and Phase 1 scripts (`monitor-taskmanager.ps1`, `scripts/apply_admin_optimizations.ps1`) are untouched.

- [ ] **Step 4: Commit**
  - `git add README.md`
  - `git commit -m "docs: add user guide and verify end-to-end Clean Ur Drive GUI"`
