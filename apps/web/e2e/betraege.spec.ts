/**
 * Beträge und Tage bleiben in einer Zeile (NFA-DES-01, NFA-KOM-03): Ein Betrag bricht nie
 * mitten in der Zahl oder vor dem „€“ um, ein Tag nie zwischen Wochentag und Datum, auch
 * bei 320 px Breite und fünfstelligen Summen. Fehlt der Platz, rutscht die ganze Kachel in
 * die nächste Reihe. Alle Daten sind erfunden.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const days = (from: number, count: number, amount: number) =>
  Array.from({ length: count }, (_, index) => ({
    date: `2026-07-${String(from + index).padStart(2, '0')}`,
    amount,
  }));

const sample = {
  format: 'zeltzeit-import',
  version: 1,
  fests: [
    {
      name: 'Volksfest Musterstadt',
      status: 'running',
      days: [...days(1, 17, 678.9), { date: '2026-07-18', amount: 587.65, certainty: 'estimated' }],
      posts: [{ category: 'accommodation', amount: 1_234.56 }],
    },
    { name: 'Kellerfest Beispielhausen', days: days(20, 9, 543.21) },
  ],
};

/** Beträge und Tage im sichtbaren Inhalt, deren Zeichen auf mehr als einer Zeile stehen. */
async function brokenValues(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // Beträge wie „≈ 10.894,39 €“ und Tage wie „Di 28.07.“
    const value = /[≈−+]?\s?\d{1,3}(?:\.\d{3})*,\d{2}\s€|\b[A-Z][a-z]\s\d{2}\.\d{2}\./g;
    const found: string[] = [];
    const walker = document.createTreeWalker(
      document.querySelector('main') ?? document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (const match of text.matchAll(value)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = new Set(
          [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)),
        );
        if (tops.size > 1) found.push(match[0]);
      }
    }
    return found;
  });
}

async function scrollsSideways(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

test('[NFA-KOM-03] Beträge und Tage brechen bei 320 px nicht um', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('./#/einstellungen');
  await page.getByLabel('Import-Datei wählen').setInputFiles({
    name: 'import.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sample)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByText('2 Feste importiert')).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  const pages: [string, () => Promise<void>, Locator][] = [
    ['Heute', () => nav.getByRole('link', { name: 'Heute' }).click(), page.getByTestId('gross')],
    [
      'Feste',
      () => nav.getByRole('link', { name: 'Feste' }).click(),
      page.getByRole('searchbox', { name: 'Fest suchen' }),
    ],
    [
      'Auswertung',
      () => nav.getByRole('link', { name: 'Auswertung' }).click(),
      page.getByTestId('reports-total'),
    ],
    [
      'Auswertung Jahr',
      () =>
        page.getByRole('group', { name: 'Zeitraum' }).getByText('2026', { exact: true }).click(),
      page.getByTestId('reports-ranking'),
    ],
    [
      'Fest-Detail',
      () => page.getByRole('link', { name: /Volksfest Musterstadt/ }).click(),
      page.getByTestId('net'),
    ],
  ];
  for (const [name, open, ready] of pages) {
    await open();
    await expect(ready).toBeVisible();
    expect(await brokenValues(page), name).toEqual([]);
    expect(await scrollsSideways(page), `${name}: seitliches Scrollen`).toBe(false);
  }
});
