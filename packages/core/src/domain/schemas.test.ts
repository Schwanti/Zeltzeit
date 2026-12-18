import { describe, expect, it } from 'vitest';
import { aFest, testId } from '../testing/builders.ts';
import { cent } from './money.ts';
import { SCHEMA_VERSION, entrySchema, festSchema, shiftSchema } from './schemas.ts';

const sample = aFest({ payModel: 'hourly', hourlyRate: cent(1500), location: 'Musterstadt' })
  .day('2026-09-11', 303, { start: '18:00', end: '01:30' })
  .multiEntry(['2026-09-12', '2026-09-13'], 'commission', 640, { shares: [303, 337] })
  .multiEntry(['2026-09-14', '2026-09-15'], 'commission', 400)
  .festEntry('back_payment', 50)
  .build();
const [fest, shift, entry, manualEntry, evenEntry] = [
  sample.fest,
  sample.shifts[0],
  sample.entries[0],
  sample.entries[1],
  sample.entries[2],
];

const issues = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('[NFA-ERW-08] Schemas', () => {
  it('Schema-Version ist 1', () => {
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('akzeptieren gültige Datensätze aus dem Builder', () => {
    expect(festSchema.safeParse(fest).success).toBe(true);
    expect(shiftSchema.safeParse(shift).success).toBe(true);
    for (const e of sample.entries) {
      expect(entrySchema.safeParse(e).success).toBe(true);
    }
  });

  describe('Basisfelder (NFA-ERW-02, NFA-ERW-03)', () => {
    it('verlangen UUIDv7 als ID', () => {
      const uuidV4 = '3b241101-e2bb-4255-8caf-4136c566a962';
      expect(issues(festSchema.safeParse({ ...fest, id: uuidV4 }))).toEqual(['id']);
      expect(issues(festSchema.safeParse({ ...fest, ownerId: 'lokal' }))).toEqual(['ownerId']);
    });

    it('verlangen gültige Zeitstempel und eine Revision ab 1', () => {
      expect(issues(festSchema.safeParse({ ...fest, createdAt: '2026-01-01' }))).toEqual([
        'createdAt',
      ]);
      expect(issues(festSchema.safeParse({ ...fest, rev: 0 }))).toEqual(['rev']);
      expect(festSchema.safeParse({ ...fest, deletedAt: '2026-09-20T10:00:00.000Z' }).success).toBe(
        true,
      );
    });
  });

  describe('Fest', () => {
    it('verlangt einen Namen und bekannte Schlüssel', () => {
      expect(issues(festSchema.safeParse({ ...fest, name: '   ' }))).toEqual(['name']);
      expect(issues(festSchema.safeParse({ ...fest, kind: 'party' }))).toEqual(['kind']);
      expect(issues(festSchema.safeParse({ ...fest, status: 'open' }))).toEqual(['status']);
    });

    it('lehnt einen Stundensatz von 0 ab', () => {
      expect(issues(festSchema.safeParse({ ...fest, hourlyRate: 0 }))).toEqual(['hourlyRate']);
    });
  });

  describe('Schicht', () => {
    it('verlangt ein gültiges Datum', () => {
      expect(issues(shiftSchema.safeParse({ ...shift, date: '2026-02-30' }))).toEqual(['date']);
    });

    it('verlangt Beginn und Ende zusammen und unterschiedlich', () => {
      expect(issues(shiftSchema.safeParse({ ...shift, end: null }))).toEqual(['end']);
      expect(issues(shiftSchema.safeParse({ ...shift, start: '18:00', end: '18:00' }))).toEqual([
        'end',
      ]);
      expect(shiftSchema.safeParse({ ...shift, start: null, end: null }).success).toBe(true);
    });

    it('prüft die vorbereiteten Felder Umsatz und Provisionssatz', () => {
      expect(
        shiftSchema.safeParse({ ...shift, revenue: 120_000, commissionRateBp: 1000 }).success,
      ).toBe(true);
      expect(issues(shiftSchema.safeParse({ ...shift, revenue: -1 }))).toEqual(['revenue']);
      expect(issues(shiftSchema.safeParse({ ...shift, commissionRateBp: 10_001 }))).toEqual([
        'commissionRateBp',
      ]);
    });
  });

  describe('Buchung', () => {
    it('[FA-BUC-09] verlangt einen positiven Betrag bis 99.999,99 €', () => {
      expect(issues(entrySchema.safeParse({ ...entry, amount: 0 }))).toEqual(['amount']);
      expect(issues(entrySchema.safeParse({ ...entry, amount: 10_000_000 }))).toEqual(['amount']);
      expect(issues(entrySchema.safeParse({ ...entry, amount: 12.5 }))).toEqual(['amount']);
    });

    it('verlangt eine bekannte Kategorie', () => {
      expect(issues(entrySchema.safeParse({ ...entry, category: 'Provision' }))).toEqual([
        'category',
      ]);
    });

    it('lehnt doppelte Schichten ab', () => {
      const id = testId();
      expect(
        issues(
          entrySchema.safeParse({
            ...evenEntry,
            shiftIds: [id, id],
            distribution: { kind: 'even' },
          }),
        ),
      ).toEqual(['shiftIds']);
    });

    it('[FA-BUC-04] Verteilung gibt es genau bei Sammelbuchungen', () => {
      expect(issues(entrySchema.safeParse({ ...evenEntry, distribution: null }))).toEqual([
        'distribution',
      ]);
      expect(issues(entrySchema.safeParse({ ...entry, distribution: { kind: 'even' } }))).toEqual([
        'distribution',
      ]);
    });

    it('[FA-BUC-10] Stunden × Lohn: ganze Sekunden, gültiger Stundenlohn, nur bei einem Tag', () => {
      const hourly = { seconds: 23_400, rate: 1200 };
      expect(entrySchema.parse({ ...entry, hourly }).hourly).toEqual(hourly);
      expect(
        issues(entrySchema.safeParse({ ...entry, hourly: { ...hourly, seconds: 0 } })),
      ).toEqual(['hourly.seconds']);
      expect(
        issues(entrySchema.safeParse({ ...entry, hourly: { ...hourly, seconds: 1.5 } })),
      ).toEqual(['hourly.seconds']);
      expect(issues(entrySchema.safeParse({ ...entry, hourly: { ...hourly, rate: 0 } }))).toEqual([
        'hourly.rate',
      ]);
      expect(issues(entrySchema.safeParse({ ...evenEntry, hourly }))).toEqual(['hourly']);
    });

    it('[FA-BUC-10] ältere Buchungen ohne Stunden-Rechnung bleiben gültig', () => {
      const legacy: Record<string, unknown> = { ...entry };
      delete legacy['hourly'];
      expect(entrySchema.parse(legacy).hourly).toBeNull();
    });

    it('[FA-BUC-04] manuelle Anteile müssen den Betrag exakt ergeben', () => {
      expect(issues(entrySchema.safeParse({ ...manualEntry, amount: 64_100 }))).toEqual([
        'distribution',
      ]);
    });
  });
});
