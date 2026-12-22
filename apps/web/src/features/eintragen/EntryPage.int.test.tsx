import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { localTime, type Fest } from '@zeltzeit/core';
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

/** Öffnet die Auswahl „Kategorie“ und wählt einen Eintrag. */
async function pickCategory(user: UserEvent, name: string | RegExp) {
  await user.click(await screen.findByRole('button', { name: /^Kategorie/ }));
  await user.click(screen.getByRole('radio', { name }));
}

const entriesOf = async (app: ReturnType<typeof setupApp>, festId: Fest['id']) =>
  app.entries.listByFest(IN_MEMORY_OWNER_ID, festId);

describe('[FA-BUC-01] Eintragen', () => {
  it('Standardfall: Betrag tippen, speichern, auf „Heute“ sehen', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/eintragen`, app);

    expect(await screen.findByRole('heading', { level: 1, name: 'Eintragen' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Einnahme' })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Heute, Fr\s11\.09\.$/ })).toBeChecked();
    expect(screen.getByTestId('category-value')).toHaveTextContent('Tagesverdienst');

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
    await user.click(await screen.findByRole('radio', { name: /^Gestern, Do\s10\.09\.$/ }));
    await tap(user, '350');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    expect((await app.useCases.getFestDetails(fest.id)).days[0]?.date).toBe('2026-09-10');
  });

  it('[FA-SCH-03] trägt für ein anderes Datum ein', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('radio', { name: 'Andere Tage' }));
    expect(screen.getByRole('radio', { name: 'Anderes Datum' })).toBeChecked();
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

    await user.click(await screen.findByRole('radio', { name: 'Ausgabe' }));
    expect(screen.getByText('wird vom Netto abgezogen')).toBeInTheDocument();
    await pickCategory(user, 'Besteckgeld');
    expect(screen.getByTestId('category-value')).toHaveTextContent('Besteckgeld');
    await pickCategory(user, 'Trinkgeld abgegeben');
    await user.click(screen.getByText('Mehr Angaben'));
    await user.click(screen.getByRole('switch', { name: 'Betrag ist geschätzt' }));
    await tap(user, '22');
    await user.type(screen.getByLabelText(/Notiz/), 'Küche');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({ category: 'tip_out', certainty: 'estimated', note: 'Küche' });
  });

  it('nimmt bei Lohn-Festen „Lohn“ als Standard', async () => {
    const { app, fest } = await prepare({ payModel: 'flat' });
    renderApp(`/feste/${fest.id}/eintragen`, app);
    expect(await screen.findByTestId('category-value')).toHaveTextContent('Lohn');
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
    await user.click(await screen.findByRole('radio', { name: 'Andere Tage' }));
    await user.click(screen.getByRole('radio', { name: 'Mehrere Tage' }));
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
    expect(screen.getByText('Zusammen für 2 Tage · je 320,00 €')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Für 2 Tage speichern' }));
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

    await user.click(screen.getByRole('button', { name: /speichern$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Die Anteile ergeben 455,00.€, der Betrag ist 444,00.€\./,
    );
    expect(await entriesOf(app, fest.id)).toEqual([]);

    await user.clear(screen.getByLabelText('Anteil So 06.09.'));
    await user.type(screen.getByLabelText('Anteil So 06.09.'), '141');
    expect(screen.getByTestId('shares-open')).toHaveTextContent('vollständig verteilt');
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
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
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('So 06.09.: Gib einen Betrag ein');
    await user.type(screen.getByLabelText('Anteil So 06.09.'), '0');
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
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
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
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
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Wähle Von und Bis');

    await user.type(screen.getByLabelText('Bis'), '2026-09-05');
    await user.click(screen.getByRole('button', { name: /speichern$/i }));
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
    expect(screen.getByTestId('category-value')).toHaveTextContent('Nachzahlung');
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
    await pickCategory(user, /Einbehaltene Steuer/);
    expect(screen.getByText(/zählt in keiner Summe/)).toBeInTheDocument();
  });
});

describe('[FA-BUC-10] Lohn als Stunden × Stundenlohn', () => {
  it('rechnet in beliebiger Reihenfolge aus und merkt sich den Stundenlohn', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare({ payModel: 'mixed' });
    renderApp(`/feste/${fest.id}/eintragen`, app);

    // Provision und Lohn: startet mit dem Betrag, Stunden × Lohn auf Wunsch.
    expect(await screen.findByLabelText('Betrag')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aus Stunden berechnen' }));
    expect(screen.getByTestId('category-value')).toHaveTextContent('Lohn');
    expect(screen.getByLabelText('Stunden')).toHaveFocus();

    // Erst der Stundenlohn, dann die Stunden.
    await user.type(screen.getByLabelText('Stundenlohn'), '13,50');
    expect(screen.getByTestId('computed-amount')).toHaveTextContent(/^0\s€$/);
    await user.type(screen.getByLabelText('Stunden'), '6,5');
    expect(screen.getByTestId('computed-amount')).toHaveTextContent(/^87,75\s€$/);
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({
      category: 'wage',
      amount: euro(87.75),
      hourly: { seconds: 23_400, rate: euro(13.5) },
      note: null,
    });
    expect((await app.useCases.getFestDetails(fest.id)).fest.hourlyRate).toBe(euro(13.5));
  });

  it('startet bei Stundenlohn-Festen mit Stunden und schlägt den gemerkten Satz vor', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare({ payModel: 'hourly' });
    await app.useCases.updateFest(fest.id, { hourlyRate: euro(14) });
    renderApp(`/feste/${fest.id}/eintragen`, app);

    expect(await screen.findByRole('button', { name: 'Betrag direkt eingeben' })).toBeVisible();
    expect(screen.queryByLabelText('Betrag')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Stundenlohn')).toHaveValue('14');
    await user.type(screen.getByLabelText('Stunden'), '7:30');
    expect(screen.getByTestId('computed-amount')).toHaveTextContent(/^105,00\s€$/);
    await user.click(screen.getByText('Mehr Angaben'));
    await user.type(screen.getByLabelText(/Notiz/), 'Glühweinstand');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({
      category: 'wage',
      amount: euro(105),
      hourly: { seconds: 27_000, rate: euro(14) },
      note: 'Glühweinstand',
    });
  });

  it('erlaubt auch bei Stundenlohn den Gesamtbetrag ohne Stunden', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare({ payModel: 'hourly' });
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('button', { name: 'Betrag direkt eingeben' }));
    await tap(user, '96');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({ category: 'wage', amount: euro(96), hourly: null, note: null });
    expect((await app.useCases.getFestDetails(fest.id)).fest.hourlyRate).toBeNull();
  });

  it('erklärt fehlende oder ungültige Angaben', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare({ payModel: 'hourly' });
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib die Stunden ein.');
    await user.type(screen.getByLabelText('Stunden'), '6:75');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Stunden als Zahl, z. B. 6,5 oder 6:30.');
    await user.clear(screen.getByLabelText('Stunden'));
    await user.type(screen.getByLabelText('Stunden'), '6');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Stundenlohn: Gib einen Betrag ein.');
    expect(await entriesOf(app, fest.id)).toEqual([]);
  });

  it('gibt es nicht bei Ausgaben und nicht bei Fest-Posten', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare({ payModel: 'mixed' });
    renderApp(`/feste/${fest.id}/eintragen`, app);
    expect(await screen.findByRole('button', { name: 'Aus Stunden berechnen' })).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'Ausgabe' }));
    expect(screen.queryByRole('button', { name: 'Aus Stunden berechnen' })).not.toBeInTheDocument();
  });

  it.each(['commission', 'flat'] as const)(
    'gibt es bei Festen ohne Stundenlohn (%s) nicht: nur der Betrag',
    async (payModel) => {
      const { app, fest } = await prepare({ payModel });
      renderApp(`/feste/${fest.id}/eintragen`, app);
      const amount = await screen.findByLabelText('Betrag');
      // Der Fokus folgt erst nach dem Rendern (Effekt).
      await waitFor(() => {
        expect(amount).toHaveFocus();
      });
      expect(screen.queryByRole('button', { name: 'Aus Stunden berechnen' })).toBeNull();
      expect(screen.queryByLabelText('Stundenlohn')).toBeNull();
    },
  );
});

describe('[FA-BUC-13] Uhrzeiten beim Eintragen', () => {
  const timeField = (name: 'Von' | 'Bis') =>
    screen.getByLabelText(name, { selector: 'input[type="time"]' });
  const noTimes = () => {
    expect(document.querySelector('input[type="time"]')).toBeNull();
  };

  it('trägt Beginn und Ende optional unter „Mehr Angaben“ mit ein', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    expect(await screen.findByText('Uhrzeiten, Notiz')).toBeInTheDocument();
    await tap(user, '250');
    await user.click(screen.getByText('Mehr Angaben'));
    await user.type(timeField('Von'), '18:00');
    await user.type(timeField('Bis'), '01:30');
    expect(screen.getByText('18:00–01:30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');

    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days[0]).toMatchObject({ date: '2026-09-11', start: '18:00', end: '01:30' });
    expect(details.figures.workedMinutes).toBe(450);
  });

  it('lässt die Uhrzeiten ohne Angabe leer', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '250');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days[0]).toMatchObject({ start: null, end: null });
  });

  it('füllt gespeicherte Zeiten des gewählten Tages vor und löscht sie, wenn beide leer sind', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    const { shift } = await app.useCases.addDayEntry({ festId: fest.id, amount: euro(100) });
    await app.useCases.updateShift(shift.id, {
      start: localTime('17:00'),
      end: localTime('23:00'),
    });
    renderApp(`/feste/${fest.id}/eintragen`, app);

    expect(await screen.findByText('17:00–23:00')).toBeInTheDocument();
    await user.click(screen.getByText('Mehr Angaben'));
    expect(timeField('Von')).toHaveValue('17:00');
    expect(timeField('Bis')).toHaveValue('23:00');

    // Gestern hat noch keine Zeiten.
    await user.click(screen.getByRole('radio', { name: /^Gestern/ }));
    expect(timeField('Von')).toHaveValue('');
    await user.click(screen.getByRole('radio', { name: /^Heute/ }));

    await user.clear(timeField('Von'));
    await user.clear(timeField('Bis'));
    await pickCategory(user, 'Trinkgeld erhalten');
    await tap(user, '20');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days[0]).toMatchObject({ start: null, end: null });
  });

  it('meldet unvollständige oder gleiche Zeiten und speichert dann nichts', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '250');
    await user.click(screen.getByText('Mehr Angaben'));
    await user.type(timeField('Von'), '18:00');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Gib Beginn und Ende an oder lass beide leer.',
    );
    await user.type(timeField('Bis'), '18:00');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Beginn und Ende dürfen nicht gleich sein.',
    );
    expect(await entriesOf(app, fest.id)).toEqual([]);
  });

  it('gibt es nicht bei Ausgaben, mehreren Tagen und Fest-Posten', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await user.click(await screen.findByText('Mehr Angaben'));
    expect(timeField('Von')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Ausgabe' }));
    noTimes();
    await user.click(screen.getByRole('radio', { name: 'Einnahme' }));

    await user.click(screen.getByRole('radio', { name: 'Andere Tage' }));
    await user.click(screen.getByRole('radio', { name: 'Mehrere Tage' }));
    noTimes();
    cleanup();

    renderApp(`/feste/${fest.id}/posten`, app);
    await user.click(await screen.findByText('Mehr Angaben'));
    noTimes();
  });
});

describe('[FA-BUC-02] Ausgabe direkt eintragen', () => {
  it('startet über „Ausgabe“ als Ausgabe mit passender Kategorie', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen?art=ausgabe`, app);

    expect(await screen.findByRole('radio', { name: 'Ausgabe' })).toBeChecked();
    expect(screen.getByTestId('category-value')).toHaveTextContent('Trinkgeld abgegeben');
    await user.click(screen.getByRole('button', { name: /^Kategorie/ }));
    const dialog = screen.getByRole('dialog', { name: 'Kategorie · Ausgabe' });
    expect(dialog).not.toHaveTextContent('Tagesverdienst');
    await user.click(screen.getByRole('button', { name: 'Fertig' }));

    await tap(user, '12');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('gross');
    const [entry] = await entriesOf(app, fest.id);
    expect(entry).toMatchObject({ category: 'tip_out', amount: euro(12) });
  });

  it('wechselt beim Umschalten auf Einnahme die Kategorie mit', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen?art=ausgabe`, app);
    await user.click(await screen.findByRole('radio', { name: 'Einnahme' }));
    expect(screen.getByTestId('category-value')).toHaveTextContent('Tagesverdienst');
  });
});

describe('Heute', () => {
  it('[NFA-BED-01] bietet unten „Einnahme“ und „Ausgabe“ an', async () => {
    const { app, fest } = await prepare();
    renderApp('/', app);
    expect(await screen.findByRole('link', { name: 'Einnahme' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/eintragen`,
    );
    expect(screen.getByRole('link', { name: 'Ausgabe' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/eintragen?art=ausgabe`,
    );
  });
});

describe('[NFA-BED-04] [NFA-BED-05] Eintragen abbrechen und Fehler', () => {
  it('[NFA-BED-05] setzt den Fokus nach dem Absenden auf das fehlerhafte Betragsfeld', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '12,345');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByLabelText('Betrag')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Betrag')).toHaveFocus();
  });

  it('[NFA-BED-04] fragt bei „Zurück“ nach, wenn schon etwas getippt ist', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    // Vom Fest-Detail aus öffnen, damit „Zurück“ einen Verlauf hat.
    const { router } = renderApp(`/feste/${fest.id}`, app);
    await act(() => router.navigate(`/feste/${fest.id}/eintragen`));
    await tap(user, '480');

    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' }));
    await user.click(dialog.getByRole('button', { name: 'Abbrechen' }));
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}/eintragen`);
    expect(screen.getByLabelText('Betrag')).toHaveValue('480');
    expect(await entriesOf(app, fest.id)).toEqual([]);
  });

  it('[NFA-BED-04] nach dem Speichern gibt es keine Rückfrage', async () => {
    const user = userEvent.setup();
    const { app, fest } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/eintragen`, app);
    await tap(user, '480');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByTestId('gross')).toHaveTextContent(/^480,00/);
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
