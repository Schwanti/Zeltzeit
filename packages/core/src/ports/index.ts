/**
 * Ports: Schnittstellen zwischen Use Cases und der Außenwelt (ADR 0009, NFA-ERW-01).
 *
 * Heute setzt Dexie (IndexedDB) die Repositories um, in Tests der In-Memory-Adapter.
 * Später kann ein API- oder Sync-Adapter dieselben Ports umsetzen, ohne dass sich
 * Use Cases oder Oberfläche ändern. Jeder Adapter muss die Contract-Tests in
 * `testing/repositoryContract.ts` bestehen.
 */
import type { Entry, Fest, Id, Shift, BaseRecord } from '../domain/model.ts';
import type { DeviceSettings } from '../domain/settings.ts';
import type { IsoDate } from '../domain/time.ts';

// ---------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------

export type Unsubscribe = () => void;

/** Eine gespeicherte Änderung, gemeldet nach erfolgreichem Abschluss (Commit). */
export interface RecordChange {
  readonly id: Id;
  readonly ownerId: Id;
}

export interface GetOptions {
  /** Auch per Soft Delete gelöschte Datensätze liefern (z. B. für „Rückgängig“). */
  readonly includeDeleted?: boolean;
}

/**
 * Gemeinsamer Vertrag aller Repositories.
 *
 * - Alle Abfragen sind auf einen Besitzer (`ownerId`) beschränkt (NFA-ERW-03).
 * - `create` verlangt `rev = 1`; `update` verlangt genau die nächste Revision
 *   (gespeicherte `rev` + 1), sonst `ConflictError`. So werden veraltete Schreibvorgänge
 *   erkannt, heute zwischen zwei Tabs, später zwischen Geräten.
 * - Gelöschte Datensätze (`deletedAt` gesetzt) erscheinen in Listen nie (NFA-ERW-04).
 * - `subscribe` meldet jede gespeicherte Änderung genau einmal (NFA-ERW-05).
 */
export interface Repository<T extends BaseRecord> {
  get(ownerId: Id, id: Id, options?: GetOptions): Promise<T | undefined>;
  create(record: T): Promise<void>;
  update(record: T): Promise<void>;
  subscribe(listener: (change: RecordChange) => void): Unsubscribe;
  /** Alle Datensätze eines Besitzers, auch gelöschte (Backup, später Sync). */
  listAll(ownerId: Id): Promise<T[]>;
  /**
   * Ersetzt alle Datensätze eines Besitzers durch die übergebenen (Backup wiederherstellen).
   * Alle Datensätze müssen diesem Besitzer gehören. Meldet jede betroffene ID einmal.
   */
  replaceAll(ownerId: Id, records: readonly T[]): Promise<void>;
}

export interface FestRepository extends Repository<Fest> {
  listByOwner(ownerId: Id): Promise<Fest[]>;
}

export interface ShiftRepository extends Repository<Shift> {
  listByFest(ownerId: Id, festId: Id): Promise<Shift[]>;
  findByDate(ownerId: Id, festId: Id, date: IsoDate): Promise<Shift | undefined>;
}

export interface EntryRepository extends Repository<Entry> {
  listByFest(ownerId: Id, festId: Id): Promise<Entry[]>;
}

/**
 * Einstellungen dieses Geräts (ADR 0010): Darstellung, letztes Backup usw.
 * Je Besitzer gespeichert, aber bewusst nicht im Backup und nicht für Sync gedacht.
 * `load` liefert den gespeicherten Rohwert; geprüft wird er mit `parseSettings`.
 */
export interface DeviceSettingsStore {
  load(ownerId: Id): Promise<unknown>;
  save(ownerId: Id, settings: DeviceSettings): Promise<void>;
}

export type StorageStatus = 'persisted' | 'not_persisted' | 'unsupported';

/**
 * Dauerhafter Speicher (NFA-ZUV-03): bittet die Umgebung, die Daten nicht von selbst zu
 * löschen, und meldet das Ergebnis. Ohne diesen Port gilt `unsupported`.
 */
export interface StoragePersistence {
  request(): Promise<StorageStatus>;
}

/** Führt mehrere Schreibvorgänge atomar aus: alles oder nichts (NFA-ZUV-02). */
export interface TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T>;
}

// ---------------------------------------------------------------------------
// Umgebung
// ---------------------------------------------------------------------------

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  /** Neue UUIDv7 (NFA-ERW-02). */
  next(): Id;
}

/**
 * Aktueller Nutzer (NFA-ERW-11). Heute ein lokaler Nutzer mit beim ersten Start
 * erzeugter ID, später der angemeldete Nutzer.
 */
export interface CurrentUser {
  id(): Id;
}

export interface Logger {
  info(message: string, details?: Record<string, unknown>): void;
  warn(message: string, details?: Record<string, unknown>): void;
  error(message: string, details?: Record<string, unknown>): void;
}

// ---------------------------------------------------------------------------
// Fehler
// ---------------------------------------------------------------------------

/** Ein Datensatz wurde zwischenzeitlich geändert oder existiert bereits. */
export class ConflictError extends Error {
  constructor(
    readonly entity: string,
    readonly id: Id,
    detail: string,
  ) {
    super(`Konflikt bei ${entity} ${id}: ${detail}`);
    this.name = 'ConflictError';
  }
}
