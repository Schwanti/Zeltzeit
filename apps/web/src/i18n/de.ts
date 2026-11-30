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

  'common.cancel': 'Abbrechen',
  'common.optional': '(optional)',
  'common.loading': 'Wird geladen …',
  'common.loadError': 'Die Daten konnten nicht geladen werden.',
  'common.none': '–',
  'common.hasEstimates': 'enthält Schätzungen',

  'festKind.folk_festival': 'Volksfest / Bierzelt',
  'festKind.cellar_festival': 'Kellerfest',
  'festKind.wedding': 'Hochzeit',
  'festKind.corporate_event': 'Firmenfeier',
  'festKind.christmas_market': 'Weihnachtsmarkt',
  'festKind.bar_service': 'Ausschank',
  'festKind.other': 'Sonstiges',

  'payModel.commission': 'Provision',
  'payModel.hourly': 'Stundenlohn',
  'payModel.flat': 'Pauschale',
  'payModel.mixed': 'Provision und Stundenlohn',

  'festStatus.running': 'Läuft',
  'festStatus.awaiting_back_payment': 'Nachzahlung offen',
  'festStatus.closed': 'Abgeschlossen',

  'amount.error.empty': 'Gib einen Betrag ein.',
  'amount.error.invalid_format': 'Gib einen Betrag wie 590 oder 590,50 ein.',
  'amount.error.too_many_decimals': 'Höchstens zwei Stellen nach dem Komma.',
  'amount.error.negative': 'Der Betrag muss positiv sein.',
  'amount.error.zero': 'Der Betrag muss größer als 0 sein.',
  'amount.error.too_large': 'Höchstens 99.999,99 €.',

  'figures.grossSoFar': 'Brutto bisher',
  'figures.grossPerDay': 'Ø Brutto/Tag',
  'figures.net': 'Netto',
  'figures.deductions': 'Abzüge',
  'figures.workdays.one': '1 Arbeitstag',
  'figures.workdays.other': '{count} Arbeitstage',

  'today.title': 'Heute',
  'today.empty': 'Gerade läuft kein Fest.',
  'today.emptyHint': 'Sobald du ein Fest anlegst, siehst du hier den Zwischenstand.',
  'today.newFest': 'Neues Fest anlegen',
  'today.since': 'Läuft seit {date}',
  'today.meta': '{since} · {workdays}',
  'today.recentDays': 'Letzte Tage',
  'today.noDays': 'Noch keine Tage eingetragen.',
  'today.otherRunning': 'Weitere laufende Feste',
  'today.awaiting.one': '1 Fest wartet auf die Nachzahlung',
  'today.awaiting.other': '{count} Feste warten auf die Nachzahlung',
  'today.editFest': 'Fest bearbeiten',

  'fests.title': 'Feste',
  'fests.empty': 'Noch keine Feste.',
  'fests.emptyHint': 'Hier erscheinen alle Feste, nach Jahren sortiert.',
  'fests.newFest': 'Neues Fest',
  'fests.meta': '{year} · {status}',

  'festForm.newTitle': 'Neues Fest',
  'festForm.editTitle': 'Fest bearbeiten',
  'festForm.name': 'Name',
  'festForm.kind': 'Art',
  'festForm.payModel': 'Vergütung',
  'festForm.hourlyRate': 'Stundensatz in €',
  'festForm.location': 'Ort',
  'festForm.organizer': 'Veranstalter',
  'festForm.note': 'Notiz',
  'festForm.create': 'Fest anlegen',
  'festForm.save': 'Speichern',
  'festForm.nameRequired': 'Gib einen Namen ein.',
  'festForm.saveError': 'Speichern hat nicht geklappt. Prüfe deine Eingaben.',
  'festForm.notFound': 'Dieses Fest gibt es nicht.',

  'reports.title': 'Auswertung',
  'reports.empty': 'Noch keine Daten.',
  'reports.emptyHint': 'Hier siehst du Jahressummen und den Vergleich deiner Feste.',

  'settings.title': 'Einstellungen',
  'settings.empty': 'Noch keine Einstellungen.',
  'settings.emptyHint': 'Hier stellst du Standardwerte, Darstellung und Datensicherung ein.',
} as const;

export type MessageKey = keyof typeof de;
