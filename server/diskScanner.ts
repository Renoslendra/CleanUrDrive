import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  DiskTargetDescriptor,
  DownloadInstallerItem,
  ScanSummary,
  ScanTargetResult,
} from '../shared/types.js';
import { isReparsePointOrSymlink, normalizeWinPath, type WindowsEnvPaths } from './pathGuard.js';
import { buildTargetCatalog } from './targetRegistry.js';

const execFileAsync = promisify(execFile);
const realpathNativeAsync = promisify(fs.realpath.native);

async function isAsyncReparsePoint(targetPath: string): Promise<boolean> {
  try {
    const st = await fs.promises.lstat(targetPath);
    if (st.isSymbolicLink()) return true;
    const realTarget = await realpathNativeAsync(targetPath);
    const parent = path.win32.dirname(targetPath);
    const base = path.win32.basename(targetPath);
    if (parent && parent !== targetPath && !base.includes('~')) {
      const realParent = await realpathNativeAsync(parent);
      return normalizeWinPath(realTarget) !== normalizeWinPath(path.win32.join(realParent, base));
    }
    return normalizeWinPath(realTarget) !== normalizeWinPath(targetPath);
  } catch (err: any) {
    if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') return false;
    return true;
  }
}

export async function measureDirectorySafe(
  rootPath: string
): Promise<{ bytes: number; fileCount: number; exists: boolean }> {
  if (!rootPath || !fs.existsSync(rootPath) || isReparsePointOrSymlink(rootPath)) {
    return { bytes: 0, fileCount: 0, exists: false };
  }

  let totalBytes = 0;
  let fileCount = 0;
  const stack: string[] = [rootPath];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!(await isAsyncReparsePoint(fullPath))) {
          stack.push(fullPath);
        }
      } else if (entry.isFile()) {
        try {
          const st = await fs.promises.lstat(fullPath);
          if (!st.isSymbolicLink()) {
            totalBytes += st.size;
            fileCount += 1;
          }
        } catch {
          // Skip inaccessible file
        }
      }
    }
  }

  return { bytes: totalBytes, fileCount, exists: true };
}

export async function listRootDownloadInstallers(
  downloadsDir: string
): Promise<DownloadInstallerItem[]> {
  if (!downloadsDir || !fs.existsSync(downloadsDir) || isReparsePointOrSymlink(downloadsDir)) {
    return [];
  }

  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(downloadsDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const installers: DownloadInstallerItem[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || entry.isSymbolicLink()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (ext !== '.exe' && ext !== '.msi') continue;

    const fullPath = path.join(downloadsDir, entry.name);
    try {
      const st = await fs.promises.lstat(fullPath);
      if (st.isSymbolicLink() || !st.isFile()) continue;
      installers.push({
        name: entry.name,
        bytes: st.size,
        lastModified: st.mtime.toISOString(),
      });
    } catch {
      // Skip unreadable entry
    }
  }

  installers.sort((a, b) => b.bytes - a.bytes);
  return installers;
}

export async function getWindowsRecycleBinStats(): Promise<{ bytes: number; fileCount: number }> {
  try {
    // Use Win32 SHQueryRecycleBinW for exact 64-bit size & item count (avoids Shell COM 32-bit >2GB overflow)
    const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential, Pack = 4)]
public struct SHQUERYRBINFO {
  public uint cbSize;
  public long i64Size;
  public long i64NumItems;
}
public static class CudRecycleBin {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
  public static extern int SHQueryRecycleBin(string pszRootPath, ref SHQUERYRBINFO pSHQueryRBInfo);
}
"@
$info = New-Object SHQUERYRBINFO
$info.cbSize = [uint32][System.Runtime.InteropServices.Marshal]::SizeOf($info)
$hr = [CudRecycleBin]::SHQueryRecycleBin($null, [ref]$info)
if ($hr -eq 0) {
  @{ bytes = [int64]$info.i64Size; fileCount = [int64]$info.i64NumItems } | ConvertTo-Json -Compress
} else {
  @{ bytes = 0L; fileCount = 0L } | ConvertTo-Json -Compress
}
`;
    const encoded = Buffer.from(ps, 'utf16le').toString('base64');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { timeout: 10000 }
    );
    const parsed = JSON.parse(stdout.trim());
    return {
      bytes: Math.max(0, Number(parsed.bytes) || 0),
      fileCount: Math.max(0, Number(parsed.fileCount) || 0),
    };
  } catch {
    return { bytes: 0, fileCount: 0 };
  }
}

export interface ScanOptions {
  catalog?: DiskTargetDescriptor[];
  getRecycleBinStats?: () => Promise<{ bytes: number; fileCount: number }>;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;

  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export async function scanAllTargets(
  env: WindowsEnvPaths,
  options: ScanOptions = {}
): Promise<ScanSummary> {
  const startedAt = Date.now();
  const catalog = options.catalog ?? buildTargetCatalog(env);
  const downloadsDir = path.join(env.userProfile, 'Downloads');

  const [downloadInstallers, recycleStats] = await Promise.all([
    listRootDownloadInstallers(downloadsDir),
    (options.getRecycleBinStats ?? getWindowsRecycleBinStats)(),
  ]);

  const targets: ScanTargetResult[] = await runWithConcurrency(catalog, 6, async (descriptor) => {
    if (descriptor.id === 'downloads-installers') {
      const totalBytes = downloadInstallers.reduce((sum, item) => sum + item.bytes, 0);
      return {
        ...descriptor,
        paths: [downloadsDir],
        bytes: totalBytes,
        fileCount: downloadInstallers.length,
        exists: downloadInstallers.length > 0,
      };
    }

    if (descriptor.id === 'recycle-bin') {
      return {
        ...descriptor,
        bytes: recycleStats.bytes,
        fileCount: recycleStats.fileCount,
        exists: recycleStats.fileCount > 0,
      };
    }

    let bytes = 0;
    let fileCount = 0;
    let exists = false;
    for (const targetPath of descriptor.paths) {
      const m = await measureDirectorySafe(targetPath);
      if (m.exists) exists = true;
      bytes += m.bytes;
      fileCount += m.fileCount;
    }

    return {
      ...descriptor,
      bytes,
      fileCount,
      exists,
    };
  });

  const totalTier1Bytes = targets
    .filter((t) => t.tier === 1)
    .reduce((sum, t) => sum + t.bytes, 0);
  const totalTier2Bytes = targets
    .filter((t) => t.tier === 2)
    .reduce((sum, t) => sum + t.bytes, 0);

  return {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    totalTier1Bytes,
    totalTier2Bytes,
    targets,
    downloadInstallers,
  };
}
