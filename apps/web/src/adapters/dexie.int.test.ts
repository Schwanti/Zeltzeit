import 'fake-indexeddb/auto';
import { createUseCases, idSchema, isoDate, shiftSchema, type Id } from '@zeltzeit/core';
import {
  FixedClock,
  MemoryLogger,
  aFest,
  describeRepositoryContract,
  euro,
} from '@zeltzeit/core/testing';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { SCHEMA_V1, ZeltzeitDb } from './db.ts';
import { createDexieRepositories } from './dexieRepositories.ts';
import {
  createDexieSettingsStore,
  createIdGenerator,
  loadLocalUser,
  systemClock,
} from './environment.ts';

const openDatabases: ZeltzeitDb[] = [];
let counter = 0;

/** Jede Prüfung bekommt eine eigene, leere Datenbank. */
function freshDb(name = `test-${String((counter += 1))}`): ZeltzeitDb {
  const db = new ZeltzeitDb(name);
  openDatabases.push(db);
  return db;
}

afterEach(async () => {
  await Promise.all(openDatabases.splice(0).map((db) => db.delete()));
});

describeRepositoryContract('Dexie (IndexedDB)', () => createDexieRepositories(freshDb()));

describe('[IT-DAT-07] [FA-SCH-06] Migration auf Version 2', () => {
  it('wandelt Rolle und Schichtart vorhandener Schichten in Tags um', async () => {
    const name = `migration-${String((counter += 1))}`;
    // Datenbank im Stand von Version 1 mit Schichten im alten Format.
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    const { shifts } = aFest().day('2026-09-11', 333).day('2026-09-12', 444).build();
    const legacy = shifts.map((shift, index) => {
      const old: Record<string, unknown> = { ...shift };
      delete old['tags'];
      return index === 0
        ? { ...old, role: 'server', roleNote: 'Mittelschicht' }
        : { ...old, role: null, roleNote: null };
    });
    await v1.table('shifts').bulkAdd(legacy);
    v1.close();

    const db = freshDb(name);
    const stored = await db.shifts.toArray();
    expect(stored.map((shift) => shift.tags)).toEqual([['Bedienung', 'Mittelschicht'], []]);
    expect(stored[0]).not.toHaveProperty('role');
    expect(stored[0]).not.toHaveProperty('roleNote');
    // Revision unverändert: Der Server wandelt dieselbe Zeile genauso um.
    expect(stored.map((shift) => shift.rev)).toEqual(shifts.map((shift) => shift.rev));
    for (const shift of stored) expect(shiftSchema.safeParse(shift).success).toBe(true);
  });
});

describe('Dexie-Datenbank', () => {
  it('[NFA-ZUV-04] Indizes aus Version 1 bleiben unverändert, aktuell ist Version 2', async () => {
    const db = freshDb();
    await db.open();
    expect(db.verno).toBe(2);
    const indexes = Object.fromEntries(
      db.tables.map((table) => [
        table.name,
        [table.schema.primKey.src, ...table.schema.indexes.map((index) => index.src)].join(', '),
      ]),
    );
    expect(indexes).toEqual(SCHEMA_V1);
  });

  it('[NFA-ERW-11] erzeugt den lokalen Nutzer einmal und behält ihn', async () => {
    const ids = createIdGenerator();
    const first = await loadLocalUser(freshDb('nutzer'), ids);
    const again = await loadLocalUser(new ZeltzeitDb('nutzer'), ids);
    expect(idSchema.safeParse(first.id()).success).toBe(true);
    expect(again.id()).toBe(first.id());
  });

  it('[NFA-ERW-02] erzeugt gültige, eindeutige UUIDv7 mit echtem Zufall', () => {
    const ids = createIdGenerator(new FixedClock());
    const generated = Array.from({ length: 100 }, () => ids.next());
    expect(new Set(generated).size).toBe(100);
    expect(generated.every((id) => idSchema.safeParse(id).success)).toBe(true);
  });

  it('Systemuhr liefert die aktuelle Zeit', () => {
    const before = Date.now();
    expect(systemClock.now().getTime()).toBeGreaterThanOrEqual(before);
  });

  it('[NFA-ZUV-02] Use Cases speichern Schicht und Buchung atomar in IndexedDB', async () => {
    const db = freshDb();
    const clock = new FixedClock();
    const ids = createIdGenerator(clock);
    const useCases = createUseCases({
      ...createDexieRepositories(db),
      clock,
      ids,
      currentUser: await loadLocalUser(db, ids),
      logger: new MemoryLogger(),
      settings: createDexieSettingsStore(db),
    });

    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, date: isoDate('2026-09-11'), amount: euro(350) });
    await expect(
      useCases.addDayEntry({ festId: fest.id, date: isoDate('2026-09-12'), amount: euro(0) }),
    ).rejects.toThrow();

    expect(await db.shifts.count()).toBe(1);
    expect((await useCases.getFestDetails(fest.id)).figures.gross).toBe(euro(350));
  });

  it('Daten überstehen das Schließen und erneute Öffnen', async () => {
    const db = freshDb('persistenz');
    const { fests } = createDexieRepositories(db);
    const ownerId = '01900000-0000-7000-8000-000000000001' as Id;
    const now = '2026-01-01T12:00:00.000Z';
    await fests.create({
      id: '01900000-0000-7000-8000-000000000002' as Id,
      ownerId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      rev: 1,
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
      status: 'running',
      payModel: 'commission',
      hourlyRate: null,
      location: null,
      organizer: null,
      note: null,
    } as Parameters<typeof fests.create>[0]);
    db.close();

    const reopened = createDexieRepositories(new ZeltzeitDb('persistenz'));
    expect(await reopened.fests.listByOwner(ownerId)).toHaveLength(1);
  });
});
