import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { Fest } from '@zeltzeit/core';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

/** Uhr der Tests: 11.09.2026, 22:00 Uhr in Berlin → Arbeitstag Fr 11.09. */
async function prepare(overrides: Partial<Pick<Fest, 'payModel'>> = {}) {
  const app = setupApp();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
    ...overrides,
  });
  return { app, fest };
}

/** Tippt einen Betrag ins Betragsfeld (Zahlentastatur des Handys). */
async function tap(user: UserEvent, keys: string) {
  await user.type(await screen.findByLabelText('Betrag'), keys);
}

const entriesOf = async (app: ReturnType<typeof setupApp>, festId: Fest['id']) =>
  app.entries.listByFest(IN_MEMORY_OWNER_ID, festId);

describe('[FA-BUC-01] Schicht eintragen', () => {
  it('Standardfall: Betrag tippen, speichern, auf „Heute“ sehen', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/eintragen`, app);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Schicht eintragen' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Heute, Fr 11.09.' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Tagesverdienst' })).toBeChecked();

    await tap(user, '480');
    expect(screen.getByLabelText('Betrag')).toHaveValue('480');
    expect(screen.getByLabelText('Betrag')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByTestId('gross')).toHaveTextContent(/^480,00/);
    expect(router.state.location.search).toBe(`?fest=${fest.id}`);
    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({
      category: 'daily_earnings',
      amount: euro(480),
      certainty: 'confirmed',
    });
    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days[0]?.date).toBe('2026-09-11');
  });

  it('[FA-BUC-09] verlangt einen Betrag und erklärt den Fehler', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib einen Betrag ein.');
    expect(await entriesOf(app, fest.id)).toEqual([]);

    await tap(user, '5');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('[FA-BUC-09] nimmt nur Ziffern, Komma und Punkt an und prüft beim Speichern', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await tap(user, 'x19,55 €');
    expect(screen.getByLabelText('Betrag')).toHaveValue('19,55');

    await user.clear(screen.getByLabelText('Betrag'));
    await tap(user, '1,234');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Höchstens zwei Stellen nach dem Komma.');
    expect(screen.getByLabelText('Betrag')).toHaveAccessibleDescription(
      'Höchstens zwei Stellen nach dem Komma.',
    );
  });

  it('speichert mit der Eingabetaste der Handy-Tastatur', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '444{Enter}');
    expect(await screen.findByTestId('gross')).toHaveTextContent(/^444,00/);
  });

  it('[FA-SCH-03] trägt für gestern ein', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('radio', { name: 'Gestern, Do 10.09.' }));
    await tap(user, '350');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    expect((await app.useCases.getFestDetails(fest.id)).days[0]?.date).toBe('2026-09-10');
  });

  it('[FA-SCH-03] trägt für ein anderes Datum ein', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('radio', { name: 'Anderes Datum' }));
    await tap(user, '303');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Wähle ein Datum.');

    await user.type(
      screen.getByLabelText('Anderes Datum', { selector: 'input[type="date"]' }),
      '2026-09-05',
    );
    expect(screen.getByLabelText('Betrag')).toHaveValue('303');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    expect((await app.useCases.getFestDetails(fest.id)).days[0]?.date).toBe('2026-09-05');
  });

  it('[FA-BUC-02] [FA-BUC-05] [FA-BUC-06] erfasst Zusatzposten, Schätzung und Notiz', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await user.click(await screen.findByRole('radio', { name: 'Trinkgeld abgegeben' }));
    await user.click(screen.getByRole('switch', { name: 'Betrag ist geschätzt' }));
    await tap(user, '20');
    await user.click(screen.getByText('Notiz hinzufügen'));
    await user.type(screen.getByLabelText(/Notiz/), 'Küche');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({ category: 'tip_out', certainty: 'estimated', note: 'Küche' });
  });

  it('nimmt bei Lohn-Festen „Lohn“ als Standard', async () => {
    const { app, fest } = await prepare({ payModel: 'flat' });
    renderApp(`/feste/${fest.id}/eintragen`, app);
    expect(await screen.findByRole('radio', { name: 'Lohn' })).toBeChecked();
  });

  it('zeigt eine Meldung, wenn das Speichern scheitert', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    vi.spyOn(app.useCases, 'addDayEntry').mockRejectedValue(new Error('voll'));
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '1');
    await user.click(await screen.findByRole('button', { name: 'Speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Speichern hat nicht geklappt.');
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled();
  });

  it('meldet ein unbekanntes Fest und Ladefehler', async () => {
    renderApp('/feste/01900000-0000-7000-8000-00000000dead/eintragen');
    expect(await screen.findByText('Dieses Fest gibt es nicht.')).toBeInTheDocument();
  });
});

describe('[FA-BUC-04] Lohn für mehrere Tage', () => {
  async function chooseRange(user: UserEvent, from: string, to: string) {
    await user.click(await screen.findByRole('radio', { name: 'Mehrere Tage' }));
    if (from) await user.type(screen.getByLabelText('Von'), from);
    if (to) await user.type(screen.getByLabelText('Bis'), to);
  }

  it('verteilt einen Betrag gleichmäßig auf alle Tage', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await chooseRange(user, '2026-09-05', '2026-09-06');
    expect(screen.getByText(/gleichmäßig verteilt/)).toBeInTheDocument();
    await tap(user, '640');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days.map((d) => [d.date, d.income])).toEqual([
      ['2026-09-05', euro(320)],
      ['2026-09-06', euro(320)],
    ]);
    expect(details.figures.gross).toBe(euro(640));
  });

  it('verteilt einen Betrag manuell und prüft die Summe', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await chooseRange(user, '2026-09-05', '2026-09-06');
    await tap(user, '444');
    await user.click(screen.getByRole('switch', { name: 'Selbst auf die Tage verteilen' }));
    await user.type(screen.getByLabelText('Anteil Sa 05.09.'), '303');
    expect(screen.getByTestId('shares-open')).toHaveTextContent('Noch zu verteilen: 141,00');
    await user.type(screen.getByLabelText('Anteil So 06.09.'), '152');
    expect(screen.getByTestId('shares-open')).toHaveTextContent('Zu viel verteilt: 11,00');

    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Die Anteile ergeben 455,00.€, der Betrag ist 444,00.€\./,
    );
    expect(await entriesOf(app, fest.id)).toEqual([]);

    await user.clear(screen.getByLabelText('Anteil So 06.09.'));
    await user.type(screen.getByLabelText('Anteil So 06.09.'), '141');
    expect(screen.getByTestId('shares-open')).toHaveTextContent('vollständig verteilt');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days.map((d) => [d.date, d.income])).toEqual([
      ['2026-09-05', euro(303)],
      ['2026-09-06', euro(141)],
    ]);
  });

  it('verlangt für jeden Tag einen Anteil, 0 ist erlaubt', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await chooseRange(user, '2026-09-05', '2026-09-06');
    await tap(user, '232');
    await user.click(screen.getByRole('switch', { name: 'Selbst auf die Tage verteilen' }));
    await user.type(screen.getByLabelText('Anteil Sa 05.09.'), '232');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('So 06.09.: Gib einen Betrag ein');
    await user.type(screen.getByLabelText('Anteil So 06.09.'), '0');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const [entry] = await entriesOf(app, fest.id);
    expect(entry?.distribution?.kind).toBe('manual');
  });

  it('bucht einen Bereich mit nur einem Tag als normalen Tag', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await chooseRange(user, '2026-09-05', '2026-09-05');
    await tap(user, '100');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const [entry] = await entriesOf(app, fest.id);
    expect(entry?.shiftIds).toHaveLength(1);
  });

  it('erklärt fehlende oder umgekehrte Daten', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await chooseRange(user, '2026-09-06', '');
    await tap(user, '100');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Wähle Von und Bis');

    await user.type(screen.getByLabelText('Bis'), '2026-09-05');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('höchstens 62 Tage');
    expect(await entriesOf(app, fest.id)).toEqual([]);
  });
});

describe('[FA-BUC-03] Fest-Posten', () => {
  it('trägt eine Nachzahlung auf Fest-Ebene ein', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/posten`, app);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Fest-Posten' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Heute/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Nachzahlung' })).toBeChecked();
    await tap(user, '95');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({ category: 'back_payment', shiftIds: [], amount: euro(95) });
  });

  it('[FA-ABR-02] erklärt, dass die einbehaltene Steuer nur Info ist', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/posten`, app);
    await user.click(await screen.findByRole('radio', { name: 'Einbehaltene Steuer' }));
    expect(screen.getByText(/zählt in keiner Summe/)).toBeInTheDocument();
  });
});

describe('Heute', () => {
  it('bietet „Schicht eintragen“ und „Fest-Posten hinzufügen“ an', async () => {
    const { app, fest } = await prepare();
    renderApp('/', app);
    expect(await screen.findByRole('link', { name: 'Schicht eintragen' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/eintragen`,
    );
    expect(screen.getByRole('link', { name: 'Fest-Posten hinzufügen' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/posten`,
    );
  });
});
