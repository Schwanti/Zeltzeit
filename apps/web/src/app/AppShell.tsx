import {
  ChartColumn,
  ChevronLeft,
  Clock,
  CloudOff,
  List,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Link, NavLink, Outlet, ScrollRestoration, useMatches, useNavigate } from 'react-router';
import { plural, t, type MessageKey } from '../i18n/index.ts';
import styles from './AppShell.module.css';
import type { RouteHandle } from './routes.tsx';
import { ToastProvider } from './Toast.tsx';
import { UpdateNotice } from './UpdateNotice.tsx';
import { InstallHint } from './InstallHint.tsx';
import { useEffect, useRef } from 'react';
import { applyTheme } from '../ui/theme.ts';
import { useLiveQuery } from './useLiveQuery.ts';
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

function isRouteHandle(handle: unknown): handle is RouteHandle {
  return typeof handle === 'object' && handle !== null && 'titleKey' in handle;
}

/** Grundlayout: Kopfzeile, Inhalt, untere Navigation (NFA-BED-01: Hauptaktionen unten). */
export function AppShell() {
  const matches = useMatches();
  const handle = matches.map((match) => match.handle).findLast(isRouteHandle);
  const titleKey = handle?.titleKey ?? 'app.name';
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const settings = useLiveQuery((uc) => uc.getSettings());
  const theme = settings.status === 'ready' ? settings.data.theme : undefined;
  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  return (
    <div className={styles['shell']}>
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

      <nav className={styles['nav']} aria-label={t('nav.label')}>
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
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
