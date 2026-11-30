import { defineConfig } from 'vitest/config';

/**
 * Datenbanktests gegen einen echten Postgres (TESTKONZEPT.md, Abschnitt 5.4).
 * Getrennt von den übrigen Tests, weil sie einen laufenden Postgres brauchen:
 * `DATABASE_URL` (Standard: postgres://postgres@localhost:54329/postgres).
 */
export default defineConfig({
  test: {
    name: 'db',
    root: './supabase',
    include: ['tests/**/*.db.test.ts'],
    environment: 'node',
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
