/** Richtung beim Seitenwechsel (NFA-DES-09): hinein in eine Unterseite oder zurück. */
export type PageMotion = 'forward' | 'back' | null;

interface PageChange {
  readonly from: string;
  readonly to: string;
  /** Ziel ist eine Unterseite (Kopfzeile mit „Zurück“). */
  readonly toSubPage: boolean;
  readonly type: 'PUSH' | 'POP' | 'REPLACE';
  /** Ausgelöst durch „Zurück“ in der Kopfzeile. */
  readonly backPressed: boolean;
}

/**
 * Zurück über die Wischgeste oder die Taste des Geräts bleibt ohne eigene Bewegung: iOS
 * bewegt die Seite dabei schon selbst. Wechsel zwischen den Bereichen sind sofort da.
 */
export function pageMotion({ from, to, toSubPage, type, backPressed }: PageChange): PageMotion {
  if (from === to || type === 'REPLACE') return null;
  if (type === 'POP') return backPressed ? 'back' : null;
  if (!toSubPage) return null;
  // Z. B. nach dem Speichern von der Buchung zu ihrem Fest.
  return from.startsWith(`${to}/`) ? 'back' : 'forward';
}
