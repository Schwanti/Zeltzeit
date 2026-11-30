/**
 * Eingabe-Logik der Zahlentastatur (FA-BUC-09). Erlaubt nur, was ein gültiger Betrag
 * werden kann: höchstens 5 Stellen vor und 2 nach dem Komma. Die endgültige Prüfung
 * übernimmt `parseAmount` aus dem Core.
 */
export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'delete';

export const KEYPAD_LAYOUT: readonly KeypadKey[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  ',',
  '0',
  'delete',
];

const MAX_INTEGER_DIGITS = 5;
const MAX_DECIMALS = 2;

export function applyKey(input: string, key: KeypadKey): string {
  if (key === 'delete') return input.slice(0, -1);
  if (key === ',') return input.includes(',') ? input : `${input || '0'},`;

  const [integer = '', decimals] = input.split(',');
  if (decimals !== undefined) {
    return decimals.length < MAX_DECIMALS ? input + key : input;
  }
  if (integer === '0') return key;
  return integer.length < MAX_INTEGER_DIGITS ? input + key : input;
}

/** Ordnet Tasten der physischen Tastatur zu (Desktop, Bluetooth-Tastatur). */
export function keyFromKeyboard(key: string): KeypadKey | undefined {
  if (/^[0-9]$/.test(key)) return key as KeypadKey;
  if (key === ',' || key === '.') return ',';
  if (key === 'Backspace') return 'delete';
  return undefined;
}

/** Betrag in Cent als Eingabetext der Tastatur, z. B. 48050 → „480,50“, 48000 → „480“. */
export function inputFromCents(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(euros) : `${String(euros)},${String(rest).padStart(2, '0')}`;
}
