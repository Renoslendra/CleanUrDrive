import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  CleanRequest,
  CleanResult,
  CleanTargetOutcome,
  DiskTargetDescriptor,
} from '../shared/types.js';
import {
  assertSafeTargetPath,
  isReparsePointOrSymlink,
  validateDownloadsInstallerName,
  type WindowsEnvPaths,
} from './pathGuard.js';
import { buildTargetCatalog } from './targetRegistry.js';
import { getWindowsRecycleBinStats } from './diskScanner.js';

const execFileAsync = promisify(execFile);

export async function getSystemFreeDiskBytes(): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "(Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='C:'\").FreeSpace",
      ],
      { timeout: 6000 }
    );
    return Number(stdout.trim()) || 0;
  } catch {
    return 0;
  }
}

export async function defaultSendToRecycleBin(filePath: string): Promise<void> {
  const ps = [
    "Add-Type -AssemblyName Microsoft.VisualBasic;",
    "$p = $env:CUD_RECYCLE_PATH;",
    "if ($p -and (Test-Path -LiteralPath $p -PathType Leaf)) {",
    "  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin')",
    "}",
  ].join(' ');
  await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    env: { ...process.env, CUD_RECYCLE_PATH: filePath },
    timeout: 15000,
  });
}

export async function defaultEmptyRecycleBin(): Promise<void> {
  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue'],
    { timeout: 20000 }
  );
}

export async function defaultPrunePnpmStore(): Promise<string> {
  try {
    const { stdout } = await execFileAsync('pnpm.cmd', ['store', 'prune'], { timeout: 60000 });
    return stdout.trim() || 'pnpm store pruned';
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      return 'pnpm tidak terpasang (dilewati)';
    }
    return 'pnpm store prune dilewati';
  }
}

export interface CleanDeps {
  catalog?: DiskTargetDescriptor[];
  sendToRecycleBin?: (filePath: string) => Promise<void>;
  emptyRecycleBin?: () => Promise<void>;
  prunePnpmStore?: () => Promise<string>;
  getFreeDiskBytes?: () => Promise<number>;
  deleteFile?: (filePath: string) => Promise<void>;
  getRecycleBinStats?: () => Promise<{ bytes: number; fileCount: number }>;
}

async function cleanDirectoryPermanent(
  rootPath: string,
  env: WindowsEnvPaths,
  dryRun: boolean,
  removeRoot: boolean,
  deleteFileFn: (p: string) => Promise<void>
): Promise<{ freedBytes: number; deletedFiles: number; skippedFiles: number }> {
  if (!rootPath || !fs.existsSync(rootPath)) {
    return { freedBytes: 0, deletedFiles: 0, skippedFiles: 0 };
  }

  const safeRoot = assertSafeTargetPath(rootPath, rootPath, env);
  let freedBytes = 0;
  let deletedFiles = 0;
  let skippedFiles = 0;
  const subdirs: string[] = [];
  const stack: string[] = [safeRoot];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) {
        skippedFiles += 1;
        continue;
      }
      const fullPath = path.join(current, entry.name);
      if (isReparsePointOrSymlink(fullPath)) {
        skippedFiles += 1;
        continue;
      }

      if (entry.isDirectory()) {
        try {
          const verifiedDir = assertSafeTargetPath(fullPath, safeRoot, env);
          subdirs.push(verifiedDir);
          stack.push(verifiedDir);
        } catch {
          skippedFiles += 1;
        }
      } else if (entry.isFile()) {
        let verifiedFile: string;
        try {
          verifiedFile = assertSafeTargetPath(fullPath, safeRoot, env);
        } catch {
          skippedFiles += 1;
          continue;
        }

        let size = 0;
        try {
          const st = await fs.promises.lstat(verifiedFile);
          if (st.isSymbolicLink()) {
            skippedFiles += 1;
            continue;
          }
          size = st.size;
        } catch {
          skippedFiles += 1;
          continue;
        }

        if (dryRun) {
          freedBytes += size;
          deletedFiles += 1;
        } else {
          try {
            await deleteFileFn(verifiedFile);
            freedBytes += size;
            deletedFiles += 1;
          } catch {
            skippedFiles += 1;
          }
        }
      }
    }
  }

  if (!dryRun) {
    // Remove empty subdirectories deepest-first
    subdirs.sort((a, b) => b.length - a.length);
    for (const dir of subdirs) {
      try {
        await fs.promises.rmdir(dir);
      } catch {
        // Directory not empty (locked file remained) — ignore safely
      }
    }
    if (removeRoot) {
      try {
        await fs.promises.rmdir(safeRoot);
      } catch {
        // Ignore if not empty
      }
    }
  }

  return { freedBytes, deletedFiles, skippedFiles };
}

