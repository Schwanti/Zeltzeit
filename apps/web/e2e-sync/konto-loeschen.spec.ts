/** Konto löschen gegen eine lokale Supabase (E2E-26, FA-KON-07). Daten erfunden. */
import { expect, test } from '../e2e/fixtures.ts';

const PASSWORD = 'ein-langes-test-passwort';

// Die Anmeldung mit dem gelöschten Konto lehnt der Server ab, ebenso das Widerrufen der
// Sitzung, die es dann nicht mehr gibt; beides meldet der Browser in der Konsole.
test.use({ expectedConsoleErrors: [/status of 40[0-4]/] });

test('[E2E-26] [FA-KON-07] Konto löschen entfernt Daten und Anmeldung', async ({ page }) => {
  const email = `loeschen-${String(Date.now())}@example.com`;
  const openTab = (name: string) =>
    page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name }).click();
  const signUp = async () => {
    await page.getByRole('button', { name: 'Neues Konto anlegen' }).click();
    await page.getByLabel('E-Mail').fill(email);
    await page.getByLabel('Passwort').fill(PASSWORD);
    await page.getByRole('button', { name: 'Konto anlegen' }).click();
    await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  };

  await page.goto('./');
  await signUp();
  await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await openTab('Einstellungen');
  await page.getByRole('button', { name: 'Jetzt abgleichen' }).click();
  await expect(page.getByRole('list', { name: 'Sicherungen im Konto' })).toContainText(/1 Fest/);

  await page.getByRole('button', { name: 'Konto löschen' }).click();
  await page.getByLabel('Bestätigung').fill('LÖSCHEN');
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click();
  await expect(page.getByText('Dein Konto und alle Daten darin sind gelöscht.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('zeltzeit-auth'))).toBeNull();

  // Auch nach dem Neuladen abgemeldet; die alten Zugangsdaten gelten nicht mehr.
  await page.reload();
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort stimmt nicht.');

  // Dieselbe Adresse kann neu anfangen und findet nichts Altes vor.
  await signUp();
  await openTab('Heute');
  await expect(page.getByText('Gerade läuft kein Fest.')).toBeVisible();
});
