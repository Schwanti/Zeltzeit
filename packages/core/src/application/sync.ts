/**
 * Abgleich der lokalen Datenbank mit dem Server (ADR 0011, FA-SYN-01 bis -05).
 *
 * Ablauf eines Durchgangs:
 * 1. Hochladen: alle Datensätze, deren Revision höher ist als die zuletzt hochgeladene.
 *    Der Server behält je Datensatz die neuere Fassung.
 * 2. Herunterladen: alle Zeilen seit dem letzten Stand, eine Minute zurückgespult, damit
 *    gleichzeitig geschriebene Zeilen nicht verloren gehen. Übernommen wird nur, was nach
 *    `isNewerVersion` neuer ist als die lokale Fassung; das macht Wiederholungen harmlos.
 *
 * Verliert eine noch nicht hochgeladene lokale Änderung gegen eine neuere vom Server,
 * wird das protokolliert (FA-SYN-04), nicht still verworfen.
 */
import * as z from 'zod/mini';
import type { BaseRecord } from '../domain/model.ts';
import { entrySchema, festSchema, shiftSchema } from '../domain/schemas.ts';
import { isNewerVersion, isSameVersion } from '../domain/sync.ts';
import type {
  Clock,
  CurrentUser,
  EntryRepository,
  FestRepository,
  Logger,
  RemoteStore,
  Repository,
  ShiftRepository,
  SyncCursor,
  SyncStateStore,
  SyncTable,
  TransactionRunner,
} from '../ports/index.ts';

export interface SyncState {
  /** Je Datensatz die Revision, die der Server sicher kennt. */
  readonly pushed: Readonly<Record<string, number>>;
  /** Je Tabelle der Stand des Herunterladens. */
  readonly cursors: Readonly<Partial<Record<SyncTable, SyncCursor>>>;
}

export interface SyncResult {
  readonly pushed: number;
  readonly pulled: number;
  /** Lokale, noch nicht hochgeladene Änderungen, die gegen den Server verloren haben. */
  readonly conflicts: number;
}

export interface SyncDependencies {
  readonly fests: FestRepository;
  readonly shifts: ShiftRepository;
  readonly entries: EntryRepository;
  readonly transaction: TransactionRunner;
  readonly remote: RemoteStore;
  readonly syncState: SyncStateStore;
  readonly currentUser: CurrentUser;
  readonly clock: Clock;
  readonly logger: Logger;
}

/** Zeilen je Anfrage beim Hochladen bzw. Herunterladen. */
export const SYNC_PAGE_SIZE = 500;
/** So weit wird der Stand des Herunterladens zurückgespult. */
export const SYNC_REWIND_MS = 60_000;

const cursorSchema = z.object({
  at: z.string().check(z.minLength(1)),
  id: z.string().check(z.minLength(1)),
});
const stateSchema = z.object({
  pushed: z.record(z.string(), z.int().check(z.minimum(0))),
  cursors: z.object({
    fests: z.optional(cursorSchema),
    shifts: z.optional(cursorSchema),
    entries: z.optional(cursorSchema),
  }),
});

const TABLES: readonly SyncTable[] = ['fests', 'shifts', 'entries'];
const PULL_ORDER: readonly SyncTable[] = ['entries', 'shifts', 'fests'];

const EMPTY_STATE: SyncState = { pushed: {}, cursors: {} };

/** Gespeicherten Stand lesen; Kaputtes führt zu einem vollständigen neuen Abgleich. */
export function parseSyncState(raw: unknown): SyncState {
  const result = stateSchema.safeParse(raw);
  if (!result.success) return EMPTY_STATE;
  const cursors: Partial<Record<SyncTable, SyncCursor>> = {};
  for (const table of TABLES) {
    const cursor = result.data.cursors[table];
    if (cursor) cursors[table] = cursor;
  }
  return { pushed: result.data.pushed, cursors };
}

/** Stand eine Minute zurückspulen (Zeilen mit gleichem Zeitpunkt werden erneut gelesen). */
export function rewindCursor(cursor: SyncCursor | undefined): SyncCursor | null {
  if (cursor === undefined) return null;
  const time = Date.parse(cursor.at);
  if (Number.isNaN(time)) return null;
  return { at: new Date(time - SYNC_REWIND_MS).toISOString(), id: '' };
}

