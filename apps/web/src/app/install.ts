/**
 * App installieren (FA-APP-07): merkt sich, ob Zeltzeit schon als App läuft und auf
 * welchem Weg dieser Browser sie installieren kann.
 *
 * - Chrome, Edge, Samsung Internet (Android und Desktop) melden `beforeinstallprompt`;
 *   dann öffnet ein Tipp direkt den Installationsdialog des Browsers.
 * - iPhone und iPad kennen keinen solchen Dialog; dort bleibt nur die Anleitung
 *   „Teilen, Zum Home-Bildschirm“.
 * - Safari auf dem Mac installiert über „Ablage, Zum Dock hinzufügen“.
 *
 * Ob du den Hinweis weggeklickt hast, gilt pro Gerät (installiert wird auch pro Gerät)
 * und steht deshalb im localStorage, nicht im Konto.
 */

/** Weg zur Installation in diesem Browser. */
export type InstallWay = 'prompt' | 'ios' | 'macSafari' | 'none';

export interface InstallState {
  /** Läuft bereits als installierte App (Startbildschirm, Dock, Desktop). */
  readonly installed: boolean;
  readonly way: InstallWay;
  /** Hinweis auf diesem Gerät weggeklickt. */
  readonly dismissed: boolean;
}

export interface InstallStore {
  getSnapshot(): InstallState;
  subscribe(listener: () => void): () => void;
  /** Öffnet den Installationsdialog des Browsers (nur bei `way === 'prompt'`). */
  install(): Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismiss(): void;
}

/** Das Ereignis `beforeinstallprompt` (noch nicht in den DOM-Typen). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

export const DISMISS_KEY = 'zeltzeit.installHint.dismissed';

function isPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  return 'prompt' in event && typeof event.prompt === 'function';
}

function detectStandalone(win: Window): boolean {
  const matches = (query: string) =>
    typeof win.matchMedia === 'function' && win.matchMedia(query).matches;
  const displayMode =
    matches('(display-mode: standalone)') || matches('(display-mode: window-controls-overlay)');
  // Safari auf dem iPhone kennt display-mode erst spät; dort gilt navigator.standalone.
  const iosStandalone = (win.navigator as { standalone?: boolean }).standalone === true;
  return displayMode || iosStandalone;
}

function detectWay(win: Window): InstallWay {
  const { userAgent, maxTouchPoints } = win.navigator;
  // iPadOS meldet sich als Mac, hat aber einen Touchscreen.
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);
  if (ios) return 'ios';
  const macSafari =
    userAgent.includes('Macintosh') &&
    /Version\/\d+.*Safari/.test(userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR/.test(userAgent);
  return macSafari ? 'macSafari' : 'none';
}

function readDismissed(win: Window): boolean {
  try {
    return win.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    // Privater Modus mancher Browser: dann eben jedes Mal anbieten.
    return false;
  }
}

export function createInstallStore(win: Window): InstallStore {
  let deferred: BeforeInstallPromptEvent | null = null;
  let state: InstallState = {
    installed: detectStandalone(win),
    way: detectWay(win),
    dismissed: readDismissed(win),
  };
  const listeners = new Set<() => void>();
  const set = (next: Partial<InstallState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  win.addEventListener('beforeinstallprompt', (event) => {
    if (!isPromptEvent(event)) return;
    // Statt der Leiste des Browsers zeigt die App ihren eigenen, ruhigen Hinweis.
    event.preventDefault();
    deferred = event;
    set({ way: 'prompt' });
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    set({ installed: true });
  });

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async install() {
      const event = deferred;
      if (!event) return 'unavailable';
      // Der Dialog lässt sich je Ereignis nur einmal öffnen.
      deferred = null;
      await event.prompt();
      const { outcome } = await event.userChoice;
      set(outcome === 'accepted' ? { installed: true } : { way: detectWay(win) });
      return outcome;
    },
    dismiss() {
      try {
        win.localStorage.setItem(DISMISS_KEY, '1');
      } catch {
        // Ohne Speicher gilt das Wegklicken nur bis zum nächsten Start.
      }
      set({ dismissed: true });
    },
  };
}

/**
 * Für die App einmal beim Start angelegt, damit kein früh gefeuertes
 * `beforeinstallprompt` verloren geht.
 */
export const installStore: InstallStore | null =
  typeof window === 'undefined' ? null : createInstallStore(window);
