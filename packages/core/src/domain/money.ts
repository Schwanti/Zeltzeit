/**
 * Geldbeträge in ganzen Cent (ADR 0002, NFA-ZUV-01).
 *
 * Alle Beträge werden ausschließlich als ganze Cent gespeichert und berechnet.
 * Umgerechnet wird nur an zwei Stellen: bei der Eingabe (`parseAmount`)
 * und bei der Anzeige (`formatAmount`).
 */

declare const centBrand: unique symbol;

/** Betrag in ganzen Cent. Nur über `cent()` oder die Funktionen dieses Moduls erzeugen. */
export type Cent = number & { readonly [centBrand]: true };

/** Größter Betrag, der eingegeben werden darf: 99.999,99 € (FA-BUC-09). */
export const MAX_INPUT_AMOUNT = 9_999_999 as Cent;

/** Erzeugt einen Cent-Betrag. Wirft, wenn der Wert keine sichere Ganzzahl ist. */
export function cent(value: number): Cent {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Kein gültiger Cent-Betrag: ${String(value)}`);
  }
  // -0 vermeiden, damit Vergleiche und Formatierung eindeutig bleiben.
  return (value === 0 ? 0 : value) as Cent;
}

export const ZERO_CENT = cent(0);

/** Summe beliebig vieler Beträge. */
export function sumCents(values: Iterable<Cent>): Cent {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return cent(total);
}

/** Differenz a \u2212 b. */
export function subtractCents(a: Cent, b: Cent): Cent {
  return cent(a - b);
}

/**
 * Ganzzahlige Division mit kaufmännischer Rundung (bei ,5 vom Nullpunkt weg).
 * Arbeitet nur mit Ganzzahlen, damit keine Gleitkommafehler entstehen.
 */
function divideRoundHalfAwayFromZero(numerator: number, denominator: number): number {
  // Der Divisor wird von den aufrufenden Funktionen geprüft.
  if (!Number.isSafeInteger(numerator)) {
    throw new RangeError('Zwischenergebnis ist keine sichere Ganzzahl');
  }
  const quotient = Math.trunc(numerator / denominator);
  const remainder = numerator - quotient * denominator;
  if (Math.abs(remainder) * 2 >= denominator) {
    return quotient + Math.sign(numerator);
  }
  return quotient;
}

/**
 * Teilt einen Betrag durch eine Anzahl und rundet kaufmännisch auf ganze Cent,
 * z. B. für Durchschnitte pro Tag.
 */
export function divideCents(amount: Cent, divisor: number): Cent {
  if (!Number.isInteger(divisor) || divisor <= 0) {
    throw new RangeError(`Divisor muss eine positive Ganzzahl sein: ${String(divisor)}`);
  }
  return cent(divideRoundHalfAwayFromZero(amount, divisor));
}

/**
 * Anteiliger Betrag für eine Dauer: Satz pro Stunde × Minuten / 60,
 * kaufmännisch auf ganze Cent gerundet (Konzept, Abschnitt 5; Soll bei Stundenlohn).
 * Beispiel: 15,00 €/h für 285 Minuten (4,75 h) ergibt 71,25 €.
 */
export function prorateHourly(ratePerHour: Cent, minutes: number): Cent {
  if (!Number.isSafeInteger(minutes) || minutes < 0) {
    throw new RangeError(`Minuten müssen eine nicht-negative Ganzzahl sein: ${String(minutes)}`);
  }
  return cent(divideRoundHalfAwayFromZero(ratePerHour * minutes, 60));
}

// ---------------------------------------------------------------------------
// Anzeige
// ---------------------------------------------------------------------------

export interface FormatAmountOptions {
  /** Sprache für die Formatierung, Standard `de-DE` (NFA-ERW-10). */
  readonly locale?: string;
  /** Währung, Standard `EUR` (NFA-ERW-15). */
  readonly currency?: string;
  /** `always` zeigt auch bei positiven Beträgen ein Vorzeichen (z. B. Differenzen). */
  readonly signDisplay?: 'auto' | 'always' | 'exceptZero';
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(locale: string, currency: string, signDisplay: string): Intl.NumberFormat {
  const key = `${locale}|${currency}|${signDisplay}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      signDisplay: signDisplay as Intl.NumberFormatOptions['signDisplay'],
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

/** Typografisches Minus statt Bindestrich (NFA-DES-08). */
const MINUS_SIGN = '\u2212';

/**
 * Formatiert einen Betrag für die Anzeige, z. B. `1.234,56 €` oder `\u22125,00 €`.
 */
export function formatAmount(amount: Cent, options: FormatAmountOptions = {}): string {
  const { locale = 'de-DE', currency = 'EUR', signDisplay = 'auto' } = options;
  return getFormatter(locale, currency, signDisplay)
    .format(amount / 100)
    .replace('-', MINUS_SIGN);
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

export type AmountParseError =
  'empty' | 'invalid_format' | 'too_many_decimals' | 'negative' | 'zero' | 'too_large';

export type AmountParseResult =
  | { readonly ok: true; readonly value: Cent }
  | { readonly ok: false; readonly error: AmountParseError };

const fail = (error: AmountParseError): AmountParseResult => ({ ok: false, error });

const ONLY_DIGITS = /^\d*$/;
/** Ganzzahlteil mit Tausenderpunkten in Dreiergruppen, z. B. 1.234.567 */
const GROUPED_DIGITS = /^\d{1,3}(\.\d{3})+$/;

/** Zerlegt den bereinigten Text in Ganzzahl- und Nachkommateil. */
function splitDecimal(text: string): { integerPart: string; decimalPart: string } | undefined {
  const comma = text.indexOf(',');
  if (comma !== text.lastIndexOf(',')) return undefined;
  if (comma >= 0) {
    return { integerPart: text.slice(0, comma), decimalPart: text.slice(comma + 1) };
  }
  // Ohne Komma: ein einzelner Punkt mit 1–2 Ziffern danach ist ein Dezimalpunkt („12.5“).
  const dot = text.indexOf('.');
  const digitsAfterDot = text.length - dot - 1;
  if (dot >= 0 && dot === text.lastIndexOf('.') && digitsAfterDot >= 1 && digitsAfterDot <= 2) {
    return { integerPart: text.slice(0, dot), decimalPart: text.slice(dot + 1) };
  }
  return { integerPart: text, decimalPart: '' };
}

/**
 * Liest einen vom Nutzer eingegebenen Betrag (FA-BUC-09).
 *
 * Regeln:
 * - Dezimaltrennzeichen ist das Komma, höchstens zwei Nachkommastellen.
 * - Punkte im Ganzzahlteil sind Tausendertrennzeichen und müssen Dreiergruppen bilden („1.234,56“).
 * - Ohne Komma gilt ein einzelner Punkt mit ein oder zwei Ziffern danach als Dezimaltrennzeichen
 *   („12.5“ = 12,50 €), weil manche Handy-Tastaturen nur einen Punkt anbieten.
 * - Leerzeichen und ein Euro-Zeichen am Anfang oder Ende werden ignoriert.
 * - Nur positive Beträge bis 99.999,99 €.
 */
export function parseAmount(input: string): AmountParseResult {
  const text = input.replace(/[\s\u00A0\u202F]/g, '').replace(/^€|€$/g, '');

  if (text === '') return fail('empty');
  if (text.startsWith('-') || text.startsWith(MINUS_SIGN)) return fail('negative');

  const parts = splitDecimal(text);
  if (!parts) return fail('invalid_format');
  const { integerPart, decimalPart } = parts;

  const integerValid = ONLY_DIGITS.test(integerPart) || GROUPED_DIGITS.test(integerPart);
  if (!integerValid || !ONLY_DIGITS.test(decimalPart)) return fail('invalid_format');
  if (integerPart === '' && decimalPart === '') return fail('invalid_format');
  if (decimalPart.length > 2) return fail('too_many_decimals');

  const integerDigits = integerPart.replaceAll('.', '').replace(/^0+(?=\d)/, '');
  // Höchstens 5 Stellen vor dem Komma: das ergibt genau die Obergrenze 99.999,99 € (MAX_INPUT_AMOUNT).
  if (integerDigits.length > 5) return fail('too_large');

  const value = Number(integerDigits || '0') * 100 + Number(decimalPart.padEnd(2, '0'));

  if (value === 0) return fail('zero');
  return { ok: true, value: cent(value) };
}
