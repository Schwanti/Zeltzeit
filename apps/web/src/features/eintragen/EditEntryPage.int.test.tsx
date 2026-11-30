import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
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
  it('füllt Betrag, Art, Datum und Notiz vor und speichert Änderungen', async () => {
    const user = userEvent.setup();
    const { app, fest, entry } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/buchungen/${entry.id}`, app);

    expect(await screen.findByLabelText('Betrag')).toHaveTextContent('333,50 €');
    expect(screen.getByRole('radio', { name: 'Tagesverdienst' })).toBeChecked();
    expect(screen.getByLabelText('Tag')).toHaveValue('2026-09-11');
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Box 7');

    await user.click(screen.getByRole('button', { name: 'Letzte Ziffer löschen' }));
    await user.click(screen.getByRole('button', { name: 'Letzte Ziffer löschen' }));
    await user.click(screen.getByRole('button', { name: 'Letzte Ziffer löschen' }));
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
    expect(screen.getByRole('radio', { name: 'Lohn' })).toBeChecked();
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

describe('[FA-FEST-06] Nachzahlung bei offenem Fest', () => {
  it('bietet nach dem Eintragen der Nachzahlung „Fest abschließen“ an', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: true });
    renderApp(`/feste/${fest.id}/posten`, app);

    for (const digit of '66') {
      await user.click(await screen.findByRole('button', { name: digit }));
    }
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
