/** Use Cases für Tage (Schichten) und manuelle Verteilung von Sammelbuchungen. */
import { describe, expect, it } from 'vitest';
import type { Id } from '../domain/model.ts';
import { cent } from '../domain/money.ts';
import { isoDate, localTime } from '../domain/time.ts';
import { euro } from '../testing/builders.ts';
import { IN_MEMORY_OWNER_ID, createInMemoryAdapters } from '../testing/inMemory.ts';
import { NotFoundError, ValidationError } from './errors.ts';
import { createUseCases } from './useCases.ts';

function setup() {
  const adapters = createInMemoryAdapters();
  return { ...adapters, useCases: createUseCases(adapters) };
}

const UNKNOWN_ID = '01900000-0000-7000-8000-00000000dead' as Id;
const SAT = isoDate('2026-09-12');
const SUN = isoDate('2026-09-13');
const MON = isoDate('2026-09-14');

async function issuePath(promise: Promise<unknown>): Promise<string | undefined> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ValidationError);
  return (error as ValidationError).issues[0]?.path;
}

async function festWithDays() {
  const app = setup();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  const sat = await app.useCases.addDayEntry({ festId: fest.id, date: SAT, amount: euro(333) });
  return { ...app, fest, sat };
}

describe('[FA-BUC-04] Manuelle Verteilung', () => {
  it('legt eine Sammelbuchung mit Anteilen je Tag an', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });

    const { entry, shifts } = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN],
      amount: euro(444),
      shares: [
        { date: SUN, amount: euro(141) },
        { date: SAT, amount: euro(303) },
      ],
    });

    expect(entry.distribution).toEqual({
      kind: 'manual',
      shares: [
        { shiftId: shifts[1]?.id, amount: euro(141) },
        { shiftId: shifts[0]?.id, amount: euro(303) },
      ],
    });
    const details = await useCases.getFestDetails(fest.id);
    expect(details.days.map((d) => d.income)).toEqual([euro(303), euro(141)]);
    expect((await useCases.getEntry(entry.id)).shares).toEqual([
      { date: SAT, amount: euro(303) },
      { date: SUN, amount: euro(141) },
    ]);
  });

  it('erlaubt einen Anteil von 0 €', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN],
      amount: euro(111),
      shares: [
        { date: SAT, amount: euro(111) },
        { date: SUN, amount: cent(0) },
      ],
    });
    expect(entry.distribution?.kind).toBe('manual');
  });

  it('verlangt, dass die Anteile genau den Betrag ergeben, und speichert sonst nichts', async () => {
    const { useCases, shifts } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const path = await issuePath(
      useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [SAT, SUN],
        amount: euro(444),
        shares: [
          { date: SAT, amount: euro(303) },
          { date: SUN, amount: euro(141.01) },
        ],
      }),
    );
    expect(path).toBe('shares');
    expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
  });

  it.each([
    ['fehlender Tag', [{ date: SAT, amount: euro(444) }]],
    [
      'fremder Tag',
      [
        { date: SAT, amount: euro(240) },
        { date: MON, amount: euro(204) },
      ],
    ],
    [
      'doppelter Tag',
      [
        { date: SAT, amount: euro(240) },
        { date: SAT, amount: euro(204) },
      ],
    ],
    [
      'negativer Anteil',
      [
        { date: SAT, amount: euro(500) },
        { date: SUN, amount: cent(-5600) },
      ],
    ],
  ])('lehnt Anteile ab: %s', async (_name, shares) => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    expect(
      await issuePath(
        useCases.addMultiDayEntry({
          festId: fest.id,
          dates: [SAT, SUN],
          amount: euro(444),
          shares,
        }),
      ),
    ).toBe('shares');
  });

  it('wechselt beim Bearbeiten zwischen manuell und gleichmäßig', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN],
      amount: euro(444),
    });

    await useCases.updateEntry(entry.id, {
      amount: euro(555),
      shares: [
        { date: SAT, amount: euro(400) },
        { date: SUN, amount: euro(155) },
      ],
    });
    let details = await useCases.getEntry(entry.id);
    expect(details.entry.distribution?.kind).toBe('manual');
    expect(details.shares.map((s) => s.amount)).toEqual([euro(400), euro(155)]);

    await useCases.updateEntry(entry.id, { shares: null });
    details = await useCases.getEntry(entry.id);
    expect(details.entry.distribution).toEqual({ kind: 'even' });
    expect(details.shares.map((s) => s.amount)).toEqual([euro(277.5), euro(277.5)]);
  });

  it('verlangt neue Anteile, wenn sich der Betrag einer manuell verteilten Buchung ändert', async () => {
    const { useCases } = setup();
    const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    const { entry } = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN],
      amount: euro(444),
      shares: [
        { date: SAT, amount: euro(400) },
        { date: SUN, amount: euro(44) },
      ],
    });
    expect(await issuePath(useCases.updateEntry(entry.id, { amount: euro(445) }))).toBe('shares');
    // Ohne Betragsänderung bleibt die Verteilung erhalten.
    const updated = await useCases.updateEntry(entry.id, { note: 'Sa+So' });
    expect(updated.distribution?.kind).toBe('manual');
  });

  it('lehnt Anteile bei Buchungen für einen Tag ab', async () => {
    const { useCases, sat } = await festWithDays();
    expect(
      await issuePath(
        useCases.updateEntry(sat.entry.id, { shares: [{ date: SAT, amount: euro(333) }] }),
      ),
    ).toBe('shares');
    expect((await useCases.getEntry(sat.entry.id)).shares).toEqual([]);
  });
});

