/** Anzeige-Formate der Oberfläche (de-DE). Rechnen passiert nur im Core. */
import {
  formatAmount,
  formatHours,
  type AmountParseError,
  type Cent,
  type HourlyPay,
  type HoursError,
  type IsoDate,
} from '@zeltzeit/core';
import { t, type MessageKey } from '../i18n/index.ts';

const WEEKDAY = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const DAY_MONTH = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });

/** Kurzes Datum mit Wochentag, z. B. „Fr 11.09.“; Wochentag und Datum trennt keine Zeile. */
export function formatDay(date: IsoDate): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const local = new Date(year, month - 1, day);
  return `${WEEKDAY.format(local).replace('.', '')}\u00a0${DAY_MONTH.format(local)}`;
}

/**
 * Zeitraum aus erstem und letztem Tag, z. B. „Fr 11.09. – So 13.09.“; ein Tag allein ohne
 * Strich, ohne Tage `null`.
 */
export function formatDateRange(first: IsoDate | null, last: IsoDate | null): string | null {
  if (first === null || last === null) return null;
  return first === last ? formatDay(first) : `${formatDay(first)} \u2013 ${formatDay(last)}`;
}

/** Betrag mit „≈“ für Schätzungen (NFA-DES-08). */
export function formatMoney(amount: Cent, estimated = false): string {
  return `${estimated ? '≈\u00a0' : ''}${formatAmount(amount)}`;
}

/** Rechnung Stunden × Lohn, z. B. „6,5 Std. × 12,00 €“ (Regel 17). */
export function formatHourly(hourly: HourlyPay): string {
  return t('entry.hoursNote', {
    hours: formatHours(hourly.seconds),
    rate: formatMoney(hourly.rate),
  });
}

/** Differenz mit Vorzeichen, z. B. „+963,00 €“ oder „−12,00 €“. */
export function formatDifference(amount: Cent): string {
  return formatAmount(amount, { signDisplay: 'exceptZero' });
}

const PERCENT = new Intl.NumberFormat('de-DE', { signDisplay: 'exceptZero' });

/** Ganze Prozent mit Vorzeichen, z. B. „+18 %“ (Wert kommt gerundet aus dem Core). */
export function formatPercent(percent: number): string {
  return `${PERCENT.format(percent).replace('-', '\u2212')}\u00a0%`;
}

const AMOUNT_ERROR_KEYS: Record<AmountParseError, MessageKey> = {
  empty: 'amount.error.empty',
  invalid_format: 'amount.error.invalid_format',
  too_many_decimals: 'amount.error.too_many_decimals',
  negative: 'amount.error.negative',
  zero: 'amount.error.zero',
  too_large: 'amount.error.too_large',
};

const HOURS_ERROR_KEYS: Record<HoursError, MessageKey> = {
  empty: 'hours.error.empty',
  invalid_format: 'hours.error.invalid_format',
  too_many_decimals: 'hours.error.too_many_decimals',
  zero: 'hours.error.zero',
  too_large: 'hours.error.too_large',
};

/** Verständliche Meldung zu einer ungültigen Stundenzahl (NFA-BED-05, Regel 17). */
export function hoursErrorText(error: HoursError): string {
  return t(HOURS_ERROR_KEYS[error]);
}

/** Verständliche Meldung zu einem Eingabefehler bei Beträgen (NFA-BED-05). */
export function amountErrorText(error: AmountParseError): string {
  return t(AMOUNT_ERROR_KEYS[error]);
}
