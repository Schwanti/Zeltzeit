/** Anzeige-Formate der Oberfläche (de-DE). Rechnen passiert nur im Core. */
import { formatAmount, type AmountParseError, type Cent, type IsoDate } from '@zeltzeit/core';
import { t, type MessageKey } from '../i18n/index.ts';

const WEEKDAY = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });

/** Kurzes Datum mit Wochentag, z. B. „Fr 11.09.“. */
export function formatDay(date: IsoDate): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAY.format(new Date(year, month - 1, day)).replace('.', '');
  return `${weekday} ${date.slice(8, 10)}.${date.slice(5, 7)}.`;
}

/** Betrag mit „≈“ für Schätzungen (NFA-DES-08). */
export function formatMoney(amount: Cent, estimated = false): string {
  return `${estimated ? '≈ ' : ''}${formatAmount(amount)}`;
}

const AMOUNT_ERROR_KEYS: Record<AmountParseError, MessageKey> = {
  empty: 'amount.error.empty',
  invalid_format: 'amount.error.invalid_format',
  too_many_decimals: 'amount.error.too_many_decimals',
  negative: 'amount.error.negative',
  zero: 'amount.error.zero',
  too_large: 'amount.error.too_large',
};

/** Verständliche Meldung zu einem Eingabefehler bei Beträgen (NFA-BED-05). */
export function amountErrorText(error: AmountParseError): string {
  return t(AMOUNT_ERROR_KEYS[error]);
}
