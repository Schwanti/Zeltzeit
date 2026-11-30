/**
 * Use Cases: jede fachliche Aktion der App (ADR 0009, NFA-ERW-06).
 *
 * Die Oberfläche ruft ausschließlich diese Funktionen auf. Sie prüfen Eingaben,
 * setzen die Basisfelder (IDs, Besitzer, Zeitstempel, Revision), validieren gegen die
 * Schemas und speichern atomar über die Ports.
 */
import type { z } from 'zod';
import {
  calculateFest,
  dailyFigures,
  festYear,
  summarizeYears,
  type DayFigures,
  type FestFigures,
  type PeriodSummary,
  type YearSummary,
} from '../domain/calc.ts';
import { transitionFestStatus, type FestStatusEvent } from '../domain/festStatus.ts';
import {
  defaultDailyCategory,
  type BaseRecord,
  type Category,
  type Certainty,
  type Entry,
  type Fest,
  type FestKind,
  type Id,
  type PayModel,
  type Shift,
} from '../domain/model.ts';
import type { Cent } from '../domain/money.ts';
import { entrySchema, festSchema, shiftSchema } from '../domain/schemas.ts';
import { toTimestamp, workdayOf, type IsoDate, type Timestamp } from '../domain/time.ts';
import type {
  Clock,
  CurrentUser,
  EntryRepository,
  FestRepository,
  IdGenerator,
  Logger,
  ShiftRepository,
  TransactionRunner,
} from '../ports/index.ts';
import { NotFoundError, ValidationError } from './errors.ts';
import { BACKUP_FORMAT, parseBackup, summarizeBackup, type Backup } from '../domain/backup.ts';
import { SCHEMA_VERSION } from '../domain/schemas.ts';
import { firstDateOf, parseImport, type ImportedFest } from '../domain/importFormat.ts';

export interface Dependencies {
  readonly fests: FestRepository;
  readonly shifts: ShiftRepository;
  readonly entries: EntryRepository;
  readonly transaction: TransactionRunner;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly currentUser: CurrentUser;
  readonly logger: Logger;
}

// ---------------------------------------------------------------------------
// Eingaben
// ---------------------------------------------------------------------------

export interface CreateFestInput {
  readonly name: string;
  readonly kind: FestKind;
  readonly payModel?: PayModel;
  readonly hourlyRate?: Cent | null;
  readonly location?: string | null;
  readonly organizer?: string | null;
  readonly note?: string | null;
}

export interface AddDayEntryInput {
  readonly festId: Id;
  /** Standard: aktueller Arbeitstag (endet um 06:00, FA-SCH-05). */
  readonly date?: IsoDate;
  /** Standard: aus dem Vergütungsmodell des Festes (FA-BUC-01). */
  readonly category?: Category;
  readonly amount: Cent;
  readonly certainty?: Certainty;
  readonly note?: string | null;
}

export interface AddMultiDayEntryInput {
  readonly festId: Id;
  /** Mindestens zwei verschiedene Tage, z. B. „Sa+So zusammen“ (FA-BUC-04). */
  readonly dates: readonly IsoDate[];
  /** Standard: aus dem Vergütungsmodell des Festes. */
  readonly category?: Category;
  readonly amount: Cent;
  readonly certainty?: Certainty;
  readonly note?: string | null;
}

export interface UpdateEntryInput {
  readonly amount?: Cent;
  readonly category?: Category;
  readonly certainty?: Certainty;
  readonly note?: string | null;
  /** Nur bei Buchungen für genau einen Tag: verschiebt die Buchung auf dieses Datum. */
  readonly date?: IsoDate;
}

export interface EntryDetails {
  readonly entry: Entry;
  readonly fest: Fest;
  /** Tage der Buchung, aufsteigend; leer bei Fest-Posten. */
  readonly dates: IsoDate[];
}

export interface ImportSummary {
  /** Feste, die neu angelegt werden bzw. wurden. */
  readonly fests: number;
  readonly entries: number;
  /** Namen der Feste, die es schon gibt (gleicher Name und erster Tag) und die übersprungen werden. */
  readonly skipped: string[];
}

