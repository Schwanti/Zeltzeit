/**
 * Regel 17 (Konzept, Abschnitt 5; FA-BUC-10): Betrag aus Stunden × Stundenlohn.
 *
 * Stunden werden in ganzen Sekunden gerechnet. So sind „6,33“ (Hundertstel-Stunden,
 * je 36 s) und „6:20“ (Minuten) beide exakt darstellbar; gerundet wird nur einmal,
 * bei der Multiplikation mit dem Satz, kaufmännisch auf ganze Cent.
 */
import { cent, type Cent } from './money.ts';

/** Obergrenze je Eingabe, z. B. viele Tage zusammen. */
export const MAX_HOURS = 999;

const SECONDS_PER_HOUR = 3600;

export type HoursError = 'empty' | 'invalid_format' | 'too_many_decimals' | 'zero' | 'too_large';

export type HoursParseResult =
  | { readonly ok: true; readonly seconds: number }
  | { readonly ok: false; readonly error: HoursError };

const fail = (error: HoursError): HoursParseResult => ({ ok: false, error });

/**
 * Liest eine Stundenzahl: „6“, „6,5“, „6.5“ oder „6:30“. Ein angehängtes „h“ und
 * Leerzeichen werden ignoriert. Höchstens zwei Nachkommastellen, nur positive Werte.
 */
export function parseHours(input: string): HoursParseResult {
  const text = input.replace(/\s/g, '').replace(/h$/i, '');
  if (text === '') return fail('empty');

  let seconds: number;
  const clock = /^(\d{1,3}):(\d{2})$/.exec(text);
  if (clock) {
    const minutes = Number(clock[2]);
    if (minutes > 59) return fail('invalid_format');
    seconds = Number(clock[1]) * SECONDS_PER_HOUR + minutes * 60;
  } else {
    const decimal = /^(\d+)(?:[.,](\d+))?$/.exec(text);
    if (!decimal) return fail('invalid_format');
    const fraction = decimal[2] ?? '';
    if (fraction.length > 2) return fail('too_many_decimals');
    const whole = Number(decimal[1]);
    if (whole > MAX_HOURS) return fail('too_large');
    // Hundertstel-Stunden × 36 s
    seconds = whole * SECONDS_PER_HOUR + Number(fraction.padEnd(2, '0')) * 36;
  }
  if (seconds === 0) return fail('zero');
  if (seconds > MAX_HOURS * SECONDS_PER_HOUR) return fail('too_large');
  return { ok: true, seconds };
}

/** Betrag = Satz pro Stunde × Dauer, kaufmännisch auf ganze Cent gerundet. */
export function hourlyAmount(ratePerHour: Cent, seconds: number): Cent {
  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new RangeError(`Sekunden müssen eine nicht-negative Ganzzahl sein: ${String(seconds)}`);
  }
  const product = ratePerHour * seconds;
  if (!Number.isSafeInteger(product)) throw new RangeError('Zwischenergebnis zu groß');
  const quotient = Math.trunc(product / SECONDS_PER_HOUR);
  const remainder = product - quotient * SECONDS_PER_HOUR;
  return cent(remainder * 2 >= SECONDS_PER_HOUR ? quotient + 1 : quotient);
}

/** Stunden zur Anzeige mit Komma und höchstens zwei Nachkommastellen, z. B. „6,5“. */
export function formatHours(seconds: number): string {
  const hundredths = Math.round(seconds / 36);
  const whole = Math.trunc(hundredths / 100);
  const rest = String(hundredths % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return rest === '' ? String(whole) : `${String(whole)},${rest}`;
}
