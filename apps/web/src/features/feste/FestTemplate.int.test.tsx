/** Neues Fest nach Vorlage (FA-FEST-12, Regel 23). Alle Daten sind erfunden. */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('[FA-FEST-12] Neues Fest mit den Angaben eines früheren', () => {
  it('füllt das Formular aus dem Fest-Detail aus und legt erst nach dem Prüfen an', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const old = await app.useCases.createFest({
      name: 'Kellerfest Beispielhausen 2025',
      kind: 'cellar_festival',
      payModel: 'hourly',
      hourlyRate: euro(14.5),
      location: 'Kellerberg',
      organizer: 'Festwirt Beispiel',
      note: 'nur Samstag',
    });
    await app.useCases.changeFestStatus(old.id, { type: 'end', expectsBackPayment: false });
    const { router } = renderApp(`/feste/${old.id}`, app);

    await user.click(await screen.findByRole('link', { name: 'Neues Fest mit diesen Angaben' }));
    expect(router.state.location.search).toBe(`?vorlage=${old.id}`);
    expect(await screen.findByLabelText('Name')).toHaveValue('Kellerfest Beispielhausen 2026');
    expect(screen.getByLabelText(/^Ort/)).toHaveValue('Kellerberg');
    expect(screen.getByLabelText(/^Veranstalter/)).toHaveValue('Festwirt Beispiel');
    expect(screen.getByLabelText(/^Notiz/)).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    expect(await screen.findByTestId('gross')).toBeInTheDocument();
    const { fests } = await app.useCases.getOverview();
    const created = fests.find((item) => item.fest.id !== old.id)?.fest;
    expect(created).toMatchObject({
      name: 'Kellerfest Beispielhausen 2026',
      kind: 'cellar_festival',
      payModel: 'hourly',
      hourlyRate: euro(14.5),
      status: 'running',
      note: null,
    });
  });

  it('zeigt bei einer unbekannten Vorlage ein leeres Formular', async () => {
    renderApp('/feste/neu?vorlage=01900000-0000-7000-8000-00000000dead');
    expect(await screen.findByLabelText('Name')).toHaveValue('');
  });
});
