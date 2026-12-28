import {
  ChartColumn,
  ChevronLeft,
  Clock,
  CloudOff,
  List,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import {
  Link,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useMatches,
  useNavigate,
  useNavigationType,
} from 'react-router';
import { plural, t, type MessageKey } from '../i18n/index.ts';
import styles from './AppShell.module.css';
import { isRouteHandle } from './routeHandle.ts';
import { ToastProvider } from './Toast.tsx';
import { UpdateNotice } from './UpdateNotice.tsx';
import { InstallHint } from './InstallHint.tsx';
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { applyTheme } from '../ui/theme.ts';
import { useLiveQuery } from './useLiveQuery.ts';
import { AREA_STATE, isAreaState, pageMotion } from './pageMotion.ts';
import { isPageTransitionRunning, pageCommitted } from './pageTransition.ts';
import { useSync } from './SyncContext.tsx';

interface NavItem {
  readonly to: string;
  readonly labelKey: MessageKey;
  readonly icon: LucideIcon;
}

/** Untere Navigation mit vier Einträgen (Konzept, Abschnitt 6a). */
const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', labelKey: 'nav.today', icon: Clock },
  { to: '/feste', labelKey: 'nav.fests', icon: List },
  { to: '/auswertung', labelKey: 'nav.reports', icon: ChartColumn },
  { to: '/einstellungen', labelKey: 'nav.settings', icon: Settings },
];

/** Grundlayout: Kopfzeile, Inhalt, untere Navigation (NFA-BED-01: Hauptaktionen unten). */
export function AppShell() {
  const matches = useMatches();
  const handle = matches.map((match) => match.handle).findLast(isRouteHandle);
  const titleKey = handle?.titleKey ?? 'app.name';
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const markBack = usePageMotion(shellRef, Boolean(handle?.back));
  const { pathname } = useLocation();
  // Unterseiten zählen zu ihrem Bereich; „Heute“ (Index 0) ist der Rest.
  const selectedArea = Math.max(
    0,
    NAV_ITEMS.findIndex(({ to }) => to !== '/' && `${pathname}/`.startsWith(`${to}/`)),
  );
  const settings = useLiveQuery((uc) => uc.getSettings());
  const theme = settings.status === 'ready' ? settings.data.theme : undefined;
  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  return (
    <div ref={shellRef} className={styles['shell']}>
      {/* Zurück führt an die alte Stelle, alles andere beginnt oben (NFA-BED-07). */}
      <ScrollRestoration />
      {/* Sprung an Kopfzeile und Zurück vorbei; Button statt Anker, weil der Router die
          Raute in der Adresse für die Seiten nutzt. */}
      <button
        type="button"
        className={styles['skip']}
        onClick={() => {
          mainRef.current?.focus();
        }}
      >
        {t('common.skipToContent')}
      </button>
      <header className={styles['header']} data-sub={handle?.back ? 'true' : 'false'}>
        {handle?.back ? (
          <button
            type="button"
            className={styles['back']}
            aria-label={t('common.back')}
            onClick={() => {
              markBack();
              void navigate(-1);
            }}
          >
            <ChevronLeft size={24} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
        <h1 className={styles['title']}>{t(titleKey)}</h1>
        <SyncIndicator />
      </header>

      <ToastProvider>
        <main ref={mainRef} className={styles['main']} tabIndex={-1}>
          <UpdateNotice />
          <InstallHint />
          <Outlet />
        </main>
      </ToastProvider>

      <nav
        className={styles['nav']}
        aria-label={t('nav.label')}
        style={{ '--selected': selectedArea } as CSSProperties}
      >
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            state={AREA_STATE}
            // „Heute“ liegt auf „/“ und wäre sonst überall aktiv; die anderen Bereiche
            // bleiben auch auf ihren Unterseiten markiert.
            end={to === '/'}
            aria-current={handle?.back ? 'true' : 'page'}
            className={({ isActive }) =>
              isActive
                ? `${String(styles['navLink'])} ${String(styles['active'])}`
                : styles['navLink']
            }
          >
            <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
            <span>{t(labelKey)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** So lange darf neuer Inhalt noch mit Bewegung erscheinen; danach ist die Seite in Ruhe. */
const PAGE_MOTION_MS = 400;

/**
 * Gibt dem Inhalt beim Seitenwechsel eine Richtung (NFA-DES-09). Liefert eine Funktion, die
 * „Zurück“ in der Kopfzeile von der Wischgeste des Geräts unterscheidet.
 */
function usePageMotion(shellRef: RefObject<HTMLElement | null>, isSubPage: boolean): () => void {
  const { key, pathname, state } = useLocation() as {
    key: string;
    pathname: string;
    state: unknown;
  };
  const type = useNavigationType();
  const previous = useRef({ pathname, isSubPage });
  const backPressed = useRef(false);

  // Je Eintrag im Verlauf, auch wenn sich nur Jahr oder Fest in der Adresse ändert.
  useLayoutEffect(() => {
    pageCommitted();
  }, [key]);

  // Vor dem Zeichnen, damit die neue Seite nicht erst ruhig erscheint und dann springt.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const motion = pageMotion({
      from: previous.current.pathname,
      to: pathname,
      fromSubPage: previous.current.isSubPage,
      toSubPage: isSubPage,
      type,
      backPressed: backPressed.current,
      areaPressed: isAreaState(state),
    });
    previous.current = { pathname, isSubPage };
    backPressed.current = false;
    if (!shell || !motion || isPageTransitionRunning()) return;
    shell.dataset['enter'] = motion;
    const timer = setTimeout(() => {
      delete shell.dataset['enter'];
    }, PAGE_MOTION_MS);
    return () => {
      clearTimeout(timer);
      delete shell.dataset['enter'];
    };
  }, [shellRef, pathname, isSubPage, type, state]);

  return () => {
    backPressed.current = true;
  };
}

/**
 * Hinweis in der Kopfzeile, solange etwas nicht abgeglichen ist (FA-SYN-03). Führt zu
 * den Einstellungen mit Status und „Jetzt abgleichen“.
 */
function SyncIndicator() {
  const sync = useSync();
  if (!sync) return null;
  const { state, pending } = sync.status;
  const show = state === 'offline' || state === 'error' || (state === 'idle' && pending > 0);
  if (!show) return null;
  return (
    <Link
      to="/einstellungen"
      className={styles['sync']}
      aria-label={
        pending > 0
          ? `${t('sync.indicator')}: ${plural('sync.pending', pending)}`
          : t('sync.indicator')
      }
    >
      <CloudOff size={20} strokeWidth={1.75} aria-hidden="true" />
      {pending > 0 ? <span>{String(pending)}</span> : null}
    </Link>
  );
}
