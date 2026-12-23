/**
 * Use Cases: jede fachliche Aktion der App (ADR 0009, NFA-ERW-06).
 *
 * Die Oberfläche ruft ausschließlich diese Funktionen auf. Sie prüfen Eingaben,
 * setzen die Basisfelder (IDs, Besitzer, Zeitstempel, Revision), validieren gegen die
 * Schemas und speichern atomar über die Ports.
 */
import type * as z from 'zod/mini';
import {
  calculateFest,
  dailyFigures,
  sharesOf,
  festYear,
  summarizeYears,
  type DayFigures,
  type FestFigures,
  type PeriodSummary,
  type YearSummary,
} from '../domain/calc.ts';
import {
  bestDay,
  bestFest,
  compareWithPreviousYear,
  datedAmounts,
  deductionsByCategory,
  monthlyNet,
  weekdayAverages,
  type DatedAmount,
  type WeekdayAverage,
  type YearComparison,
} from '../domain/stats.ts';
import {
  categoryTotals,
  compareFullYears,
  festComparisons,
  type CategoryTotals,
  type FestComparison,
  type FullYearComparison,
} from '../domain/compare.ts';
import { transitionFestStatus, type FestStatusEvent } from '../domain/festStatus.ts';
import {
  endSuggestion,
  entryHints,
  festTemplate,
  lastActivity,
  type EntryHint,
  type FestTemplate,
} from '../domain/hints.ts';
import {
  defaultDailyCategory,
  type BaseRecord,
  type Category,
  type Certainty,
  type Entry,
  type Fest,
  type FestKind,
  type HourlyPay,
  type Id,
  type PayModel,
  type Shift,
  type ShiftRole,
  type ShiftStatus,
} from '../domain/model.ts';
import { divideCents, sumCents, type Cent } from '../domain/money.ts';
import { entrySchema, festSchema, shiftSchema } from '../domain/schemas.ts';
import {
  toTimestamp,
  workdayOf,
  yearOf,
  type IsoDate,
  type LocalTime,
  type Timestamp,
} from '../domain/time.ts';
import type {
  Clock,
  CurrentUser,
  DeviceSettingsStore,
  StoragePersistence,
  StorageStatus,
  EntryRepository,
  FestRepository,
  IdGenerator,
  Logger,
  Repository,
  ShiftRepository,
  TransactionRunner,
} from '../ports/index.ts';
import { NotFoundError, ValidationError } from './errors.ts';
import { BACKUP_FORMAT, parseBackup, summarizeBackup, type Backup } from '../domain/backup.ts';
import { SCHEMA_VERSION } from '../domain/schemas.ts';
import { firstDateOf, parseImport, type ImportedFest } from '../domain/importFormat.ts';
import { parseSettings, type DeviceSettings } from '../domain/settings.ts';

export interface Dependencies {
  readonly fests: FestRepository;
  readonly shifts: ShiftRepository;
  readonly entries: EntryRepository;
  readonly transaction: TransactionRunner;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly currentUser: CurrentUser;
  readonly logger: Logger;
  readonly settings: DeviceSettingsStore;
  /** Optional: Browser bitten, die Daten dauerhaft zu behalten (NFA-ZUV-03). */
  readonly storage?: StoragePersistence;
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
  /** Rechnung, wenn der Betrag aus Stunden × Stundenlohn stammt (Regel 17). */
  readonly hourly?: HourlyPay | null;
  /** Uhrzeiten der Schicht dieses Tages setzen (`null` = leeren); ohne Angabe unverändert (FA-BUC-13). */
  readonly times?: ShiftTimes | null;
}

/** Beginn und Ende einer Schicht, immer zusammen (FA-SCH-04). */
export interface ShiftTimes {
  readonly start: LocalTime;
  readonly end: LocalTime;
}

/** Anteil einer Sammelbuchung an einem Tag (manuelle Verteilung, Regel 8). */
export interface DayShare {
  readonly date: IsoDate;
  readonly amount: Cent;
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
  /** Manuelle Anteile je Tag; ohne Angabe gleichmäßig verteilt. */
  readonly shares?: readonly DayShare[];
}

export interface UpdateEntryInput {
  readonly amount?: Cent;
  readonly category?: Category;
  readonly certainty?: Certainty;
  readonly note?: string | null;
  /**
   * Rechnung aus Stunden × Stundenlohn (Regel 17), `null` = entfernen. Ohne Angabe bleibt
   * sie, solange der Betrag gleich bleibt; ein anderer Betrag ohne Rechnung entfernt sie.
   */
  readonly hourly?: HourlyPay | null;
  /** Nur bei Buchungen für genau einen Tag: verschiebt die Buchung auf dieses Datum. */
  readonly date?: IsoDate;
  /**
   * Nur bei Sammelbuchungen: manuelle Anteile je Tag, `null` = gleichmäßig.
   * Wer den Betrag einer manuell verteilten Buchung ändert, gibt die Anteile mit an.
   */
  readonly shares?: readonly DayShare[] | null;
  /**
   * Nur bei Buchungen für genau einen Tag: Uhrzeiten der Schicht setzen (`null` = leeren),
   * nach einer Datumsänderung die des neuen Tages (FA-BUC-13).
   */
  readonly times?: ShiftTimes | null;
}

