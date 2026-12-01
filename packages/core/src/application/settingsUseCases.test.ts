/** Einstellungen, Backup-Erinnerung, CSV-Zeilen, Alle Daten löschen. Daten erfunden. */
import { describe, expect, it, vi } from 'vitest';
import { isoDate } from '../domain/time.ts';
import { euro } from '../testing/builders.ts';
import { IN_MEMORY_OWNER_ID, createInMemoryAdapters } from '../testing/inMemory.ts';
import { createUseCases } from './useCases.ts';

function setup(extra: Partial<Parameters<typeof createUseCases>[0]> = {}) {
  const adapters = createInMemoryAdapters();
  return { ...adapters, useCases: createUseCases({ ...adapters, ...extra }) };
}

describe('[FA-APP-03] Einstellungen', () => {
  it('liefert Standardwerte und speichert Änderungen je Besitzer', async () => {
    const { useCases, settings } = setup();
    expect(await useCases.getSettings()).toMatchObject({
      defaultPayModel: 'commission',
      theme: 'system',
    });

    await useCases.updateSettings({ theme: 'dark' });
    await useCases.updateSettings({ defaultPayModel: 'hourly' });

    expect(await useCases.getSettings()).toMatchObject({
      defaultPayModel: 'hourly',
      theme: 'dark',
    });
    expect(settings.raw.get(IN_MEMORY_OWNER_ID)).toMatchObject({ theme: 'dark' });
  });

  it('[NFA-ERW-05] meldet Änderungen an Abonnenten', async () => {
    const { useCases } = setup();
    const listener = vi.fn();
    const unsubscribe = useCases.subscribe(listener);
    await useCases.updateSettings({ theme: 'light' });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await useCases.updateSettings({ theme: 'dark' });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('[FA-DAT-06] Backup-Erinnerung', () => {
  it('erinnert nach Import ohne Backup, schweigt nach dem Export und nach dem Wegklicken', async () => {
    const { useCases, clock } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    for (let i = 0; i < 21; i++) await useCases.addDayEntry({ festId: fest.id, amount: euro(12) });

    expect(await useCases.getBackupReminder()).toMatchObject({
      reason: 'never',
      entriesSinceBackup: 21,
    });

    await useCases.dismissBackupReminder();
    expect(await useCases.getBackupReminder()).toBeNull();
    clock.advance(8 * 24 * 60 * 60 * 1000);
    expect(await useCases.getBackupReminder()).not.toBeNull();

    const backup = await useCases.exportBackup();
    expect((await useCases.getSettings()).lastBackupAt).toBe(backup.exportedAt);
    expect(await useCases.getBackupReminder()).toBeNull();
  });

  it('zählt gelöschte Buchungen nicht', async () => {
    const { useCases, clock } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(12) });
    await useCases.deleteEntry(entry.id);
    clock.advance(40 * 24 * 60 * 60 * 1000);
    expect(await useCases.getBackupReminder()).toBeNull();
  });
});

describe('[NFA-ZUV-03] Dauerhafter Speicher', () => {
  it('meldet den Status der Umgebung und warnt bei Ablehnung', async () => {
    const { useCases, logger } = setup({
      storage: { request: () => Promise.resolve('not_persisted') },
    });
    expect(await useCases.ensurePersistentStorage()).toBe('not_persisted');
    expect(logger.records.at(-1)).toMatchObject({ level: 'warn' });
  });

  it('ohne Port: unsupported', async () => {
    const { useCases } = setup();
    expect(await useCases.ensurePersistentStorage()).toBe('unsupported');
  });
});

describe('[FA-DAT-04] exportEntryRows', () => {
  it('liefert jede Buchung einmal, Feste nach erstem Tag, Fest-Posten zuletzt', async () => {
    const { useCases } = setup();
    const late = await useCases.createFest({ name: 'Spät', kind: 'folk_festival' });
    await useCases.addDayEntry({ festId: late.id, date: isoDate('2026-09-12'), amount: euro(111) });
    const early = await useCases.createFest({ name: 'Früh', kind: 'folk_festival' });
    await useCases.addFestEntry({ festId: early.id, category: 'back_payment', amount: euro(55) });
    await useCases.addMultiDayEntry({
      festId: early.id,
      dates: [isoDate('2026-05-02'), isoDate('2026-05-01')],
      amount: euro(222),
    });
    await useCases.addDayEntry({ festId: early.id, date: isoDate('2026-04-30'), amount: euro(33) });
    const empty = await useCases.createFest({ name: 'Ohne Tage', kind: 'other' });
    await useCases.addFestEntry({ festId: empty.id, category: 'bonus', amount: euro(9) });

    const rows = await useCases.exportEntryRows();
    expect(rows.map((r) => [r.fest.name, r.year, r.dates, r.entry.amount])).toEqual([
      ['Früh', 2026, ['2026-04-30'], euro(33)],
      ['Früh', 2026, ['2026-05-01', '2026-05-02'], euro(222)],
      ['Früh', 2026, [], euro(55)],
      ['Spät', 2026, ['2026-09-12'], euro(111)],
      ['Ohne Tage', 2026, [], euro(9)],
    ]);
  });
});

describe('[FA-DAT-07] deleteAllData', () => {
  it('löscht alle Feste, Tage und Buchungen weich (für den Abgleich), behält die Einstellungen', async () => {
    const { useCases, fests, shifts, entries, logger } = setup();
    await useCases.updateSettings({ theme: 'dark' });
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(12) });

    await useCases.deleteAllData();

    for (const repo of [fests, shifts, entries]) {
      const all = await repo.listAll(IN_MEMORY_OWNER_ID);
      expect(all.length).toBeGreaterThan(0);
      expect(all.every((record) => record.deletedAt !== null && record.rev === 2)).toBe(true);
    }
    expect(await useCases.getOverview()).toMatchObject({ fests: [] });
    // Bereits Gelöschtes bleibt unverändert.
    await useCases.deleteAllData();
    expect((await entries.listAll(IN_MEMORY_OWNER_ID))[0]?.rev).toBe(2);
    expect((await useCases.getSettings()).theme).toBe('dark');
    expect(logger.records.at(-1)?.message).toBe('Alle Daten gelöscht');
  });
});
