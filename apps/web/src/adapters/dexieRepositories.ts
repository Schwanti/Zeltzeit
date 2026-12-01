/**
 * Dexie-Umsetzung der Repository-Ports aus @zeltzeit/core (ADR 0009).
 * Muss alle Contract-Tests bestehen (TESTKONZEPT.md, Abschnitt 5.3).
 */
import { Dexie, type EntityTable, type Transaction } from 'dexie';
import {
  ConflictError,
  type BaseRecord,
  type Entry,
  type EntryRepository,
  type Fest,
  type FestRepository,
  type GetOptions,
  type Id,
  type IsoDate,
  type RecordChange,
  type Repository,
  type Shift,
  type ShiftRepository,
  type TransactionRunner,
  type Unsubscribe,
} from '@zeltzeit/core';
import type { ZeltzeitDb } from './db.ts';

const isActive = (record: BaseRecord) => record.deletedAt === null;

class DexieRepository<T extends BaseRecord> implements Repository<T> {
  private readonly listeners = new Set<(change: RecordChange) => void>();

  constructor(
    protected readonly db: ZeltzeitDb,
    protected readonly table: EntityTable<T, 'id'>,
    private readonly entity: string,
    /** Index, dessen erster Teil der Besitzer ist (NFA-ERW-14). */
    private readonly ownerIndex: 'ownerId' | '[ownerId+festId]',
  ) {}

  async get(ownerId: Id, id: Id, options: GetOptions = {}): Promise<T | undefined> {
    const record = await this.table.get(id);
    if (record?.ownerId !== ownerId) return undefined;
    return options.includeDeleted === true || isActive(record) ? record : undefined;
  }

  async create(record: T): Promise<void> {
    if (record.rev !== 1) {
      throw new ConflictError(this.entity, record.id, 'neue Datensätze haben rev 1');
    }
    await this.db.transaction('rw', this.table, async () => {
      if ((await this.table.get(record.id)) !== undefined) {
        throw new ConflictError(this.entity, record.id, 'existiert bereits');
      }
      await this.table.add(record);
    });
    this.notifyAfterCommit(record);
  }

  async update(record: T): Promise<void> {
    await this.db.transaction('rw', this.table, async () => {
      const stored = await this.table.get(record.id);
      if (stored?.ownerId !== record.ownerId) {
        throw new ConflictError(this.entity, record.id, 'nicht vorhanden');
      }
      if (record.rev !== stored.rev + 1) {
        throw new ConflictError(
          this.entity,
          record.id,
          `erwartet rev ${String(stored.rev + 1)}, erhalten ${String(record.rev)}`,
        );
      }
      await this.table.put(record);
    });
    this.notifyAfterCommit(record);
  }

  /** Alle Datensätze eines Besitzers über einen Index, auch gelöschte. */
  protected ownedBy(ownerId: Id) {
    return this.ownerIndex === 'ownerId'
      ? this.table.where('ownerId').equals(ownerId)
      : this.table.where(this.ownerIndex).between([ownerId, Dexie.minKey], [ownerId, Dexie.maxKey]);
  }

  listAll(ownerId: Id): Promise<T[]> {
    return this.ownedBy(ownerId).toArray();
  }

  async replaceAll(ownerId: Id, records: readonly T[]): Promise<void> {
    const foreign = records.find((record) => record.ownerId !== ownerId);
    if (foreign) throw new ConflictError(this.entity, foreign.id, 'gehört einem anderen Besitzer');
    const affected = await this.db.transaction('rw', this.table, async () => {
      const existing = await this.ownedBy(ownerId).primaryKeys();
      await this.table.bulkDelete(existing);
      await this.table.bulkAdd([...records]);
      return new Set<Id>([...(existing as Id[]), ...records.map((record) => record.id)]);
    });
    for (const id of affected) this.notifyAfterCommit({ id, ownerId });
  }

  async putSynced(ownerId: Id, records: readonly T[]): Promise<void> {
    const foreign = records.find((record) => record.ownerId !== ownerId);
    if (foreign) throw new ConflictError(this.entity, foreign.id, 'gehört einem anderen Besitzer');
    await this.db.transaction('rw', this.table, async () => {
      // Ein Datensatz mit derselben ID darf keinem anderen Besitzer gehören.
      const stored = await Promise.all(records.map((record) => this.table.get(record.id)));
      const taken = stored.find((row) => row !== undefined && row.ownerId !== ownerId);
      if (taken) throw new ConflictError(this.entity, taken.id, 'gehört einem anderen Besitzer');
      await this.table.bulkPut([...records]);
    });
    for (const record of records) this.notifyAfterCommit(record);
  }

  subscribe(listener: (change: RecordChange) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Meldet die Änderung erst, wenn die umgebende Transaktion abgeschlossen ist;
   * bei einem Abbruch gar nicht (Contract IT-CON-04).
   */
  private notifyAfterCommit(record: Pick<T, 'id' | 'ownerId'>): void {
    const change: RecordChange = { id: record.id, ownerId: record.ownerId };
    const notify = () => {
      this.listeners.forEach((listener) => {
        listener(change);
      });
    };
    // Dexie typisiert den Wert als immer vorhanden; außerhalb einer Transaktion ist er leer.
    const transaction = Dexie.currentTransaction as Transaction | null | undefined;
    if (transaction) transaction.on('complete', notify);
    else notify();
  }
}

class DexieFestRepository extends DexieRepository<Fest> implements FestRepository {
  async listByOwner(ownerId: Id): Promise<Fest[]> {
    const fests = await this.table.where('ownerId').equals(ownerId).toArray();
    return fests.filter(isActive);
  }
}

class DexieShiftRepository extends DexieRepository<Shift> implements ShiftRepository {
  async listByFest(ownerId: Id, festId: Id): Promise<Shift[]> {
    const shifts = await this.table.where('[ownerId+festId]').equals([ownerId, festId]).toArray();
    return shifts.filter(isActive);
  }

  async findByDate(ownerId: Id, festId: Id, date: IsoDate): Promise<Shift | undefined> {
    const shifts = await this.table
      .where('[ownerId+festId+date]')
      .equals([ownerId, festId, date])
      .toArray();
    return shifts.find(isActive);
  }
}

class DexieEntryRepository extends DexieRepository<Entry> implements EntryRepository {
  async listByFest(ownerId: Id, festId: Id): Promise<Entry[]> {
    const entries = await this.table.where('[ownerId+festId]').equals([ownerId, festId]).toArray();
    return entries.filter(isActive);
  }
}

/** Alle Repositories und der Transaktions-Runner für eine Datenbank. */
export function createDexieRepositories(db: ZeltzeitDb) {
  const transaction: TransactionRunner = {
    run: (work) => db.transaction('rw', [db.fests, db.shifts, db.entries], work),
  };
  return {
    fests: new DexieFestRepository(db, db.fests, 'fests', 'ownerId') as FestRepository,
    shifts: new DexieShiftRepository(
      db,
      db.shifts,
      'shifts',
      '[ownerId+festId]',
    ) as ShiftRepository,
    entries: new DexieEntryRepository(
      db,
      db.entries,
      'entries',
      '[ownerId+festId]',
    ) as EntryRepository,
    transaction,
  };
}
