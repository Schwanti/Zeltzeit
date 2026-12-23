/**
 * Browser-Umsetzungen der Umgebungs-Ports: Uhr, UUIDv7, lokaler Nutzer, Protokoll.
 */
import {
  UUID_V7_RANDOM_BYTES,
  uuidV7,
  type Clock,
  type CurrentUser,
  type DeviceSettingsStore,
  type Id,
  type IdGenerator,
  type Logger,
  type StoragePersistence,
  type SyncStateStore,
} from '@zeltzeit/core';
import type { ZeltzeitDb } from './db.ts';
import type { KnownUser, KnownUserStore } from './supabaseAuth.ts';

export const systemClock: Clock = { now: () => new Date() };

/** UUIDv7 mit kryptografisch sicherem Zufall (NFA-ERW-02). */
export function createIdGenerator(clock: Clock = systemClock): IdGenerator {
  return {
    next: () =>
      uuidV7(clock.now().getTime(), crypto.getRandomValues(new Uint8Array(UUID_V7_RANDOM_BYTES))),
  };
}

const LOCAL_USER_KEY = 'localUserId';

/**
 * Lokaler Nutzer (NFA-ERW-11): Die ID wird beim ersten Start erzeugt und gespeichert.
 * Später liefert an dieser Stelle die Anmeldung den Nutzer.
 */
export async function loadLocalUser(db: ZeltzeitDb, ids: IdGenerator): Promise<CurrentUser> {
  const userId = await db.transaction('rw', db.meta, async () => {
    const stored = await db.meta.get(LOCAL_USER_KEY);
    if (stored) return stored.value as Id;
    const created = ids.next();
    await db.meta.add({ key: LOCAL_USER_KEY, value: created });
    return created;
  });
  return { id: () => userId };
}

/**
 * Geräte-Einstellungen in der Tabelle `meta` (ADR 0010), je Besitzer ein Eintrag als JSON.
 * Kaputte Werte liefert `load` als `undefined`; der Core setzt dann Standardwerte ein.
 */
export function createDexieSettingsStore(db: ZeltzeitDb): DeviceSettingsStore {
  return createDexieJsonStore(db, 'settings');
}

/** Fortschritt des Abgleichs je Konto (ADR 0011), ebenfalls als JSON in `meta`. */
export function createDexieSyncStateStore(db: ZeltzeitDb): SyncStateStore {
  return createDexieJsonStore(db, 'sync');
}

const KNOWN_USER_KEY = 'auth:knownUser';

const isKnownUser = (value: unknown): value is KnownUser => {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user['id'] === 'string' &&
    (typeof user['email'] === 'string' || user['email'] === null) &&
    typeof user['offlineAccess'] === 'boolean'
  );
};

/**
 * Das zuletzt angemeldete Konto in `meta` (FA-KON-02): nur Nutzer-ID, E-Mail und ob die
 * App offline dafür öffnen darf, kein Token. Kaputte Einträge zählen als nicht vorhanden.
 */
export function createDexieKnownUserStore(db: ZeltzeitDb): KnownUserStore {
  return {
    async load() {
      const stored = await db.meta.get(KNOWN_USER_KEY);
      if (!stored) return null;
      try {
        const value = JSON.parse(stored.value) as unknown;
        return isKnownUser(value)
          ? { id: value.id, email: value.email, offlineAccess: value.offlineAccess }
          : null;
      } catch {
        return null;
      }
    },
    async save(user) {
      const { id, email, offlineAccess } = user;
      await db.meta.put({
        key: KNOWN_USER_KEY,
        value: JSON.stringify({ id, email, offlineAccess }),
      });
    },
    async clear() {
      await db.meta.delete(KNOWN_USER_KEY);
    },
  };
}

function createDexieJsonStore(db: ZeltzeitDb, prefix: string) {
  const key = (ownerId: Id) => `${prefix}:${ownerId}`;
  return {
    async load(ownerId: Id): Promise<unknown> {
      const stored = await db.meta.get(key(ownerId));
      if (!stored) return undefined;
      try {
        return JSON.parse(stored.value) as unknown;
      } catch {
        return undefined;
      }
    },
    async save(ownerId: Id, value: unknown): Promise<void> {
      await db.meta.put({ key: key(ownerId), value: JSON.stringify(value) });
    },
    async remove(ownerId: Id): Promise<void> {
      await db.meta.delete(key(ownerId));
    },
  };
}

/**
 * Bittet den Browser, die Daten nicht automatisch zu löschen (NFA-ZUV-03).
 * Safari und Chrome entscheiden selbst; das Ergebnis zeigen die Einstellungen.
 */
export function createStoragePersistence(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined,
): StoragePersistence {
  return {
    async request() {
      if (typeof storage?.persist !== 'function') return 'unsupported';
      try {
        if (await storage.persisted()) return 'persisted';
        return (await storage.persist()) ? 'persisted' : 'not_persisted';
      } catch {
        return 'not_persisted';
      }
    },
  };
}

/** Protokoll in die Browser-Konsole; austauschbar über den Logger-Port (NFA-ERW-13). */
export const consoleLogger: Logger = {
  info: (message, details) => {
    console.info(message, details ?? '');
  },
  warn: (message, details) => {
    console.warn(message, details ?? '');
  },
  error: (message, details) => {
    console.error(message, details ?? '');
  },
};
