import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';
import { insertContact } from './legalContact.ts';
import { contentSecurityPolicy } from './src/csp.ts';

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
    plugins: [
      react(),
      // Kontaktdaten in Impressum und Datenschutzerklärung (FA-APP-08).
      { name: 'zeltzeit-legal', transformIndexHtml: (html: string) => insertContact(html) },
      {
        name: 'zeltzeit-csp',
        apply: 'build',
        transformIndexHtml: (html: string) =>
          html.replace(
            '<meta charset="utf-8" />',
            `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(
              process.env['VITE_AUTH_MODE'] === 'local' ? undefined : env['VITE_SUPABASE_URL'],
            )}" />`,
          ),
      },
      // Installierbar und offline startbar (FA-APP-01, NFA-KOM-04, ADR 0001). Updates
      // werden nur auf Bestätigung übernommen (FA-APP-02): registerType 'prompt'.
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Zeltzeit',
          short_name: 'Zeltzeit',
          description: 'Verdienst-Tracker für Festbedienungen',
          lang: 'de',
          start_url: '.',
          scope: '.',
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#1d5ba6',
          background_color: '#ffffff',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Nur die App selbst; Daten kommen aus IndexedDB, Anfragen an Supabase gehen
          // immer ans Netz und werden nie zwischengespeichert.
          globPatterns: ['**/*.{js,css,html,svg,png}'],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          // Schon beim ersten Besuch übernehmen, damit die App danach sofort offline startet.
          // Neue Versionen warten trotzdem auf Bestätigung (kein skipWaiting).
          clientsClaim: true,
        },
      }),
    ],
    define: { __APP_VERSION__: JSON.stringify(version) },
    build: {
      target: 'es2022',
      sourcemap: true,
      rolldownOptions: {
        // Impressum und Datenschutzerklärung sind eigene Seiten ohne JavaScript (FA-APP-08).
        input: ['index.html', 'impressum.html', 'datenschutz.html'],
      },
    },
  };
});
