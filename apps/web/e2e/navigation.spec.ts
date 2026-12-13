import { expect, test } from './fixtures.ts';

const SCREENS = [
  { name: 'Feste', hash: '#/feste' },
  { name: 'Auswertung', hash: '#/auswertung' },
  { name: 'Einstellungen', hash: '#/einstellungen' },
  { name: 'Heute', hash: '#/' },
] as const;

test.describe('Navigation', () => {
  test('wechselt über die untere Navigation zwischen allen Bildschirmen', async ({ page }) => {
    await page.goto('./');
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });

    for (const { name, hash } of SCREENS) {
      await nav.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
      expect(new URL(page.url()).hash).toBe(hash);
    }
  });

  test('[ADR 0004] Hash-Adressen funktionieren auch nach dem Neuladen', async ({ page }) => {
    await page.goto('./#/auswertung');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Auswertung' })).toBeVisible();
  });

  test('[NFA-KOM-03] kein horizontales Scrollen bei 320 px Breite', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('./');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  });

  test('[NFA-BED-01] „Einnahme | Ausgabe“ sitzt direkt auf der Navigation, auch mit iPhone-Balken', async ({
    page,
  }) => {
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();

    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const income = page.getByRole('link', { name: 'Einnahme', exact: true });
    // Erst messen, wenn die Fest-Seite steht: vorher kann die Leiste noch ohne Maße sein.
    await expect(page).toHaveURL(/#\/feste\/[^/]+$/);
    await expect(income).toBeVisible();
    // Ohne und mit Abstand zum Home-Balken (iPhone: 34 px).
    for (const safeBottom of ['0px', '34px']) {
      await page.evaluate((value) => {
        document.documentElement.style.setProperty('--safe-bottom', value);
      }, safeBottom);
      // Neu messen, bis die Leiste gezeichnet ist: Direkt nach dem Wechsel auf die Fest-Seite
      // kann sie für einen Moment noch ohne Maße sein.
      const gap = async () => {
        const bar = await income.evaluate((el) =>
          (el.parentElement as HTMLElement).getBoundingClientRect(),
        );
        const navBox = await nav.evaluate((el) => el.getBoundingClientRect());
        return Math.round(navBox.top) - Math.round(bar.bottom);
      };
      await expect.poll(gap, { message: `Abstand ${safeBottom}` }).toBe(0);
      const navBox = await nav.evaluate((el) => el.getBoundingClientRect());
      expect(Math.round(navBox.bottom)).toBe(page.viewportSize()?.height);
    }
  });
});
