import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

/** Version aus package.json, angezeigt in den Einstellungen (FA-APP-04). */
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

// Konfiguration nur über Umgebungsvariablen (NFA-ERW-12).
// VITE_BASE: Basis-Pfad der App, z. B. "/Zeltzeit/" für GitHub Pages (ADR 0004, Backlog M0-11).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  return {
    base: env['VITE_BASE'] ?? '/',
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    build: {
      target: 'es2022',
      sourcemap: true,
    },
  };
});
