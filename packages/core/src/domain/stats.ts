/**
 * Kennzahlen für Startseite und Auswertung (Konzept, Abschnitt 5, Regeln 14–16).
 *
 * Wie alle Kennzahlen werden sie aus den Buchungen berechnet und nie gespeichert.
 */
import { isCounted, sharesOf, type DayFigures, type FestFigures } from './calc.ts';
import { divideCents, subtractCents, sumCents, type Cent } from './money.ts';
import { active, directionOf, type Category, type Entry, type Fest, type Shift } from './model.ts';
import { toIsoDate, yearOf, type IsoDate } from './time.ts';

// ---------------------------------------------------------------------------
// Regel 14: zeitliche Zuordnung
// ---------------------------------------------------------------------------

/** Gezählter Betrag mit dem Tag, zu dem er gehört (Regel 14). */
export interface DatedAmount {
  readonly date: IsoDate;
  readonly category: Category;
  readonly amount: Cent;
}

/**
 * Regel 14: Tagesbuchungen gehören zu ihrem Tag, Anteile von Sammelbuchungen zu ihren
 * Tagen, Fest-Posten zum letzten Tag des Festes (ohne Tage: Tag der Anlage).
 * Theoretische Beträge zählen nicht (Regel 1).
 */
export function datedAmounts(
  fest: Fest,
  shifts: readonly Shift[],
  entries: readonly Entry[],
): DatedAmount[] {
  const festShifts = active(shifts).filter((shift) => shift.festId === fest.id);
  const byId = new Map(festShifts.map((shift) => [shift.id, shift]));
  const lastDay =
    festShifts
      .map((shift) => shift.date)
      .sort()
      .at(-1) ?? toIsoDate(new Date(fest.createdAt));

  return active(entries)
    .filter((entry) => entry.festId === fest.id && isCounted(entry))
    .flatMap((entry) =>
      entry.shiftIds.length === 0
        ? [{ date: lastDay, category: entry.category, amount: entry.amount }]
        : sharesOf(entry, byId).flatMap(({ shiftId, amount }) => {
            const shift = byId.get(shiftId);
            return shift ? [{ date: shift.date, category: entry.category, amount }] : [];
          }),
    );
}

/** Netto einer Menge datierter Beträge: Einnahmen − Ausgaben, Info-Posten zählen nie. */
export function netOf(items: readonly DatedAmount[]): Cent {
  const of = (direction: 'income' | 'expense') =>
    sumCents(items.filter((i) => directionOf(i.category) === direction).map((i) => i.amount));
  return subtractCents(of('income'), of('expense'));
}

// ---------------------------------------------------------------------------
// Regel 15: Vorjahresvergleich „bis heute“
// ---------------------------------------------------------------------------

/** Derselbe Kalendertag im Vorjahr; der 29. Februar wird zum 28. Februar. */
export function sameDayPreviousYear(date: IsoDate): IsoDate {
  const previous = String(yearOf(date) - 1).padStart(4, '0');
  const monthDay = date.slice(5) === '02-29' ? '02-28' : date.slice(5);
  return `${previous}-${monthDay}` as IsoDate;
}

export interface YearComparison {
  /** Netto des laufenden Jahres bis heute. */
  readonly current: Cent;
  /** Netto des Vorjahres bis zum selben Kalendertag. */
  readonly previous: Cent;
  readonly difference: Cent;
  /** Veränderung in ganzen Prozent; `null`, wenn das Vorjahr nicht größer als 0 ist. */
  readonly percent: number | null;
}

/**
 * Regel 15. Ergibt `null`, wenn es im Vorjahr gar keine Beträge gibt (z. B. im ersten
 * Jahr mit der App): Dann gibt es nichts Sinnvolles zu vergleichen.
 */
