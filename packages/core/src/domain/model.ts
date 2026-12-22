/**
 * Datenmodell (Konzept, Abschnitt 4; Code-Namen siehe README.md in diesem Ordner).
 *
 * Gespeicherte Werte (Status, Arten, Kategorien) sind stabile Schlüssel und werden
 * nie umbenannt (NFA-ERW-09). Optionale Felder sind `null` statt fehlend, damit
 * Datenbank, Backup und später Sync immer dieselbe Form haben.
 */
import type { Cent } from './money.ts';
import type { IsoDate, LocalTime, Timestamp } from './time.ts';

declare const idBrand: unique symbol;

/** UUIDv7, auf dem Gerät erzeugt (NFA-ERW-02). */
export type Id = string & { readonly [idBrand]: true };

/** Felder, die jeder gespeicherte Datensatz trägt (ADR 0009, NFA-ERW-03). */
export interface BaseRecord {
  readonly id: Id;
  readonly ownerId: Id;
  readonly createdAt: Timestamp;
  readonly updatedAt: Timestamp;
  /** Soft Delete (NFA-ERW-04): gesetzt = gelöscht. */
  readonly deletedAt: Timestamp | null;
  /** Änderungszähler, beginnt bei 1. */
  readonly rev: number;
}

// ---------------------------------------------------------------------------
// Fest
// ---------------------------------------------------------------------------

export const FEST_KINDS = [
  'folk_festival',
  'cellar_festival',
  'wedding',
  'corporate_event',
  'christmas_market',
  'bar_service',
  'other',
] as const;
export type FestKind = (typeof FEST_KINDS)[number];

export const FEST_STATUSES = ['running', 'awaiting_back_payment', 'closed'] as const;
export type FestStatus = (typeof FEST_STATUSES)[number];

export const PAY_MODELS = ['commission', 'hourly', 'flat', 'mixed'] as const;
export type PayModel = (typeof PAY_MODELS)[number];

/**
 * Vergütungen, die bei neuen Festen zur Wahl stehen (Formular und Import). Die Pauschale
 * steht nicht mehr zur Wahl; vorhandene Feste und Backups behalten sie.
 */
export const SELECTABLE_PAY_MODELS = [
  'commission',
  'hourly',
  'mixed',
] as const satisfies readonly PayModel[];

/**
 * Vergütung mit Stundenlohn: nur hier gibt es Stunden × Stundenlohn (Regel 9 und 17,
 * FA-BUC-10). Bei Endbetrag und Pauschale zählt nur der eingetragene Betrag.
 */
export function usesHourlyRate(payModel: PayModel): boolean {
  return payModel === 'hourly' || payModel === 'mixed';
}

export interface Fest extends BaseRecord {
  readonly name: string;
  readonly kind: FestKind;
  readonly status: FestStatus;
  readonly payModel: PayModel;
  /** Stundensatz bei Stundenlohn oder gemischter Vergütung. */
  readonly hourlyRate: Cent | null;
  readonly location: string | null;
  readonly organizer: string | null;
  readonly note: string | null;
}

// ---------------------------------------------------------------------------
// Schicht
// ---------------------------------------------------------------------------

export const SHIFT_ROLES = ['server', 'busser', 'bar', 'other'] as const;
export type ShiftRole = (typeof SHIFT_ROLES)[number];

export const SHIFT_STATUSES = ['worked', 'cancelled'] as const;
export type ShiftStatus = (typeof SHIFT_STATUSES)[number];

export interface Shift extends BaseRecord {
  readonly festId: Id;
  /** Datum des Schichtbeginns (ADR 0005). */
  readonly date: IsoDate;
  /** Beginn und Ende sind entweder beide gesetzt oder beide `null`. */
  readonly start: LocalTime | null;
  readonly end: LocalTime | null;
  readonly role: ShiftRole | null;
  /** Freitext zur Schichtart, z. B. „Mittelschicht“. */
  readonly roleNote: string | null;
  readonly status: ShiftStatus;
  readonly note: string | null;
  /** Vorbereitet für später, im MVP nicht in der Oberfläche (Konzept, Abschnitt 4). */
  readonly revenue: Cent | null;
  /** Provisionssatz in Basispunkten (1 % = 100), vorbereitet für später. */
  readonly commissionRateBp: number | null;
}

// ---------------------------------------------------------------------------
// Buchung
// ---------------------------------------------------------------------------

export const CATEGORY_DIRECTIONS = {
  /** Endbetrag des Tages: Provision und Trinkgeld zusammen (Standard). */
  daily_earnings: 'income',
  commission: 'income',
  wage: 'income',
  tip_received: 'income',
  back_payment: 'income',
  bonus: 'income',
  other_income: 'income',
  tip_out: 'expense',
  cutlery_fee: 'expense',
  penalty: 'expense',
  accommodation: 'expense',
  travel: 'expense',
  other_expense: 'expense',
  tax_withheld: 'info',
} as const satisfies Record<string, 'income' | 'expense' | 'info'>;

export type Category = keyof typeof CATEGORY_DIRECTIONS;
export type Direction = (typeof CATEGORY_DIRECTIONS)[Category];
export const CATEGORIES = Object.keys(CATEGORY_DIRECTIONS) as readonly Category[];

/** Richtung einer Buchung ergibt sich immer aus ihrer Kategorie. */
export function directionOf(category: Category): Direction {
  return CATEGORY_DIRECTIONS[category];
}

/**
 * Standard-Kategorie für den Tagesbetrag je Vergütungsmodell (FA-BUC-01).
 * Bei Provision ist das der Tagesverdienst: der Endbetrag aus Provision und Trinkgeld.
 */
export function defaultDailyCategory(payModel: PayModel): Category {
  return payModel === 'commission' ? 'daily_earnings' : 'wage';
}

export const CERTAINTIES = ['confirmed', 'estimated', 'hypothetical'] as const;
export type Certainty = (typeof CERTAINTIES)[number];

export interface ManualShare {
  readonly shiftId: Id;
  readonly amount: Cent;
}

/** Verteilung einer Sammelbuchung auf mehrere Schichten (Konzept, Regel 8). */
export type Distribution =
  { readonly kind: 'even' } | { readonly kind: 'manual'; readonly shares: readonly ManualShare[] };

/** Rechnung eines Lohns aus Stunden × Stundenlohn (Regel 17); der Betrag bleibt maßgeblich. */
export interface HourlyPay {
  /** Gearbeitete Zeit in ganzen Sekunden. */
  readonly seconds: number;
  /** Stundenlohn in Cent. */
  readonly rate: Cent;
}

export interface Entry extends BaseRecord {
  readonly festId: Id;
  /** Leer = Fest-Ebene, eine = Tagesbuchung, mehrere = Sammelbuchung. */
  readonly shiftIds: readonly Id[];
  readonly category: Category;
  /** Immer positiv; das Vorzeichen ergibt sich aus der Kategorie. */
  readonly amount: Cent;
  readonly certainty: Certainty;
  /** Nur bei Sammelbuchungen gesetzt. */
  readonly distribution: Distribution | null;
  /** Nur bei Buchungen für genau einen Tag, wenn der Betrag aus Stunden × Lohn stammt. */
  readonly hourly: HourlyPay | null;
  readonly note: string | null;
}

/** Nur nicht gelöschte Datensätze. */
export function active<T extends BaseRecord>(records: readonly T[]): T[] {
  return records.filter((record) => record.deletedAt === null);
}
