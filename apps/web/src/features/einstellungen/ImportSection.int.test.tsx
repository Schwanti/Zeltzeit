import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

const fileOf = (content: unknown) =>
  new File([typeof content === 'string' ? content : JSON.stringify(content)], 'import.json', {
    type: 'application/json',
  });

const sample = {
  format: 'zeltzeit-import',
  version: 1,
  fests: [
    {
      name: 'Volksfest Musterstadt',
      days: [{ date: '2026-09-11', amount: 333 }],
      multiDays: [{ dates: ['2026-09-12', '2026-09-13'], amount: 888 }],
      posts: [{ category: 'back_payment', amount: 66 }],
    },
  ],
};

describe('[FA-DAT-09] Daten importieren', () => {
  it('fügt nach Rückfrage hinzu und lässt bestehende Daten stehen', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    await app.useCases.createFest({ name: 'Kellerfest Beispielhausen', kind: 'cellar_festival' });
    const { router } = renderApp('/einstellungen', app);

    expect(screen.getByRole('link', { name: 'Anleitung zum Import-Format' })).toHaveAttribute(
      'href',
      expect.stringContaining('docs/IMPORTFORMAT.md'),
    );
    await user.upload(screen.getByLabelText('Import-Datei wählen'), fileOf(sample));
    const dialog = await screen.findByRole('dialog', { name: 'Daten importieren' });
    expect(dialog).toHaveTextContent('1 Fest mit 3 Buchungen werden hinzugefügt.');

    await user.click(within(dialog).getByRole('button', { name: 'Hinzufügen' }));
    expect(await screen.findByRole('link', { name: /Volksfest Musterstadt/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Kellerfest Beispielhausen/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/feste');
    expect(screen.getByRole('status')).toHaveTextContent('1 Fest importiert');
  });

  it('nennt übersprungene Feste und bietet ohne Neues nichts zum Hinzufügen an', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    await app.useCases.importData(sample);
    renderApp('/einstellungen', app);

    await user.upload(screen.getByLabelText('Import-Datei wählen'), fileOf(sample));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Alle Feste aus der Datei gibt es schon.');
    expect(dialog).toHaveTextContent('Schon vorhanden und übersprungen: Volksfest Musterstadt.');
    expect(within(dialog).queryByRole('button', { name: 'Hinzufügen' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect((await app.useCases.getOverview()).fests).toHaveLength(1);
  });

  it('zeigt Fehler einer Import-Datei mit Fundstelle', async () => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    const broken = {
      ...sample,
      fests: [{ name: 'Fest', days: [{ date: '2026-09-11', amout: 1 }] }],
    };
    await user.upload(screen.getByLabelText('Import-Datei wählen'), fileOf(broken));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Die Import-Datei enthält Fehler');
    expect(alert).toHaveTextContent('fests.0.days.0');
    expect(alert).toHaveTextContent('Unbekannter Schlüssel: "amout"');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('meldet unlesbare Dateien', async () => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    await user.upload(screen.getByLabelText('Import-Datei wählen'), fileOf('{kaputt'));
    expect(await screen.findByRole('alert')).toHaveTextContent('konnte nicht gelesen werden');
  });

  it('meldet Fehler beim Hinzufügen', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    vi.spyOn(app.useCases, 'importData').mockRejectedValue(new Error('Speicher voll'));
    renderApp('/einstellungen', app);
    await user.upload(screen.getByLabelText('Import-Datei wählen'), fileOf(sample));
    await user.click(await screen.findByRole('button', { name: 'Hinzufügen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('konnte nicht gelesen werden');
  });
});
