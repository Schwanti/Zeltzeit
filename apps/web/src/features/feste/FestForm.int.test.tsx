import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('[FA-FEST-01] Neues Fest', () => {
  it('legt ein Fest mit Name und Art an und zeigt es auf „Heute“', async () => {
    const user = userEvent.setup();
    const { router, fests } = renderApp('/feste/neu');

    expect(screen.getByRole('heading', { level: 1, name: 'Neues Fest' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), 'Kellerfest Beispielhausen');
    await user.selectOptions(screen.getByLabelText('Art'), 'Kellerfest');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));

    expect(
      await screen.findByRole('heading', { name: 'Kellerfest Beispielhausen' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    const [saved] = await fests.listByOwner(IN_MEMORY_OWNER_ID);
    expect(saved).toMatchObject({
      kind: 'cellar_festival',
      payModel: 'commission',
      hourlyRate: null,
      location: null,
    });
  });

  it('verlangt einen Namen und zeigt den Fehler am Feld', async () => {
    const user = userEvent.setup();
    renderApp('/feste/neu');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));

    const name = screen.getByLabelText('Name');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Gib einen Namen ein.');
  });

  it('zeigt den Stundensatz nur bei Stundenlohn und prüft den Betrag', async () => {
    const user = userEvent.setup();
    const { fests } = renderApp('/feste/neu');
    await user.type(screen.getByLabelText('Name'), 'Weihnachtsmarkt Musterstadt');
    expect(screen.queryByLabelText(/Stundensatz/)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Vergütung'), 'Stundenlohn');
    const rate = screen.getByLabelText(/Stundensatz/);
    await user.type(rate, '15,555');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    expect(rate).toHaveAccessibleDescription('Höchstens zwei Stellen nach dem Komma.');

    await user.clear(rate);
    await user.type(rate, '15');
    await user.type(screen.getByLabelText(/Ort/), 'Musterstadt');
    await user.type(screen.getByLabelText(/Notiz/), 'Glühweinstand');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    await screen.findByRole('heading', { name: 'Weihnachtsmarkt Musterstadt' });

    const [saved] = await fests.listByOwner(IN_MEMORY_OWNER_ID);
    expect(saved).toMatchObject({
      payModel: 'hourly',
      hourlyRate: euro(15),
      location: 'Musterstadt',
    });
  });

  it('zeigt eine Meldung, wenn das Speichern scheitert', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    vi.spyOn(app.useCases, 'createFest').mockRejectedValue(new Error('Speicher voll'));
    renderApp('/feste/neu', app);
    await user.type(screen.getByLabelText('Name'), 'Fest');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Speichern hat nicht geklappt');
    expect(screen.getByRole('button', { name: 'Fest anlegen' })).toBeEnabled();
  });

  it('bricht mit „Abbrechen“ ab', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/feste/neu');
    await user.click(screen.getByRole('link', { name: 'Abbrechen' }));
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('[FA-FEST-02] Fest bearbeiten', () => {
  it('füllt das Formular vor und speichert Änderungen', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Fest',
      kind: 'christmas_market',
      payModel: 'hourly',
      hourlyRate: euro(15),
      note: 'Glühweinstand',
    });
    renderApp(`/feste/${fest.id}/bearbeiten`, app);

    const name = await screen.findByLabelText('Name');
    expect(name).toHaveValue('Fest');
    expect(screen.getByLabelText('Art')).toHaveValue('christmas_market');
    expect(screen.getByLabelText(/Stundensatz/)).toHaveValue('15,00');
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Glühweinstand');

    await user.clear(name);
    await user.type(name, 'Weihnachtsmarkt Musterstadt');
    await user.selectOptions(screen.getByLabelText('Vergütung'), 'Pauschale');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(
      await screen.findByRole('heading', { name: 'Weihnachtsmarkt Musterstadt' }),
    ).toBeInTheDocument();
    expect(await app.useCases.getFestDetails(fest.id)).toMatchObject({
      fest: { payModel: 'flat', hourlyRate: null, rev: 2 },
    });
  });

  it('meldet ein unbekanntes Fest', async () => {
    renderApp('/feste/01900000-0000-7000-8000-00000000dead/bearbeiten');
    expect(await screen.findByText('Dieses Fest gibt es nicht.')).toBeInTheDocument();
  });

  it('zeigt einen Ladefehler', async () => {
    const app = setupApp();
    vi.spyOn(app.useCases, 'getFestDetails').mockRejectedValue(new Error('kaputt'));
    renderApp('/feste/01900000-0000-7000-8000-00000000dead/bearbeiten', app);
    expect(await screen.findByText('Die Daten konnten nicht geladen werden.')).toBeInTheDocument();
  });
});
