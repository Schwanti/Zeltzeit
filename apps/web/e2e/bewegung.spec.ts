/**
 * E2E-29: Bewegung erklärt, was passiert (NFA-DES-09): Seiten schieben sich, Bereiche blenden
 * über, Blatt von unten, geänderte Summe; mit „Bewegung reduzieren“ ohne Verschieben.
 */
import type { Page } from '@playwright/test';
import { expect, settle, test } from './fixtures.ts';

async function createFest(page: Page) {
  await page.goto('./#/feste/neu');
  await page.getByLabel('Name').fill('Volksfest Musterstadt');
  await page.getByRole('button', { name: 'Fest anlegen' }).click();
  await expect(page.getByTestId('gross')).toBeVisible();
  await settle(page);
}

/** Schreibt ab jetzt mit, welche Animationen laufen (Name ohne Zusatz des Builds). */
async function recordAnimations(page: Page) {
  await page.evaluate(() => {
    const log: string[] = [];
    Object.assign(window, { animationLog: log });
    const sample = () => {
      for (const animation of document.getAnimations()) {
        if (!(animation instanceof CSSAnimation)) continue;
        const name = animation.animationName.replace(/^_|_[^_]*_\d+$/g, '');
        if (name.startsWith('-ua-')) continue;
        const motion = document.documentElement.dataset['pageMotion'];
        log.push(name.startsWith('page-') && motion ? `${name} ${motion}` : name);
      }
      requestAnimationFrame(sample);
    };
    sample();
  });
}

async function takeAnimations(page: Page): Promise<string[]> {
  await settle(page);
  return page.evaluate(() => {
    const { animationLog } = window as unknown as { animationLog: string[] };
    return [...new Set(animationLog.splice(0))].sort();
  });
}

/** Finger als Ereignis: Playwright kann nur tippen, nicht ziehen. `share` = Anteil der Breite. */
async function touch(page: Page, type: 'touchstart' | 'touchmove' | 'touchend', share: number) {
  return page.evaluate(
    ({ type, share }) => {
      const { touchTarget } = window as unknown as { touchTarget: Element };
      const event = new Event(type, { bubbles: true, cancelable: true });
      const finger = { clientX: share * window.innerWidth, clientY: 300 };
      Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [finger] });
      touchTarget.dispatchEvent(event);
      return event.defaultPrevented;
    },
    { type, share },
  );
}

async function startSwipe(page: Page) {
  await page.evaluate(() => {
    Object.assign(window, { touchTarget: document.querySelector('main') });
  });
  // Nur so bleibt die Geste von iOS aus.
  expect(await touch(page, 'touchstart', 0)).toBe(true);
}

/** Zieht und liefert, wie weit die obere Seite dann verschoben ist (Anteil der Breite). */
async function dragTo(page: Page, share: number): Promise<number> {
  await touch(page, 'touchmove', share);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some((a) => a instanceof CSSAnimation && a.animationName === 'page-over'),
  );
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const { transform } = getComputedStyle(document.documentElement, '::view-transition-old(root)');
    return new DOMMatrix(transform).e / window.innerWidth;
  });
}

/** Lässt los, nachdem der Finger kurz stand: Dann zählt nur der Weg, nicht das Tempo. */
async function endSwipe(page: Page) {
  await page.waitForTimeout(150);
  await touch(page, 'touchend', 0);
}

