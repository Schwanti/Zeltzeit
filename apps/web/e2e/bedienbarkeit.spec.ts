/**
 * Bedienbarkeit am Handy: Touch-Ziele (NFA-BAR-02) und große Systemschrift (NFA-BAR-04).
 * Gemessen im gerenderten Layout, weil jsdom keine Größen kennt. Alle Daten sind erfunden.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const MIN_TARGET = 44;

/** Bedienelemente, die kleiner als 44 px sind; Links im Fließtext sind ausgenommen (WCAG 2.5.8). */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const selector = [
      'button',
      'a:not(p a)',
      'select',
      'textarea',
      'summary',
      'input:not(.visually-hidden):not([type="checkbox"])',
      'label:has(> input.visually-hidden)',
      // Schalter zählen mit ihrer ganzen Zeile, die Beschriftung ist Teil des Ziels.
      'label:has(> input[type="checkbox"])',
    ].join(',');
    return [...document.querySelectorAll<HTMLElement>(selector)].flatMap((element) => {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return [];
      if (box.height >= min) return [];
      const text = element.textContent.trim();
      const name = text === '' ? (element.getAttribute('aria-label') ?? '') : text;
      return [`${element.tagName.toLowerCase()} „${name}“: ${String(Math.round(box.height))} px`];
    });
  }, MIN_TARGET);
}

/** Systemschrift auf 200 %: Die Tokens rechnen in rem, also wächst alle Schrift mit. */
async function doubleTextSize(page: Page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
}

/** Paare von Elementen, deren Flächen sich überschneiden. */
async function overlaps(page: Page, groupSelector: string, partSelector: string) {
  return page.evaluate(
    ({ groupSelector, partSelector }) => {
      const found: string[] = [];
      for (const group of document.querySelectorAll(groupSelector)) {
        const parts = [...group.querySelectorAll(partSelector)].map((element) => ({
          text: element.textContent.trim(),
          box: element.getBoundingClientRect(),
        }));
        parts.forEach((a, i) => {
          parts.slice(i + 1).forEach((b) => {
            const apart =
              a.box.right <= b.box.left + 0.5 ||
              b.box.right <= a.box.left + 0.5 ||
              a.box.bottom <= b.box.top + 0.5 ||
              b.box.bottom <= a.box.top + 0.5;
            if (!apart) found.push(`„${a.text}“ / „${b.text}“`);
          });
        });
      }
      return found;
    },
    { groupSelector, partSelector },
  );
}

async function createFest(page: Page) {
  await page.goto('./');
  await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
}

test('[NFA-BAR-02] Touch-Ziele sind mindestens 44 px hoch', async ({ page }) => {
  await createFest(page);

  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await page.getByRole('radio', { name: /Andere/ }).check({ force: true });
  await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
  expect(await smallTargets(page), 'Eintragen').toEqual([]);
  await page.getByRole('radio', { name: /Heute/ }).check({ force: true });
  await page.getByLabel('Betrag', { exact: true }).fill('333');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByTestId('gross')).toBeVisible();

  await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();
  await page.getByRole('region', { name: 'Tage' }).getByRole('link').first().click();
  await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
  expect(await smallTargets(page), 'Buchung bearbeiten').toEqual([]);
  await page.getByRole('link', { name: /Tag bearbeiten/ }).click();
  await expect(page.getByLabel('Datum')).toBeVisible();
  expect(await smallTargets(page), 'Tag bearbeiten').toEqual([]);

  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await nav.getByRole('link', { name: 'Feste' }).click();
  await expect(page.getByRole('radio', { name: 'Alle' })).toBeChecked();
  expect(await smallTargets(page), 'Feste').toEqual([]);

  await nav.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(page.getByRole('radio', { name: 'Wie System' })).toBeChecked();
  expect(await smallTargets(page), 'Einstellungen').toEqual([]);
});

test('[NFA-BAR-04] bei 200 % Schrift überdeckt sich kein Text', async ({ page }) => {
  await createFest(page);
  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
  await doubleTextSize(page);

  expect(await overlaps(page, 'main button, main summary', ':scope > span'), 'Zeilen').toEqual([]);
  expect(
    await overlaps(page, 'nav[aria-label="Hauptnavigation"]', 'a > span'),
    'Navigation',
  ).toEqual([]);
  const scrollsSideways = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrollsSideways, 'seitliches Scrollen').toBe(false);
});

test('[NFA-BAR-03] Kopfzeile und Leisten verdecken nie das Element mit dem Fokus', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Tab-Taste nur mit Tastatur');
  await page.setViewportSize({ width: 390, height: 600 });
  await createFest(page);
  await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();
  await expect(page.getByTestId('net')).toBeVisible();

  const covered: string[] = [];
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press('Tab');
    const problem = await page.evaluate(() => {
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || focused === document.body) return null;
      // Elemente in den festen Leisten selbst sind nie verdeckt.
      if (focused.closest('header, nav, [class*="actionBar"]')) return null;
      // Fest positionierte Elemente wie „Zum Inhalt“ liegen selbst über allem.
      if (getComputedStyle(focused).position === 'fixed') return null;
      const box = focused.getBoundingClientRect();
      const header = document.querySelector('header')?.getBoundingClientRect();
      const bars = [...document.querySelectorAll('nav, [class*="actionBar"]')].map((bar) =>
        bar.getBoundingClientRect(),
      );
      const top = header?.bottom ?? 0;
      const bottom = Math.min(window.innerHeight, ...bars.map((bar) => bar.top));
      if (box.top >= top - 0.5 && box.bottom <= bottom + 0.5) return null;
      return `${focused.tagName.toLowerCase()} „${focused.textContent.trim().slice(0, 30)}“`;
    });
    if (problem) covered.push(problem);
  }
  expect(covered).toEqual([]);
});
