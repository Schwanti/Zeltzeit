import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env['CI']);

/**
 * E2E-Tests gegen den Produktions-Build (TESTKONZEPT.md, Abschnitt 6).
 * Alle Projekte laufen mit deutscher Sprache und Zeitzone Europe/Berlin.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  // Lokal keine Wiederholung; in der CI höchstens eine (gilt dann als „flaky“, Abschnitt 10).
  retries: isCI ? 1 : 0,
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // iOS Safari ist die wichtigste Zielplattform.
    { name: 'mobile-webkit', use: { ...devices['iPhone 14'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    // Lokaler Modus ohne Konto und ohne Netzwerk (ADR 0011); Anmeldung testen eigene Szenarien.
    env: { VITE_AUTH_MODE: 'local' },
  },
});
