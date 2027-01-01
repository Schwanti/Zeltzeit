import type { Page } from '@playwright/test';
import { expect, settle, test } from './fixtures.ts';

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

    // Tap 1: „Einnahme“ – Betrag tippen (Feld ist fokussiert) – Tap 2: „Speichern“.
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await tap(page, '480');
    await page.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByTestId('gross')).toHaveText(/^480,00\s€$/);
    await expect(page.getByTestId('workdays')).toHaveText('1');
  });

  test('[E2E-03] ein Fest mit Tagen, Sammelbuchung, Abzug und Nachzahlung', async ({ page }) => {
    // „Dein Jahr“ zeigt das laufende Jahr; die Tage unten liegen in 2026.
    await page.clock.setFixedTime(new Date('2026-06-08T12:00:00'));
    await createFest(page, 'Kellerfest Beispielhausen');

    // Freitag als Tagesverdienst über „Anderes Datum“.
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByRole('radio', { name: 'Andere Tage' }).check({ force: true });
    await expect(page.getByRole('radio', { name: 'Anderes Datum' })).toBeChecked();
    await page.locator('input[type="date"]').fill('2026-06-05');
    await tap(page, '250');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // Samstag und Sonntag zusammen, geschätzt.
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByRole('radio', { name: 'Andere Tage' }).check({ force: true });
    await page.getByRole('radio', { name: 'Mehrere Tage' }).check({ force: true });
    await page.getByLabel('Von').fill('2026-06-06');
    await page.getByLabel('Bis').fill('2026-06-07');
    await page.getByText('Mehr Angaben').click();
    await page.getByRole('switch', { name: 'Betrag ist geschätzt' }).check();
    await tap(page, '600');
    await expect(page.getByText('Zusammen für 2 Tage · je 300,00 €')).toBeVisible();
    await page.getByRole('button', { name: 'Für 2 Tage speichern' }).click();

    // Trinkgeld an die Küche am Samstag, direkt über „Ausgabe“.
    await page.getByRole('link', { name: 'Ausgabe', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Ausgabe' })).toBeChecked();
    await page.getByRole('radio', { name: 'Andere Tage' }).check({ force: true });
    await page.locator('input[type="date"]').fill('2026-06-06');
    await expect(page.getByTestId('category-value')).toHaveText('Trinkgeld abgegeben');
    await tap(page, '15');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // Nachzahlung und Steuer-Info auf Fest-Ebene, über das Fest-Detail.
    await page.getByRole('link', { name: 'Details zu Kellerfest Beispielhausen' }).click();
    await page.getByRole('link', { name: 'Posten hinzufügen' }).click();
    await tap(page, '37,50');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('link', { name: 'Details zu Kellerfest Beispielhausen' }).click();
    await page.getByRole('link', { name: 'Posten hinzufügen' }).click();
    await page.getByRole('button', { name: /^Kategorie/ }).click();
    await settle(page); // Das Blatt fährt von unten ein.
    // Die Wahl schließt das Blatt; deshalb klicken statt „check“.
    await page.getByRole('radio', { name: /Einbehaltene Steuer/ }).click({ force: true });
    await expect(page.getByTestId('category-value')).toHaveText('Einbehaltene Steuer');
    await tap(page, '123');
    await page.getByRole('button', { name: 'Speichern' }).click();

    // 250 + 600 + 37,50 = 887,50 brutto; −15 Abzug; Steuer zählt nicht.
    await expect(page.getByTestId('gross')).toHaveText(/^≈\s887,50\s€$/);
    await expect(page.getByText('Läuft seit Fr 05.06.')).toBeVisible();
    await expect(page.getByTestId('workdays')).toHaveText('3');
    await expect(page.getByText('Netto', { exact: true }).locator('..')).toContainText('872,50');

    // [E2E-22] Dashboard „Dein Jahr“ und Auswertung zeigen dieselbe Summe.
    await expect(page.getByTestId('dashboard-net')).toHaveText(/872,50/);
    await page.getByRole('link', { name: 'Alle Zahlen in der Auswertung' }).click();
    await expect(page.getByTestId('reports-total')).toHaveText(/872,50/);
    await page.goBack();

    await page.reload();
    await expect(page.getByTestId('gross')).toHaveText(/^≈\s887,50\s€$/);
  });

  test('[FA-BUC-10] Weihnachtsmarkt: Stunden × Stundenlohn, Satz wird gemerkt', async ({
    page,
  }) => {
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Weihnachtsmarkt Musterstadt');
    await page.getByLabel('Art').selectOption({ label: 'Weihnachtsmarkt' });
    await page.getByLabel('Vergütung').selectOption({ label: 'Stundenlohn und Trinkgeld' });
    await page.getByRole('button', { name: 'Fest anlegen' }).click();

    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Betrag direkt eingeben' })).toBeVisible();
    // Reihenfolge egal: erst der Stundenlohn, dann die Stunden.
    await page.getByLabel('Stundenlohn').fill('13,50');
    await page.getByLabel('Stunden', { exact: true }).fill('6,5');
    await expect(page.getByTestId('computed-amount')).toHaveText(/^87,75\s€$/);
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/^87,75\s€$/);

    // Am nächsten Tag ist der Stundenlohn vorbelegt; Gesamtbetrag geht weiterhin.
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByLabel('Stundenlohn')).toHaveValue('13,50');
    await page.getByRole('button', { name: 'Betrag direkt eingeben' }).click();
    await page.getByRole('radio', { name: /^Gestern,/ }).check({ force: true });
    await page.getByLabel('Betrag', { exact: true }).fill('100');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/^187,75\s€$/);
  });

  test('[FA-BUC-13] Endbetrag: nur der Betrag, Uhrzeiten optional dazu', async ({ page }) => {
    await createFest(page, 'Volksfest Musterstadt');

    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Aus Stunden berechnen' })).toHaveCount(0);
    await tap(page, '250');
    await page.getByText('Mehr Angaben').click();
    await page.getByLabel('Von').fill('18:00');
    await page.getByLabel('Bis').fill('01:30');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/^250,00\s€$/);

    // Am selben Tag sind die Zeiten beim nächsten Eintrag vorausgefüllt.
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByText('18:00–01:30')).toBeVisible();
  });
});
