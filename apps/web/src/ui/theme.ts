/** Darstellung anwenden (FA-APP-03): ohne Attribut folgt die App dem System (tokens.css). */
import type { Theme } from '@zeltzeit/core';

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'system') delete root.dataset['theme'];
  else root.dataset['theme'] = theme;
}
