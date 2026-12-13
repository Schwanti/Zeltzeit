/** Startseite mit Dashboard „Dein Jahr“ (FA-DSH-01 bis -13). Alle Daten sind erfunden. */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

/** Uhr der Tests: Fr 11.09.2026, 22:00 Uhr in Berlin. */
async function withData() {
  const app = setupApp();
  const { useCases } = app;
  const old = await useCases.createFest({
    name: 'Kellerfest Beispielhausen',
    kind: 'cellar_festival',
  });
  await useCases.addDayEntry({ festId: old.id, date: isoDate('2025-08-01'), amount: euro(404) });
  await useCases.changeFestStatus(old.id, { type: 'end', expectsBackPayment: false });

  const spring = await useCases.createFest({
    name: 'Frühlingsfest Musterstadt',
    kind: 'folk_festival',
  });
  await useCases.addDayEntry({ festId: spring.id, date: isoDate('2026-04-24'), amount: euro(333) });
  await useCases.addDayEntry({ festId: spring.id, date: isoDate('2026-04-25'), amount: euro(505) });
  await useCases.addFestEntry({ festId: spring.id, category: 'accommodation', amount: euro(66) });
  await useCases.addFestEntry({ festId: spring.id, category: 'tax_withheld', amount: euro(44) });
  await useCases.changeFestStatus(spring.id, { type: 'end', expectsBackPayment: true });
  return { app, old, spring };
}

