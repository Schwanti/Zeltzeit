import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

async function createFest(page: Page, name: string) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

/** Betrag ins Betragsfeld tippen (Zahlentastatur des Handys). */
async function tap(page: Page, keys: string) {
  await page.getByLabel('Betrag', { exact: true }).fill(keys);
}

test.describe('Eintragen', () => {
  test('[E2E-02] nach der Schicht: Betrag tippen und speichern', async ({ page }) => {
    await createFest(page, 'Volksfest Musterstadt');

    // Tap 1: „Schicht eintragen“ – Betrag tippen (Feld ist fokussiert) – Tap 2: „Speichern“.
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
    await tap(page, '123');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // 250 + 600 + 37,50 = 887,50 brutto; −15 Abzug; Steuer zählt nicht.
    await expect(page.getByTestId('gross')).toHaveText(/^≈ 887,50\s€$/);
    await expect(page.getByText('Läuft seit Fr 05.06. · 3 Arbeitstage')).toBeVisible();
    await expect(page.getByText('Netto', { exact: true }).locator('..')).toContainText('872,50');

    // [E2E-22] Dashboard „Dein Jahr“ und Auswertung zeigen dieselbe Summe.
    await expect(page.getByTestId('dashboard-net')).toHaveText(/872,50/);
    await page.getByRole('link', { name: 'Alle Zahlen in der Auswertung' }).click();
    await expect(page.getByTestId('reports-total')).toHaveText(/872,50/);
    await page.goBack();

    await page.reload();
    await expect(page.getByTestId('gross')).toHaveText(/^≈ 887,50\s€$/);
  });
});
