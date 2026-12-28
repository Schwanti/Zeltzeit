import { NavigationType, useLocation, useNavigationType } from 'react-router';

/** Was gerade gespeichert wurde; reist beim Wechsel zu „Heute“ mit. */
export interface SavedState {
  readonly saved: 'income' | 'expense' | 'info';
}

/**
 * Art der gerade gespeicherten Buchung, damit die geänderte Summe kurz hervortritt
 * (NFA-DES-09). Beim Zurückkommen oder Neuladen nicht noch einmal.
 */
export function useJustSaved(): SavedState['saved'] | null {
  const state = useLocation().state as Partial<SavedState> | null;
  const type = useNavigationType();
  return type === NavigationType.Push ? (state?.saved ?? null) : null;
}
