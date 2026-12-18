import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate, localTime } from '@zeltzeit/core';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

async function prepare() {
  const app = setupApp();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  const { entry } = await app.useCases.addDayEntry({
    festId: fest.id,
    date: isoDate('2026-09-11'),
    amount: euro(333.5),
    note: 'Box 7',
  });
  return { app, fest, entry };
}

describe('[FA-BUC-07] Buchung bearbeiten', () => {
  it('füllt Betrag, Kategorie, Datum und Notiz vor und speichert Änderungen', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    expect(await screen.findByLabelText('Betrag')).toHaveValue('333,50');
    expect(screen.getByLabelText('Betrag')).not.toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Einnahme' })).toBeChecked();
    expect(screen.getByTestId('category-value')).toHaveTextContent('Tagesverdienst');
    expect(screen.getByLabelText('Tag')).toHaveValue('2026-09-11');
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Box 7');

    await user.clear(screen.getByLabelText('Betrag'));
    await user.type(screen.getByLabelText('Betrag'), '333');
    await user.click(screen.getByRole('switch', { name: 'Betrag ist geschätzt' }));
    await user.clear(screen.getByLabelText('Tag'));
    await user.type(screen.getByLabelText('Tag'), '2026-09-12');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByTestId('net')).toHaveTextContent(/^≈ 333,00/);
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}`);
    expect(screen.getByRole('status')).toHaveTextContent('Gespeichert');
    const saved = await app.entries.get(IN_MEMORY_OWNER_ID, entry.id);
    expect(saved).toMatchObject({ amount: euro(333), certainty: 'estimated' });
    expect((await app.useCases.getFestDetails(fest.id)).days.map((d) => d.date)).toEqual([
      '2026-09-12',
    ]);
  });

  it('[FA-SCH-08] führt von der Buchung eines Tages zu „Tag bearbeiten“', async () => {
    const { app, fest, entry } = await prepare();
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    expect(await screen.findByRole('link', { name: /Tag bearbeiten/ })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/tage/${entry.shiftIds[0] ?? ''}`,
    );
  });

  it('bietet bei Fest-Posten und Sammelbuchungen kein „Tag bearbeiten“', async () => {
    const { app, fest } = await prepare();
    const post = await app.useCases.addFestEntry({
      festId: fest.id,
      category: 'bonus',
      amount: euro(55),
    });
    const { entry: multi } = await app.useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
      amount: euro(500),
    });
    for (const id of [post.id, multi.id]) {
      renderApp(`/feste/${fest.id}/buchungen/${id}`, app);
      expect(await screen.findByLabelText('Betrag')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Tag bearbeiten/ })).not.toBeInTheDocument();
      cleanup();
    }
  });

  it('zeigt bei Sammelbuchungen die Tage nur an', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await app.useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
      amount: euro(888),
      category: 'wage',
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);
    expect(await screen.findByText('Gilt für: Sa 12.09., So 13.09.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tag')).not.toBeInTheDocument();
    // „Lohn“ ist bei einem Endbetrag-Fest sonst keine Standard-Wahl, bleibt aber wählbar.
    expect(screen.getByTestId('category-value')).toHaveTextContent('Lohn');
  });

  it('[FA-BUC-04] ändert Betrag und Verteilung einer Sammelbuchung', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await app.useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
      amount: euro(444),
      shares: [
        { date: isoDate('2026-09-12'), amount: euro(400) },
        { date: isoDate('2026-09-13'), amount: euro(44) },
      ],
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    const manual = await screen.findByRole('switch', { name: 'Selbst auf die Tage verteilen' });
    expect(manual).toBeChecked();
    expect(screen.getByLabelText('Anteil Sa 12.09.')).toHaveValue('400');
    expect(screen.getByLabelText('Anteil So 13.09.')).toHaveValue('44');

    await user.clear(screen.getByLabelText('Betrag'));
    await user.type(screen.getByLabelText('Betrag'), '468');
    await user.clear(screen.getByLabelText('Anteil So 13.09.'));
    await user.type(screen.getByLabelText('Anteil So 13.09.'), '68');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');
    let details = await app.useCases.getEntry(entry.id);
    expect(details.shares.map((s) => s.amount)).toEqual([euro(400), euro(68)]);

    // Zurück auf gleichmäßig.
    await app.useCases.updateEntry(entry.id, { shares: null });
    details = await app.useCases.getEntry(entry.id);
    expect(details.shares.map((s) => s.amount)).toEqual([euro(234), euro(234)]);
  });

  it('[FA-BUC-04] stellt eine manuelle Verteilung auf gleichmäßig zurück', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await app.useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
      amount: euro(444),
      shares: [
        { date: isoDate('2026-09-12'), amount: euro(400) },
        { date: isoDate('2026-09-13'), amount: euro(44) },
      ],
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);
    await user.click(await screen.findByRole('switch', { name: 'Selbst auf die Tage verteilen' }));
    expect(screen.getByText(/gleichmäßig verteilt/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');
    expect((await app.useCases.getEntry(entry.id)).entry.distribution).toEqual({ kind: 'even' });
  });

  it('behält „theoretisch“, wenn nicht als geschätzt markiert', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await app.useCases.addDayEntry({
      festId: fest.id,
      amount: euro(555),
      certainty: 'hypothetical',
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);
    await user.click(await screen.findByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');
    expect(await app.entries.get(IN_MEMORY_OWNER_ID, entry.id)).toMatchObject({
      certainty: 'hypothetical',
    });
  });

  it('[FA-BUC-08] löscht ohne Rückfrage und macht mit „Rückgängig“ alles wieder wie vorher', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await prepare();
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Buchung löschen' }));
    expect(await screen.findByText('Noch keine Tage eingetragen.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Buchung gelöscht');

    await user.click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(await screen.findByText('Fr 11.09.')).toBeInTheDocument();
    expect(screen.getByTestId('net')).toHaveTextContent(/^333,50/);
  });

  it('meldet eine unbekannte Buchung', async () => {
    renderApp('/feste/x/buchungen/01900000-0000-7000-8000-00000000dead');
    expect(await screen.findByText('Diese Buchung gibt es nicht mehr.')).toBeInTheDocument();
  });
});

