import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { aFest, euro, testId, TEST_TIMESTAMP } from '../testing/builders.ts';
import {
  calculateFest,
  dailyFigures,
  distributeEvenly,
  festYear,
  isCounted,
  isValidManualDistribution,
  sharesOf,
  summarizeYears,
} from './calc.ts';
import type { Entry, Shift } from './model.ts';
import { cent } from './money.ts';
import type { Timestamp } from './time.ts';

const DELETED = '2026-09-20T10:00:00.000Z' as Timestamp;

describe('[Regel 1] isCounted', () => {
  it('zählt bestätigte und geschätzte, aber keine theoretischen Buchungen', () => {
    const { entries } = aFest()
      .day('2026-09-11', 1, { certainty: 'confirmed' })
      .day('2026-09-12', 1, { certainty: 'estimated' })
      .day('2026-09-13', 1, { certainty: 'hypothetical' })
      .build();
    expect(entries.map(isCounted)).toEqual([true, true, false]);
  });
});

describe('[Regel 8] distributeEvenly', () => {
  it('verteilt Rest-Cents nacheinander auf die ersten Anteile', () => {
    expect(distributeEvenly(cent(101), 3)).toEqual([34, 34, 33]);
    expect(distributeEvenly(cent(100), 4)).toEqual([25, 25, 25, 25]);
    expect(distributeEvenly(cent(0), 2)).toEqual([0, 0]);
  });

  it('lehnt ungültige Anteile und negative Beträge ab', () => {
    expect(() => distributeEvenly(cent(100), 0)).toThrow(RangeError);
    expect(() => distributeEvenly(cent(100), 1.5)).toThrow(RangeError);
    expect(() => distributeEvenly(cent(-100), 2)).toThrow(RangeError);
  });

  it('Summe stimmt immer exakt, kein Anteil weicht mehr als 1 Cent ab', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 1, max: 30 }),
        (total, parts) => {
          const shares = distributeEvenly(cent(total), parts);
          expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
          expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});

describe('[Regel 8] manuelle Verteilung', () => {
  const { entries } = aFest()
    .multiEntry(['2026-09-12', '2026-09-13'], 'commission', 640, { shares: [303, 337] })
    .build();
  const manual = entries[0] as Entry;

  it('akzeptiert Anteile, die genau den Betrag ergeben', () => {
    expect(isValidManualDistribution(manual)).toBe(true);
  });

  it('lehnt falsche Summen, fehlende, doppelte oder negative Anteile ab', () => {
    const [first, second] = manual.shiftIds as [
      Entry['shiftIds'][number],
      Entry['shiftIds'][number],
    ];
    const withShares = (shares: { shiftId: typeof first; amount: number }[]) => ({
      ...manual,
      distribution: {
        kind: 'manual' as const,
        shares: shares.map((s) => ({ ...s, amount: cent(s.amount) })),
      },
    });
    expect(isValidManualDistribution(withShares([{ shiftId: first, amount: 64_000 }]))).toBe(false);
    expect(
      isValidManualDistribution(
        withShares([
          { shiftId: first, amount: 33_000 },
          { shiftId: second, amount: 33_000 },
        ]),
      ),
    ).toBe(false);
    expect(
      isValidManualDistribution(
        withShares([
          { shiftId: first, amount: 30_300 },
          { shiftId: first, amount: 33_700 },
        ]),
      ),
    ).toBe(false);
    expect(
      isValidManualDistribution(
        withShares([
          { shiftId: first, amount: 30_300 },
          { shiftId: testId(), amount: 33_700 },
        ]),
      ),
    ).toBe(false);
    expect(
      isValidManualDistribution(
        withShares([
          { shiftId: first, amount: 74_000 },
          { shiftId: second, amount: -10_000 },
        ]),
      ),
    ).toBe(false);
  });

  it('ist für gleichmäßige oder fehlende Verteilung nicht zutreffend', () => {
    expect(isValidManualDistribution({ ...manual, distribution: { kind: 'even' } })).toBe(false);
    expect(isValidManualDistribution({ ...manual, distribution: null })).toBe(false);
  });

  it('sharesOf liefert die manuellen Anteile', () => {
    expect(sharesOf(manual, new Map()).map((s) => s.amount)).toEqual([euro(303), euro(337)]);
  });
});

describe('sharesOf', () => {
  it('liefert für Fest-Posten keine Tagesanteile', () => {
    const { entries } = aFest().festEntry('back_payment', 50).build();
    expect(sharesOf(entries[0] as Entry, new Map())).toEqual([]);
  });

  it('sortiert ohne Schicht-Infos nach ID', () => {
    const { entries } = aFest()
      .multiEntry(['2026-09-12', '2026-09-13'], 'commission', 0.01)
      .build();
    const entry = entries[0] as Entry;
    // Ohne Schicht-Infos wird nach ID sortiert: die erste ID bekommt den Rest-Cent.
    const shares = sharesOf(entry, new Map());
    expect(shares.map((s) => s.amount)).toEqual([1, 0]);
    expect(shares[0]?.shiftId).toBe([...entry.shiftIds].sort()[0]);
  });
});

