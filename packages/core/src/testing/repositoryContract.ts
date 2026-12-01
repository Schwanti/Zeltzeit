/**
 * Contract-Tests für Repository-Ports (TESTKONZEPT.md, Abschnitt 5.3; IT-CON-01 bis -05).
 *
 * Derselbe Test-Satz läuft gegen jeden Adapter: In-Memory, Dexie und später API/Sync.
 * Ein Adapter gilt erst als fertig, wenn er alle Contract-Tests besteht.
 *
 *   describeRepositoryContract('Dexie', async () => createDexieAdapters(...));
 */
import { describe, expect, it } from 'vitest';
import type { Entry, Fest, Id, Shift } from '../domain/model.ts';
import { isoDate, type Timestamp } from '../domain/time.ts';
import {
  ConflictError,
  type EntryRepository,
  type FestRepository,
  type ShiftRepository,
  type TransactionRunner,
} from '../ports/index.ts';
import { aFest, testId, TEST_OWNER_ID } from './builders.ts';

export interface ContractAdapters {
  readonly fests: FestRepository;
  readonly shifts: ShiftRepository;
  readonly entries: EntryRepository;
  readonly transaction: TransactionRunner;
}

const OTHER_OWNER = '01900000-0000-7000-8000-0000000000ff' as Id;
const LATER = '2026-09-20T10:00:00.000Z' as Timestamp;

/** Beispieldaten: ein Fest mit zwei Tagen, einer Sammelbuchung und einem Fest-Posten. */
function sample() {
  const { fest, shifts, entries } = aFest()
    .day('2026-09-11', 350)
    .multiEntry(['2026-09-12', '2026-09-13'], 'commission', 640.01)
    .festEntry('back_payment', 95)
    .build();
  return { fest, shifts, entries, shift: shifts[0] as Shift, entry: entries[0] as Entry };
}

async function store(adapters: ContractAdapters, data: ReturnType<typeof sample>) {
  await adapters.fests.create(data.fest);
  for (const shift of data.shifts) await adapters.shifts.create(shift);
  for (const entry of data.entries) await adapters.entries.create(entry);
}

const next = <T extends { rev: number }>(record: T, changes: Partial<T> = {}): T => ({
  ...record,
  ...changes,
  updatedAt: LATER,
  rev: record.rev + 1,
});

