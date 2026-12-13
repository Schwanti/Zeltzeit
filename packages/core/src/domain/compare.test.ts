import { describe, expect, it } from 'vitest';
import { aFest, euro } from '../testing/builders.ts';
import { calculateFest } from './calc.ts';
import {
  categoryTotals,
  changeOf,
  compareFullYears,
  festComparisons,
  festNameKey,
} from './compare.ts';
import type { Entry } from './model.ts';
import { cent } from './money.ts';
import { isoDate } from './time.ts';

/** Fest für den Vergleich: Name, Jahr, erster Tag und Ø Brutto/Tag. */
const item = (name: string, year: number, firstDate: string | null, perDay: number | null) => ({
  fest: { name },
  year,
  firstDate: firstDate === null ? null : isoDate(firstDate),
  figures: { grossPerDay: perDay === null ? null : euro(perDay) },
});

describe('[Regel 18] Gleiche Feste über die Jahre', () => {
  it('festNameKey: Schreibweise, Leerzeichen, Umlaute und Akzente zählen nicht', () => {
    expect(festNameKey('  Kellerfest   Süßenbach ')).toBe(festNameKey('kellerfest suessenbach'));
    expect(festNameKey('Café Muster')).toBe(festNameKey('cafe muster'));
    expect(festNameKey('Volksfest Musterstadt')).not.toBe(
      festNameKey('Volksfest Musterstadt 2025'),
    );
  });

  it('vergleicht nur Namen aus mindestens zwei Jahren, nach dem ersten Tag', () => {
    const groups = festComparisons([
      item('Volksfest Musterstadt', 2026, '2026-08-07', 330),
      item('Einmalig', 2026, '2026-05-01', 100),
      item('volksfest musterstadt', 2025, '2025-08-08', 300),
      item('Frühlingsfest', 2026, '2026-04-24', 150),
      item('Frühlingsfest', 2026, '2026-10-02', 120),
    ]);

    expect(groups).toHaveLength(1);
    const [group] = groups;
    expect(group?.fests.map((f) => [f.item.year, f.change])).toEqual([
      [2025, null],
      [2026, { difference: euro(30), percent: 10 }],
    ]);
  });

  it('ordnet Gruppen nach Namen und kennt Feste ohne Tage und ohne Ø/Tag', () => {
    const groups = festComparisons([
      item('Zeltfest', 2024, null, null),
      item('Zeltfest', 2025, '2025-06-01', 200),
      item('Zeltfest', 2026, '2026-06-01', 0),
      item('Zeltfest', 2027, '2027-06-01', 50),
      item('Almfest', 2025, '2025-07-01', 100),
      item('Almfest', 2024, '2024-07-01', 100),
    ]);

    expect(groups.map((g) => g.fests[0]?.item.fest.name)).toEqual(['Almfest', 'Zeltfest']);
    const zelt = groups[1]?.fests.map((f) => f.change) ?? [];
    // 2024 ohne Ø/Tag: keine Veränderung zu 2025; 2026 mit 0 €: kein Prozent für 2027.
    expect(zelt).toEqual([
      null,
      null,
      { difference: euro(-200), percent: -100 },
      { difference: euro(50), percent: null },
    ]);
    expect(groups[0]?.fests.map((f) => f.change)).toEqual([
      null,
      { difference: cent(0), percent: 0 },
    ]);
  });

  it('sortiert Feste ohne Tage nach dem Jahr hinter Feste desselben Jahres mit Tagen', () => {
    const [group] = festComparisons([
      item('Weinfest', 2026, null, null),
      item('Weinfest', 2026, '2026-09-04', 200),
      item('Weinfest', 2025, null, null),
    ]);
    expect(group?.fests.map((f) => [f.item.year, f.item.firstDate])).toEqual([
      [2025, null],
      [2026, '2026-09-04'],
      [2026, null],
    ]);
  });
});

describe('[Regel 19] Ganzes Jahr gegen Vorjahr', () => {
  it('vergleicht Netto, Brutto, Arbeitstage und Ø Netto/Tag', () => {
    const result = compareFullYears(
      { net: euro(2000), gross: euro(2100), workdays: 10 },
      { net: euro(1600), gross: euro(1650), workdays: 8 },
    );
    expect(result).toEqual({
      current: { net: euro(2000), gross: euro(2100), workdays: 10, netPerDay: euro(200) },
      previous: { net: euro(1600), gross: euro(1650), workdays: 8, netPerDay: euro(200) },
      difference: euro(400),
      percent: 25,
    });
  });

  it('kennt Jahre ohne Arbeitstage und ein Vorjahr ohne Netto', () => {
    const result = compareFullYears(
      { net: euro(50), gross: euro(50), workdays: 0 },
      { net: cent(0), gross: cent(0), workdays: 0 },
    );
    expect(result.current.netPerDay).toBeNull();
    expect(result.percent).toBeNull();
  });

  it('changeOf rundet Prozent auf ganze Zahlen', () => {
    expect(changeOf(euro(100), euro(300))).toEqual({ difference: euro(-200), percent: -67 });
  });
});

describe('[Regel 20] Kategorien im Jahr', () => {
  it('summiert gezählte Buchungen je Kategorie, Sammelbuchungen einmal voll', () => {
    const a = aFest()
      .day('2026-07-03', 300)
      .multiEntry(['2026-07-04', '2026-07-05'], 'daily_earnings', 500)
      .day('2026-07-06', 99, { certainty: 'hypothetical' })
      .festEntry('back_payment', 50, { certainty: 'estimated' })
      .festEntry('accommodation', 80)
      .festEntry('tax_withheld', 40)
      .build();
    const b = aFest()
      .shiftEntry('2026-08-01', 'tip_out', 20)
      .festEntry('accommodation', 10)
      .build();
    const deleted = { ...(b.entries[0] as Entry), id: 'x', deletedAt: b.fest.createdAt } as Entry;

    const totals = categoryTotals([...a.entries, ...b.entries, deleted]);

    expect(totals.income).toEqual([
      { category: 'daily_earnings', amount: euro(800), hasEstimates: false },
      { category: 'back_payment', amount: euro(50), hasEstimates: true },
    ]);
    expect(totals.expense).toEqual([
      { category: 'accommodation', amount: euro(90), hasEstimates: false },
      { category: 'tip_out', amount: euro(20), hasEstimates: false },
    ]);
    expect(totals.withheldTax).toEqual({
      category: 'tax_withheld',
      amount: euro(40),
      hasEstimates: false,
    });
    // Einnahmen ergeben das Brutto, Ausgaben die Abzüge.
    const figures = calculateFest(a.fest, a.shifts, a.entries);
    const sum = (list: { amount: number }[]) => list.reduce((s, x) => s + x.amount, 0);
    expect(sum(categoryTotals(a.entries).income)).toBe(figures.gross);
    expect(sum(categoryTotals(a.entries).expense)).toBe(figures.deductions);
  });

  it('ohne Buchungen gibt es keine Kategorien und keine Steuer-Info', () => {
    expect(categoryTotals([])).toEqual({ income: [], expense: [], withheldTax: null });
  });

  it('ordnet gleiche Beträge nach dem Schlüssel', () => {
    const { entries } = aFest().festEntry('travel', 10).festEntry('penalty', 10).build();
    expect(categoryTotals(entries).expense.map((t) => t.category)).toEqual(['penalty', 'travel']);
  });
});
