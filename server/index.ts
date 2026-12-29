import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServerApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve project root both when running via tsx (server/index.ts) and compiled (dist/server/index.js)
function resolveProjectRoot(): string {
  const fromDist = path.resolve(__dirname, '..', '..');
  if (fs.existsSync(path.join(fromDist, 'package.json'))) return fromDist;
  const fromSrc = path.resolve(__dirname, '..');
  if (fs.existsSync(path.join(fromSrc, 'package.json'))) return fromSrc;
  return process.cwd();
}

function findDesktopAppBrowser(): string | null {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA;
  const candidates = [
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ...(localAppData
      ? [
          path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ]
      : []),
  ];
  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function openAppWindow(url: string): void {
  const browser = findDesktopAppBrowser();
  if (browser) {
    const child = spawn(browser, [`--app=${url}`, '--window-size=1280,820'], {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', () => {
      // Non-fatal: user can open the printed localhost URL manually
    });
    child.unref();
    return;
  }

  const fallback = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    detached: true,
    stdio: 'ignore',
  });
  fallback.on('error', () => {
    // Non-fatal fallback error
  });
  fallback.unref();
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    throw new Error(`Invalid PORT environment variable: ${raw}`);
  }
  return n;
}

async function main() {
  const rootDir = resolveProjectRoot();
  const staticDir = path.join(rootDir, 'dist', 'client');
  const dataDir = path.join(rootDir, '.data');
  const preferredPort = parsePort(process.env.PORT, 3847);
  const shouldOpen = process.argv.includes('--open');

  const app = createServerApp({
    dataDir,
    staticDir,
  });

  const started = await app.start(preferredPort);
  console.log('================================================================');
  console.log('  Clean Ur Drive v2.0 — Server Lokal Aktif (100% Offline)');
  console.log(`  Alamat : http://127.0.0.1:${started.port}`);
  console.log(`  URL    : ${started.url}`);
  console.log('  Tutup jendela terminal ini atau tekan Ctrl+C untuk berhenti.');
  console.log('================================================================');

  if (shouldOpen) {
    openAppWindow(started.url);
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => process.exit(1), 5000);
    forceTimer.unref();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[Clean Ur Drive] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
