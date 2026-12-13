/** Vorschlag „Fest beenden“ auf „Heute“ (FA-FEST-07, Regel 21). Alle Daten sind erfunden. */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

/** Letzter Eintrag am 03.07.; heute ist der 08.07. (5 Tage später). */
async function idleFest() {
  const app = setupApp();
  app.clock.set(new Date('2026-07-03T20:00:00'));
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  await app.useCases.addDayEntry({ festId: fest.id, amount: euro(300) });
  app.clock.set(new Date('2026-07-08T20:00:00'));
  return { app, fest };
}

describe('[FA-FEST-07] Vorschlag „Fest beenden“', () => {
  it('erscheint erst nach mehr als 3 Tagen ohne Eintrag', async () => {
    const { app } = await idleFest();
    app.clock.set(new Date('2026-07-06T20:00:00'));
    renderApp('/', app);
    expect(await screen.findByTestId('gross')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /nichts eingetragen/ })).not.toBeInTheDocument();
  });

  it('beendet das Fest mit der Frage nach der Nachzahlung', async () => {
    const user = userEvent.setup();
    const { app, fest } = await idleFest();
    renderApp('/', app);

    const hint = await screen.findByRole('region', { name: 'Seit 5 Tagen nichts eingetragen' });
    await user.click(within(hint).getByRole('button', { name: 'Fest beenden' }));
    await user.click(await screen.findByRole('button', { name: 'Nein, Fest abschließen' }));

    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect((await app.useCases.getFestDetails(fest.id)).fest.status).toBe('closed');
  });

  it('„Läuft noch“ blendet ihn aus, bis wieder etwas eingetragen wird', async () => {
    const user = userEvent.setup();
    const { app, fest } = await idleFest();
    renderApp('/', app);

    const hint = await screen.findByRole('region', { name: /nichts eingetragen/ });
    await user.click(within(hint).getByRole('button', { name: 'Läuft noch' }));
    expect(screen.queryByRole('region', { name: /nichts eingetragen/ })).not.toBeInTheDocument();
    expect((await app.useCases.getFestDetails(fest.id)).fest.status).toBe('running');

    // Ein neuer Eintrag hebt „Läuft noch“ auf; nach weiteren 4 Tagen Ruhe kommt er wieder.
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-07-09'),
      amount: euro(310),
    });
    app.clock.set(new Date('2026-07-13T20:00:00'));
    expect((await app.useCases.getToday()).endSuggestion).toBe(4);
  });
});