export interface EntryDetails {
  readonly entry: Entry;
  readonly fest: Fest;
  /** Tage der Buchung, aufsteigend; leer bei Fest-Posten. */
  readonly dates: IsoDate[];
  /** Anteile je Tag bei Sammelbuchungen, nach Datum; sonst leer. */
  readonly shares: DayShare[];
}

export interface UpdateShiftInput {
  /** Verschiebt den Tag mit allen Buchungen; an dem Datum darf es noch keinen Tag geben. */
  readonly date?: IsoDate;
  /** Beginn und Ende nur zusammen setzen oder leeren (FA-SCH-04). */
  readonly start?: LocalTime | null;
  readonly end?: LocalTime | null;
  readonly role?: ShiftRole | null;
  readonly roleNote?: string | null;
  readonly status?: ShiftStatus;
  readonly note?: string | null;
}

export interface ShiftDetails {
  readonly shift: Shift;
  readonly fest: Fest;
  /** Buchungen nur für diesen Tag; sie werden beim Löschen des Tages mit gelöscht. */
  readonly ownEntries: number;
  /** Sammelbuchungen, die diesen Tag einschließen; sie werden beim Löschen neu verteilt. */
  readonly sharedEntries: number;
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
  /** Regel 21: letzter Tag oder Arbeitstag der zuletzt angelegten Buchung. */
  readonly lastActivity: IsoDate;
}

export type UpdateFestInput = Partial<CreateFestInput>;

export interface Today {
  /** Laufendes Fest mit dem jüngsten Eintrag oder das gewählte (FA-FEST-09). */
  readonly current: FestDetails | null;
  /** Weitere laufende Feste, zum Wechseln mit einem Tap. */
  readonly otherRunning: Fest[];
  /** Anzahl der Feste mit offener Nachzahlung (FA-ABR-04). */
  readonly awaitingBackPayment: number;
  /** Regel 21: Tage ohne Aktivität beim aktuellen Fest, wenn „Fest beenden“ vorgeschlagen wird. */
  readonly endSuggestion: number | null;
}

/** Eine Buchung für genau einen Tag, die vor dem Speichern geprüft wird (FA-BUC-11). */
export interface CheckEntryInput {
  readonly festId: Id;
  readonly date: IsoDate;
  readonly category: Category;
  readonly amount: Cent;
  /** Beim Bearbeiten die Buchung selbst. */
  readonly entryId?: Id | null;
}

export interface FestListItem {
  readonly fest: Fest;
  readonly year: number;
  readonly figures: FestFigures;
  /** Erster und letzter Tag des Festes, `null` ohne Tage (Zeitraum in der Fest-Liste). */
  readonly firstDate: IsoDate | null;
  readonly lastDate: IsoDate | null;
}

/** Startseite „Dein Jahr“ (Konzept, Abschnitt 6a; FA-DSH-01 bis -12). */
/** Ein Fest im Abschnitt „Dein Jahr“ (FA-DSH-13). */
export interface DashboardFest {
  readonly fest: Fest;
  readonly net: Cent;
  readonly hasEstimates: boolean;
  readonly workdays: number;
  /** Erster Tag des Festes; `null` ohne Tage. */
  readonly firstDate: IsoDate | null;
  /** Netto je Monat des Jahres (Index 0 = Januar). */
  readonly months: Cent[];
}

export interface Dashboard {
  /** Laufendes Jahr nach dem aktuellen Arbeitstag. */
  readonly year: number;
  readonly today: IsoDate;
  /** Jahressumme wie in der Jahresübersicht (Regel 10/11); `null` ohne Feste im Jahr. */
  readonly yearSummary: (YearSummary & { workdays: number; netPerDay: Cent | null }) | null;
  /** Regel 15; `null` ohne Beträge im Vorjahr. */
  readonly comparison: YearComparison | null;
  readonly awaitingBackPayment: Fest[];
  /** Regel 14: Netto je Monat, laufendes Jahr und Vorjahr (Index 0 = Januar). */
  readonly months: { readonly current: Cent[]; readonly previous: Cent[] };
  /**
   * Feste des Jahres (Regel 10), nach dem ersten Tag, bei gleichem Tag das höhere Netto zuerst
   * (FA-DSH-13). `months` ist ihr Netto je Monat des Jahres nach Regel 14; zusammen ergeben
   * sie `months.current`, soweit kein Fest eines anderen Jahres in dieses Jahr hineinreicht.
   */
  readonly fests: DashboardFest[];
  readonly bestFest: { readonly fest: Fest; readonly grossPerDay: Cent } | null;
  readonly bestDay: {
    readonly fest: Fest;
    readonly date: IsoDate;
    readonly income: Cent;
    readonly estimated: boolean;
  } | null;
  readonly weekdays: WeekdayAverage[];
  /** Abzüge des Jahres je Kategorie (Feste des Jahres nach Regel 10). */
  readonly deductions: { category: Category; amount: Cent }[];
  readonly withheldTax: Cent;
  /** Gesamt über alle Jahre; `null` ohne Feste. */
  readonly total: PeriodSummary | null;
}

