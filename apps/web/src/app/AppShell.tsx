import { ChartColumn, Clock, List, Settings, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet, useMatches } from 'react-router';
import { t, type MessageKey } from '../i18n/index.ts';
import styles from './AppShell.module.css';
import type { RouteHandle } from './routes.tsx';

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

  return (
    <div className={styles['shell']}>
      <header className={styles['header']}>
        <h1 className={styles['title']}>{t(titleKey)}</h1>
      </header>

      <main className={styles['main']}>
        <Outlet />
      </main>

      <nav className={styles['nav']} aria-label={t('nav.label')}>
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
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
