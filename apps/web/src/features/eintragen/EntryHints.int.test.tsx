/** Hinweis bei ungewöhnlichen Beträgen (FA-BUC-11, Regel 22). Alle Daten sind erfunden. */
import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

/** Drei Tage mit Ø 310 €/Tag; heute ist Fr 11.09.2026. */
async function threeDays() {
  const app = setupApp();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  for (const [date, amount] of [
    ['2026-09-08', 300],
    ['2026-09-09', 320],
    ['2026-09-10', 310],
  ] as const) {
    await app.useCases.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount) });
  }
  return { app, fest };
}

async function typeAmount(user: UserEvent, value: string) {
  const field = await screen.findByLabelText('Betrag');
  await user.clear(field);
  await user.type(field, value);
}

describe('[FA-BUC-11] Hinweis bei ungewöhnlichen Beträgen', () => {
  it('fragt bei mehr als dem Dreifachen des Schnitts nach, „Trotzdem speichern“ speichert', async () => {
    const user = userEvent.setup();
    const { app, fest } = await threeDays();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await typeAmount(user, '3100');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText(/mehr als das Dreifache/)).toHaveTextContent(
      /deines Schnitts bei diesem Fest \(Ø\s310,00\s€\/Tag\)/,
    );
    expect(await app.entries.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: 'Trotzdem speichern' }));
    expect(await screen.findByTestId('gross')).toHaveTextContent(/^4\.030,00/);
  });

  it('prüft nach einer Änderung neu; ein normaler Betrag speichert sofort', async () => {
    const user = userEvent.setup();
    const { app, fest } = await threeDays();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await typeAmount(user, '3100');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByRole('button', { name: 'Trotzdem speichern' })).toBeInTheDocument();

    await typeAmount(user, '305');
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeInTheDocument();
    expect(screen.getByTestId('entry-warning')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByTestId('gross')).toHaveTextContent(/^1\.235,00/);
  });

  it('meldet einen gleichen Betrag gleicher Art am selben Tag', async () => {
    const user = userEvent.setup();
    const { app, fest } = await threeDays();
    renderApp(`/feste/${fest.id}/eintragen`, app);

    await user.click(await screen.findByRole('radio', { name: /^Gestern/ }));
    await typeAmount(user, '310');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(
      await screen.findByText(/An diesem Tag gibt es schon eine Buchung mit diesem Betrag/),
    ).toBeInTheDocument();
  });

  it('zählt beim Bearbeiten die Buchung selbst nicht als Doppel', async () => {
    const user = userEvent.setup();
    const { app, fest } = await threeDays();
    const [entry] = await app.entries.listByFest(IN_MEMORY_OWNER_ID, fest.id);
    renderApp(`/feste/${fest.id}/buchungen/${entry?.id ?? ''}`, app);

    await user.click(await screen.findByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText('Gespeichert')).toBeInTheDocument();
  });
});
