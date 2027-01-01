/** E2E-30: Buchung in der Liste nach links wischen und löschen (FA-BUC-14). */
import AxeBuilder from '@axe-core/playwright';
import type { Locator } from '@playwright/test';
import { expect, savedNoticeGone, settle, test } from './fixtures.ts';

/** Zieht die Zeile per Finger-Ereignis; Playwright kann nur tippen, nicht ziehen. */
async function swipeLeft(row: Locator) {
  await row.evaluate((element) => {
    const { right, top, height } = element.getBoundingClientRect();
    const fire = (type: string, dx: number) =>
      element.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 7,
          pointerType: 'touch',
          isPrimary: true,
          clientX: right - 40 - dx,
          clientY: top + height / 2,
        }),
      );
    fire('pointerdown', 0);
    fire('pointermove', 30);
    fire('pointermove', 110);
    fire('pointerup', 110);
  });
}

test('[E2E-30][FA-BUC-14] Buchung wischen, löschen und zurückholen', async ({ page }) => {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
  await page.getByLabel('Betrag', { exact: true }).fill('333');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();
  await expect(page.getByTestId('net')).toHaveText(/^333,00\s€$/);
  await settle(page);

  const days = page.getByRole('region', { name: 'Tage' });
  const row = days.getByRole('link').first();
  const before = await row.boundingBox();
  await swipeLeft(row);
  const button = days.getByRole('button', { name: 'Löschen' });
  await expect(button).toBeVisible();
  await settle(page);
  // Die Zeile gibt genau den Knopf frei.
  const [after, buttonBox] = [await row.boundingBox(), await button.boundingBox()];
  expect((before?.x ?? 0) - (after?.x ?? 0)).toBeCloseTo(buttonBox?.width ?? -1, 0);

  await savedNoticeGone(page);
  await settle(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await button.click();
  await expect(page.getByText('Noch keine Tage eingetragen.')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByTestId('net')).toHaveText(/^333,00\s€$/);
});