describe('dailyFigures', () => {
  it('zeigt theoretische Beträge, zählt sie aber nicht', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-09-11', 250, { certainty: 'hypothetical', status: 'cancelled' })
      .build();
    const [day] = dailyFigures(fest, shifts, entries);
    expect(day?.income).toBe(0);
    expect(day?.status).toBe('cancelled');
    expect(day?.entries).toHaveLength(1);
  });

  it('trennt Einnahmen und Ausgaben und markiert Schätzungen', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-09-12', 560)
      .shiftEntry('2026-09-12', 'tip_out', 22, { certainty: 'estimated' })
      .shiftEntry('2026-09-13', 'tax_withheld', 10, { certainty: 'estimated' })
      .build();
    const [sat, sun] = dailyFigures(fest, shifts, entries);
    expect(sat?.income).toBe(euro(560));
    expect(sat?.expense).toBe(euro(22));
    expect(sat?.hasEstimates).toBe(true);
    // Eine geschätzte Info-Buchung macht die Summen nicht zu Schätzungen.
    expect(sun?.hasEstimates).toBe(false);
    expect(sun?.income).toBe(0);
  });

  it('markiert Anteile aus Sammelbuchungen', () => {
    const { fest, shifts, entries } = aFest()
      .multiEntry(['2026-09-12', '2026-09-13'], 'commission', 640)
      .build();
    const days = dailyFigures(fest, shifts, entries);
    expect(days.every((day) => day.entries[0]?.isShared)).toBe(true);
    expect(days[0]?.entries[0]?.note).toBeNull();
  });

  it('ignoriert gelöschte Schichten, gelöschte Buchungen und fremde Feste', () => {
    const own = aFest().day('2026-09-11', 100).day('2026-09-12', 202).build();
    const other = aFest().day('2026-09-11', 999).build();
    const [deletedShift, keptShift] = own.shifts as [Shift, Shift];
    const shifts = [{ ...deletedShift, deletedAt: DELETED }, keptShift, ...other.shifts];
    const entries = [
      ...own.entries,
      { ...(own.entries[1] as Entry), id: testId(), deletedAt: DELETED },
      ...other.entries,
    ];

    const days = dailyFigures(own.fest, shifts, entries);
    expect(days).toHaveLength(1);
    expect(days[0]?.income).toBe(euro(202));
  });
});

