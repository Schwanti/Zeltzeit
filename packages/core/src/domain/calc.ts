/**
 * Verbindliche Rechenregeln (Konzept, Abschnitt 5, Regeln 1–13).
 *
 * Alle Kennzahlen werden immer aus den Buchungen berechnet und nie gespeichert (NFA-ZUV-05).
 * Gelöschte Datensätze (Soft Delete) werden ignoriert.
 */
import { divideCents, prorateHourly, sumCents, subtractCents, cent, type Cent } from './money.ts';
import {
  active,
  directionOf,
  usesHourlyRate,
  type Entry,
  type Fest,
  type Id,
  type Shift,
} from './model.ts';
import { shiftMinutes, toIsoDate, yearOf, type IsoDate } from './time.ts';

// ---------------------------------------------------------------------------
// Regel 1: Welche Buchungen zählen
// ---------------------------------------------------------------------------

/** Bestätigte und geschätzte Buchungen zählen, theoretische nie (Regel 1). */
export function isCounted(entry: Entry): boolean {
  return entry.certainty !== 'hypothetical';
}

// ---------------------------------------------------------------------------
// Regel 8: Sammelbuchungen verteilen
// ---------------------------------------------------------------------------

/**
 * Verteilt einen Betrag gleichmäßig auf `parts` Anteile. Rest-Cents gehen nacheinander
 * an die ersten Anteile, kein Anteil weicht mehr als 1 Cent vom anderen ab.
 * Beispiel: 500,01 € auf 2 Tage = 250,01 € + 250,00 €.
 */
export function distributeEvenly(total: Cent, parts: number): Cent[] {
  if (!Number.isInteger(parts) || parts < 1) {
    throw new RangeError(`Anzahl der Anteile muss eine positive Ganzzahl sein: ${String(parts)}`);
  }
  if (total < 0) throw new RangeError('Nur positive Beträge können verteilt werden');
  return Array.from({ length: parts }, (_, index) => evenShare(total, parts, index));
}

/**
 * Anteil Nummer `index` (ab 0) bei gleichmäßiger Verteilung.
 * Erwartet bereits geprüfte Werte: `parts` ≥ 1 und `total` ≥ 0.
 */
function evenShare(total: Cent, parts: number, index: number): Cent {
  const base = Math.floor(total / parts);
  const rest = total - base * parts;
  return cent(base + (index < rest ? 1 : 0));
}

/** Prüft, ob manuelle Anteile genau die Schichten der Buchung abdecken und den Betrag ergeben. */
export function isValidManualDistribution(
  entry: Pick<Entry, 'shiftIds' | 'amount' | 'distribution'>,
): boolean {
  const { distribution } = entry;
  if (distribution?.kind !== 'manual') return false;
  const shareIds = distribution.shares.map((share) => share.shiftId);
  const sameShifts =
    shareIds.length === entry.shiftIds.length &&
    new Set(shareIds).size === shareIds.length &&
    shareIds.every((id) => entry.shiftIds.includes(id));
  const total = sumCents(distribution.shares.map((share) => share.amount));
  return sameShifts && total === entry.amount && distribution.shares.every((s) => s.amount >= 0);
}

/**
 * Anteil einer Buchung pro Schicht. Fest-Ebene ergibt eine leere Liste.
 * Bei gleichmäßiger Verteilung bekommen die zeitlich ersten Schichten die Rest-Cents.
 */
export function sharesOf(
  entry: Entry,
  shiftsById: ReadonlyMap<Id, Shift>,
): { shiftId: Id; amount: Cent }[] {
  const { shiftIds, distribution } = entry;
  if (distribution?.kind === 'manual') {
    return distribution.shares.map(({ shiftId, amount }) => ({ shiftId, amount }));
  }
  const ordered = [...shiftIds].sort((a, b) => {
    const dateA = shiftsById.get(a)?.date ?? '';
    const dateB = shiftsById.get(b)?.date ?? '';
    return dateA === dateB ? a.localeCompare(b) : dateA.localeCompare(dateB);
  });
  return ordered.map((shiftId, index) => ({
    shiftId,
    amount: evenShare(entry.amount, ordered.length, index),
  }));
}

// ---------------------------------------------------------------------------
// Tageswerte
// ---------------------------------------------------------------------------

