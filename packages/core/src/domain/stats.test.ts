import { describe, expect, it } from 'vitest';
import { aFest, euro } from '../testing/builders.ts';
import { calculateFest, dailyFigures } from './calc.ts';
import type { Entry, Shift } from './model.ts';
import { cent } from './money.ts';
import {
  bestDay,
  bestFest,
  compareWithPreviousYear,
  datedAmounts,
  deductionsByCategory,
  monthlyNet,
  netOf,
  sameDayPreviousYear,
  weekdayAverages,
  weekdayOf,
  type DatedAmount,
} from './stats.ts';
import { isoDate, type Timestamp } from './time.ts';

const dated = (
  date: string,
  amount: number,
  category: DatedAmount['category'] = 'daily_earnings',
) => ({
  date: isoDate(date),
  amount: euro(amount),
  category,
});

describe('[Regel 14] datedAmounts', () => {
  it('ordnet Tage, Anteile und Fest-Posten zu und lässt Theoretisches weg', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-07-31', 333)
      .day('2026-08-02', 99, { certainty: 'hypothetical' })
      .multiEntry(['2026-08-01', '2026-07-31'], 'commission', 101)
      .festEntry('back_payment', 77)
      .festEntry('tax_withheld', 55)
      .build();

    expect(datedAmounts(fest, shifts, entries)).toEqual([
      { date: '2026-07-31', category: 'daily_earnings', amount: euro(333) },
      { date: '2026-07-31', category: 'commission', amount: euro(50.5) },
      { date: '2026-08-01', category: 'commission', amount: euro(50.5) },
      { date: '2026-08-02', category: 'back_payment', amount: euro(77) },
      { date: '2026-08-02', category: 'tax_withheld', amount: euro(55) },
    ]);
  });

  it('ordnet Fest-Posten ohne Tage dem Tag der Anlage zu und ignoriert Gelöschtes', () => {
    const built = aFest({ createdAt: '2026-03-04T10:00:00.000Z' as Timestamp })
      .festEntry('bonus', 12)
      .festEntry('bonus', 13)
      .build();
    const entries = [
      built.entries[0] as Entry,
      { ...(built.entries[1] as Entry), deletedAt: built.fest.createdAt },
    ];
    expect(datedAmounts(built.fest, built.shifts, entries)).toEqual([
      { date: '2026-03-04', category: 'bonus', amount: euro(12) },
    ]);
  });

  it('lässt Anteile gelöschter Tage weg', () => {
    const built = aFest().multiEntry(['2026-08-01', '2026-08-02'], 'commission', 101).build();
    const [first, second] = built.shifts as [Shift, Shift];
    const shifts = [first, { ...second, deletedAt: built.fest.createdAt }];
    expect(datedAmounts(built.fest, shifts, built.entries)).toEqual([
      { date: '2026-08-01', category: 'commission', amount: euro(50.5) },
    ]);
  });

  it('netOf zieht Ausgaben ab und ignoriert Info-Posten', () => {
    expect(
      netOf([
        dated('2026-01-01', 111),
        dated('2026-01-01', 11, 'tip_out'),
        dated('2026-01-01', 99, 'tax_withheld'),
      ]),
    ).toBe(euro(100));
  });
});

describe('[Regel 15] Vorjahresvergleich bis heute', () => {
  it('nimmt im Nicht-Schaltjahr den 28. Februar statt des 29.', () => {
    expect(sameDayPreviousYear(isoDate('2028-02-29'))).toBe('2027-02-28');
    expect(sameDayPreviousYear(isoDate('2026-09-12'))).toBe('2025-09-12');
  });

  it('vergleicht bis zum selben Kalendertag, einschließlich', () => {
    const items = [
      dated('2025-05-01', 400),
      dated('2025-09-12', 100),
      dated('2025-09-13', 999), // nach dem Stichtag
      dated('2026-04-30', 444),
      dated('2026-09-12', 111),
      dated('2026-09-12', 5, 'tip_out'),
    ];
    expect(compareWithPreviousYear(items, isoDate('2026-09-12'))).toEqual({
      current: euro(550),
      previous: euro(500),
      difference: euro(50),
      percent: 10,
    });
  });

  it('rundet Prozent auf ganze Zahlen und kennt Rückgänge', () => {
    const items = [dated('2025-01-10', 300.03), dated('2026-01-10', 100.01)];
    expect(compareWithPreviousYear(items, isoDate('2026-02-01'))).toMatchObject({
      difference: euro(-200.02),
      percent: -67,
    });
  });

  it('gibt Prozent nur bei positivem Vorjahr an', () => {
    const items = [dated('2025-10-01', 111), dated('2026-01-10', 100)];
    expect(compareWithPreviousYear(items, isoDate('2026-02-01'))).toMatchObject({
      previous: 0,
      percent: null,
    });
  });

  it('ergibt ohne Beträge im Vorjahr nichts', () => {
    expect(compareWithPreviousYear([dated('2026-01-10', 100)], isoDate('2026-02-01'))).toBeNull();
  });
});

