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
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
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
    child.unref();
    return;
  }

  const fallback = spawn('cmd.exe', ['/c', 'start', '""', url], {
    detached: true,
    stdio: 'ignore',
  });
  fallback.unref();
}

async function main() {
  const rootDir = resolveProjectRoot();
  const staticDir = path.join(rootDir, 'dist', 'client');
  const dataDir = path.join(rootDir, '.data');
  const preferredPort = Number(process.env.PORT || 3847);
  const shouldOpen = process.argv.includes('--open');

  const app = createServerApp({
    dataDir,
    staticDir,
  });

  const started = await app.start(preferredPort);
  console.log('================================================================');
  console.log('  Clean Ur Drive GUI — Server Lokal Aktif (100% Offline)');
  console.log(`  Alamat : http://127.0.0.1:${started.port}`);
  console.log(`  URL    : ${started.url}`);
  console.log('  Tutup jendela terminal ini atau tekan Ctrl+C untuk berhenti.');
  console.log('================================================================');

  if (shouldOpen) {
    openAppWindow(started.url);
  }

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