export interface DayEntryShare {
  readonly entryId: Id;
  readonly category: Entry['category'];
  readonly certainty: Entry['certainty'];
  readonly amount: Cent;
  /** Teil einer Sammelbuchung über mehrere Schichten. */
  readonly isShared: boolean;
  /** Rechnung Stunden × Lohn, nur zur Anzeige (Regel 17). */
  readonly hourly: Entry['hourly'];
  readonly note: string | null;
}

export interface DayFigures {
  readonly shiftId: Id;
  readonly date: IsoDate;
  readonly status: Shift['status'];
  /** Angaben zur Schicht, nur zur Anzeige (FA-SCH-04, FA-SCH-06). */
  readonly start: Shift['start'];
  readonly end: Shift['end'];
  readonly role: Shift['role'];
  readonly roleNote: Shift['roleNote'];
  /** Gezählte Einnahmen des Tages (inkl. Anteile aus Sammelbuchungen). */
  readonly income: Cent;
  /** Gezählte Ausgaben des Tages. */
  readonly expense: Cent;
  readonly hasEstimates: boolean;
  /** Alle Buchungsanteile des Tages, auch theoretische (zur Anzeige). */
  readonly entries: readonly DayEntryShare[];
}

/** Tageswerte eines Festes, nach Datum sortiert. */
export function dailyFigures(
  fest: Fest,
  shifts: readonly Shift[],
  entries: readonly Entry[],
): DayFigures[] {
  const festShifts = active(shifts).filter((shift) => shift.festId === fest.id);
  const shiftsById = new Map(festShifts.map((shift) => [shift.id, shift]));

  const allShares = active(entries)
    .filter((entry) => entry.festId === fest.id)
    .flatMap((entry) =>
      sharesOf(entry, shiftsById).map(({ shiftId, amount }) => ({
        shiftId,
        share: {
          entryId: entry.id,
          category: entry.category,
          certainty: entry.certainty,
          amount,
          isShared: entry.shiftIds.length > 1,
          hourly: entry.hourly,
          note: entry.note,
        },
      })),
    );

  return festShifts
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((shift) => {
      const dayEntries = allShares.filter((s) => s.shiftId === shift.id).map((s) => s.share);
      const counted = dayEntries.filter((share) => share.certainty !== 'hypothetical');
      const of = (direction: 'income' | 'expense') =>
        sumCents(counted.filter((s) => directionOf(s.category) === direction).map((s) => s.amount));
      return {
        shiftId: shift.id,
        date: shift.date,
        status: shift.status,
        start: shift.start,
        end: shift.end,
        role: shift.role,
        roleNote: shift.roleNote,
        income: of('income'),
        expense: of('expense'),
        hasEstimates: counted.some(
          (s) => s.certainty === 'estimated' && directionOf(s.category) !== 'info',
        ),
        entries: dayEntries,
      };
    });
}

// ---------------------------------------------------------------------------
// Fest-Kennzahlen (Regeln 2–9, 12, 13)
// ---------------------------------------------------------------------------

export interface FestFigures {
  /** Regel 2/13: alles Erhaltene vor eigenen Ausgaben. */
  readonly gross: Cent;
  /** Regel 3: eigene Ausgaben. */
  readonly deductions: Cent;
  /** Regel 4: Brutto − Abzüge. */
  readonly net: Cent;
  /** Regel 12: einbehaltene Steuer, nur zur Info, in keiner Summe enthalten. */
  readonly withheldTax: Cent;
  /** Regel 5: Schichten mit Status „gearbeitet“. */
  readonly workdays: number;
  /** Regel 6: Ø pro Arbeitstag; `null` ohne Arbeitstage. */
  readonly grossPerDay: Cent | null;
  readonly netPerDay: Cent | null;
  /** Regel 7: Summe der Arbeitsminuten; `null`, wenn nicht alle Schichten Uhrzeiten haben. */
  readonly workedMinutes: number | null;
  readonly grossPerHour: Cent | null;
  readonly netPerHour: Cent | null;
  /** Regel 1: Summen enthalten geschätzte Beträge. */
  readonly hasEstimates: boolean;
  /** Regel 9: Soll bei Stundenlohn; `null`, wenn nicht berechenbar. */
  readonly expected: Cent | null;
  /** Regel 9: Ist = gezählte Lohn-Buchungen. */
  readonly actual: Cent;
  /** Regel 9: Ist − Soll; `null` ohne Soll. */
  readonly expectedDifference: Cent | null;
}

