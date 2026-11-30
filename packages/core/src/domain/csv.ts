/**
 * CSV für Excel und Numbers (FA-DAT-04): Semikolon als Trenner, Dezimalkomma,
 * UTF-8 mit BOM, Zeilenende CRLF. Felder mit Trenner, Anführungszeichen oder
 * Zeilenumbruch werden in Anführungszeichen gesetzt.
 */
import type { Cent } from './money.ts';
import type { IsoDate } from './time.ts';

const BOM = '﻿';
const SEPARATOR = ';';
const LINE_END = '\r\n';

function escapeField(value: string): string {
  // Formeln am Anfang eines Feldes würden Excel zum Ausführen bringen (CSV-Injection).
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Baut die CSV-Datei aus Kopfzeile und Zeilen. */
export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return (
    BOM +
    [header, ...rows].map((row) => row.map(escapeField).join(SEPARATOR)).join(LINE_END) +
    LINE_END
  );
}

/** Betrag als Zahl mit Dezimalkomma ohne Tausenderpunkt, z. B. `-1234,56`. */
export function csvAmount(amount: Cent): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${String(Math.floor(abs / 100))},${String(abs % 100).padStart(2, '0')}`;
}

/** Datum im deutschen Format, das Excel als Datum erkennt, z. B. `12.09.2026`. */
export function csvDate(date: IsoDate): string {
  return `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
}
