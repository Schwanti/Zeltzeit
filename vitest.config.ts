import { defineConfig } from 'vitest/config';

// Feste Zeitzone für alle Tests (TESTKONZEPT.md, Abschnitt 2; ADR 0005).
// Muss vor dem Start der Test-Worker gesetzt sein, die Worker erben die Umgebung.
process.env['TZ'] = 'Europe/Berlin';

/**
 * Unit- und Integrationstests (TESTKONZEPT.md, Abschnitte 4 und 5).
 * - unit:        @zeltzeit/core in Node, ohne Browser-Umgebung
 * - integration: apps/web mit jsdom (Komponenten, später Dexie mit fake-indexeddb)
 * E2E-Tests laufen getrennt mit Playwright (apps/web/playwright.config.ts).
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          root: './packages/core',
          include: ['src/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['./src/test-setup.ts'],
        },
      },
      {
        extends: './apps/web/vite.config.ts',
        test: {
          name: 'integration',
          root: './apps/web',
          include: ['src/**/*.int.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts', 'apps/web/src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/*.d.ts',
        '**/test/**',
        '**/test-setup.ts',
        // Composition Root: wird durch die E2E-Tests abgedeckt.
        'apps/web/src/main.tsx',
      ],
      reporter: ['text-summary', 'text', 'html', 'lcov'],
      // Grenzwerte aus TESTKONZEPT.md, Abschnitt 12. Die CI bricht darunter ab.
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 80,
        'packages/core/src/domain/**': {
          lines: 100,
          statements: 100,
          functions: 100,
          branches: 100,
        },
        'packages/core/src/**': {
          lines: 95,
          statements: 95,
          functions: 95,
          branches: 95,
        },
        'apps/web/src/adapters/**': {
          lines: 90,
          statements: 90,
          functions: 90,
          branches: 90,
        },
      },
    },
  },
});
