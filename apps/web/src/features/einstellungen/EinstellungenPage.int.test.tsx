import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BackupError, isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

let downloads: { name: string; content: string }[] = [];

beforeEach(() => {
  downloads = [];
  const blobs = new Map<string, Blob>();
  // jsdom kennt createObjectURL nicht. Nur ergänzen, nicht URL ersetzen: den Konstruktor braucht der Router.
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
});

async function filledApp() {
  const app = setupApp();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  await app.useCases.addDayEntry({
    festId: fest.id,
    date: isoDate('2026-09-11'),
    amount: euro(333),
  });
  await app.useCases.addFestEntry({ festId: fest.id, category: 'bonus', amount: euro(55) });
  return app;
}

const fileOf = (content: string, name = 'backup.json') =>
  new File([content], name, { type: 'application/json' });

describe('[FA-DAT-01] Backup exportieren', () => {
  it('bietet alle Daten als JSON-Datei zum Speichern an', async () => {
    const user = userEvent.setup();
    renderApp('/einstellungen', await filledApp());

    expect(
      screen.getByText(/unverschlüsselt und enthält deine Verdienstdaten/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Backup exportieren' }));

    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    const [download] = downloads;
    expect(download?.name).toBe('zeltzeit-backup-2026-09-11.json');
    const backup = JSON.parse(download?.content ?? '') as {
      format: string;
      fests: unknown[];
      entries: unknown[];
    };
    expect(backup.format).toBe('zeltzeit-backup');
    expect(backup.fests).toHaveLength(1);
    expect(backup.entries).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('Backup gespeichert');
  });
});

describe('[FA-DAT-02] Backup wiederherstellen', () => {
  async function exported(): Promise<string> {
    const source = await filledApp();
    return JSON.stringify(await source.useCases.exportBackup());
  }

  it('fragt mit Inhalt des Backups nach und ersetzt dann alle Daten', async () => {
    const user = userEvent.setup();
    const backup = await exported();
    const target = setupApp();
    await target.useCases.createFest({ name: 'Wird ersetzt', kind: 'other' });
    const { router } = renderApp('/einstellungen', target);

    await user.upload(screen.getByLabelText('Backup wiederherstellen'), fileOf(backup));
    const dialog = await screen.findByRole('dialog', { name: 'Backup wiederherstellen' });
    expect(dialog).toHaveTextContent('Backup vom Fr 11.09.: 1 Fest und 2 Buchungen');

    await user.click(within(dialog).getByRole('button', { name: 'Ersetzen' }));
    expect(
      await screen.findByRole('heading', { name: 'Volksfest Musterstadt' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('status')).toHaveTextContent('Backup wiederhergestellt');
    expect((await target.useCases.getOverview()).fests.map((f) => f.fest.name)).toEqual([
      'Volksfest Musterstadt',
    ]);
  });

  it('ändert nichts, wenn abgebrochen wird', async () => {
    const user = userEvent.setup();
    const backup = await exported();
    const target = setupApp();
    renderApp('/einstellungen', target);
    await user.upload(screen.getByLabelText('Backup wiederherstellen'), fileOf(backup));
    await user.click(await screen.findByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect((await target.useCases.getOverview()).fests).toEqual([]);
  });

  it.each([
    ['{kaputt', 'Die Datei konnte nicht gelesen werden.'],
    ['{"format":"etwas"}', 'Diese Datei ist kein Zeltzeit-Backup.'],
    ['{"format":"zeltzeit-backup","schemaVersion":9}', 'aus einer neueren Version von Zeltzeit'],
    ['{"format":"zeltzeit-backup","schemaVersion":1}', 'Das Backup ist beschädigt'],
  ])('erklärt verständlich, warum %s nicht geht', async (content, message) => {
    const user = userEvent.setup();
    renderApp('/einstellungen');
    await user.upload(screen.getByLabelText('Backup wiederherstellen'), fileOf(content));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('meldet Fehler beim Übernehmen', async () => {
    const user = userEvent.setup();
    const backup = await exported();
    const target = setupApp();
    vi.spyOn(target.useCases, 'restoreBackup').mockRejectedValue(new BackupError('inconsistent'));
    renderApp('/einstellungen', target);
    await user.upload(screen.getByLabelText('Backup wiederherstellen'), fileOf(backup));
    await user.click(await screen.findByRole('button', { name: 'Ersetzen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Das Backup ist unvollständig');
  });

  it('meldet unerwartete Fehler beim Übernehmen als unlesbar', async () => {
    const user = userEvent.setup();
    const backup = await exported();
    const target = setupApp();
    vi.spyOn(target.useCases, 'restoreBackup').mockRejectedValue(new Error('Speicher voll'));
    renderApp('/einstellungen', target);
    await user.upload(screen.getByLabelText('Backup wiederherstellen'), fileOf(backup));
    await user.click(await screen.findByRole('button', { name: 'Ersetzen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('konnte nicht gelesen werden');
  });
});
