/**
 * Vergleiche für die Auswertung (Konzept, Abschnitt 5, Regeln 18–20; FA-AUS-06 bis -08).
 *
 * Wie alle Kennzahlen werden sie aus den Buchungen berechnet und nie gespeichert.
 */
import { isCounted, type FestFigures } from './calc.ts';
import { divideCents, subtractCents, sumCents, type Cent } from './money.ts';
import { active, directionOf, type Category, type Entry, type Fest } from './model.ts';
import type { IsoDate } from './time.ts';

// ---------------------------------------------------------------------------
// Veränderung in Euro und Prozent (Regeln 15, 18, 19)
// ---------------------------------------------------------------------------

export interface Change {
  readonly difference: Cent;
  /** Veränderung in ganzen Prozent; `null`, wenn der vorige Wert nicht größer als 0 ist. */
  readonly percent: number | null;
}

export function changeOf(current: Cent, previous: Cent): Change {
  const difference = subtractCents(current, previous);
  return {
    difference,
    percent: previous > 0 ? Math.round((difference / previous) * 100) : null,
  };
}

// ---------------------------------------------------------------------------
// Regel 18: gleiche Feste über die Jahre
// ---------------------------------------------------------------------------

/**
 * Vereinheitlicht Text für Vergleiche: klein, Umlaute und ß umschrieben, Akzente entfernt,
 * Leerzeichen am Rand weg und mehrfache zu einem. Auch die Suche nutzt diese Schreibweise.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Schlüssel, unter dem Feste als dasselbe Fest gelten (Regel 18). */
export const festNameKey = (name: string): string => normalizeText(name);

/** Was ein Fest für den Vergleich mitbringen muss. */
export interface ComparableFest {
  readonly fest: Pick<Fest, 'name'>;
  readonly year: number;
  readonly firstDate: IsoDate | null;
  readonly figures: Pick<FestFigures, 'grossPerDay'>;
}

export interface ComparedFest<T> {
  readonly item: T;
  /** Ø Brutto/Tag gegenüber dem vorigen Fest gleichen Namens; `null` beim ersten oder ohne Ø. */
  readonly change: Change | null;
}

export interface FestComparison<T> {
  readonly key: string;
  /** Feste gleichen Namens, nach dem ersten Tag (ohne Tage: am Ende ihres Jahres). */
  readonly fests: ComparedFest<T>[];
}

/** Sortierschlüssel: erster Tag, ohne Tage das Ende des Jahres (nach Regel 10). */
const orderOf = (item: ComparableFest) => item.firstDate ?? `${String(item.year)}-12-31~`;

/**
 * Regel 18: Feste gleichen Namens aus mindestens zwei verschiedenen Jahren, Gruppen nach
 * Namen sortiert.
 */
export function festComparisons<T extends ComparableFest>(
  items: readonly T[],
): FestComparison<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = festNameKey(item.fest.name);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .filter(([, group]) => new Set(group.map((item) => item.year)).size >= 2)
    .sort(([a], [b]) => a.localeCompare(b, 'de'))
    .map(([key, group]) => {
      const sorted = [...group].sort((a, b) => orderOf(a).localeCompare(orderOf(b)));
      return {
        key,
        fests: sorted.map((item, index) => {
          const current = item.figures.grossPerDay;
          const previous = index > 0 ? sorted[index - 1]?.figures.grossPerDay : null;
          return {
            item,
            change:
              current === null || previous === null || previous === undefined
                ? null
                : changeOf(current, previous),
          };
        }),
      };
    });
}

// ---------------------------------------------------------------------------
// Regel 19: ganzes Jahr gegen Vorjahr
// ---------------------------------------------------------------------------

export interface YearFigures {
  readonly net: Cent;
  readonly gross: Cent;
  readonly workdays: number;
}

export interface YearFiguresWithAverage extends YearFigures {
  /** Netto ÷ Arbeitstage; `null` ohne Arbeitstage. */
  readonly netPerDay: Cent | null;
}

export interface FullYearComparison extends Change {
  readonly current: YearFiguresWithAverage;
  readonly previous: YearFiguresWithAverage;
}

const withAverage = (figures: YearFigures): YearFiguresWithAverage => ({
  ...figures,
  netPerDay: figures.workdays > 0 ? divideCents(figures.net, figures.workdays) : null,
});

/** Regel 19 für abgeschlossene Jahre: Netto, Brutto, Arbeitstage und Ø Netto/Tag. */
export function compareFullYears(current: YearFigures, previous: YearFigures): FullYearComparison {
  return {
    current: withAverage(current),
    previous: withAverage(previous),
    ...changeOf(current.net, previous.net),
  };
}

// ---------------------------------------------------------------------------
// Regel 20: Kategorien im Jahr
// ---------------------------------------------------------------------------

export interface CategoryTotal {
  readonly category: Category;
  readonly amount: Cent;
  readonly hasEstimates: boolean;
}

export interface CategoryTotals {
  /** Einnahmen je Kategorie, absteigend; zusammen das Brutto. */
  readonly income: CategoryTotal[];
  /** Ausgaben je Kategorie, absteigend; zusammen die Abzüge. */
  readonly expense: CategoryTotal[];
  /** Einbehaltene Steuer, nur zur Info (Regel 12); `null` ohne solche Buchungen. */
  readonly withheldTax: CategoryTotal | null;
}

/**
 * Regel 20: gezählte Buchungen je Kategorie. Sammelbuchungen zählen einmal voll, Fest-Posten
 * mit. Übergeben werden die Buchungen der Feste eines Jahres.
 */
export function categoryTotals(entries: readonly Entry[]): CategoryTotals {
  const sums = new Map<Category, CategoryTotal>();
  for (const entry of active(entries).filter(isCounted)) {
    const before = sums.get(entry.category);
    sums.set(entry.category, {
      category: entry.category,
      amount: sumCents([before?.amount ?? (0 as Cent), entry.amount]),
      hasEstimates: (before?.hasEstimates ?? false) || entry.certainty === 'estimated',
    });
  }
  const all = [...sums.values()].sort(
    (a, b) => b.amount - a.amount || a.category.localeCompare(b.category),
  );
  return {
    income: all.filter((total) => directionOf(total.category) === 'income'),
    expense: all.filter((total) => directionOf(total.category) === 'expense'),
    withheldTax: all.find((total) => directionOf(total.category) === 'info') ?? null,
  };
}