export interface AddFestEntryInput {
  readonly festId: Id;
  readonly category: Category;
  readonly amount: Cent;
  readonly certainty?: Certainty;
  readonly note?: string | null;
}

export interface FestDetails {
  readonly fest: Fest;
  readonly year: number;
  readonly figures: FestFigures;
  readonly days: DayFigures[];
  /** Buchungen auf Fest-Ebene (Nachzahlung, Unterkunft, Steuer …). */
  readonly festEntries: Entry[];
  /** Zeitpunkt der letzten Eintragung, ohne Eintragungen der Anlage des Festes. */
  readonly lastActivityAt: Timestamp;
}

export type UpdateFestInput = Partial<CreateFestInput>;

export interface Today {
  /** Laufendes Fest mit dem jüngsten Eintrag oder das gewählte (FA-FEST-09). */
  readonly current: FestDetails | null;
  /** Weitere laufende Feste, zum Wechseln mit einem Tap. */
  readonly otherRunning: Fest[];
  /** Anzahl der Feste mit offener Nachzahlung (FA-ABR-04). */
  readonly awaitingBackPayment: number;
}

export interface FestListItem {
  readonly fest: Fest;
  readonly year: number;
  readonly figures: FestFigures;
}

export interface Overview {
  readonly fests: FestListItem[];
  readonly years: YearSummary[];
  readonly total: PeriodSummary;
}

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

/** Leere Texte werden zu `null`, damit Formulare keine Sonderfälle brauchen. */
const optional = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

function validate<T>(schema: z.ZodType<T>, value: T): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

