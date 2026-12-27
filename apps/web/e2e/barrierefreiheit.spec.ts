/**
 * Barrierefreiheit (E2E-19, NFA-BAR-01, NFA-DES-10): automatische Prüfung nach WCAG 2.2 AA
 * mit axe auf allen Bildschirmen, im hellen und im dunklen Modus.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

async function checkAccessibility(page: Page, name: string) {
  // Geprüft wird der ruhende Bildschirm: Ein eben angetippter Link blendet noch zurück
  // (NFA-BED-08) und hätte so lange weniger Kontrast.
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const problems = results.violations.map(
    (violation) =>
      `${name}: ${violation.id} – ${violation.help} (${violation.nodes
        .map((node) => node.target.join(' '))
        .join(', ')})`,
  );
  expect(problems, `Barrierefreiheit: ${name}`).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`[NFA-BAR-01] [E2E-19] alle Bildschirme ohne WCAG-Verstöße (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await expect(page.getByText('Gerade läuft kein Fest.')).toBeVisible();
    await checkAccessibility(page, 'Heute leer');

    await page.getByRole('link', { name: 'Neues Fest anlegen' }).click();
    await expect(page.getByLabel('Name')).toBeVisible();
    await checkAccessibility(page, 'Neues Fest');
    await page.getByLabel('Name').fill('Volksfest Musterstadt');
    await page.getByRole('button', { name: 'Fest anlegen' }).click();

    await page.getByRole('link', { name: 'Einnahme', exact: true }).click();
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
    await checkAccessibility(page, 'Eintragen');
    await page.getByLabel('Betrag', { exact: true }).fill('333');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('gross')).toBeVisible();
    await checkAccessibility(page, 'Heute mit Fest und Dashboard');

    await page.getByRole('link', { name: 'Details zu Volksfest Musterstadt' }).click();
    await expect(page.getByTestId('net')).toBeVisible();
    await checkAccessibility(page, 'Fest-Detail');

    // Ein Tag mit nur einem Betrag führt zur Buchung, von dort geht es zum Tag.
    await page.getByRole('region', { name: 'Tage' }).getByRole('link').first().click();
    await expect(page.getByLabel('Betrag', { exact: true })).toBeVisible();
    await checkAccessibility(page, 'Buchung bearbeiten');
    await page.getByRole('link', { name: /Tag bearbeiten/ }).click();
    await expect(page.getByLabel('Datum')).toBeVisible();
    await checkAccessibility(page, 'Tag bearbeiten');

    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    await nav.getByRole('link', { name: 'Feste' }).click();
    await expect(page.getByRole('radio', { name: 'Alle' })).toBeChecked();
    await checkAccessibility(page, 'Feste');
    await page.getByRole('searchbox', { name: 'Fest suchen' }).fill('muster');
    await expect(page.getByRole('button', { name: 'Suche löschen' })).toBeVisible();
    await checkAccessibility(page, 'Feste mit Suche');
    await page.getByRole('button', { name: 'Suche löschen' }).click();

    await nav.getByRole('link', { name: 'Auswertung' }).click();
    await expect(page.getByTestId('reports-total')).toBeVisible();
    await checkAccessibility(page, 'Auswertung');
    await page.getByRole('region', { name: 'Jahre' }).getByRole('link').first().click();
    await expect(page.getByTestId('reports-ranking')).toBeVisible();
    await checkAccessibility(page, 'Auswertung Jahr');

    await nav.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('heading', { name: 'Backup als Datei' })).toBeVisible();
    await checkAccessibility(page, 'Einstellungen');
  });
}
