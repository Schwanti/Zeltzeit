/**
 * Grundregeln der Stylesheets nach den Web Interface Guidelines: Was sich nur im echten
 * Browser zeigt (Doppeltipp, Nachscrollen, Hover), wird hier an den Regeln selbst geprüft.
 */
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const css = (path: string) => readFileSync(join(SRC, path), 'utf8');

/** Wert eines Tokens im hellen Block (`:root`) bzw. im Block für „dunkel“. */
function token(name: string, block: ':root {' | ":root[data-theme='dark'] {"): string {
  const tokens = css('ui/tokens.css');
  const start = tokens.indexOf(block);
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens.slice(start));
  return match?.[1]?.trim() ?? '';
}

describe('[NFA-BED-01] Bedienung am Handy', () => {
  it('kein Zoom durch Doppeltipp, eigener gedrückter Zustand statt Markierung des Browsers', () => {
    const global = css('ui/global.css');
    expect(global).toContain('touch-action: manipulation;');
    expect(global).toContain('-webkit-tap-highlight-color: transparent;');
  });

  it('[NFA-BED-08] alles Antippbare hat einen gedrückten Zustand', () => {
    expect(css('ui/global.css')).toMatch(/:active[^{]*\{[^}]*opacity: var\(--pressed-opacity\);/);
    for (const path of ['ui/List.module.css', 'features/feste/FestePage.module.css']) {
      expect(css(path)).toMatch(
        /\.row[^{]*:active \{[^}]*background: var\(--color-surface-hover\);/,
      );
    }
  });

  it.each(['ui/Sheet.module.css', 'ui/ConfirmDialog.module.css'])(
    '%s scrollt nicht auf die Seite dahinter durch',
    (path) => {
      expect(css(path)).toContain('overscroll-behavior: contain;');
    },
  );
});

describe('[NFA-DES-05] Überschriften', () => {
  it('brechen ausgewogen um, ohne einzelne Wörter in der letzten Zeile', () => {
    expect(css('ui/global.css')).toMatch(/h1,\s*h2,\s*h3\s*\{[^}]*text-wrap: balance;/);
  });
});

describe('[NFA-DES-03] Rückmeldung bei Zeigern', () => {
  it.each([
    'ui/Button.module.css',
    'ui/List.module.css',
    'ui/Chip.module.css',
    'ui/Segmented.module.css',
    'app/AppShell.module.css',
  ])('%s hat einen Hover-Zustand nur für Geräte mit Zeiger', (path) => {
    expect(css(path)).toMatch(/@media \(hover: hover\) \{[^@]*:hover/);
  });
});

describe('[NFA-DES-10] Statusleiste', () => {
  it('hat in index.html die Farbe der Grundfläche, hell und dunkel', () => {
    const html = readFileSync(join(SRC, '..', 'index.html'), 'utf8');
    expect(html).toContain(
      `<meta name="theme-color" content="${token('--color-bg', ':root {')}" media="(prefers-color-scheme: light)" />`,
    );
    expect(html).toContain(
      `<meta name="theme-color" content="${token('--color-bg', ":root[data-theme='dark'] {")}" media="(prefers-color-scheme: dark)" />`,
    );
  });
});
