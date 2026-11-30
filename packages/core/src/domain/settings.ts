/**
 * Einstellungen dieses Geräts (FA-APP-03, FA-APP-04) und die Regel für die
 * Backup-Erinnerung (FA-DAT-06). Siehe ADR 0010.
 */
import { z } from 'zod';
import { PAY_MODELS, type PayModel } from './model.ts';
import { isTimestamp, type Timestamp } from './time.ts';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface DeviceSettings {
  /** Vorbelegung der Vergütung beim Anlegen eines Festes. */
  readonly defaultPayModel: PayModel;
  /** Darstellung: wie das System, hell oder dunkel. */
  readonly theme: Theme;
  /** Zeitpunkt des letzten Backup-Exports auf diesem Gerät. */
  readonly lastBackupAt: Timestamp | null;
  /** Zeitpunkt, zu dem die Backup-Erinnerung weggeklickt wurde. */
  readonly backupReminderDismissedAt: Timestamp | null;
  /**
   * Entscheidung über Daten aus der Zeit vor den Konten (FA-KON-06):
   * übernommen, bewusst auf dem Gerät gelassen, oder noch nicht gefragt.
   */
  readonly localDataAdoption: 'adopted' | 'declined' | null;
}

export const DEFAULT_SETTINGS: DeviceSettings = {
  defaultPayModel: 'commission',
  theme: 'system',
  lastBackupAt: null,
  backupReminderDismissedAt: null,
  localDataAdoption: null,
};

const timestamp = z.custom<Timestamp>(isTimestamp).nullable();

/**
 * Gespeicherte Einstellungen tolerant lesen: Unbekanntes oder Kaputtes fällt auf den
 * Standardwert zurück, damit eine beschädigte Einstellung nie den Start verhindert.
 */
export function parseSettings(raw: unknown): DeviceSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const field = <T>(schema: z.ZodType<T>, key: keyof DeviceSettings, fallback: T): T => {
    const result = schema.safeParse(source[key]);
    return result.success ? result.data : fallback;
  };
  return {
    defaultPayModel: field(z.enum(PAY_MODELS), 'defaultPayModel', DEFAULT_SETTINGS.defaultPayModel),
    theme: field(z.enum(THEMES), 'theme', DEFAULT_SETTINGS.theme),
    lastBackupAt: field(timestamp, 'lastBackupAt', null),
    backupReminderDismissedAt: field(timestamp, 'backupReminderDismissedAt', null),
    localDataAdoption: field(z.enum(['adopted', 'declined']).nullable(), 'localDataAdoption', null),
  };
}

// ---------------------------------------------------------------------------
// Backup-Erinnerung (FA-DAT-06)
// ---------------------------------------------------------------------------

/** Erinnern, wenn das letzte Backup länger her ist … */
export const BACKUP_REMINDER_DAYS = 30;
/** … oder seitdem mehr Buchungen dazugekommen sind. */
export const BACKUP_REMINDER_ENTRIES = 20;
/** Nach dem Wegklicken so lange Ruhe. */
export const BACKUP_REMINDER_SNOOZE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface BackupReminder {
  /** `never`: noch nie gesichert; sonst der Auslöser. */
  readonly reason: 'never' | 'days' | 'entries';
  /** Ganze Tage seit dem letzten Backup; `null`, wenn es keines gibt. */
  readonly daysSinceBackup: number | null;
  /** Buchungen, die seit dem letzten Backup angelegt wurden. */
  readonly entriesSinceBackup: number;
}

/**
 * Erinnerung fällig, wenn es ungesicherte Buchungen gibt und
 * - seit dem letzten Backup (ohne Backup: seit der ältesten ungesicherten Buchung)
 *   mehr als 30 Tage vergangen sind oder
 * - seit dem letzten Backup mehr als 20 Buchungen angelegt wurden.
 * Nach dem Wegklicken ruht sie 7 Tage. Ohne ungesicherte Buchungen gibt es nichts zu sichern.
 */
export function backupReminder(input: {
  readonly lastBackupAt: Timestamp | null;
  readonly dismissedAt: Timestamp | null;
  /** Anlagezeitpunkte aller vorhandenen Buchungen. */
  readonly entryCreatedAts: readonly Timestamp[];
  readonly now: Date;
}): BackupReminder | null {
  const { lastBackupAt, dismissedAt, now } = input;
  const unsaved = input.entryCreatedAts
    .filter((at) => lastBackupAt === null || at > lastBackupAt)
    .sort();
  const oldest = unsaved[0];
  if (oldest === undefined) return null;
  if (
    dismissedAt !== null &&
    now.getTime() - Date.parse(dismissedAt) < BACKUP_REMINDER_SNOOZE_DAYS * DAY_MS
  ) {
    return null;
  }
  const since = Date.parse(lastBackupAt ?? oldest);
  const days = Math.floor((now.getTime() - since) / DAY_MS);
  const tooMany = unsaved.length > BACKUP_REMINDER_ENTRIES;
  if (days <= BACKUP_REMINDER_DAYS && !tooMany) return null;
  return {
    reason: lastBackupAt === null ? 'never' : tooMany ? 'entries' : 'days',
    daysSinceBackup: lastBackupAt === null ? null : days,
    entriesSinceBackup: unsaved.length,
  };
}
