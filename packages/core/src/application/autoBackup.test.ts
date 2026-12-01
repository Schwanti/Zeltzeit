/** Automatische Sicherungen im Konto (FA-DAT-06, ADR 0013). Alle Daten erfunden. */
import { describe, expect, it, vi } from 'vitest';
import type { Id } from '../domain/model.ts';
import { isoDate, type Timestamp } from '../domain/time.ts';
import { euro } from '../testing/builders.ts';
import { createInMemoryAdapters } from '../testing/inMemory.ts';
import { createMemoryBackupStore } from '../testing/memoryBackups.ts';
import { AUTO_BACKUP_INTERVAL_MS, createAutoBackup, isBackupDue } from './autoBackup.ts';
import { createUseCases } from './useCases.ts';

const ACCOUNT = '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' as Id;
const HOUR = 3_600_000;

function setup() {
  const adapters = createInMemoryAdapters(ACCOUNT);
  const useCases = createUseCases(adapters);
  const store = createMemoryBackupStore(adapters.clock);
  const auto = createAutoBackup({
    useCases,
    store,
    clock: adapters.clock,
    logger: adapters.logger,
  });
  return { adapters, useCases, store, auto };
}

async function addFest(
  useCases: ReturnType<typeof createUseCases>,
  name = 'Volksfest Musterstadt',
) {
  const fest = await useCases.createFest({ name, kind: 'folk_festival' });
  await useCases.addDayEntry({ festId: fest.id, date: isoDate('2026-09-11'), amount: euro(333) });
  return fest;
}

describe('[FA-DAT-06] isBackupDue', () => {
  const at = (iso: string) => iso as Timestamp;

  it('ist ohne Sicherung und nach knapp einem Tag fällig', () => {
    const now = new Date('2026-09-12T20:00:00.000Z');
    expect(isBackupDue(undefined, now)).toBe(true);
    expect(isBackupDue(at('2026-09-12T00:00:00.000Z'), now)).toBe(true);
    expect(isBackupDue(at('2026-09-12T00:00:00.001Z'), now)).toBe(false);
    expect(AUTO_BACKUP_INTERVAL_MS).toBe(20 * HOUR);
  });

  it('behandelt einen kaputten Zeitpunkt als fällig', () => {
    expect(isBackupDue(at('kaputt'), new Date())).toBe(true);
  });
});

describe('[FA-DAT-06] automatische Sicherung', () => {
  it('legt die erste Sicherung an und dann höchstens eine je knappem Tag', async () => {
    const { adapters, useCases, store, auto } = setup();
    await addFest(useCases);

    expect(await auto.runIfDue()).toBe('created');
    expect(await auto.runIfDue()).toBe('not_due');
    adapters.clock.advance(19 * HOUR);
    expect(await auto.runIfDue()).toBe('not_due');
    adapters.clock.advance(1 * HOUR);
    expect(await auto.runIfDue()).toBe('created');

    const list = await auto.list();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ fests: 1, entries: 1 });
    expect(Date.parse(list[0]?.createdAt ?? '')).toBeGreaterThan(
      Date.parse(list[1]?.createdAt ?? ''),
    );
    expect(store.saved[0]?.data).toMatchObject({ format: 'zeltzeit-backup' });
  });

  it('sichert ohne Daten nichts, damit leere Sicherungen gute nicht verdrängen', async () => {
    const { auto, store } = setup();
    expect(await auto.runIfDue()).toBe('empty');
    expect(store.saved).toEqual([]);
  });

  it('startet bei gleichzeitigen Aufrufen nur eine Sicherung', async () => {
    const { useCases, store, auto } = setup();
    await addFest(useCases);
    const save = vi.spyOn(store, 'save');
    const results = await Promise.all([auto.runIfDue(), auto.runIfDue()]);
    expect(results).toEqual(['created', 'created']);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('[FA-DAT-02] stellt eine Sicherung wieder her', async () => {
    const { adapters, useCases, auto } = setup();
    await addFest(useCases, 'Volksfest Musterstadt');
    await auto.runIfDue();
    const [saved] = await auto.list();

    // Danach geht etwas schief: ein Fest gelöscht, ein anderes angelegt.
    adapters.clock.advance(HOUR);
    const [first] = (await useCases.getOverview()).fests;
    if (first) await useCases.deleteFest(first.fest.id);
    await addFest(useCases, 'Kellerfest Beispielhausen');

    await auto.restore(saved?.id ?? '');
    const names = (await useCases.getOverview()).fests.map((item) => item.fest.name);
    expect(names).toEqual(['Volksfest Musterstadt']);
  });

  it('meldet Fehler der Ablage an den Aufrufer, ohne etwas zu ändern', async () => {
    const { useCases, store, auto } = setup();
    await addFest(useCases);
    vi.spyOn(store, 'save').mockRejectedValueOnce(new Error('offline'));
    await expect(auto.runIfDue()).rejects.toThrow('offline');
    expect(store.saved).toEqual([]);
    expect(await auto.runIfDue()).toBe('created');
  });
});
