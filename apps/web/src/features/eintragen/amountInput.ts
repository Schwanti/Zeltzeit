/**
 * Hilfen für das Betragsfeld. Eingegeben wird mit der Zahlentastatur des Handys
 * (`inputMode="decimal"`); geprüft wird beim Speichern mit `parseAmount` aus dem Core.
 */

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
