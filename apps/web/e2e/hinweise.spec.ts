/**
 * Hinweise beim Erfassen (FA-BUC-11, FA-FEST-12) im echten Browser, mit axe geprüft
 * (NFA-BAR-01). Alle Daten sind erfunden.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, savedNoticeGone, settle, test } from './fixtures.ts';

async function violations(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.map((violation) => violation.id);
}

test('[FA-BUC-11] gleicher Betrag am selben Tag: Hinweis, dann „Trotzdem speichern“', async ({
  page,
}) => {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt 2025');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();

  for (const round of [1, 2]) {
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await page.getByRole('button', { name: 'Speichern' }).click();
    if (round === 2) {
      await expect(page.getByText(/schon eine Buchung mit diesem Betrag/)).toBeVisible();
      await savedNoticeGone(page); // aus der ersten Runde
      expect(await violations(page)).toEqual([]);
      await page.getByRole('button', { name: 'Trotzdem speichern' }).click();
    }
    await expect(page.getByTestId('gross')).toHaveText(round === 1 ? /333,00/ : /666,00/);
  }
});

test('[FA-FEST-12] neues Fest mit den Angaben eines früheren', async ({ page }) => {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Kellerfest Beispielhausen 2025');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await page.getByRole('link', { name: /^Details zu/ }).click();

  await page.getByRole('link', { name: 'Neues Fest mit diesen Angaben' }).click();
  // Die Jahreszahl wird das aktuelle Jahr (Regel 23; genau geprüft in den Unit-Tests).
  await expect(page.getByLabel('Name')).toHaveValue(/^Kellerfest Beispielhausen 20\d{2}$/);
  expect(await violations(page)).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`[FA-FEST-07] Vorschlag „Fest beenden“ nach 5 Tagen ohne Eintrag (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.clock.setFixedTime(new Date('2026-07-03T20:00:00'));
    await page.goto('./#/feste/neu');
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByLabel('Betrag', { exact: true }).fill('300');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toHaveText(/300,00/);

    await page.clock.setFixedTime(new Date('2026-07-08T20:00:00'));
    await page.reload();
    const hint = page.getByRole('region', { name: 'Seit 5 Tagen nichts eingetragen' });
    await expect(hint).toBeVisible();
    expect(await violations(page)).toEqual([]);

    await hint.getByRole('button', { name: 'Läuft noch' }).click();
    await expect(hint).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('gross')).toBeVisible();
    await expect(hint).toBeHidden();
  });
}
