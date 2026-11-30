/**
 * Kurze Rückmeldungen mit optionaler Aktion, z. B. „Buchung gelöscht · Rückgängig“
 * (FA-BUC-08: 5 Sekunden). Liegt im Grundlayout und überlebt Seitenwechsel.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import styles from './Toast.module.css';

export const TOAST_DURATION_MS = 5000;

export interface ToastMessage {
  readonly text: string;
  readonly action?: { readonly label: string; readonly onSelect: () => void };
}

const ToastContext = createContext<(toast: ToastMessage) => void>(() => undefined);

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toast, setToast] = useState<(ToastMessage & { readonly id: number }) | null>(null);

  const show = useCallback((message: ToastMessage) => {
    setToast({ ...message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, TOAST_DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext value={value}>
      {children}
      <div className={styles['region']} role="status" aria-live="polite">
        {toast ? (
          <div key={toast.id} className={styles['toast']}>
            <span>{toast.text}</span>
            {toast.action ? (
              <button
                type="button"
                className={styles['action']}
                onClick={() => {
                  toast.action?.onSelect();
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
