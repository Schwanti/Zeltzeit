/** Abgleich mit dem Server (FA-SYN-01 bis -05, IT-SYN-01 bis -04). Alle Daten erfunden. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Id } from '../domain/model.ts';
import { isoDate } from '../domain/time.ts';
import { euro } from '../testing/builders.ts';
import { createInMemoryAdapters } from '../testing/inMemory.ts';
import { InMemorySyncStateStore, MemoryRemote } from '../testing/memoryRemote.ts';
import { SYNC_PAGE_SIZE, createSync, parseSyncState, rewindCursor } from './sync.ts';
import { createUseCases } from './useCases.ts';

const ACCOUNT = '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' as Id;
const OTHER = '6c4b2a1f-2d3e-4f5a-9b0c-1d2e3f4a5b6c' as Id;

/** Ein Gerät mit eigener lokaler Datenbank, angemeldet mit einem Konto. */
function device(server: MemoryRemote, account: Id = ACCOUNT, offsetHours = 0) {
  const adapters = createInMemoryAdapters(account);
  // Eigene Uhr je Gerät, damit die IDs (UUIDv7) sich nicht überschneiden.
  adapters.clock.advance(offsetHours * 3_600_000);
  const syncState = new InMemorySyncStateStore();
  const useCases = createUseCases(adapters);
  const sync = createSync({ ...adapters, remote: server.as(account), syncState });
  return { adapters, useCases, sync, syncState };
}

async function festWithDay(useCases: ReturnType<typeof createUseCases>, name: string) {
  const fest = await useCases.createFest({ name, kind: 'folk_festival' });
  const { entry } = await useCases.addDayEntry({
    festId: fest.id,
    date: isoDate('2026-09-11'),
    amount: euro(333),
  });
  return { fest, entry };
}

describe('[FA-SYN-01] [IT-SYN-01] Hochladen und Herunterladen', () => {
  it('lädt alle lokalen Daten hoch und ein zweites Gerät bekommt sie', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    await festWithDay(phone.useCases, 'Volksfest Musterstadt');

    expect(await phone.sync.pendingCount()).toBe(3);
    expect(await phone.sync.run()).toEqual({ pushed: 3, pulled: 0, conflicts: 0 });
    expect(await phone.sync.pendingCount()).toBe(0);
    expect(server.rows('fests')).toHaveLength(1);

    expect(await laptop.sync.run()).toEqual({ pushed: 0, pulled: 3, conflicts: 0 });
    const overview = await laptop.useCases.getOverview();
    expect(overview.fests.map((f) => f.fest.name)).toEqual(['Volksfest Musterstadt']);
    expect(overview.total.net).toBe(euro(333));
    // Herunterladenes gilt als bekannt und wird nicht zurück hochgeladen.
    expect(await laptop.sync.pendingCount()).toBe(0);
  });

  it('[FA-SYN-02] gibt Änderungen und Löschungen weiter', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    const { fest, entry } = await festWithDay(phone.useCases, 'Volksfest Musterstadt');
    await phone.sync.run();
    await laptop.sync.run();

    await laptop.useCases.updateEntry(entry.id, { amount: euro(444) });
    await laptop.useCases.updateFest(fest.id, { name: 'Volksfest Beispielhausen' });
    await laptop.sync.run();
    await phone.sync.run();
    let details = await phone.useCases.getFestDetails(fest.id);
    expect(details.fest.name).toBe('Volksfest Beispielhausen');
    expect(details.figures.gross).toBe(euro(444));

    await phone.useCases.deleteFest(fest.id);
    await phone.sync.run();
    await laptop.sync.run();
    expect((await laptop.useCases.getOverview()).fests).toEqual([]);
    details = await phone.useCases.getFestDetails(fest.id).catch(() => details);
    expect(server.rows('fests')[0]?.deletedAt).not.toBeNull();
  });

  it('lädt Buchungen vor Tagen vor Festen herunter, damit ein Fest nie ohne Beträge erscheint', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    await festWithDay(phone.useCases, 'Volksfest Musterstadt');
    await phone.sync.run();
    server.calls.length = 0;
    await laptop.sync.run();
    expect(server.calls.filter((c) => c.startsWith('pull:'))).toEqual([
      'pull:entries',
      'pull:shifts',
      'pull:fests',
    ]);
  });

  it('ist wiederholbar: ein zweiter Durchgang ändert nichts', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    await festWithDay(phone.useCases, 'Volksfest Musterstadt');
    await phone.sync.run();
    expect(await phone.sync.run()).toEqual({ pushed: 0, pulled: 0, conflicts: 0 });
  });

  it('lädt in Seiten hoch und herunter', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    const fest = await phone.useCases.createFest({ name: 'Großes Fest', kind: 'folk_festival' });
    for (let i = 0; i < SYNC_PAGE_SIZE + 5; i++) {
      await phone.useCases.addFestEntry({ festId: fest.id, category: 'bonus', amount: euro(1) });
    }
    await phone.sync.run();
    expect(server.calls.filter((c) => c === 'push:entries')).toHaveLength(2);
    expect((await laptop.sync.run()).pulled).toBe(SYNC_PAGE_SIZE + 6);
    expect((await laptop.useCases.getFestDetails(fest.id)).figures.gross).toBe(
      euro(SYNC_PAGE_SIZE + 5),
    );
  });

  it('wartet bei gleichzeitigen Aufrufen auf denselben Durchgang', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    await festWithDay(phone.useCases, 'Fest');
    const [a, b] = await Promise.all([phone.sync.run(), phone.sync.run()]);
    expect(a).toBe(b);
    expect(server.calls.filter((c) => c === 'push:fests')).toHaveLength(1);
  });
});

