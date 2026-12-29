import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WindowsEnvPaths } from '../server/pathGuard.js';
import { scanAllTargets } from '../server/diskScanner.js';
import { executeCleanup } from '../server/safeCleaner.js';
import { createHistoryStore } from '../server/historyStore.js';

describe('diskScanner, safeCleaner & historyStore', () => {
  let tmpRoot: string;
  let env: WindowsEnvPaths;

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
    fs.mkdirSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), { recursive: true });
    fs.writeFileSync(path.join(env.userProfile, 'Downloads', 'old-setup.exe'), Buffer.alloc(8192));
    fs.writeFileSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI', 'nested.exe'), Buffer.alloc(1024));
  });

  afterEach(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  it('scans targets accurately (ignoring Downloads subfolders) and leaves all files untouched in dryRun mode', async () => {
    const scan = await scanAllTargets(env, {
      getRecycleBinStats: async () => ({ bytes: 0, fileCount: 0 }),
    });
    const npmItem = scan.targets.find((t) => t.id === 'npm-cache');
    expect(npmItem?.bytes).toBe(6144);
    expect(npmItem?.fileCount).toBe(2);

    // Only root Downloads .exe/.msi appear, never subfolders
    expect(scan.downloadInstallers.map((d) => d.name)).toEqual(['old-setup.exe']);

    const dry = await executeCleanup(
      { targetIds: ['npm-cache', 'downloads-installers'], downloadFiles: ['old-setup.exe'], dryRun: true },
      env,
      { getFreeDiskBytes: async () => 100_000 }
    );
    expect(dry.dryRun).toBe(true);
    // Important #9: recycled installers are tracked in recycledBytes, NOT mixed into immediate totalFreedBytes
    expect(dry.totalFreedBytes).toBe(6144);
    expect(dry.recycledBytes).toBe(8192);
    expect(fs.existsSync(path.join(env.localAppData, 'npm-cache', 'a.tgz'))).toBe(true);
    expect(fs.existsSync(path.join(env.userProfile, 'Downloads', 'old-setup.exe'))).toBe(true);
  });

  it('validates downloadFiles upfront BEFORE deleting any other target (Important #5)', async () => {
    await expect(
      executeCleanup(
        {
          targetIds: ['npm-cache', 'downloads-installers'],
          downloadFiles: ['..\\SKRIPSI\\nested.exe'],
          dryRun: false,
        },
        env,
        { getFreeDiskBytes: async () => 100_000 }
      )
    ).rejects.toThrow(/INVALID_DOWNLOAD_FILENAME/);

    // npm-cache MUST remain completely untouched!
    expect(fs.existsSync(path.join(env.localAppData, 'npm-cache', 'a.tgz'))).toBe(true);
  });

  it('gracefully skips a junctioned/blocked cache root and continues cleaning remaining targets (Important #6)', async () => {
    const pipDir = path.join(env.localAppData, 'pip', 'cache');
    fs.mkdirSync(pipDir, { recursive: true });
    fs.writeFileSync(path.join(pipDir, 'pkg.whl'), Buffer.alloc(1024));

    const npmRoot = path.join(env.localAppData, 'npm-cache');
    const result = await executeCleanup(
      { targetIds: ['npm-cache', 'pip-cache'], dryRun: false },
      env,
      {
        getFreeDiskBytes: async () => 100_000,
        checkReparsePoint: (p) => p.toLowerCase() === npmRoot.toLowerCase(),
      }
    );

    const npmOutcome = result.outcomes.find((o) => o.targetId === 'npm-cache');
    const pipOutcome = result.outcomes.find((o) => o.targetId === 'pip-cache');
    expect(npmOutcome?.skippedFiles).toBeGreaterThanOrEqual(1);
    expect(pipOutcome?.deletedFiles).toBe(1);
    expect(pipOutcome?.freedBytes).toBe(1024);
  });

  it('gracefully skips locked files and sends Downloads installers to Recycle Bin (Review Focus #3)', async () => {
    const recycled: string[] = [];
    const lockedPath = path.join(env.localAppData, 'npm-cache', 'sub', 'locked.tgz');
    const result = await executeCleanup(
      { targetIds: ['npm-cache', 'downloads-installers'], downloadFiles: ['old-setup.exe'], dryRun: false },
      env,
      {
        getFreeDiskBytes: async () => 100_000,
        sendToRecycleBin: async (p) => {
          recycled.push(p);
          fs.unlinkSync(p);
        },
        deleteFile: async (p) => {
          if (p.toLowerCase() === lockedPath.toLowerCase()) {
            throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
          }
          fs.unlinkSync(p);
        },
      }
    );

    const npmOutcome = result.outcomes.find((o) => o.targetId === 'npm-cache');
    expect(npmOutcome?.deletedFiles).toBe(1);
    expect(npmOutcome?.skippedFiles).toBe(1);
    expect(npmOutcome?.freedBytes).toBe(4096);
    expect(recycled).toEqual([path.join(env.userProfile, 'Downloads', 'old-setup.exe')]);
    expect(result.recycledCount).toBe(1);
    expect(fs.existsSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI', 'nested.exe'))).toBe(true);
  });

  it('rejects unknown targetIds and marks admin targets as requires-admin', async () => {
    await expect(
      executeCleanup({ targetIds: ['nonexistent-hack'], dryRun: false }, env)
    ).rejects.toThrow(/UNKNOWN_TARGET/);

    const res = await executeCleanup({ targetIds: ['admin-windows-temp'], dryRun: false }, env, {
      getFreeDiskBytes: async () => 100_000,
    });
    expect(res.outcomes[0]?.status).toBe('requires-admin');
  });

  it('recovers cleanly when history.json or service-backups.json is corrupt (Review Focus #5)', async () => {
    const dataDir = path.join(tmpRoot, '.data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'history.json'), '{broken json');
    fs.writeFileSync(path.join(dataDir, 'service-backups.json'), 'not-json');

    const store = createHistoryStore(dataDir);
    expect(await store.readHistory()).toEqual([]);
    expect(await store.readServiceBackups()).toEqual({});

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

    await store.saveServiceBackup({
      serviceName: 'CloudflareWARP',
      originalStartMode: 'Automatic',
      savedAt: '2026-12-29T14:05:00Z',
    });
    expect((await store.readServiceBackups()).CloudflareWARP?.originalStartMode).toBe('Automatic');
  });

  it('deduplicates repeated targetIds, marks guard-blocked root as error, and serializes concurrent history writes (I8, I9, C5)', async () => {
    // I9: Duplicate targetIds must not multiply dry-run freedBytes
    const dedup = await executeCleanup(
      { targetIds: ['npm-cache', 'npm-cache'], dryRun: true },
      env,
      { getFreeDiskBytes: async () => 100_000 }
    );
    expect(dedup.totalFreedBytes).toBe(6144);
    expect(dedup.outcomes.length).toBe(1);

    // I9: Guard-blocked root with 0 deleted files must report status 'error', not 'cleaned'
    const npmRoot = path.join(env.localAppData, 'npm-cache');
    const blocked = await executeCleanup(
      { targetIds: ['npm-cache'], dryRun: false },
      env,
      {
        getFreeDiskBytes: async () => 100_000,
        checkReparsePoint: (p) => p.toLowerCase() === npmRoot.toLowerCase(),
      }
    );
    expect(blocked.outcomes[0]?.status).toBe('error');

    // C5: Missing pnpm must report skipped-empty, not cleaned
    const pnpmRes = await executeCleanup(
      { targetIds: ['pnpm-store-prune'], dryRun: false },
      env,
      {
        getFreeDiskBytes: async () => 100_000,
        prunePnpmStore: async () => ({ status: 'skipped-empty', note: 'pnpm tidak terpasang' }),
      }
    );
    expect(pnpmRes.outcomes[0]?.status).toBe('skipped-empty');

    // I8: Concurrent historyStore writes must never lose entries or collide
    const dataDir = path.join(tmpRoot, '.data-concurrent');
    const store = createHistoryStore(dataDir);
    await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        store.appendHistory({
          id: `run-${idx}`,
          timestamp: '2026-12-29T14:00:00Z',
          dryRun: true,
          totalFreedBytes: 100 * idx,
          totalDeletedFiles: idx,
          totalSkippedFiles: 0,
          freeBeforeBytes: 1000,
          freeAfterBytes: 1000,
          targetIds: ['npm-cache'],
        })
      )
    );
    expect((await store.readHistory()).length).toBe(8);
  });
});
