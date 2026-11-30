/**
 * Abnahmefälle T1–T7 aus KONZEPT.md, Anhang A (TESTKONZEPT.md, Abschnitt 4.2).
 * Jede Änderung der Rechenregeln bekommt hier einen neuen Fall. Alle Daten sind erfunden.
 */
import { describe, expect, it } from 'vitest';
import { aFest, euro } from '../testing/builders.ts';
import { calculateFest, dailyFigures, summarizeYears } from './calc.ts';
import { cent } from './money.ts';

describe('Abnahmefälle der Rechenregeln (Konzept, Anhang A)', () => {
  it('[T1] Nachzahlung zählt zum Fest, geschätzte Beträge zählen mit Markierung', () => {
    const figures = aFest()
      .day('2026-09-11', 300)
      .day('2026-09-12', 400)
      .day('2026-09-13', 200.5, { certainty: 'estimated' })
      .festEntry('back_payment', 150.25)
      .figures();

    expect(figures.net).toBe(euro(1050.75));
    expect(figures.gross).toBe(euro(1050.75));
    expect(figures.hasEstimates).toBe(true);
    expect(figures.workdays).toBe(3);
  });

  it('[T2] Ausgaben auf Fest-Ebene mindern das Netto', () => {
    const figures = aFest()
      .day('2026-09-11', 300)
      .day('2026-09-12', 400)
      .day('2026-09-13', 200.5, { certainty: 'estimated' })
      .festEntry('back_payment', 150.25)
      .festEntry('accommodation', 100)
      .festEntry('tip_out', 20)
      .figures();

    expect(figures.gross).toBe(euro(1050.75));
    expect(figures.deductions).toBe(euro(120));
    expect(figures.net).toBe(euro(930.75));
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
    const figures = aFest({ payModel: 'hourly', hourlyRate: euro(15) })
      .shift('2026-12-06', { start: '16:00', end: '20:45' })
      .shift('2026-12-07', { start: '16:00', end: '20:45' })
      .shift('2026-12-13', { start: '16:00', end: '20:45' })
      .festEntry('wage', 220)
      .figures();

    expect(figures.net).toBe(euro(220));
    expect(figures.expected).toBe(euro(213.75));
    expect(figures.actual).toBe(euro(220));
    expect(figures.expectedDifference).toBe(euro(6.25));
  });

  it('[T5] Theoretische Beträge zählen nicht, ausgefallene Tage sind keine Arbeitstage', () => {
    const figures = aFest()
      .day('2026-09-11', 250, { certainty: 'hypothetical', status: 'cancelled' })
      .day('2026-09-12', 300)
      .figures();

    expect(figures.net).toBe(euro(300));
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
      .day('2026-07-17', 300)
      .day('2026-07-18', 300)
      .day('2026-07-19', 300)
      .festEntry('back_payment', 50)
      .festEntry('tax_withheld', 150)
      .figures();

    expect(figures.net).toBe(euro(950));
    expect(figures.gross).toBe(euro(950));
    expect(figures.withheldTax).toBe(euro(150));
    expect(figures.deductions).toBe(cent(0));
  });
});
