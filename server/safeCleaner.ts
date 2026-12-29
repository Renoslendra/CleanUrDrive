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
  isHardBlockedPath,
  isSubpathOrEqual,
  normalizeWinPath,
  SecurityViolationError,
  validateDownloadsInstallerName,
  type WindowsEnvPaths,
} from './pathGuard.js';
import { buildTargetCatalog } from './targetRegistry.js';
import { getWindowsRecycleBinStats } from './diskScanner.js';

const execFileAsync = promisify(execFile);
const realpathNativeAsync = promisify(fs.realpath.native);

export async function getSystemFreeDiskBytes(env?: WindowsEnvPaths): Promise<number> {
  const probePath = env?.systemRoot || process.env.SystemRoot || 'C:\\';
  try {
    const stats = await fs.promises.statfs(probePath);
    const avail = Number(stats.bavail) * Number(stats.bsize);
    return Number.isFinite(avail) && avail >= 0 ? avail : 0;
  } catch {
    return 0;
  }
}

export async function defaultSendToRecycleBin(filePath: string): Promise<void> {
  const ps = [
    "$ErrorActionPreference = 'Stop';",
    "Add-Type -AssemblyName Microsoft.VisualBasic;",
    "$p = $env:CUD_RECYCLE_PATH;",
    "if (-not $p -or -not (Test-Path -LiteralPath $p -PathType Leaf)) { throw 'FILE_NOT_FOUND' }",
    "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin')",
  ].join(' ');
  await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    env: { ...process.env, CUD_RECYCLE_PATH: filePath },
    timeout: 15000,
  });
}

export async function defaultEmptyRecycleBin(): Promise<void> {
  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', 'Clear-RecycleBin -Force -ErrorAction Stop'],
    { timeout: 20000 }
  );
}

export interface PnpmPruneResult {
  status: 'cleaned' | 'skipped-empty' | 'error';
  note: string;
}

export async function defaultPrunePnpmStore(): Promise<PnpmPruneResult> {
  try {
    // Check if pnpm is installed first via where.exe
    await execFileAsync('where.exe', ['pnpm.cmd'], { timeout: 5000 });
  } catch {
    return { status: 'skipped-empty', note: 'pnpm tidak terpasang (dilewati)' };
  }

  try {
    // Invoke cmd.exe with hardcoded literal args to avoid Node 24 CVE-2024-27980 spawn EINVAL on .cmd
    const { stdout } = await execFileAsync(
      'cmd.exe',
      ['/d', '/s', '/c', 'pnpm.cmd', 'store', 'prune'],
      { timeout: 60000 }
    );
    return { status: 'cleaned', note: stdout.trim() || 'pnpm store pruned' };
  } catch {
    return { status: 'error', note: 'Gagal menjalankan pnpm store prune' };
  }
}

export interface CleanDeps {
  catalog?: DiskTargetDescriptor[];
  sendToRecycleBin?: (filePath: string) => Promise<void>;
  emptyRecycleBin?: () => Promise<void>;
  prunePnpmStore?: () => Promise<PnpmPruneResult | string>;
  getFreeDiskBytes?: () => Promise<number>;
  deleteFile?: (filePath: string) => Promise<void>;
  getRecycleBinStats?: () => Promise<{ bytes: number; fileCount: number }>;
  checkReparsePoint?: (targetPath: string) => boolean;
}

