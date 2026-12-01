/**
 * Abgleich mit zwei Geräten gegen eine lokale Supabase (E2E-23, FA-SYN-01/02/05).
 * Zwei getrennte Browser-Kontexte sind zwei Geräte mit demselben Konto. Daten erfunden.
 */
import type { Browser, Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures.ts';

const PASSWORD = 'ein-langes-test-passwort';

async function device(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('./');
  return { context, page };
}

async function signIn(page: Page, email: string) {
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
}

async function syncNow(page: Page) {
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Einstellungen' })
    .click();
  await page.getByRole('button', { name: 'Jetzt abgleichen' }).click();
  await expect(page.getByTestId('sync-status')).toHaveText(/^Abgeglichen um/);
}

test('[E2E-23] [FA-SYN-02] offline auf einem Gerät eintragen, auf dem anderen sehen', async ({
  browser,
}) => {
  const email = `geraete-${String(Date.now())}@example.com`;

  // Gerät A: Konto anlegen (lokale Supabase ohne Bestätigung per E-Mail) und eintragen.
  const a = await device(browser);
  await a.page.getByRole('button', { name: 'Neues Konto anlegen' }).click();
  await a.page.getByLabel('E-Mail').fill(email);
  await a.page.getByLabel('Passwort').fill(PASSWORD);
  await a.page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(a.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await a.page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
  await a.page.getByLabel('Name').fill('Volksfest Musterstadt');
  await a.page.getByRole('button', { name: 'Fest anlegen' }).click();
  await a.page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await a.page.getByLabel('Betrag', { exact: true }).fill('333');
  await a.page.getByRole('button', { name: 'Speichern' }).click();
  await expect(a.page.getByTestId('gross')).toHaveText(/^333,00/);
  await syncNow(a.page);
  // [FA-DAT-06] Nach dem Abgleich liegt eine automatische Sicherung im Konto.
  await expect(a.page.getByRole('list', { name: 'Sicherungen im Konto' })).toContainText(/1 Fest/);

  // Gerät B: anmelden, das Fest ist da.
  const b = await device(browser);
  await signIn(b.page, email);
  await expect(b.page.getByTestId('gross')).toHaveText(/^333,00/);

  // Gerät B offline: eintragen, Hinweis erscheint; wieder online: hochgeladen.
  await b.context.setOffline(true);
  await b.page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await b.page.getByLabel('Betrag', { exact: true }).fill('111');
  await b.page.getByRole('radio', { name: /^Gestern,/ }).check({ force: true });
  await b.page.getByRole('button', { name: 'Speichern' }).click();
  await expect(b.page.getByRole('link', { name: /Nicht abgeglichen/ })).toBeVisible();
  await b.context.setOffline(false);
  await b.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(b.page.getByRole('link', { name: /Nicht abgeglichen/ })).toHaveCount(0);

  // Gerät A sieht beide Beträge.
  await syncNow(a.page);
  await a.page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Heute' })
    .click();
  await expect(a.page.getByTestId('gross')).toHaveText(/^444,00/);

  await a.context.close();
  await b.context.close();
});
