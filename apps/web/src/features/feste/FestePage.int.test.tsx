import { screen, within } from '@testing-library/react';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('Fest-Liste', () => {
  it('zeigt ohne Feste einen leeren Zustand mit „Neues Fest“', async () => {
    renderApp('/feste');
    expect(await screen.findByText('Noch keine Feste.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Neues Fest' })).toHaveAttribute('href', '/feste/neu');
  });

  it('listet Feste mit Jahr, Status und Netto', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
    });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2025-07-18'),
      amount: euro(370),
    });
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: false });

    renderApp('/feste', app);

    const row = await screen.findByRole('link', { name: /Kellerfest Beispielhausen/ });
    expect(within(row).getByText('2025 · Abgeschlossen')).toBeInTheDocument();
    expect(row).toHaveTextContent(/370,00/);
    expect(row).toHaveAttribute('href', `/feste/${fest.id}`);
  });

  it('[FA-AUS-03] [FA-ABR-04] gruppiert nach Jahren mit Summe und filtert offene Nachzahlungen', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const make = async (name: string, date: string, amount: number, awaiting: boolean) => {
      const fest = await app.useCases.createFest({ name, kind: 'folk_festival' });
      await app.useCases.addDayEntry({
        festId: fest.id,
        date: isoDate(date),
        amount: euro(amount),
      });
      await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: awaiting });
    };
    await make('Fest Alt', '2025-06-01', 404, false);
    await make('Fest Eins', '2026-05-01', 333, true);
    await make('Fest Zwei', '2026-06-01', 111, false);

    const { router } = renderApp('/feste', app);
    const year2026 = within(await screen.findByRole('region', { name: /^2026/ }));
    expect(screen.getByRole('heading', { name: /^2026/ })).toHaveTextContent(/444,00/);
    expect(year2026.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: /^2025/ })).toHaveTextContent(/404,00/);

    await user.click(screen.getByRole('radio', { name: 'Nachzahlung offen' }));
    expect(router.state.location.search).toBe('?filter=offen');
    expect(screen.getByRole('link', { name: /Fest Eins/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Fest Zwei/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^2025/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^2026/ })).not.toHaveTextContent(/444,00/);

    await user.click(screen.getByRole('radio', { name: 'Alle' }));
    expect(screen.getByRole('link', { name: /Fest Zwei/ })).toBeInTheDocument();
  });

  it('meldet, wenn kein Fest auf eine Nachzahlung wartet', async () => {
    const app = setupApp();
    await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    renderApp('/feste?filter=offen', app);
    expect(await screen.findByText('Kein Fest wartet auf eine Nachzahlung.')).toBeInTheDocument();
  });

  it('[FA-AUS-03] [NFA-BAR-03] liest Jahr und Summe der Überschrift getrennt vor', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest Eins', kind: 'folk_festival' });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-05-01'),
      amount: euro(333),
    });
    renderApp('/feste', app);
    expect(await screen.findByRole('heading', { name: /^2026, 333,00.€$/ })).toBeInTheDocument();
  });
});
