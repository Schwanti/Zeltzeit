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
import type { SyncState } from '../application/sync.ts';
import type { IsoDate, Timestamp } from '../domain/time.ts';
import type { Backup } from '../domain/backup.ts';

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
  /**
   * Schreibt Datensätze unverändert, ohne Revisionsprüfung: Fassungen vom Server beim
   * Abgleich (ADR 0011). Ob eine Fassung übernommen wird, entscheidet der Aufrufer nach
   * `isNewerVersion`. Alle Datensätze müssen diesem Besitzer gehören.
   */
  putSynced(ownerId: Id, records: readonly T[]): Promise<void>;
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
  /** Entfernt den Eintrag dieses Besitzers (Konto gelöscht). */
  remove(ownerId: Id): Promise<void>;
}

export type StorageStatus = 'persisted' | 'not_persisted' | 'unsupported';

/**
 * Dauerhafter Speicher (NFA-ZUV-03): bittet die Umgebung, die Daten nicht von selbst zu
 * löschen, und meldet das Ergebnis. Ohne diesen Port gilt `unsupported`.
 */
export interface StoragePersistence {
  request(): Promise<StorageStatus>;
}

// ---------------------------------------------------------------------------
// Konto (ADR 0011)
// ---------------------------------------------------------------------------

export interface AuthUser {
  /** Nutzer-ID des Kontos; wird zur `ownerId` aller Datensätze. */
  readonly id: Id;
  readonly email: string | null;
}

export interface AuthState {
  readonly user: AuthUser | null;
  /** Der Nutzer kam über einen Link „Passwort vergessen“ und soll ein neues setzen. */
  readonly passwordRecovery: boolean;
  /**
   * Ohne Anmeldung: das Konto, das zuletzt auf diesem Gerät angemeldet war (FA-KON-10).
   * Seine noch nicht hochgeladenen Änderungen zeigt die Anmeldeseite an.
   */
  readonly previousUser?: AuthUser | null;
  /** Abgemeldet, weil das Konto gerade gelöscht wurde (FA-KON-07). */
  readonly accountDeleted?: boolean;
}

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'weak_password'
  | 'user_exists'
  | 'signup_disabled'
  | 'rate_limited'
  | 'provider_failed'
  | 'link_expired'
  | 'network'
  | 'unknown';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(`Anmeldung fehlgeschlagen: ${code}`);
    this.name = 'AuthError';
  }
}

/** Neue Konten: gar nicht, nur über Google oder auch mit E-Mail und Passwort. */
export type SignupMode = 'closed' | 'google' | 'all';

/**
 * Anmeldung und Konto (FA-KON-01 bis -09). Umsetzung mit Supabase Auth; für Tests und
 * den lokalen Modus ohne Server gibt es einfache Umsetzungen. Fehler als `AuthError`.
 */
export interface AuthPort {
  /** Aktueller Zustand; wartet, bis eine gespeicherte Sitzung geladen ist. */
  state(): Promise<AuthState>;
  onChange(listener: (state: AuthState) => void): Unsubscribe;
  /** Leitet zur Google-Anmeldung weiter; zurück kommt die App mit Sitzung. */
  signInWithGoogle(): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** `confirm_email`: Bestätigungslink verschickt; `signed_in`: direkt angemeldet. */
  signUp(email: string, password: string): Promise<'confirm_email' | 'signed_in'>;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
  /**
   * Löscht das angemeldete Konto endgültig auf dem Server (FA-KON-07), ruft danach
   * `removeLocalData` auf, beendet die Sitzung und vergisst das Konto auf diesem Gerät.
   * Wirft nur, wenn der Server das Löschen nicht bestätigt; dann bleibt lokal alles
   * unverändert.
   */
  deleteAccount(removeLocalData: () => Promise<void>): Promise<void>;
  /** Auf welchem Weg neue Konten gerade möglich sind (FA-KON-05, FA-KON-09). */
  signupMode(): Promise<SignupMode>;
  /**
   * Fehler, mit dem die App vom Anmeldedienst zurückkam (Google, Link aus einer E-Mail);
   * `null`, wenn keiner vorliegt oder der Nutzer selbst abgebrochen hat.
   */
  redirectError(): AuthErrorCode | null;
}

// ---------------------------------------------------------------------------
// Abgleich mit dem Server (ADR 0011)
// ---------------------------------------------------------------------------

export type SyncTable = 'fests' | 'shifts' | 'entries';

/** Stand des Herunterladens: Zeitpunkt auf dem Server und ID der zuletzt gelesenen Zeile. */
export interface SyncCursor {
  readonly at: string;
  readonly id: string;
}

export interface RemoteRecord {
  /** Datensatz in der Form des Core, noch ungeprüft. */
  readonly record: unknown;
  readonly cursor: SyncCursor;
}

/**
 * Server für den Abgleich. Der Server behält je Datensatz die neuere Fassung
 * (`isNewerVersion`) und liefert nur Zeilen des angemeldeten Kontos.
 * Netz- und Serverfehler werfen.
 */
export interface RemoteStore {
  /**
   * Lädt Datensätze hoch und liefert die IDs, die der Server übernommen hat. Fehlende IDs
   * hat der Server verworfen, weil er schon eine neuere Fassung kennt.
   */
  push(table: SyncTable, records: readonly BaseRecord[]): Promise<readonly string[]>;
  /** Zeilen nach `after` in der Reihenfolge (at, id), höchstens `limit`. */
  pull(table: SyncTable, after: SyncCursor | null, limit: number): Promise<RemoteRecord[]>;
}

/** Fortschritt des Abgleichs je Konto auf diesem Gerät; geprüft mit `parseSyncState`. */
export interface SyncStateStore {
  load(ownerId: Id): Promise<unknown>;
  save(ownerId: Id, state: SyncState): Promise<void>;
  /** Entfernt den Eintrag dieses Besitzers (Konto gelöscht). */
  remove(ownerId: Id): Promise<void>;
}

// ---------------------------------------------------------------------------
// Automatische Sicherungen im Konto (ADR 0013)
// ---------------------------------------------------------------------------

/** Eine gespeicherte Sicherung, ohne Inhalt. */
export interface StoredBackup {
  readonly id: string;
  readonly createdAt: Timestamp;
  /** Feste und Buchungen ohne gelöschte, zur Anzeige. */
  readonly fests: number;
  readonly entries: number;
}

/**
 * Ablage der Sicherungen des angemeldeten Kontos. Der Server ordnet sie dem Konto zu
 * und behält die letzten 30.
 */
export interface BackupStore {
  /** Neueste zuerst. */
  list(): Promise<StoredBackup[]>;
  save(
    backup: Backup,
    summary: { readonly fests: number; readonly entries: number },
  ): Promise<void>;
  /** Inhalt einer Sicherung, ungeprüft; geprüft wird beim Wiederherstellen. */
  load(id: string): Promise<unknown>;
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
