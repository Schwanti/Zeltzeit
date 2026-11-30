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
});