async function isAsyncReparsePoint(
  targetPath: string,
  override?: (p: string) => boolean
): Promise<boolean> {
  if (override) return override(targetPath);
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

async function cleanDirectoryPermanent(
  rootPath: string,
  env: WindowsEnvPaths,
  dryRun: boolean,
  removeRoot: boolean,
  deleteFileFn: (p: string) => Promise<void>,
  checkReparsePoint?: (p: string) => boolean
): Promise<{ freedBytes: number; deletedFiles: number; skippedFiles: number; guardSkipped?: boolean }> {
  if (!rootPath || !fs.existsSync(rootPath)) {
    return { freedBytes: 0, deletedFiles: 0, skippedFiles: 0 };
  }

  let safeRoot: string;
  try {
    safeRoot = assertSafeTargetPath(rootPath, rootPath, env, { checkReparsePoint });
  } catch (err) {
    if (err instanceof SecurityViolationError) {
      return { freedBytes: 0, deletedFiles: 0, skippedFiles: 1, guardSkipped: true };
    }
    throw err;
  }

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

      if (entry.isDirectory()) {
        if (
          !isSubpathOrEqual(fullPath, safeRoot) ||
          isHardBlockedPath(fullPath, env) ||
          (await isAsyncReparsePoint(fullPath, checkReparsePoint))
        ) {
          skippedFiles += 1;
          continue;
        }
        subdirs.push(fullPath);
        stack.push(fullPath);
      } else if (entry.isFile()) {
        if (!isSubpathOrEqual(fullPath, safeRoot) || isHardBlockedPath(fullPath, env)) {
          skippedFiles += 1;
          continue;
        }

        let size = 0;
        try {
          const st = await fs.promises.lstat(fullPath);
          if (st.isSymbolicLink() || (checkReparsePoint && checkReparsePoint(fullPath))) {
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
            await deleteFileFn(fullPath);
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

  // Deduplicate targetIds upfront so duplicate IDs can never multiply counts or re-run commands
  const uniqueTargetIds = Array.from(new Set(req.targetIds));

  // Upfront validation of ALL targetIds BEFORE deleting anything
  for (const id of uniqueTargetIds) {
    if (!catalogMap.has(id)) {
      throw new Error(`UNKNOWN_TARGET: ${id}`);
    }
  }

  // Important #5: Upfront validation of ALL downloadFiles BEFORE deleting any target
  const downloadsDir = path.join(env.userProfile, 'Downloads');
  const validatedDownloadPaths: Array<{ name: string; fullPath: string }> = [];
  if (uniqueTargetIds.includes('downloads-installers')) {
    const requestedFiles = Array.from(new Set(req.downloadFiles ?? []));
    for (const fileName of requestedFiles) {
      const verifiedPath = validateDownloadsInstallerName(fileName, downloadsDir, env);
      validatedDownloadPaths.push({ name: fileName, fullPath: verifiedPath });
    }
  }

  const getFreeDisk = deps.getFreeDiskBytes ?? (() => getSystemFreeDiskBytes(env));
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
  let recycledBytes = 0;

  for (const id of uniqueTargetIds) {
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
        note: 'Memerlukan elevasi Administrator (UAC) — gunakan tombol Terapkan via UAC.',
      });
      continue;
    }

    if (target.id === 'downloads-installers') {
      let movedBytes = 0;
      let deleted = 0;
      let skipped = 0;

      for (const item of validatedDownloadPaths) {
        let size = 0;
        try {
          const st = await fs.promises.lstat(item.fullPath);
          if (st.isSymbolicLink() || !st.isFile()) {
            skipped += 1;
            continue;
          }
          size = st.size;
        } catch {
          skipped += 1;
          continue;
        }

        if (req.dryRun) {
          movedBytes += size;
          deleted += 1;
        } else {
          try {
            await sendToRecycleBin(item.fullPath);
            movedBytes += size;
            deleted += 1;
            recycledCount += 1;
          } catch {
            skipped += 1;
          }
        }
      }

      // Important #9: Keep recycledBytes separate from immediate totalFreedBytes
      recycledBytes += movedBytes;
      totalDeletedFiles += deleted;
      totalSkippedFiles += skipped;
      outcomes.push({
        targetId: target.id,
        labelId: target.labelId,
        labelEn: target.labelEn,
        deleteMode: 'recycle-bin',
        status: deleted === 0 ? 'skipped-empty' : req.dryRun ? 'simulated' : 'cleaned',
        freedBytes: movedBytes,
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
        try {
          await emptyRecycleBin();
        } catch {
          outcomes.push({
            targetId: target.id,
            labelId: target.labelId,
            labelEn: target.labelEn,
            deleteMode: target.deleteMode,
            status: 'error',
            freedBytes: 0,
            deletedFiles: 0,
            skippedFiles: stats.fileCount,
            note: 'Gagal mengosongkan Recycle Bin (sebagian item mungkin terkunci).',
          });
          totalSkippedFiles += stats.fileCount;
          continue;
        }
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
      if (req.dryRun) {
        outcomes.push({
          targetId: target.id,
          labelId: target.labelId,
          labelEn: target.labelEn,
          deleteMode: target.deleteMode,
          status: 'simulated',
          freedBytes: 0,
          deletedFiles: 0,
          skippedFiles: 0,
          note: 'Simulasi: akan menjalankan pnpm store prune',
        });
      } else {
        const rawRes = await prunePnpmStore();
        const parsed: PnpmPruneResult =
          typeof rawRes === 'string' ? { status: 'cleaned', note: rawRes } : rawRes;
        outcomes.push({
          targetId: target.id,
          labelId: target.labelId,
          labelEn: target.labelEn,
          deleteMode: target.deleteMode,
          status: parsed.status,
          freedBytes: 0,
          deletedFiles: 0,
          skippedFiles: 0,
          note: parsed.note,
        });
      }
      continue;
    }

    // Standard permanent cache cleanup
    let targetFreed = 0;
    let targetDeleted = 0;
    let targetSkipped = 0;
    let guardSkippedAny = false;
    for (const p of target.paths) {
      const r = await cleanDirectoryPermanent(
        p,
        env,
        req.dryRun,
        Boolean(target.removeRoot),
        deleteFileFn,
        deps.checkReparsePoint
      );
      targetFreed += r.freedBytes;
      targetDeleted += r.deletedFiles;
      targetSkipped += r.skippedFiles;
      if (r.guardSkipped) guardSkippedAny = true;
    }

    totalFreedBytes += targetFreed;
    totalDeletedFiles += targetDeleted;
    totalSkippedFiles += targetSkipped;

    const status: CleanTargetOutcome['status'] =
      guardSkippedAny && targetDeleted === 0
        ? 'error'
        : targetDeleted === 0 && targetSkipped === 0
          ? 'skipped-empty'
          : req.dryRun
            ? 'simulated'
            : 'cleaned';

    outcomes.push({
      targetId: target.id,
      labelId: target.labelId,
      labelEn: target.labelEn,
      deleteMode: target.deleteMode,
      status,
      freedBytes: targetFreed,
      deletedFiles: targetDeleted,
      skippedFiles: targetSkipped,
      note: guardSkippedAny
        ? 'Sebagian folder dilewati oleh Path Security Guard (symlink/junction atau zona dilindungi).'
        : undefined,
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
    recycledBytes,
    outcomes,
  };
}
