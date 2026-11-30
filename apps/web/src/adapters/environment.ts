/**
 * Browser-Umsetzungen der Umgebungs-Ports: Uhr, UUIDv7, lokaler Nutzer, Protokoll.
 */
import {
  UUID_V7_RANDOM_BYTES,
  uuidV7,
  type Clock,
  type CurrentUser,
  type Id,
  type IdGenerator,
  type Logger,
} from '@zeltzeit/core';
import type { ZeltzeitDb } from './db.ts';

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
