import { describe, expect, it } from 'vitest';
import { aFest, testId } from '../testing/builders.ts';
import {
  BACKUP_FORMAT,
  BackupError,
  migrateBackup,
  parseBackup,
  summarizeBackup,
  type Backup,
} from './backup.ts';
import type { Entry, Shift } from './model.ts';
import { SCHEMA_VERSION } from './schemas.ts';
import type { Timestamp } from './time.ts';

const EXPORTED = '2026-11-30T12:00:00.000Z' as Timestamp;

function sampleBackup(): Backup {
  const a = aFest({ name: 'Volksfest Musterstadt' })
    .day('2026-09-11', 333)
    .multiEntry(['2026-09-12', '2026-09-13'], 'daily_earnings', 888)
    .festEntry('back_payment', 66)
    .build();
  const b = aFest({ name: 'Hochzeit Familie Muster', kind: 'wedding' })
    .day('2026-08-01', 444)
    .build();
  const deleted = { ...(b.entries[0] as Entry), id: testId(), deletedAt: EXPORTED };
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: EXPORTED,
    fests: [a.fest, b.fest],
    shifts: [...a.shifts, ...b.shifts],
    entries: [...a.entries, ...b.entries, deleted],
  };
}

const roundTrip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function errorOf(raw: unknown): BackupError {
  try {
    parseBackup(raw);
  } catch (error) {
    return error as BackupError;
  }
  throw new Error('kein Fehler');
}

describe('[FA-DAT-01] [FA-DAT-02] Backup-Datei', () => {
  it('liest ein gültiges Backup nach JSON-Hin-und-Zurück unverändert ein', () => {
    const backup = sampleBackup();
    expect(parseBackup(roundTrip(backup))).toEqual(backup);
  });

  it('zählt aktive Feste und Buchungen', () => {
    expect(summarizeBackup(sampleBackup())).toEqual({ fests: 2, entries: 4 });
  });

  it.each([null, 'text', [], {}, { format: 'etwas-anderes' }])(
    'erkennt %o nicht als Backup',
    (raw) => {
      expect(errorOf(raw).code).toBe('not_a_backup');
    },
  );

  it('lehnt unbekannte und neuere Versionen ab', () => {
    const backup = sampleBackup();
    expect(errorOf({ ...backup, schemaVersion: 'eins' }).code).toBe('invalid');
    expect(errorOf({ ...backup, schemaVersion: 0 }).code).toBe('invalid');
    expect(errorOf({ ...backup, schemaVersion: SCHEMA_VERSION + 1 }).code).toBe('newer_version');
  });

  it('lehnt ungültige Datensätze mit Hinweis auf die Stelle ab', () => {
    const backup = sampleBackup();
    const broken = { ...backup, entries: [{ ...backup.entries[0], amount: 0 }] };
    const error = errorOf(roundTrip(broken));
    expect(error.code).toBe('invalid');
    expect(error.details[0]).toMatch(/^entries\.0\.amount/);
    expect(error.message).toContain('invalid');
  });

  it.each<[string, (b: Backup) => Backup]>([
    [
      'doppelte Fest-IDs',
      (b) => ({ ...b, fests: [...b.fests, b.fests[0] as Backup['fests'][number]] }),
    ],
    ['doppelte Schicht-IDs', (b) => ({ ...b, shifts: [...b.shifts, b.shifts[0] as Shift] })],
    ['doppelte Buchungs-IDs', (b) => ({ ...b, entries: [...b.entries, b.entries[0] as Entry] })],
    ['Schicht ohne Fest', (b) => ({ ...b, fests: b.fests.slice(1) })],
    [
      'Buchung auf fremder Schicht',
      (b) => ({
        ...b,
        entries: b.entries.map((e, i) =>
          i === 0 ? { ...e, shiftIds: [(b.shifts.at(-1) as Shift).id] } : e,
        ),
      }),
    ],
  ])('erkennt Unstimmigkeiten: %s', (_, corrupt) => {
    const error = errorOf(roundTrip(corrupt(sampleBackup())));
    expect(error.code).toBe('inconsistent');
    expect(error.details.length).toBeGreaterThan(0);
  });

  it('erkennt Buchungen ohne Fest', () => {
    const backup = sampleBackup();
    const orphan = {
      ...(backup.entries.at(-2) as Entry),
      id: testId(),
      festId: testId(),
      shiftIds: [],
    };
    expect(errorOf(roundTrip({ ...backup, entries: [...backup.entries, orphan] })).code).toBe(
      'inconsistent',
    );
  });
});

describe('[FA-DAT-03] Migration älterer Backups', () => {
  it('führt Migrationen Schritt für Schritt bis zur Zielversion aus', () => {
    const migrated = migrateBackup(
      { schemaVersion: 1, value: 'a' },
      {
        1: (raw) => ({ ...raw, value: `${String(raw['value'])}b` }),
        2: (raw) => ({ ...raw, value: `${String(raw['value'])}c` }),
      },
      3,
    );
    expect(migrated).toEqual({ schemaVersion: 3, value: 'abc' });
  });

  it('meldet eine fehlende Migration', () => {
    expect(() => migrateBackup({ schemaVersion: 1 }, {}, 2)).toThrow(BackupError);
  });

  it('[FA-SCH-06] Version 1 → 2: Rolle und Schichtart werden zu Tags', () => {
    const migrated = migrateBackup({
      schemaVersion: 1,
      shifts: [
        { id: 'a', role: 'server', roleNote: 'Mittelschicht' },
        { id: 'b', role: null, roleNote: null },
      ],
    });
    expect(migrated).toEqual({
      schemaVersion: 2,
      shifts: [
        { id: 'a', tags: ['Bedienung', 'Mittelschicht'] },
        { id: 'b', tags: [] },
      ],
    });
  });

  it('[FA-SCH-06] Version 1 → 2 lässt kaputte Schichten für die spätere Prüfung stehen', () => {
    expect(migrateBackup({ schemaVersion: 1, shifts: 'kaputt' })).toEqual({
      schemaVersion: 2,
      shifts: 'kaputt',
    });
    expect(migrateBackup({ schemaVersion: 1, shifts: [null] })).toEqual({
      schemaVersion: 2,
      shifts: [null],
    });
  });

  it('lässt aktuelle Backups unverändert', () => {
    const raw = { schemaVersion: 2, x: 1 };
    expect(migrateBackup(raw)).toBe(raw);
  });
});
