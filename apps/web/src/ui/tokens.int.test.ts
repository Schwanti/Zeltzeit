/**
 * Design-Tokens (NFA-DES-11): Farben und feste Maße stehen nur in tokens.css,
 * Komponenten verwenden ausschließlich `var(--…)`.
 */
/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');

/** Alle Stylesheets der App, außer tokens.css selbst. */
function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith('.css') && entry.name !== 'tokens.css' ? [path] : [];
  });
}

/** Findet Zeilen in den Stylesheets, auf die das Muster passt. */
function findings(pattern: RegExp): string[] {
  return cssFiles(SRC).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        pattern.test(line) ? [`${relative(SRC, file)}:${String(index + 1)}: ${line.trim()}`] : [],
      ),
  );
}

describe('[NFA-DES-11] Design-Tokens', () => {
  it('Farben nur aus tokens.css', () => {
    expect(findings(/#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch)\(/i)).toEqual([]);
  });

  it('[NFA-BAR-02] Höhen von Bedienelementen nur aus Tokens, nie als feste Pixel', () => {
    expect(findings(/^\s*(?:min-)?height:\s*(?:[2-9]|\d{2,})px/)).toEqual([]);
  });
});
