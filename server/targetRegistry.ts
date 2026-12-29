import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DiskTargetDescriptor, ProtectedZone } from '../shared/types.js';
import { resolveCapCutOldVersions, type WindowsEnvPaths } from './pathGuard.js';

export function getWindowsEnvPaths(rawEnv: NodeJS.ProcessEnv = process.env): WindowsEnvPaths {
  const userProfile = rawEnv.USERPROFILE || os.homedir();
  const localAppData = rawEnv.LOCALAPPDATA || path.join(userProfile, 'AppData', 'Local');
  const appData = rawEnv.APPDATA || path.join(userProfile, 'AppData', 'Roaming');
  const tempDir = rawEnv.TEMP || rawEnv.TMP || path.join(localAppData, 'Temp');
  const systemRoot = rawEnv.SystemRoot || rawEnv.WINDIR || 'C:\\Windows';
  const programData = rawEnv.ProgramData || 'C:\\ProgramData';
  const programFiles = rawEnv.ProgramFiles || 'C:\\Program Files';

  return {
    userProfile,
    localAppData,
    appData,
    tempDir,
    systemRoot,
    programData,
    programFiles,
  };
}

function discoverChromiumProfiles(userDataDir: string): string[] {
  const defaultProfiles = ['Default'];
  if (!fs.existsSync(userDataDir)) return defaultProfiles;
  try {
    const entries = fs.readdirSync(userDataDir, { withFileTypes: true });
    const profiles = entries
      .filter((e) => e.isDirectory() && !e.isSymbolicLink() && (e.name === 'Default' || e.name.startsWith('Profile ')))
      .map((e) => e.name)
      .sort();
    return profiles.length > 0 ? profiles : defaultProfiles;
  } catch {
    return defaultProfiles;
  }
}

function browserCachePaths(userDataDir: string, profiles: string[], includeCrxCache = false): string[] {
  const paths: string[] = [];
  for (const profile of profiles) {
    const base = path.join(userDataDir, profile);
    paths.push(
      path.join(base, 'Cache'),
      path.join(base, 'Code Cache'),
      path.join(base, 'GPUCache'),
      path.join(base, 'Service Worker', 'CacheStorage'),
      path.join(base, 'Service Worker', 'ScriptCache')
    );
  }
  if (includeCrxCache) {
    paths.push(path.join(userDataDir, 'component_crx_cache'));
  }
  return paths;
}

export interface CatalogOptions {
  discoverChromeProfiles?: (root: string) => string[];
}

