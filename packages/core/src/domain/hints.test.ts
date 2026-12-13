import { describe, expect, it } from 'vitest';
import { aFest, euro } from '../testing/builders.ts';
import { endSuggestion, entryHints, festTemplate, lastActivity } from './hints.ts';
import type { Timestamp } from './time.ts';
import { daysBetween, isoDate } from './time.ts';

const at = (value: string) => value as Timestamp;

describe('[Regel 21] Vorschlag „Fest beenden“', () => {
  it('daysBetween zählt Kalendertage, auch über die Zeitumstellung', () => {
    expect(daysBetween(isoDate('2026-07-05'), isoDate('2026-07-09'))).toBe(4);
    expect(daysBetween(isoDate('2026-03-28'), isoDate('2026-03-30'))).toBe(2);
    expect(daysBetween(isoDate('2026-07-09'), isoDate('2026-07-05'))).toBe(-4);
  });

  it('letzte Aktivität: das Spätere von letztem Tag und Anlage der letzten Buchung', () => {
    const { fest, shifts, entries } = aFest({ createdAt: at('2026-07-01T10:00:00') })
      .day('2026-07-03', 300)
      .build();
    expect(lastActivity(fest, shifts, entries)).toBe('2026-07-03');

    const late = entries.map((entry) => ({ ...entry, createdAt: at('2026-07-05T23:00:00') }));
    expect(lastActivity(fest, shifts, late)).toBe('2026-07-05');

    // Vor 06:00 Uhr zählt noch der Vortag (Arbeitstag).
    const night = entries.map((entry) => ({ ...entry, createdAt: at('2026-07-06T02:00:00') }));
    expect(lastActivity(fest, shifts, night)).toBe('2026-07-05');

    // Gelöschte Buchungen zählen nicht.
    const deleted = late.map((entry) => ({ ...entry, deletedAt: at('2026-07-06T12:00:00') }));
    expect(lastActivity(fest, shifts, deleted)).toBe('2026-07-03');
  });

  it('ohne Tage und Buchungen zählt die Anlage des Festes', () => {
    const { fest } = aFest({ createdAt: at('2026-07-01T10:00:00') }).build();
    expect(lastActivity(fest, [], [])).toBe('2026-07-01');
  });

  it('schlägt nach mehr als 3 Tagen vor, nur bei laufenden Festen', () => {
    const base = {
      status: 'running' as const,
      lastActivity: isoDate('2026-07-05'),
      dismissed: null,
    };
    expect(endSuggestion({ ...base, today: isoDate('2026-07-08') })).toBeNull();
    expect(endSuggestion({ ...base, today: isoDate('2026-07-09') })).toBe(4);
    expect(
      endSuggestion({ ...base, status: 'awaiting_back_payment', today: isoDate('2026-07-20') }),
    ).toBeNull();
  });

  it('„Läuft noch“ gilt, bis die letzte Aktivität später liegt', () => {
    const base = { status: 'running' as const, today: isoDate('2026-07-20') };
    expect(
      endSuggestion({
        ...base,
        lastActivity: isoDate('2026-07-05'),
        dismissed: isoDate('2026-07-05'),
      }),
    ).toBeNull();
    expect(
      endSuggestion({
        ...base,
        lastActivity: isoDate('2026-07-10'),
        dismissed: isoDate('2026-07-05'),
      }),
    ).toBe(10);
  });
});

describe('[Regel 22] Hinweis bei ungewöhnlichen Beträgen', () => {
  const threeDays = () =>
    aFest().day('2026-07-03', 300).day('2026-07-04', 320).day('2026-07-05', 310).build();

  it('hoher Betrag: mehr als das Dreifache des Ø Brutto/Tag', () => {
    const { fest, shifts, entries } = threeDays();
    const check = (amount: number) =>
      entryHints(fest, shifts, entries, {
        date: isoDate('2026-07-06'),
        category: 'daily_earnings',
        amount: euro(amount),
      });
    expect(check(930)).toEqual([]);
    expect(check(931)).toEqual([{ kind: 'high', average: euro(310) }]);
  });

  it('kein Schnitt-Hinweis unter 3 Arbeitstagen und nicht für Ausgaben', () => {
    const { fest, shifts, entries } = aFest().day('2026-07-03', 300).day('2026-07-04', 320).build();
    const candidate = { date: isoDate('2026-07-06'), amount: euro(5000) };
    expect(entryHints(fest, shifts, entries, { ...candidate, category: 'daily_earnings' })).toEqual(
      [],
    );
    const full = threeDays();
    expect(
      entryHints(full.fest, full.shifts, full.entries, { ...candidate, category: 'accommodation' }),
    ).toEqual([]);
  });

  it('doppelt: gleicher Betrag und gleiche Kategorie am selben Tag', () => {
    const { fest, shifts, entries } = aFest()
      .day('2026-07-03', 300)
      .shiftEntry('2026-07-03', 'tip_out', 20)
      .multiEntry(['2026-07-03', '2026-07-04'], 'bonus', 50)
      .build();
    const check = (
      category: 'daily_earnings' | 'tip_out' | 'bonus',
      amount: number,
      date = '2026-07-03',
    ) => entryHints(fest, shifts, entries, { date: isoDate(date), category, amount: euro(amount) });
    expect(check('daily_earnings', 300)).toEqual([{ kind: 'duplicate' }]);
    expect(check('tip_out', 20)).toEqual([{ kind: 'duplicate' }]);
    expect(check('tip_out', 300)).toEqual([]);
    expect(check('daily_earnings', 300, '2026-07-04')).toEqual([]);
    // Sammelbuchungen sind keine Tagesbuchung und zählen nicht als Doppel.
    expect(check('bonus', 50)).toEqual([]);
  });

  it('beim Bearbeiten zählt die Buchung selbst weder im Schnitt noch als Doppel', () => {
    const { fest, shifts, entries } = threeDays();
    const own = entries[2];
    expect(
      entryHints(fest, shifts, entries, {
        date: isoDate('2026-07-05'),
        category: 'daily_earnings',
        amount: euro(310),
        entryId: own?.id ?? null,
      }),
    ).toEqual([]);
  });
});

describe('[Regel 23] Neues Fest nach Vorlage', () => {
  it('übernimmt Stammdaten und ersetzt eine Jahreszahl im Namen', () => {
    const { fest } = aFest({
      name: 'Volksfest Musterstadt 2025',
      kind: 'cellar_festival',
      payModel: 'hourly',
      hourlyRate: euro(14.5),
      location: 'Festplatz',
      organizer: 'Festwirt Beispiel',
      note: 'Parken hinten',
      status: 'closed',
    }).build();
    expect(festTemplate(fest, 2026)).toEqual({
      name: 'Volksfest Musterstadt 2026',
      kind: 'cellar_festival',
      payModel: 'hourly',
      hourlyRate: euro(14.5),
      location: 'Festplatz',
      organizer: 'Festwirt Beispiel',
    });
  });

  it('lässt Namen ohne Jahreszahl gleich', () => {
    const name = (value: string) => festTemplate(aFest({ name: value }).build().fest, 2026).name;
    expect(name('Kellerfest Beispielhausen')).toBe('Kellerfest Beispielhausen');
    expect(name('Halle 12034')).toBe('Halle 12034');
  });
});
