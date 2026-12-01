/** Einstellungen aus M3: Vorgaben, Darstellung, CSV, Speicher, Version, Alle Daten löschen. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

let downloads: { name: string; content: string }[] = [];

beforeEach(() => {
  downloads = [];
  const blobs = new Map<string, Blob>();
  Object.assign(URL, {
    createObjectURL: (blob: Blob) => {
      const url = `blob:test/${String(blobs.size)}`;
      blobs.set(url, blob);
      return url;
    },
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href);
    void blob?.text().then((content) => downloads.push({ name: this.download, content }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset['theme'];
});

describe('[FA-APP-03] Vorgaben und Darstellung', () => {
  it('speichert die Vergütung und wendet die Darstellung an', async () => {
    const user = userEvent.setup();
    const app = renderApp('/einstellungen');
    await user.selectOptions(await screen.findByLabelText('Vergütung bei neuen Festen'), 'Lohn');
    await user.click(screen.getByRole('radio', { name: 'Dunkel' }));

    await waitFor(() => {
      expect(document.documentElement.dataset['theme']).toBe('dark');
    });
    expect(await app.useCases.getSettings()).toMatchObject({
      defaultPayModel: 'hourly',
      theme: 'dark',
    });

    await user.click(screen.getByRole('radio', { name: 'Wie System' }));
    await waitFor(() => {
      expect(document.documentElement.dataset['theme']).toBeUndefined();
    });
  });
});

describe('[FA-APP-04] [NFA-ZUV-03] Infos', () => {
  it('zeigt letztes Backup, Speicherstatus und Version', async () => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    expect(await screen.findByTestId('last-backup')).toHaveTextContent('Noch kein Backup');
    expect(screen.getByTestId('storage-status')).toHaveTextContent('sagt nicht');
    expect(screen.getByText(/^Version \d+\.\d+\.\d+/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Backup exportieren' }));
    expect(await screen.findByTestId('last-backup')).toHaveTextContent('Letztes Backup: Fr 11.09.');
  });
});

describe('[FA-DAT-04] CSV-Export', () => {
  it('lädt alle Buchungen als Excel-taugliche CSV herunter', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-09-11'),
      amount: euro(333.5),
      note: 'Box 7; Zelt',
    });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2026-09-11'),
      amount: euro(11),
      category: 'tip_out',
      certainty: 'estimated',
    });
    await app.useCases.addFestEntry({
      festId: fest.id,
      category: 'tax_withheld',
      amount: euro(44),
    });
    renderApp('/einstellungen', app);

    await user.click(await screen.findByRole('button', { name: 'CSV exportieren' }));
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(downloads[0]?.name).toBe('zeltzeit-buchungen-2026-09-11.csv');
    expect(downloads[0]?.content.split('\r\n')).toEqual([
      'Fest;Jahr;Tage;Kategorie;Art;Betrag;Sicherheit;Notiz',
      'Volksfest Musterstadt;2026;11.09.2026;Tagesverdienst;Einnahme;333,50;bestätigt;"Box 7; Zelt"',
      'Volksfest Musterstadt;2026;11.09.2026;Trinkgeld abgegeben;Ausgabe;-11,00;geschätzt;',
      'Volksfest Musterstadt;2026;;Einbehaltene Steuer;Info;44,00;bestätigt;',
      '',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('CSV gespeichert');
  });
});

describe('[FA-DAT-07] Alle Daten löschen', () => {
  it('verlangt die Eingabe „LÖSCHEN“', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { router } = renderApp('/einstellungen', app);

    await user.click(await screen.findByRole('button', { name: 'Alle Daten löschen' }));
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Endgültig löschen' });
    expect(confirm).toBeDisabled();
    await user.type(dialog.getByLabelText('Bestätigung'), 'löschen');
    expect(confirm).toBeDisabled();
    await user.clear(dialog.getByLabelText('Bestätigung'));
    await user.type(dialog.getByLabelText('Bestätigung'), 'LÖSCHEN');
    await user.click(confirm);

    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(await app.fests.listByOwner(IN_MEMORY_OWNER_ID)).toEqual([]);
  });

  it('bricht ab, ohne etwas zu löschen', async () => {
    const user = userEvent.setup();
    const app = setupApp();
    await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    renderApp('/einstellungen', app);
    await user.click(await screen.findByRole('button', { name: 'Alle Daten löschen' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    expect(await app.fests.listAll(IN_MEMORY_OWNER_ID)).toHaveLength(1);
  });
});

describe('[FA-DAT-06] Backup-Erinnerung auf „Heute“', () => {
  async function due() {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    for (let i = 0; i < 21; i++)
      await app.useCases.addDayEntry({ festId: fest.id, amount: euro(12) });
    return app;
  }

  it('lässt sich wegklicken', async () => {
    const user = userEvent.setup();
    const app = await due();
    renderApp('/', app);
    expect(await screen.findByText('Du hast noch kein Backup gemacht.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Später' }));
    await waitFor(() => {
      expect(screen.queryByText('Du hast noch kein Backup gemacht.')).not.toBeInTheDocument();
    });
  });

  it('exportiert direkt ein Backup', async () => {
    const user = userEvent.setup();
    const app = await due();
    renderApp('/', app);
    await user.click(await screen.findByRole('button', { name: 'Backup exportieren' }));
    await waitFor(() => {
      expect(downloads.map((d) => d.name)).toEqual(['zeltzeit-backup-2026-09-11.json']);
    });
    await waitFor(() => {
      expect(screen.queryByText('Du hast noch kein Backup gemacht.')).not.toBeInTheDocument();
    });
  });

  it.each([
    ['days', 'Dein letztes Backup ist 31 Tage her.'],
    ['entries', 'Seit dem letzten Backup sind 21 Buchungen dazugekommen.'],
  ] as const)('nennt den Grund: %s', async (reason, text) => {
    const app = setupApp();
    vi.spyOn(app.useCases, 'getBackupReminder').mockResolvedValue({
      reason,
      daysSinceBackup: 31,
      entriesSinceBackup: 21,
    });
    renderApp('/', app);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe('[NFA-ZUV-06] Fehlerseite', () => {
  it('bietet bei einem unerwarteten Fehler Backup und Neuladen an', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = setupApp();
    vi.spyOn(app.useCases, 'getToday').mockImplementation(() => {
      throw new Error('kaputt');
    });
    renderApp('/', app);
    expect(
      await screen.findByRole('heading', { name: 'Da ist etwas schiefgelaufen.' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Backup exportieren' }));
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ reload } as unknown as Location);
    await user.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(reload).toHaveBeenCalled();
  });
});