/** Eine Buchung als Zeile für den CSV-Export (FA-DAT-04); Texte setzt die Oberfläche ein. */
export interface EntryExportRow {
  readonly fest: Fest;
  readonly year: number;
  /** Tage der Buchung, aufsteigend; leer bei Fest-Posten. */
  readonly dates: IsoDate[];
  readonly entry: Entry;
}

/** Änderbare Einstellungen; Backup-Zeitpunkte setzt die App selbst. */
export type SettingsChanges = Partial<Pick<DeviceSettings, 'defaultPayModel' | 'theme'>>;

/** Ein Jahr in der Auswertung (Konzept, Abschnitt 6a; FA-AUS-06 bis -08). */
export interface ReportYear extends YearSummary {
  readonly workdays: number;
  /** Netto ÷ Arbeitstage; `null` ohne Arbeitstage. */
  readonly netPerDay: Cent | null;
  /**
   * Vorjahresvergleich: laufendes Jahr bis heute (Regel 15), andere Jahre ganz (Regel 19);
   * `null` ohne Vorjahr.
   */
  readonly comparison:
    | ({ readonly kind: 'untilToday' } & YearComparison)
    | ({ readonly kind: 'fullYear' } & FullYearComparison)
    | null;
  /** Feste des Jahres (Regel 10) nach dem ersten Tag; sortieren kann die Oberfläche. */
  readonly fests: FestListItem[];
  /** Regel 20. */
  readonly categories: CategoryTotals;
}

