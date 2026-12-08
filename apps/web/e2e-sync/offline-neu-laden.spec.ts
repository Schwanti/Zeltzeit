/**
 * Offline neu laden mit abgelaufener Sitzung gegen eine lokale Supabase (E2E-25,
 * FA-KON-02, NFA-KOM-04). Daten erfunden.
 */
import { expect, test } from '../e2e/fixtures.ts';

const PASSWORD = 'ein-langes-test-passwort';

// Ohne Netz scheitert die Erneuerung der Sitzung; das meldet der Browser in der Konsole.
test.use({ expectedConsoleErrors: [/net::ERR_INTERNET_DISCONNECTED/] });

test('[E2E-25] [FA-KON-02] [NFA-KOM-04] offline mit abgelaufener Sitzung ansehen, eintragen und danach hochladen', async ({
  page,
  context,
}) => {
  const email = `offline-${String(Date.now())}@example.com`;

  await page.goto('./');
  await page.getByRole('button', { name: 'Neues Konto anlegen' }).click();
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await page.getByLabel('Betrag', { exact: true }).fill('333');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByTestId('gross')).toHaveText(/^333,00/);
  await expect(page.getByRole('link', { name: /Nicht abgeglichen/ })).toHaveCount(0);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  // Die App war länger zu: Das Zugangs-Token ist abgelaufen und muss erneuert werden.
  await page.evaluate(() => {
    const key = 'zeltzeit-auth';
    const session = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    session['expires_at'] = Math.floor(Date.now() / 1000) - 60;
    localStorage.setItem(key, JSON.stringify(session));
  });

  // Ohne Netz neu laden: letzter Stand statt Anmeldeseite, Eintragen geht.
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await expect(page.getByTestId('gross')).toHaveText(/^333,00/);
  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await page.getByLabel('Betrag', { exact: true }).fill('111');
  await page.getByRole('radio', { name: /^Gestern,/ }).check({ force: true });
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('link', { name: /Nicht abgeglichen/ })).toBeVisible();

  // Wieder Netz: Sitzung wird erneuert, die Änderung hochgeladen.
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('link', { name: /Nicht abgeglichen/ })).toHaveCount(0);

  // Ein zweites Gerät sieht beide Beträge.
  const other = await page.context().browser()?.newContext();
  if (!other) throw new Error('Kein Browser');
  const second = await other.newPage();
  await second.goto('./');
  await second.getByLabel('E-Mail').fill(email);
  await second.getByLabel('Passwort').fill(PASSWORD);
  await second.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(second.getByTestId('gross')).toHaveText(/^444,00/);
  await other.close();
});