describe('calculateFest', () => {
  it('liefert ohne Arbeitstage keine Durchschnitte', () => {
    const figures = aFest().festEntry('back_payment', 50).figures();
    expect(figures.workdays).toBe(0);
    expect(figures.grossPerDay).toBeNull();
    expect(figures.netPerDay).toBeNull();
    expect(figures.workedMinutes).toBeNull();
    expect(figures.grossPerHour).toBeNull();
  });

  it('[Regel 6] berechnet Ø Brutto und Ø Netto pro Tag inklusive Fest-Posten', () => {
    const figures = aFest()
      .day('2026-09-11', 100)
      .day('2026-09-12', 202)
      .festEntry('back_payment', 100)
      .festEntry('accommodation', 50)
      .figures();
    expect(figures.grossPerDay).toBe(euro(201));
    expect(figures.netPerDay).toBe(euro(176));
  });

  it('[Regel 7] berechnet Ø pro Stunde, wenn alle Uhrzeiten vorliegen', () => {
    const figures = aFest()
      .day('2026-09-11', 404, { start: '18:00', end: '02:00' })
      .day('2026-09-12', 196, { start: '18:00', end: '22:00' })
      .festEntry('tip_out', 72)
      .figures();
    expect(figures.workedMinutes).toBe(720);
    expect(figures.grossPerHour).toBe(euro(50));
    expect(figures.netPerHour).toBe(euro(44));
  });

  it('[Regel 7] keine Stundenwerte, wenn eine Schicht keine Uhrzeiten hat', () => {
    const figures = aFest()
      .day('2026-09-11', 404, { start: '18:00', end: '02:00' })
      .day('2026-09-12', 196)
      .figures();
    expect(figures.workedMinutes).toBeNull();
    expect(figures.grossPerHour).toBeNull();
  });

  describe('[Regel 9] Soll/Ist', () => {
    const timed = { start: '16:00', end: '20:00' };

    it('gibt es nicht bei Provision, auch mit Stundensatz', () => {
      const figures = aFest({ payModel: 'commission', hourlyRate: euro(15) })
        .day('2026-09-11', 100, timed)
        .figures();
      expect(figures.expected).toBeNull();
      expect(figures.expectedDifference).toBeNull();
    });

    it('gibt es nicht ohne Stundensatz', () => {
      const figures = aFest({ payModel: 'hourly' }).day('2026-09-11', 66, timed).figures();
      expect(figures.expected).toBeNull();
    });

    it('gibt es nicht ohne vollständige Uhrzeiten', () => {
      const figures = aFest({ payModel: 'hourly', hourlyRate: euro(15) })
        .day('2026-09-11', 66)
        .figures();
      expect(figures.expected).toBeNull();
    });

    it('rechnet bei gemischter Vergütung nur Lohn als Ist', () => {
      const figures = aFest({ payModel: 'mixed', hourlyRate: euro(17) })
        .day('2026-09-11', 68, { ...timed, category: 'wage' })
        .shiftEntry('2026-09-11', 'commission', 115.5)
        .figures();
      expect(figures.expected).toBe(euro(68));
      expect(figures.actual).toBe(euro(68));
      expect(figures.expectedDifference).toBe(0);
      expect(figures.gross).toBe(euro(183.5));
    });
  });

  it('ignoriert gelöschte und fremde Buchungen sowie theoretische Ist-Löhne', () => {
    const own = aFest({ payModel: 'hourly' })
      .day('2026-09-11', 100)
      .day('2026-09-12', 50, { certainty: 'hypothetical' })
      .build();
    const other = aFest().day('2026-09-11', 999).build();
    const entries = [
      ...own.entries,
      { ...(own.entries[0] as Entry), id: testId(), deletedAt: DELETED },
      ...other.entries,
    ];
    const figures = calculateFest(own.fest, [...own.shifts, ...other.shifts], entries);
    expect(figures.gross).toBe(euro(100));
    expect(figures.actual).toBe(euro(100));
  });

  it('Reihenfolge der Buchungen ändert kein Ergebnis', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-09-11', 350)
      .day('2026-09-12', 560)
      .shiftEntry('2026-09-12', 'tip_out', 22)
      .multiEntry(['2026-09-13', '2026-09-14'], 'commission', 640.01)
      .festEntry('back_payment', 95)
      .festEntry('tax_withheld', 202)
      .build();
    const expected = calculateFest(fest, shifts, entries);
    fc.assert(
      fc.property(fc.shuffledSubarray(entries, { minLength: entries.length }), (shuffled) => {
        expect(calculateFest(fest, shifts, shuffled)).toEqual(expected);
      }),
    );
  });

  it('[Regel 12] Info-Posten ändern nie Brutto, Abzüge oder Netto', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 9_999_999 }), (tax) => {
        const base = aFest().day('2026-07-17', 303).festEntry('back_payment', 50);
        const without = base.figures();
        const withTax = base.festEntry('tax_withheld', tax / 100).figures();
        expect(withTax.gross).toBe(without.gross);
        expect(withTax.deductions).toBe(without.deductions);
        expect(withTax.net).toBe(without.net);
      }),
    );
  });
});

describe('[Regel 10] festYear', () => {
  it('nimmt das Jahr der ersten Schicht', () => {
    const { fest, shifts } = aFest().day('2026-01-02', 1).day('2025-12-28', 1).build();
    expect(festYear(fest, shifts)).toBe(2025);
  });

  it('nimmt ohne Schichten das Jahr der Anlage (in lokaler Zeit)', () => {
    const { fest } = aFest({ createdAt: '2026-12-31T23:30:00.000Z' as Timestamp }).build();
    // 23:30 UTC am 31.12. ist in Berlin schon 2027.
    expect(festYear(fest, [])).toBe(2027);
  });

  it('ignoriert gelöschte Schichten', () => {
    const { fest, shifts } = aFest({ createdAt: TEST_TIMESTAMP }).day('2025-05-01', 1).build();
    const deleted = shifts.map((s) => ({ ...s, deletedAt: DELETED }));
    expect(festYear(fest, deleted)).toBe(2026);
  });
});

describe('[Regel 11] summarizeYears', () => {
  it('summiert pro Jahr und gesamt, Jahre absteigend', () => {
    const a = aFest().day('2025-09-12', 100, { certainty: 'estimated' }).figures();
    const b = aFest().day('2026-09-12', 202).festEntry('tip_out', 22).figures();
    const c = aFest().day('2026-07-01', 304).figures();

    const { years, total } = summarizeYears([
      { year: 2025, figures: a },
      { year: 2026, figures: b },
      { year: 2026, figures: c },
    ]);

    expect(years.map((y) => [y.year, y.net, y.festCount, y.hasEstimates])).toEqual([
      [2026, euro(484), 2, false],
      [2025, euro(100), 1, true],
    ]);
    expect(total).toEqual({
      gross: euro(606),
      deductions: euro(22),
      net: euro(584),
      festCount: 3,
      hasEstimates: true,
    });
  });

  it('liefert für keine Feste leere Summen', () => {
    expect(summarizeYears([])).toEqual({
      years: [],
      total: { gross: 0, deductions: 0, net: 0, festCount: 0, hasEstimates: false },
    });
  });
});
