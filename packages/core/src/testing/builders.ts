/**
 * Builder für lesbare Tests mit fiktiven Daten (TESTKONZEPT.md, Abschnitt 8.1; ADR 0007).
 *
 *   const { fest, shifts, entries } = aFest({ name: 'Volksfest Musterstadt' })
 *     .day('2026-09-11', 303)
 *     .festEntry('back_payment', 150.25)
 *     .build();
 */
import { calculateFest, type FestFigures } from '../domain/calc.ts';
import {
  defaultDailyCategory,
  type BaseRecord,
  type Category,
  type Certainty,
  type Distribution,
  type Entry,
  type Fest,
  type Id,
  type Shift,
  type ShiftStatus,
} from '../domain/model.ts';
import { cent, type Cent } from '../domain/money.ts';
import { isoDate, localTime, type Timestamp } from '../domain/time.ts';

export const TEST_OWNER_ID = '01900000-0000-7000-8000-000000000001' as Id;
export const TEST_TIMESTAMP = '2026-01-01T12:00:00.000Z' as Timestamp;

let sequence = 0x100;

/** Fortlaufende, gültige UUIDv7 für Tests. */
export function testId(): Id {
  sequence += 1;
  return `01900000-0000-7000-8000-${sequence.toString(16).padStart(12, '0')}` as Id;
}

/** Euro-Betrag aus Tests in Cent (nur für Testdaten, ADR 0002). */
export function euro(amount: number): Cent {
  return cent(Math.round(amount * 100));
}

export function baseRecord(overrides: Partial<BaseRecord> = {}): BaseRecord {
  return {
    id: testId(),
    ownerId: TEST_OWNER_ID,
    createdAt: TEST_TIMESTAMP,
    updatedAt: TEST_TIMESTAMP,
    deletedAt: null,
    rev: 1,
    ...overrides,
  };
}

export interface ShiftOptions {
  readonly start?: string;
  readonly end?: string;
  readonly status?: ShiftStatus;
}

export interface EntryOptions {
  readonly certainty?: Certainty;
  readonly note?: string;
}

export interface DayOptions extends ShiftOptions, EntryOptions {
  readonly category?: Category;
}

export class FestBuilder {
  private readonly fest: Fest;
  private readonly shifts: Shift[] = [];
  private readonly entries: Entry[] = [];

  constructor(overrides: Partial<Fest> = {}) {
    this.fest = {
      ...baseRecord(),
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
      status: 'running',
      payModel: 'commission',
      hourlyRate: null,
      location: null,
      organizer: null,
      note: null,
      ...overrides,
    };
  }

  /** Legt eine Schicht an oder liefert die vorhandene für das Datum. */
  shift(date: string, options: ShiftOptions = {}): this {
    this.shiftFor(date, options);
    return this;
  }

  /** Tagesbetrag: Schicht plus eine Buchung (Standard-Kategorie aus dem Vergütungsmodell). */
  day(date: string, amount: number, options: DayOptions = {}): this {
    const category = options.category ?? defaultDailyCategory(this.fest.payModel);
    return this.shiftEntry(date, category, amount, options);
  }

  shiftEntry(date: string, category: Category, amount: number, options: DayOptions = {}): this {
    const shift = this.shiftFor(date, options);
    this.addEntry([shift.id], category, amount, options, null);
    return this;
  }

  festEntry(category: Category, amount: number, options: EntryOptions = {}): this {
    this.addEntry([], category, amount, options, null);
    return this;
  }

  /** Sammelbuchung über mehrere Tage, optional mit manuellen Anteilen in Euro. */
  multiEntry(
    dates: readonly string[],
    category: Category,
    amount: number,
    options: EntryOptions & { readonly shares?: readonly number[] } = {},
  ): this {
    const shiftIds = dates.map((date) => this.shiftFor(date).id);
    const distribution: Distribution = options.shares
      ? {
          kind: 'manual',
          shares: shiftIds.map((shiftId, index) => ({
            shiftId,
            amount: euro(options.shares?.[index] ?? 0),
          })),
        }
      : { kind: 'even' };
    this.addEntry(shiftIds, category, amount, options, distribution);
    return this;
  }

  build(): { fest: Fest; shifts: Shift[]; entries: Entry[] } {
    return { fest: this.fest, shifts: [...this.shifts], entries: [...this.entries] };
  }

  figures(): FestFigures {
    return calculateFest(this.fest, this.shifts, this.entries);
  }

  private shiftFor(date: string, options: ShiftOptions = {}): Shift {
    const existing = this.shifts.find((shift) => shift.date === date);
    if (existing) return existing;
    const shift: Shift = {
      ...baseRecord(),
      festId: this.fest.id,
      date: isoDate(date),
      start: options.start === undefined ? null : localTime(options.start),
      end: options.end === undefined ? null : localTime(options.end),
      role: null,
      roleNote: null,
      status: options.status ?? 'worked',
      note: null,
      revenue: null,
      commissionRateBp: null,
    };
    this.shifts.push(shift);
    return shift;
  }

  private addEntry(
    shiftIds: Id[],
    category: Category,
    amount: number,
    options: EntryOptions,
    distribution: Distribution | null,
  ): void {
    this.entries.push({
      ...baseRecord(),
      festId: this.fest.id,
      shiftIds,
      category,
      amount: euro(amount),
      certainty: options.certainty ?? 'confirmed',
      distribution,
      hourly: null,
      note: options.note ?? null,
    });
  }
}

export function aFest(overrides: Partial<Fest> = {}): FestBuilder {
  return new FestBuilder(overrides);
}
