import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ActivityLogEntry, ServiceBackupRecord } from '../shared/types.js';

export interface HistoryStore {
  readHistory(): Promise<ActivityLogEntry[]>;
  appendHistory(entry: ActivityLogEntry): Promise<void>;
  readServiceBackups(): Promise<Record<string, ServiceBackupRecord>>;
  saveServiceBackup(record: ServiceBackupRecord): Promise<void>;
  removeServiceBackup(serviceName: string): Promise<void>;
}

const MAX_HISTORY_ENTRIES = 100;

async function renameWithWindowsRetry(src: string, dest: string): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await fs.promises.rename(src, dest);
      return;
    } catch (err: any) {
      if ((err?.code === 'EPERM' || err?.code === 'EBUSY') && attempt < 3) {
        await new Promise((r) => setTimeout(r, 30 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.promises.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await renameWithWindowsRetry(tmpPath, filePath);
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function readJsonSafe<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.promises.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function createHistoryStore(dataDir: string): HistoryStore {
  const historyPath = path.join(dataDir, 'history.json');
  const backupPath = path.join(dataDir, 'service-backups.json');

  // Serialize all write mutations so concurrent calls never overwrite each other
  let writeChain: Promise<void> = Promise.resolve();
  const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = writeChain.then(fn, fn);
    writeChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  };

  return {
    async readHistory(): Promise<ActivityLogEntry[]> {
      const data = await readJsonSafe<unknown>(historyPath, []);
      return Array.isArray(data) ? (data as ActivityLogEntry[]) : [];
    },

    async appendHistory(entry: ActivityLogEntry): Promise<void> {
      return enqueue(async () => {
        const existing = await this.readHistory();
        const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
        await writeJsonAtomic(historyPath, next);
      });
    },

    async readServiceBackups(): Promise<Record<string, ServiceBackupRecord>> {
      const data = await readJsonSafe<unknown>(backupPath, {});
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data as Record<string, ServiceBackupRecord>;
      }
      return {};
    },

    async saveServiceBackup(record: ServiceBackupRecord): Promise<void> {
      return enqueue(async () => {
        const existing = await this.readServiceBackups();
        // Preserve the very first original startup mode if already backed up
        if (!Object.hasOwn(existing, record.serviceName)) {
          existing[record.serviceName] = record;
          await writeJsonAtomic(backupPath, existing);
        }
      });
    },

    async removeServiceBackup(serviceName: string): Promise<void> {
      return enqueue(async () => {
        const existing = await this.readServiceBackups();
        if (Object.hasOwn(existing, serviceName)) {
          delete existing[serviceName];
          await writeJsonAtomic(backupPath, existing);
        }
      });
    },
  };
}
