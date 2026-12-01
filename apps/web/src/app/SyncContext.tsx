/**
 * Steuerung des Abgleichs in der App (ADR 0011, FA-SYN-01 bis -03).
 *
 * Abgeglichen wird nach der Anmeldung, wenn das Netz zurückkommt, wenn die App wieder
 * sichtbar wird, kurz nach jeder lokalen Änderung und alle paar Minuten. Der Status ist
 * für Anzeige und Abmelden-Rückfrage verfügbar.
 */
import type { Sync, UseCases } from '@zeltzeit/core';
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

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  readonly state: SyncState;
  /** Lokale Änderungen, die noch nicht auf dem Server sind. */
  readonly pending: number;
  readonly lastSyncedAt: Date | null;
}

export interface SyncContextValue {
  readonly status: SyncStatus;
  readonly runNow: () => Promise<void>;
}

/** Nach einer lokalen Änderung so lange warten, damit mehrere Eingaben gebündelt werden. */
export const SYNC_DEBOUNCE_MS = 3_000;
/** Abgleich, solange die App offen ist. */
export const SYNC_INTERVAL_MS = 5 * 60_000;

const SyncContext = createContext<SyncContextValue | null>(null);

const browserOnline = () => navigator.onLine;

/** `null` ohne Server (lokaler Modus) oder in einzelnen Komponententests. */
export function useSync(): SyncContextValue | null {
  return useContext(SyncContext);
}

interface SyncProviderProps {
  readonly sync: Sync;
  readonly useCases: UseCases;
  readonly children: ReactNode;
  /** Für Tests austauschbar. */
  readonly isOnline?: () => boolean;
  /**
   * Läuft nach jedem erfolgreichen Abgleich, z. B. die automatische Sicherung (ADR 0013).
   * Fehler ändern den Status des Abgleichs nicht; der nächste Durchgang versucht es neu.
   */
  readonly afterSync?: (() => Promise<unknown>) | undefined;
}

export function SyncProvider({
  sync,
  useCases,
  children,
  isOnline = browserOnline,
  afterSync,
}: SyncProviderProps) {
  const [status, setStatus] = useState<SyncStatus>({
    state: 'idle',
    pending: 0,
    lastSyncedAt: null,
  });
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const refreshPending = useCallback(async () => {
    const pending = await sync.pendingCount();
    setStatus((current) => ({ ...current, pending }));
  }, [sync]);

  const runNow = useCallback(async () => {
    clearTimeout(timer.current);
    if (!isOnline()) {
      setStatus((current) => ({ ...current, state: 'offline' }));
      await refreshPending();
      return;
    }
    running.current = true;
    setStatus((current) => ({ ...current, state: 'syncing' }));
    try {
      await sync.run();
      // Erst danach gilt der Durchgang als fertig, damit Anzeigen wie die Liste der
      // Sicherungen den neuen Stand sehen. Ein Fehler hier ist kein Fehler des Abgleichs.
      await afterSync?.().catch(() => undefined);
      setStatus((current) => ({ ...current, state: 'idle', lastSyncedAt: new Date() }));
    } catch {
      setStatus((current) => ({ ...current, state: isOnline() ? 'error' : 'offline' }));
    } finally {
      running.current = false;
      await refreshPending();
    }
  }, [sync, refreshPending, isOnline, afterSync]);

  useEffect(() => {
    const run = () => void runNow();
    // Erster Abgleich direkt nach der Anmeldung, außerhalb des Renderns.
    const first = setTimeout(run, 0);
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    const interval = setInterval(run, SYNC_INTERVAL_MS);
    // Lokale Änderungen: Zähler sofort aktualisieren, Abgleich kurz danach. Änderungen
    // durch den Abgleich selbst lösen keinen neuen Abgleich aus.
    const unsubscribe = useCases.subscribe(() => {
      if (running.current) return;
      void refreshPending();
      clearTimeout(timer.current);
      timer.current = setTimeout(run, SYNC_DEBOUNCE_MS);
    });
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(interval);
      clearTimeout(first);
      clearTimeout(timer.current);
      unsubscribe();
    };
  }, [runNow, refreshPending, useCases]);

  const value = useMemo(() => ({ status, runNow }), [status, runNow]);
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
