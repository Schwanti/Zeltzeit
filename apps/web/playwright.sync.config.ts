import { defineConfig, devices } from '@playwright/test';

const PORT = 4175;
const isCI = Boolean(process.env['CI']);
const supabaseUrl = process.env['SUPABASE_URL'] ?? 'http://127.0.0.1:54321';
const anonKey = process.env['SUPABASE_ANON_KEY'] ?? '';
// Die lokale Supabase ist für die Prüfung auf Fremdanfragen erlaubt (e2e/fixtures.ts).
process.env['E2E_ALLOWED_ORIGIN'] = new URL(supabaseUrl).origin;

/**
 * Abgleich mit zwei Geräten gegen eine lokale Supabase (M6-07, E2E-23).
 * Läuft in der CI im Job „E2E Abgleich“ nach `supabase start`.
 */
export default defineConfig({
  testDir: './e2e-sync',
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npm run preview -- --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: supabaseUrl,
      VITE_SUPABASE_ANON_KEY: anonKey,
      VITE_EMAIL_SIGNUP: 'on',
    },
  },
});
