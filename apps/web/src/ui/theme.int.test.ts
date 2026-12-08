import { afterEach, describe, expect, it } from 'vitest';
import { applyTheme } from './theme.ts';

function addThemeColor(content: string, media: string) {
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = content;
  meta.media = media;
  document.head.append(meta);
  return meta;
}

afterEach(() => {
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.remove();
  });
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.style.removeProperty('--color-bg');
});

describe('[FA-APP-03] [NFA-DES-10] Darstellung', () => {
  it('färbt die Statusleiste bei fester Wahl in der Farbe der gewählten Fläche', () => {
    const light = addThemeColor('#f2f2f4', '(prefers-color-scheme: light)');
    const dark = addThemeColor('#000000', '(prefers-color-scheme: dark)');
    const root = document.documentElement;
    // jsdom lädt keine Stylesheets: die Fläche, die tokens.css für „dunkel“ setzt.
    root.style.setProperty('--color-bg', '#000000');

    applyTheme('dark', root);
    expect(root.dataset['theme']).toBe('dark');
    expect([light.content, dark.content]).toEqual(['#000000', '#000000']);

    applyTheme('system', root);
    expect(root.dataset['theme']).toBeUndefined();
    expect([light.content, dark.content]).toEqual(['#f2f2f4', '#000000']);
  });
});
