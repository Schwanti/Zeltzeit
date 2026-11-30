import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './routes.tsx';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Grundlayout und Navigation', () => {
  it('zeigt „Heute“ als Startseite mit leerem Zustand', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
    expect(screen.getByText('Gerade läuft kein Fest.')).toBeInTheDocument();
  });

  it('hat eine Hauptnavigation mit vier Einträgen, der aktive ist markiert', () => {
    renderAt('/');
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

  it.each([
    ['Feste', 'Noch keine Feste.'],
    ['Auswertung', 'Noch keine Daten.'],
    ['Einstellungen', 'Noch keine Einstellungen.'],
    ['Heute', 'Gerade läuft kein Fest.'],
  ])('wechselt zu „%s“', async (name, emptyText) => {
    const user = userEvent.setup();
    renderAt('/einstellungen');
    await user.click(screen.getByRole('link', { name }));
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(screen.getByText(emptyText)).toBeInTheDocument();
  });

  it('leitet unbekannte Adressen auf „Heute“ um', () => {
    const router = renderAt('/gibt-es-nicht');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
  });
});
