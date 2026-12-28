import type { MessageKey } from '../i18n/index.ts';

/** Zusatzangaben je Route: Titel in der Kopfzeile. */
export interface RouteHandle {
  readonly titleKey: MessageKey;
  /** Unterseite: Kopfzeile zeigt „Zurück“. */
  readonly back?: boolean;
}

export function isRouteHandle(handle: unknown): handle is RouteHandle {
  return typeof handle === 'object' && handle !== null && 'titleKey' in handle;
}
