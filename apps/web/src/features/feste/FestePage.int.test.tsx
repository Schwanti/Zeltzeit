import { cleanup, screen, within } from '@testing-library/react';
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

  it('[FA-AUS-03] listet Feste mit Zeitraum, Status und Netto statt das Jahr zu wiederholen', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
    });
    for (const date of ['2025-07-18', '2025-07-19']) {
      await app.useCases.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(185) });
    }
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: false });
    const oneDay = await app.useCases.createFest({ name: 'Hochzeit Muster', kind: 'wedding' });
    await app.useCases.addDayEntry({
      festId: oneDay.id,
      date: isoDate('2025-06-14'),
      amount: euro(120),
    });
    await app.useCases.createFest({ name: 'Noch ohne Tage', kind: 'wedding' });

    renderApp('/feste', app);

    const row = await screen.findByRole('link', { name: /Kellerfest Beispielhausen/ });
    expect(within(row).getByText('Fr 18.07. – Sa 19.07. · Abgeschlossen')).toBeInTheDocument();
    const single = screen.getByRole('link', { name: /Hochzeit Muster/ });
    expect(within(single).getByText('Sa 14.06. · Läuft')).toBeInTheDocument();
    const empty = screen.getByRole('link', { name: /Noch ohne Tage/ });
    expect(within(empty).getByText('Läuft')).toBeInTheDocument();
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
  describe('[FA-FEST-13] Suche', () => {
    async function seed() {
      const app = setupApp();
      const make = async (
        name: string,
        date: string,
        awaiting: boolean,
        extra: { location?: string; organizer?: string } = {},
      ) => {
        const fest = await app.useCases.createFest({ name, kind: 'folk_festival', ...extra });
        await app.useCases.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(100) });
        await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: awaiting });
      };
      await make('Kellerfest', '2025-07-18', false);
      await make('Kellerfest', '2026-07-17', true, { location: 'Musterstadt' });
      await make('Weinfest Süßenbach', '2026-09-04', false, { organizer: 'Verein Beispielhausen' });
      return app;
    }

    it('[FA-FEST-13] filtert nach Name und Jahr, merkt sich die Suche in der Adresse und blendet Summen aus', async () => {
      const user = userEvent.setup();
      const { router } = renderApp('/feste', await seed());
      const search = await screen.findByRole('searchbox', { name: 'Fest suchen' });

      await user.type(search, 'keller 2026');
      expect(router.state.location.search).toBe('?q=keller+2026');
      expect(screen.getAllByRole('link', { name: /Kellerfest/ })).toHaveLength(1);
      expect(screen.queryByRole('link', { name: /Weinfest/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^2025/ })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /^2026/ })).not.toHaveTextContent(/€/);

      await user.clear(search);
      expect(router.state.location.search).toBe('');
      expect(screen.getAllByRole('link', { name: /Kellerfest/ })).toHaveLength(2);
      expect(screen.getByRole('heading', { name: /^2026/ })).toHaveTextContent(/€/);
    });

    it('[FA-FEST-13] findet Umschreibungen und zeigt Ort oder Veranstalter als Grund', async () => {
      renderApp('/feste?q=suessen', await seed());
      expect(await screen.findByRole('link', { name: /Weinfest Süßenbach/ })).toBeInTheDocument();

      cleanup();
      renderApp('/feste?q=beispielhausen', await seed());
      const byOrganizer = await screen.findByRole('link', { name: /Weinfest/ });
      expect(
        within(byOrganizer).getByText('Fr 04.09. · Abgeschlossen · Verein Beispielhausen'),
      ).toBeInTheDocument();

      cleanup();
      renderApp('/feste?q=muster', await seed());
      const byLocation = await screen.findByRole('link', { name: /Kellerfest/ });
      expect(within(byLocation).getByText(/Musterstadt/)).toBeInTheDocument();
    });

    it('[FA-FEST-13] leert die Suche per Kreuz und behält den Fokus im Feld', async () => {
      const user = userEvent.setup();
      const { router } = renderApp('/feste?filter=offen', await seed());
      const search = await screen.findByRole('searchbox', { name: 'Fest suchen' });
      expect(screen.queryByRole('button', { name: 'Suche löschen' })).not.toBeInTheDocument();

      await user.type(search, ' ');
      expect(screen.getByRole('button', { name: 'Suche löschen' })).toBeInTheDocument();
      await user.type(search, 'wein');

      await user.click(screen.getByRole('button', { name: 'Suche löschen' }));
      expect(search).toHaveValue('');
      expect(search).toHaveFocus();
      expect(router.state.location.search).toBe('?filter=offen');
      expect(screen.queryByRole('button', { name: 'Suche löschen' })).not.toBeInTheDocument();
    });

    it('[FA-FEST-13] leert die Suche mit Escape', async () => {
      const user = userEvent.setup();
      const { router } = renderApp('/feste?q=keller', await seed());
      const search = await screen.findByRole('searchbox', { name: 'Fest suchen' });
      await user.click(search);
      await user.keyboard('{Escape}');
      expect(search).toHaveValue('');
      expect(router.state.location.search).toBe('');
      expect(screen.getByRole('link', { name: /Weinfest/ })).toBeInTheDocument();
    });

    it('[FA-FEST-13] [FA-ABR-04] gilt zusammen mit dem Filter und meldet fehlende Treffer', async () => {
      const user = userEvent.setup();
      const { router } = renderApp('/feste?filter=offen&q=wein', await seed());
      expect(
        await screen.findByText('Kein Fest mit offener Nachzahlung passt zu „wein“.'),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: 'Alle' }));
      expect(router.state.location.search).toBe('?q=wein');
      expect(screen.getByRole('link', { name: /Weinfest/ })).toBeInTheDocument();

      await user.type(screen.getByRole('searchbox', { name: 'Fest suchen' }), 'x');
      expect(screen.getByText('Kein Fest passt zu „weinx“.')).toBeInTheDocument();
    });
  });
});
