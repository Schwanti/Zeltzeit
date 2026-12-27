import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp.tsx';

describe('Grundlayout und Navigation', () => {
  it('zeigt „Heute“ als Startseite', async () => {
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
  });

  it('hat eine Hauptnavigation mit vier Einträgen, der aktive ist markiert', () => {
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Heute',
      'Feste',
      'Auswertung',
      'Einstellungen',
    ]);
    expect(within(nav).getByRole('link', { name: 'Heute' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Feste' })).not.toHaveAttribute('aria-current');
  });

  it('[NFA-BED-07] markiert den Bereich auch auf seinen Unterseiten', () => {
    renderApp('/feste/neu');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    // „true“ statt „page“: Der Bereich ist aktiv, die Seite selbst ist eine andere.
    expect(within(nav).getByRole('link', { name: 'Feste' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(nav).getByRole('link', { name: 'Heute' })).not.toHaveAttribute('aria-current');
  });

  it.each([
    ['Feste', 'Noch keine Feste.'],
    ['Auswertung', 'Noch keine Daten.'],
    ['Einstellungen', 'Backup als Datei'],
    ['Heute', 'Gerade läuft kein Fest.'],
  ])('wechselt zu „%s“', async (name, emptyText) => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    await user.click(within(nav).getByRole('link', { name }));
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(await screen.findByText(emptyText)).toBeInTheDocument();
  });

  it('zeigt auf Unterseiten „Zurück“', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    expect(screen.queryByRole('button', { name: 'Zurück' })).not.toBeInTheDocument();
    await act(() => router.navigate('/feste/neu'));
    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('leitet unbekannte Adressen auf „Heute“ um', () => {
    const { router } = renderApp('/gibt-es-nicht');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
  });

  it('[NFA-BAR-03] springt mit „Zum Inhalt“ an der Kopfzeile vorbei', async () => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    await user.tab();
    const skip = screen.getByRole('button', { name: 'Zum Inhalt' });
    expect(skip).toHaveFocus();
    await user.click(skip);
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