describe('[FA-SYN-04] Konflikte', () => {
  it('höhere Revision gewinnt; die verlorene lokale Änderung wird protokolliert', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    const { fest } = await festWithDay(phone.useCases, 'Original');
    await phone.sync.run();
    await laptop.sync.run();

    await laptop.useCases.updateFest(fest.id, { name: 'Laptop 1' });
    await laptop.useCases.updateFest(fest.id, { name: 'Laptop 2' });
    await laptop.sync.run();
    await phone.useCases.updateFest(fest.id, { name: 'Handy' }); // rev 2 < rev 3

    const result = await phone.sync.run();
    expect(result.conflicts).toBe(1);
    expect((await phone.useCases.getFestDetails(fest.id)).fest.name).toBe('Laptop 2');
    expect(phone.adapters.logger.records).toContainEqual(
      expect.objectContaining({
        level: 'warn',
        message: 'Lokale Änderung gegen neuere Fassung vom Server verloren',
      }),
    );
  });

  it('[IT-SYN-02] alle Geräte enden beim selben Stand, egal in welcher Reihenfolge', () =>
    fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            device: fc.integer({ min: 0, max: 2 }),
            action: fc.constantFrom('rename', 'sync', 'delete'),
          }),
          { minLength: 1, maxLength: 12 },
        ),
        async (steps) => {
          const server = new MemoryRemote();
          const devices = [0, 1, 2].map((i) => device(server, ACCOUNT, i));
          const first = devices[0];
          if (!first) throw new Error('kein Gerät');
          const { fest } = await festWithDay(first.useCases, 'Start');
          for (const d of devices) await d.sync.run();

          let counter = 0;
          for (const step of steps) {
            const d = devices[step.device];
            if (!d) continue;
            d.adapters.clock.advance(1000);
            const exists = await d.adapters.fests.get(ACCOUNT, fest.id);
            if (step.action === 'rename' && exists) {
              counter += 1;
              await d.useCases.updateFest(fest.id, { name: `Name ${String(counter)}` });
            } else if (step.action === 'delete' && exists) {
              await d.useCases.deleteFest(fest.id);
            } else if (step.action === 'sync') {
              await d.sync.run();
            }
          }
          // Zwei Runden reichen, damit jedes Gerät alles hochgeladen und gesehen hat.
          for (let round = 0; round < 2; round++) for (const d of devices) await d.sync.run();

          const states = await Promise.all(
            devices.map((d) => d.adapters.fests.get(ACCOUNT, fest.id, { includeDeleted: true })),
          );
          const [reference, ...others] = states;
          for (const other of others) expect(other).toEqual(reference);
          expect(server.rows('fests')[0]).toEqual(reference);
        },
      ),
      { numRuns: 60 },
    ));
});

