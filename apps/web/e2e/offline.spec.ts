import { expect, test } from './fixtures.ts';

test.describe('PWA', () => {
  test('[FA-APP-01] Manifest und Icons sind vorhanden', async ({ page }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = (await (await page.request.get(href ?? '')).json()) as {
      name: string;
      display: string;
      icons: { src: string; purpose?: string }[];
    };
    expect(manifest).toMatchObject({ name: 'Zeltzeit', display: 'standalone' });
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) {
      expect((await page.request.get(icon.src)).ok()).toBe(true);
    }
  });

  test('[NFA-KOM-04] [E2E-12] startet offline und speichert Eintragungen', async ({
    page,
    context,
    browserName,
  }) => {
    // Im WebKit von Playwright antwortet der Service Worker nicht, wenn das Netz mit
    // setOffline abgeschaltet ist; das Neuladen scheitert dort im Browser-Kern. Safari auf
    // echten iPhones startet offline; geprüft in der manuellen Release-Checkliste
    // (TESTKONZEPT.md, Abschnitt 7).
    test.skip(
      browserName === 'webkit',
      'Service Worker offline in Playwright-WebKit nicht nachstellbar',
    );
    await page.goto('./');
    // Warten, bis der Service Worker die App kontrolliert.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await expect(page.getByRole('link', { name: 'Einnahme', exact: true })).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/^333,00\s€$/);
    await context.setOffline(false);
  });
});
