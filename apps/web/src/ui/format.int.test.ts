import { cent, isoDate } from '@zeltzeit/core';
import { describe, expect, it } from 'vitest';
import { amountErrorText, formatDay, formatMoney } from './format.ts';

describe('Anzeige-Formate', () => {
  it('formatiert Tage kurz mit Wochentag', () => {
    expect(formatDay(isoDate('2026-09-11'))).toBe('Fr 11.09.');
    expect(formatDay(isoDate('2026-12-31'))).toBe('Do 31.12.');
  });

  it('[NFA-DES-08] kennzeichnet Schätzungen mit ≈', () => {
    expect(formatMoney(cent(48_000)).replace(/\s/g, ' ')).toBe('480,00 €');
    expect(formatMoney(cent(36_000), true).replace(/\s/g, ' ')).toBe('≈ 360,00 €');
  });

  it('[NFA-BED-05] erklärt Eingabefehler bei Beträgen', () => {
    expect(amountErrorText('too_large')).toBe('Höchstens 99.999,99 €.');
  });
});
