/** Regel 17: Betrag aus Stunden × Stundenlohn (FA-BUC-10). Alle Werte erfunden. */
import { describe, expect, it } from 'vitest';
import { cent } from './money.ts';
import { MAX_HOURS, formatHours, hourlyAmount, parseHours } from './hours.ts';

const H = 3600;

describe('[Regel 17] parseHours', () => {
  it.each([
    ['6', 6 * H],
    ['6,5', 6.5 * H],
    ['6.5', 6.5 * H],
    ['0,25', 0.25 * H],
    [' 7,75 h ', 7.75 * H],
    ['6:30', 6.5 * H],
    ['6:05', 6 * H + 5 * 60],
    ['0:45', 45 * 60],
    ['12,33', 12 * H + 33 * 36],
  ])('liest „%s“', (input, seconds) => {
    expect(parseHours(input)).toEqual({ ok: true, seconds });
  });

  it.each([
    ['', 'empty'],
    ['abc', 'invalid_format'],
    ['6,5,5', 'invalid_format'],
    ['6:60', 'invalid_format'],
    ['6:5', 'invalid_format'],
    ['-3', 'invalid_format'],
    ['6,555', 'too_many_decimals'],
    ['0', 'zero'],
    ['0:00', 'zero'],
    ['1000', 'too_large'],
    ['999:30', 'too_large'],
  ])('lehnt „%s“ ab (%s)', (input, error) => {
    expect(parseHours(input)).toEqual({ ok: false, error });
  });

  it('erlaubt bis zur Obergrenze', () => {
    expect(parseHours(String(MAX_HOURS))).toEqual({ ok: true, seconds: MAX_HOURS * H });
  });
});

describe('[Regel 17] hourlyAmount', () => {
  it('rechnet Stunden × Satz auf ganze Cent', () => {
    expect(hourlyAmount(cent(1350), 6.5 * H)).toBe(cent(8775));
    expect(hourlyAmount(cent(1300), 8 * H)).toBe(cent(10400));
  });

  it('rundet kaufmännisch', () => {
    // 12,33 h × 13,45 € = 165,8385 € → 165,84 €
    expect(hourlyAmount(cent(1345), 12 * H + 33 * 36)).toBe(cent(16584));
    // 0,5 Cent wird aufgerundet: 1 Sekunde × 18,00 €/h = 0,5 Cent
    expect(hourlyAmount(cent(1800), 1)).toBe(cent(1));
  });

  it('stimmt für Minuten mit prorateHourly überein', () => {
    expect(hourlyAmount(cent(1700), 270 * 60)).toBe(cent(7650));
  });

  it('lehnt ungültige Dauer ab', () => {
    expect(() => hourlyAmount(cent(1000), -1)).toThrow(RangeError);
    expect(() => hourlyAmount(cent(1000), 1.5)).toThrow(RangeError);
    expect(() => hourlyAmount(cent(9_999_999), 2 ** 40)).toThrow('Zwischenergebnis zu groß');
  });
});

describe('[Regel 17] formatHours', () => {
  it('zeigt Stunden mit Komma, ohne überflüssige Nullen', () => {
    expect(formatHours(6.5 * H)).toBe('6,5');
    expect(formatHours(8 * H)).toBe('8');
    expect(formatHours(6 * H + 5 * 60)).toBe('6,08');
    expect(formatHours(12 * H + 33 * 36)).toBe('12,33');
  });
});
