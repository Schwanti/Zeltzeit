/**
 * Routen der App. Hash-Routing (`/#/feste`), weil GitHub Pages keine Weiterleitung
 * aller Pfade auf index.html kennt (ADR 0004).
 */
import { Navigate, type RouteObject } from 'react-router';
import { AuswertungPage } from '../features/auswertung/AuswertungPage.tsx';
import { EntryPage } from '../features/eintragen/EntryPage.tsx';
import { EinstellungenPage } from '../features/einstellungen/EinstellungenPage.tsx';
import { EditEntryPage } from '../features/eintragen/EditEntryPage.tsx';
import { EditFestPage, NewFestPage } from '../features/feste/FestFormPage.tsx';
import { FestDetailPage } from '../features/feste/FestDetailPage.tsx';
import { FestePage } from '../features/feste/FestePage.tsx';
import { ShiftPage } from '../features/feste/ShiftPage.tsx';
import { HeutePage } from '../features/heute/HeutePage.tsx';
import type { MessageKey } from '../i18n/index.ts';
import { AppShell } from './AppShell.tsx';
import { ErrorPage } from './ErrorPage.tsx';

/** Zusatzangaben je Route: Titel in der Kopfzeile. */
export interface RouteHandle {
  readonly titleKey: MessageKey;
  /** Unterseite: Kopfzeile zeigt „Zurück“. */
  readonly back?: boolean;
}

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HeutePage />, handle: { titleKey: 'today.title' } },
      { path: 'feste', element: <FestePage />, handle: { titleKey: 'fests.title' } },
      {
        path: 'feste/neu',
        element: <NewFestPage />,
        handle: { titleKey: 'festForm.newTitle', back: true },
      },
      {
        path: 'feste/:festId/eintragen',
        element: <EntryPage level="day" />,
        handle: { titleKey: 'entry.dayTitle', back: true },
      },
      {
        path: 'feste/:festId/posten',
        element: <EntryPage level="fest" />,
        handle: { titleKey: 'entry.festTitle', back: true },
      },
      {
        path: 'feste/:festId/bearbeiten',
        element: <EditFestPage />,
        handle: { titleKey: 'festForm.editTitle', back: true },
      },
      {
        path: 'feste/:festId',
        element: <FestDetailPage />,
        handle: { titleKey: 'festDetail.title', back: true },
      },
      {
        path: 'feste/:festId/tage/:shiftId',
        element: <ShiftPage />,
        handle: { titleKey: 'shift.title', back: true },
      },
      {
        path: 'feste/:festId/buchungen/:entryId',
        element: <EditEntryPage />,
        handle: { titleKey: 'entry.editTitle', back: true },
      },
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
