/**
 * Abnahmefälle T1–T12 aus KONZEPT.md, Anhang A (TESTKONZEPT.md, Abschnitt 4.2).
 * Jede Änderung der Rechenregeln bekommt hier einen neuen Fall. Alle Daten sind erfunden.
 */
import { describe, expect, it } from 'vitest';
import { aFest, euro } from '../testing/builders.ts';
import { calculateFest, dailyFigures, summarizeYears } from './calc.ts';
import { categoryTotals, compareFullYears, festComparisons } from './compare.ts';
import { endSuggestion, entryHints, lastActivity } from './hints.ts';
import { isoDate, type Timestamp } from './time.ts';
import { cent } from './money.ts';

describe('Abnahmefälle der Rechenregeln (Konzept, Anhang A)', () => {
  it('[T1] Nachzahlung zählt zum Fest, geschätzte Beträge zählen mit Markierung', () => {
    const figures = aFest()
      .day('2026-09-11', 303)
      .day('2026-09-12', 400)
      .day('2026-09-13', 200.5, { certainty: 'estimated' })
      .festEntry('back_payment', 150.25)
      .figures();

    expect(figures.net).toBe(euro(1053.75));
    expect(figures.gross).toBe(euro(1053.75));
    expect(figures.hasEstimates).toBe(true);
    expect(figures.workdays).toBe(3);
  });

  it('[T2] Ausgaben auf Fest-Ebene mindern das Netto', () => {
    const figures = aFest()
      .day('2026-09-11', 303)
      .day('2026-09-12', 400)
      .day('2026-09-13', 200.5, { certainty: 'estimated' })
      .festEntry('back_payment', 150.25)
      .festEntry('accommodation', 100)
      .festEntry('tip_out', 22)
      .figures();

    expect(figures.gross).toBe(euro(1053.75));
    expect(figures.deductions).toBe(euro(122));
    expect(figures.net).toBe(euro(931.75));
  });

  it('[T3] Sammelbuchung: gleichmäßig verteilt, Rest-Cent auf die erste Schicht', () => {
    const { fest, shifts, entries } = aFest()
      .multiEntry(['2026-09-13', '2026-09-12'], 'commission', 500.01)
      .build();

    const days = dailyFigures(fest, shifts, entries);
    expect(days.map((day) => [day.date, day.income])).toEqual([
      ['2026-09-12', euro(250.01)],
      ['2026-09-13', euro(250)],
    ]);
    expect(calculateFest(fest, shifts, entries).gross).toBe(euro(500.01));
  });

  it('[T4] Soll/Ist bei Stundenlohn, Rundung auf Cent', () => {
    const figures = aFest({ payModel: 'hourly', hourlyRate: euro(17) })
      .shift('2026-12-04', { start: '16:00', end: '20:30' })
      .shift('2026-12-05', { start: '16:00', end: '20:30' })
      .shift('2026-12-11', { start: '16:00', end: '20:30' })
      .festEntry('wage', 236)
      .figures();

    expect(figures.net).toBe(euro(236));
    expect(figures.expected).toBe(euro(229.5));
    expect(figures.actual).toBe(euro(236));
    expect(figures.expectedDifference).toBe(euro(6.5));
  });

  it('[T5] Theoretische Beträge zählen nicht, ausgefallene Tage sind keine Arbeitstage', () => {
    const figures = aFest()
      .day('2026-09-11', 250, { certainty: 'hypothetical', status: 'cancelled' })
      .day('2026-09-12', 303)
      .figures();

    expect(figures.net).toBe(euro(303));
    expect(figures.workdays).toBe(1);
  });

  it('[T6] Jahressumme ist die Summe der Netto-Werte, ohne Rundung zwischendurch', () => {
    const a = aFest({ name: 'Fest A' }).day('2026-05-01', 1000).figures();
    const b = aFest({ name: 'Fest B' }).day('2026-07-01', 2000.01).figures();

    const { years, total } = summarizeYears([
      { year: 2026, figures: a },
      { year: 2026, figures: b },
    ]);

    expect(years).toHaveLength(1);
    expect(years[0]?.net).toBe(euro(3000.01));
    expect(total.net).toBe(euro(3000.01));
  });

  it('[T7] Einbehaltene Steuer ist nur Info und ändert keine Summe', () => {
    const figures = aFest()
      .day('2026-07-17', 303)
      .day('2026-07-18', 303)
      .day('2026-07-19', 303)
      .festEntry('back_payment', 50)
      .festEntry('tax_withheld', 155)
      .figures();

    expect(figures.net).toBe(euro(959));
    expect(figures.gross).toBe(euro(959));
    expect(figures.withheldTax).toBe(euro(155));
    expect(figures.deductions).toBe(cent(0));
  });

  it('[T8] Gleiche Feste über die Jahre: Name ohne Schreibweise, Veränderung des Ø/Tag', () => {
    const fest = (name: string, year: number, days: number[]) => {
      let builder = aFest({ name });
      days.forEach((amount, index) => {
        builder = builder.day(`${String(year)}-07-0${String(index + 1)}`, amount);
      });
      return {
        fest: { name },
        year,
        firstDate: isoDate(`${String(year)}-07-01`),
        figures: builder.figures(),
      };
    };

    const [group] = festComparisons([
      fest('Kellerfest A', 2025, [300, 350, 250]),
      fest('kellerfest  a', 2026, [330, 330]),
    ]);

    expect(group?.fests.map((f) => f.item.figures.grossPerDay)).toEqual([euro(300), euro(330)]);
    expect(group?.fests[1]?.change).toEqual({ difference: euro(30), percent: 10 });
  });

  it('[T9] Ganzes Jahr gegen Vorjahr', () => {
    const result = compareFullYears(
      { net: euro(2000), gross: euro(2000), workdays: 10 },
      { net: euro(1600), gross: euro(1600), workdays: 8 },
    );

    expect(result).toMatchObject({ difference: euro(400), percent: 25 });
    expect(result.current.netPerDay).toBe(euro(200));
    expect(result.previous.netPerDay).toBe(euro(200));
  });

  it('[T10] Kategorien im Jahr: Sammelbuchung einmal voll, Steuer nur Info', () => {
    const { entries } = aFest()
      .day('2026-07-03', 300)
      .multiEntry(['2026-07-04', '2026-07-05'], 'daily_earnings', 500)
      .festEntry('back_payment', 50)
      .festEntry('accommodation', 80)
      .festEntry('tax_withheld', 40)
      .build();

    const totals = categoryTotals(entries);

    expect(totals.income.map((t) => [t.category, t.amount])).toEqual([
      ['daily_earnings', euro(800)],
      ['back_payment', euro(50)],
    ]);
    expect(totals.expense.map((t) => [t.category, t.amount])).toEqual([
      ['accommodation', euro(80)],
    ]);
    expect(totals.withheldTax?.amount).toBe(euro(40));
  });

  it('[T11] Hinweis „hoher Betrag“ erst über dem Dreifachen des Ø Brutto/Tag', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-07-03', 300)
      .day('2026-07-04', 320)
      .day('2026-07-05', 310)
      .build();
    const check = (amount: number) =>
      entryHints(fest, shifts, entries, {
        date: isoDate('2026-07-06'),
        category: 'daily_earnings',
        amount: euro(amount),
      });

    expect(check(931)).toEqual([{ kind: 'high', average: euro(310) }]);
    expect(check(930)).toEqual([]);
  });

  it('[T12] „Fest beenden“ nach mehr als 3 Tagen ohne Aktivität', () => {
    const { fest, shifts, entries } = aFest().day('2026-07-03', 300).build();
    const created = entries.map((entry) => ({
      ...entry,
      createdAt: '2026-07-05T20:00:00' as Timestamp,
    }));

    const last = lastActivity(fest, shifts, created);

    expect(last).toBe('2026-07-05');
    expect(
      endSuggestion({
        status: 'running',
        lastActivity: last,
        today: isoDate('2026-07-09'),
        dismissed: null,
      }),
    ).toBe(4);
  });
});