describe('[FA-BUC-13] Uhrzeiten beim Bearbeiten', () => {
  it('füllt die Zeiten des Tages vor und speichert Änderungen in die Schicht', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await prepare();
    const [shiftId] = entry.shiftIds;
    if (!shiftId) throw new Error('Buchung ohne Tag');
    await app.useCases.updateShift(shiftId, {
      start: localTime('18:00'),
      end: localTime('23:00'),
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    expect(await screen.findByText('18:00–23:00')).toBeInTheDocument();
    const end = screen.getByLabelText('Bis', { selector: 'input[type="time"]' });
    expect(end).toHaveValue('23:00');
    await user.clear(end);
    await user.type(end, '01:30');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await screen.findByTestId('net');
    expect((await app.useCases.getFestDetails(fest.id)).days[0]).toMatchObject({
      start: '18:00',
      end: '01:30',
    });
  });

  it('gibt es bei Sammelbuchungen nicht', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await app.useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
      amount: euro(888),
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);
    expect(await screen.findByText('Notiz, Schätzung')).toBeInTheDocument();
    expect(document.querySelector('input[type="time"]')).toBeNull();
  });
});

describe('[FA-FEST-06] Nachzahlung bei offenem Fest', () => {
  it('bietet nach dem Eintragen der Nachzahlung „Fest abschließen“ an', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: true });
    renderApp(`/feste/${fest.id}/posten`, app);

    await user.type(await screen.findByLabelText('Betrag'), '66');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Nachzahlung gespeichert');

    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Fest abschließen' }));
    });
    await vi.waitFor(async () => {
      expect((await app.useCases.getFestDetails(fest.id)).fest.status).toBe('closed');
    });
  });
});

describe('[FA-BUC-10] Stunden × Lohn bearbeiten', () => {
  async function hourlyFest(entry: { note?: string; hourly?: boolean }) {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Weinfest Beispielhausen',
      kind: 'folk_festival',
      payModel: 'hourly',
    });
    await app.useCases.updateFest(fest.id, { hourlyRate: euro(15) });
    const { entry: saved } = await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-09-11'),
      amount: euro(78),
      note: entry.note ?? null,
      hourly: entry.hourly === false ? null : { seconds: 23_400, rate: euro(12) },
    });
    return { app, fest, entry: saved };
  }

  it('zeigt Stunden und Stundenlohn der Buchung und speichert Änderungen', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await hourlyFest({ note: 'Abbau' });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    // Der Satz der Buchung, nicht der inzwischen am Fest gemerkte.
    expect(await screen.findByLabelText('Stunden')).toHaveValue('6,5');
    expect(screen.getByLabelText('Stundenlohn')).toHaveValue('12');
    expect(screen.getByTestId('computed-amount')).toHaveTextContent(/^78,00\s€$/);
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Abbau');

    await user.clear(screen.getByLabelText('Stunden'));
    await user.type(screen.getByLabelText('Stunden'), '7');
    await user.clear(screen.getByLabelText('Stundenlohn'));
    await user.type(screen.getByLabelText('Stundenlohn'), '13');
    expect(screen.getByTestId('computed-amount')).toHaveTextContent(/^91,00\s€$/);
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');

    expect(await app.entries.get(IN_MEMORY_OWNER_ID, entry.id)).toMatchObject({
      amount: euro(91),
      hourly: { seconds: 25_200, rate: euro(13) },
      note: 'Abbau',
    });
    // Beim Bearbeiten bleibt der am Fest gemerkte Stundenlohn.
    expect((await app.useCases.getFestDetails(fest.id)).fest.hourlyRate).toBe(euro(15));
  });

  it('wechselt zum Betrag und entfernt dabei die Rechnung', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await hourlyFest({});
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Betrag direkt eingeben' }));
    expect(screen.getByLabelText('Betrag')).toHaveValue('78');
    await user.clear(screen.getByLabelText('Betrag'));
    await user.type(screen.getByLabelText('Betrag'), '80');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');

    expect(await app.entries.get(IN_MEMORY_OWNER_ID, entry.id)).toMatchObject({
      amount: euro(80),
      hourly: null,
    });
  });

  it('übernimmt bei älteren Buchungen die Rechnung aus der Notiz', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await hourlyFest({
      hourly: false,
      note: '6,5 Std. × 12,00\u00a0€ · Abbau',
    });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    expect(await screen.findByLabelText('Stunden')).toHaveValue('6,5');
    expect(screen.getByLabelText('Stundenlohn')).toHaveValue('12');
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Abbau');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByTestId('net');

    expect(await app.entries.get(IN_MEMORY_OWNER_ID, entry.id)).toMatchObject({
      amount: euro(78),
      hourly: { seconds: 23_400, rate: euro(12) },
      note: 'Abbau',
    });
  });

  it('Buchungen ohne Rechnung starten mit dem Betrag', async () => {
    const { app, fest, entry } = await hourlyFest({ hourly: false });
    renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);
    expect(await screen.findByLabelText('Betrag')).toHaveValue('78');
    expect(screen.getByRole('button', { name: 'Aus Stunden berechnen' })).toBeVisible();
  });
});
