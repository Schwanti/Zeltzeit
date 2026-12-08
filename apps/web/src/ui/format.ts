/** Anzeige-Formate der Oberfläche (de-DE). Rechnen passiert nur im Core. */
import {
  formatAmount,
  type AmountParseError,
  type Cent,
  type HoursError,
  type IsoDate,
} from '@zeltzeit/core';
import { t, type MessageKey } from '../i18n/index.ts';

const WEEKDAY = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const DAY_MONTH = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });

/** Kurzes Datum mit Wochentag, z. B. „Fr 11.09.“. */
export function formatDay(date: IsoDate): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const local = new Date(year, month - 1, day);
  return `${WEEKDAY.format(local).replace('.', '')} ${DAY_MONTH.format(local)}`;
}

/** Betrag mit „≈“ für Schätzungen (NFA-DES-08). */
export function formatMoney(amount: Cent, estimated = false): string {
  return `${estimated ? '≈ ' : ''}${formatAmount(amount)}`;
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