export function createSync(deps: SyncDependencies) {
  const { transaction, remote, syncState, currentUser, logger } = deps;
  const owner = () => currentUser.id();

  const tables: Record<
    SyncTable,
    { repo: Repository<BaseRecord>; schema: z.ZodMiniType<BaseRecord> }
  > = {
    fests: { repo: deps.fests, schema: festSchema },
    shifts: { repo: deps.shifts, schema: shiftSchema },
    entries: { repo: deps.entries, schema: entrySchema },
  };

  const loadState = async () => parseSyncState(await syncState.load(owner()));

  const pendingOf = (records: readonly BaseRecord[], state: SyncState) =>
    records.filter((record) => (state.pushed[record.id] ?? 0) < record.rev);

  let running: Promise<SyncResult> | null = null;

  async function runOnce(): Promise<SyncResult> {
    const ownerId = owner();
    const state = await loadState();
    const pushed: Record<string, number> = { ...state.pushed };
    const cursors: Partial<Record<SyncTable, SyncCursor>> = { ...state.cursors };
    const save = () => syncState.save(ownerId, { pushed, cursors });
    let pushedCount = 0;
    let pulledCount = 0;
    let conflicts = 0;

    // 1. Hochladen
    for (const table of TABLES) {
      const pending = pendingOf(await tables[table].repo.listAll(ownerId), { pushed, cursors });
      for (let start = 0; start < pending.length; start += SYNC_PAGE_SIZE) {
        const chunk = pending.slice(start, start + SYNC_PAGE_SIZE);
        const accepted = new Set(await remote.push(table, chunk));
        for (const record of chunk) {
          if (accepted.has(record.id)) pushed[record.id] = record.rev;
        }
        pushedCount += accepted.size;
        await save();
      }
    }

    // 2. Herunterladen, Buchungen zuerst: Ein Fest erscheint in der Oberfläche erst mit
    //    seinem Datensatz, und dann sind seine Tage und Beträge schon da.
    for (const table of PULL_ORDER) {
      const { repo, schema } = tables[table];
      let after = rewindCursor(cursors[table]);
      for (;;) {
        const page = await remote.pull(table, after, SYNC_PAGE_SIZE);
        const valid: BaseRecord[] = [];
        for (const item of page) {
          const parsed = schema.safeParse(item.record);
          if (!parsed.success || parsed.data.ownerId !== ownerId) {
            logger.warn('Ungültige Zeile vom Server übersprungen', { table });
            continue;
          }
          valid.push(parsed.data);
        }
        const applied = await transaction.run(async () => {
          const accepted: BaseRecord[] = [];
          for (const incoming of valid) {
            const local = await repo.get(ownerId, incoming.id, { includeDeleted: true });
            if (local && isSameVersion(incoming, local)) {
              pushed[incoming.id] = Math.max(pushed[incoming.id] ?? 0, incoming.rev);
              continue;
            }
            if (!isNewerVersion(incoming, local)) continue;
            if (local && (pushed[local.id] ?? 0) < local.rev) {
              conflicts += 1;
              logger.warn('Lokale Änderung gegen neuere Fassung vom Server verloren', {
                table,
                id: local.id,
                localRev: local.rev,
                remoteRev: incoming.rev,
              });
            }
            accepted.push(incoming);
          }
          if (accepted.length > 0) await repo.putSynced(ownerId, accepted);
          return accepted;
        });
        for (const record of applied) pushed[record.id] = record.rev;
        pulledCount += applied.length;
        const last = page.at(-1);
        if (last) cursors[table] = last.cursor;
        await save();
        if (page.length < SYNC_PAGE_SIZE || !last) break;
        after = last.cursor;
      }
    }

    if (conflicts > 0 || pushedCount > 0 || pulledCount > 0) {
      logger.info('Abgleich', { pushed: pushedCount, pulled: pulledCount, conflicts });
    }
    return { pushed: pushedCount, pulled: pulledCount, conflicts };
  }

  return {
    /**
     * Ein Durchgang. Läuft schon einer, wird auf diesen gewartet statt einen zweiten zu
     * starten. Netz- und Serverfehler werfen; der nächste Durchgang setzt fort.
     */
    run(): Promise<SyncResult> {
      running ??= runOnce().finally(() => {
        running = null;
      });
      return running;
    },

    /**
     * Führt `work` aus, ohne dass gleichzeitig abgeglichen wird: Ein laufender Durchgang
     * endet vorher, währenddessen angeforderte Durchgänge tun nichts (Konto löschen).
     */
    async pauseFor(work: () => Promise<void>): Promise<void> {
      while (running) await running.catch(() => undefined);
      const result = work();
      running = result
        .catch(() => undefined)
        .then(() => ({ pushed: 0, pulled: 0, conflicts: 0 }))
        .finally(() => {
          running = null;
        });
      await running;
      await result;
    },

    /** Entfernt den Stand des Abgleichs für dieses Konto von diesem Gerät (FA-KON-07). */
    forget: (): Promise<void> => syncState.remove(owner()),

    /** Anzahl lokaler Änderungen, die noch nicht auf dem Server sind (FA-SYN-03). */
    async pendingCount(): Promise<number> {
      const state = await loadState();
      let count = 0;
      for (const table of TABLES) {
        count += pendingOf(await tables[table].repo.listAll(owner()), state).length;
      }
      return count;
    },
  };
}

export type Sync = ReturnType<typeof createSync>;
