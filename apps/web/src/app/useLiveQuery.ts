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

/**
 * @param load Abfrage über die Use Cases
 * @param key  Bei Änderung wird neu geladen (z. B. eine Fest-ID)
 */
export function useLiveQuery<T>(load: (useCases: UseCases) => Promise<T>, key = ''): LiveQuery<T> {
  const useCases = useUseCases();
  const [state, setState] = useState<LiveQuery<T>>({ status: 'loading' });
  const runLoad = useEffectEvent(() => load(useCases));

  useEffect(() => {
    let active = true;
    const refresh = () => {
      runLoad().then(
        (data) => {
          if (active) setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (active) setState({ status: 'error', error });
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
