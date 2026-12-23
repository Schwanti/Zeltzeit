/**
 * Versionierte Zod-Schemas: der einzige Datenvertrag für Datenbank, Backup und später
 * die API (NFA-ERW-08). Die TypeScript-Typen stehen in model.ts; jedes Schema ist an
 * seinen Typ gebunden, damit beide nie auseinanderlaufen.
 */
import * as z from 'zod/mini';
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
export const amountSchema = centSchema.check(
  z.refine(
    (value) => value > 0 && value <= MAX_INPUT_AMOUNT,
    'Betrag muss zwischen 0,01 € und 99.999,99 € liegen',
  ),
);

/** Text ohne Leerzeichen am Rand, nicht leer. */
export const textSchema = (max: number) =>
  z.string().check(z.trim(), z.minLength(1), z.maxLength(max));
const optionalText = (max: number) => z.nullable(textSchema(max));
/** Ganze Zahl von `min` bis `max`. */
const integer = (min: number, max?: number) =>
  max === undefined ? z.int().check(z.minimum(min)) : z.int().check(z.minimum(min), z.maximum(max));

const baseFields = {
  id: idSchema,
  ownerId: ownerIdSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  deletedAt: z.nullable(timestampSchema),
  rev: integer(1),
};

export const festSchema: z.ZodMiniType<Fest> = z.object({
  ...baseFields,
  name: textSchema(100),
  kind: z.enum(FEST_KINDS),
  status: z.enum(FEST_STATUSES),
  payModel: z.enum(PAY_MODELS),
  hourlyRate: z.nullable(amountSchema),
  location: optionalText(100),
  organizer: optionalText(100),
  note: optionalText(1000),
});

export const shiftSchema: z.ZodMiniType<Shift> = z
  .object({
    ...baseFields,
    festId: idSchema,
    date: isoDateSchema,
    start: z.nullable(localTimeSchema),
    end: z.nullable(localTimeSchema),
    role: z.nullable(z.enum(SHIFT_ROLES)),
    roleNote: optionalText(50),
    status: z.enum(SHIFT_STATUSES),
    note: optionalText(1000),
    revenue: z.nullable(centSchema.check(z.refine((v) => v >= 0))),
    commissionRateBp: z.nullable(integer(0, 10_000)),
  })
  .check(
    z.refine((shift) => (shift.start === null) === (shift.end === null), {
      error: 'Beginn und Ende sind entweder beide gesetzt oder beide leer',
      path: ['end'],
    }),
  )
  .check(
    z.refine((shift) => shift.start === null || shift.start !== shift.end, {
      error: 'Beginn und Ende dürfen nicht gleich sein',
      path: ['end'],
    }),
  );

const distributionSchema: z.ZodMiniType<Distribution> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('even') }),
  z.object({
    kind: z.literal('manual'),
    shares: z.array(z.object({ shiftId: idSchema, amount: centSchema })).check(z.minLength(2)),
  }),
]);

/** Rechnung nach Regel 17: ganze Sekunden bis MAX_HOURS, Stundenlohn wie ein Betrag. */
const hourlyPaySchema: z.ZodMiniType<HourlyPay> = z.object({
  seconds: integer(1, MAX_HOURS * 3600),
  rate: amountSchema,
});

export const entrySchema: z.ZodMiniType<Entry> = z
  .object({
    ...baseFields,
    festId: idSchema,
    shiftIds: z.array(idSchema).check(
      z.refine((ids) => new Set(ids).size === ids.length, {
        error: 'Eine Schicht darf nur einmal vorkommen',
      }),
    ),
    category: z.enum(CATEGORIES as [Category, ...Category[]]),
    amount: amountSchema,
    certainty: z.enum(CERTAINTIES),
    distribution: z.nullable(distributionSchema),
    // Fehlt bei Datensätzen von vor Regel 17 in dieser Form (ältere Geräte, Backups).
    hourly: z._default(z.nullable(hourlyPaySchema), null),
    note: optionalText(1000),
  })
  .check(
    z.refine((entry) => entry.hourly === null || entry.shiftIds.length === 1, {
      error: 'Stunden × Lohn gibt es nur bei Buchungen für genau einen Tag',
      path: ['hourly'],
    }),
  )
  .check(
    z.refine((entry) => entry.shiftIds.length > 1 === (entry.distribution !== null), {
      error: 'Eine Verteilung gibt es genau bei Sammelbuchungen über mehrere Schichten',
      path: ['distribution'],
    }),
  )
  .check(
    z.refine((entry) => entry.distribution?.kind !== 'manual' || isValidManualDistribution(entry), {
      error: 'Manuelle Anteile müssen genau die Schichten abdecken und den Betrag ergeben',
      path: ['distribution'],
    }),
  );