export function buildTargetCatalog(
  env: WindowsEnvPaths,
  options: CatalogOptions = {}
): DiskTargetDescriptor[] {
  const discover = options.discoverChromeProfiles ?? discoverChromiumProfiles;

  const edgeUserData = path.join(env.localAppData, 'Microsoft', 'Edge', 'User Data');
  const chromeUserData = path.join(env.localAppData, 'Google', 'Chrome', 'User Data');
  const braveUserData = path.join(env.localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data');

  const capcutAppsDir = path.join(env.localAppData, 'CapCut', 'Apps');
  const capcutOldVersionPaths = resolveCapCutOldVersions(capcutAppsDir).map((ver) =>
    path.join(capcutAppsDir, ver)
  );

  return [
    // ================= TIER 1: 100% AMAN (CACHE & SAMPAH MURNI) =================
    {
      id: 'user-temp',
      tier: 1,
      category: 'system',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'File Sementara Windows (%TEMP%)',
      labelEn: 'Windows User Temp (%TEMP%)',
      descriptionId: 'File sementara sisa instalasi dan aplikasi yang sedang atau pernah dijalankan.',
      descriptionEn: 'Temporary scratch files created by installers and running apps.',
      impactId: 'Sepenuhnya aman. File yang masih dipakai aplikasi dilewati otomatis.',
      impactEn: 'Completely safe. Files currently in use are skipped automatically.',
      paths: [env.tempDir],
    },
    {
      id: 'crash-dumps',
      tier: 1,
      category: 'system',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Laporan Crash Aplikasi (CrashDumps)',
      labelEn: 'Application Crash Dumps',
      descriptionId: 'File dump memori berukuran besar saat sebuah aplikasi pernah crash.',
      descriptionEn: 'Large memory dump snapshots created when an app crashes.',
      impactId: 'Aman dihapus. Tidak memengaruhi data atau pengaturan aplikasi.',
      impactEn: 'Safe to delete. Does not affect app settings or data.',
      paths: [path.join(env.localAppData, 'CrashDumps')],
    },
    {
      id: 'edge-cache',
      tier: 1,
      category: 'browser',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Browser Microsoft Edge',
      labelEn: 'Microsoft Edge Browser Cache',
      descriptionId: 'Cache halaman web, script cache, dan shader GPU Edge di seluruh profil.',
      descriptionEn: 'Web page, script, and GPU caches for Microsoft Edge across profiles.',
      impactId: 'Login, password, bookmark, history, dan ekstensi Edge tetap 100% aman.',
      impactEn: 'Logins, passwords, bookmarks, history, and extensions stay 100% intact.',
      paths: browserCachePaths(edgeUserData, discover(edgeUserData), false),
    },
    {
      id: 'chrome-cache',
      tier: 1,
      category: 'browser',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Browser Google Chrome',
      labelEn: 'Google Chrome Browser Cache',
      descriptionId: 'Cache web, code cache, dan sisa paket ekstensi lama Chrome di seluruh profil.',
      descriptionEn: 'Web caches and stale extension packages across all Google Chrome profiles.',
      impactId: 'Akun Google, password, bookmark, dan ekstensi Chrome tidak tersentuh.',
      impactEn: 'Google accounts, passwords, bookmarks, and extensions stay untouched.',
      paths: browserCachePaths(chromeUserData, discover(chromeUserData), true),
    },
    {
      id: 'brave-cache',
      tier: 1,
      category: 'browser',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Browser Brave',
      labelEn: 'Brave Browser Cache',
      descriptionId: 'Cache halaman web & GPU browser Brave.',
      descriptionEn: 'Web page and GPU cache for Brave Browser.',
      impactId: 'Bookmark, password, dan sesi login Brave tetap aman.',
      impactEn: 'Brave bookmarks, passwords, and sessions stay safe.',
      paths: browserCachePaths(braveUserData, discover(braveUserData), false),
    },
    {
      id: 'nvidia-shader-cache',
      tier: 1,
      category: 'gpu',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Shader GPU NVIDIA',
      labelEn: 'NVIDIA GPU Shader Cache',
      descriptionId: 'Cache kompilasi shader DirectX/OpenGL NVIDIA (DXCache & GLCache).',
      descriptionEn: 'Compiled DirectX and OpenGL GPU shader caches (DXCache & GLCache).',
      impactId: 'Aman. Driver NVIDIA akan membuat ulang shader saat game/aplikasi dibuka.',
      impactEn: 'Safe. NVIDIA driver rebuilds needed shaders automatically on launch.',
      paths: [
        path.join(env.localAppData, 'NVIDIA', 'DXCache'),
        path.join(env.localAppData, 'NVIDIA', 'GLCache'),
      ],
    },
    {
      id: 'amd-shader-cache',
      tier: 1,
      category: 'gpu',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Shader GPU AMD',
      labelEn: 'AMD GPU Shader Cache',
      descriptionId: 'Cache kompilasi shader GPU AMD (hanya subfolder cache; pengaturan AMD\\CN tetap aman).',
      descriptionEn: 'AMD GPU shader caches only (settings folder AMD\\CN is preserved).',
      impactId: 'Aman. Pengaturan Radeon tidak berubah dan cache diregenerasi otomatis.',
      impactEn: 'Safe. Radeon settings remain intact and caches regenerate automatically.',
      paths: [
        path.join(env.localAppData, 'AMD', 'DX9Cache'),
        path.join(env.localAppData, 'AMD', 'DxCache'),
        path.join(env.localAppData, 'AMD', 'DxcCache'),
        path.join(env.localAppData, 'AMD', 'OglCache'),
        path.join(env.localAppData, 'AMD', 'VkCache'),
      ],
    },
    {
      id: 'capcut-cache',
      tier: 1,
      category: 'app',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Preview CapCut',
      labelEn: 'CapCut Preview Cache',
      descriptionId: 'File render preview sementara di CapCut\\User Data\\Cache.',
      descriptionEn: 'Temporary timeline preview cache in CapCut\\User Data\\Cache.',
      impactId: 'Proyek editing (Projects) dan hasil video (Videos) CapCut 100% terlindungi.',
      impactEn: 'CapCut editing Projects and exported Videos are 100% protected.',
      paths: [path.join(env.localAppData, 'CapCut', 'User Data', 'Cache')],
    },
    {
      id: 'capcut-old-versions',
      tier: 1,
      category: 'app',
      deleteMode: 'permanent',
      requiresAdmin: false,
      removeRoot: true,
      labelId: 'Versi Lama Aplikasi CapCut',
      labelEn: 'Old CapCut App Versions',
      descriptionId: 'Sisa instalasi versi CapCut lawas setelah auto-update; versi aktif dibaca otomatis dari ProductInfo.xml.',
      descriptionEn: 'Stale CapCut builds left behind after updates; active version from ProductInfo.xml is always kept.',
      impactId: 'Aman. Jika versi aktif tidak terverifikasi, pembersihan otomatis dibatalkan.',
      impactEn: 'Safe. Fails closed and skips everything if active version cannot be verified.',
      paths: capcutOldVersionPaths,
    },
    {
      id: 'vscode-cache',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache & Sisa Ekstensi VS Code',
      labelEn: 'VS Code Cache & Extension Installers',
      descriptionId: 'Cache VS Code, paket .vsix lama, dan Crashpad (folder User settings & workspace TIDAK disentuh).',
      descriptionEn: 'VS Code cache, old .vsix installers, and crash logs (User settings stay untouched).',
      impactId: 'Pengaturan, ekstensi terpasang, dan riwayat workspace VS Code tetap utuh.',
      impactEn: 'Settings, installed extensions, and workspace state remain intact.',
      paths: [
        path.join(env.appData, 'Code', 'CachedExtensionVSIXs'),
        path.join(env.appData, 'Code', 'Cache'),
        path.join(env.appData, 'Code', 'CachedData'),
        path.join(env.appData, 'Code', 'Crashpad'),
        path.join(env.appData, 'Code', 'GPUCache'),
      ],
    },
    {
      id: 'npm-cache',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Paket npm (Node.js)',
      labelEn: 'npm Package Cache (Node.js)',
      descriptionId: 'Arsip unduhan paket JavaScript/Node.js lama di AppData\\Local\\npm-cache.',
      descriptionEn: 'Downloaded Node.js package tarballs cached in AppData\\Local\\npm-cache.',
      impactId: 'Aman. Tidak memengaruhi proyek yang sudah ada; npm mengunduh ulang saat perlu.',
      impactEn: 'Safe. Existing projects keep working; npm re-downloads when needed.',
      paths: [path.join(env.localAppData, 'npm-cache')],
    },
    {
      id: 'gradle-caches',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Build Gradle (Android/Java)',
      labelEn: 'Gradle Build Caches (Android/Java)',
      descriptionId: 'Cache library build Android/Java di .gradle\\caches.',
      descriptionEn: 'Cached Gradle build artifacts in .gradle\\caches.',
      impactId: 'Aman. Build Android/Java berikutnya hanya mengunduh ulang dependensi yang dipakai.',
      impactEn: 'Safe. Next Gradle build downloads only actively required dependencies.',
      paths: [path.join(env.userProfile, '.gradle', 'caches')],
    },
    {
      id: 'pip-cache',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Paket Python (pip)',
      labelEn: 'Python pip Cache',
      descriptionId: 'Cache wheel/tarball unduhan pip di AppData\\Local\\pip\\cache.',
      descriptionEn: 'Downloaded wheel archives in AppData\\Local\\pip\\cache.',
      impactId: 'Aman. Library Python yang sudah terpasang tetap berjalan normal.',
      impactEn: 'Safe. Installed Python libraries continue working normally.',
      paths: [path.join(env.localAppData, 'pip', 'cache')],
    },
    {
      id: 'uv-cache',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Paket Python (uv)',
      labelEn: 'Python uv Cache',
      descriptionId: 'Cache paket di AppData\\Local\\uv\\cache (file uv-receipt.json tetap aman).',
      descriptionEn: 'Package cache in AppData\\Local\\uv\\cache (uv-receipt.json preserved).',
      impactId: 'Aman. Lingkungan Python yang ada tetap berfungsi.',
      impactEn: 'Safe. Existing Python environments keep working.',
      paths: [path.join(env.localAppData, 'uv', 'cache')],
    },
    {
      id: 'composer-cache',
      tier: 1,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Paket PHP (Composer)',
      labelEn: 'PHP Composer Cache',
      descriptionId: 'Cache arsip unduhan Composer (files & repo).',
      descriptionEn: 'Composer download archive cache (files & repo).',
      impactId: 'Aman. Proyek Laravel/PHP Anda tidak terpengaruh.',
      impactEn: 'Safe. Existing PHP/Laravel projects are unaffected.',
      paths: [
        path.join(env.localAppData, 'Composer', 'files'),
        path.join(env.localAppData, 'Composer', 'repo'),
      ],
    },
    {
      id: 'pnpm-store-prune',
      tier: 1,
      category: 'developer',
      deleteMode: 'command',
      requiresAdmin: false,
      labelId: 'Pangkas Store pnpm Tak Terpakai',
      labelEn: 'Prune Unused pnpm Store',
      descriptionId: 'Menjalankan perintah resmi "pnpm store prune" untuk menghapus paket yatim dengan aman (ukuran dihitung saat perintah berjalan).',
      descriptionEn: 'Runs official "pnpm store prune" to remove unreferenced packages safely (size reclaimed is computed during prune).',
      impactId: 'Aman. Hardlink proyek aktif tetap utuh; dilewati bila pnpm tidak terpasang.',
      impactEn: 'Safe. Active project hardlinks remain intact; skipped if pnpm is not installed.',
      paths: [],
    },
    {
      id: 'downloaded-installations',
      tier: 1,
      category: 'app',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Sisa Ekstrak Installer MSI & Updater Lama',
      labelEn: 'Stale MSI Extracts & App Updaters',
      descriptionId: 'Sisa ekstrak installer lama di Downloaded Installations dan updater TikTok Live Studio.',
      descriptionEn: 'Old MSI extraction folders and stale updater binaries.',
      impactId: 'Aman dihapus. Aplikasi yang sudah terpasang tetap bekerja normal.',
      impactEn: 'Safe to clean. Already-installed applications remain unaffected.',
      paths: [
        path.join(env.localAppData, 'Downloaded Installations'),
        path.join(env.localAppData, 'tiktok live studio-updater'),
      ],
    },
    {
      id: 'admin-windows-temp',
      tier: 1,
      category: 'system',
      deleteMode: 'permanent',
      requiresAdmin: true,
      labelId: 'Folder Temp Sistem (C:\\Windows\\Temp)',
      labelEn: 'System Temp Folder (C:\\Windows\\Temp)',
      descriptionId: 'File sementara tingkat sistem Windows (memerlukan izin Administrator/UAC).',
      descriptionEn: 'System-wide Windows temporary files (requires Administrator/UAC).',
      impactId: 'Aman. File yang sedang dipakai Windows otomatis dilewati.',
      impactEn: 'Safe. Files in active use by Windows are automatically skipped.',
      paths: [path.join(env.systemRoot, 'Temp')],
    },
    {
      id: 'admin-nvidia-installers',
      tier: 1,
      category: 'gpu',
      deleteMode: 'permanent',
      requiresAdmin: true,
      labelId: 'Sisa Installer Driver NVIDIA Lama (Admin)',
      labelEn: 'Old NVIDIA Driver Installers (Admin)',
      descriptionId: 'Arsip installer driver NVIDIA di ProgramData\\Downloader & Program Files\\Installer2.',
      descriptionEn: 'Stale NVIDIA driver packages in ProgramData\\Downloader & Program Files\\Installer2.',
      impactId: 'Aman. Driver GPU yang sudah terpasang tetap berjalan normal.',
      impactEn: 'Safe. Active GPU drivers continue running normally.',
      paths: [
        path.join(env.programData, 'NVIDIA Corporation', 'Downloader'),
        path.join(env.programFiles, 'NVIDIA Corporation', 'Installer2'),
      ],
    },

    // ================= TIER 2: PERLU TINJAUAN (TIDAK DICENTANG OTOMATIS) =================
    {
      id: 'downloads-installers',
      tier: 2,
      category: 'downloads',
      deleteMode: 'recycle-bin',
      requiresAdmin: false,
      labelId: 'File Installer Lama (.exe / .msi) di Downloads',
      labelEn: 'Old Installers (.exe / .msi) in Downloads',
      descriptionId: 'Hanya file .exe/.msi di folder utama Downloads. Seluruh subfolder pribadi tidak pernah disentuh.',
      descriptionEn: 'Only root .exe/.msi files in Downloads. Personal subfolders are never touched.',
      impactId: 'Dipindah ke Recycle Bin agar bisa dipulihkan jika salah pilih (ruang SSD baru penuh bertambah setelah Recycle Bin dikosongkan).',
      impactEn: 'Moved to Recycle Bin so accidental choices remain recoverable (full disk space is reclaimed once Recycle Bin is emptied).',
      paths: [],
    },
    {
      id: 'playwright-puppeteer-cache',
      tier: 2,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Browser Otomasi Playwright & Puppeteer',
      labelEn: 'Playwright & Puppeteer Test Browsers',
      descriptionId: 'Binary browser Chromium/Firefox khusus testing otomatis (ms-playwright & .cache\\puppeteer).',
      descriptionEn: 'Headless browser binaries downloaded by Playwright and Puppeteer.',
      impactId: 'Aman dihapus jika sedang tidak menjalankan tes browser; mudah diunduh ulang.',
      impactEn: 'Safe if not running browser automation right now; easily re-downloaded.',
      paths: [
        path.join(env.localAppData, 'ms-playwright'),
        path.join(env.userProfile, '.cache', 'puppeteer'),
      ],
    },
    {
      id: 'ai-model-cache',
      tier: 2,
      category: 'developer',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Model AI & Runtime Lokal',
      labelEn: 'Local AI Model & Runtime Caches',
      descriptionId: 'Cache unduhan model HuggingFace & runtime Codex di folder .cache.',
      descriptionEn: 'Downloaded HuggingFace models and Codex runtimes under .cache.',
      impactId: 'Model akan diunduh ulang jika Anda menjalankan skrip AI yang membutuhkannya.',
      impactEn: 'Models will be re-downloaded if you run AI scripts requiring them.',
      paths: [
        path.join(env.userProfile, '.cache', 'huggingface'),
        path.join(env.userProfile, '.cache', 'codex-runtimes'),
      ],
    },
    {
      id: 'roblox-cache',
      tier: 2,
      category: 'app',
      deleteMode: 'permanent',
      requiresAdmin: false,
      labelId: 'Cache Aset Game Roblox',
      labelEn: 'Roblox Game Asset Cache',
      descriptionId: 'Cache tekstur dan aset map Roblox (rbx-storage & Downloads).',
      descriptionEn: 'Cached Roblox textures and game assets (rbx-storage & Downloads).',
      impactId: 'Akun dan progres Roblox aman; aset map hanya akan dimuat ulang saat bermain.',
      impactEn: 'Roblox account and progress are safe; game assets re-download when playing.',
      paths: [
        path.join(env.localAppData, 'Roblox', 'rbx-storage'),
        path.join(env.localAppData, 'Roblox', 'Downloads'),
      ],
    },
    {
      id: 'recycle-bin',
      tier: 2,
      category: 'system',
      deleteMode: 'empty-recycle-bin',
      requiresAdmin: false,
      labelId: 'Kosongkan Recycle Bin Windows',
      labelEn: 'Empty Windows Recycle Bin',
      descriptionId: 'Menghapus permanen file yang saat ini sudah ada di dalam Recycle Bin.',
      descriptionEn: 'Permanently removes items currently sitting inside Windows Recycle Bin.',
      impactId: 'File di dalam Recycle Bin tidak bisa dikembalikan setelah dikosongkan.',
      impactEn: 'Files inside Recycle Bin cannot be restored after emptying.',
      paths: [],
    },
  ];
}

export function getProtectedZones(env: WindowsEnvPaths): ProtectedZone[] {
  return [
    {
      id: 'documents',
      labelId: 'Dokumen & Folder Pribadi (Documents, Desktop, Pictures, Videos, OneDrive)',
      labelEn: 'Personal Folders (Documents, Desktop, Pictures, Videos, OneDrive)',
      path: `${env.userProfile}\\{Documents, Desktop, Pictures, Videos, OneDrive}`,
    },
    {
      id: 'downloads-subfolders',
      labelId: 'Seluruh Subfolder Pribadi di Downloads (Tugas, Skripsi, Foto, Proyek)',
      labelEn: 'All Personal Subfolders in Downloads',
      path: path.join(env.userProfile, 'Downloads', '*\\'),
    },
    {
      id: 'browser-secrets',
      labelId: 'Login, Password, Cookies, Bookmark & IndexedDB Browser',
      labelEn: 'Browser Logins, Passwords, Cookies, Bookmarks & IndexedDB',
      path: 'Edge / Chrome / Brave User Profiles',
    },
    {
      id: 'capcut-projects',
      labelId: 'Proyek Editing, Video & Versi Aktif CapCut',
      labelEn: 'CapCut Editing Projects, Videos & Active App',
      path: path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'),
    },
    {
      id: 'vscode-user',
      labelId: 'Pengaturan, Workspace & Ekstensi VS Code',
      labelEn: 'VS Code Settings, Workspaces & Extensions',
      path: path.join(env.appData, 'Code', 'User'),
    },
    {
      id: 'windows-core',
      labelId: 'File Sistem Inti Windows (System32, SysWOW64, WinSxS)',
      labelEn: 'Core Windows System Files (System32, SysWOW64, WinSxS)',
      path: path.join(env.systemRoot, 'System32'),
    },
  ];
}
