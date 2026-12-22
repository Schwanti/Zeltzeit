import { describe, expect, it } from 'vitest';
import { BackupError } from '../domain/backup.ts';
import { ImportError } from '../domain/importFormat.ts';
import { InvalidStatusTransitionError } from '../domain/festStatus.ts';
import type { Id } from '../domain/model.ts';
import { cent } from '../domain/money.ts';
import { isoDate, localTime } from '../domain/time.ts';
import { aFest, euro } from '../testing/builders.ts';
import { IN_MEMORY_OWNER_ID, createInMemoryAdapters } from '../testing/inMemory.ts';
import { NotFoundError, ValidationError } from './errors.ts';
import { createUseCases } from './useCases.ts';

function setup() {
  const adapters = createInMemoryAdapters();
  return { ...adapters, useCases: createUseCases(adapters) };
}

const UNKNOWN_ID = '01900000-0000-7000-8000-00000000dead' as Id;

describe('[NFA-ERW-06] Use Cases', () => {
  describe('[FA-FEST-01] createFest', () => {
    it('legt ein laufendes Fest mit Standardwerten und Basisfeldern an', async () => {
      const { useCases, fests, clock, logger } = setup();

      const fest = await useCases.createFest({
        name: '  Volksfest Musterstadt ',
        kind: 'folk_festival',
        location: '',
        organizer: '  Festwirt Muster ',
      });

      expect(fest).toMatchObject({
        name: 'Volksfest Musterstadt',
        status: 'running',
        payModel: 'commission',
        hourlyRate: null,
        location: null,
        organizer: 'Festwirt Muster',
        note: null,
        ownerId: IN_MEMORY_OWNER_ID,
        rev: 1,
        deletedAt: null,
        createdAt: clock.now().toISOString(),
      });
      expect(await fests.get(IN_MEMORY_OWNER_ID, fest.id)).toEqual(fest);
      expect(logger.records).toEqual([
        { level: 'info', message: 'Fest angelegt', details: { festId: fest.id } },
      ]);
    });

    it('übernimmt Vergütungsmodell und Stundensatz', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({
        name: 'Weihnachtsmarkt Musterstadt',
        kind: 'christmas_market',
        payModel: 'hourly',
        hourlyRate: euro(15),
        note: 'Glühweinstand',
      });
      expect(fest).toMatchObject({
        payModel: 'hourly',
        hourlyRate: euro(15),
        note: 'Glühweinstand',
      });
    });

    it('lehnt einen leeren Namen mit verständlichem Fehler ab', async () => {
      const { useCases, fests } = setup();
      const error = await useCases
        .createFest({ name: '   ', kind: 'wedding' })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).issues.map((i) => i.path)).toEqual(['name']);
      expect(await fests.listByOwner(IN_MEMORY_OWNER_ID)).toEqual([]);
    });
  });

  describe('[FA-BUC-01] addDayEntry', () => {
    it('legt Schicht und Buchung als Tagesverdienst für den aktuellen Arbeitstag an', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });

      const { shift, entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(480) });

      expect(shift).toMatchObject({ festId: fest.id, date: '2026-09-11', status: 'worked' });
      expect(entry).toMatchObject({
        shiftIds: [shift.id],
        category: 'daily_earnings',
        amount: euro(480),
        certainty: 'confirmed',
        distribution: null,
        note: null,
      });
    });

    it('[FA-SCH-05] currentWorkday folgt der Uhr und endet um 06:00', () => {
      const { useCases, clock } = setup();
      expect(useCases.currentWorkday()).toBe('2026-09-11');
      clock.set(new Date('2026-09-12T03:59:00Z')); // 05:59 Uhr in Berlin
      expect(useCases.currentWorkday()).toBe('2026-09-11');
      clock.set(new Date('2026-09-12T04:00:00Z')); // 06:00 Uhr in Berlin
      expect(useCases.currentWorkday()).toBe('2026-09-12');
    });

    it('[FA-SCH-05] ordnet einen Eintrag um 01:15 Uhr dem Vortag zu', async () => {
      const { useCases, clock } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      clock.set(new Date('2026-09-11T23:15:00Z')); // 01:15 Uhr in Berlin am 12.09.

      const { shift } = await useCases.addDayEntry({ festId: fest.id, amount: euro(100) });
      expect(shift.date).toBe('2026-09-11');
    });

    it('[FA-SCH-02] nutzt für dasselbe Datum dieselbe Schicht', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });

      const first = await useCases.addDayEntry({ festId: fest.id, amount: euro(560) });
      const second = await useCases.addDayEntry({
        festId: fest.id,
        amount: euro(22),
        category: 'tip_out',
        certainty: 'estimated',
        note: 'Küche',
      });

      expect(second.shift.id).toBe(first.shift.id);
      expect(second.entry).toMatchObject({
        category: 'tip_out',
        certainty: 'estimated',
        note: 'Küche',
      });
      expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toHaveLength(1);
    });

    it('[FA-SCH-03] trägt vergangene Tage nach und nimmt bei Stundenlohn „Lohn“', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'wedding', payModel: 'hourly' });
      const { shift, entry } = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-08-22'),
        amount: euro(187.5),
      });
      expect(shift.date).toBe('2026-08-22');
      expect(entry.category).toBe('wage');
    });

    it('[NFA-ZUV-02] legt bei ungültigem Betrag auch keine Schicht an', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });

      await expect(useCases.addDayEntry({ festId: fest.id, amount: cent(0) })).rejects.toThrow(
        ValidationError,
      );
      expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
    });

    it('meldet ein unbekanntes Fest', async () => {
      const { useCases } = setup();
      await expect(useCases.addDayEntry({ festId: UNKNOWN_ID, amount: euro(1) })).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('[FA-BUC-04] addMultiDayEntry', () => {
    it('verteilt einen Betrag gleichmäßig auf mehrere Tage und nutzt vorhandene Schichten', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const sat = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-12'),
        amount: euro(22),
        category: 'tip_out',
      });

      const { shifts: dayShifts, entry } = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-13'), isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(640.01),
        note: 'Sa+So zusammen',
      });

      expect(dayShifts.map((s) => s.date)).toEqual(['2026-09-12', '2026-09-13']);
      expect(dayShifts[0]?.id).toBe(sat.shift.id);
      expect(entry).toMatchObject({
        category: 'daily_earnings',
        distribution: { kind: 'even' },
        note: 'Sa+So zusammen',
      });
      expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toHaveLength(2);

      const details = await useCases.getFestDetails(fest.id);
      expect(details.days.map((d) => d.income)).toEqual([euro(320.01), euro(320)]);
      expect(details.figures.gross).toBe(euro(640.01));
      expect(details.figures.workdays).toBe(2);
    });

    it('übernimmt Kategorie und Schätzung', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'wedding', payModel: 'flat' });
      const { entry } = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-08-21'), isoDate('2026-08-22')],
        amount: euro(444),
        certainty: 'estimated',
      });
      expect(entry).toMatchObject({ category: 'wage', certainty: 'estimated' });
    });

    it('verlangt mindestens zwei verschiedene Tage', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const error = await useCases
        .addMultiDayEntry({
          festId: fest.id,
          dates: [isoDate('2026-09-12'), isoDate('2026-09-12')],
          amount: euro(100),
        })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).issues[0]?.path).toBe('dates');
    });

    it('[NFA-ZUV-02] legt bei ungültigem Betrag keine Schichten an', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await expect(
        useCases.addMultiDayEntry({
          festId: fest.id,
          dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
          amount: cent(0),
        }),
      ).rejects.toThrow(ValidationError);
      expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
    });

    it('meldet ein unbekanntes Fest', async () => {
      const { useCases } = setup();
      await expect(
        useCases.addMultiDayEntry({
          festId: UNKNOWN_ID,
          dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
          amount: euro(1),
        }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-BUC-03] addFestEntry', () => {
    it('legt Posten auf Fest-Ebene an', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'cellar_festival' });

      const entry = await useCases.addFestEntry({
        festId: fest.id,
        category: 'tax_withheld',
        amount: euro(202),
      });

      expect(entry).toMatchObject({
        shiftIds: [],
        category: 'tax_withheld',
        certainty: 'confirmed',
      });
    });

    it('meldet ein unbekanntes Fest', async () => {
      const { useCases } = setup();
      await expect(
        useCases.addFestEntry({ festId: UNKNOWN_ID, category: 'bonus', amount: euro(1) }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-BUC-08] Löschen und Rückgängig', () => {
    it('löscht weich und stellt wieder her', async () => {
      const { useCases, entries } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(350) });

      await useCases.deleteEntry(entry.id);
      expect((await useCases.getFestDetails(fest.id)).figures.gross).toBe(0);
      const deleted = await entries.get(IN_MEMORY_OWNER_ID, entry.id, { includeDeleted: true });
      expect(deleted).toMatchObject({ rev: 2 });
      expect(deleted?.deletedAt).not.toBeNull();

      await useCases.restoreEntry(entry.id);
      expect((await useCases.getFestDetails(fest.id)).figures.gross).toBe(euro(350));
      expect(await entries.get(IN_MEMORY_OWNER_ID, entry.id)).toMatchObject({
        rev: 3,
        deletedAt: null,
      });
    });

    it('meldet unbekannte oder nicht gelöschte Buchungen', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(1) });

      await expect(useCases.deleteEntry(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
      await expect(useCases.restoreEntry(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
      await expect(useCases.restoreEntry(entry.id)).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-BUC-07] Buchung lesen und bearbeiten', () => {
    it('liefert Buchung, Fest und Tage', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-13'), isoDate('2026-09-12')],
        amount: euro(444),
      });
      const details = await useCases.getEntry(entry.id);
      expect(details.fest.id).toBe(fest.id);
      expect(details.dates).toEqual(['2026-09-12', '2026-09-13']);
      await expect(useCases.getEntry(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
    });

    it('ändert Betrag, Art, Schätzung und Notiz', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({
        festId: fest.id,
        amount: euro(333),
        note: 'x',
      });

      const updated = await useCases.updateEntry(entry.id, {
        amount: euro(444),
        category: 'tip_received',
        certainty: 'estimated',
        note: '',
      });

      expect(updated).toMatchObject({
        amount: euro(444),
        category: 'tip_received',
        certainty: 'estimated',
        note: null,
        rev: 2,
      });
      expect(await useCases.updateEntry(entry.id, {})).toMatchObject({ amount: euro(444), rev: 3 });
    });

    it('verschiebt eine Tagesbuchung und entfernt den leeren Tag', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry, shift } = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(333),
      });

      const moved = await useCases.updateEntry(entry.id, { date: isoDate('2026-09-12') });

      expect(moved.shiftIds).not.toEqual([shift.id]);
      const remaining = await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id);
      expect(remaining.map((s) => s.date)).toEqual(['2026-09-12']);
      // Gleiches Datum: nichts verschoben.
      expect(
        (await useCases.updateEntry(entry.id, { date: isoDate('2026-09-12') })).shiftIds,
      ).toEqual(moved.shiftIds);
    });

    it('behält einen Tag, auf dem noch andere Buchungen stehen', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const first = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(333),
      });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(11),
        category: 'tip_out',
      });

      await useCases.updateEntry(first.entry.id, { date: isoDate('2026-09-12') });
      expect(
        (await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).map((s) => s.date).sort(),
      ).toEqual(['2026-09-11', '2026-09-12']);
    });

    it('verschiebt Sammelbuchungen und Fest-Posten nicht', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const multi = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(444),
      });
      const post = await useCases.addFestEntry({
        festId: fest.id,
        category: 'bonus',
        amount: euro(55),
      });
      for (const id of [multi.entry.id, post.id]) {
        await expect(useCases.updateEntry(id, { date: isoDate('2026-09-14') })).rejects.toThrow(
          ValidationError,
        );
      }
    });

    it('lehnt ungültige Werte ab und meldet unbekannte Buchungen', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });
      await expect(useCases.updateEntry(entry.id, { amount: cent(0) })).rejects.toThrow(
        ValidationError,
      );
      await expect(useCases.updateEntry(UNKNOWN_ID, {})).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-BUC-10] Stunden × Lohn an der Buchung', () => {
    const hourly = { seconds: 23_400, rate: euro(12) }; // 6,5 Std. × 12,00 € = 78,00 €

    async function hourlyEntry() {
      const setupResult = setup();
      const fest = await setupResult.useCases.createFest({
        name: 'Weinfest Beispielhausen',
        kind: 'folk_festival',
        payModel: 'hourly',
      });
      const { entry } = await setupResult.useCases.addDayEntry({
        festId: fest.id,
        amount: euro(78),
        hourly,
      });
      return { ...setupResult, entry };
    }

    it('speichert Stunden und Stundenlohn mit dem Betrag', async () => {
      const { entry, useCases } = await hourlyEntry();
      expect(entry).toMatchObject({ amount: euro(78), hourly });
      expect((await useCases.getEntry(entry.id)).entry.hourly).toEqual(hourly);
    });

    it('ändert Stunden und Stundenlohn beim Bearbeiten', async () => {
      const { entry, useCases } = await hourlyEntry();
      const changed = { seconds: 25_200, rate: euro(13) }; // 7 Std. × 13,00 €
      const updated = await useCases.updateEntry(entry.id, {
        amount: euro(91),
        hourly: changed,
      });
      expect(updated).toMatchObject({ amount: euro(91), hourly: changed });
    });

    it('behält die Rechnung bei gleichem Betrag und entfernt sie bei anderem Betrag', async () => {
      const { entry, useCases } = await hourlyEntry();
      expect(await useCases.updateEntry(entry.id, { note: 'Abbau' })).toMatchObject({ hourly });
      expect(await useCases.updateEntry(entry.id, { amount: euro(80) })).toMatchObject({
        amount: euro(80),
        hourly: null,
      });
    });

    it('entfernt die Rechnung mit null', async () => {
      const { entry, useCases } = await hourlyEntry();
      expect(await useCases.updateEntry(entry.id, { hourly: null })).toMatchObject({
        amount: euro(78),
        hourly: null,
      });
    });

    it('andere Buchungen haben keine Rechnung', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({ festId: fest.id, amount: euro(100) });
      const multi = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(200),
      });
      const post = await useCases.addFestEntry({
        festId: fest.id,
        category: 'bonus',
        amount: euro(50),
      });
      expect([entry.hourly, multi.entry.hourly, post.hourly]).toEqual([null, null, null]);
    });
  });

  describe('[FA-BUC-13] Uhrzeiten beim Eintragen', () => {
    const times = { start: localTime('18:00'), end: localTime('01:30') };

    it('setzt Beginn und Ende der Schicht zusammen mit der Buchung', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { shift } = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-12'),
        amount: euro(250),
        times,
      });
      expect(shift).toMatchObject({ start: '18:00', end: '01:30' });
      const details = await useCases.getFestDetails(fest.id);
      expect(details.figures.workedMinutes).toBe(450);
    });

    it('überschreibt vorhandene Zeiten, leert sie mit null und lässt sie ohne Angabe stehen', async () => {
      const { useCases, shifts } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const date = isoDate('2026-09-12');
      const first = await useCases.addDayEntry({ festId: fest.id, date, amount: euro(1), times });

      await useCases.addDayEntry({ festId: fest.id, date, amount: euro(2), category: 'tip_out' });
      expect(await shifts.get(IN_MEMORY_OWNER_ID, first.shift.id)).toMatchObject({
        start: '18:00',
        end: '01:30',
      });

      const later = { start: localTime('17:00'), end: localTime('23:00') };
      await useCases.addDayEntry({ festId: fest.id, date, amount: euro(3), times: later });
      expect(await shifts.get(IN_MEMORY_OWNER_ID, first.shift.id)).toMatchObject(later);

      await useCases.addDayEntry({ festId: fest.id, date, amount: euro(4), times: null });
      expect(await shifts.get(IN_MEMORY_OWNER_ID, first.shift.id)).toMatchObject({
        start: null,
        end: null,
      });
    });

    it('lehnt gleiche Uhrzeiten ab und speichert dann auch die Buchung nicht', async () => {
      const { useCases, entries } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await expect(
        useCases.addDayEntry({
          festId: fest.id,
          amount: euro(5),
          times: { start: localTime('18:00'), end: localTime('18:00') },
        }),
      ).rejects.toThrow(ValidationError);
      expect(await entries.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
    });

    it('ändert beim Bearbeiten die Zeiten des (neuen) Tages', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-12'),
        amount: euro(100),
      });

      await useCases.updateEntry(entry.id, { date: isoDate('2026-09-13'), times });

      const details = await useCases.getFestDetails(fest.id);
      expect(details.days.map((d) => [d.date, d.start, d.end])).toEqual([
        ['2026-09-13', '18:00', '01:30'],
      ]);
    });

    it('erlaubt beim Bearbeiten keine Zeiten für Sammelbuchungen und Fest-Posten', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry: multi } = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(200),
      });
      const festEntry = await useCases.addFestEntry({
        festId: fest.id,
        category: 'bonus',
        amount: euro(50),
      });
      await expect(useCases.updateEntry(multi.id, { times })).rejects.toThrow(ValidationError);
      await expect(useCases.updateEntry(festEntry.id, { times })).rejects.toThrow(ValidationError);
    });
  });

  describe('[FA-BUC-08] Löschen räumt leere Tage auf', () => {
    it('entfernt beim Löschen der letzten Buchung den Tag und holt ihn mit „Rückgängig“ zurück', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const { entry } = await useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(444),
      });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-13'),
        amount: euro(11),
        category: 'tip_out',
      });

      await useCases.deleteEntry(entry.id);
      let details = await useCases.getFestDetails(fest.id);
      expect(details.days.map((d) => d.date)).toEqual(['2026-09-13']);
      expect(details.figures.workdays).toBe(1);

      await useCases.restoreEntry(entry.id);
      details = await useCases.getFestDetails(fest.id);
      expect(details.days.map((d) => d.date)).toEqual(['2026-09-12', '2026-09-13']);
      expect(details.figures.gross).toBe(euro(444));
    });
  });

  describe('[FA-FEST-03] deleteFest', () => {
    it('löscht Fest, Tage und Buchungen, aber keine anderen Feste', async () => {
      const { useCases, shifts, entries, logger } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      const other = await useCases.createFest({ name: 'Anderes Fest', kind: 'wedding' });
      await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });
      await useCases.addFestEntry({ festId: fest.id, category: 'bonus', amount: euro(55) });
      await useCases.addDayEntry({ festId: other.id, amount: euro(111) });

      await useCases.deleteFest(fest.id);

      const overview = await useCases.getOverview();
      expect(overview.fests.map((f) => f.fest.name)).toEqual(['Anderes Fest']);
      expect(await shifts.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
      expect(await entries.listByFest(IN_MEMORY_OWNER_ID, fest.id)).toEqual([]);
      expect(await entries.listByFest(IN_MEMORY_OWNER_ID, other.id)).toHaveLength(1);
      expect(logger.records.at(-1)).toMatchObject({ message: 'Fest gelöscht' });
      await expect(useCases.getFestDetails(fest.id)).rejects.toThrow(NotFoundError);
    });

    it('meldet ein unbekanntes Fest', async () => {
      const { useCases } = setup();
      await expect(useCases.deleteFest(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-FEST-05] changeFestStatus', () => {
    it('beendet ein Fest mit erwarteter Nachzahlung und schließt es ab', async () => {
      const { useCases, clock } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      clock.advance(60_000);

      const ended = await useCases.changeFestStatus(fest.id, {
        type: 'end',
        expectsBackPayment: true,
      });
      expect(ended).toMatchObject({ status: 'awaiting_back_payment', rev: 2 });
      expect(ended.updatedAt).not.toBe(fest.updatedAt);

      const closed = await useCases.changeFestStatus(fest.id, { type: 'close' });
      expect(closed).toMatchObject({ status: 'closed', rev: 3 });
    });

    it('verhindert unerlaubte Übergänge', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await expect(useCases.changeFestStatus(fest.id, { type: 'close' })).rejects.toThrow(
        InvalidStatusTransitionError,
      );
    });
  });

  describe('[FA-FEST-02] updateFest', () => {
    it('ändert nur übergebene Felder und erhöht die Revision', async () => {
      const { useCases, clock } = setup();
      const fest = await useCases.createFest({
        name: 'Fest',
        kind: 'folk_festival',
        location: 'Musterstadt',
        organizer: 'Festwirt',
        note: 'Box 3',
      });
      clock.advance(60_000);

      const updated = await useCases.updateFest(fest.id, {
        name: ' Volksfest Musterstadt ',
        payModel: 'mixed',
        hourlyRate: euro(17),
        location: '',
      });

      expect(updated).toMatchObject({
        name: 'Volksfest Musterstadt',
        kind: 'folk_festival',
        payModel: 'mixed',
        hourlyRate: euro(17),
        location: null,
        organizer: 'Festwirt',
        note: 'Box 3',
        rev: 2,
      });
      expect(updated.updatedAt).not.toBe(fest.updatedAt);
    });

    it('übernimmt Art, Veranstalter, Notiz und das Entfernen des Stundensatzes', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({
        name: 'Fest',
        kind: 'folk_festival',
        payModel: 'hourly',
        hourlyRate: euro(15),
      });
      const updated = await useCases.updateFest(fest.id, {
        kind: 'wedding',
        hourlyRate: null,
        organizer: 'Familie Muster',
        note: '  ',
      });
      expect(updated).toMatchObject({
        kind: 'wedding',
        hourlyRate: null,
        organizer: 'Familie Muster',
        note: null,
      });
    });

    it('lehnt ungültige Änderungen ab und meldet unbekannte Feste', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await expect(useCases.updateFest(fest.id, { name: '' })).rejects.toThrow(ValidationError);
      await expect(useCases.updateFest(UNKNOWN_ID, { name: 'X' })).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-FEST-09] getToday', () => {
    it('liefert ohne laufendes Fest einen leeren Zustand', async () => {
      const { useCases } = setup();
      expect(await useCases.getToday()).toEqual({
        current: null,
        otherRunning: [],
        awaitingBackPayment: 0,
        endSuggestion: null,
      });
    });

    it('zeigt das laufende Fest mit dem jüngsten Eintrag, die anderen zum Wechseln', async () => {
      const { useCases, clock } = setup();
      const a = await useCases.createFest({ name: 'Fest A', kind: 'folk_festival' });
      clock.advance(1000);
      const b = await useCases.createFest({ name: 'Fest B', kind: 'folk_festival' });
      clock.advance(1000);
      await useCases.addDayEntry({ festId: a.id, amount: euro(303) });
      const closed = await useCases.createFest({ name: 'Fest C', kind: 'wedding' });
      await useCases.changeFestStatus(closed.id, { type: 'end', expectsBackPayment: true });

      const today = await useCases.getToday();
      expect(today.current?.fest.name).toBe('Fest A');
      expect(today.current?.figures.gross).toBe(euro(303));
      expect(today.otherRunning.map((f) => f.name)).toEqual(['Fest B']);
      expect(today.awaitingBackPayment).toBe(1);

      const switched = await useCases.getToday(b.id);
      expect(switched.current?.fest.name).toBe('Fest B');
      expect(switched.otherRunning.map((f) => f.name)).toEqual(['Fest A']);
    });

    it('ignoriert eine unbekannte Auswahl', async () => {
      const { useCases } = setup();
      await useCases.createFest({ name: 'Fest A', kind: 'folk_festival' });
      expect((await useCases.getToday(UNKNOWN_ID)).current?.fest.name).toBe('Fest A');
    });
  });

  describe('[FA-FEST-07] Vorschlag „Fest beenden“', () => {
    it('schlägt nach mehr als 3 Tagen ohne Aktivität vor; „Läuft noch“ hält bis zum nächsten Eintrag', async () => {
      const { useCases, clock } = setup();
      clock.set(new Date('2026-07-03T20:00:00'));
      const fest = await useCases.createFest({
        name: 'Volksfest Musterstadt',
        kind: 'folk_festival',
      });
      await useCases.addDayEntry({ festId: fest.id, amount: euro(300) });

      clock.set(new Date('2026-07-06T20:00:00'));
      expect((await useCases.getToday()).endSuggestion).toBeNull();
      clock.set(new Date('2026-07-07T20:00:00'));
      expect((await useCases.getToday()).endSuggestion).toBe(4);

      await useCases.dismissEndSuggestion(fest.id);
      clock.set(new Date('2026-07-20T20:00:00'));
      expect((await useCases.getToday()).endSuggestion).toBeNull();

      // Ein neuer Eintrag hebt „Läuft noch“ auf; nach weiteren 3 Tagen kommt der Vorschlag wieder.
      await useCases.addDayEntry({ festId: fest.id, amount: euro(310) });
      expect((await useCases.getToday()).endSuggestion).toBeNull();
      clock.set(new Date('2026-07-24T20:00:00'));
      expect((await useCases.getToday()).endSuggestion).toBe(4);
    });

    it('vergisst „Läuft noch“ für Feste, die nicht mehr laufen', async () => {
      const { useCases, clock } = setup();
      clock.set(new Date('2026-07-03T20:00:00'));
      const a = await useCases.createFest({ name: 'Fest A', kind: 'folk_festival' });
      const b = await useCases.createFest({ name: 'Fest B', kind: 'folk_festival' });
      await useCases.dismissEndSuggestion(a.id);
      await useCases.changeFestStatus(a.id, { type: 'end', expectsBackPayment: false });
      await useCases.dismissEndSuggestion(b.id);

      expect((await useCases.getSettings()).endSuggestionDismissed).toEqual({
        [b.id]: '2026-07-03',
      });
    });
  });

  describe('[FA-BUC-11] checkEntry', () => {
    it('meldet hohe Beträge und Doppel, beim Bearbeiten ohne die Buchung selbst', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({
        name: 'Volksfest Musterstadt',
        kind: 'folk_festival',
      });
      const day = async (date: string, amount: number) =>
        useCases.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount) });
      await day('2026-07-03', 300);
      await day('2026-07-04', 320);
      const { entry } = await day('2026-07-05', 310);
      const check = (date: string, amount: number, entryId?: Id) =>
        useCases.checkEntry({
          festId: fest.id,
          date: isoDate(date),
          category: 'daily_earnings',
          amount: euro(amount),
          entryId: entryId ?? null,
        });

      expect(await check('2026-07-06', 931)).toEqual([{ kind: 'high', average: euro(310) }]);
      expect(await check('2026-07-05', 310)).toEqual([{ kind: 'duplicate' }]);
      expect(await check('2026-07-05', 310, entry.id)).toEqual([]);
    });
  });

  describe('[FA-FEST-12] getFestTemplate', () => {
    it('liefert die Stammdaten mit dem aktuellen Jahr im Namen', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({
        name: 'Kellerfest Beispielhausen 2025',
        kind: 'cellar_festival',
        payModel: 'hourly',
        location: 'Kellerberg',
        note: 'nur Samstag',
      });

      expect(await useCases.getFestTemplate(fest.id)).toEqual({
        name: 'Kellerfest Beispielhausen 2026',
        kind: 'cellar_festival',
        payModel: 'hourly',
        hourlyRate: null,
        location: 'Kellerberg',
        organizer: null,
      });
    });
  });

  describe('Abfragen', () => {
    it('[FA-AUS-01] liefert Fest-Details mit Kennzahlen, Tagen und Fest-Posten', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(350),
      });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-12'),
        amount: euro(560),
      });
      await useCases.addFestEntry({ festId: fest.id, category: 'back_payment', amount: euro(95) });
      await useCases.addFestEntry({
        festId: fest.id,
        category: 'accommodation',
        amount: euro(202),
      });

      const details = await useCases.getFestDetails(fest.id);

      expect(details.year).toBe(2026);
      expect(details.figures).toMatchObject({
        gross: euro(1005),
        deductions: euro(202),
        net: euro(803),
        workdays: 2,
      });
      expect(details.days.map((d) => d.income)).toEqual([euro(350), euro(560)]);
      expect(details.festEntries.map((e) => e.category)).toEqual(['back_payment', 'accommodation']);
    });

    it('[FA-AUS-03] [FA-AUS-04] liefert alle Feste mit Jahres- und Gesamtsummen', async () => {
      const { useCases, clock } = setup();
      const old = await useCases.createFest({ name: 'Kellerfest 2025', kind: 'cellar_festival' });
      await useCases.addDayEntry({
        festId: old.id,
        date: isoDate('2025-07-18'),
        amount: euro(370),
      });
      clock.advance(1000);
      const a = await useCases.createFest({ name: 'Fest A', kind: 'folk_festival' });
      await useCases.addDayEntry({ festId: a.id, date: isoDate('2026-05-01'), amount: euro(303) });
      clock.advance(1000);
      const b = await useCases.createFest({ name: 'Fest B', kind: 'wedding' });
      await useCases.addDayEntry({ festId: b.id, date: isoDate('2026-08-22'), amount: euro(210) });

      const overview = await useCases.getOverview();

      expect(overview.fests.map((f) => [f.fest.name, f.year])).toEqual([
        ['Fest B', 2026],
        ['Fest A', 2026],
        ['Kellerfest 2025', 2025],
      ]);
      expect(overview.years.map((y) => [y.year, y.net])).toEqual([
        [2026, euro(513)],
        [2025, euro(370)],
      ]);
      expect(overview.total.net).toBe(euro(883));
    });

    it('[FA-AUS-03] nennt je Fest den ersten und letzten Tag', async () => {
      const { useCases } = setup();
      const fest = await useCases.createFest({ name: 'Volksfest', kind: 'folk_festival' });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-13'),
        amount: euro(210),
      });
      await useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(303),
      });
      const empty = await useCases.createFest({ name: 'Noch ohne Tage', kind: 'wedding' });

      const { fests } = await useCases.getOverview();

      expect(fests.find((item) => item.fest.id === fest.id)).toMatchObject({
        firstDate: '2026-09-11',
        lastDate: '2026-09-13',
      });
      expect(fests.find((item) => item.fest.id === empty.id)).toMatchObject({
        firstDate: null,
        lastDate: null,
      });
    });

    it('meldet ein unbekanntes Fest', async () => {
      const { useCases } = setup();
      await expect(useCases.getFestDetails(UNKNOWN_ID)).rejects.toThrow(NotFoundError);
    });
  });

  describe('[FA-AUS-06] [FA-AUS-07] [FA-AUS-08] getReport', () => {
    async function threeYears() {
      const app = setup();
      const { useCases } = app;
      const fest = async (name: string, days: [string, number][]) => {
        const created = await useCases.createFest({ name, kind: 'cellar_festival' });
        for (const [date, amount] of days) {
          await useCases.addDayEntry({
            festId: created.id,
            date: isoDate(date),
            amount: euro(amount),
          });
        }
        return created;
      };
      await fest('Kellerfest Beispielhausen', [['2024-07-05', 400]]);
      await fest('Kellerfest Beispielhausen', [
        ['2025-07-04', 300],
        ['2025-07-05', 300],
      ]);
      // Nach dem heutigen Kalendertag (11.09.): zählt im ganzen Jahr, nicht „bis heute“.
      await fest('Volksfest Musterstadt', [['2025-09-20', 500]]);
      const current = await fest('kellerfest beispielhausen', [
        ['2026-07-03', 330],
        ['2026-07-04', 330],
      ]);
      await useCases.addFestEntry({ festId: current.id, category: 'tip_out', amount: euro(20) });
      await useCases.addFestEntry({
        festId: current.id,
        category: 'tax_withheld',
        amount: euro(40),
      });
      return app;
    }

    it('liefert Jahre mit Kennzahlen, Vorjahresvergleich, Festen und Kategorien', async () => {
      const { useCases } = await threeYears();

      const report = await useCases.getReport();

      expect(report.today).toBe('2026-09-11');
      expect(report.total?.net).toBe(euro(2140));
      expect(report.years.map((y) => [y.year, y.net, y.workdays, y.netPerDay])).toEqual([
        [2026, euro(640), 2, euro(320)],
        [2025, euro(1100), 3, cent(36_667)],
        [2024, euro(400), 1, euro(400)],
      ]);
      const [y2026, y2025, y2024] = report.years;
      // Laufendes Jahr: bis heute (Regel 15); andere Jahre: ganzes Jahr (Regel 19).
      expect(y2026?.comparison).toEqual({
        kind: 'untilToday',
        current: euro(640),
        previous: euro(600),
        difference: euro(40),
        percent: 7,
      });
      expect(y2025?.comparison).toMatchObject({
        kind: 'fullYear',
        difference: euro(700),
        percent: 175,
        previous: { net: euro(400), workdays: 1 },
      });
      expect(y2024?.comparison).toBeNull();
      expect(y2025?.fests.map((f) => f.fest.name)).toEqual([
        'Kellerfest Beispielhausen',
        'Volksfest Musterstadt',
      ]);
      expect(y2026?.categories).toEqual({
        income: [{ category: 'daily_earnings', amount: euro(660), hasEstimates: false }],
        expense: [{ category: 'tip_out', amount: euro(20), hasEstimates: false }],
        withheldTax: { category: 'tax_withheld', amount: euro(40), hasEstimates: false },
      });
    });

    it('vergleicht gleiche Feste über die Jahre (Regel 18)', async () => {
      const { useCases } = await threeYears();

      const { comparisons } = await useCases.getReport();

      expect(comparisons).toHaveLength(1);
      expect(comparisons[0]?.fests.map((f) => [f.item.year, f.change])).toEqual([
        [2024, null],
        [2025, { difference: euro(-100), percent: -25 }],
        [2026, { difference: euro(30), percent: 10 }],
      ]);
    });

    it('ist ohne Feste leer', async () => {
      const { useCases } = setup();
      expect(await useCases.getReport()).toEqual({
        today: '2026-09-11',
        total: null,
        years: [],
        comparisons: [],
      });
    });
  });

  describe('[FA-DAT-01] [FA-DAT-02] Backup', () => {
    async function filled() {
      const app = setup();
      const fest = await app.useCases.createFest({
        name: 'Volksfest Musterstadt',
        kind: 'folk_festival',
      });
      await app.useCases.addDayEntry({
        festId: fest.id,
        date: isoDate('2026-09-11'),
        amount: euro(333),
      });
      await app.useCases.addMultiDayEntry({
        festId: fest.id,
        dates: [isoDate('2026-09-12'), isoDate('2026-09-13')],
        amount: euro(888),
      });
      const { entry } = await app.useCases.addDayEntry({
        festId: fest.id,
        amount: euro(11),
        category: 'tip_out',
      });
      await app.useCases.deleteEntry(entry.id);
      return { ...app, fest };
    }

    it('exportiert alles, auch Gelöschtes, und stellt es auf einem anderen Gerät wieder her', async () => {
      const source = await filled();
      const backup = JSON.parse(JSON.stringify(await source.useCases.exportBackup())) as unknown;

      const other = createInMemoryAdapters('01900000-0000-7000-8000-0000000000aa' as Id);
      const target = createUseCases(other);
      expect(target.inspectBackup(backup)).toEqual({
        fests: 1,
        entries: 2,
        exportedAt: source.clock.now().toISOString(),
      });
      await target.restoreBackup(backup);

      const restored = await target.getFestDetails(source.fest.id);
      const original = await source.useCases.getFestDetails(source.fest.id);
      expect(restored.figures).toEqual(original.figures);
      expect(restored.fest.ownerId).toBe('01900000-0000-7000-8000-0000000000aa');
      expect(
        await other.entries.listAll('01900000-0000-7000-8000-0000000000aa' as Id),
      ).toHaveLength(3);
    });

    it('ersetzt beim Wiederherstellen alle bisherigen Daten', async () => {
      const source = await filled();
      const backup = await source.useCases.exportBackup();
      const target = setup();
      await target.useCases.createFest({ name: 'Wird ersetzt', kind: 'other' });

      await target.useCases.restoreBackup(backup);

      const overview = await target.useCases.getOverview();
      expect(overview.fests.map((f) => f.fest.name)).toEqual(['Volksfest Musterstadt']);
      expect(target.logger.records.at(-1)).toMatchObject({ message: 'Backup wiederhergestellt' });
    });

    it('ändert bei einer ungültigen Datei nichts', async () => {
      const app = await filled();
      await expect(
        app.useCases.restoreBackup({ format: 'zeltzeit-backup', schemaVersion: 1 }),
      ).rejects.toThrow(BackupError);
      expect(() => app.useCases.inspectBackup('kein Backup')).toThrow(BackupError);
      expect((await app.useCases.getOverview()).fests).toHaveLength(1);
    });
  });

  describe('[FA-DAT-09] Daten importieren', () => {
    const sampleImport = {
      format: 'zeltzeit-import',
      version: 1,
      fests: [
        {
          name: 'Volksfest Musterstadt',
          days: [
            { date: '2026-09-11', amount: 333 },
            { date: '2026-09-11', amount: 11, category: 'tip_out', note: 'Küche' },
          ],
          multiDays: [
            { dates: ['2026-09-13', '2026-09-12'], amount: '888,01', certainty: 'estimated' },
          ],
          posts: [
            { category: 'back_payment', amount: 66 },
            { category: 'tax_withheld', amount: 99 },
          ],
        },
        {
          name: 'Hochzeit Familie Muster',
          kind: 'wedding',
          payModel: 'hourly',
          status: 'running',
          days: [{ date: '2026-08-01', amount: 444 }],
        },
      ],
    };

    it('zeigt vorab, was hinzukommt, ohne etwas zu ändern', async () => {
      const { useCases } = setup();
      expect(await useCases.previewImport(sampleImport)).toEqual({
        fests: 2,
        entries: 6,
        skipped: [],
      });
      expect((await useCases.getOverview()).fests).toEqual([]);
    });

    it('legt Feste, Tage und Buchungen mit allen technischen Feldern an', async () => {
      const { useCases, logger } = setup();
      const existing = await useCases.createFest({ name: 'Bleibt bestehen', kind: 'other' });

      expect(await useCases.importData(sampleImport)).toEqual({
        fests: 2,
        entries: 6,
        skipped: [],
      });

      const overview = await useCases.getOverview();
      expect(overview.fests.map((f) => f.fest.name).sort()).toEqual([
        'Bleibt bestehen',
        'Hochzeit Familie Muster',
        'Volksfest Musterstadt',
      ]);
      const volksfest = overview.fests.find((f) => f.fest.name === 'Volksfest Musterstadt');
      const details = await useCases.getFestDetails(volksfest?.fest.id ?? existing.id);
      expect(details.fest).toMatchObject({ status: 'closed', ownerId: IN_MEMORY_OWNER_ID, rev: 1 });
      expect(details.days.map((d) => [d.date, d.income])).toEqual([
        ['2026-09-11', euro(333)],
        ['2026-09-12', euro(444.01)],
        ['2026-09-13', euro(444)],
      ]);
      expect(details.figures).toMatchObject({
        gross: euro(1287.01),
        deductions: euro(11),
        net: euro(1276.01),
        withheldTax: euro(99),
        hasEstimates: true,
        workdays: 3,
      });
      expect(details.days[0]?.entries[0]?.category).toBe('daily_earnings');
      const wedding = overview.fests.find((f) => f.fest.name === 'Hochzeit Familie Muster');
      expect(wedding?.fest.status).toBe('running');
      const weddingDetails = await useCases.getFestDetails(wedding?.fest.id ?? existing.id);
      expect(weddingDetails.days[0]?.entries[0]?.category).toBe('wage');
      expect(logger.records.at(-1)).toMatchObject({ message: 'Daten importiert' });
    });

    it('überspringt Feste, die es schon gibt, auch beim zweiten Import derselben Datei', async () => {
      const { useCases } = setup();
      await useCases.importData(sampleImport);
      expect(await useCases.previewImport(sampleImport)).toEqual({
        fests: 0,
        entries: 0,
        skipped: ['Volksfest Musterstadt', 'Hochzeit Familie Muster'],
      });
      await useCases.importData(sampleImport);
      expect((await useCases.getOverview()).fests).toHaveLength(2);
    });

    it('nimmt doppelte Feste innerhalb einer Datei nur einmal', async () => {
      const { useCases } = setup();
      const fest = sampleImport.fests[1];
      const summary = await useCases.importData({ ...sampleImport, fests: [fest, fest] });
      expect(summary).toEqual({ fests: 1, entries: 1, skipped: ['Hochzeit Familie Muster'] });
    });

    it('importiert Feste ohne Tage', async () => {
      const { useCases } = setup();
      const summary = await useCases.importData({
        ...sampleImport,
        fests: [{ name: 'Nur Posten', posts: [{ category: 'bonus', amount: 55 }] }],
      });
      expect(summary).toEqual({ fests: 1, entries: 1, skipped: [] });
    });

    it('ändert bei einer ungültigen Datei nichts', async () => {
      const { useCases } = setup();
      await expect(useCases.importData({ ...sampleImport, version: 9 })).rejects.toThrow(
        ImportError,
      );
      await expect(useCases.previewImport('kein Import')).rejects.toThrow(ImportError);
      expect((await useCases.getOverview()).fests).toEqual([]);
    });
  });

  describe('[NFA-ERW-05] subscribe', () => {
    it('meldet eigene Änderungen, ignoriert fremde und endet mit der Abmeldung', async () => {
      const { useCases, fests } = setup();
      let calls = 0;
      const unsubscribe = useCases.subscribe(() => {
        calls += 1;
      });

      const fest = await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
      await useCases.addDayEntry({ festId: fest.id, amount: euro(100) }); // Schicht + Buchung
      await fests.create(aFest().build().fest); // anderer Besitzer
      unsubscribe();
      await useCases.addFestEntry({ festId: fest.id, category: 'bonus', amount: euro(11) });

      expect(calls).toBe(3);
    });
  });
});
