/**
 * Lädt Daten über einen Use Case und lädt automatisch neu, sobald sich Feste,
 * Schichten oder Buchungen ändern (Abo-Funktion der Ports, NFA-ERW-05).
 */
import { useEffect, useEffectEvent, useState } from 'react';
import type { UseCases } from '@zeltzeit/core';
import { useUseCases } from './UseCasesContext.tsx';

export type LiveQuery<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly error: unknown };

export interface CacheOptions<T> {
  /**
   * Name, unter dem das Ergebnis für das nächste Öffnen gemerkt wird. Je Abfrage eindeutig,
   * mit `key`, wenn das Ergebnis davon abhängt.
   */
  readonly cacheAs: string;
  /** Zweiter Name, unter dem dasselbe Ergebnis gilt. */
  readonly alsoAs?: (data: T) => string | null;
}

/**
 * Zuletzt geladene Ergebnisse (NFA-BED-09), nur im Arbeitsspeicher. Sie hängen an den Use
 * Cases und damit am angemeldeten Konto: Nach einem Kontowechsel sind sie nicht erreichbar.
 */
const caches = new WeakMap<UseCases, Map<string, unknown>>();

function cacheFor(useCases: UseCases): Map<string, unknown> {
  let cache = caches.get(useCases);
  if (!cache) {
    cache = new Map();
    caches.set(useCases, cache);
  }
  return cache;
}

/**
 * @param load  Abfrage über die Use Cases
 * @param key   Bei Änderung wird neu geladen (z. B. eine Fest-ID)
 * @param cache Zeigt beim Öffnen sofort das letzte Ergebnis und aktualisiert es dann. Nur für
 *              Anzeigen: Formulare übernehmen die Daten beim ersten Zeichnen in ihre Felder
 *              und dürfen deshalb nie mit einem alten Stand starten.
 */
export function useLiveQuery<T>(
  load: (useCases: UseCases) => Promise<T>,
  key = '',
  cache?: CacheOptions<T>,
): LiveQuery<T> {
  const useCases = useUseCases();
  const [state, setState] = useState<LiveQuery<T>>(() => {
    const results = cacheFor(useCases);
    return cache && results.has(cache.cacheAs)
      ? { status: 'ready', data: results.get(cache.cacheAs) as T }
      : { status: 'loading' };
  });
  const runLoad = useEffectEvent(() => load(useCases));
  const remember = useEffectEvent((data: T) => {
    if (!cache) return;
    const results = cacheFor(useCases);
    results.set(cache.cacheAs, data);
    const alias = cache.alsoAs?.(data);
    if (alias) results.set(alias, data);
  });
  const forget = useEffectEvent(() => {
    if (cache) cacheFor(useCases).delete(cache.cacheAs);
  });

  useEffect(() => {
    let active = true;
    const refresh = () => {
      runLoad().then(
        (data) => {
          if (!active) return;
          remember(data);
          setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (!active) return;
          forget();
          setState({ status: 'error', error });
        },
      );
    };
    refresh();
    const unsubscribe = useCases.subscribe(refresh);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [useCases, key]);

  return state;
}
