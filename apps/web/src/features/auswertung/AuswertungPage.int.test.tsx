/** Auswertung über alle Jahre (FA-AUS-03, FA-AUS-04). Alle Daten sind erfunden. */
import { screen, within } from '@testing-library/react';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('[FA-AUS-04] Auswertung', () => {
  it('zeigt ohne Feste einen leeren Zustand', async () => {
    renderApp('/auswertung');
    expect(await screen.findByText('Noch keine Daten.')).toBeInTheDocument();
  });

  it('zeigt Gesamt, Jahressummen und Feste nach Ø Brutto/Tag', async () => {
    const app = setupApp();
    const { useCases } = app;
    const add = async (name: string, days: [string, number][]) => {
      const fest = await useCases.createFest({ name, kind: 'folk_festival' });
      for (const [date, amount] of days) {
        await useCases.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount) });
      }
      return fest;
    };
    await add('Kellerfest Beispielhausen', [['2025-08-01', 404]]);
    const many = await add('Volksfest Musterstadt', [
      ['2026-07-03', 202],
      ['2026-07-04', 404],
    ]);
    await add('Hochzeit Muster', [['2026-05-02', 333]]);
    await useCases.addFestEntry({ festId: many.id, category: 'tip_out', amount: euro(11) });
    const empty = await useCases.createFest({ name: 'Ohne Tage', kind: 'other' });
    await useCases.addFestEntry({ festId: empty.id, category: 'bonus', amount: euro(12) });

    renderApp('/auswertung', app);

    expect(await screen.findByTestId('reports-total')).toHaveTextContent(/^1\.344,00/);
    expect(screen.getByText('Brutto').nextElementSibling).toHaveTextContent('1.355,00');
    expect(screen.getByText('Abzüge').nextElementSibling).toHaveTextContent('−11,00');

    const year2026 = within(screen.getByRole('region', { name: /^2026/ }));
    expect(screen.getByRole('heading', { name: /^2026/ })).toHaveTextContent(/940,00/);
    expect(
      year2026.getByText(/^3 Feste · Brutto\s951,00.€ · Abzüge\s11,00.€$/),
    ).toBeInTheDocument();
    expect(year2026.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Hochzeit Muster1 Arbeitstag · Ø\u00a0333,00 €/Tag333,00 €',
      'Volksfest Musterstadt2 Arbeitstage · Ø\u00a0303,00 €/Tag595,00 €',
      'Ohne Tage0 Arbeitstage · Ø\u00a0–/Tag12,00 €',
    ]);
    expect(screen.getByRole('heading', { name: /^2025/ })).toHaveTextContent(/404,00/);
  });

  it('[NFA-BAR-03] liest Jahr und Summe der Überschrift getrennt vor', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest Eins', kind: 'folk_festival' });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-05-01'),
      amount: euro(333),
    });
    renderApp('/auswertung', app);
    expect(await screen.findByRole('heading', { name: /^2026, 333,00.€$/ })).toBeInTheDocument();
  });
});
