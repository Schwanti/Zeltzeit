/**
 * Hilfen für das Betragsfeld. Eingegeben wird mit der Zahlentastatur des Handys
 * (`inputMode="decimal"`); geprüft wird beim Speichern mit `parseAmount` aus dem Core.
 */
import { hourlyAmount, parseAmount, parseHours, type Entry, type HourlyPay } from '@zeltzeit/core';

/** Entfernt alles außer Ziffern, Komma und Punkt (z. B. eingefügtes „€“ oder Leerzeichen). */
export function sanitizeAmountInput(value: string): string {
  return value.replace(/[^\d.,]/g, '');
}

/** Betrag in Cent als Text für das Eingabefeld, z. B. 48050 → „480,50“, 48000 → „480“. */
export function inputFromCents(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(euros) : `${String(euros)},${String(rest).padStart(2, '0')}`;
}

/** Stunden: Ziffern, Komma, Punkt und Doppelpunkt („6,5“ oder „6:30“, Regel 17). */
export function sanitizeHoursInput(value: string): string {
  return value.replace(/[^\d.,:]/g, '');
}

/** Ältere Notiz mit der Rechnung vorn, z. B. „6,5 Std. × 12,00 € · Abbau“ (Regel 17). */
const LEGACY_HOURLY_NOTE = /^(\d+(?:[,:]\d{1,2})?) Std\. × ([^·]+?€)(?: · ([\s\S]*))?$/;

/**
 * Rechnung Stunden × Lohn einer Buchung zum Bearbeiten (Regel 17) und die Notiz ohne sie.
 * Ältere Buchungen haben die Rechnung nur in der Notiz; sie wird übernommen, wenn sie
 * den Betrag ergibt. Sonst bleibt die Notiz unverändert und es gibt keine Rechnung.
 */
export function hourlyForEdit(entry: Pick<Entry, 'amount' | 'hourly' | 'note'>): {
  readonly hourly: HourlyPay | null;
  readonly note: string;
} {
  const note = entry.note ?? '';
  if (entry.hourly) return { hourly: entry.hourly, note };
  const match = LEGACY_HOURLY_NOTE.exec(note);
  if (!match) return { hourly: null, note };
  const hours = parseHours(match[1] ?? '');
  const rate = parseAmount(match[2] ?? '');
  if (!hours.ok || !rate.ok || hourlyAmount(rate.value, hours.seconds) !== entry.amount) {
    return { hourly: null, note };
  }
  return { hourly: { seconds: hours.seconds, rate: rate.value }, note: (match[3] ?? '').trim() };
}