export async function executeCleanup(
  req: CleanRequest,
  env: WindowsEnvPaths,
  deps: CleanDeps = {}
): Promise<CleanResult> {
  const catalog = deps.catalog ?? buildTargetCatalog(env);
  const catalogMap = new Map(catalog.map((item) => [item.id, item]));

  for (const id of req.targetIds) {
    if (!catalogMap.has(id)) {
      throw new Error(`UNKNOWN_TARGET: ${id}`);
    }
  }

  const getFreeDisk = deps.getFreeDiskBytes ?? getSystemFreeDiskBytes;
  const deleteFileFn = deps.deleteFile ?? (async (p: string) => fs.promises.unlink(p));
  const sendToRecycleBin = deps.sendToRecycleBin ?? defaultSendToRecycleBin;
  const emptyRecycleBin = deps.emptyRecycleBin ?? defaultEmptyRecycleBin;
  const prunePnpmStore = deps.prunePnpmStore ?? defaultPrunePnpmStore;

  const freeBeforeBytes = await getFreeDisk();
  const outcomes: CleanTargetOutcome[] = [];
  let totalFreedBytes = 0;
  let totalDeletedFiles = 0;
  let totalSkippedFiles = 0;
  let recycledCount = 0;

  for (const id of req.targetIds) {
    const target = catalogMap.get(id)!;

    if (target.requiresAdmin) {
      outcomes.push({
        targetId: target.id,
        labelId: target.labelId,
        labelEn: target.labelEn,
        deleteMode: target.deleteMode,
        status: 'requires-admin',
        freedBytes: 0,
        deletedFiles: 0,
        skippedFiles: 0,
        note: 'Memerlukan elevasi Administrator (UAC) — gunakan tombol Terapkan Perubahan Admin.',
      });
      continue;
    }

    if (target.id === 'downloads-installers') {
      const downloadsDir = path.join(env.userProfile, 'Downloads');
      const requestedFiles = Array.from(new Set(req.downloadFiles ?? []));
      let freed = 0;
      let deleted = 0;
      let skipped = 0;

      for (const fileName of requestedFiles) {
        const verifiedPath = validateDownloadsInstallerName(fileName, downloadsDir, env);
        if (!fs.existsSync(verifiedPath)) {
          skipped += 1;
          continue;
        }
        const st = await fs.promises.lstat(verifiedPath);
        if (req.dryRun) {
          freed += st.size;
          deleted += 1;
        } else {
          try {
            await sendToRecycleBin(verifiedPath);
            freed += st.size;
            deleted += 1;
            recycledCount += 1;
          } catch {
            skipped += 1;
          }
        }
      }

      totalFreedBytes += freed;
      totalDeletedFiles += deleted;
      totalSkippedFiles += skipped;
      outcomes.push({
        targetId: target.id,
        labelId: target.labelId,
        labelEn: target.labelEn,
        deleteMode: 'recycle-bin',
        status: deleted === 0 ? 'skipped-empty' : req.dryRun ? 'simulated' : 'cleaned',
        freedBytes: freed,
        deletedFiles: deleted,
        skippedFiles: skipped,
        note: req.dryRun
          ? 'Simulasi: file akan dipindah ke Recycle Bin.'
          : 'Dipindah ke Recycle Bin (ruang SSD baru bertambah penuh setelah Recycle Bin dikosongkan).',
      });
      continue;
    }

    if (target.deleteMode === 'empty-recycle-bin') {
      const stats = await (deps.getRecycleBinStats ?? getWindowsRecycleBinStats)();
      if (stats.fileCount === 0) {
        outcomes.push({
          targetId: target.id,
          labelId: target.labelId,
          labelEn: target.labelEn,
          deleteMode: target.deleteMode,
          status: 'skipped-empty',
          freedBytes: 0,
          deletedFiles: 0,
          skippedFiles: 0,
        });
        continue;
      }
      if (!req.dryRun) {
        await emptyRecycleBin();
      }
      totalFreedBytes += stats.bytes;
      totalDeletedFiles += stats.fileCount;
      outcomes.push({
        targetId: target.id,
        labelId: target.labelId,
        labelEn: target.labelEn,
        deleteMode: target.deleteMode,
        status: req.dryRun ? 'simulated' : 'cleaned',
        freedBytes: stats.bytes,
        deletedFiles: stats.fileCount,
        skippedFiles: 0,
      });
      continue;
    }

    if (target.deleteMode === 'command' && target.id === 'pnpm-store-prune') {
      const note = req.dryRun ? 'Simulasi: akan menjalankan pnpm store prune' : await prunePnpmStore();
      outcomes.push({
        targetId: target.id,
        labelId: target.labelId,
        labelEn: target.labelEn,
        deleteMode: target.deleteMode,
        status: req.dryRun ? 'simulated' : 'cleaned',
        freedBytes: 0,
        deletedFiles: 0,
        skippedFiles: 0,
        note,
      });
      continue;
    }

    // Standard permanent cache cleanup
    let targetFreed = 0;
    let targetDeleted = 0;
    let targetSkipped = 0;
    for (const p of target.paths) {
      const r = await cleanDirectoryPermanent(
        p,
        env,
        req.dryRun,
        Boolean(target.removeRoot),
        deleteFileFn
      );
      targetFreed += r.freedBytes;
      targetDeleted += r.deletedFiles;
      targetSkipped += r.skippedFiles;
    }

    totalFreedBytes += targetFreed;
    totalDeletedFiles += targetDeleted;
    totalSkippedFiles += targetSkipped;

    outcomes.push({
      targetId: target.id,
      labelId: target.labelId,
      labelEn: target.labelEn,
      deleteMode: target.deleteMode,
      status:
        targetDeleted === 0 && targetSkipped === 0
          ? 'skipped-empty'
          : req.dryRun
            ? 'simulated'
            : 'cleaned',
      freedBytes: targetFreed,
      deletedFiles: targetDeleted,
      skippedFiles: targetSkipped,
    });
  }

  const freeAfterBytes = req.dryRun ? freeBeforeBytes : await getFreeDisk();

  return {
    runId: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    dryRun: req.dryRun,
    totalFreedBytes,
    totalDeletedFiles,
    totalSkippedFiles,
    freeBeforeBytes,
    freeAfterBytes,
    recycledCount,
    outcomes,
  };
}
