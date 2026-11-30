import { describe, expect, it } from 'vitest';
import type { Timestamp } from './time.ts';
import { DEFAULT_SETTINGS, backupReminder, parseSettings } from './settings.ts';

const at = (iso: string) => `${iso}T12:00:00.000Z` as Timestamp;
const now = new Date('2026-09-11T12:00:00.000Z');

describe('[FA-APP-03] parseSettings', () => {
  it('ergänzt fehlende Werte mit Standardwerten', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('kaputt')).toEqual(DEFAULT_SETTINGS);
  });

  it('übernimmt gültige und verwirft ungültige Werte einzeln', () => {
    expect(
      parseSettings({
        defaultPayModel: 'flat',
        theme: 'neon',
        lastBackupAt: at('2026-09-01'),
        backupReminderDismissedAt: 'gestern',
        localDataAdoption: 'adopted',
        unbekannt: 1,
      }),
    ).toEqual({
      defaultPayModel: 'flat',
      theme: 'system',
      lastBackupAt: at('2026-09-01'),
      backupReminderDismissedAt: null,
      localDataAdoption: 'adopted',
    });
  });
});

describe('[FA-DAT-06] backupReminder', () => {
  const base = { lastBackupAt: null, dismissedAt: null, now };

  it('nichts zu sichern: keine Erinnerung', () => {
    expect(backupReminder({ ...base, entryCreatedAts: [] })).toBeNull();
    expect(
      backupReminder({
        ...base,
        lastBackupAt: at('2026-09-10'),
        entryCreatedAts: [at('2026-01-01')],
      }),
    ).toBeNull();
  });

  it('ohne Backup: erinnert, wenn die älteste Buchung mehr als 30 Tage alt ist', () => {
    expect(backupReminder({ ...base, entryCreatedAts: [at('2026-08-12')] })).toBeNull();
    expect(
      backupReminder({ ...base, entryCreatedAts: [at('2026-08-11'), at('2026-09-10')] }),
    ).toEqual({
      reason: 'never',
      daysSinceBackup: null,
      entriesSinceBackup: 2,
    });
  });

  it('erinnert, wenn das letzte Backup mehr als 30 Tage her ist', () => {
    expect(
      backupReminder({
        ...base,
        lastBackupAt: at('2026-08-11'),
        entryCreatedAts: [at('2026-09-01')],
      }),
    ).toEqual({ reason: 'days', daysSinceBackup: 31, entriesSinceBackup: 1 });
    expect(
      backupReminder({
        ...base,
        lastBackupAt: at('2026-08-12'),
        entryCreatedAts: [at('2026-09-01')],
      }),
    ).toBeNull();
  });

  it('erinnert bei mehr als 20 neuen Buchungen, auch wenn das Backup jung ist', () => {
    const entries = (count: number) => Array.from({ length: count }, () => at('2026-09-10'));
    const recent = { ...base, lastBackupAt: at('2026-09-09') };
    expect(backupReminder({ ...recent, entryCreatedAts: entries(20) })).toBeNull();
    expect(backupReminder({ ...recent, entryCreatedAts: entries(21) })).toEqual({
      reason: 'entries',
      daysSinceBackup: 2,
      entriesSinceBackup: 21,
    });
    // Ohne Backup gilt „noch nie“ als Grund.
    expect(backupReminder({ ...base, entryCreatedAts: entries(21) })?.reason).toBe('never');
  });

  it('ruht 7 Tage nach dem Wegklicken', () => {
    const due = { ...base, entryCreatedAts: [at('2026-01-01')] };
    expect(backupReminder({ ...due, dismissedAt: at('2026-09-05') })).toBeNull();
    expect(backupReminder({ ...due, dismissedAt: at('2026-09-04') })).not.toBeNull();
  });
});
