import { describe, expect, it } from 'vitest';
import { pageMotion } from './pageMotion.ts';

const base = { toSubPage: true, type: 'PUSH', backPressed: false } as const;

describe('[NFA-DES-09] Richtung beim Seitenwechsel', () => {
  it('geht in eine Unterseite hinein', () => {
    expect(pageMotion({ ...base, from: '/feste', to: '/feste/a' })).toBe('forward');
    expect(pageMotion({ ...base, from: '/feste/a', to: '/feste/a/eintragen' })).toBe('forward');
  });

  it('geht zurück, mit „Zurück“ und nach dem Speichern zur übergeordneten Seite', () => {
    const change = { from: '/feste/a', to: '/feste', toSubPage: false, type: 'POP' } as const;
    expect(pageMotion({ ...change, backPressed: true })).toBe('back');
    expect(pageMotion({ ...base, from: '/feste/a/buchungen/b', to: '/feste/a' })).toBe('back');
  });

  it('bleibt bei der Wischgeste des Geräts, zwischen Bereichen und bei Filtern ruhig', () => {
    expect(pageMotion({ ...base, from: '/feste/a', to: '/feste', type: 'POP' })).toBeNull();
    expect(pageMotion({ ...base, from: '/', to: '/feste', toSubPage: false })).toBeNull();
    expect(pageMotion({ ...base, from: '/feste', to: '/feste' })).toBeNull();
    expect(pageMotion({ ...base, from: '/x', to: '/feste/a', type: 'REPLACE' })).toBeNull();
  });
});