describe('[Regel 14] monthlyNet', () => {
  it('summiert Netto je Monat des Jahres', () => {
    const months = monthlyNet(
      [
        dated('2026-01-31', 13),
        dated('2026-12-01', 15),
        dated('2026-12-02', 2, 'penalty'),
        dated('2025-12-01', 99),
      ],
      2026,
    );
    expect(months).toHaveLength(12);
    expect(months[0]).toBe(euro(13));
    expect(months[11]).toBe(euro(13));
    expect(months.slice(1, 11).every((m) => m === 0)).toBe(true);
  });
});

describe('[Regel 16] Wochentage', () => {
  it('weekdayOf zählt ab Montag', () => {
    expect(weekdayOf(isoDate('2026-09-14'))).toBe(0); // Montag
    expect(weekdayOf(isoDate('2026-09-13'))).toBe(6); // Sonntag
  });

  it('bildet den Schnitt je Wochentag aus gearbeiteten Tagen ohne Fest-Posten', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-09-12', 404) // Sa
      .day('2026-09-19', 202) // Sa
      .day('2026-09-13', 111) // So
      .day('2026-09-14', 99, { status: 'cancelled' }) // Mo, ausgefallen
      .festEntry('back_payment', 1000)
      .build();
    expect(weekdayAverages(dailyFigures(fest, shifts, entries))).toEqual([
      { weekday: 5, average: euro(303), days: 2 },
      { weekday: 6, average: euro(111), days: 1 },
    ]);
  });
});

describe('Bester Tag und bestes Fest', () => {
  const day = (date: string, income: number, status: 'worked' | 'cancelled' = 'worked') => ({
    date: isoDate(date),
    income: euro(income),
    status,
  });

  it('bester Tag: höchste Einnahmen, bei Gleichstand der frühere, ohne ausgefallene', () => {
    expect(
      bestDay([day('2026-09-13', 404), day('2026-09-12', 404), day('2026-09-14', 999, 'cancelled')])
        ?.date,
    ).toBe('2026-09-12');
    expect(bestDay([day('2026-09-12', 0)])).toBeUndefined();
  });

  it('bestes Fest: höchster Ø Brutto/Tag, bei Gleichstand das frühere', () => {
    const a = {
      name: 'A',
      figures: aFest().day('2026-07-01', 404).figures(),
      firstDate: isoDate('2026-07-01'),
    };
    const b = {
      name: 'B',
      figures: aFest().day('2026-06-01', 404).figures(),
      firstDate: isoDate('2026-06-01'),
    };
    const c = {
      name: 'C',
      figures: aFest().day('2026-05-01', 303).figures(),
      firstDate: isoDate('2026-05-01'),
    };
    const none = {
      name: 'leer',
      figures: aFest().festEntry('bonus', 999).figures(),
      firstDate: null,
    };
    expect(bestFest([c, a, b, none])?.name).toBe('B');
    expect(bestFest([none])).toBeUndefined();
  });
});

describe('Abzüge nach Kategorie', () => {
  it('summiert Ausgaben je Kategorie, absteigend', () => {
    expect(
      deductionsByCategory([
        dated('2026-01-01', 11, 'tip_out'),
        dated('2026-01-02', 12, 'tip_out'),
        dated('2026-01-02', 23, 'accommodation'),
        dated('2026-01-02', 7, 'penalty'),
        dated('2026-01-02', 500),
        dated('2026-01-02', 50, 'tax_withheld'),
      ]),
    ).toEqual([
      { category: 'accommodation', amount: euro(23) },
      { category: 'tip_out', amount: euro(23) },
      { category: 'penalty', amount: euro(7) },
    ]);
  });

  it('stimmt mit den Abzügen der Fest-Kennzahlen überein', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-09-12', 333)
      .shiftEntry('2026-09-12', 'tip_out', 13)
      .festEntry('accommodation', 99)
      .build();
    const total = deductionsByCategory(datedAmounts(fest, shifts, entries)).reduce(
      (sum, item) => sum + item.amount,
      0,
    );
    expect(cent(total)).toBe(calculateFest(fest, shifts, entries).deductions);
  });
});
