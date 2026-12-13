import { cent, isoDate } from '@zeltzeit/core';
import { describe, expect, it } from 'vitest';
import { amountErrorText, formatDateRange, formatDay, formatMoney } from './format.ts';

describe('Anzeige-Formate', () => {
  it('formatiert Tage kurz mit Wochentag, ohne Umbruch dazwischen', () => {
    expect(formatDay(isoDate('2026-09-11'))).toBe('Fr\u00a011.09.');
    expect(formatDay(isoDate('2026-12-31'))).toBe('Do\u00a031.12.');
  });

  it('[NFA-DES-08] kennzeichnet Schätzungen mit ≈', () => {
    expect(formatMoney(cent(48_000)).replace(/\s/g, ' ')).toBe('480,00 €');
    expect(formatMoney(cent(36_000), true).replace(/\s/g, ' ')).toBe('≈ 360,00 €');
  });

  it('[NFA-KOM-03] Beträge enthalten kein Leerzeichen, an dem die Zeile umbrechen darf', () => {
    expect(formatMoney(cent(1_234_567))).not.toContain(' ');
    expect(formatMoney(cent(1_234_567), true)).not.toContain(' ');
  });

  it('[FA-AUS-03] formatiert den Zeitraum eines Festes', () => {
    expect(formatDateRange(isoDate('2026-09-11'), isoDate('2026-09-13'))).toBe(
      'Fr\u00a011.09. \u2013 So\u00a013.09.',
    );
    expect(formatDateRange(isoDate('2026-09-11'), isoDate('2026-09-11'))).toBe('Fr\u00a011.09.');
    expect(formatDateRange(null, null)).toBeNull();
  });

  it('[NFA-BED-05] erklärt Eingabefehler bei Beträgen', () => {
    expect(amountErrorText('too_large')).toBe('Höchstens 99.999,99 €.');
  });
});
