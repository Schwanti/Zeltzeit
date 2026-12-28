/** Bewegung beim Seitenwechsel (NFA-DES-09): hinein, zurück oder in einen anderen Bereich. */
export type PageMotion = 'forward' | 'back' | 'area' | null;

interface PageChange {
  readonly from: string;
  readonly to: string;
  /** Unterseite: Kopfzeile mit „Zurück“. */
  readonly fromSubPage: boolean;
  readonly toSubPage: boolean;
  readonly type: 'PUSH' | 'POP' | 'REPLACE';
  /** Ausgelöst durch „Zurück“ in der Kopfzeile. */
  readonly backPressed: boolean;
  /** Ausgelöst durch die Navigation unten. */
  readonly areaPressed: boolean;
}

/** Zustand, den die Navigation unten mitgibt, damit sie von „Speichern“ unterscheidbar ist. */
export const AREA_STATE = { area: true } as const;

export function isAreaState(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'area' in state;
}

/**
 * Zurück über die Taste oder Geste des Geräts bleibt ohne eigene Bewegung: Die Seite bewegt
 * dann das System oder schon der Finger (swipeBack.ts).
 */
export function pageMotion(change: PageChange): PageMotion {
  const { from, to, type } = change;
  if (from === to || type === 'REPLACE') return null;
  if (type === 'POP') return change.backPressed ? 'back' : null;
  if (change.areaPressed) return 'area';
  // Z. B. nach dem Speichern von „Eintragen“ zu „Heute“.
  if (!change.toSubPage) return change.fromSubPage ? 'back' : 'area';
  // Z. B. nach dem Speichern von der Buchung zu ihrem Fest.
  return from.startsWith(`${to}/`) ? 'back' : 'forward';
}
