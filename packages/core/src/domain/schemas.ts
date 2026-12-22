/**
 * Versionierte Zod-Schemas: der einzige Datenvertrag für Datenbank, Backup und später
 * die API (NFA-ERW-08). Die TypeScript-Typen stehen in model.ts; jedes Schema ist an
 * seinen Typ gebunden, damit beide nie auseinanderlaufen.
 */
import { z } from 'zod';
import { isValidManualDistribution } from './calc.ts';
import { MAX_HOURS } from './hours.ts';
import { MAX_INPUT_AMOUNT, type Cent } from './money.ts';
import {
  CATEGORIES,
  CERTAINTIES,
  FEST_KINDS,
  FEST_STATUSES,
  PAY_MODELS,
  SHIFT_ROLES,
  SHIFT_STATUSES,
  type Category,
  type Distribution,
  type Entry,
  type Fest,
  type HourlyPay,
  type Id,
  type Shift,
} from './model.ts';
import {
  isIsoDate,
  isLocalTime,
  isTimestamp,
  type IsoDate,
  type LocalTime,
  type Timestamp,
} from './time.ts';

/** Version des Datenformats. Jede Änderung braucht eine Migration (NFA-ZUV-04). */
export const SCHEMA_VERSION = 1;

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const idSchema = z.custom<Id>(
  (value) => typeof value === 'string' && UUID_V7.test(value),
  'Keine gültige UUIDv7',
);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Besitzer: die Nutzer-ID des Kontos (ADR 0011). Supabase vergibt UUIDv4, der frühere
 * lokale Nutzer hatte UUIDv7; beides ist gültig.
 */
export const ownerIdSchema = z.custom<Id>(
  (value) => typeof value === 'string' && UUID.test(value),
  'Keine gültige UUID',
);
export const isoDateSchema = z.custom<IsoDate>(isIsoDate, 'Kein gültiges Datum (JJJJ-MM-TT)');
export const localTimeSchema = z.custom<LocalTime>(isLocalTime, 'Keine gültige Uhrzeit (HH:MM)');
export const timestampSchema = z.custom<Timestamp>(isTimestamp, 'Kein gültiger Zeitstempel');
export const centSchema = z.custom<Cent>(
  (value) => typeof value === 'number' && Number.isSafeInteger(value),
  'Kein gültiger Cent-Betrag',
);
/** Positiver Betrag, wie er gebucht werden darf (FA-BUC-09). */
export const amountSchema = centSchema.refine(
  (value) => value > 0 && value <= MAX_INPUT_AMOUNT,
  'Betrag muss zwischen 0,01 € und 99.999,99 € liegen',
);

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => text(max).nullable();

const baseFields = {
  id: idSchema,
  ownerId: ownerIdSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  deletedAt: timestampSchema.nullable(),
  rev: z.number().int().min(1),
};

export const festSchema: z.ZodType<Fest> = z.object({
  ...baseFields,
  name: text(100),
  kind: z.enum(FEST_KINDS),
  status: z.enum(FEST_STATUSES),
  payModel: z.enum(PAY_MODELS),
  hourlyRate: amountSchema.nullable(),
  location: optionalText(100),
  organizer: optionalText(100),
  note: optionalText(1000),
});

export const shiftSchema: z.ZodType<Shift> = z
  .object({
    ...baseFields,
    festId: idSchema,
    date: isoDateSchema,
    start: localTimeSchema.nullable(),
    end: localTimeSchema.nullable(),
    role: z.enum(SHIFT_ROLES).nullable(),
    roleNote: optionalText(50),
    status: z.enum(SHIFT_STATUSES),
    note: optionalText(1000),
    revenue: centSchema.refine((v) => v >= 0).nullable(),
    commissionRateBp: z.number().int().min(0).max(10_000).nullable(),
  })
  .refine((shift) => (shift.start === null) === (shift.end === null), {
    error: 'Beginn und Ende sind entweder beide gesetzt oder beide leer',
    path: ['end'],
  })
  .refine((shift) => shift.start === null || shift.start !== shift.end, {
    error: 'Beginn und Ende dürfen nicht gleich sein',
    path: ['end'],
  });

const distributionSchema: z.ZodType<Distribution> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('even') }),
  z.object({
    kind: z.literal('manual'),
    shares: z.array(z.object({ shiftId: idSchema, amount: centSchema })).min(2),
  }),
]);

/** Rechnung nach Regel 17: ganze Sekunden bis MAX_HOURS, Stundenlohn wie ein Betrag. */
const hourlyPaySchema: z.ZodType<HourlyPay> = z.object({
  seconds: z
    .number()
    .int()
    .min(1)
    .max(MAX_HOURS * 3600),
  rate: amountSchema,
});

export const entrySchema: z.ZodType<Entry> = z
  .object({
    ...baseFields,
    festId: idSchema,
    shiftIds: z.array(idSchema).refine((ids) => new Set(ids).size === ids.length, {
      error: 'Eine Schicht darf nur einmal vorkommen',
    }),
    category: z.enum(CATEGORIES as [Category, ...Category[]]),
    amount: amountSchema,
    certainty: z.enum(CERTAINTIES),
    distribution: distributionSchema.nullable(),
    // Fehlt bei Datensätzen von vor Regel 17 in dieser Form (ältere Geräte, Backups).
    hourly: hourlyPaySchema.nullable().default(null),
    note: optionalText(1000),
  })
  .refine((entry) => entry.hourly === null || entry.shiftIds.length === 1, {
    error: 'Stunden × Lohn gibt es nur bei Buchungen für genau einen Tag',
    path: ['hourly'],
  })
  .refine((entry) => entry.shiftIds.length > 1 === (entry.distribution !== null), {
    error: 'Eine Verteilung gibt es genau bei Sammelbuchungen über mehrere Schichten',
    path: ['distribution'],
  })
  .refine((entry) => entry.distribution?.kind !== 'manual' || isValidManualDistribution(entry), {
    error: 'Manuelle Anteile müssen genau die Schichten abdecken und den Betrag ergeben',
    path: ['distribution'],
  });
