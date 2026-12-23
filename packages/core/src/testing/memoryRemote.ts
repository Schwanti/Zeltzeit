/**
 * Server im Speicher für Abgleichstests (ADR 0011): verhält sich wie Supabase mit dem
 * Trigger aus der Grundschema-Migration. Je Datensatz bleibt die neuere Fassung, jede
 * Änderung bekommt einen neuen Server-Zeitpunkt, gelesen wird nach (at, id).
 */
import type { BaseRecord, Id } from '../domain/model.ts';
import { isNewerVersion } from '../domain/sync.ts';
import type {
  RemoteRecord,
  RemoteStore,
  SyncCursor,
  SyncStateStore,
  SyncTable,
} from '../ports/index.ts';
import type { SyncState } from '../application/sync.ts';

interface Row {
  readonly record: BaseRecord;
  readonly at: string;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class MemoryRemote {
  private readonly tables: Record<SyncTable, Map<string, Row>> = {
    fests: new Map(),
    shifts: new Map(),
    entries: new Map(),
  };
  private tick = 0;
  /** Nächste Anfrage scheitert (z. B. kein Netz). */
  failNext: Error | null = null;
  readonly calls: string[] = [];

  /** Sicht eines angemeldeten Nutzers, wie über die Supabase-API mit Row Level Security. */
  as(userId: Id): RemoteStore {
    return {
      push: (table, records) => this.push(userId, table, records),
      pull: (table, after, limit) => this.pull(userId, table, after, limit),
    };
  }

  rows(table: SyncTable): BaseRecord[] {
    return [...this.tables[table].values()].map((row) => clone(row.record));
  }

  private nextAt(): string {
    this.tick += 1;
    return new Date(Date.UTC(2026, 10, 30, 12, 0, 0, this.tick)).toISOString();
  }

  /** Schreibt wie der Trigger auf dem Server; `false`, wenn die Fassung älter ist. */
  private write(table: SyncTable, record: BaseRecord): boolean {
    const stored = this.tables[table].get(record.id);
    if (stored && stored.record.ownerId !== record.ownerId) {
      throw new Error('Row Level Security: fremder Datensatz');
    }
    if (stored && !isNewerVersion(record, stored.record)) return false;
    this.tables[table].set(record.id, { record: clone(record), at: this.nextAt() });
    return true;
  }

  private failIfAsked(name: string): void {
    this.calls.push(name);
    const error = this.failNext;
    this.failNext = null;
    if (error) throw error;
  }

  private push(
    userId: Id,
    table: SyncTable,
    records: readonly BaseRecord[],
  ): Promise<readonly string[]> {
    try {
      this.failIfAsked(`push:${table}`);
      if (records.some((record) => record.ownerId !== userId)) {
        throw new Error('Row Level Security: fremder Besitzer');
      }
      return Promise.resolve(
        records.filter((record) => this.write(table, record)).map((record) => record.id),
      );
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private pull(
    userId: Id,
    table: SyncTable,
    after: SyncCursor | null,
    limit: number,
  ): Promise<RemoteRecord[]> {
    try {
      this.failIfAsked(`pull:${table}`);
      const page = [...this.tables[table].values()]
        .filter((row) => row.record.ownerId === userId)
        .filter(
          (row) =>
            after === null ||
            row.at > after.at ||
            (row.at === after.at && row.record.id > after.id),
        )
        .sort((a, b) => a.at.localeCompare(b.at) || a.record.id.localeCompare(b.record.id))
        .slice(0, limit)
        .map((row) => ({ record: clone(row.record), cursor: { at: row.at, id: row.record.id } }));
      return Promise.resolve(page);
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
}

export class InMemorySyncStateStore implements SyncStateStore {
  readonly raw = new Map<Id, unknown>();

  load(ownerId: Id): Promise<unknown> {
    const raw = this.raw.get(ownerId);
    return Promise.resolve(raw === undefined ? undefined : clone(raw));
  }

  save(ownerId: Id, state: SyncState): Promise<void> {
    this.raw.set(ownerId, clone(state));
    return Promise.resolve();
  }

  remove(ownerId: Id): Promise<void> {
    this.raw.delete(ownerId);
    return Promise.resolve();
  }
}