describe('[FA-SCH-08] Tag lesen und bearbeiten', () => {
  it('liefert Tag, Fest und die Anzahl betroffener Buchungen', async () => {
    const { useCases, fest, sat } = await festWithDays();
    await useCases.addDayEntry({
      festId: fest.id,
      date: SAT,
      amount: euro(11),
      category: 'tip_out',
    });
    await useCases.addMultiDayEntry({ festId: fest.id, dates: [SAT, SUN], amount: euro(232) });

    const details = await useCases.getShift(sat.shift.id);
    expect(details.shift.date).toBe(SAT);
    expect(details.fest.id).toBe(fest.id);
    expect(details.ownEntries).toBe(2);
    expect(details.sharedEntries).toBe(1);
  });

  it('meldet einen unbekannten Tag', async () => {
    const { useCases } = setup();
    await expect(useCases.getShift(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
    await expect(useCases.updateShift(UNKNOWN_ID, {})).rejects.toThrow(NotFoundError);
    await expect(useCases.deleteShift(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
  });

  it('[FA-SCH-04] speichert Uhrzeiten über Mitternacht und berechnet die Stunden', async () => {
    const { useCases, fest, sat } = await festWithDays();
    const updated = await useCases.updateShift(sat.shift.id, {
      start: localTime('18:00'),
      end: localTime('01:30'),
    });
    expect(updated).toMatchObject({ start: '18:00', end: '01:30', date: SAT, rev: 2 });
    const { figures } = await useCases.getFestDetails(fest.id);
    expect(figures.workedMinutes).toBe(450);
  });

  it('[FA-SCH-04] verlangt Beginn und Ende zusammen', async () => {
    const { useCases, sat } = await festWithDays();
    expect(await issuePath(useCases.updateShift(sat.shift.id, { start: localTime('18:00') }))).toBe(
      'end',
    );
  });

  it('[FA-SCH-06] speichert Tags bereinigt, leere Texte werden zu null', async () => {
    const { useCases, sat } = await festWithDays();
    const updated = await useCases.updateShift(sat.shift.id, {
      tags: ['  Bedienung ', 'Mittelschicht', 'bedienung', ''],
      note: '   ',
    });
    expect(updated).toMatchObject({ tags: ['Bedienung', 'Mittelschicht'], note: null });
    const cleared = await useCases.updateShift(sat.shift.id, { tags: [] });
    expect(cleared.tags).toEqual([]);
  });

  it('[FA-SCH-06] schlägt benutzte Tags vor, die häufigsten zuerst', async () => {
    const { useCases, fest, sat } = await festWithDays();
    const sun = await useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    expect(await useCases.listShiftTags()).toEqual([]);
    await useCases.updateShift(sat.shift.id, { tags: ['Schänke', 'Bedienung'] });
    await useCases.updateShift(sun.shift.id, { tags: ['Bedienung'] });
    expect(await useCases.listShiftTags()).toEqual(['Bedienung', 'Schänke']);
    await useCases.deleteShift(sun.shift.id);
    expect(await useCases.listShiftTags()).toEqual(['Bedienung', 'Schänke']);
  });

  it('[FA-SCH-07] ein ausgefallener Tag zählt nicht als Arbeitstag', async () => {
    const { useCases, fest, sat } = await festWithDays();
    await useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    await useCases.updateShift(sat.shift.id, { status: 'cancelled' });

    const { figures, days } = await useCases.getFestDetails(fest.id);
    expect(figures.workdays).toBe(1);
    expect(days.map((d) => d.status)).toEqual(['cancelled', 'worked']);
  });

  it('verschiebt einen Tag samt Buchungen auf ein freies Datum', async () => {
    const { useCases, fest, sat } = await festWithDays();
    await useCases.updateShift(sat.shift.id, { date: MON });
    const { days } = await useCases.getFestDetails(fest.id);
    expect(days.map((d) => [d.date, d.income])).toEqual([[MON, euro(333)]]);
  });

  it('lehnt ein Datum ab, an dem es schon einen Tag gibt', async () => {
    const { useCases, fest, sat } = await festWithDays();
    await useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    expect(await issuePath(useCases.updateShift(sat.shift.id, { date: SUN }))).toBe('date');
    // Gleiches Datum ist keine Verschiebung.
    await expect(useCases.updateShift(sat.shift.id, { date: SAT })).resolves.toMatchObject({
      date: SAT,
    });
  });
});

describe('[FA-SCH-08] Tag löschen', () => {
  it('löscht die Buchungen des Tages und verteilt Sammelbuchungen neu', async () => {
    const { useCases, fest, sat, entries, logger } = await festWithDays();
    const twoDays = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN],
      amount: euro(232),
    });
    const threeDays = await useCases.addMultiDayEntry({
      festId: fest.id,
      dates: [SAT, SUN, MON],
      amount: euro(333),
      shares: [
        { date: SAT, amount: euro(111) },
        { date: SUN, amount: euro(55) },
        { date: MON, amount: euro(167) },
      ],
    });

    await useCases.deleteShift(sat.shift.id);

    expect(await entries.get(IN_MEMORY_OWNER_ID, sat.entry.id)).toBeUndefined();
    const two = await entries.get(IN_MEMORY_OWNER_ID, twoDays.entry.id);
    expect(two).toMatchObject({ shiftIds: [twoDays.shifts[1]?.id], distribution: null });
    const three = await entries.get(IN_MEMORY_OWNER_ID, threeDays.entry.id);
    expect(three?.shiftIds).toHaveLength(2);
    expect(three?.distribution).toEqual({ kind: 'even' });

    const { days, figures } = await useCases.getFestDetails(fest.id);
    expect(days.map((d) => [d.date, d.income])).toEqual([
      [SUN, euro(398.5)],
      [MON, euro(166.5)],
    ]);
    expect(figures.gross).toBe(euro(565));
    expect(logger.records.at(-1)).toEqual({
      level: 'info',
      message: 'Tag gelöscht',
      details: { shiftId: sat.shift.id },
    });
  });
});
