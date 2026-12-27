/**
 * E2E-28: Die App verhält sich beim Wechseln und Antippen wie eine App
 * (NFA-BED-07 Scrollposition, NFA-BED-08 gedrückter Zustand).
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const FESTS = 14;

async function createFests(page: Page) {
  for (let index = 1; index <= FESTS; index += 1) {
    const name = `Fest Musterstadt ${String(index)}`;
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Scrollt so weit wie möglich nach unten und liefert die erreichte Position. */
async function scrollDown(page: Page): Promise<number> {
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const position = await scrollY(page);
  expect(position).toBeGreaterThan(50);
  return position;
}

test.describe('App-Gefühl', () => {
  test('[E2E-28][NFA-BED-07] Zurück führt an die alte Stelle, ein anderer Bereich beginnt oben', async ({
    page,
  }) => {
    // Kleiner Bildschirm, damit auch „Einstellungen“ sicher länger als die Anzeige ist.
    await page.setViewportSize({ width: 390, height: 600 });
    await createFests(page);
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    await nav.getByRole('link', { name: 'Feste' }).click();
    const search = page.getByRole('searchbox');
    await expect(search).toBeVisible();

    const position = await scrollDown(page);
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Fest Musterstadt/ })
      .last()
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Fest' })).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(0);
    await expect(nav.getByRole('link', { name: 'Feste' })).toHaveAttribute('aria-current', 'true');

    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(search).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(position);

    await nav.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(0);
  });

  test('[E2E-28][NFA-BED-07] Filtern lässt die Seite stehen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await createFests(page);
    await page.goto('./#/feste');
    await expect(page.getByRole('searchbox')).toBeVisible();
    await page.evaluate(() => {
      window.scrollTo(0, 40);
    });
    // Ohne Fokus ändern: Beim Tippen rückt der Browser das Feld selbst ins Bild, hier zählt
    // nur, was die App tut.
    await page.getByRole('searchbox').evaluate((input: HTMLInputElement) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        'Muster',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page).toHaveURL(/q=Muster$/);
    expect(await scrollY(page)).toBe(40);
  });

  test('[E2E-28][NFA-BED-08] Knöpfe und Zeilen reagieren sichtbar auf Drücken', async ({
    page,
  }) => {
    await page.goto('./');
    const row = page.getByRole('link', { name: /Neues Fest anlegen/ });
    const background = () => row.evaluate((el) => getComputedStyle(el).backgroundColor);
    await row.hover();
    await page.mouse.down();
    await expect.poll(background).not.toBe('rgba(0, 0, 0, 0)');
    // Direkt loslassen: Den Zeiger wegzubewegen würde in Safari den Link ziehen.
    await page.mouse.up();
    await expect(page.getByLabel('Name')).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const tab = nav.getByRole('link', { name: 'Feste' });
    await tab.hover();
    const opacity = () => tab.evaluate((el) => Number(getComputedStyle(el).opacity));
    await expect.poll(opacity).toBe(1);
    await page.mouse.down();
    await expect.poll(opacity).toBeLessThan(1);
    await page.mouse.up();
    await expect.poll(opacity).toBe(1);
  });
});