test.describe('[E2E-29][NFA-DES-09] Bewegung', () => {
  test('Unterseiten schieben sich herein und zurück, Bereiche blenden über', async ({ page }) => {
    await createFest(page);
    await recordAnimations(page);
    const heading = (name: string) => page.getByRole('heading', { level: 1, name });
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });

    await nav.getByRole('link', { name: 'Feste' }).click();
    await expect(heading('Feste')).toBeVisible();
    expect(await takeAnimations(page)).toEqual(['page-in']);

    const fest = page.getByRole('main').getByRole('link', { name: /Volksfest Musterstadt/ });
    await fest.click();
    await expect(page.getByTestId('net')).toBeVisible();
    expect(await takeAnimations(page)).toEqual(['page-over forward', 'page-under forward']);

    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(fest).toBeVisible();
    expect(await takeAnimations(page)).toEqual(['page-over back', 'page-under back']);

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

  test('die Markierung unten wandert zum Bereich und bleibt auf Unterseiten', async ({ page }) => {
    await createFest(page);
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const marker = async () => {
      await settle(page);
      return nav.evaluate((element) => {
        const { transform } = getComputedStyle(element, '::before');
        return Math.round(new DOMMatrix(transform).e / (element.clientWidth / 4));
      });
    };
    expect(await marker()).toBe(0);
    await nav.getByRole('link', { name: 'Auswertung' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Auswertung' })).toBeVisible();
    expect(await marker()).toBe(2);
    await nav.getByRole('link', { name: 'Feste' }).click();
    await page
      .getByRole('main')
      .getByRole('link', { name: /Volksfest Musterstadt/ })
      .click();
    await expect(page.getByTestId('net')).toBeVisible();
    expect(await marker()).toBe(1);
  });

  test('wer während des Seitenwechsels weitertippt, verliert nichts', async ({ page }) => {
    await createFest(page);
    const box = await page.getByRole('link', { name: 'Ausgabe', exact: true }).boundingBox();
    const settings = page.getByRole('navigation').getByRole('link', { name: 'Einstellungen' });
    const target = await settings.boundingBox();
    if (!box || !target) throw new Error('Knöpfe nicht gefunden');
    const middle = (b: typeof box) => [b.x + b.width / 2, b.y + b.height / 2] as const;
    await page.mouse.click(...middle(box));
    // Die Seite schiebt sich gerade herein.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .some((a) => a instanceof CSSAnimation && a.animationName === 'page-over'),
    );
    await page.mouse.click(...middle(target));
    await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();
  });

  test('beim Wischen vom Rand folgt die Seite dem Finger, Loslassen führt zurück', async ({
    page,
  }) => {
    await createFest(page);
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
    await settle(page);

    // Kurz angezogen und zurückgelegt: Die Seite bleibt.
    await startSwipe(page);
    expect(await dragTo(page, 0.25)).toBeCloseTo(0.25, 1);
    await endSwipe(page);
    await settle(page);
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();

    // Weit gezogen: Darunter liegt schon „Heute“.
    await startSwipe(page);
    expect(await dragTo(page, 0.3)).toBeCloseTo(0.3, 1);
    expect(await dragTo(page, 0.7)).toBeCloseTo(0.7, 1);
    await expect(page.getByTestId('gross')).toBeAttached();
    await endSwipe(page);
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  });

  test('ein kurzer schneller Wisch vom Rand reicht', async ({ page }) => {
    await createFest(page);
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
    await settle(page);
    // Sehr schnell: Der Browser meldet dann nur eine einzige Bewegung.
    await page.evaluate(() => {
      const main = document.querySelector('main');
      [0, 100, null].forEach((clientX, index) => {
        const type = clientX === null ? 'touchend' : index === 0 ? 'touchstart' : 'touchmove';
        const event = new Event(type, { bubbles: true, cancelable: true });
        const touches = clientX === null ? [] : [{ clientX, clientY: 300 }];
        Object.defineProperty(event, 'touches', { value: touches });
        Object.defineProperty(event, 'timeStamp', { value: 1000 + index * 16 });
        main?.dispatchEvent(event);
      });
    });
    // Erst am Ende prüfen: Auch bei einem Abbruch liegt „Heute“ kurz darunter.
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  });

  test('Wischen vom Rand verliert keine Eingaben, Tippen am Rand geht weiter', async ({ page }) => {
    await createFest(page);
    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await settle(page);
    await startSwipe(page);
    await touch(page, 'touchmove', 0.5);
    await touch(page, 'touchend', 0.5);
    await expect(page.getByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeVisible();
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.getByLabel('Betrag', { exact: true })).toHaveValue('333');
    await settle(page);

    // „Zurück“ in der Kopfzeile liegt mit seinem linken Teil am Rand.
    await page.evaluate(() => {
      Object.assign(window, { touchTarget: document.querySelector('header button') });
    });
    await touch(page, 'touchstart', 0.01);
    await touch(page, 'touchend', 0.01);
    await page.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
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
    const paths = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return ['over', 'under', 'shift'].map((n) => style.getPropertyValue(`--motion-page-${n}`));
    });
    expect(paths).toEqual(['0px', '0px', '0px']);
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
