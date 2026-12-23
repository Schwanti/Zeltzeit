/**
 * Kontaktdaten für Impressum und Datenschutzerklärung (FA-APP-08). Einzige Stelle, an der
 * sie stehen; der Build setzt sie in `impressum.html` und `datenschutz.html` ein.
 *
 * Achtung: Repository und Seiten sind öffentlich. Solange ein Wert in eckigen Klammern
 * steht, schlägt `npm run legal` in der CI fehl, damit keine Platzhalter online gehen.
 */
export interface LegalContact {
  readonly name: string;
  readonly street: string;
  readonly city: string;
  readonly email: string;
  /** Stand der Datenschutzerklärung; bei jeder inhaltlichen Änderung anpassen. */
  readonly updated: string;
}

export const LEGAL_CONTACT: LegalContact = {
  name: '[Vor- und Nachname]',
  street: '[Straße und Hausnummer]',
  city: '[PLZ und Ort]',
  email: '[E-Mail-Adresse]',
  updated: '23.12.2026',
};

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Ersetzt `{{name}}`, `{{street}}` usw.; unbekannte Namen brechen den Build ab. */
export function insertContact(html: string, contact: LegalContact = LEGAL_CONTACT): string {
  return html.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    if (!Object.hasOwn(contact, key)) throw new Error(`Unbekannte Kontaktangabe: ${key}`);
    return escapeHtml(contact[key as keyof LegalContact]);
  });
}

/** Angaben, die noch fehlen: leer oder Platzhalter in eckigen Klammern. */
export function missingContact(contact: LegalContact = LEGAL_CONTACT): string[] {
  return Object.entries(contact)
    .filter(([, value]: [string, string]) => value.trim() === '' || value.includes('['))
    .map(([key]) => key);
}
