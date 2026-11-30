import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

async function tap(page: Page, keys: string) {
  const keypad = page.getByRole('group', { name: 'Zahlentastatur' });
  for (const key of keys) {
    await keypad.getByRole('button', { name: key === ',' ? 'Komma' : key, exact: true }).click();
  }
}

/** Erfundenes Fest mit einem Tag zu 333 €. */
async function festWithDay(page: Page) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await page.getByRole('link', { name: 'Schicht eintragen' }).click();
  await tap(page, '333');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('link', { name: 'Volksfest Musterstadt' }).click();
  await expect(page.getByTestId('net')).toHaveText(/^333,00\s€$/);
}

test.describe('Bearbeiten, Löschen und Fest-Status', () => {
  test('[FA-BUC-07] [E2E-14] Buchung bearbeiten, löschen und zurückholen', async ({ page }) => {
    await festWithDay(page);

    await page.getByRole('link', { name: /Tagesverdienst/ }).click();
    await page.getByRole('button', { name: 'Letzte Ziffer löschen' }).click();
    await tap(page, '4');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('net')).toHaveText(/^334,00\s€$/);

    await page.getByRole('link', { name: /Tagesverdienst/ }).click();
    await page.getByRole('button', { name: 'Buchung löschen' }).click();
    await expect(page.getByText('Noch keine Tage eingetragen.')).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByTestId('net')).toHaveText(/^334,00\s€$/);
  });

  test('[E2E-06] Fest beenden, Nachzahlung eintragen, abschließen, wieder öffnen', async ({
    page,
  }) => {
    await festWithDay(page);

    await page.getByRole('button', { name: 'Fest beenden' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Ja, Nachzahlung kommt noch' })
      .click();
    await expect(page.getByText('Nachzahlung offen · Volksfest / Bierzelt')).toBeVisible();

    // Auf „Heute“ erscheint der Hinweis.
    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Heute' })
      .click();
    await expect(
      page.getByRole('link', { name: '1 Fest wartet auf die Nachzahlung' }),
    ).toBeVisible();
    await page.goBack();

    await page.getByRole('link', { name: /Nachzahlung eintragen/ }).click();
    await tap(page, '66');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('button', { name: 'Fest abschließen' }).click();

    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Feste' })
      .click();
    await expect(page.getByText(/Abgeschlossen/)).toBeVisible();
    await page.getByRole('link', { name: /Volksfest Musterstadt/ }).click();
    await expect(page.getByTestId('net')).toHaveText(/^399,00\s€$/);

    await page.getByRole('button', { name: 'Wieder öffnen' }).click();
    await expect(page.getByText('Läuft · Volksfest / Bierzelt')).toBeVisible();
  });

  test('[FA-FEST-03] Fest löschen mit Rückfrage', async ({ page }) => {
    await festWithDay(page);
    await page.getByRole('button', { name: 'Fest löschen' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('mit 1 Tag und 1 Buchung gelöscht');
    await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
    await expect(page.getByText('Noch keine Feste.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Noch keine Feste.')).toBeVisible();
  });
});
