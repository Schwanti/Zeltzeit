/**
 * Prüft die Startgröße der App (NFA-PER-04): alle Skripte, die `dist/index.html` beim
 * Start lädt (Einstieg und modulepreload), zusammen höchstens BUDGET_KB gzip.
 * Läuft in der CI nach dem Build: `npm run size --workspace @zeltzeit/web`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const BUDGET_KB = 230;

const dist = new URL('../dist/', import.meta.url).pathname;
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const scripts = [
  ...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g),
].map((match) => (match[1] ?? '').replace(/^.*?assets\//, 'assets/'));

if (scripts.length === 0) {
  console.error('Keine Skripte in dist/index.html gefunden. Wurde gebaut?');
  process.exit(1);
}

let total = 0;
for (const file of new Set(scripts)) {
  const size = gzipSync(readFileSync(join(dist, file))).length;
  total += size;
  console.log(`${file}: ${(size / 1024).toFixed(1)} KB gzip`);
}
const totalKb = total / 1024;
console.log(`Startgröße: ${totalKb.toFixed(1)} KB gzip (Budget ${String(BUDGET_KB)} KB)`);
if (totalKb > BUDGET_KB) {
  console.error('Budget überschritten (NFA-PER-04).');
  process.exit(1);
}
