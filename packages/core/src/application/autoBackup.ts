/**
 * Automatische Sicherungen im Konto (ADR 0013, FA-DAT-06).
 *
 * Nach einem erfolgreichen Abgleich prüft die App, ob die letzte Sicherung älter als
 * ein knapper Tag ist, und legt dann ein vollständiges Backup im Konto ab. Wer die App
 * täglich öffnet, hat so jeden Tag eine Sicherung; der Server behält die letzten 30.
 *
 * Ohne Feste und Buchungen wird nichts gesichert: Eine leere Sicherung würde sonst
 * nach und nach die guten verdrängen, z. B. auf einem frisch angemeldeten Gerät.
 */
import { summarizeBackup, type Backup } from '../domain/backup.ts';
import type { Timestamp } from '../domain/time.ts';
import type { BackupStore, Clock, Logger, StoredBackup } from '../ports/index.ts';

/** Abstand zwischen zwei Sicherungen; etwas unter 24 h, damit tägliches Öffnen reicht. */
export const AUTO_BACKUP_INTERVAL_MS = 20 * 60 * 60 * 1000;

/** Ist eine neue Sicherung fällig? Ohne bisherige Sicherung immer. */
export function isBackupDue(latest: Timestamp | undefined, now: Date): boolean {
  if (latest === undefined) return true;
  const last = Date.parse(latest);
  return Number.isNaN(last) || now.getTime() - last >= AUTO_BACKUP_INTERVAL_MS;
}

export type AutoBackupResult = 'created' | 'not_due' | 'empty';

export interface AutoBackupDependencies {
  readonly useCases: {
    exportBackup(): Promise<Backup>;
    restoreBackup(raw: unknown): Promise<void>;
  };
  readonly store: BackupStore;
  readonly clock: Clock;
  readonly logger: Logger;
}

export function createAutoBackup({ useCases, store, clock, logger }: AutoBackupDependencies) {
  let running: Promise<AutoBackupResult> | null = null;

  async function runOnce(): Promise<AutoBackupResult> {
    const [latest] = await store.list();
    if (!isBackupDue(latest?.createdAt, clock.now())) return 'not_due';
    const backup = await useCases.exportBackup();
    const summary = summarizeBackup(backup);
    if (summary.fests === 0 && summary.entries === 0) return 'empty';
    await store.save(backup, summary);
    logger.info('Automatische Sicherung angelegt', summary);
    return 'created';
  }

  return {
    /**
     * Legt eine Sicherung an, wenn eine fällig ist. Läuft schon eine Prüfung, wird auf
     * diese gewartet. Netz- und Serverfehler werfen; der nächste Abgleich versucht es neu.
     */
    runIfDue(): Promise<AutoBackupResult> {
      running ??= runOnce().finally(() => {
        running = null;
      });
      return running;
    },

    /** Sicherungen im Konto, neueste zuerst. */
    list(): Promise<StoredBackup[]> {
      return store.list();
    },

    /** Ersetzt alle Daten durch die gewählte Sicherung, wie beim Datei-Backup (FA-DAT-02). */
    async restore(id: string): Promise<void> {
      await useCases.restoreBackup(await store.load(id));
    },
  };
}

export type AutoBackup = ReturnType<typeof createAutoBackup>;