describe('[FA-DSH-01] Startseite mit Dashboard', () => {
  it('[FA-DSH-12] zeigt ohne Daten nur den leeren Zustand', async () => {
    renderApp('/');
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Dein Jahr/ })).not.toBeInTheDocument();
  });

  it('[FA-DSH-02] [FA-DSH-03] [FA-DSH-06] [FA-DSH-07] [FA-DSH-10] zeigt die wichtigsten Zahlen', async () => {
    const { app } = await withData();
    renderApp('/', app);

    const dashboard = within(await screen.findByRole('region', { name: 'Dein Jahr 2026' }));
    expect(dashboard.getByTestId('dashboard-net')).toHaveTextContent(/^772,00/);
    expect(dashboard.getByTestId('dashboard-summary')).toHaveTextContent(
      /^1 Fest, 2 Arbeitstage, Ø 386,00.€ netto je Tag$/,
    );
    expect(dashboard.getByTestId('dashboard-comparison')).toHaveTextContent(
      /Gegenüber 2025 bis heute\+368,00.€ \(\+91.%\)/,
    );
    expect(dashboard.getByRole('link', { name: /Bestes Fest/ })).toHaveTextContent(
      'Frühlingsfest Musterstadt',
    );
    expect(dashboard.getByRole('link', { name: /Bester Tag/ })).toHaveTextContent(
      /Sa 25\.04\. · Frühlingsfest Musterstadt505,00/,
    );
    expect(dashboard.getByRole('link', { name: /Gesamt seit Beginn/ })).toHaveTextContent(
      /1\.176,00/,
    );
  });

  it('[FA-DSH-13] listet die Feste des Jahres nach Datum, teilt die Monatsbalken danach auf und hebt per Tipp ein Fest hervor', async () => {
    const user = userEvent.setup();
    const { app, spring } = await withData();
    const summer = await app.useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await app.useCases.addDayEntry({
      festId: summer.id,
      date: isoDate('2026-07-03'),
      amount: euro(909),
    });
    const { router } = renderApp('/', app);

    const fests = within(await screen.findByRole('list', { name: 'Feste 2026' }));
    // Zwischen Betrag und Euro-Zeichen steht ein geschütztes Leerzeichen.
    expect(fests.getAllByRole('listitem').map((li) => li.textContent.replace(/\s/g, ' '))).toEqual([
      'Frühlingsfest MusterstadtNachzahlung offen, 2 Tage772,00 €',
      'Volksfest MusterstadtLäuft, 1 Tag909,00 €',
    ]);
    // Laufendes Fest in Blau, die anderen in festen Farbtönen; Zuordnung auch als Text.
    const [spring2026, running] = fests.getAllByRole('listitem');
    expect(running?.querySelector('[data-series]')).toHaveAttribute('data-series', 'running');
    expect(spring2026?.querySelector('[data-series]')).toHaveAttribute('data-series', '1');

    const months = within(screen.getByRole('list', { name: 'Netto je Monat' }));
    expect(months.getByText('April: 772,00 €')).toBeInTheDocument();
    expect(months.getByText('Juli: 909,00 €')).toBeInTheDocument();

    // Tipp auf den April-Balken hebt sein Fest in Diagramm und Liste hervor.
    const april = screen.getByRole('button', { name: /^April: 772,00.€/ });
    expect(april).toHaveAttribute('aria-pressed', 'false');
    await user.click(april);
    expect(april).toHaveAttribute('aria-pressed', 'true');
    expect(fests.getByRole('link', { name: /Frühlingsfest/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(fests.getByRole('link', { name: /Volksfest/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: /^Juli/ })).toHaveAttribute('aria-pressed', 'false');
    // „Alle Feste“ hebt die Hervorhebung wieder auf, ein zweiter Tipp auf den Balken ebenso.
    await user.click(screen.getByRole('button', { name: 'Alle Feste' }));
    expect(fests.getByRole('link', { name: /Frühlingsfest/ })).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('button', { name: 'Alle Feste' })).not.toBeInTheDocument();
    await user.click(april);
    await user.click(april);
    expect(april).toHaveAttribute('aria-pressed', 'false');

    await user.click(fests.getByRole('link', { name: /Frühlingsfest Musterstadt/ }));
    expect(router.state.location.pathname).toBe(`/feste/${spring.id}`);
  });

  it('[FA-DSH-04] [FA-DSH-08] [FA-DSH-09] zeigt offene Nachzahlungen, Wochentage und Abzüge', async () => {
    const { app } = await withData();
    renderApp('/', app);

    const awaiting = within(
      await screen.findByRole('list', { name: '1 Fest wartet auf die Nachzahlung' }),
    );
    expect(awaiting.getByRole('link', { name: 'Frühlingsfest Musterstadt' })).toBeInTheDocument();

    const weekdays = within(screen.getByRole('list', { name: /^Ø\spro Wochentag$/ }));
    expect(weekdays.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Freitag1 Tag333,00 €',
      'Samstag1 Tag · höchster Schnitt505,00 €',
    ]);

    const deductions = within(screen.getByRole('list', { name: 'Wohin geht Geld' }));
    expect(deductions.getByText('Unterkunft').nextElementSibling).toHaveTextContent('−66,00');
    expect(deductions.getByText('Einbehaltene Steuer (Info)').nextElementSibling).toHaveTextContent(
      '44,00',
    );
  });

  it('[FA-DSH-11] führt von den Blöcken zu den Details', async () => {
    const user = userEvent.setup();
    const { app, spring } = await withData();
    const { router } = renderApp('/', app);

    await user.click(await screen.findByRole('link', { name: /Bester Tag/ }));
    expect(router.state.location.pathname).toBe(`/feste/${spring.id}`);
    await router.navigate('/');
    await user.click(await screen.findByRole('link', { name: 'Alle Zahlen in der Auswertung' }));
    expect(router.state.location.pathname).toBe('/auswertung');
    expect(await screen.findByTestId('reports-total')).toHaveTextContent(/^1\.176,00/);
    // [FA-AUS-06] Netto des Jahres führt zur Auswertung dieses Jahres.
    await router.navigate('/');
    await user.click(await screen.findByTestId('dashboard-net'));
    expect(router.state.location.search).toBe('?jahr=2026');
    expect(await screen.findByTestId('reports-year-net')).toBeInTheDocument();
  });

  it('[FA-DSH-01] „Einnahme“ und „Ausgabe“ stehen bei laufendem Fest nach dem Dashboard', async () => {
    const { app } = await withData();
    await app.useCases.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
    renderApp('/', app);
    const dashboard = await screen.findByRole('region', { name: 'Dein Jahr 2026' });
    const action = screen.getByRole('link', { name: 'Einnahme' });
    expect(
      dashboard.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('zeigt einen Hinweis, wenn im laufenden Jahr noch nichts eingetragen ist', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2025-08-01'),
      amount: euro(404),
    });
    renderApp('/', app);
    expect(await screen.findByText('In 2026 ist noch nichts eingetragen.')).toBeInTheDocument();
    // Der Vergleich zeigt den Rückstand zum Vorjahr.
    expect(screen.getByTestId('dashboard-comparison')).toHaveTextContent(
      /\u2212404,00.€ \(\u2212100.%\)/,
    );
  });

  it('[FA-DSH-08] [NFA-DES-08] nennt den stärksten Wochentag nicht nur über die Farbe', async () => {
    const { app } = await withData();
    renderApp('/', app);

    const weekdays = within(await screen.findByRole('list', { name: /^Ø\spro Wochentag$/ }));
    const [friday, saturday] = weekdays.getAllByRole('listitem');
    expect(saturday).toHaveTextContent('höchster Schnitt');
    expect(friday).not.toHaveTextContent('höchster Schnitt');
  });
});
