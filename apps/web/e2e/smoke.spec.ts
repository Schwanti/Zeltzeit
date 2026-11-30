import { expect, test } from './fixtures.ts';

test.describe('Smoke-Test', () => {
  test('[E2E-18] App startet ohne Fehler und ohne Fremdanfragen', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle('Zeltzeit');
    await expect(page.getByRole('heading', { level: 1, name: 'Zeltzeit' })).toBeVisible();
  });

  test('läuft mit deutscher Sprache und Zeitzone Europe/Berlin', async ({ page }) => {
    await page.goto('/');

    const { locale, timeZone } = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions());
    expect(locale).toBe('de-DE');
    expect(timeZone).toBe('Europe/Berlin');
  });
});
