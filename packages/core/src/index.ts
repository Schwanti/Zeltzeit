/**
 * Öffentliche Schnittstelle von @zeltzeit/core.
 * Apps importieren ausschließlich über diesen Einstiegspunkt (ESLint-Regel, M0-04).
 */

export const APP_NAME = 'Zeltzeit';

export {
  MAX_INPUT_AMOUNT,
  ZERO_CENT,
  cent,
  divideCents,
  formatAmount,
  parseAmount,
  prorateHourly,
  subtractCents,
  sumCents,
  type AmountParseError,
  type AmountParseResult,
  type Cent,
  type FormatAmountOptions,
} from './domain/money.ts';
