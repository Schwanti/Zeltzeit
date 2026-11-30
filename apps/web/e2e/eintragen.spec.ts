import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

async function createFest(page: Page, name: string) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function tap(page: Page, keys: string) {
  const keypad = page.getByRole('group', { name: 'Zahlentastatur' });
  for (const key of keys) {
    await keypad.getByRole('button', { name: key === ',' ? 'Komma' : key, exact: true }).click();
  }
}

test.describe('Eintragen', () => {
  test('[E2E-02] nach der Schicht: Betrag tippen und speichern', async ({ page }) => {
    await createFest(page, 'Volksfest Musterstadt');

    // Tap 1: „Schicht eintragen“ – Ziffern – Tap 2: „Speichern“.
    await page.getByRole('link', { name: 'Schicht eintragen' }).click();
    await tap(page, '480');
    await page.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByTestId('gross')).toHaveText(/^480,00\s€$/);
    await expect(page.getByText('1 Arbeitstag', { exact: false })).toBeVisible();
  });

  test('[E2E-03] ein Fest mit Tagen, Sammelbuchung, Abzug und Nachzahlung', async ({ page }) => {
    await createFest(page, 'Kellerfest Beispielhausen');

    // Freitag als Tagesverdienst über „Anderes Datum“.
    await page.getByRole('link', { name: 'Schicht eintragen' }).click();
    await page.getByRole('radio', { name: 'Anderes Datum' }).check({ force: true });
    await page.locator('input[type="date"]').fill('2026-06-05');
    await tap(page, '250');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // Samstag und Sonntag zusammen, geschätzt.
    await page.getByRole('link', { name: 'Schicht eintragen' }).click();
    await page.getByRole('radio', { name: 'Mehrere Tage' }).check({ force: true });
    await page.getByLabel('Von').fill('2026-06-06');
    await page.getByLabel('Bis').fill('2026-06-07');
    await page.getByRole('switch', { name: 'Betrag ist geschätzt' }).check();
    await tap(page, '600');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // Trinkgeld an die Küche am Samstag.
    await page.getByRole('link', { name: 'Schicht eintragen' }).click();
    await page.getByRole('radio', { name: 'Anderes Datum' }).check({ force: true });
    await page.locator('input[type="date"]').fill('2026-06-06');
    await page.getByRole('radio', { name: 'Trinkgeld abgegeben' }).check({ force: true });
    await tap(page, '15');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // Nachzahlung und Steuer-Info auf Fest-Ebene.
    await page.getByRole('link', { name: 'Fest-Posten hinzufügen' }).click();
    await tap(page, '37,50');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('link', { name: 'Fest-Posten hinzufügen' }).click();
    await page.getByRole('radio', { name: 'Einbehaltene Steuer' }).check({ force: true });
    await tap(page, '140');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // 250 + 600 + 37,50 = 887,50 brutto; −15 Abzug; Steuer zählt nicht.
    await expect(page.getByTestId('gross')).toHaveText(/^≈ 887,50\s€$/);
    await expect(page.getByText('Läuft seit Fr 05.06. · 3 Arbeitstage')).toBeVisible();
    await expect(page.getByText('Netto').locator('..')).toContainText('872,50');

    await page.reload();
    await expect(page.getByTestId('gross')).toHaveText(/^≈ 887,50\s€$/);
  });
});
