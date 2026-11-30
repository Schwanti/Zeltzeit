/**
 * Sprachkatalog Deutsch (NFA-ERW-10, RB-06). Alle Texte der Oberfläche stehen hier.
 *
 * Regeln für Texte (NFA-DES-06, NFA-BED-06): sachlich und kurz, Anrede „du“,
 * keine Ausrufezeichen, keine Marketing-Floskeln, Fachsprache der Bedienungen.
 * Platzhalter in geschweiften Klammern, z. B. `{name}`.
 */
export const de = {
  'app.name': 'Zeltzeit',
  'app.startError':
    'Zeltzeit konnte nicht starten, weil der Browser keinen lokalen Speicher erlaubt. Prüfe, ob du im privaten Modus bist.',

  'nav.label': 'Hauptnavigation',
  'nav.today': 'Heute',
  'nav.fests': 'Feste',
  'nav.reports': 'Auswertung',
  'nav.settings': 'Einstellungen',

  'today.title': 'Heute',
  'today.empty': 'Gerade läuft kein Fest.',
  'today.emptyHint': 'Sobald du ein Fest anlegst, siehst du hier den Zwischenstand.',

  'fests.title': 'Feste',
  'fests.empty': 'Noch keine Feste.',
  'fests.emptyHint': 'Hier erscheinen alle Feste, nach Jahren sortiert.',

  'reports.title': 'Auswertung',
  'reports.empty': 'Noch keine Daten.',
  'reports.emptyHint': 'Hier siehst du Jahressummen und den Vergleich deiner Feste.',

  'settings.title': 'Einstellungen',
  'settings.empty': 'Noch keine Einstellungen.',
  'settings.emptyHint': 'Hier stellst du Standardwerte, Darstellung und Datensicherung ein.',
} as const;

export type MessageKey = keyof typeof de;
