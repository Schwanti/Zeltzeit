import { describe, expect, it } from 'vitest';
import {
  MAX_RANGE_DAYS,
  addDays,
  datesBetween,
  isIsoDate,
  isLocalTime,
  isTimestamp,
  isoDate,
  localTime,
  shiftMinutes,
  toIsoDate,
  toTimestamp,
  workdayOf,
  yearOf,
} from './time.ts';

const d = isoDate;
const t = localTime;

describe('Kalenderdaten', () => {
  it.each(['2026-09-11', '2024-02-29', '2026-12-31'])('erkennt %s als gültig', (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  it.each(['2026-02-29', '2026-13-01', '2026-00-10', '2026-9-11', '11.09.2026', '', 20260911])(
    'lehnt %s ab',
    (value) => {
      expect(isIsoDate(value)).toBe(false);
    },
  );

  it('isoDate wirft bei ungültigen Werten', () => {
    expect(isoDate('2026-09-11')).toBe('2026-09-11');
    expect(() => isoDate('2026-02-30')).toThrow(RangeError);
  });

  it('verschiebt Daten über Monats- und Jahresgrenzen', () => {
    expect(addDays(d('2026-09-30'), 1)).toBe('2026-10-01');
    expect(addDays(d('2026-01-01'), -1)).toBe('2025-12-31');
    expect(addDays(d('2026-10-25'), 1)).toBe('2026-10-26'); // Tag der Zeitumstellung
  });

  it('liest das Jahr', () => {
    expect(yearOf(d('2025-12-28'))).toBe(2025);
  });

  it('bildet das lokale Datum eines Zeitpunkts', () => {
    // 23:30 UTC am 11.09. ist in Berlin bereits der 12.09.
    expect(toIsoDate(new Date('2026-09-11T23:30:00Z'))).toBe('2026-09-12');
  });
});

describe('[FA-BUC-04] datesBetween', () => {
  it('liefert alle Tage einschließlich Anfang und Ende', () => {
    expect(datesBetween(d('2026-09-12'), d('2026-09-14'))).toEqual([
      '2026-09-12',
      '2026-09-13',
      '2026-09-14',
    ]);
    expect(datesBetween(d('2026-09-12'), d('2026-09-12'))).toEqual(['2026-09-12']);
    expect(datesBetween(d('2026-10-24'), d('2026-10-26'))).toHaveLength(3); // Zeitumstellung
  });

  it('lehnt umgekehrte und zu lange Bereiche ab', () => {
    expect(() => datesBetween(d('2026-09-14'), d('2026-09-12'))).toThrow(RangeError);
    expect(datesBetween(d('2026-01-01'), d('2026-03-03'))).toHaveLength(MAX_RANGE_DAYS);
    expect(() => datesBetween(d('2026-01-01'), d('2026-03-04'))).toThrow(RangeError);
  });
});

describe('Uhrzeiten und Zeitstempel', () => {
  it.each(['00:00', '18:30', '23:59'])('erkennt %s als gültige Uhrzeit', (value) => {
    expect(isLocalTime(value)).toBe(true);
  });

  it.each(['24:00', '7:30', '18:60', '18-30', null])('lehnt %s als Uhrzeit ab', (value) => {
    expect(isLocalTime(value)).toBe(false);
  });

  it('localTime wirft bei ungültigen Werten', () => {
    expect(localTime('18:00')).toBe('18:00');
    expect(() => localTime('25:00')).toThrow(RangeError);
  });

  it('erzeugt und erkennt Zeitstempel in UTC', () => {
    const stamp = toTimestamp(new Date('2026-09-11T22:15:00Z'));
    expect(stamp).toBe('2026-09-11T22:15:00.000Z');
    expect(isTimestamp(stamp)).toBe(true);
    expect(isTimestamp('2026-09-11T22:15:00Z')).toBe(true);
    expect(isTimestamp('2026-09-11 22:15')).toBe(false);
    expect(isTimestamp('2026-02-30T10:00:00Z')).toBe(false);
    expect(isTimestamp(42)).toBe(false);
  });
});

describe('[FA-SCH-05] Arbeitstag endet um 06:00', () => {
  it('ordnet 01:15 Uhr dem Vortag zu', () => {
    expect(workdayOf(new Date(2026, 8, 12, 1, 15))).toBe('2026-09-11');
  });

  it('ordnet 05:59 Uhr dem Vortag zu', () => {
    expect(workdayOf(new Date(2026, 8, 12, 5, 59))).toBe('2026-09-11');
  });

  it('ordnet 06:00 Uhr dem neuen Tag zu', () => {
    expect(workdayOf(new Date(2026, 8, 12, 6, 0))).toBe('2026-09-12');
  });

  it('funktioniert über den Jahreswechsel', () => {
    expect(workdayOf(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-31');
  });
});

describe('[FA-SCH-04] Schichtdauer', () => {
  it('rechnet eine Schicht am selben Tag', () => {
    expect(shiftMinutes(d('2026-09-11'), t('16:00'), t('20:45'))).toBe(285);
  });

  it('rechnet eine Schicht über Mitternacht: 18:00–01:30 = 7,5 h', () => {
    expect(shiftMinutes(d('2026-09-11'), t('18:00'), t('01:30'))).toBe(450);
  });

  it('berücksichtigt die Zeitumstellung im Oktober: 20:00–04:00 = 9 h', () => {
    // In der Nacht auf den 25.10.2026 wird die Uhr um 03:00 auf 02:00 zurückgestellt.
    expect(shiftMinutes(d('2026-10-24'), t('20:00'), t('04:00'))).toBe(540);
  });

  it('18:00–01:30 bleibt in der Oktober-Nacht 7,5 h, weil die Umstellung erst um 03:00 ist', () => {
    expect(shiftMinutes(d('2026-10-24'), t('18:00'), t('01:30'))).toBe(450);
  });

  it('berücksichtigt die Zeitumstellung im März: 20:00–04:00 = 7 h', () => {
    // In der Nacht auf den 29.03.2026 springt die Uhr von 02:00 auf 03:00.
    expect(shiftMinutes(d('2026-03-28'), t('20:00'), t('04:00'))).toBe(420);
  });

  it('lehnt gleiche Anfangs- und Endzeit ab', () => {
    expect(() => shiftMinutes(d('2026-09-11'), t('18:00'), t('18:00'))).toThrow(RangeError);
  });
});
