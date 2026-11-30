import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Konfiguration nur über Umgebungsvariablen (NFA-ERW-12).
// VITE_BASE: Basis-Pfad der App, z. B. "/Zeltzeit/" für GitHub Pages (ADR 0004, Backlog M0-11).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  return {
    base: env['VITE_BASE'] ?? '/',
    plugins: [react()],
    build: {
      target: 'es2022',
      sourcemap: true,
    },
  };
});
