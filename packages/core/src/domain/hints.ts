/**
 * Hinweise beim Erfassen (Konzept, Abschnitt 5): Vorschlag „Fest beenden“ (Regel 21),
 * Hinweis bei ungewöhnlichen Beträgen (Regel 22) und neues Fest nach Vorlage (Regel 23).
 * Hinweise blockieren nie, sie fragen nur nach.
 */
import { calculateFest } from './calc.ts';
import {
  active,
  directionOf,
  type Category,
  type Entry,
  type Fest,
  type FestStatus,
  type Id,
  type Shift,
} from './model.ts';
import type { Cent } from './money.ts';
import { daysBetween, workdayOf, type IsoDate } from './time.ts';

// ---------------------------------------------------------------------------
// Regel 21: Vorschlag „Fest beenden“
// ---------------------------------------------------------------------------

/** So viele Tage ohne Aktivität sind noch kein Grund für den Vorschlag. */
export const IDLE_DAYS = 3;

/** Das Spätere von letztem Tag und Arbeitstag der zuletzt angelegten Buchung (oder Anlage). */
export function lastActivity(
  fest: Fest,
  shifts: readonly Shift[],
  entries: readonly Entry[],
): IsoDate {
  const created = active(entries)
    .map((entry) => entry.createdAt)
    .reduce((latest, at) => (at > latest ? at : latest), fest.createdAt);
  return active(shifts)
    .map((shift) => shift.date)
    .reduce((latest, date) => (date > latest ? date : latest), workdayOf(new Date(created)));
}

export interface EndSuggestionInput {
  readonly status: FestStatus;
  readonly lastActivity: IsoDate;
  readonly today: IsoDate;
  /** Letzte Aktivität zum Zeitpunkt von „Läuft noch“; `null`, wenn nie ausgeblendet. */
  readonly dismissed: IsoDate | null;
}

/** Tage seit der letzten Aktivität, wenn „Fest beenden“ vorgeschlagen wird, sonst `null`. */
export function endSuggestion(input: EndSuggestionInput): number | null {
  if (input.status !== 'running') return null;
  if (input.dismissed !== null && input.lastActivity <= input.dismissed) return null;
  const idle = daysBetween(input.lastActivity, input.today);
  return idle > IDLE_DAYS ? idle : null;
}

// ---------------------------------------------------------------------------
// Regel 22: ungewöhnliche Beträge
// ---------------------------------------------------------------------------

/** Ab so vielen Arbeitstagen ist der Schnitt aussagekräftig. */
export const MIN_WORKDAYS_FOR_AVERAGE = 3;
/** Ein Betrag über diesem Vielfachen des Ø Brutto/Tag gilt als hoch. */
export const HIGH_AMOUNT_FACTOR = 3;

export type EntryHint =
  { readonly kind: 'high'; readonly average: Cent } | { readonly kind: 'duplicate' };

export interface EntryCandidate {
  readonly date: IsoDate;
  readonly category: Category;
  readonly amount: Cent;
  /** Beim Bearbeiten die Buchung selbst; sie zählt weder im Schnitt noch als Doppel. */
  readonly entryId?: Id | null;
}

/** Hinweise zu einer Buchung für genau einen Tag; leer, wenn nichts auffällt. */
export function entryHints(
  fest: Fest,
  shifts: readonly Shift[],
  entries: readonly Entry[],
  candidate: EntryCandidate,
): EntryHint[] {
  const others = active(entries).filter((entry) => entry.id !== candidate.entryId);
  const hints: EntryHint[] = [];

  const figures = calculateFest(fest, shifts, others);
  const average = figures.grossPerDay;
  if (
    directionOf(candidate.category) === 'income' &&
    figures.workdays >= MIN_WORKDAYS_FOR_AVERAGE &&
    average !== null &&
    // Ganze Cent mal kleine Ganzzahl: exakt, ohne Rundung (ADR 0002).
    candidate.amount > average * HIGH_AMOUNT_FACTOR
  ) {
    hints.push({ kind: 'high', average });
  }

  const shift = active(shifts).find((item) => item.date === candidate.date);
  const duplicate =
    shift !== undefined &&
    others.some(
      (entry) =>
        entry.shiftIds.length === 1 &&
        entry.shiftIds[0] === shift.id &&
        entry.category === candidate.category &&
        entry.amount === candidate.amount,
    );
  if (duplicate) hints.push({ kind: 'duplicate' });
  return hints;
}

// ---------------------------------------------------------------------------
// Regel 23: neues Fest nach Vorlage
// ---------------------------------------------------------------------------

export type FestTemplate = Pick<
  Fest,
  'name' | 'kind' | 'payModel' | 'hourlyRate' | 'location' | 'organizer'
>;

const YEAR = /(?<![\p{L}\p{N}])(?:19|20)\d{2}(?![\p{L}\p{N}])/gu;

/** Stammdaten eines Festes für ein neues; eine Jahreszahl im Namen wird das aktuelle Jahr. */
export function festTemplate(fest: Fest, currentYear: number): FestTemplate {
  return {
    name: fest.name.replace(YEAR, String(currentYear)),
    kind: fest.kind,
    payModel: fest.payModel,
    hourlyRate: fest.hourlyRate,
    location: fest.location,
    organizer: fest.organizer,
  };
}
