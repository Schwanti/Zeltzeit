/** Use Case der Startseite „Dein Jahr“ (FA-DSH-01 bis -13). Alle Daten sind erfunden. */
import { describe, expect, it } from 'vitest';
import { isoDate } from '../domain/time.ts';
import { euro } from '../testing/builders.ts';
import { createInMemoryAdapters } from '../testing/inMemory.ts';
import { createUseCases } from './useCases.ts';

/** Uhr: Fr 11.09.2026, 22:00 Uhr in Berlin. */
function setup() {
  const adapters = createInMemoryAdapters();
  return { ...adapters, useCases: createUseCases(adapters) };
}

describe('[FA-DSH-12] getDashboard ohne Daten', () => {
  it('liefert leere Blöcke', async () => {
    const { useCases } = setup();
    const dashboard = await useCases.getDashboard();
    expect(dashboard).toMatchObject({
      year: 2026,
      today: '2026-09-11',
      yearSummary: null,
      comparison: null,
      awaitingBackPayment: [],
      fests: [],
      bestFest: null,
      bestDay: null,
      weekdays: [],
      deductions: [],
      withheldTax: 0,
      total: null,
    });
    expect(dashboard.months.current.every((m) => m === 0)).toBe(true);
  });
});

describe('getDashboard', () => {
  async function withTwoYears() {
    const app = setup();
    const { useCases } = app;
    const old = await useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
    });
    await useCases.addDayEntry({ festId: old.id, date: isoDate('2025-08-01'), amount: euro(404) });
    await useCases.addDayEntry({ festId: old.id, date: isoDate('2025-10-01'), amount: euro(99) });
    await useCases.changeFestStatus(old.id, { type: 'end', expectsBackPayment: false });

    const spring = await useCases.createFest({
      name: 'Frühlingsfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({
      festId: spring.id,
      date: isoDate('2026-04-24'),
      amount: euro(333),
    }); // Fr
    await useCases.addDayEntry({
      festId: spring.id,
      date: isoDate('2026-04-25'),
      amount: euro(505),
    }); // Sa
    await useCases.addFestEntry({ festId: spring.id, category: 'accommodation', amount: euro(66) });
    await useCases.addFestEntry({ festId: spring.id, category: 'tax_withheld', amount: euro(44) });
    await useCases.changeFestStatus(spring.id, { type: 'end', expectsBackPayment: true });

    const summer = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({
      festId: summer.id,
      date: isoDate('2026-07-03'),
      amount: euro(606),
    }); // Fr
    await useCases.addDayEntry({
      festId: summer.id,
      date: isoDate('2026-07-03'),
      amount: euro(11),
      category: 'tip_out',
    });
    await useCases.addDayEntry({
      festId: summer.id,
      date: isoDate('2026-07-04'),
      amount: euro(777),
      certainty: 'hypothetical',
    });
    return { ...app, old, spring, summer };
  }

  it('[FA-DSH-02] [FA-DSH-10] Jahr bisher und Gesamt entsprechen der Jahresübersicht', async () => {
    const { useCases } = await withTwoYears();
    const dashboard = await useCases.getDashboard();
    const overview = await useCases.getOverview();

    expect(dashboard.yearSummary).toMatchObject({
      year: 2026,
      gross: euro(1444),
      deductions: euro(77),
      net: euro(1367),
      festCount: 2,
      workdays: 4,
      netPerDay: euro(341.75),
    });
    expect(dashboard.yearSummary).toMatchObject(overview.years[0] ?? {});
    expect(dashboard.total).toEqual(overview.total);
  });

  it('[FA-DSH-13] listet die Feste des Jahres nach erstem Tag mit ihren Monatswerten', async () => {
    const { useCases, spring, summer } = await withTwoYears();
    const dashboard = await useCases.getDashboard();

    // Frühlingsfest: 333 + 505 − 66 = 772; Volksfest: 606 − 11 = 595 (777 € nur theoretisch).
    expect(
      dashboard.fests.map(({ fest, net, workdays, firstDate }) => ({
        id: fest.id,
        net,
        workdays,
        firstDate,
      })),
    ).toEqual([
      { id: spring.id, net: euro(772), workdays: 2, firstDate: '2026-04-24' },
      { id: summer.id, net: euro(595), workdays: 2, firstDate: '2026-07-03' },
    ]);
    expect(dashboard.fests[0]?.months[3]).toBe(euro(772));
    expect(dashboard.fests[1]?.months[6]).toBe(euro(595));

    // Die Monatswerte der Feste ergeben zusammen den Monatsverlauf (Regel 11 und 14).
    const stacked = dashboard.months.current.map((_, month) =>
      dashboard.fests.reduce((sum, item) => sum + (item.months[month] ?? 0), 0),
    );
    expect(stacked).toEqual(dashboard.months.current);
  });

  it('[FA-DSH-03] vergleicht mit dem Vorjahr bis heute', async () => {
    const { useCases } = await withTwoYears();
    const { comparison } = await useCases.getDashboard();
    // 2025 bis 11.09.: 404 €; 2026 bis 11.09.: 333 + 505 − 66 (Unterkunft am letzten Tag) + 606 − 11.
    expect(comparison).toEqual({
      current: euro(1367),
      previous: euro(404),
      difference: euro(963),
      percent: 238,
    });
  });

  it('[FA-DSH-04] [FA-DSH-06] [FA-DSH-07] offene Nachzahlungen, bestes Fest, bester Tag', async () => {
    const { useCases, spring, summer } = await withTwoYears();
    const dashboard = await useCases.getDashboard();
    expect(dashboard.awaitingBackPayment.map((f) => f.id)).toEqual([spring.id]);
    expect(dashboard.bestFest).toMatchObject({ fest: { id: spring.id }, grossPerDay: euro(419) });
    expect(dashboard.bestDay).toMatchObject({
      fest: { id: summer.id },
      date: '2026-07-03',
      income: euro(606),
      estimated: false,
    });
  });

  it('[FA-DSH-05] [FA-DSH-08] [FA-DSH-09] Monate, Wochentage, Abzüge und Steuer-Info', async () => {
    const { useCases } = await withTwoYears();
    const dashboard = await useCases.getDashboard();
    expect(dashboard.months.current[3]).toBe(euro(772));
    expect(dashboard.months.current[6]).toBe(euro(595));
    expect(dashboard.months.previous[7]).toBe(euro(404));
    expect(dashboard.months.previous[9]).toBe(euro(99));
    expect(dashboard.weekdays).toEqual([
      { weekday: 4, average: euro(469.5), days: 2 },
      { weekday: 5, average: euro(252.5), days: 2 },
    ]);
    expect(dashboard.deductions).toEqual([
      { category: 'accommodation', amount: euro(66) },
      { category: 'tip_out', amount: euro(11) },
    ]);
    expect(dashboard.withheldTax).toBe(euro(44));
  });

  it('[FA-DSH-03] kein Vergleich im ersten Jahr', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(123) });
    const dashboard = await useCases.getDashboard();
    expect(dashboard.comparison).toBeNull();
    expect(dashboard.yearSummary?.net).toBe(euro(123));
  });

  it('Fest ohne Arbeitstage: kein Schnitt, kein bestes Fest', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    await useCases.addFestEntry({ festId: fest.id, category: 'bonus', amount: euro(12) });
    const dashboard = await useCases.getDashboard();
    expect(dashboard.yearSummary).toMatchObject({ workdays: 0, netPerDay: null, net: euro(12) });
    expect(dashboard.bestFest).toBeNull();
    expect(dashboard.bestDay).toBeNull();
  });
});
