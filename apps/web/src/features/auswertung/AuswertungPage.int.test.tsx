/** Auswertung (FA-AUS-03, -04, -06, -07, -08). Alle Daten sind erfunden. */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate, localTime, type Category } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

type Day = [date: string, amount: number, times?: [start: string, end: string]];

/** Heute ist laut Testuhr der 11.09.2026. */
async function threeYears() {
  const app = setupApp();
  const { useCases } = app;
  const add = async (name: string, days: Day[], extra: [Category, number][] = []) => {
    const fest = await useCases.createFest({ name, kind: 'folk_festival' });
    for (const [date, amount, times] of days) {
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate(date),
        amount: euro(amount),
        ...(times ? { times: { start: localTime(times[0]), end: localTime(times[1]) } } : {}),
      });
    }
    for (const [category, amount] of extra) {
      await useCases.addFestEntry({ festId: fest.id, category, amount: euro(amount) });
    }
    return fest;
  };
  await add('Kellerfest Beispielhausen', [['2024-07-05', 400]]);
  await add('Kellerfest Beispielhausen', [
    ['2025-07-04', 300],
    ['2025-07-05', 300],
  ]);
  await add('Volksfest Musterstadt', [['2025-09-20', 500]]);
  await add('Hochzeit Muster', [['2026-05-02', 333]]);
  await add(
    'kellerfest beispielhausen',
    [
      ['2026-07-03', 330, ['18:00', '23:00']],
      ['2026-07-04', 330, ['18:00', '23:00']],
    ],
    [
      ['bonus', 15],
      ['tip_out', 20],
      ['tax_withheld', 40],
    ],
  );
  await add('Ohne Tage', [], [['bonus', 12]]);
  return app;
}

/** Text ohne Unterschied zwischen geschütztem und normalem Leerzeichen. */
const text = (element: Element) => element.textContent.replace(/\s/g, ' ');

const rowTexts = (list: HTMLElement) => within(list).getAllByRole('listitem').map(text);

describe('[FA-AUS-04] Auswertung über alle Jahre', () => {
  it('zeigt ohne Feste einen leeren Zustand', async () => {
    renderApp('/auswertung');
    expect(await screen.findByText('Noch keine Daten.')).toBeInTheDocument();
  });

  it('zeigt Netto gesamt und die Jahre; ein Jahr führt zur Jahresansicht', async () => {
    const app = await threeYears();
    const { router } = renderApp('/auswertung', app);

    expect(await screen.findByTestId('reports-total')).toHaveTextContent(/^2\.500,00/);
    expect(screen.getByText('Brutto').nextElementSibling).toHaveTextContent('2.520,00');
    expect(screen.getByText('Abzüge').nextElementSibling).toHaveTextContent('−20,00');
    expect(screen.getByRole('radio', { name: 'Alle' })).toBeChecked();

    const years = screen.getByRole('region', { name: 'Jahre' });
    expect(within(years).getAllByRole('link').map(text)).toEqual([
      '20263 Feste · 3 Arbeitstage1.000,00 €',
      '20252 Feste · 3 Arbeitstage1.100,00 €',
      '20241 Fest · 1 Arbeitstag400,00 €',
    ]);

    await userEvent.click(within(years).getByRole('link', { name: /^2025/ }));
    expect(router.state.location.search).toBe('?jahr=2025');
    expect(await screen.findByTestId('reports-year-net')).toHaveTextContent('1.100,00');
    expect(screen.getByRole('radio', { name: '2025' })).toBeChecked();
  });

  it('zeigt bei einem unbekannten Jahr in der Adresse alle Jahre', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=1999', app);
    expect(await screen.findByTestId('reports-total')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Alle' })).toBeChecked();
  });
});

