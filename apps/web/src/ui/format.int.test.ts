import { cent, isoDate } from '@zeltzeit/core';
import { describe, expect, it } from 'vitest';
import { amountErrorText, formatDay, formatMoney } from './format.ts';

describe('Anzeige-Formate', () => {
  it('formatiert Tage kurz mit Wochentag', () => {
    expect(formatDay(isoDate('2026-09-11'))).toBe('Fr 11.09.');
    expect(formatDay(isoDate('2026-12-31'))).toBe('Do 31.12.');
  });

  it('[NFA-DES-08] kennzeichnet Schätzungen mit ≈', () => {
    expect(formatMoney(cent(59_000)).replace(/\s/g, ' ')).toBe('590,00 €');
    expect(formatMoney(cent(38_000), true).replace(/\s/g, ' ')).toBe('≈ 380,00 €');
  });

  it('[NFA-BED-05] erklärt Eingabefehler bei Beträgen', () => {
    expect(amountErrorText('too_large')).toBe('Höchstens 99.999,99 €.');
  });
});