export function createUseCases(deps: Dependencies) {
  const { fests, shifts, entries, transaction, clock, ids, currentUser, logger } = deps;

  const owner = () => currentUser.id();

  const newRecord = (): BaseRecord => {
    const now = toTimestamp(clock.now());
    return {
      id: ids.next(),
      ownerId: owner(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      rev: 1,
    };
  };

  /** Nächste Revision eines Datensatzes (NFA-ERW-03). */
  const touch = <T extends BaseRecord>(record: T, changes: Partial<T>): T => ({
    ...record,
    ...changes,
    updatedAt: toTimestamp(clock.now()),
    rev: record.rev + 1,
  });

  const requireFest = async (festId: Id): Promise<Fest> => {
    const fest = await fests.get(owner(), festId);
    if (!fest) throw new NotFoundError('Fest', festId);
    return fest;
  };

  /** Schicht für ein Datum, bei Bedarf neu angelegt (FA-SCH-01, FA-SCH-02). */
  const ensureShift = async (festId: Id, date: IsoDate): Promise<Shift> => {
    const existing = await shifts.findByDate(owner(), festId, date);
    if (existing) return existing;
    const shift = validate(shiftSchema, {
      ...newRecord(),
      festId,
      date,
      start: null,
      end: null,
      role: null,
      roleNote: null,
      status: 'worked' as const,
      note: null,
      revenue: null,
      commissionRateBp: null,
    });
    await shifts.create(shift);
    return shift;
  };

  /** Entfernt Tage, an denen keine aktive Buchung mehr steht (nach Löschen oder Verschieben). */
  const removeEmptyShifts = async (festId: Id, shiftIds: readonly Id[]): Promise<void> => {
    const remaining = await entries.listByFest(owner(), festId);
    for (const shiftId of shiftIds) {
      if (remaining.some((entry) => entry.shiftIds.includes(shiftId))) continue;
      const shift = await shifts.get(owner(), shiftId);
      if (shift) await shifts.update(touch(shift, { deletedAt: toTimestamp(clock.now()) }));
    }
  };

  /** Schlüssel zum Erkennen schon vorhandener Feste: Name und erster Tag. */
  const importKey = (name: string, firstDate: string | undefined) =>
    `${name.trim().toLocaleLowerCase('de-DE')}|${firstDate ?? ''}`;

  const splitImport = async (imported: readonly ImportedFest[]) => {
    const existing = new Set(
      await Promise.all(
        (await fests.listByOwner(owner())).map(async (fest) => {
          const dates = (await shifts.listByFest(owner(), fest.id)).map((s) => s.date).sort();
          return importKey(fest.name, dates[0]);
        }),
      ),
    );
    const fresh: ImportedFest[] = [];
    const skipped: string[] = [];
    for (const data of imported) {
      const key = importKey(data.name, firstDateOf(data));
      if (existing.has(key)) {
        skipped.push(data.name);
      } else {
        existing.add(key); // auch Doppelte innerhalb derselben Datei nur einmal
        fresh.push(data);
      }
    }
    return { fresh, skipped };
  };

  const summarizeImport = (fresh: readonly ImportedFest[], skipped: string[]): ImportSummary => ({
    fests: fresh.length,
    entries: fresh.reduce((sum, f) => sum + f.days.length + f.multiDays.length + f.posts.length, 0),
    skipped,
  });

  const createImportedFest = async (data: ImportedFest): Promise<void> => {
    const fest = validate(festSchema, {
      ...newRecord(),
      name: data.name,
      kind: data.kind,
      status: data.status,
      payModel: data.payModel,
      hourlyRate: null,
      location: data.location,
      organizer: data.organizer,
      note: data.note,
    });
    await fests.create(fest);
    const standard = defaultDailyCategory(fest.payModel);
    const addEntry = async (
      shiftIds: Id[],
      input: ImportedFest['days'][number] | ImportedFest['posts'][number],
    ) => {
      await entries.create(
        validate(entrySchema, {
          ...newRecord(),
          festId: fest.id,
          shiftIds,
          category: input.category ?? standard,
          amount: input.amount,
          certainty: input.certainty,
          distribution: shiftIds.length > 1 ? { kind: 'even' as const } : null,
          note: input.note,
        }),
      );
    };
    for (const day of data.days) {
      await addEntry([(await ensureShift(fest.id, day.date)).id], day);
    }
    for (const multi of data.multiDays) {
      const ids: Id[] = [];
      for (const date of [...multi.dates].sort()) ids.push((await ensureShift(fest.id, date)).id);
      await addEntry(ids, { ...multi, date: multi.dates[0] as IsoDate });
    }
    for (const post of data.posts) await addEntry([], post);
  };

  const loadDetails = async (fest: Fest): Promise<FestDetails> => {
    const [festShifts, festEntries] = await Promise.all([
      shifts.listByFest(owner(), fest.id),
      entries.listByFest(owner(), fest.id),
    ]);
    return {
      fest,
      year: festYear(fest, festShifts),
      figures: calculateFest(fest, festShifts, festEntries),
      days: dailyFigures(fest, festShifts, festEntries),
      festEntries: festEntries.filter((entry) => entry.shiftIds.length === 0),
      lastActivityAt: festEntries
        .map((entry) => entry.createdAt)
        .reduce((latest, at) => (at > latest ? at : latest), fest.createdAt),
    };
  };

  return {
    /** Neues Fest mit Status „läuft“ (FA-FEST-01). */
    async createFest(input: CreateFestInput): Promise<Fest> {
      const fest = validate(festSchema, {
        ...newRecord(),
        name: input.name.trim(),
        kind: input.kind,
        status: 'running' as const,
        payModel: input.payModel ?? 'commission',
        hourlyRate: input.hourlyRate ?? null,
        location: optional(input.location),
        organizer: optional(input.organizer),
        note: optional(input.note),
      });
      await fests.create(fest);
      logger.info('Fest angelegt', { festId: fest.id });
      return fest;
    },

    /** Aktueller Arbeitstag: vor 06:00 Uhr noch der Vortag (FA-SCH-05). */
    currentWorkday(): IsoDate {
      return workdayOf(clock.now());
    },

    /** Fest bearbeiten; nicht übergebene Felder bleiben unverändert (FA-FEST-02). */
    async updateFest(festId: Id, changes: UpdateFestInput): Promise<Fest> {
      const fest = await requireFest(festId);
      const updated = validate(
        festSchema,
        touch(fest, {
          name: changes.name?.trim() ?? fest.name,
          kind: changes.kind ?? fest.kind,
          payModel: changes.payModel ?? fest.payModel,
          hourlyRate: changes.hourlyRate === undefined ? fest.hourlyRate : changes.hourlyRate,
          location: changes.location === undefined ? fest.location : optional(changes.location),
          organizer: changes.organizer === undefined ? fest.organizer : optional(changes.organizer),
          note: changes.note === undefined ? fest.note : optional(changes.note),
        }),
      );
      await fests.update(updated);
      return updated;
    },

    /**
     * Betrag für einen Tag. Legt die Schicht für das Datum an, falls es sie noch nicht gibt
     * (FA-SCH-01, FA-SCH-02). Schicht und Buchung werden atomar gespeichert.
     */
    async addDayEntry(input: AddDayEntryInput): Promise<{ shift: Shift; entry: Entry }> {
      const fest = await requireFest(input.festId);
      const date = input.date ?? workdayOf(clock.now());

      return transaction.run(async () => {
        const shift = await ensureShift(fest.id, date);
        const entry = validate(entrySchema, {
          ...newRecord(),
          festId: fest.id,
          shiftIds: [shift.id],
          category: input.category ?? defaultDailyCategory(fest.payModel),
          amount: input.amount,
          certainty: input.certainty ?? 'confirmed',
          distribution: null,
          note: optional(input.note),
        });
        await entries.create(entry);
        return { shift, entry };
      });
    },

    /**
     * Sammelbuchung: ein Betrag für mehrere Tage, gleichmäßig verteilt (FA-BUC-04, Regel 8).
     * Fehlende Schichten werden angelegt; alles wird atomar gespeichert.
     */
    async addMultiDayEntry(
      input: AddMultiDayEntryInput,
    ): Promise<{ shifts: Shift[]; entry: Entry }> {
      const fest = await requireFest(input.festId);
      const dates = [...new Set(input.dates)].sort();
      if (dates.length < 2) {
        throw new ValidationError([
          { path: 'dates', message: 'Eine Sammelbuchung braucht mindestens zwei Tage' },
        ]);
      }

      return transaction.run(async () => {
        const dayShifts: Shift[] = [];
        for (const date of dates) dayShifts.push(await ensureShift(fest.id, date));
        const entry = validate(entrySchema, {
          ...newRecord(),
          festId: fest.id,
          shiftIds: dayShifts.map((shift) => shift.id),
          category: input.category ?? defaultDailyCategory(fest.payModel),
          amount: input.amount,
          certainty: input.certainty ?? 'confirmed',
          distribution: { kind: 'even' as const },
          note: optional(input.note),
        });
        await entries.create(entry);
        return { shifts: dayShifts, entry };
      });
    },

    /** Posten auf Fest-Ebene: Nachzahlung, Bonus, Unterkunft, Steuer-Info … (FA-BUC-03). */
    async addFestEntry(input: AddFestEntryInput): Promise<Entry> {
      const fest = await requireFest(input.festId);
      const entry = validate(entrySchema, {
        ...newRecord(),
        festId: fest.id,
        shiftIds: [],
        category: input.category,
        amount: input.amount,
        certainty: input.certainty ?? 'confirmed',
        distribution: null,
        note: optional(input.note),
      });
      await entries.create(entry);
      return entry;
    },

    /** Soft Delete einer Buchung; mit `restoreEntry` rückgängig zu machen (FA-BUC-08). */
    /** Buchung mit ihrem Fest und ihren Tagen, z. B. zum Bearbeiten (FA-BUC-07). */
    async getEntry(entryId: Id): Promise<EntryDetails> {
      const entry = await entries.get(owner(), entryId);
      if (!entry) throw new NotFoundError('Buchung', entryId);
      const fest = await requireFest(entry.festId);
      const entryShifts = await Promise.all(entry.shiftIds.map((id) => shifts.get(owner(), id)));
      const dates = entryShifts
        .filter((shift): shift is Shift => shift !== undefined)
        .map((shift) => shift.date)
        .sort();
      return { entry, fest, dates };
    },

    /**
     * Buchung bearbeiten (FA-BUC-07). Nicht übergebene Felder bleiben unverändert.
     * Eine Tagesbuchung kann auf ein anderes Datum verschoben werden; ein dadurch leerer
     * Tag wird entfernt.
     */
    async updateEntry(entryId: Id, changes: UpdateEntryInput): Promise<Entry> {
      const entry = await entries.get(owner(), entryId);
      if (!entry) throw new NotFoundError('Buchung', entryId);

      return transaction.run(async () => {
        let shiftIds = entry.shiftIds;
        if (changes.date !== undefined) {
          const [currentShiftId, ...others] = entry.shiftIds;
          if (currentShiftId === undefined || others.length > 0) {
            throw new ValidationError([
              {
                path: 'date',
                message: 'Das Datum lässt sich nur bei Buchungen für einen Tag ändern',
              },
            ]);
          }
          const target = await ensureShift(entry.festId, changes.date);
          if (target.id !== currentShiftId) shiftIds = [target.id];
        }
        const updated = validate(
          entrySchema,
          touch(entry, {
            shiftIds,
            amount: changes.amount ?? entry.amount,
            category: changes.category ?? entry.category,
            certainty: changes.certainty ?? entry.certainty,
            note: changes.note === undefined ? entry.note : optional(changes.note),
          }),
        );
        await entries.update(updated);
        if (shiftIds !== entry.shiftIds) {
          await removeEmptyShifts(entry.festId, entry.shiftIds);
        }
        return updated;
      });
    },

    /**
     * Soft Delete einer Buchung; mit `restoreEntry` rückgängig zu machen (FA-BUC-08).
     * Tage, an denen danach keine Buchung mehr steht, werden mit entfernt.
     */
    async deleteEntry(entryId: Id): Promise<void> {
      const entry = await entries.get(owner(), entryId);
      if (!entry) throw new NotFoundError('Buchung', entryId);
      await transaction.run(async () => {
        await entries.update(touch(entry, { deletedAt: toTimestamp(clock.now()) }));
        await removeEmptyShifts(entry.festId, entry.shiftIds);
      });
    },

    /** Stellt eine gelöschte Buchung wieder her, samt mit entfernten Tagen. */
    async restoreEntry(entryId: Id): Promise<void> {
      const entry = await entries.get(owner(), entryId, { includeDeleted: true });
      if (!entry?.deletedAt) throw new NotFoundError('Gelöschte Buchung', entryId);
      await transaction.run(async () => {
        await entries.update(touch(entry, { deletedAt: null }));
        for (const shiftId of entry.shiftIds) {
          const shift = await shifts.get(owner(), shiftId, { includeDeleted: true });
          if (shift?.deletedAt) await shifts.update(touch(shift, { deletedAt: null }));
        }
      });
    },

    /**
     * Fest mit allen Tagen und Buchungen löschen (FA-FEST-03). Die Oberfläche fragt vorher
     * mit der Anzahl der betroffenen Tage und Buchungen nach.
     */
    async deleteFest(festId: Id): Promise<void> {
      const fest = await requireFest(festId);
      await transaction.run(async () => {
        const deletedAt = toTimestamp(clock.now());
        for (const entry of await entries.listByFest(owner(), fest.id)) {
          await entries.update(touch(entry, { deletedAt }));
        }
        for (const shift of await shifts.listByFest(owner(), fest.id)) {
          await shifts.update(touch(shift, { deletedAt }));
        }
        await fests.update(touch(fest, { deletedAt }));
      });
      logger.info('Fest gelöscht', { festId: fest.id });
    },

    /** Fest beenden, abschließen oder wieder öffnen (FA-FEST-04, -05, -08). */
    async changeFestStatus(festId: Id, event: FestStatusEvent): Promise<Fest> {
      const fest = await requireFest(festId);
      const updated = touch(fest, { status: transitionFestStatus(fest.status, event) });
      await fests.update(updated);
      return updated;
    },

    /** Fest mit Kennzahlen, Tagen und Fest-Posten (FA-AUS-01). */
    async getFestDetails(festId: Id): Promise<FestDetails> {
      return loadDetails(await requireFest(festId));
    },

    /**
     * Startbildschirm „Heute“ (FA-FEST-09): das laufende Fest mit dem jüngsten Eintrag,
     * oder das ausdrücklich gewählte, dazu die übrigen laufenden Feste.
     */
    async getToday(preferredFestId?: Id): Promise<Today> {
      const all = await fests.listByOwner(owner());
      const running = await Promise.all(
        all.filter((fest) => fest.status === 'running').map(loadDetails),
      );
      running.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
      const current =
        running.find((details) => details.fest.id === preferredFestId) ?? running[0] ?? null;
      return {
        current,
        otherRunning: running.filter((details) => details !== current).map((d) => d.fest),
        awaitingBackPayment: all.filter((fest) => fest.status === 'awaiting_back_payment').length,
      };
    },

    /** Alle Feste mit Kennzahlen, Jahres- und Gesamtsummen (FA-AUS-03, FA-AUS-04). */
    async getOverview(): Promise<Overview> {
      const all = await fests.listByOwner(owner());
      const details = await Promise.all(all.map(loadDetails));
      const items = details
        .map(({ fest, year, figures }) => ({ fest, year, figures }))
        .sort((a, b) => b.year - a.year || b.fest.createdAt.localeCompare(a.fest.createdAt));
      return { fests: items, ...summarizeYears(items) };
    },

    /** Vollständiges Backup aller eigenen Datensätze, auch gelöschter (FA-DAT-01). */
    async exportBackup(): Promise<Backup> {
      const [allFests, allShifts, allEntries] = await Promise.all([
        fests.listAll(owner()),
        shifts.listAll(owner()),
        entries.listAll(owner()),
      ]);
      return {
        format: BACKUP_FORMAT,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: toTimestamp(clock.now()),
        fests: allFests,
        shifts: allShifts,
        entries: allEntries,
      };
    },

    /**
     * Prüft eine Backup-Datei, ohne etwas zu ändern, und nennt, was sie enthält
     * (für die Rückfrage vor dem Wiederherstellen). Wirft `BackupError`.
     */
    inspectBackup(raw: unknown): { fests: number; entries: number; exportedAt: Timestamp } {
      const backup = parseBackup(raw);
      return { ...summarizeBackup(backup), exportedAt: backup.exportedAt };
    },

    /**
     * Ersetzt alle eigenen Daten durch das Backup, atomar (FA-DAT-02). Datensätze
     * aus einer anderen Installation werden dem aktuellen Nutzer zugeordnet.
     */
    async restoreBackup(raw: unknown): Promise<void> {
      const backup = parseBackup(raw);
      const ownerId = owner();
      const own = <T extends BaseRecord>(records: readonly T[]): T[] =>
        records.map((record) => ({ ...record, ownerId }));
      await transaction.run(async () => {
        await entries.replaceAll(ownerId, own(backup.entries));
        await shifts.replaceAll(ownerId, own(backup.shifts));
        await fests.replaceAll(ownerId, own(backup.fests));
      });
      logger.info('Backup wiederhergestellt', summarizeBackup(backup));
    },

    /**
     * Prüft eine Import-Datei und nennt, was hinzukäme (FA-DAT-09). Ändert nichts.
     * Wirft `ImportError` mit den Fundstellen.
     */
    async previewImport(raw: unknown): Promise<ImportSummary> {
      const { fresh, skipped } = await splitImport(parseImport(raw));
      return summarizeImport(fresh, skipped);
    },

    /**
     * Fügt die Feste einer Import-Datei zu den vorhandenen Daten hinzu, atomar (FA-DAT-09).
     * IDs, Besitzer und Zeitstempel erzeugt die App; schon vorhandene Feste werden übersprungen.
     */
    async importData(raw: unknown): Promise<ImportSummary> {
      const { fresh, skipped } = await splitImport(parseImport(raw));
      await transaction.run(async () => {
        for (const data of fresh) await createImportedFest(data);
      });
      const summary = summarizeImport(fresh, skipped);
      logger.info('Daten importiert', { fests: summary.fests, entries: summary.entries });
      return summary;
    },

    /** Meldet jede Änderung an Festen, Schichten oder Buchungen (z. B. zum Neu-Laden der Ansicht). */
    subscribe(listener: () => void): () => void {
      const unsubscribers = [fests, shifts, entries].map((repository) =>
        repository.subscribe((change) => {
          if (change.ownerId === owner()) listener();
        }),
      );
      return () => {
        unsubscribers.forEach((unsubscribe) => {
          unsubscribe();
        });
      };
    },
  };
}

export type UseCases = ReturnType<typeof createUseCases>;