describe('[FA-DAT-02] Backup wiederherstellen mit Konto', () => {
  it('setzt sich gegen den Server durch und gilt danach auf allen Geräten', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const laptop = device(server, ACCOUNT, 1);
    const { fest } = await festWithDay(phone.useCases, 'Volksfest Musterstadt');
    await phone.sync.run();
    await laptop.sync.run();
    const backup = await phone.useCases.exportBackup();

    // Danach ändert sich einiges, auch über den anderen Rechner.
    laptop.adapters.clock.advance(60_000);
    await laptop.useCases.updateFest(fest.id, { name: 'Versehentlich umbenannt' });
    await laptop.useCases.updateFest(fest.id, { name: 'Noch einmal umbenannt' });
    await laptop.useCases.createFest({ name: 'Hochzeit Muster', kind: 'wedding' });
    await laptop.sync.run();
    await phone.sync.run();

    // Das Backup wird auf dem Handy wiederhergestellt.
    phone.adapters.clock.advance(120_000);
    await phone.useCases.restoreBackup(JSON.parse(JSON.stringify(backup)));
    await phone.sync.run();
    await laptop.sync.run();

    for (const d of [phone, laptop]) {
      const overview = await d.useCases.getOverview();
      expect(overview.fests.map((f) => f.fest.name)).toEqual(['Volksfest Musterstadt']);
      expect(overview.total.net).toBe(euro(333));
    }
    const onServer = server.rows('fests');
    expect(onServer.filter((f) => f.deletedAt === null)).toHaveLength(1);
    expect(onServer.find((f) => f.id === fest.id)).toMatchObject({
      deletedAt: null,
      name: 'Volksfest Musterstadt',
    });
  });
});

describe('[IT-SYN-03] Netzfehler', () => {
  it('verliert nichts und setzt beim nächsten Durchgang fort', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    await festWithDay(phone.useCases, 'Volksfest Musterstadt');

    server.failNext = new TypeError('Failed to fetch');
    await expect(phone.sync.run()).rejects.toThrow('Failed to fetch');
    expect(await phone.sync.pendingCount()).toBe(3);

    // Fehler mitten im Herunterladen: Hochgeladenes bleibt vermerkt.
    const run = phone.sync.run();
    await expect(run).resolves.toEqual({ pushed: 3, pulled: 0, conflicts: 0 });
    expect(await phone.sync.pendingCount()).toBe(0);
  });

  it('Fehler beim Herunterladen lassen bereits Hochgeladenes stehen', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    await festWithDay(phone.useCases, 'Fest');
    const original = server.as(ACCOUNT);
    let pulls = 0;
    const flaky = createSync({
      ...phone.adapters,
      syncState: phone.syncState,
      remote: {
        push: (table, records) => original.push(table, records),
        pull: (table, after, limit) => {
          pulls += 1;
          return pulls === 1
            ? Promise.reject(new Error('Serverfehler'))
            : original.pull(table, after, limit);
        },
      },
    });
    await expect(flaky.run()).rejects.toThrow('Serverfehler');
    expect(await flaky.pendingCount()).toBe(0);
    await expect(flaky.run()).resolves.toMatchObject({ pushed: 0 });
  });
});

describe('Sicherheit und Robustheit', () => {
  it('überspringt ungültige oder fremde Zeilen vom Server', async () => {
    const server = new MemoryRemote();
    const phone = device(server);
    const stranger = device(server, OTHER, 2);
    const { fest } = await festWithDay(stranger.useCases, 'Fremd');
    await stranger.sync.run();
    const sync = createSync({
      ...phone.adapters,
      syncState: phone.syncState,
      remote: {
        push: () => Promise.resolve([]),
        pull: (table, after, limit) =>
          table === 'fests' && after === null
            ? Promise.resolve([
                { record: { ...fest }, cursor: { at: '2026-11-30T12:00:00.000Z', id: 'a' } },
                { record: { kaputt: true }, cursor: { at: '2026-11-30T12:00:00.001Z', id: 'b' } },
              ])
            : server.as(ACCOUNT).pull(table, after, limit),
      },
    });
    expect((await sync.run()).pulled).toBe(0);
    expect(await phone.adapters.fests.listAll(ACCOUNT)).toEqual([]);
    expect(
      phone.adapters.logger.records.filter(
        (r) => r.message === 'Ungültige Zeile vom Server übersprungen',
      ),
    ).toHaveLength(2);
  });

  it('parseSyncState verträgt kaputte Stände', () => {
    expect(parseSyncState(undefined)).toEqual({ pushed: {}, cursors: {} });
    expect(parseSyncState({ pushed: { a: -1 }, cursors: {} })).toEqual({ pushed: {}, cursors: {} });
    expect(parseSyncState({ pushed: { a: 2 }, cursors: { fests: { at: 'x', id: 'y' } } })).toEqual({
      pushed: { a: 2 },
      cursors: { fests: { at: 'x', id: 'y' } },
    });
  });

  it('rewindCursor spult eine Minute zurück', () => {
    expect(rewindCursor(undefined)).toBeNull();
    expect(rewindCursor({ at: 'kaputt', id: 'x' })).toBeNull();
    expect(rewindCursor({ at: '2026-11-30T12:01:00.500Z', id: 'x' })).toEqual({
      at: '2026-11-30T12:00:00.500Z',
      id: '',
    });
  });
});
