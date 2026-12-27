/** Impressum und Datenschutzerklärung als eigene Seiten (E2E-27, FA-APP-08). */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures.ts';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`[E2E-27] [FA-APP-08] aus den Einstellungen erreichbar und barrierefrei (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./#/einstellungen');
    // Auch wenn der Service Worker die Seiten ausliefert, darf nicht die App erscheinen.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole('link', { name: 'Datenschutz' }).click();
    for (const name of ['Datenschutz', 'Impressum']) {
      if (name === 'Impressum') await page.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    }
    await page.getByRole('link', { name: 'Zurück zu Zeltzeit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  });
}
