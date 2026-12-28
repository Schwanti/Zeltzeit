/**
 * Kurze Rückmeldungen mit optionaler Aktion, z. B. „Buchung gelöscht · Rückgängig“
 * (FA-BUC-08: 5 Sekunden). Liegt im Grundlayout und überlebt Seitenwechsel.
 * Solange die Meldung den Fokus hat oder der Zeiger darauf liegt, läuft die Zeit nicht
 * (WCAG 2.2.1); danach beginnen die 5 Sekunden neu.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { afterAnimations } from '../ui/afterAnimations.ts';
import styles from './Toast.module.css';

export const TOAST_DURATION_MS = 5000;

export interface ToastMessage {
  readonly text: string;
  readonly action?: { readonly label: string; readonly onSelect: () => void };
}

const ToastContext = createContext<(toast: ToastMessage) => void>(() => undefined);

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toast, setToast] = useState<(ToastMessage & { readonly id: number }) | null>(null);
  const [paused, setPaused] = useState(false);

  const show = useCallback((message: ToastMessage) => {
    setPaused(false);
    setToast({ ...message, id: Date.now() });
  }, []);

  const toastRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast || paused) return;
    const timer = setTimeout(() => {
      const element = toastRef.current;
      if (!element) return;
      element.dataset['closing'] = 'true';
      afterAnimations(element, () => {
        // Eine neue Meldung, die inzwischen erschienen ist, bleibt stehen.
        setToast((current) => (current === toast ? null : current));
      });
    }, TOAST_DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast, paused]);

  // Fokus und Zeiger halten die Zeit an. Native Ereignisse, weil die Meldung selbst
  // kein Bedienelement ist; bedienbar ist nur die Aktion darin.
  const toastId = toast?.id;
  useEffect(() => {
    const element = toastRef.current;
    if (toastId === undefined || !element) return;
    const pause = () => {
      setPaused(true);
    };
    const resume = () => {
      setPaused(false);
    };
    const events = [
      ['focusin', pause],
      ['focusout', resume],
      ['pointerenter', pause],
      ['pointerleave', resume],
    ] as const;
    for (const [type, handler] of events) element.addEventListener(type, handler);
    return () => {
      for (const [type, handler] of events) element.removeEventListener(type, handler);
    };
  }, [toastId]);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext value={value}>
      {children}
      <div className={styles['region']} role="status" aria-live="polite">
        {toast ? (
          <div key={toast.id} ref={toastRef} className={styles['toast']}>
            <span>{toast.text}</span>
            {toast.action ? (
              <button
                type="button"
                className={styles['action']}
                onClick={() => {
                  toast.action?.onSelect();
                  setPaused(false);
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToastContext>
  );
}

/** Zeigt eine Rückmeldung an; eine neue ersetzt die vorige. */
export function useToast(): (toast: ToastMessage) => void {
  return useContext(ToastContext);
}
