/**
 * Routen der App. Hash-Routing (`/#/feste`), weil GitHub Pages keine Weiterleitung
 * aller Pfade auf index.html kennt (ADR 0004).
 */
import { Navigate, type RouteObject } from 'react-router';
import { AuswertungPage } from '../features/auswertung/AuswertungPage.tsx';
import { EinstellungenPage } from '../features/einstellungen/EinstellungenPage.tsx';
import { FestePage } from '../features/feste/FestePage.tsx';
import { HeutePage } from '../features/heute/HeutePage.tsx';
import type { MessageKey } from '../i18n/index.ts';
import { AppShell } from './AppShell.tsx';

/** Zusatzangaben je Route: Titel in der Kopfzeile. */
export interface RouteHandle {
  readonly titleKey: MessageKey;
}

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HeutePage />, handle: { titleKey: 'today.title' } },
      { path: 'feste', element: <FestePage />, handle: { titleKey: 'fests.title' } },
      { path: 'auswertung', element: <AuswertungPage />, handle: { titleKey: 'reports.title' } },
      {
        path: 'einstellungen',
        element: <EinstellungenPage />,
        handle: { titleKey: 'settings.title' },
      },
      // Unbekannte Adressen führen zurück auf „Heute“.
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