export function compareWithPreviousYear(
  items: readonly DatedAmount[],
  today: IsoDate,
): YearComparison | null {
  const year = yearOf(today);
  if (!items.some((item) => yearOf(item.date) === year - 1)) return null;
  const until = (from: IsoDate, to: IsoDate) =>
    netOf(items.filter((item) => item.date >= from && item.date <= to));
  const current = until(`${String(year)}-01-01` as IsoDate, today);
  const previousEnd = sameDayPreviousYear(today);
  const previous = until(`${previousEnd.slice(0, 4)}-01-01` as IsoDate, previousEnd);
  const difference = subtractCents(current, previous);
  return {
    current,
    previous,
    difference,
    percent: previous > 0 ? Math.round((difference / previous) * 100) : null,
  };
}

/** Netto je Monat eines Jahres nach Regel 14 (Index 0 = Januar). */
export function monthlyNet(items: readonly DatedAmount[], year: number): Cent[] {
  return Array.from({ length: 12 }, (_, index) => {
    const prefix = `${String(year)}-${String(index + 1).padStart(2, '0')}`;
    return netOf(items.filter((item) => item.date.startsWith(prefix)));
  });
}

// ---------------------------------------------------------------------------
// Regel 16: Wochentags-Schnitt; bester Tag
// ---------------------------------------------------------------------------

/** Wochentag eines Datums, 0 = Montag … 6 = Sonntag. */
export function weekdayOf(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

export interface WeekdayAverage {
  /** 0 = Montag … 6 = Sonntag. */
  readonly weekday: number;
  readonly average: Cent;
  /** Anzahl gearbeiteter Tage, aus denen der Schnitt stammt. */
  readonly days: number;
}

/**
 * Regel 16: Ø Tageseinnahmen je Wochentag, nur gearbeitete Tage, ohne Fest-Posten.
 * Wochentage ohne Arbeitstag fehlen in der Liste.
 */
export function weekdayAverages(days: readonly DayFigures[]): WeekdayAverage[] {
  const worked = days.filter((day) => day.status === 'worked');
  return Array.from({ length: 7 }, (_, weekday) => {
    const matching = worked.filter((day) => weekdayOf(day.date) === weekday);
    return matching.length === 0
      ? null
      : {
          weekday,
          average: divideCents(sumCents(matching.map((day) => day.income)), matching.length),
          days: matching.length,
        };
  }).filter((item): item is WeekdayAverage => item !== null);
}

/** Tag mit den höchsten Einnahmen; bei Gleichstand der frühere. `undefined` ohne Einnahmen. */
export function bestDay<T extends Pick<DayFigures, 'date' | 'income' | 'status'>>(
  days: readonly T[],
): T | undefined {
  return days
    .filter((day) => day.status === 'worked' && day.income > 0)
    .reduce<T | undefined>(
      (best, day) =>
        best === undefined ||
        day.income > best.income ||
        (day.income === best.income && day.date < best.date)
          ? day
          : best,
      undefined,
    );
}

/** Fest mit dem höchsten Ø Brutto/Tag; bei Gleichstand das frühere. */
export function bestFest<
  T extends { readonly figures: FestFigures; readonly firstDate: IsoDate | null },
>(items: readonly T[]): T | undefined {
  return items
    .filter((item) => item.figures.grossPerDay !== null && item.figures.grossPerDay > 0)
    .reduce<T | undefined>((best, item) => {
      if (best === undefined) return item;
      const a = item.figures.grossPerDay as Cent;
      const b = best.figures.grossPerDay as Cent;
      // Mit Ø pro Tag hat ein Fest immer einen ersten Tag; `String` spart den Sonderfall.
      return a > b || (a === b && String(item.firstDate) < String(best.firstDate)) ? item : best;
    }, undefined);
}

/** Abzüge je Kategorie, absteigend nach Betrag; Kategorien ohne Abzug fehlen. */
export function deductionsByCategory(
  items: readonly DatedAmount[],
): { category: Category; amount: Cent }[] {
  const sums = new Map<Category, Cent>();
  for (const item of items) {
    if (directionOf(item.category) !== 'expense') continue;
    sums.set(item.category, sumCents([sums.get(item.category) ?? (0 as Cent), item.amount]));
  }
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}
