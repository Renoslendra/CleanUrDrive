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

async function isAsyncReparsePoint(targetPath: string): Promise<boolean> {
  try {
    const st = await fs.promises.lstat(targetPath);
    if (st.isSymbolicLink()) return true;
    const real = await fs.promises.realpath(targetPath);
    return normalizeWinPath(real) !== normalizeWinPath(targetPath);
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
  if (!downloadsDir || !fs.existsSync(downloadsDir)) {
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
    const ps = [
      "$s = New-Object -ComObject Shell.Application;",
      "$rb = $s.NameSpace(0xA);",
      "$items = $rb.Items();",
      "$cnt = $items.Count;",
      "$sz = 0L;",
      "foreach ($it in $items) { $sz += [int64]$it.Size };",
      "@{ bytes = $sz; fileCount = $cnt } | ConvertTo-Json -Compress",
    ].join(' ');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', ps],
      { timeout: 8000 }
    );
    const parsed = JSON.parse(stdout.trim());
    return {
      bytes: Number(parsed.bytes) || 0,
      fileCount: Number(parsed.fileCount) || 0,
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