describe('[FA-AUS-06] Vergleich mit dem Vorjahr', () => {
  it('vergleicht gleichnamige Feste über die Jahre nach Ø Brutto/Tag (Regel 18)', async () => {
    const app = await threeYears();
    renderApp('/auswertung', app);

    const section = await screen.findByRole('region', { name: 'Feste im Vergleich' });
    const group = within(section).getByRole('list', { name: 'kellerfest beispielhausen' });
    expect(rowTexts(group)).toEqual([
      '20241 Arbeitstag · Netto 400,00 €Ø 400,00 €/Tag',
      '20252 Arbeitstage · Netto 600,00 €Ø 300,00 €/Tag−100,00 € (−25 %)',
      '20262 Arbeitstage · Netto 655,00 €Ø 337,50 €/Tag+37,50 € (+13 %)',
    ]);
    // Volksfest und Hochzeit gibt es nur in einem Jahr.
    expect(within(section).getAllByRole('list')).toHaveLength(1);
  });

  it('erklärt den Vergleich, solange kein Fest in zwei Jahren vorkommt', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest Eins', kind: 'folk_festival' });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-05-01'),
      amount: euro(333),
    });
    renderApp('/auswertung', app);
    const section = await screen.findByRole('region', { name: 'Feste im Vergleich' });
    expect(within(section).getByText(/in zwei Jahren vorkommt/)).toBeInTheDocument();
  });

  it('vergleicht das laufende Jahr bis heute (Regel 15)', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2026', app);

    const section = await screen.findByRole('region', { name: 'Vergleich mit 2025' });
    expect(rowTexts(within(section).getByRole('list'))).toEqual([
      'Netto bis heute1.000,00 €',
      '2025 bis zum selben Tag600,00 €',
      'Veränderung Netto+400,00 € (+67 %)',
    ]);
    expect(within(section).getByText(/bis zum heutigen Tag/)).toBeInTheDocument();
  });

  it('vergleicht ein abgeschlossenes Jahr ganz mit dem Vorjahr (Regel 19)', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2025', app);

    const section = await screen.findByRole('region', { name: 'Vergleich mit 2024' });
    expect(rowTexts(within(section).getByRole('list'))).toEqual([
      'Netto2024: 400,00 €1.100,00 €',
      'Brutto2024: 400,00 €1.100,00 €',
      'Arbeitstage2024: 13',
      'Ø Netto/Tag2024: 400,00 €366,67 €',
      'Veränderung Netto+700,00 € (+175 %)',
    ]);
  });

  it('zeigt ohne Vorjahr keinen Vergleich', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2024', app);
    expect(await screen.findByTestId('reports-year-net')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Vergleich mit/ })).not.toBeInTheDocument();
  });
});

describe('[FA-AUS-07] Rangliste der Feste', () => {
  it('sortiert nach Ø/Tag, Netto oder Ø/Stunde; ohne Wert am Ende', async () => {
    const app = await threeYears();
    const { router } = renderApp('/auswertung?jahr=2026', app);

    const ranking = await screen.findByTestId('reports-ranking');
    const names = () => within(ranking).getAllByRole('link').map(text);
    expect(screen.getByRole('radio', { name: 'Ø Brutto pro Tag' })).toBeChecked();
    expect(names()).toEqual([
      'kellerfest beispielhausenFr 03.07. – Sa 04.07. · 2 Arbeitstage337,50 €',
      'Hochzeit MusterSa 02.05. · 1 Arbeitstag333,00 €',
      'Ohne Tage0 Arbeitstage–',
    ]);
    expect(screen.getByText('Ohne Wert stehen am Ende.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Netto' }));
    expect(router.state.location.search).toBe('?jahr=2026&sort=netto');
    expect(names().map((name) => name.slice(0, 10))).toEqual([
      'kellerfest',
      'Hochzeit M',
      'Ohne Tage0',
    ]);
    expect(names()[0]).toMatch(/655,00 €$/);

    await userEvent.click(screen.getByRole('radio', { name: 'Ø Brutto pro Stunde' }));
    expect(router.state.location.search).toBe('?jahr=2026&sort=stunde');
    expect(names()[0]).toMatch(/67,50\s€$/);
    expect(names()[1]).toMatch(/–$/);
  });

  it('bietet Ø/Stunde nur an, wenn ein Fest vollständige Uhrzeiten hat', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2025&sort=stunde', app);
    expect(await screen.findByTestId('reports-ranking')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Ø Brutto pro Stunde' })).not.toBeInTheDocument();
    // Ohne Ø/Stunde gilt die Voreinstellung Ø/Tag.
    expect(screen.getByRole('radio', { name: 'Ø Brutto pro Tag' })).toBeChecked();
  });
});

describe('[FA-AUS-08] Einnahmen und Abzüge nach Art', () => {
  it('summiert je Kategorie; Summen = Brutto und Abzüge, Steuer nur zur Info (Regel 20)', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2026', app);

    const income = await screen.findByRole('region', { name: 'Einnahmen nach Art' });
    expect(rowTexts(within(income).getByRole('list'))).toEqual([
      'Tagesverdienst993,00 €',
      'Bonus27,00 €',
      'Brutto1.020,00 €',
    ]);
    const expense = screen.getByRole('region', { name: 'Abzüge nach Art' });
    expect(rowTexts(within(expense).getByRole('list'))).toEqual([
      'Trinkgeld abgegeben−20,00 €',
      'Abzüge−20,00 €',
      'Einbehaltene Steuer (Info)40,00 €',
    ]);
    expect(within(expense).getByText(/zählt in keiner Summe/)).toBeInTheDocument();
  });

  it('sagt, wenn ein Jahr keine Abzüge hat', async () => {
    const app = await threeYears();
    renderApp('/auswertung?jahr=2025', app);
    const expense = await screen.findByRole('region', { name: 'Abzüge nach Art' });
    expect(within(expense).getByText('Keine Abzüge in diesem Jahr.')).toBeInTheDocument();
    expect(within(expense).queryByRole('list')).not.toBeInTheDocument();
  });
});
