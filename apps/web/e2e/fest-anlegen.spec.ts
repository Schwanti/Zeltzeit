import { expect, test } from './fixtures.ts';

test.describe('Fest anlegen', () => {
  test('[E2E-01] erster Start: leerer Zustand, Fest anlegen, auf „Heute“ sehen', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByText('Gerade läuft kein Fest.')).toBeVisible();

    await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Neues Fest' })).toBeVisible();
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByLabel('Art').selectOption({ label: 'Volksfest / Bierzelt' });
    await page.getByRole('button', { name: 'Fest anlegen' }).click();

    await expect(page.getByRole('heading', { name: 'Volksfest Musterstadt' })).toBeVisible();
    await expect(page.getByTestId('gross')).toHaveText(/^0,00\s€$/);
  });

  test('[E2E-09] Daten bleiben nach dem Neuladen erhalten', async ({ page }) => {
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Kellerfest Beispielhausen');
    await page.getByLabel('Art').selectOption({ label: 'Kellerfest' });
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await expect(page.getByRole('heading', { name: 'Kellerfest Beispielhausen' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Kellerfest Beispielhausen' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Feste' })
      .click();
    // Erst auf die Feste-Seite warten: „Heute“ zeigt das Fest ebenfalls als Link.
    await expect(page).toHaveURL(/#\/feste$/);
    await expect(page.getByRole('link', { name: /^Details zu/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Kellerfest Beispielhausen/ })).toBeVisible();
  });

  test('[FA-FEST-02] Fest bearbeiten', async ({ page }) => {
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Fest');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await page.getByRole('link', { name: 'Details zu Fest' }).click();
    await page.getByRole('link', { name: 'Fest bearbeiten' }).click();

    await page.getByLabel('Name').fill('Hochzeit Familie Muster');
    await page.getByLabel('Art').selectOption({ label: 'Hochzeit' });
    await page.getByLabel('Vergütung').selectOption({ label: 'Stundenlohn und Trinkgeld' });
    await page.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByRole('heading', { name: 'Hochzeit Familie Muster' })).toBeVisible();
  });
});
