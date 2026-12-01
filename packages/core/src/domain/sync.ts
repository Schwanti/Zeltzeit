/**
 * Regeln für den Abgleich mit dem Server (ADR 0011, FA-SYN-04).
 *
 * Dieselbe Regel setzt der Datenbank-Trigger auf dem Server um
 * (supabase/migrations/…_grundschema.sql): So kommen alle Geräte unabhängig von der
 * Reihenfolge des Abgleichs zum selben Stand.
 */
import type { BaseRecord } from './model.ts';

type Version = Pick<BaseRecord, 'rev' | 'updatedAt'>;

/**
 * Ist `candidate` neuer als `current`? Höhere Revision gewinnt; bei gleicher Revision
 * die spätere Änderung. Ohne `current` ist jede Fassung neu.
 */
export function isNewerVersion(candidate: Version, current: Version | undefined): boolean {
  if (current === undefined) return true;
  if (candidate.rev !== current.rev) return candidate.rev > current.rev;
  return candidate.updatedAt > current.updatedAt;
}

/** Gleiche Fassung (gleiche Revision und gleicher Änderungszeitpunkt). */
export function isSameVersion(a: Version, b: Version): boolean {
  return a.rev === b.rev && a.updatedAt === b.updatedAt;
}