export function describeRepositoryContract(
  adapterName: string,
  createAdapters: () => Promise<ContractAdapters> | ContractAdapters,
): void {
  describe(`Repository-Contract: ${adapterName}`, () => {
    describe('[IT-CON-01] Anlegen, Lesen, Ändern', () => {
      it('liest gespeicherte Datensätze unverändert zurück', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        expect(await adapters.fests.get(TEST_OWNER_ID, data.fest.id)).toEqual(data.fest);
        expect(await adapters.shifts.get(TEST_OWNER_ID, data.shift.id)).toEqual(data.shift);
        expect(await adapters.entries.get(TEST_OWNER_ID, data.entry.id)).toEqual(data.entry);
        expect(await adapters.fests.get(TEST_OWNER_ID, testId())).toBeUndefined();
      });

      it('übernimmt Änderungen mit der nächsten Revision', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        const renamed = next(data.fest, { name: 'Kellerfest Beispielhausen' });
        await adapters.fests.update(renamed);
        expect(await adapters.fests.get(TEST_OWNER_ID, data.fest.id)).toEqual(renamed);
      });

      it('lehnt veraltete oder übersprungene Revisionen ab', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        await expect(adapters.fests.update({ ...data.fest, name: 'X' })).rejects.toThrow(
          ConflictError,
        );
        await expect(adapters.fests.update({ ...data.fest, rev: 3 })).rejects.toThrow(
          ConflictError,
        );
      });

      it('lehnt doppelte IDs, neue Datensätze mit rev ≠ 1 und Änderungen an Unbekanntem ab', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        await expect(adapters.fests.create(data.fest)).rejects.toThrow(ConflictError);
        const { fest: other } = aFest().build();
        await expect(adapters.fests.create({ ...other, rev: 2 })).rejects.toThrow(ConflictError);
        await expect(adapters.fests.update(next(other))).rejects.toThrow(ConflictError);
      });

      it('gibt Kopien heraus, die den Speicher nicht verändern', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        const copy = (await adapters.fests.get(TEST_OWNER_ID, data.fest.id)) as { name: string };
        copy.name = 'verändert';
        expect((await adapters.fests.get(TEST_OWNER_ID, data.fest.id))?.name).toBe(data.fest.name);
      });

      it('listet Feste, Schichten und Buchungen', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        expect(await adapters.fests.listByOwner(TEST_OWNER_ID)).toEqual([data.fest]);
        const listedShifts = await adapters.shifts.listByFest(TEST_OWNER_ID, data.fest.id);
        expect(listedShifts).toHaveLength(3);
        const listedEntries = await adapters.entries.listByFest(TEST_OWNER_ID, data.fest.id);
        expect(listedEntries).toHaveLength(3);
        expect(
          await adapters.shifts.findByDate(TEST_OWNER_ID, data.fest.id, data.shift.date),
        ).toEqual(data.shift);
        expect(
          await adapters.shifts.findByDate(TEST_OWNER_ID, data.fest.id, isoDate('2026-01-01')),
        ).toBeUndefined();
        expect(await adapters.shifts.listByFest(TEST_OWNER_ID, testId())).toEqual([]);
      });
    });

    describe('[IT-CON-02] Soft Delete', () => {
      it('blendet gelöschte Datensätze aus, liefert sie aber auf Anfrage', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        await adapters.fests.update(next(data.fest, { deletedAt: LATER }));
        await adapters.shifts.update(next(data.shift, { deletedAt: LATER }));
        await adapters.entries.update(next(data.entry, { deletedAt: LATER }));

        expect(await adapters.fests.get(TEST_OWNER_ID, data.fest.id)).toBeUndefined();
        expect(await adapters.fests.listByOwner(TEST_OWNER_ID)).toEqual([]);
        expect(
          await adapters.shifts.findByDate(TEST_OWNER_ID, data.fest.id, data.shift.date),
        ).toBeUndefined();
        expect(await adapters.shifts.listByFest(TEST_OWNER_ID, data.fest.id)).toHaveLength(2);
        expect(await adapters.entries.listByFest(TEST_OWNER_ID, data.fest.id)).toHaveLength(2);
        expect(
          (await adapters.entries.get(TEST_OWNER_ID, data.entry.id, { includeDeleted: true }))
            ?.deletedAt,
        ).toBe(LATER);
      });

      it('macht wiederhergestellte Datensätze wieder sichtbar', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        const deleted = next(data.entry, { deletedAt: LATER });
        await adapters.entries.update(deleted);
        await adapters.entries.update(next(deleted, { deletedAt: null }));

        expect(await adapters.entries.listByFest(TEST_OWNER_ID, data.fest.id)).toHaveLength(3);
      });
    });

    describe('[IT-CON-03] Besitzer', () => {
      it('liefert keine Datensätze anderer Besitzer', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        expect(await adapters.fests.get(OTHER_OWNER, data.fest.id)).toBeUndefined();
        expect(
          await adapters.fests.get(OTHER_OWNER, data.fest.id, { includeDeleted: true }),
        ).toBeUndefined();
        expect(await adapters.fests.listByOwner(OTHER_OWNER)).toEqual([]);
        expect(await adapters.shifts.listByFest(OTHER_OWNER, data.fest.id)).toEqual([]);
        expect(await adapters.entries.listByFest(OTHER_OWNER, data.fest.id)).toEqual([]);
        expect(
          await adapters.shifts.findByDate(OTHER_OWNER, data.fest.id, data.shift.date),
        ).toBeUndefined();
      });

      it('lässt fremde Datensätze nicht überschreiben', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);

        await expect(
          adapters.fests.update(next(data.fest, { ownerId: OTHER_OWNER })),
        ).rejects.toThrow(ConflictError);
      });
    });

    describe('[IT-CON-04] Benachrichtigungen', () => {
      it('meldet jede Änderung genau einmal und nach Abmeldung nicht mehr', async () => {
        const adapters = await createAdapters();
        const data = sample();
        const changes: Id[] = [];
        const unsubscribe = adapters.fests.subscribe((change) => {
          changes.push(change.id);
        });

        await adapters.fests.create(data.fest);
        await adapters.fests.update(next(data.fest));
        unsubscribe();
        await adapters.fests.update(next(next(data.fest)));

        expect(changes).toEqual([data.fest.id, data.fest.id]);
      });

      it('meldet Änderungen einer Transaktion erst nach dem Abschluss', async () => {
        const adapters = await createAdapters();
        const data = sample();
        const changes: string[] = [];
        adapters.shifts.subscribe(() => changes.push('shift'));
        adapters.entries.subscribe(() => changes.push('entry'));

        await adapters.transaction.run(async () => {
          await adapters.shifts.create(data.shift);
          await adapters.entries.create(data.entry);
          expect(changes).toEqual([]);
        });

        expect(changes.sort()).toEqual(['entry', 'shift']);
      });
    });

    describe('Transaktionen (NFA-ZUV-02)', () => {
      it('verwirft bei einem Fehler alle Schreibvorgänge und meldet nichts', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await adapters.fests.create(data.fest);
        const changes: Id[] = [];
        adapters.shifts.subscribe((change) => changes.push(change.id));

        await expect(
          adapters.transaction.run(async () => {
            await adapters.shifts.create(data.shift);
            await adapters.fests.update(next(data.fest, { name: 'Zwischenstand' }));
            throw new Error('Abbruch');
          }),
        ).rejects.toThrow('Abbruch');

        expect(await adapters.shifts.get(TEST_OWNER_ID, data.shift.id)).toBeUndefined();
        expect((await adapters.fests.get(TEST_OWNER_ID, data.fest.id))?.name).toBe(data.fest.name);
        expect(changes).toEqual([]);
      });

      it('liefert das Ergebnis der Transaktion zurück', async () => {
        const adapters = await createAdapters();
        expect(await adapters.transaction.run(() => Promise.resolve(42))).toBe(42);
      });
    });

    describe('[IT-CON-07] Alle Datensätze lesen und ersetzen (Backup)', () => {
      it('listAll liefert auch gelöschte, aber keine fremden Datensätze', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        await adapters.entries.update(next(data.entry, { deletedAt: LATER }));
        const { fest: foreign } = aFest({ ownerId: OTHER_OWNER }).build();
        await adapters.fests.create(foreign);

        expect(await adapters.fests.listAll(TEST_OWNER_ID)).toEqual([data.fest]);
        expect(await adapters.shifts.listAll(TEST_OWNER_ID)).toHaveLength(3);
        const allEntries = await adapters.entries.listAll(TEST_OWNER_ID);
        expect(allEntries).toHaveLength(3);
        expect(allEntries.filter((entry) => entry.deletedAt !== null)).toHaveLength(1);
        expect(await adapters.fests.listAll(OTHER_OWNER)).toEqual([foreign]);
      });

      it('replaceAll ersetzt die Datensätze eines Besitzers und lässt andere stehen', async () => {
        const adapters = await createAdapters();
        const old = sample();
        await store(adapters, old);
        const { fest: foreign } = aFest({ ownerId: OTHER_OWNER }).build();
        await adapters.fests.create(foreign);
        const replacement = aFest({ name: 'Kellerfest Beispielhausen' })
          .day('2026-07-03', 444)
          .build();
        const changes: Id[] = [];
        adapters.fests.subscribe((change) => changes.push(change.id));

        await adapters.fests.replaceAll(TEST_OWNER_ID, [replacement.fest]);
        await adapters.shifts.replaceAll(TEST_OWNER_ID, replacement.shifts);
        await adapters.entries.replaceAll(TEST_OWNER_ID, replacement.entries);

        expect(await adapters.fests.listByOwner(TEST_OWNER_ID)).toEqual([replacement.fest]);
        expect(await adapters.shifts.listAll(TEST_OWNER_ID)).toEqual(replacement.shifts);
        expect(await adapters.entries.listAll(TEST_OWNER_ID)).toEqual(replacement.entries);
        expect(await adapters.fests.listAll(OTHER_OWNER)).toEqual([foreign]);
        expect(changes.sort()).toEqual([old.fest.id, replacement.fest.id].sort());
      });

      it('replaceAll mit leerer Liste löscht alles des Besitzers', async () => {
        const adapters = await createAdapters();
        await store(adapters, sample());
        await adapters.entries.replaceAll(TEST_OWNER_ID, []);
        expect(await adapters.entries.listAll(TEST_OWNER_ID)).toEqual([]);
      });

      it('replaceAll lehnt Datensätze anderer Besitzer ab und ändert nichts', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        const { fest: foreign } = aFest({ ownerId: OTHER_OWNER }).build();
        await expect(adapters.fests.replaceAll(TEST_OWNER_ID, [foreign])).rejects.toThrow(
          ConflictError,
        );
        expect(await adapters.fests.listAll(TEST_OWNER_ID)).toEqual([data.fest]);
      });

      it('replaceAll in einer abgebrochenen Transaktion ändert nichts', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        await expect(
          adapters.transaction.run(async () => {
            await adapters.fests.replaceAll(TEST_OWNER_ID, []);
            throw new Error('Abbruch');
          }),
        ).rejects.toThrow('Abbruch');
        expect(await adapters.fests.listAll(TEST_OWNER_ID)).toEqual([data.fest]);
      });
    });

    describe('[IT-CON-08] Fassungen vom Server übernehmen (Abgleich)', () => {
      it('putSynced schreibt neue und vorhandene Datensätze unverändert, mit beliebiger Revision', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        const changes: Id[] = [];
        adapters.fests.subscribe((change) => changes.push(change.id));
        const remoteFest = { ...data.fest, name: 'Vom Server', rev: 7, updatedAt: LATER };
        const { fest: newFest } = aFest({ name: 'Neu vom Server' }).build();
        const deleted = { ...newFest, rev: 3, deletedAt: LATER };

        await adapters.fests.putSynced(TEST_OWNER_ID, [remoteFest, deleted]);

        expect(await adapters.fests.get(TEST_OWNER_ID, data.fest.id)).toEqual(remoteFest);
        expect(await adapters.fests.get(TEST_OWNER_ID, newFest.id)).toBeUndefined();
        expect(
          await adapters.fests.get(TEST_OWNER_ID, newFest.id, { includeDeleted: true }),
        ).toEqual(deleted);
        expect(changes.sort()).toEqual([data.fest.id, newFest.id].sort());
        // Danach geht es mit der nächsten Revision normal weiter.
        await adapters.fests.update(next(remoteFest, { name: 'Wieder lokal' }));
        expect((await adapters.fests.get(TEST_OWNER_ID, data.fest.id))?.rev).toBe(8);
      });

      it('putSynced lehnt fremde Besitzer ab und ändert nichts', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        const { fest: foreign } = aFest({ ownerId: OTHER_OWNER }).build();
        await expect(adapters.fests.putSynced(TEST_OWNER_ID, [foreign])).rejects.toThrow(
          ConflictError,
        );
        await adapters.fests.create(foreign);
        await expect(
          adapters.fests.putSynced(TEST_OWNER_ID, [{ ...foreign, ownerId: TEST_OWNER_ID }]),
        ).rejects.toThrow(ConflictError);
        expect(await adapters.fests.listAll(TEST_OWNER_ID)).toEqual([data.fest]);
      });
    });

    describe('[IT-CON-05] IDs', () => {
      it('übernimmt die vom Gerät erzeugte ID unverändert', async () => {
        const adapters = await createAdapters();
        const data = sample();
        await store(adapters, data);
        const listed = await adapters.fests.listByOwner(TEST_OWNER_ID);
        expect(listed.map((fest: Fest) => fest.id)).toEqual([data.fest.id]);
      });
    });
  });
}
