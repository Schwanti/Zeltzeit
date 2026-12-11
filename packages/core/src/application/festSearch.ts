/**
 * Suche in der Fest-Liste (FA-FEST-13). Keine Rechenregel, daher nicht in `domain/`.
 *
 * Durchsucht werden Name, Ort, Veranstalter und Jahr, nicht die Notiz. Groß- und
 * Kleinschreibung zählt nicht, Umlaute und ß gelten wie ihre Umschreibung
 * („muenchen“ findet „München“), jedes Wort der Suche muss irgendwo vorkommen.
 */
import type { Fest } from '../domain/model.ts';

export type SearchableFest = Pick<Fest, 'name' | 'location' | 'organizer'>;

export interface FestSearchMatch {
  /**
   * Ort oder Veranstalter, wenn ein Suchwort dort passt; die Liste zeigt ihn an,
   * damit der Treffer nachvollziehbar ist. Passen beide, gilt der Ort.
   */
  readonly hint: string | null;
}

const TRANSCRIPTIONS: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

/** Vereinheitlicht Text für den Vergleich: klein, Umlaute umschrieben, Akzente entfernt. */
function normalize(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüß]/g, (char) => TRANSCRIPTIONS[char] ?? char)
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** Liefert `null`, wenn das Fest nicht zur Suche passt. */
export function matchFestSearch(
  fest: SearchableFest,
  year: number,
  query: string,
): FestSearchMatch | null {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return { hint: null };

  const name = normalize(fest.name);
  const location = normalize(fest.location ?? '');
  const organizer = normalize(fest.organizer ?? '');
  const yearText = String(year);
  const fields = [name, location, organizer, yearText];
  if (!terms.every((term) => fields.some((field) => field.includes(term)))) return null;

  const hits = (field: string) => field !== '' && terms.some((term) => field.includes(term));
  if (hits(location)) return { hint: fest.location };
  if (hits(organizer)) return { hint: fest.organizer };
  return { hint: null };
}
