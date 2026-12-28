import { describe, expect, it } from 'vitest';
import { AREA_STATE, isAreaState, pageMotion } from './pageMotion.ts';

const base = {
  fromSubPage: false,
  toSubPage: true,
  type: 'PUSH',
  backPressed: false,
  areaPressed: false,
} as const;

describe('[NFA-DES-09] Bewegung beim Seitenwechsel', () => {
  it('geht in eine Unterseite hinein', () => {
    expect(pageMotion({ ...base, from: '/feste', to: '/feste/a' })).toBe('forward');
    expect(pageMotion({ ...base, from: '/feste/a', to: '/feste/a/eintragen' })).toBe('forward');
  });

  it('geht zurück, mit „Zurück“ und nach dem Speichern', () => {
    const pop = { from: '/feste/a', to: '/feste', toSubPage: false, type: 'POP' } as const;
    expect(pageMotion({ ...base, ...pop, backPressed: true })).toBe('back');
    expect(pageMotion({ ...base, from: '/feste/a/buchungen/b', to: '/feste/a' })).toBe('back');
    const saved = { from: '/feste/a/eintragen', to: '/', fromSubPage: true, toSubPage: false };
    expect(pageMotion({ ...base, ...saved })).toBe('back');
  });

  it('wechselt den Bereich, auch aus einer Unterseite über die Navigation', () => {
    expect(pageMotion({ ...base, from: '/', to: '/feste', toSubPage: false })).toBe('area');
    const nav = { from: '/feste/a', to: '/', fromSubPage: true, toSubPage: false };
    expect(pageMotion({ ...base, ...nav, areaPressed: isAreaState(AREA_STATE) })).toBe('area');
    expect(isAreaState(null)).toBe(false);
  });

  it('bleibt bei der Wischgeste des Geräts, bei Filtern und Weiterleitungen ruhig', () => {
    expect(pageMotion({ ...base, from: '/feste/a', to: '/feste', type: 'POP' })).toBeNull();
    expect(pageMotion({ ...base, from: '/feste', to: '/feste' })).toBeNull();
    expect(pageMotion({ ...base, from: '/x', to: '/feste/a', type: 'REPLACE' })).toBeNull();
  });
});
