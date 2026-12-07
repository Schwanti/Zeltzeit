import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

/** Betrag ins Betragsfeld tippen (Zahlentastatur des Handys). */
async function tap(page: Page, keys: string) {
  await page.getByLabel('Betrag', { exact: true }).fill(keys);
}

/** Erfundenes Fest mit einem Tag zu 333 €. */
async function festWithDay(page: Page) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await tap(page, '333');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();
  await expect(page.getByTestId('net')).toHaveText(/^333,00\s€$/);
}

test.describe('Bearbeiten, Löschen und Fest-Status', () => {
  test('[FA-BUC-07] [E2E-14] Buchung bearbeiten, löschen und zurückholen', async ({ page }) => {
    await festWithDay(page);

    await page.getByRole('link', { name: /Tagesverdienst/ }).click();
    await tap(page, '334');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('net')).toHaveText(/^334,00\s€$/);

    await page.getByRole('link', { name: /Tagesverdienst/ }).click();
    await page.getByRole('button', { name: 'Buchung löschen' }).click();
    await expect(page.getByText('Noch keine Tage eingetragen.')).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByTestId('net')).toHaveText(/^334,00\s€$/);
  });

  test('[FA-SCH-08] [E2E-21] Tag bearbeiten: Uhrzeiten, Rolle, ausgefallen, löschen', async ({
    page,
  }) => {
    await festWithDay(page);

    await page.getByRole('region', { name: 'Tage' }).getByRole('link').first().click();
    await page.getByLabel('Von').fill('18:00');
    await page.getByLabel('Bis').fill('01:30');
    await expect(page.getByTestId('shift-duration')).toHaveText(/7,5 Std\./);
    await page.getByRole('button', { name: /^Rollen/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Rollen' });
    await sheet.getByText('Abräumer', { exact: true }).click();
    await sheet.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByTestId('tag-values')).toHaveText('Abräumer');
    await page.getByRole('switch', { name: 'Ausgefallen' }).check();
    await page.getByRole('button', { name: 'Speichern' }).click();

    const days = page.getByRole('region', { name: 'Tage' });
    await expect(days.getByText('18:00\u201301:30 · Abräumer · Ausgefallen')).toBeVisible();
    await expect(page.getByText('Arbeitstage', { exact: true }).locator('xpath=..')).toContainText(
      '0',
    );

    await days.getByRole('link').first().click();
    await page.getByRole('button', { name: 'Tag löschen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tag löschen' }).click();
    await expect(page.getByText('Noch keine Tage eingetragen.')).toBeVisible();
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
    await expect(page.getByTestId('fest-status')).toHaveText('Nachzahlung offen');

    // Auf „Heute“ erscheint der Hinweis.
    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Heute' })
      .click();
    await expect(
      page
        .getByRole('list', { name: '1 Fest wartet auf die Nachzahlung' })
        .getByRole('link', { name: 'Volksfest Musterstadt' }),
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
    await expect(page.getByTestId('fest-status')).toHaveText('Läuft');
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
