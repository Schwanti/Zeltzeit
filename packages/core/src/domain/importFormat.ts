/**
 * Einfaches Import-Format (FA-DAT-09): fachliche Daten ohne IDs, Besitzer oder Zeitstempel,
 * z. B. von einer KI aus Notizen erzeugt. Die App erzeugt beim Import alles Technische selbst.
 *
 * Anders als ein Backup (backup.ts) wird ein Import zu den vorhandenen Daten hinzugefügt.
 * Spezifikation mit Beispiel: docs/IMPORTFORMAT.md.
 */
import { z } from 'zod';
import {
  CATEGORIES,
  CERTAINTIES,
  FEST_KINDS,
  FEST_STATUSES,
  SELECTABLE_PAY_MODELS,
  type Category,
  type Certainty,
  type FestKind,
  type FestStatus,
  type PayModel,
} from './model.ts';
import { MAX_INPUT_AMOUNT, cent, parseAmount, type Cent } from './money.ts';
import { isoDateSchema } from './schemas.ts';
import type { IsoDate } from './time.ts';

/** Deutsche Fehlermeldungen von Zod, nur für diese Prüfung (keine globale Einstellung). */
export const GERMAN_ERRORS = z.locales.de().localeError;

export const IMPORT_FORMAT = 'zeltzeit-import';
export const IMPORT_VERSION = 1;

/** Betrag als Zahl in Euro (`37.5`) oder als Text wie in der App (`"37,50"`). */
const amountInput = z.union([z.number(), z.string()]).transform((value, context): Cent => {
  if (typeof value === 'string') {
    const parsed = parseAmount(value);
    if (parsed.ok) return parsed.value;
    context.addIssue({ code: 'custom', message: `Ungültiger Betrag „${value}“ (${parsed.error})` });
    return z.NEVER;
  }
  const cents = Math.round(value * 100);
  const valid =
    Number.isFinite(value) &&
    Math.abs(cents - value * 100) < 1e-6 &&
    cents > 0 &&
    cents <= MAX_INPUT_AMOUNT;
  if (!valid) {
    context.addIssue({
      code: 'custom',
      message: `Ungültiger Betrag ${String(value)}: positiv, höchstens 2 Nachkommastellen, bis 99999.99`,
    });
    return z.NEVER;
  }
  return cent(cents);
});

const category = z.enum(CATEGORIES as [Category, ...Category[]]);
const certainty = z.enum(CERTAINTIES);
const text = (max: number) => z.string().trim().min(1).max(max);

const dayInput = z.strictObject({
  date: isoDateSchema,
  amount: amountInput,
  category: category.optional(),
  certainty: certainty.optional(),
  note: text(1000).optional(),
});

const multiDayInput = z
  .strictObject({
    dates: z.array(isoDateSchema).min(2),
    amount: amountInput,
    category: category.optional(),
    certainty: certainty.optional(),
    note: text(1000).optional(),
  })
  .refine((entry) => new Set(entry.dates).size === entry.dates.length, {
    error: 'Jedes Datum darf nur einmal vorkommen',
    path: ['dates'],
  });

const postInput = z.strictObject({
  category,
  amount: amountInput,
  certainty: certainty.optional(),
  note: text(1000).optional(),
});

const festInput = z.strictObject({
  name: text(100),
  kind: z.enum(FEST_KINDS).default('folk_festival'),
  payModel: z.enum(SELECTABLE_PAY_MODELS).default('commission'),
  status: z.enum(FEST_STATUSES).default('closed'),
  location: text(100).optional(),
  organizer: text(100).optional(),
  note: text(1000).optional(),
  days: z.array(dayInput).default([]),
  multiDays: z.array(multiDayInput).default([]),
  posts: z.array(postInput).default([]),
});

const importSchema = z.strictObject({
  format: z.literal(IMPORT_FORMAT),
  version: z.literal(IMPORT_VERSION),
  fests: z.array(festInput).min(1),
});

/** Geprüfte Buchung aus einem Import; Kategorie fehlt = Standard des Festes. */
export interface ImportedEntry {
  readonly amount: Cent;
  readonly category: Category | undefined;
  readonly certainty: Certainty;
  readonly note: string | null;
}

export interface ImportedFest {
  readonly name: string;
  readonly kind: FestKind;
  readonly payModel: PayModel;
  readonly status: FestStatus;
  readonly location: string | null;
  readonly organizer: string | null;
  readonly note: string | null;
  readonly days: readonly (ImportedEntry & { readonly date: IsoDate })[];
  readonly multiDays: readonly (ImportedEntry & { readonly dates: readonly IsoDate[] })[];
  readonly posts: readonly (ImportedEntry & { readonly category: Category })[];
}

export class ImportError extends Error {
  constructor(readonly details: readonly string[]) {
    super(`Import ungültig: ${details.join('; ')}`);
    this.name = 'ImportError';
  }
}

const entry = (raw: {
  amount: Cent;
  category?: Category | undefined;
  certainty?: Certainty | undefined;
  note?: string | undefined;
}): ImportedEntry => ({
  amount: raw.amount,
  category: raw.category,
  certainty: raw.certainty ?? 'confirmed',
  note: raw.note ?? null,
});

/**
 * Prüft eine Import-Datei (bereits als JSON geparst) vollständig.
 * Wirft `ImportError` mit den ersten Fundstellen, z. B. „fests.2.days.0.amount: …“.
 */
export function parseImport(raw: unknown): ImportedFest[] {
  const result = importSchema.safeParse(raw, { error: GERMAN_ERRORS });
  if (!result.success) {
    throw new ImportError(
      result.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join('.') || '(Datei)'}: ${issue.message}`),
    );
  }
  return result.data.fests.map((fest) => ({
    name: fest.name,
    kind: fest.kind,
    payModel: fest.payModel,
    status: fest.status,
    location: fest.location ?? null,
    organizer: fest.organizer ?? null,
    note: fest.note ?? null,
    days: fest.days.map((day) => ({ ...entry(day), date: day.date })),
    multiDays: fest.multiDays.map((multi) => ({ ...entry(multi), dates: multi.dates })),
    posts: fest.posts.map((post) => ({ ...entry(post), category: post.category })),
  }));
}

/** Frühestes Datum eines importierten Festes, `undefined` ohne Tage. */
export function firstDateOf(fest: ImportedFest): IsoDate | undefined {
  return [...fest.days.map((d) => d.date), ...fest.multiDays.flatMap((m) => m.dates)].sort()[0];
}
