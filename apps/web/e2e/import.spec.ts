import { expect, test } from './fixtures.ts';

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

const importFile = (content: unknown) => ({
  name: 'import.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(content)),
});

test('[FA-DAT-09] Daten importieren fügt hinzu und überspringt beim zweiten Mal', async ({
  page,
}) => {
  await page.goto('./#/einstellungen');
  await page.getByLabel('Import-Datei wählen').setInputFiles(importFile(sample));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('1 Fest mit 3 Buchungen werden hinzugefügt.');
  await dialog.getByRole('button', { name: 'Hinzufügen' }).click();

  await page.getByRole('link', { name: /Volksfest Musterstadt/ }).click();
  await expect(page.getByTestId('net')).toHaveText(/^1\.287,00\s€$/);

  await page.goto('./#/einstellungen');
  await page.getByLabel('Import-Datei wählen').setInputFiles(importFile(sample));
  await expect(page.getByRole('dialog')).toContainText('Alle Feste aus der Datei gibt es schon.');
});
