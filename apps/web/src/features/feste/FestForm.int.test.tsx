import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('[FA-FEST-01] Neues Fest', () => {
  it('legt ein Fest mit Name und Art an und zeigt es auf „Heute“', async () => {
    const user = userEvent.setup();
    const { router, fests } = renderApp('/feste/neu');
    await screen.findByLabelText('Name');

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
    await screen.findByLabelText('Name');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));

    const name = screen.getByLabelText('Name');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Gib einen Namen ein.');
  });

  it('fragt keinen Stundensatz ab und speichert optionale Angaben', async () => {
    const user = userEvent.setup();
    const { fests } = renderApp('/feste/neu');
    await screen.findByLabelText('Name');
    await user.type(screen.getByLabelText('Name'), 'Weihnachtsmarkt Musterstadt');
    await user.selectOptions(screen.getByLabelText('Vergütung'), 'Stundenlohn und Trinkgeld');
    expect(screen.queryByLabelText(/Stundensatz/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Ort/), 'Musterstadt');
    await user.type(screen.getByLabelText(/Notiz/), 'Glühweinstand');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    await screen.findByRole('heading', { name: 'Weihnachtsmarkt Musterstadt' });

    const [saved] = await fests.listByOwner(IN_MEMORY_OWNER_ID);
    expect(saved).toMatchObject({
      payModel: 'hourly',
      hourlyRate: null,
      location: 'Musterstadt',
      note: 'Glühweinstand',
    });
  });

  it('[FA-BUC-01] bietet „Endbetrag (Provision und Trinkgeld)“ als Standard an', async () => {
    renderApp('/feste/neu');
    await screen.findByLabelText('Name');
    expect(screen.getByLabelText('Vergütung')).toHaveDisplayValue(
      'Endbetrag (Provision und Trinkgeld)',
    );
  });

  it('[FA-APP-03] belegt die Vergütung aus den Einstellungen vor', async () => {
    const app = setupApp();
    await app.useCases.updateSettings({ defaultPayModel: 'mixed' });
    renderApp('/feste/neu', app);
    expect(await screen.findByLabelText('Vergütung')).toHaveDisplayValue('Provision und Lohn');
  });

  it('[FA-BUC-10] bietet Endbetrag, Stundenlohn und Provision und Lohn an, keine Pauschale', async () => {
    renderApp('/feste/neu');
    const options = within(await screen.findByLabelText('Vergütung')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Endbetrag (Provision und Trinkgeld)',
      'Stundenlohn und Trinkgeld',
      'Provision und Lohn',
    ]);
  });

  it('zeigt eine Meldung, wenn das Speichern scheitert', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    vi.spyOn(app.useCases, 'createFest').mockRejectedValue(new Error('Speicher voll'));
    renderApp('/feste/neu', app);
    await screen.findByLabelText('Name');
    await user.type(screen.getByLabelText('Name'), 'Fest');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Speichern hat nicht geklappt');
    expect(screen.getByRole('button', { name: 'Fest anlegen' })).toBeEnabled();
  });

  it('bricht mit „Abbrechen“ ab', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/feste/neu');
    await screen.findByLabelText('Name');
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
    expect(screen.getByLabelText(/Notiz/)).toHaveValue('Glühweinstand');

    await user.clear(name);
    await user.type(name, 'Weihnachtsmarkt Musterstadt');
    await user.selectOptions(screen.getByLabelText('Vergütung'), 'Provision und Lohn');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(
      await screen.findByRole('heading', { name: 'Weihnachtsmarkt Musterstadt' }),
    ).toBeInTheDocument();
    expect(await app.useCases.getFestDetails(fest.id)).toMatchObject({
      // Ein früher gespeicherter Stundensatz bleibt unangetastet.
      fest: { payModel: 'mixed', hourlyRate: euro(15), rev: 2 },
    });
  });

  it('[FA-BUC-10] zeigt eine eingestellte Pauschale weiter an', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'wedding', payModel: 'flat' });
    renderApp(`/feste/${fest.id}/bearbeiten`, app);
    expect(await screen.findByLabelText('Vergütung')).toHaveDisplayValue('Pauschale');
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

  it('[NFA-BED-05] setzt den Fokus nach dem Absenden auf das erste fehlerhafte Feld', async () => {
    const user = userEvent.setup();
    renderApp('/feste/neu');
    await screen.findByLabelText('Name');
    await user.click(screen.getByRole('button', { name: 'Fest anlegen' }));
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('[NFA-BED-04] fragt nach, bevor eine Eingabe verloren geht', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/feste/neu');
    await user.type(await screen.findByLabelText('Name'), 'Kellerfest Beispielhausen');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });

    await user.click(within(nav).getByRole('link', { name: 'Feste' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' }));
    await user.click(dialog.getByRole('button', { name: 'Abbrechen' }));
    expect(router.state.location.pathname).toBe('/feste/neu');
    expect(screen.getByLabelText('Name')).toHaveValue('Kellerfest Beispielhausen');

    await user.click(within(nav).getByRole('link', { name: 'Feste' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).getByRole(
        'button',
        { name: 'Verwerfen' },
      ),
    );
    expect(router.state.location.pathname).toBe('/feste');
  });

  it('[NFA-BED-04] ohne Eingabe gibt es keine Rückfrage', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/feste/neu');
    await screen.findByLabelText('Name');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    await user.click(within(nav).getByRole('link', { name: 'Feste' }));
    expect(router.state.location.pathname).toBe('/feste');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
