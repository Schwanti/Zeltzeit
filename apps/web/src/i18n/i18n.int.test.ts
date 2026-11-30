import { describe, expect, it } from 'vitest';
import { de } from './de.ts';
import { interpolate, t } from './index.ts';

describe('[NFA-ERW-10] Sprachkatalog', () => {
  it('liefert Texte zu Schlüsseln', () => {
    expect(t('nav.today')).toBe('Heute');
  });

  it('ersetzt Platzhalter und lässt unbekannte stehen', () => {
    expect(interpolate('Tag {day} von {total}, {unknown}', { day: 5, total: '7' })).toBe(
      'Tag 5 von 7, {unknown}',
    );
    expect(interpolate('ohne Platzhalter')).toBe('ohne Platzhalter');
  });

  it('[NFA-DES-06] Texte sind nicht leer und ohne Ausrufezeichen', () => {
    for (const [key, text] of Object.entries(de)) {
      expect(text.trim(), key).not.toBe('');
      expect(text, key).not.toContain('!');
    }
  });
});