export function calculateFest(
  fest: Fest,
  shifts: readonly Shift[],
  entries: readonly Entry[],
): FestFigures {
  const counted = active(entries).filter((e) => e.festId === fest.id && isCounted(e));
  const sumOf = (direction: 'income' | 'expense' | 'info') =>
    sumCents(counted.filter((e) => directionOf(e.category) === direction).map((e) => e.amount));

  const gross = sumOf('income');
  const deductions = sumOf('expense');
  const net = subtractCents(gross, deductions);

  const worked = active(shifts).filter((s) => s.festId === fest.id && s.status === 'worked');
  const workdays = worked.length;

  const minutesPerShift = worked
    .map((s) => (s.start !== null && s.end !== null ? shiftMinutes(s.date, s.start, s.end) : null))
    .filter((minutes): minutes is number => minutes !== null);
  // Regel 7: nur wenn für alle gearbeiteten Schichten Uhrzeiten vorliegen.
  const allTimed = workdays > 0 && minutesPerShift.length === workdays;
  const workedMinutes = allTimed ? minutesPerShift.reduce((sum, m) => sum + m, 0) : null;

  const perHour = (amount: Cent) =>
    workedMinutes === null ? null : divideCents(cent(amount * 60), workedMinutes);

  const rate = fest.hourlyRate;
  const usesRate = usesHourlyRate(fest.payModel);
  const expected =
    usesRate && rate !== null && allTimed
      ? sumCents(minutesPerShift.map((m) => prorateHourly(rate, m)))
      : null;
  const actual = sumCents(counted.filter((e) => e.category === 'wage').map((e) => e.amount));

  return {
    gross,
    deductions,
    net,
    withheldTax: sumOf('info'),
    workdays,
    grossPerDay: workdays > 0 ? divideCents(gross, workdays) : null,
    netPerDay: workdays > 0 ? divideCents(net, workdays) : null,
    workedMinutes,
    grossPerHour: perHour(gross),
    netPerHour: perHour(net),
    hasEstimates: counted.some(
      (e) => e.certainty === 'estimated' && directionOf(e.category) !== 'info',
    ),
    expected,
    actual,
    expectedDifference: expected === null ? null : subtractCents(actual, expected),
  };
}

// ---------------------------------------------------------------------------
// Regel 10 und 11: Jahre
// ---------------------------------------------------------------------------

/** Regel 10: Jahr der ersten Schicht, ohne Schichten das Jahr der Anlage. */
export function festYear(fest: Fest, shifts: readonly Shift[]): number {
  const dates = active(shifts)
    .filter((shift) => shift.festId === fest.id)
    .map((shift) => shift.date)
    .sort();
  const first = dates[0];
  return first === undefined ? yearOf(toIsoDate(new Date(fest.createdAt))) : yearOf(first);
}

export interface PeriodSummary {
  readonly gross: Cent;
  readonly deductions: Cent;
  readonly net: Cent;
  readonly festCount: number;
  readonly hasEstimates: boolean;
}

export interface YearSummary extends PeriodSummary {
  readonly year: number;
}

function summarize(items: readonly FestFigures[]): PeriodSummary {
  return {
    gross: sumCents(items.map((f) => f.gross)),
    deductions: sumCents(items.map((f) => f.deductions)),
    net: sumCents(items.map((f) => f.net)),
    festCount: items.length,
    hasEstimates: items.some((f) => f.hasEstimates),
  };
}

/**
 * Regel 11: Jahres- und Gesamtsummen sind Summen der Fest-Kennzahlen.
 * Es gibt keine zweite Rechenart. Jahre absteigend sortiert.
 */
export function summarizeYears(items: readonly { year: number; figures: FestFigures }[]): {
  years: YearSummary[];
  total: PeriodSummary;
} {
  const byYear = new Map<number, FestFigures[]>();
  for (const { year, figures } of items) {
    byYear.set(year, [...(byYear.get(year) ?? []), figures]);
  }
  const years = [...byYear.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, figures]) => ({ year, ...summarize(figures) }));
  return { years, total: summarize(items.map((item) => item.figures)) };
}
