import { devices } from '@playwright/test';
import { expect, test } from './fixtures.ts';

/** App installieren (FA-APP-07): auf dem iPhone mit Anleitung, weil es keinen Dialog gibt. */
test.describe('App installieren', () => {
  test.use({ userAgent: devices['iPhone 14'].userAgent });

  test('[FA-APP-07] iPhone: Hinweis mit Anleitung, weggeklickt bleibt er weg, Einstellungen behalten ihn', async ({
    page,
  }) => {
    await page.goto('./');
    const hint = page.getByRole('region', { name: 'Zeltzeit als App' });
    await expect(hint).toContainText('„Zum Home-Bildschirm“');

    await hint.getByRole('button', { name: 'Verstanden' }).click();
    await expect(hint).toBeHidden();
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
    await expect(hint).toBeHidden();

    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('region', { name: 'App installieren' })).toContainText(
      '„Zum Home-Bildschirm“',
    );
  });
});
