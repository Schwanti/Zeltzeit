import { expect, test } from './fixtures.ts';

test.describe('Smoke-Test', () => {
  test('[E2E-18] App startet ohne Fehler und ohne Fremdanfragen', async ({ page }) => {
    await page.goto('./');

    await expect(page).toHaveTitle('Zeltzeit');
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  });

  test('läuft mit deutscher Sprache und Zeitzone Europe/Berlin', async ({ page }) => {
    await page.goto('./');

    const { locale, timeZone } = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions());
    expect(locale).toBe('de-DE');
    expect(timeZone).toBe('Europe/Berlin');
  });
});

test('[NFA-SIC-03] Content Security Policy ist gesetzt und streng', async ({ page }) => {
  await page.goto('./');
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(policy).toContain("script-src 'self'");
  // Lokaler Modus der E2E-Tests: keine Verbindung nach außen erlaubt.
  expect(policy).toContain("connect-src 'self';");
  expect(policy).not.toContain('unsafe');
});
