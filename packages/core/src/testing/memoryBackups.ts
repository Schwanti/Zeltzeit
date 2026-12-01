/** Sicherungen im Speicher, für Tests (Port `BackupStore`). Behält wie der Server 30. */
import type { Backup } from '../domain/backup.ts';
import { toTimestamp } from '../domain/time.ts';
import type { BackupStore, Clock, StoredBackup } from '../ports/index.ts';

export const MEMORY_BACKUP_LIMIT = 30;

export interface MemoryBackupStore extends BackupStore {
  /** Gespeicherte Inhalte, neueste zuerst. */
  readonly saved: { readonly info: StoredBackup; readonly data: unknown }[];
}

export function createMemoryBackupStore(clock: Clock): MemoryBackupStore {
  const saved: { info: StoredBackup; data: unknown }[] = [];
  let next = 1;
  return {
    saved,
    list() {
      return Promise.resolve(saved.map((item) => item.info));
    },
    save(backup: Backup, summary) {
      const info = {
        id: `backup-${String(next++)}`,
        createdAt: toTimestamp(clock.now()),
        ...summary,
      };
      // Wie über das Netz: eine Kopie, keine geteilten Objekte.
      saved.unshift({ info, data: JSON.parse(JSON.stringify(backup)) as unknown });
      saved.splice(MEMORY_BACKUP_LIMIT);
      return Promise.resolve();
    },
    load(id: string) {
      const found = saved.find((item) => item.info.id === id);
      return found ? Promise.resolve(found.data) : Promise.reject(new Error('unbekannt'));
    },
  };
}
