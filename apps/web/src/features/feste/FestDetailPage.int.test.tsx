import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

/** Erfundenes Fest mit Tagen, Sammelbuchung, Abzug, Steuer-Info und theoretischem Tag. */
async function sampleFest() {
  const app = setupApp();
  const uc = app.useCases;
  const fest = await uc.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
  const day = (date: string, amount: number, extra: object = {}) =>
    uc.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount), ...extra });
  await day('2026-09-11', 333);
  await day('2026-09-11', 11, { category: 'tip_out', note: 'Küche' });
  await uc.addMultiDayEntry({
    festId: fest.id,
    dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
    amount: euro(888),
    certainty: 'estimated',
  });
  await day('2026-09-14', 666.66, { certainty: 'hypothetical' });
  await uc.addFestEntry({ festId: fest.id, category: 'tax_withheld', amount: euro(99) });
  return { app, fest };
}

const STATUS = '[data-testid="fest-status"]';

describe('[FA-AUS-01] Fest-Detail', () => {
  it('zeigt Kennzahlen, Tage mit Buchungen und Fest-Posten', async () => {
    const { app, fest } = await sampleFest();
    renderApp(`/feste/${fest.id}`, app);

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Volksfest Musterstadt' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('fest-status')).toHaveTextContent('Läuft');
    expect(screen.getByText('Volksfest / Bierzelt · Fr 11.09. – Mo 14.09.')).toBeInTheDocument();
    // 333 + 888 = 1.221 brutto, −11 Abzug, theoretisch und Steuer zählen nicht.
    expect(screen.getByTestId('net')).toHaveTextContent(/^≈ 1\.210,00\s€$/);
    // Die Rechnung steht ausgeschrieben da: Brutto − Abzüge = Netto.
    const figures = within(screen.getByRole('region', { name: 'Kennzahlen' }));
    expect(screen.getByTestId('gross-detail')).toHaveTextContent(/1\.221,00/);
    expect(screen.getByTestId('deductions')).toHaveTextContent(/^11,00/);
    expect(figures.getByText('= Netto').nextSibling).toHaveTextContent(/≈ 1\.210,00/);
    expect(figures.getByText('Arbeitstage').nextSibling).toHaveTextContent('4');

    const days = within(screen.getByRole('region', { name: 'Tage' }));
    expect(days.getByText('Fr 11.09.')).toBeInTheDocument();
    expect(days.getByText('1 Abzug')).toBeInTheDocument();
    expect(days.queryByRole('link', { name: /Trinkgeld abgegeben/ })).not.toBeInTheDocument();
    expect(days.getAllByText('Anteil mehrerer Tage')).toHaveLength(2);
    const hypothetical = days.getByRole('link', { name: /theoretisch, zählt nicht/ });
    expect(within(hypothetical).getByText(/666,66/)).toHaveAttribute('data-hypothetical', 'true');

    // [FA-AUS-01] Abzüge einzeln mit Herkunft und Summe.
    const deductions = within(screen.getByRole('region', { name: 'Abzüge' }));
    expect(
      deductions.getByRole('link', { name: /Trinkgeld abgegeben.*Fr\s11\.09\. · Küche/ }),
    ).toHaveTextContent(/−11,00/);
    expect(deductions.getByTestId('deductions-total')).toHaveTextContent(/−11,00/);

    const posts = within(screen.getByRole('region', { name: 'Weitere Fest-Posten' }));
    expect(posts.getByRole('link', { name: /Einbehaltene Steuer.*nur Info/ })).toBeInTheDocument();
    expect(posts.getByRole('link', { name: 'Posten hinzufügen' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/posten`,
    );
  });

  it('fasst Tage mit nur einer Einnahme zu einer Zeile zusammen, die zum Betrag führt', async () => {
    const app = setupApp();
    const uc = app.useCases;
    const fest = await uc.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
    const day = (date: string, amount: number, extra: object = {}) =>
      uc.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount), ...extra });
    const { entry: plain } = await day('2026-09-11', 333);
    const { entry: bonus } = await day('2026-09-12', 44, { category: 'bonus' });
    await day('2026-09-13', 222, { note: 'Box 7' });
    renderApp(`/feste/${fest.id}`, app);

    const days = within(await screen.findByRole('region', { name: 'Tage' }));
    // Übliche Kategorie: nur Tag und Betrag, ein Tipp führt zum Bearbeiten des Betrags.
    const plainRow = days.getByRole('link', { name: /^Fr\s11\.09\./ });
    expect(plainRow).toHaveAttribute('href', `/feste/${fest.id}/buchungen/${plain.id}`);
    expect(plainRow).toHaveTextContent(/333,00/);
    expect(days.queryByRole('link', { name: /^Tagesverdienst 333,00/ })).not.toBeInTheDocument();
    // Andere Kategorie steht in der Unterzeile.
    const bonusRow = days.getByRole('link', { name: /^Sa\s12\.09\./ });
    expect(bonusRow).toHaveAttribute('href', `/feste/${fest.id}/buchungen/${bonus.id}`);
    expect(within(bonusRow).getByText('Bonus')).toBeInTheDocument();
    // Mit Notiz bleibt der Posten eine eigene Zeile unter dem Tag.
    expect(days.getByRole('link', { name: /^So\s13\.09\./ })).toHaveAttribute(
      'href',
      expect.stringContaining('/tage/'),
    );
    expect(days.getByRole('link', { name: /Tagesverdienst.*Box 7/ })).toBeInTheDocument();
  });

  it('[FA-BUC-10] zeigt die Rechnung Stunden × Lohn am Tag', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Weinfest Beispielhausen',
      kind: 'folk_festival',
      payModel: 'hourly',
    });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-09-11'),
      amount: euro(78),
      hourly: { seconds: 23_400, rate: euro(12) },
    });
    renderApp(`/feste/${fest.id}`, app);
    expect(await screen.findByText(/^Fr 11\.09\.$/)).toBeInTheDocument();
    expect(screen.getByText(/6,5 Std\. × 12,00\s€/)).toBeInTheDocument();
  });

  it('[FA-FEST-05] beendet ein Fest mit erwarteter Nachzahlung', async () => {
    const user = userEvent.setup();
    const { app, fest } = await sampleFest();
    renderApp(`/feste/${fest.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Fest beenden' }));
    const dialog = screen.getByRole('dialog', { name: 'Fest beenden' });
    expect(dialog).toHaveTextContent('Kommt für „Volksfest Musterstadt“ noch eine Nachzahlung?');
    await user.click(within(dialog).getByRole('button', { name: 'Ja, Nachzahlung kommt noch' }));

    expect(await screen.findByText('Nachzahlung offen', { selector: STATUS })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Fest wartet auf die Nachzahlung');
    expect(screen.getByRole('link', { name: /Nachzahlung eintragen/ })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/posten`,
    );

    await user.click(screen.getByRole('button', { name: 'Ohne Nachzahlung abschließen' }));
    expect(await screen.findByText('Abgeschlossen', { selector: STATUS })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Wieder öffnen' }));
    expect(await screen.findByText('Läuft', { selector: STATUS })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Fest wieder geöffnet');
  });

  it('[FA-FEST-05] schließt ohne Nachzahlung direkt ab, Abbrechen ändert nichts', async () => {
    const user = userEvent.setup();
    const { app, fest } = await sampleFest();
    renderApp(`/feste/${fest.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Fest beenden' }));
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fest beenden' }));
    await user.click(screen.getByRole('button', { name: 'Nein, Fest abschließen' }));
    expect(await screen.findByText('Abgeschlossen', { selector: STATUS })).toBeInTheDocument();
  });

  it('[FA-FEST-03] löscht ein Fest nach Rückfrage mit Anzahl der Tage und Buchungen', async () => {
    const user = userEvent.setup();
    const { app, fest } = await sampleFest();
    const { router } = renderApp(`/feste/${fest.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Fest löschen' }));
    const dialog = screen.getByRole('dialog', { name: 'Fest löschen' });
    expect(dialog).toHaveTextContent('mit 4 Tagen und 5 Buchungen gelöscht');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}`);

    await user.click(screen.getByRole('button', { name: 'Fest löschen' }));
    await user.click(screen.getByRole('button', { name: 'Endgültig löschen' }));
    expect(await screen.findByText('Noch keine Feste.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/feste');
    expect(screen.getByRole('status')).toHaveTextContent('Fest gelöscht');
  });

  it('meldet ein unbekanntes Fest', async () => {
    renderApp('/feste/01900000-0000-7000-8000-00000000dead');
    expect(await screen.findByText('Dieses Fest gibt es nicht.')).toBeInTheDocument();
  });

  it('zeigt für ein leeres Fest Hinweise und „1 Tag“ in der Rückfrage', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Hochzeit Familie Muster',
      kind: 'wedding',
    });
    await app.useCases.addDayEntry({ festId: fest.id, amount: euro(444) });
    renderApp(`/feste/${fest.id}`, app);
    expect(await screen.findByText('Keine Fest-Posten.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fest löschen' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('mit 1 Tag und 1 Buchung gelöscht');
  });
});
