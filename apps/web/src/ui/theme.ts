/** Darstellung anwenden (FA-APP-03): ohne Attribut folgt die App dem System (tokens.css). */
import type { Theme } from '@zeltzeit/core';

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'system') delete root.dataset['theme'];
  else root.dataset['theme'] = theme;
  syncThemeColor(theme, root);
}

/**
 * Statusleiste in der Farbe der Grundfläche (NFA-DES-10). index.html setzt sie je nach
 * System; bei fester Wahl gilt für beide Einträge die Fläche der gewählten Darstellung.
 */
function syncThemeColor(theme: Theme, root: HTMLElement): void {
  const background = getComputedStyle(root).getPropertyValue('--color-bg').trim();
  for (const meta of root.ownerDocument.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )) {
    meta.dataset['system'] ??= meta.content;
    meta.content =
      theme === 'system' || background === '' ? (meta.dataset['system'] ?? '') : background;
  }
}
