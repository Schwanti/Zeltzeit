/**
 * In-Memory-Adapter für alle Ports (ADR 0009). Für Unit-Tests der Use Cases und als
 * Referenz für das erwartete Verhalten; besteht dieselben Contract-Tests wie Dexie.
 */
import type { BaseRecord, Entry, Fest, Id, Shift } from '../domain/model.ts';
import type { DeviceSettings } from '../domain/settings.ts';
import type { IsoDate } from '../domain/time.ts';
import { uuidV7, UUID_V7_RANDOM_BYTES } from '../domain/uuid.ts';
import {
  ConflictError,
  type Clock,
  type CurrentUser,
  type DeviceSettingsStore,
  type EntryRepository,
  type FestRepository,
  type GetOptions,
  type IdGenerator,
  type Logger,
  type RecordChange,
  type Repository,
  type ShiftRepository,
  type TransactionRunner,
  type Unsubscribe,
} from '../ports/index.ts';

/** Tiefe Kopie, damit Aufrufer gespeicherte Daten nie direkt verändern (reine JSON-Daten). */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Gemeinsamer Zustand, damit eine Transaktion alle Tabellen umfasst. */
class Store {
  readonly tables = new Map<string, Map<Id, BaseRecord>>();
  private snapshot: Map<string, Map<Id, BaseRecord>> | null = null;
  private pending: (() => void)[] = [];

  table(name: string): Map<Id, BaseRecord> {
    let table = this.tables.get(name);
    if (!table) {
      table = new Map();
      this.tables.set(name, table);
    }
    return table;
  }

  get inTransaction(): boolean {
    return this.snapshot !== null;
  }

  /** Benachrichtigungen erst nach dem Commit, bei Rollback gar nicht. */
  notify(callback: () => void): void {
    if (this.inTransaction) this.pending.push(callback);
    else callback();
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.inTransaction) return work();
    const snapshot = new Map([...this.tables].map(([name, rows]) => [name, new Map(rows)]));
    this.snapshot = snapshot;
    try {
      const result = await work();
      const pending = this.pending;
      this.snapshot = null;
      this.pending = [];
      pending.forEach((callback) => {
        callback();
      });
      return result;
    } catch (error) {
      this.tables.clear();
      for (const [name, rows] of snapshot) this.tables.set(name, rows);
      this.snapshot = null;
      this.pending = [];
      throw error;
    }
  }
}

class InMemoryRepository<T extends BaseRecord> implements Repository<T> {
  private readonly listeners = new Set<(change: RecordChange) => void>();

  constructor(
    protected readonly store: Store,
    private readonly name: string,
  ) {}

  protected get rows(): T[] {
    return [...(this.store.table(this.name).values() as Iterable<T>)];
  }

  protected activeOf(ownerId: Id): T[] {
    return this.rows.filter((row) => row.ownerId === ownerId && row.deletedAt === null);
  }

  get(ownerId: Id, id: Id, options: GetOptions = {}): Promise<T | undefined> {
    const row = this.store.table(this.name).get(id) as T | undefined;
    const visible =
      row?.ownerId === ownerId && (options.includeDeleted === true || row.deletedAt === null);
    return Promise.resolve(visible ? clone(row) : undefined);
  }

  create(record: T): Promise<void> {
    const table = this.store.table(this.name);
    if (table.has(record.id)) {
      return Promise.reject(new ConflictError(this.name, record.id, 'existiert bereits'));
    }
    if (record.rev !== 1) {
      return Promise.reject(new ConflictError(this.name, record.id, 'neue Datensätze haben rev 1'));
    }
    this.write(record);
    return Promise.resolve();
  }

  update(record: T): Promise<void> {
    const stored = this.store.table(this.name).get(record.id);
    if (stored?.ownerId !== record.ownerId) {
      return Promise.reject(new ConflictError(this.name, record.id, 'nicht vorhanden'));
    }
    if (record.rev !== stored.rev + 1) {
      return Promise.reject(
        new ConflictError(
          this.name,
          record.id,
          `erwartet rev ${String(stored.rev + 1)}, erhalten ${String(record.rev)}`,
        ),
      );
    }
    this.write(record);
    return Promise.resolve();
  }

  listAll(ownerId: Id): Promise<T[]> {
    return Promise.resolve(clone(this.rows.filter((row) => row.ownerId === ownerId)));
  }

  replaceAll(ownerId: Id, records: readonly T[]): Promise<void> {
    const foreign = records.find((record) => record.ownerId !== ownerId);
    if (foreign) {
      return Promise.reject(
        new ConflictError(this.name, foreign.id, 'gehört einem anderen Besitzer'),
      );
    }
    const table = this.store.table(this.name);
    const affected = new Set<Id>();
    for (const row of [...table.values()]) {
      if (row.ownerId !== ownerId) continue;
      table.delete(row.id);
      affected.add(row.id);
    }
    for (const record of records) {
      table.set(record.id, clone(record));
      affected.add(record.id);
    }
    for (const id of affected) this.notifyChange({ id, ownerId });
    return Promise.resolve();
  }

