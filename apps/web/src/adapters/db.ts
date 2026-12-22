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
import type { Entry, Fest, Shift } from '@zeltzeit/core';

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
    // Version 2: Buchungen tragen die Rechnung Stunden × Lohn (Regel 17), ältere `null`.
    // Indizes bleiben gleich; Revision und Abgleich bleiben unberührt, der Server kennt
    // fehlende Werte ebenfalls als leer.
    this.version(2)
      .stores(SCHEMA_V1)
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>>('entries')
          .toCollection()
          .modify((entry) => {
            entry['hourly'] ??= null;
          }),
      );
  }
}
