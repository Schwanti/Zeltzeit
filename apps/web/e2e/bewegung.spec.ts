/**
 * E2E-29: Bewegung erklärt, was passiert (NFA-DES-09): Richtung beim Seitenwechsel, Blatt von
 * unten, geänderte Summe nach dem Speichern; mit „Bewegung reduzieren“ ohne Verschieben.
 */
import type { Page } from '@playwright/test';
import { expect, settle, test } from './fixtures.ts';

async function createFest(page: Page) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await expect(page.getByTestId('gross')).toBeVisible();
}

/** Schreibt ab jetzt mit, welche Animationen starten (Name ohne Zusatz des Builds). */
async function recordAnimations(page: Page) {
  await page.evaluate(() => {
    const log: string[] = [];
    Object.assign(window, { animationLog: log });
    document.addEventListener('animationstart', (event) => {
      const name = event.animationName.replace(/^_|_[^_]*_\d+$/g, '');
      const main = (event.target as HTMLElement).closest('main');
      log.push(name === 'page-in' ? `${name} ${main?.dataset['enter'] ?? ''}` : name);
    });
  });
}

async function takeAnimations(page: Page): Promise<string[]> {
  await settle(page);
  return page.evaluate(() => {
    const { animationLog } = window as unknown as { animationLog: string[] };
    return [...new Set(animationLog.splice(0))];
  });
}

test.describe('[E2E-29][NFA-DES-09] Bewegung', () => {
  test('Hineingehen und Zurück haben eine Richtung, Bereiche und die Geste nicht', async ({
    page,
  }) => {
    await createFest(page);
    await recordAnimations(page);
    const heading = (name: string) => page.getByRole('heading', { level: 1, name });
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });

    await nav.getByRole('link', { name: 'Feste' }).click();
    await expect(heading('Feste')).toBeVisible();
    expect(await takeAnimations(page)).toEqual([]);

    const fest = page.getByRole('main').getByRole('link', { name: /Volksfest Musterstadt/ });
    await fest.click();
    await expect(page.getByTestId('net')).toBeVisible();
    expect(await takeAnimations(page)).toEqual(['page-in forward']);

    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(fest).toBeVisible();
    expect(await takeAnimations(page)).toEqual(['page-in back']);

    // Zurück über Geste oder Taste des Geräts: Die Bewegung macht das System.
    await fest.click();
    await expect(page.getByTestId('net')).toBeVisible();
    await takeAnimations(page);
    await page.goBack();
    await expect(fest).toBeVisible();
    expect(await takeAnimations(page)).toEqual([]);
  });

  test('die Leiste „Einnahme | Ausgabe“ bleibt beim Hineingehen an ihrem Platz', async ({
    page,
  }) => {
    await createFest(page);
    const income = page.getByRole('link', { name: 'Einnahme', exact: true });
    const before = await income.boundingBox();
    await page.evaluate(() => {
      const seen = new Set<string>();
      Object.assign(window, { barPositions: seen });
      const sample = () => {
        const bar = document.querySelector('main [data-fixed]');
        const link = bar?.querySelector('a')?.getBoundingClientRect();
        if (link) seen.add(`${String(Math.round(link.x))}/${String(Math.round(link.y))}`);
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.getByRole('link', { name: /^Details zu/ }).click();
    await expect(page.getByTestId('net')).toBeVisible();
    await settle(page);
    const positions = await page.evaluate(() => [
      ...(window as unknown as { barPositions: Set<string> }).barPositions,
    ]);
    expect(positions).toEqual([
      `${String(Math.round(before?.x ?? 0))}/${String(Math.round(before?.y ?? 0))}`,
    ]);
  });

  test('das Blatt fährt ein und aus, die Auswahl gilt sofort', async ({ page }) => {
    await createFest(page);
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
    await settle(page);
    await recordAnimations(page);
    await page.getByTestId('category-value').click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    expect(await takeAnimations(page)).toContain('sheet-in');
    await page.getByRole('radio', { name: 'Provision' }).check({ force: true });
    await expect(page.getByTestId('category-value')).toHaveText('Provision');
    // Die Seite ist sofort wieder bedienbar, auch während das Blatt noch ausfährt.
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await expect(page.getByLabel('Betrag', { exact: true })).toHaveValue('333');
    await expect(sheet).toBeHidden();
    expect(await takeAnimations(page)).toContain('sheet-out');
  });

  test('nach dem Speichern tritt die geänderte Summe hervor, beim Neuladen nicht', async ({
    page,
  }) => {
    await createFest(page);
    const marked = page.locator('[data-changed]');
    const save = async (link: string, amount: string) => {
      await page.getByRole('link', { name: link, exact: true }).click();
      await page.getByLabel('Betrag', { exact: true }).fill(amount);
      await page.getByRole('button', { name: 'Speichern' }).click();
    };
    await save('Einnahme', '333');
    await expect(marked).toHaveText(/^333,00\s€$/);
    await expect(marked).toHaveAttribute('data-testid', 'gross');
    await save('Ausgabe', '33');
    await expect(marked).toHaveText(/^300,00\s€$/);
    await expect(marked).toHaveAttribute('data-testid', 'today-net');
    await page.reload();
    await expect(page.getByTestId('gross')).toBeVisible();
    await expect(marked).toHaveCount(0);
  });

  test('„Bewegung reduzieren“: nichts verschiebt sich, eingeblendet wird weiter', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await createFest(page);
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByTestId('category-value').click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    const start = await sheet.evaluate((element) => {
      const [animation] = element.getAnimations();
      if (!animation) return null;
      animation.pause();
      animation.currentTime = 0;
      const { transform, opacity } = getComputedStyle(element);
      animation.finish();
      return { transform, opacity };
    });
    // Schon fertig ist auch in Ordnung; sonst beginnt das Blatt an seinem Platz.
    if (start) {
      expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(start.transform);
      expect(start.opacity).toBe('0');
    }
  });
});