  putSynced(ownerId: Id, records: readonly T[]): Promise<void> {
    const foreign = records.find((record) => record.ownerId !== ownerId);
    if (foreign) {
      return Promise.reject(
        new ConflictError(this.name, foreign.id, 'gehört einem anderen Besitzer'),
      );
    }
    const table = this.store.table(this.name);
    const taken = records.find((record) => {
      const stored = table.get(record.id);
      return stored !== undefined && stored.ownerId !== ownerId;
    });
    if (taken) {
      return Promise.reject(
        new ConflictError(this.name, taken.id, 'gehört einem anderen Besitzer'),
      );
    }
    for (const record of records) this.write(record);
    return Promise.resolve();
  }

  subscribe(listener: (change: RecordChange) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private write(record: T): void {
    this.store.table(this.name).set(record.id, clone(record));
    this.notifyChange({ id: record.id, ownerId: record.ownerId });
  }

  private notifyChange(change: RecordChange): void {
    this.store.notify(() => {
      this.listeners.forEach((listener) => {
        listener(change);
      });
    });
  }
}

class InMemoryFestRepository extends InMemoryRepository<Fest> implements FestRepository {
  listByOwner(ownerId: Id): Promise<Fest[]> {
    return Promise.resolve(clone(this.activeOf(ownerId)));
  }
}

class InMemoryShiftRepository extends InMemoryRepository<Shift> implements ShiftRepository {
  listByFest(ownerId: Id, festId: Id): Promise<Shift[]> {
    return Promise.resolve(
      clone(this.activeOf(ownerId).filter((shift) => shift.festId === festId)),
    );
  }

  findByDate(ownerId: Id, festId: Id, date: IsoDate): Promise<Shift | undefined> {
    const shift = this.activeOf(ownerId).find((s) => s.festId === festId && s.date === date);
    return Promise.resolve(shift && clone(shift));
  }
}

class InMemoryEntryRepository extends InMemoryRepository<Entry> implements EntryRepository {
  listByFest(ownerId: Id, festId: Id): Promise<Entry[]> {
    return Promise.resolve(
      clone(this.activeOf(ownerId).filter((entry) => entry.festId === festId)),
    );
  }
}

/** Uhr, die nur auf Anweisung weiterläuft. */
export class FixedClock implements Clock {
  constructor(private current: Date = new Date('2026-09-11T20:00:00Z')) {}

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }
}

/** Erzeugt echte UUIDv7 mit dem Zeitpunkt der Uhr und fortlaufenden „Zufalls“-Bytes. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly clock: Clock) {}

  next(): Id {
    this.counter += 1;
    const random = new Uint8Array(UUID_V7_RANDOM_BYTES);
    new DataView(random.buffer).setUint32(UUID_V7_RANDOM_BYTES - 4, this.counter);
    return uuidV7(this.clock.now().getTime(), random);
  }
}

export class StaticCurrentUser implements CurrentUser {
  constructor(private readonly userId: Id) {}

  id(): Id {
    return this.userId;
  }
}

export interface LogRecord {
  readonly level: 'info' | 'warn' | 'error';
  readonly message: string;
  readonly details: Record<string, unknown> | undefined;
}

/** Sammelt Protokolleinträge, damit Tests sie prüfen können. */
export class MemoryLogger implements Logger {
  readonly records: LogRecord[] = [];

  info(message: string, details?: Record<string, unknown>): void {
    this.records.push({ level: 'info', message, details });
  }

  warn(message: string, details?: Record<string, unknown>): void {
    this.records.push({ level: 'warn', message, details });
  }

  error(message: string, details?: Record<string, unknown>): void {
    this.records.push({ level: 'error', message, details });
  }
}

/** Geräte-Einstellungen im Speicher; `raw` erlaubt Tests mit kaputten Werten. */
export class InMemoryDeviceSettingsStore implements DeviceSettingsStore {
  readonly raw = new Map<Id, unknown>();

  load(ownerId: Id): Promise<unknown> {
    const raw = this.raw.get(ownerId);
    return Promise.resolve(raw === undefined ? undefined : clone(raw));
  }

  save(ownerId: Id, settings: DeviceSettings): Promise<void> {
    this.raw.set(ownerId, clone(settings));
    return Promise.resolve();
  }

  remove(ownerId: Id): Promise<void> {
    this.raw.delete(ownerId);
    return Promise.resolve();
  }
}

export const IN_MEMORY_OWNER_ID = '01900000-0000-7000-8000-00000000beef' as Id;

/** Alle Ports als In-Memory-Umsetzung mit gemeinsamem Speicher. */
export function createInMemoryAdapters(ownerId: Id = IN_MEMORY_OWNER_ID) {
  const store = new Store();
  const clock = new FixedClock();
  const transaction: TransactionRunner = { run: (work) => store.transaction(work) };
  return {
    fests: new InMemoryFestRepository(store, 'fests') as FestRepository,
    shifts: new InMemoryShiftRepository(store, 'shifts') as ShiftRepository,
    entries: new InMemoryEntryRepository(store, 'entries') as EntryRepository,
    transaction,
    clock,
    ids: new SequentialIdGenerator(clock),
    currentUser: new StaticCurrentUser(ownerId),
    logger: new MemoryLogger(),
    settings: new InMemoryDeviceSettingsStore(),
  };
}
