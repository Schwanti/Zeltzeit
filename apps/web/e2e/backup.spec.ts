import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures.ts';

test.describe('Backup', () => {
  test('[E2E-10] Backup exportieren und in einem leeren Browser wiederherstellen', async ({
    page,
    browser,
    baseURL,
  }) => {
    // Erfundenes Fest mit einem Tag anlegen.
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/^333,00\s€$/);

    // Exportieren.
    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Einstellungen' })
      .click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Backup exportieren' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^zeltzeit-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = await download.path();
    const backup = JSON.parse(await readFile(file, 'utf8')) as { format: string };
    expect(backup.format).toBe('zeltzeit-backup');

    // Neuer, leerer Browser-Kontext (wie ein anderes Handy).
    const context = await browser.newContext({ baseURL: baseURL ?? '' });
    const other = await context.newPage();
    await other.goto('./#/einstellungen');
    await other.getByLabel('Backup wiederherstellen').setInputFiles(file);
    const dialog = other.getByRole('dialog');
    await expect(dialog).toContainText('1 Fest und 1 Buchung');
    await dialog.getByRole('button', { name: 'Ersetzen' }).click();
    await expect(other.getByRole('heading', { name: 'Volksfest Musterstadt' })).toBeVisible();
    await expect(other.getByTestId('gross')).toHaveText(/^333,00\s€$/);
    await context.close();
  });

  test('[E2E-11] kaputtes Backup ändert nichts', async ({ page }) => {
    await page.goto('./#/einstellungen');
    await page.getByLabel('Backup wiederherstellen').setInputFiles({
      name: 'kaputt.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"zeltzeit-backup","schemaVersion":1}'),
    });
    await expect(page.getByRole('alert')).toContainText('Das Backup ist beschädigt');
    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Feste' })
      .click();
    await expect(page.getByText('Noch keine Feste.')).toBeVisible();
  });
});
