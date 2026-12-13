/**
 * Datum, Uhrzeit und Schichtdauer (ADR 0005).
 *
 * - Kalenderdaten sind Strings `JJJJ-MM-TT` ohne Zeitzone.
 * - Uhrzeiten sind lokale Strings `HH:MM`.
 * - Dauern werden über die Zeitzone des Geräts berechnet, damit Zeitumstellungen stimmen.
 */

declare const isoDateBrand: unique symbol;
declare const localTimeBrand: unique symbol;
declare const timestampBrand: unique symbol;

/** Kalenderdatum `JJJJ-MM-TT`. */
export type IsoDate = string & { readonly [isoDateBrand]: true };
/** Lokale Uhrzeit `HH:MM`. */
export type LocalTime = string & { readonly [localTimeBrand]: true };
/** Zeitpunkt als ISO-8601 in UTC, z. B. `2026-09-11T22:15:00.000Z`. */
export type Timestamp = string & { readonly [timestampBrand]: true };

/** Bis zu dieser Stunde gilt eine Eingabe noch als Teil des Vortags (FA-SCH-05). */
export const WORKDAY_START_HOUR = 6;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isLocalTime(value: unknown): value is LocalTime {
  return typeof value === 'string' && LOCAL_TIME.test(value);
}

export function isTimestamp(value: unknown): value is Timestamp {
  return typeof value === 'string' && TIMESTAMP.test(value) && isIsoDate(value.slice(0, 10));
}

function assertIsoDate(value: string): asserts value is IsoDate {
  if (!isIsoDate(value)) throw new RangeError(`Kein gültiges Datum: ${value}`);
}

function assertLocalTime(value: string): asserts value is LocalTime {
  if (!isLocalTime(value)) throw new RangeError(`Keine gültige Uhrzeit: ${value}`);
}

/** Wandelt einen Text nach Prüfung in ein Kalenderdatum. */
export function isoDate(value: string): IsoDate {
  assertIsoDate(value);
  return value;
}

/** Wandelt einen Text nach Prüfung in eine Uhrzeit. */
export function localTime(value: string): LocalTime {
  assertLocalTime(value);
  return value;
}

const pad = (n: number, length = 2) => String(n).padStart(length, '0');

/** Kalenderdatum eines Zeitpunkts in der Zeitzone des Geräts. */
export function toIsoDate(date: Date): IsoDate {
  return isoDate(
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
  );
}

/** Zeitpunkt als Timestamp (UTC). */
export function toTimestamp(date: Date): Timestamp {
  return date.toISOString() as Timestamp;
}

function toLocalDate(date: IsoDate, time: LocalTime = '00:00' as LocalTime): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return new Date(year, month - 1, day, hours, minutes);
}

/** Verschiebt ein Kalenderdatum um ganze Tage. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const local = toLocalDate(date);
  local.setDate(local.getDate() + days);
  return toIsoDate(local);
}

/** Kalendertage von `from` bis `to` (negativ, wenn `to` davor liegt); unabhängig von Zeitumstellungen. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const utc = (date: IsoDate) => {
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** Höchstens so viele Tage umfasst ein Datumsbereich (Schutz vor Tippfehlern im Jahr). */
export const MAX_RANGE_DAYS = 62;

/**
 * Alle Kalenderdaten von `from` bis `to` (einschließlich), aufsteigend.
 * Wirft bei umgekehrter Reihenfolge oder mehr als MAX_RANGE_DAYS Tagen.
 */
export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  if (to < from) throw new RangeError('Das Ende liegt vor dem Anfang');
  const dates: IsoDate[] = [from];
  while ((dates.at(-1) as IsoDate) < to) {
    if (dates.length >= MAX_RANGE_DAYS) {
      throw new RangeError(`Höchstens ${String(MAX_RANGE_DAYS)} Tage`);
    }
    dates.push(addDays(dates.at(-1) as IsoDate, 1));
  }
  return dates;
}

/** Jahr eines Kalenderdatums. */
export function yearOf(date: IsoDate): number {
  return Number(date.slice(0, 4));
}

/**
 * Arbeitstag zu einem Zeitpunkt: Vor 06:00 Uhr zählt noch der Vortag (FA-SCH-05),
 * weil Schichten im Festzelt oft nach Mitternacht enden.
 */
export function workdayOf(now: Date): IsoDate {
  const today = toIsoDate(now);
  return now.getHours() < WORKDAY_START_HOUR ? addDays(today, -1) : today;
}

/**
 * Tatsächlich gearbeitete Minuten einer Schicht (FA-SCH-04).
 * Liegt `end` vor `start`, endet die Schicht am Folgetag.
 * Zeitumstellungen werden berücksichtigt: 20:00–04:00 ergibt in der Nacht der
 * Umstellung im Oktober 9 Stunden, im März 7 Stunden.
 */
export function shiftMinutes(date: IsoDate, start: LocalTime, end: LocalTime): number {
  if (start === end) {
    throw new RangeError('Beginn und Ende einer Schicht dürfen nicht gleich sein');
  }
  const begin = toLocalDate(date, start);
  const endDate = end > start ? date : addDays(date, 1);
  const finish = toLocalDate(endDate, end);
  return Math.round((finish.getTime() - begin.getTime()) / 60_000);
}
