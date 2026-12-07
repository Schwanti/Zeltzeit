/**
 * Backup-Datei (FA-DAT-01 bis -03, NFA-ERW-08).
 *
 * Eine Backup-Datei enthält alle Datensätze eines Besitzers, auch gelöschte, im selben
 * Format wie die Datenbank. Sie ist versioniert; ältere Versionen werden beim Einlesen
 * migriert, neuere abgelehnt. Später ist der erste Upload zu einem Server derselbe Vorgang.
 */
import { z } from 'zod';
import type { Entry, Fest, Id, Shift } from './model.ts';
import {
  SCHEMA_VERSION,
  entrySchema,
  festSchema,
  shiftSchema,
  timestampSchema,
} from './schemas.ts';
import { legacyShiftTags } from './tags.ts';
import type { Timestamp } from './time.ts';

export const BACKUP_FORMAT = 'zeltzeit-backup';

export interface Backup {
  readonly format: typeof BACKUP_FORMAT;
  readonly schemaVersion: number;
  readonly exportedAt: Timestamp;
  readonly fests: readonly Fest[];
  readonly shifts: readonly Shift[];
  readonly entries: readonly Entry[];
}

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.literal(SCHEMA_VERSION),
  exportedAt: timestampSchema,
  fests: z.array(festSchema),
  shifts: z.array(shiftSchema),
  entries: z.array(entrySchema),
});

export type BackupErrorCode = 'not_a_backup' | 'newer_version' | 'invalid' | 'inconsistent';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    readonly details: readonly string[] = [],
  ) {
    super(`Backup ungültig (${code})${details.length ? `: ${details.join('; ')}` : ''}`);
    this.name = 'BackupError';
  }
}

export type BackupMigration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migrationen alter Backup-Versionen auf die aktuelle (NFA-ZUV-04, FA-DAT-03).
 * Schlüssel = Version, von der auf die nächste migriert wird.
 */
export const BACKUP_MIGRATIONS: Readonly<Record<number, BackupMigration>> = {
  /** 1 → 2: Rolle und Schichtart einer Schicht werden zu Tags (FA-SCH-06). */
  1: (raw) => ({
    ...raw,
    shifts: Array.isArray(raw['shifts'])
      ? raw['shifts'].map((shift: unknown) => {
          if (typeof shift !== 'object' || shift === null) return shift;
          const { role, roleNote, ...rest } = shift as Record<string, unknown>;
          return { ...rest, tags: legacyShiftTags(role, roleNote) };
        })
      : raw['shifts'],
  }),
};

/** Bringt ein Backup Schritt für Schritt auf die Zielversion. */
export function migrateBackup(
  raw: Record<string, unknown>,
  migrations: Readonly<Record<number, BackupMigration>> = BACKUP_MIGRATIONS,
  target: number = SCHEMA_VERSION,
): Record<string, unknown> {
  let current = raw;
  for (let version = Number(raw['schemaVersion']); version < target; version += 1) {
    const step = migrations[version];
    if (!step) throw new BackupError('invalid', [`Keine Migration von Version ${String(version)}`]);
    current = { ...step(current), schemaVersion: version + 1 };
  }
  return current;
}

/** Prüft, dass alle Verweise aufgehen: Schichten und Buchungen gehören zu vorhandenen Festen. */
function checkConsistency(backup: Backup): string[] {
  const problems: string[] = [];
  const duplicates = (ids: readonly Id[]) => ids.length !== new Set(ids).size;
  if (duplicates(backup.fests.map((f) => f.id))) problems.push('Doppelte Fest-IDs');
  if (duplicates(backup.shifts.map((s) => s.id))) problems.push('Doppelte Schicht-IDs');
  if (duplicates(backup.entries.map((e) => e.id))) problems.push('Doppelte Buchungs-IDs');

  const festIds = new Set(backup.fests.map((fest) => fest.id));
  const shiftFest = new Map(backup.shifts.map((shift) => [shift.id, shift.festId]));
  for (const shift of backup.shifts) {
    if (!festIds.has(shift.festId)) problems.push(`Schicht ${shift.id} ohne Fest`);
  }
  for (const entry of backup.entries) {
    if (!festIds.has(entry.festId)) problems.push(`Buchung ${entry.id} ohne Fest`);
    for (const shiftId of entry.shiftIds) {
      if (shiftFest.get(shiftId) !== entry.festId) {
        problems.push(`Buchung ${entry.id} verweist auf fremde Schicht ${shiftId}`);
      }
    }
  }
  return problems;
}

/**
 * Liest eine Backup-Datei (bereits als JSON geparst) vollständig geprüft ein.
 * Wirft `BackupError` mit verständlichem Code; ändert nie Daten.
 */
export function parseBackup(raw: unknown): Backup {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    (raw as { format?: unknown }).format !== BACKUP_FORMAT
  ) {
    throw new BackupError('not_a_backup');
  }
  const record = raw as Record<string, unknown>;
  const version = record['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupError('invalid', ['Unbekannte Version']);
  }
  if (version > SCHEMA_VERSION) throw new BackupError('newer_version');

  const result = backupSchema.safeParse(migrateBackup(record), {
    error: z.locales.de().localeError,
  });
  if (!result.success) {
    throw new BackupError(
      'invalid',
      result.error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }
  const backup: Backup = result.data;
  const problems = checkConsistency(backup);
  if (problems.length > 0) throw new BackupError('inconsistent', problems.slice(0, 5));
  return backup;
}

/** Anzahl der aktiven Feste und Buchungen, z. B. für die Rückfrage vor dem Wiederherstellen. */
export function summarizeBackup(backup: Backup): { fests: number; entries: number } {
  return {
    fests: backup.fests.filter((fest) => fest.deletedAt === null).length,
    entries: backup.entries.filter((entry) => entry.deletedAt === null).length,
  };
}