export interface Report {
  readonly today: IsoDate;
  /** Gesamt über alle Jahre; `null` ohne Feste. */
  readonly total: PeriodSummary | null;
  /** Jahre absteigend. */
  readonly years: ReportYear[];
  /** Regel 18: Feste gleichen Namens aus mindestens zwei Jahren. */
  readonly comparisons: FestComparison<FestListItem>[];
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

function validate<T>(schema: z.ZodMiniType<T>, value: T): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

export function createUseCases(deps: Dependencies) {
  const { fests, shifts, entries, transaction, clock, ids, currentUser, logger, settings } = deps;

  const owner = () => currentUser.id();

  /** Geräte-Einstellungen melden ihre Änderungen nicht selbst; das übernehmen die Use Cases. */
  const settingsListeners = new Set<() => void>();
  const loadSettings = async (): Promise<DeviceSettings> =>
    parseSettings(await settings.load(owner()));
  const saveSettings = async (changes: Partial<DeviceSettings>): Promise<DeviceSettings> => {
    const updated = { ...(await loadSettings()), ...changes };
    await settings.save(owner(), updated);
    settingsListeners.forEach((listener) => {
      listener();
    });
    return updated;
  };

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

  /** Uhrzeiten aus dem Eintragen in die Schicht übernehmen (FA-BUC-13); `undefined` = unverändert. */
  const applyTimes = async (shift: Shift, times: ShiftTimes | null | undefined): Promise<Shift> => {
    if (times === undefined) return shift;
    const start = times?.start ?? null;
    const end = times?.end ?? null;
    if (shift.start === start && shift.end === end) return shift;
    const updated = validate(shiftSchema, touch(shift, { start, end }));
    await shifts.update(updated);
    return updated;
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

  /**
   * Manuelle Verteilung aus Anteilen je Tag (Regel 8): genau ein Anteil pro Tag der
   * Buchung, keiner negativ, zusammen exakt der Betrag.
   */
  const manualDistribution = (
    shares: readonly DayShare[],
    dayShifts: readonly Shift[],
    amount: Cent,
  ) => {
    const byDate = new Map(dayShifts.map((shift) => [shift.date, shift.id]));
    const dates = shares.map((share) => share.date);
    if (
      new Set(dates).size !== dates.length ||
      dates.length !== byDate.size ||
      !dates.every((date) => byDate.has(date))
    ) {
      throw new ValidationError([
        { path: 'shares', message: 'Gib für jeden Tag der Buchung genau einen Anteil an' },
      ]);
    }
    if (shares.some((share) => !Number.isSafeInteger(share.amount) || share.amount < 0)) {
      throw new ValidationError([{ path: 'shares', message: 'Anteile dürfen nicht negativ sein' }]);
    }
    if (sumCents(shares.map((share) => share.amount)) !== amount) {
      throw new ValidationError([
        { path: 'shares', message: 'Die Anteile müssen zusammen genau den Betrag ergeben' },
      ]);
    }
    return {
      kind: 'manual' as const,
      shares: shares.map((share) => ({
        shiftId: byDate.get(share.date) as Id,
        amount: share.amount,
      })),
    };
  };

  const requireShift = async (shiftId: Id): Promise<Shift> => {
    const shift = await shifts.get(owner(), shiftId);
    if (!shift) throw new NotFoundError('Tag', shiftId);
    return shift;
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
          hourly: null,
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

  const loadDetails = async (fest: Fest): Promise<FestDetails> =>
    (await loadWithRecords(fest)).details;

  const loadWithRecords = async (fest: Fest) => {
    const [festShifts, festEntries] = await Promise.all([
      shifts.listByFest(owner(), fest.id),
      entries.listByFest(owner(), fest.id),
    ]);
    return { details: buildDetails(fest, festShifts, festEntries), festShifts, festEntries };
  };

  const buildDetails = (fest: Fest, festShifts: Shift[], festEntries: Entry[]): FestDetails => {
    return {
      fest,
      year: festYear(fest, festShifts),
      figures: calculateFest(fest, festShifts, festEntries),
      days: dailyFigures(fest, festShifts, festEntries),
      festEntries: festEntries.filter((entry) => entry.shiftIds.length === 0),
      lastActivityAt: festEntries
        .map((entry) => entry.createdAt)
        .reduce((latest, at) => (at > latest ? at : latest), fest.createdAt),
      lastActivity: lastActivity(fest, festShifts, festEntries),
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
        const shift = await applyTimes(await ensureShift(fest.id, date), input.times);
        const entry = validate(entrySchema, {
          ...newRecord(),
          festId: fest.id,
          shiftIds: [shift.id],
          category: input.category ?? defaultDailyCategory(fest.payModel),
          amount: input.amount,
          certainty: input.certainty ?? 'confirmed',
          distribution: null,
          hourly: input.hourly ?? null,
          note: optional(input.note),
        });
        await entries.create(entry);
        return { shift, entry };
      });
    },

    /**
     * Sammelbuchung: ein Betrag für mehrere Tage, gleichmäßig oder manuell verteilt
     * (FA-BUC-04, Regel 8).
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
          distribution: input.shares
            ? manualDistribution(input.shares, dayShifts, input.amount)
            : { kind: 'even' as const },
          hourly: null,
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
        hourly: null,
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
      const entryShifts = (
        await Promise.all(entry.shiftIds.map((id) => shifts.get(owner(), id)))
      ).filter((shift): shift is Shift => shift !== undefined);
      const byId = new Map(entryShifts.map((shift) => [shift.id, shift]));
      const dates = entryShifts.map((shift) => shift.date).sort();
      const shares =
        entry.shiftIds.length > 1
          ? sharesOf(entry, byId)
              .map(({ shiftId, amount }) => ({ date: byId.get(shiftId)?.date as IsoDate, amount }))
              .sort((a, b) => a.date.localeCompare(b.date))
          : [];
      return { entry, fest, dates, shares };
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
        if (changes.times !== undefined) {
          const [shiftId, ...others] = shiftIds;
          if (shiftId === undefined || others.length > 0) {
            throw new ValidationError([
              {
                path: 'times',
                message: 'Uhrzeiten lassen sich nur bei Buchungen für einen Tag ändern',
              },
            ]);
          }
          await applyTimes(await requireShift(shiftId), changes.times);
        }
        const amount = changes.amount ?? entry.amount;
        let distribution = entry.distribution;
        if (changes.shares !== undefined) {
          if (entry.shiftIds.length < 2) {
            throw new ValidationError([
              { path: 'shares', message: 'Anteile gibt es nur bei Buchungen für mehrere Tage' },
            ]);
          }
          const entryShifts = await Promise.all(entry.shiftIds.map(requireShift));
          distribution =
            changes.shares === null
              ? { kind: 'even' }
              : manualDistribution(changes.shares, entryShifts, amount);
        } else if (distribution?.kind === 'manual' && amount !== entry.amount) {
          throw new ValidationError([
            {
              path: 'shares',
              message: 'Gib die Anteile neu an, wenn sich der Betrag ändert',
            },
          ]);
        }
        const updated = validate(
          entrySchema,
          touch(entry, {
            shiftIds,
            distribution,
            amount,
            category: changes.category ?? entry.category,
            certainty: changes.certainty ?? entry.certainty,
            hourly:
              changes.hourly !== undefined
                ? changes.hourly
                : amount === entry.amount
                  ? (entry.hourly ?? null)
                  : null,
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

    /** Tag mit Fest und Anzahl betroffener Buchungen, z. B. zum Bearbeiten (FA-SCH-08). */
    async getShift(shiftId: Id): Promise<ShiftDetails> {
      const shift = await requireShift(shiftId);
      const fest = await requireFest(shift.festId);
      const related = (await entries.listByFest(owner(), fest.id)).filter((entry) =>
        entry.shiftIds.includes(shift.id),
      );
      return {
        shift,
        fest,
        ownEntries: related.filter((entry) => entry.shiftIds.length === 1).length,
        sharedEntries: related.filter((entry) => entry.shiftIds.length > 1).length,
      };
    },

    /**
     * Tag bearbeiten: Uhrzeiten, Rolle, ausgefallen, Notiz, Datum (FA-SCH-04, -06, -07, -08).
     * Nicht übergebene Felder bleiben unverändert.
     */
    async updateShift(shiftId: Id, changes: UpdateShiftInput): Promise<Shift> {
      const shift = await requireShift(shiftId);
      return transaction.run(async () => {
        if (changes.date !== undefined && changes.date !== shift.date) {
          const other = await shifts.findByDate(owner(), shift.festId, changes.date);
          if (other) {
            throw new ValidationError([
              {
                path: 'date',
                message: 'An diesem Tag gibt es bei diesem Fest schon einen Eintrag',
              },
            ]);
          }
        }
        const pick = <K extends keyof UpdateShiftInput & keyof Shift>(key: K) =>
          (changes[key] === undefined ? shift[key] : changes[key]) as Shift[K];
        const updated = validate(
          shiftSchema,
          touch(shift, {
            date: pick('date'),
            start: pick('start'),
            end: pick('end'),
            role: pick('role'),
            roleNote: changes.roleNote === undefined ? shift.roleNote : optional(changes.roleNote),
            status: pick('status'),
            note: changes.note === undefined ? shift.note : optional(changes.note),
          }),
        );
        await shifts.update(updated);
        return updated;
      });
    },

    /**
     * Tag löschen (FA-SCH-08): Buchungen nur für diesen Tag werden mit gelöscht,
     * Sammelbuchungen gelten danach nur noch für die übrigen Tage und werden gleichmäßig
     * neu verteilt; bleibt ein Tag übrig, werden sie zur Tagesbuchung.
     */
    async deleteShift(shiftId: Id): Promise<void> {
      const shift = await requireShift(shiftId);
      await transaction.run(async () => {
        const deletedAt = toTimestamp(clock.now());
        for (const entry of await entries.listByFest(owner(), shift.festId)) {
          if (!entry.shiftIds.includes(shift.id)) continue;
          const remaining = entry.shiftIds.filter((id) => id !== shift.id);
          await entries.update(
            remaining.length === 0
              ? touch(entry, { deletedAt })
              : validate(
                  entrySchema,
                  touch(entry, {
                    shiftIds: remaining,
                    distribution: remaining.length > 1 ? { kind: 'even' } : null,
                  }),
                ),
          );
        }
        await shifts.update(touch(shift, { deletedAt }));
      });
      logger.info('Tag gelöscht', { shiftId: shift.id });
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
      const dismissed = (await loadSettings()).endSuggestionDismissed;
      return {
        current,
        otherRunning: running.filter((details) => details !== current).map((d) => d.fest),
        awaitingBackPayment: all.filter((fest) => fest.status === 'awaiting_back_payment').length,
        endSuggestion: current
          ? endSuggestion({
              status: current.fest.status,
              lastActivity: current.lastActivity,
              today: workdayOf(clock.now()),
              dismissed: dismissed[current.fest.id] ?? null,
            })
          : null,
      };
    },

    /**
     * „Läuft noch“ beim Vorschlag „Fest beenden“ (Regel 21): merkt die letzte Aktivität.
     * Einträge für Feste, die nicht mehr laufen, fallen dabei weg.
     */
    async dismissEndSuggestion(festId: Id): Promise<void> {
      const details = await loadDetails(await requireFest(festId));
      const running = new Set(
        (await fests.listByOwner(owner()))
          .filter((fest) => fest.status === 'running')
          .map((fest) => fest.id),
      );
      const kept = Object.entries((await loadSettings()).endSuggestionDismissed).filter(
        ([id]) => running.has(id as Id) && id !== festId,
      );
      await saveSettings({
        endSuggestionDismissed: Object.fromEntries([...kept, [festId, details.lastActivity]]),
      });
    },

    /** Hinweise zu einer Buchung für einen Tag, bevor sie gespeichert wird (Regel 22). */
    async checkEntry(input: CheckEntryInput): Promise<EntryHint[]> {
      const { details, festShifts, festEntries } = await loadWithRecords(
        await requireFest(input.festId),
      );
      return entryHints(details.fest, festShifts, festEntries, input);
    },

    /** Stammdaten für „Neues Fest mit diesen Angaben“ (Regel 23). */
    async getFestTemplate(festId: Id): Promise<FestTemplate> {
      return festTemplate(await requireFest(festId), yearOf(workdayOf(clock.now())));
    },

    /** Alle Feste mit Kennzahlen, Jahres- und Gesamtsummen (FA-AUS-03, FA-AUS-04). */
    async getOverview(): Promise<Overview> {
      const all = await fests.listByOwner(owner());
      const details = await Promise.all(all.map(loadDetails));
      const items = details
        .map(({ fest, year, figures, days }) => ({
          fest,
          year,
          figures,
          firstDate: days[0]?.date ?? null,
          lastDate: days.at(-1)?.date ?? null,
        }))
        .sort((a, b) => b.year - a.year || b.fest.createdAt.localeCompare(a.fest.createdAt));
      return { fests: items, ...summarizeYears(items) };
    },

    /** Startseite „Dein Jahr“ mit den wichtigsten Zahlen (FA-DSH-01 bis -12, Regeln 14–16). */
    async getDashboard(): Promise<Dashboard> {
      const today = workdayOf(clock.now());
      const year = yearOf(today);
      const loaded = await Promise.all((await fests.listByOwner(owner())).map(loadWithRecords));
      const all = loaded.map(({ details, festShifts, festEntries }) => ({
        ...details,
        dated: datedAmounts(details.fest, festShifts, festEntries),
      }));
      const inYear = all.filter((item) => item.year === year);
      const dated: DatedAmount[] = all.flatMap((item) => item.dated);
      const { years, total } = summarizeYears(all);
      const summary = years.find((y) => y.year === year);
      const workdays = inYear.reduce((sum, item) => sum + item.figures.workdays, 0);

      const days = inYear.flatMap((item) =>
        item.days
          .filter((day) => yearOf(day.date) === year)
          .map((day) => ({ ...day, fest: item.fest })),
      );
      const best = bestDay(days);
      const topFest = bestFest(
        inYear.map((item) => ({ ...item, firstDate: item.days[0]?.date ?? null })),
      );

      return {
        year,
        today,
        yearSummary: summary
          ? {
              ...summary,
              workdays,
              netPerDay: workdays > 0 ? divideCents(summary.net, workdays) : null,
            }
          : null,
        comparison: compareWithPreviousYear(dated, today),
        awaitingBackPayment: all
          .filter((item) => item.fest.status === 'awaiting_back_payment')
          .map((item) => item.fest),
        months: { current: monthlyNet(dated, year), previous: monthlyNet(dated, year - 1) },
        fests: inYear
          .map((item) => ({
            fest: item.fest,
            net: item.figures.net,
            hasEstimates: item.figures.hasEstimates,
            workdays: item.figures.workdays,
            firstDate: item.days[0]?.date ?? null,
            months: monthlyNet(item.dated, year),
          }))
          // Nach dem ersten Tag, wie die Monatsbalken von links nach rechts (FA-DSH-13).
          .sort(
            (a, b) => (a.firstDate ?? '9999').localeCompare(b.firstDate ?? '9999') || b.net - a.net,
          ),
        bestFest:
          topFest && topFest.figures.grossPerDay !== null
            ? { fest: topFest.fest, grossPerDay: topFest.figures.grossPerDay }
            : null,
        bestDay: best
          ? { fest: best.fest, date: best.date, income: best.income, estimated: best.hasEstimates }
          : null,
        weekdays: weekdayAverages(days),
        deductions: deductionsByCategory(inYear.flatMap((item) => item.dated)),
        withheldTax: sumCents(inYear.map((item) => item.figures.withheldTax)),
        total: all.length > 0 ? total : null,
      };
    },

    /** Auswertung: Jahre, Vorjahresvergleich, Kategorien, Feste im Vergleich (FA-AUS-06 bis -08). */
    async getReport(): Promise<Report> {
      const today = workdayOf(clock.now());
      const currentYear = yearOf(today);
      const loaded = await Promise.all((await fests.listByOwner(owner())).map(loadWithRecords));
      const all = loaded.map(({ details, festShifts, festEntries }) => ({
        item: {
          fest: details.fest,
          year: details.year,
          figures: details.figures,
          firstDate: details.days[0]?.date ?? null,
          lastDate: details.days.at(-1)?.date ?? null,
        } satisfies FestListItem,
        entries: festEntries,
        dated: datedAmounts(details.fest, festShifts, festEntries),
      }));
      const items = all.map(({ item }) => item);
      const { years, total } = summarizeYears(items);
      const dated = all.flatMap((loadedFest) => loadedFest.dated);
      const workdaysOf = (year: number) =>
        items.filter((item) => item.year === year).reduce((sum, i) => sum + i.figures.workdays, 0);

      const comparisonOf = (summary: YearSummary): ReportYear['comparison'] => {
        if (summary.year === currentYear) {
          const untilToday = compareWithPreviousYear(dated, today);
          return untilToday ? { kind: 'untilToday', ...untilToday } : null;
        }
        const previous = years.find((y) => y.year === summary.year - 1);
        if (!previous) return null;
        const figuresOf = (y: YearSummary) => ({
          net: y.net,
          gross: y.gross,
          workdays: workdaysOf(y.year),
        });
        return { kind: 'fullYear', ...compareFullYears(figuresOf(summary), figuresOf(previous)) };
      };

      return {
        today,
        total: items.length > 0 ? total : null,
        years: years.map((summary) => {
          const inYear = all.filter(({ item }) => item.year === summary.year);
          const workdays = workdaysOf(summary.year);
          return {
            ...summary,
            workdays,
            netPerDay: workdays > 0 ? divideCents(summary.net, workdays) : null,
            comparison: comparisonOf(summary),
            fests: inYear
              .map(({ item }) => item)
              .sort(
                (a, b) =>
                  (a.firstDate ?? '9999').localeCompare(b.firstDate ?? '9999') ||
                  a.fest.createdAt.localeCompare(b.fest.createdAt),
              ),
            categories: categoryTotals(inYear.flatMap((loadedFest) => loadedFest.entries)),
          };
        }),
        comparisons: festComparisons(items),
      };
    },

    /**
     * Vollständiges Backup aller eigenen Datensätze, auch gelöschter (FA-DAT-01).
     * Merkt sich den Zeitpunkt für die Anzeige (FA-APP-04).
     */
    async exportBackup(): Promise<Backup> {
      const [allFests, allShifts, allEntries] = await Promise.all([
        fests.listAll(owner()),
        shifts.listAll(owner()),
        entries.listAll(owner()),
      ]);
      const exportedAt = toTimestamp(clock.now());
      await saveSettings({ lastBackupAt: exportedAt });
      return {
        format: BACKUP_FORMAT,
        schemaVersion: SCHEMA_VERSION,
        exportedAt,
        fests: allFests,
        shifts: allShifts,
        entries: allEntries,
      };
    },

    /** Einstellungen dieses Geräts, mit Standardwerten ergänzt (FA-APP-03, FA-APP-04). */
    getSettings(): Promise<DeviceSettings> {
      return loadSettings();
    },

    async updateSettings(changes: SettingsChanges): Promise<DeviceSettings> {
      return saveSettings(changes);
    },

    /** Dauerhaften Speicher anfordern bzw. den Status abfragen (NFA-ZUV-03). */
    async ensurePersistentStorage(): Promise<StorageStatus> {
      const status = (await deps.storage?.request()) ?? 'unsupported';
      if (status === 'not_persisted') logger.warn('Speicher nicht dauerhaft');
      return status;
    },

    /**
     * Alle Buchungen als Zeilen für den CSV-Export (FA-DAT-04): Feste nach ihrem ersten
     * Tag, darin Tagesbuchungen nach Datum, Fest-Posten zuletzt.
     */
    async exportEntryRows(): Promise<EntryExportRow[]> {
      const loaded = await Promise.all((await fests.listByOwner(owner())).map(loadWithRecords));
      const firstDate = (item: (typeof loaded)[number]) => item.details.days[0]?.date ?? '9999';
      return loaded
        .sort(
          (a, b) =>
            firstDate(a).localeCompare(firstDate(b)) ||
            a.details.fest.createdAt.localeCompare(b.details.fest.createdAt),
        )
        .flatMap(({ details, festShifts, festEntries }) => {
          const dateOf = new Map(festShifts.map((shift) => [shift.id, shift.date]));
          return festEntries
            .map((entry) => ({
              fest: details.fest,
              year: details.year,
              entry,
              dates: entry.shiftIds
                .map((id) => dateOf.get(id))
                .filter((date): date is IsoDate => date !== undefined)
                .sort(),
            }))
            .sort(
              (a, b) =>
                (a.dates[0] ?? '9999').localeCompare(b.dates[0] ?? '9999') ||
                a.entry.createdAt.localeCompare(b.entry.createdAt),
            );
        });
    },

    /**
     * Daten aus der Zeit vor den Konten auf diesem Gerät (FA-KON-06): Anzahl Feste und
     * Buchungen des früheren lokalen Nutzers, wenn noch nicht entschieden wurde.
     * `null`, wenn es nichts zu übernehmen gibt.
     */
    async inspectLocalData(fromOwnerId: Id): Promise<{ fests: number; entries: number } | null> {
      if (fromOwnerId === owner()) return null;
      if ((await loadSettings()).localDataAdoption !== null) return null;
      const [oldFests, oldEntries] = await Promise.all([
        fests.listByOwner(fromOwnerId),
        entries.listAll(fromOwnerId),
      ]);
      if (oldFests.length === 0) return null;
      return {
        fests: oldFests.length,
        entries: oldEntries.filter((entry) => entry.deletedAt === null).length,
      };
    },

    /**
     * Übernimmt alle Datensätze des früheren lokalen Nutzers in das Konto, atomar
     * (FA-KON-06). IDs bleiben, `ownerId` wechselt, `rev` steigt, damit der Abgleich sie
     * als Änderung hochlädt.
     */
    async adoptLocalData(fromOwnerId: Id): Promise<void> {
      const to = owner();
      if (fromOwnerId === to) return;
      const now = toTimestamp(clock.now());
      const move = async <T extends BaseRecord>(repository: {
        listAll(ownerId: Id): Promise<T[]>;
        replaceAll(ownerId: Id, records: readonly T[]): Promise<void>;
      }) => {
        const moving = await repository.listAll(fromOwnerId);
        if (moving.length === 0) return 0;
        const existing = await repository.listAll(to);
        await repository.replaceAll(fromOwnerId, []);
        await repository.replaceAll(to, [
          ...existing,
          ...moving.map((record) => ({
            ...record,
            ownerId: to,
            rev: record.rev + 1,
            updatedAt: now,
          })),
        ]);
        return moving.length;
      };
      const moved = await transaction.run(async () => ({
        entries: await move(entries),
        shifts: await move(shifts),
        fests: await move(fests),
      }));
      await saveSettings({ localDataAdoption: 'adopted' });
      logger.info('Lokale Daten ins Konto übernommen', moved);
    },

    /** Lokale Daten bewusst nicht übernehmen; die App fragt dann nicht mehr. */
    async declineLocalData(): Promise<void> {
      await saveSettings({ localDataAdoption: 'declined' });
    },

    /**
     * Alle eigenen Daten löschen (FA-DAT-07). Die Oberfläche verlangt vorher die Eingabe
     * „LÖSCHEN“. Gelöscht wird weich (Soft Delete), damit der Abgleich die Löschung auf
     * Server und andere Geräte bringt (ADR 0011). Einstellungen des Geräts bleiben.
     */
    async deleteAllData(): Promise<void> {
      await transaction.run(async () => {
        const deletedAt = toTimestamp(clock.now());
        for (const repository of [entries, shifts, fests] as const) {
          for (const record of await repository.listAll(owner())) {
            if (record.deletedAt !== null) continue;
            await (repository as Repository<BaseRecord>).update(touch(record, { deletedAt }));
          }
        }
      });
      logger.info('Alle Daten gelöscht');
    },

    /**
     * Entfernt alle Daten und Einstellungen dieses Kontos endgültig von diesem Gerät,
     * nachdem das Konto auf dem Server gelöscht ist (FA-KON-07). Anders als
     * `deleteAllData` bleibt nichts zurück, was der Abgleich weitergeben könnte.
     */
    async removeLocalData(): Promise<void> {
      await transaction.run(async () => {
        for (const repository of [entries, shifts, fests] as const) {
          await repository.replaceAll(owner(), []);
        }
      });
      await settings.remove(owner());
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
      const now = toTimestamp(clock.now());
      /**
       * Damit das Backup beim Abgleich gewinnt (ADR 0011), bekommt jeder Datensatz eine
       * Revision über der bisher bekannten und den Zeitpunkt jetzt. Was es auf dem Gerät
       * gibt, aber nicht im Backup, wird weich gelöscht und verschwindet so auch auf dem
       * Server und den anderen Geräten.
       */
      const restore = async <T extends BaseRecord>(
        repository: Repository<T>,
        records: readonly T[],
      ) => {
        const existing = new Map(
          (await repository.listAll(ownerId)).map((record) => [record.id, record]),
        );
        const restored = records.map((record) => ({
          ...record,
          ownerId,
          rev: Math.max(record.rev, existing.get(record.id)?.rev ?? 0) + 1,
          updatedAt: now,
        }));
        const inBackup = new Set(records.map((record) => record.id));
        const removed = [...existing.values()]
          .filter((record) => !inBackup.has(record.id))
          .map((record) =>
            record.deletedAt === null
              ? { ...record, deletedAt: now, updatedAt: now, rev: record.rev + 1 }
              : record,
          );
        await repository.replaceAll(ownerId, [...restored, ...removed]);
      };
      await transaction.run(async () => {
        await restore(entries as Repository<Entry>, backup.entries);
        await restore(shifts as Repository<Shift>, backup.shifts);
        await restore(fests as Repository<Fest>, backup.fests);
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

    /** Meldet jede Änderung an Festen, Schichten, Buchungen oder Einstellungen (z. B. zum Neu-Laden der Ansicht). */
    subscribe(listener: () => void): () => void {
      const unsubscribers = [fests, shifts, entries].map((repository) =>
        repository.subscribe((change) => {
          if (change.ownerId === owner()) listener();
        }),
      );
      settingsListeners.add(listener);
      unsubscribers.push(() => {
        settingsListeners.delete(listener);
      });
      return () => {
        unsubscribers.forEach((unsubscribe) => {
          unsubscribe();
        });
      };
    },
  };
}

export type UseCases = ReturnType<typeof createUseCases>;
