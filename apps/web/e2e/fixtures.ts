import { test as base, expect, type Page } from '@playwright/test';

/**
 * Gemeinsame Test-Grundlage für alle E2E-Tests.
 *
 * Prüft automatisch nach jedem Test:
 * - keine Fehler in der Browser-Konsole und keine unbehandelten Ausnahmen
 * - keine Netzwerkanfragen an fremde Domains (E2E-18, NFA-SIC-01/02)
 */
export const test = base.extend<{ guards: undefined; expectedConsoleErrors: RegExp[] }>({
  /** Erwartete Meldungen, z. B. abgebrochene Anfragen, solange ein Test offline ist. */
  expectedConsoleErrors: [[], { option: true }],
  guards: [
    async ({ page, baseURL, expectedConsoleErrors }, use) => {
      const appOrigin = new URL(baseURL ?? 'http://localhost').origin;
      // Nur im Abgleichs-Test (playwright.sync.config.ts): die lokale Supabase.
      const allowedOrigin = process.env['E2E_ALLOWED_ORIGIN'];
      const consoleErrors: string[] = [];
      const foreignRequests: string[] = [];

      page.on('console', (message) => {
        const text = message.text();
        if (message.type() !== 'error') return;
        if (expectedConsoleErrors.some((pattern) => pattern.test(text))) return;
        consoleErrors.push(text);
      });
      page.on('pageerror', (error) => {
        consoleErrors.push(error.message);
      });
      page.on('request', (request) => {
        const url = new URL(request.url());
        const isLocal =
          url.origin === appOrigin ||
          url.origin === allowedOrigin ||
          url.protocol === 'data:' ||
          url.protocol === 'blob:';
        if (!isLocal) foreignRequests.push(request.url());
      });

      await use(undefined);

      expect(consoleErrors, 'Fehler in der Browser-Konsole').toEqual([]);
      expect(foreignRequests, 'Anfragen an fremde Domains').toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Wartet, bis der Bildschirm ruht. Vor axe-Prüfungen nötig: Ein eben angetippter Knopf
 * blendet noch zurück (NFA-BED-08) und hätte so lange weniger Kontrast.
 */
export async function settle(page: Page) {
  await expect(page.locator(':root[data-page-motion]')).toHaveCount(0);
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
}

/**
 * Wartet, bis „Gespeichert“ verschwunden ist. Der Hinweis blendet nach 5 Sekunden aus; eine
 * axe-Prüfung genau in diesem Moment misst zu wenig Kontrast, je nach Tempo des Rechners.
 */
export async function savedNoticeGone(page: Page) {
  await expect(page.getByText('Gespeichert', { exact: true })).toBeHidden({ timeout: 10_000 });
}

export { expect };
