/**
 * Lokale Datenbank (IndexedDB über Dexie, ADR 0001).
 *
 * Schema-Versionen werden nie geändert, nur ergänzt (NFA-ZUV-04). Jede neue Version
 * bekommt eine Migration und einen Migrationstest mit Beispiel-Datenbank (IT-DAT-07).
 *
 * Indizes (NFA-ERW-14): Abfragen laufen immer über Besitzer und Fest, nie über alle Daten.
 * `deletedAt` ist bewusst nicht indiziert, weil IndexedDB `null` nicht indizieren kann;
 * gelöschte Datensätze werden nach der Index-Abfrage herausgefiltert.
 */
import { Dexie, type EntityTable } from 'dexie';
import { legacyShiftTags, type Entry, type Fest, type Shift } from '@zeltzeit/core';

/** Technische Einstellungen der Installation, z. B. die ID des lokalen Nutzers. */
export interface MetaRecord {
  readonly key: string;
  readonly value: string;
}

export const DB_NAME = 'zeltzeit';

/** Indizes je Version. Nur ergänzen, nie bestehende Zeilen ändern. */
export const SCHEMA_V1 = {
  fests: 'id, ownerId',
  shifts: 'id, [ownerId+festId], [ownerId+festId+date]',
  entries: 'id, [ownerId+festId]',
  meta: 'key',
} as const;

export class ZeltzeitDb extends Dexie {
  fests!: EntityTable<Fest, 'id'>;
  shifts!: EntityTable<Shift, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_V1);
    // Version 2 (FA-SCH-06): Rolle und Schichtart einer Schicht werden zu Tags. Die
    // Revision bleibt gleich; der Server wandelt dieselben Zeilen genauso um.
    this.version(2)
      .stores(SCHEMA_V1)
      .upgrade((tx) =>
        tx
          .table('shifts')
          .toCollection()
          .modify((shift: Record<string, unknown>) => {
            if (!Array.isArray(shift['tags'])) {
              shift['tags'] = legacyShiftTags(shift['role'], shift['roleNote']);
            }
            delete shift['role'];
            delete shift['roleNote'];
          }),
      );
  }
}
