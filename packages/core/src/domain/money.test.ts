import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_INPUT_AMOUNT,
  ZERO_CENT,
  cent,
  divideCents,
  formatAmount,
  parseAmount,
  prorateHourly,
  subtractCents,
  sumCents,
  type Cent,
} from './money.ts';

const NBSP = '\u00A0';
const MINUS = '\u2212';

/** Erwartete Anzeige ohne Rücksicht auf die Art des Leerzeichens vor „€“. */
const normalize = (text: string) => text.replace(/[\u00A0\u202F]/g, ' ');

const positiveAmount = fc.integer({ min: 1, max: MAX_INPUT_AMOUNT }).map(cent);
const anyAmount = fc.integer({ min: -1_000_000_000, max: 1_000_000_000 }).map(cent);

describe('cent', () => {
  it('[NFA-ZUV-01] akzeptiert sichere Ganzzahlen', () => {
    expect(cent(0)).toBe(0);
    expect(cent(59_050)).toBe(59_050);
    expect(cent(-200)).toBe(-200);
  });

  it('[NFA-ZUV-01] lehnt Kommazahlen, NaN und unsichere Werte ab', () => {
    expect(() => cent(0.5)).toThrow(RangeError);
    expect(() => cent(Number.NaN)).toThrow(RangeError);
    expect(() => cent(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => cent(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('macht aus -0 eine 0', () => {
    expect(Object.is(cent(-0), 0)).toBe(true);
  });
});

describe('Rechnen', () => {
  it('summiert Beträge exakt (0,10 € + 0,20 € = 0,30 €)', () => {
    expect(sumCents([cent(10), cent(20)])).toBe(30);
    expect(sumCents([])).toBe(ZERO_CENT);
  });

  it('subtrahiert Beträge', () => {
    expect(subtractCents(cent(105_075), cent(12_000))).toBe(93_075);
  });

  it('Summe ist unabhängig von der Reihenfolge', () => {
    fc.assert(
      fc.property(fc.array(anyAmount, { maxLength: 50 }), (values) => {
        expect(sumCents([...values].reverse())).toBe(sumCents(values));
      }),
    );
  });

  describe('divideCents', () => {
    it('teilt und rundet kaufmännisch', () => {
      expect(divideCents(cent(1000), 4)).toBe(250);
      expect(divideCents(cent(1000), 3)).toBe(333); // 333,33…
      expect(divideCents(cent(1001), 2)).toBe(501); // 500,5 → 501
      expect(divideCents(cent(-1001), 2)).toBe(-501); // \u2212500,5 → \u2212501
      expect(divideCents(cent(-1000), 3)).toBe(-333);
    });

    it('lehnt ungültige Divisoren ab', () => {
      expect(() => divideCents(cent(100), 0)).toThrow(RangeError);
      expect(() => divideCents(cent(100), -1)).toThrow(RangeError);
      expect(() => divideCents(cent(100), 1.5)).toThrow(RangeError);
    });

    it('Ergebnis weicht höchstens einen halben Cent vom exakten Wert ab', () => {
      fc.assert(
        fc.property(anyAmount, fc.integer({ min: 1, max: 1000 }), (amount, divisor) => {
          const result = divideCents(amount, divisor);
          expect(Math.abs(result * divisor - amount)).toBeLessThanOrEqual(divisor / 2);
        }),
      );
    });
  });

  describe('prorateHourly', () => {
    it('[FA-BUC-10] 4,75 h × 15 € ergibt 71,25 €', () => {
      expect(prorateHourly(cent(1500), 285)).toBe(7125);
    });

    it('[FA-ABR-05] rundet kaufmännisch auf ganze Cent', () => {
      expect(prorateHourly(cent(1250), 1)).toBe(21); // 20,83 ct → 21
      expect(prorateHourly(cent(1260), 1)).toBe(21); // 21,0 ct
      expect(prorateHourly(cent(30), 1)).toBe(1); // 0,5 ct → 1
      expect(prorateHourly(cent(29), 1)).toBe(0); // 0,48 ct → 0
      expect(prorateHourly(cent(1700), 0)).toBe(0);
    });

    it('lehnt ungültige Minuten ab', () => {
      expect(() => prorateHourly(cent(1500), -1)).toThrow(RangeError);
      expect(() => prorateHourly(cent(1500), 1.5)).toThrow(RangeError);
    });

    it('lehnt unsichere Zwischenergebnisse ab', () => {
      expect(() => prorateHourly(cent(Number.MAX_SAFE_INTEGER), 60)).toThrow(RangeError);
    });
  });
});

describe('formatAmount', () => {
  it('[NFA-DES-08] formatiert deutsch mit Tausenderpunkt und Komma', () => {
    expect(normalize(formatAmount(cent(123_456)))).toBe('1.234,56 €');
    expect(normalize(formatAmount(cent(1)))).toBe('0,01 €');
    expect(normalize(formatAmount(cent(0)))).toBe('0,00 €');
  });

  it('[NFA-DES-08] verwendet das typografische Minus', () => {
    expect(normalize(formatAmount(cent(-500)))).toBe(`${MINUS}5,00 €`);
  });

  it('zeigt auf Wunsch immer ein Vorzeichen', () => {
    expect(normalize(formatAmount(cent(625), { signDisplay: 'always' }))).toBe('+6,25 €');
    expect(normalize(formatAmount(cent(-625), { signDisplay: 'always' }))).toBe(`${MINUS}6,25 €`);
  });

  it('[NFA-ERW-10] unterstützt andere Sprachen und Währungen', () => {
    expect(formatAmount(cent(123_456), { locale: 'en-US', currency: 'USD' })).toBe('$1,234.56');
  });

  it('nutzt für wiederholte Aufrufe denselben Formatierer', () => {
    expect(formatAmount(cent(100))).toBe(formatAmount(cent(100)));
  });
});

describe('parseAmount', () => {
  const ok = (value: number) => ({ ok: true, value });
  const err = (error: string) => ({ ok: false, error });

  it.each([
    ['590', 59_000],
    ['590,5', 59_050],
    ['590,50', 59_050],
    ['0,01', 1],
    ['590,', 59_000],
    [',5', 50],
    ['1.234', 123_400],
    ['1.234,56', 123_456],
    ['12.345,6', 1_234_560],
    ['99.999,99', 9_999_999],
    ['007', 700],
    ['12.5', 1250],
    ['12.50', 1250],
    [' 590 ', 59_000],
    ['590 €', 59_000],
    [`590${NBSP}€`, 59_000],
    ['€590', 59_000],
  ])('[FA-BUC-09] liest „%s“ als %i Cent', (input, expected) => {
    expect(parseAmount(input)).toEqual(ok(expected));
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['€', 'empty'],
    [',', 'invalid_format'],
    ['.', 'invalid_format'],
    ['abc', 'invalid_format'],
    ['5a', 'invalid_format'],
    ['1,2,3', 'invalid_format'],
    ['1,2a', 'invalid_format'],
    ['12.34.5', 'invalid_format'],
    ['1.23,00', 'invalid_format'],
    ['12.3456', 'invalid_format'],
    ['1,234', 'too_many_decimals'],
    ['-5', 'negative'],
    [`${MINUS}5`, 'negative'],
    ['0', 'zero'],
    ['0,00', 'zero'],
    ['100000', 'too_large'],
    ['100.000', 'too_large'],
    ['99999999999999999999', 'too_large'],
  ])('[FA-BUC-09] lehnt „%s“ ab (%s)', (input, expected) => {
    expect(parseAmount(input)).toEqual(err(expected));
  });

  it('[FA-BUC-09] Obergrenze aus der Eingaberegel entspricht MAX_INPUT_AMOUNT', () => {
    expect(parseAmount('99999,99')).toEqual(ok(MAX_INPUT_AMOUNT));
    expect(parseAmount('99999,991')).toEqual(err('too_many_decimals'));
  });

  it('[FA-BUC-09] liest jeden formatierten Betrag wieder exakt ein', () => {
    fc.assert(
      fc.property(positiveAmount, (amount: Cent) => {
        expect(parseAmount(formatAmount(amount))).toEqual(ok(amount));
      }),
    );
  });
});
