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

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.promises.rename(tmpPath, filePath);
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

  return {
    async readHistory(): Promise<ActivityLogEntry[]> {
      const data = await readJsonSafe<unknown>(historyPath, []);
      return Array.isArray(data) ? (data as ActivityLogEntry[]) : [];
    },

    async appendHistory(entry: ActivityLogEntry): Promise<void> {
      const existing = await this.readHistory();
      const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
      await writeJsonAtomic(historyPath, next);
    },

    async readServiceBackups(): Promise<Record<string, ServiceBackupRecord>> {
      const data = await readJsonSafe<unknown>(backupPath, {});
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data as Record<string, ServiceBackupRecord>;
      }
      return {};
    },

    async saveServiceBackup(record: ServiceBackupRecord): Promise<void> {
      const existing = await this.readServiceBackups();
      // Preserve the very first original startup mode if already backed up
      if (!existing[record.serviceName]) {
        existing[record.serviceName] = record;
        await writeJsonAtomic(backupPath, existing);
      }
    },

    async removeServiceBackup(serviceName: string): Promise<void> {
      const existing = await this.readServiceBackups();
      if (existing[serviceName]) {
        delete existing[serviceName];
        await writeJsonAtomic(backupPath, existing);
      }
    },
  };
}
