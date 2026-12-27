/**
 * Kontaktdaten für Impressum und Datenschutzerklärung (FA-APP-08). Einzige Stelle, an der
 * sie stehen; der Build setzt sie in `impressum.html` und `datenschutz.html` ein.
 *
 * Achtung: Repository und Seiten sind öffentlich. Werte in eckigen Klammern sind
 * Platzhalter, erlaubt nur für den Test im kleinen Kreis; `npm run legal` warnt in der CI,
 * solange welche übrig sind.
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
  updated: '27.12.2026',
};

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const isMissing = (value: string) => value.trim() === '' || value.includes('[');

/** Adresse als Link; ein Platzhalter bleibt Text, sonst führte der Link ins Leere. */
function emailLink({ email }: LegalContact): string {
  const text = escapeHtml(email);
  return isMissing(email) ? text : `<a href="mailto:${text}">${text}</a>`;
}

/**
 * Ersetzt `{{name}}`, `{{street}}` usw. und `{{emailLink}}`; unbekannte Namen brechen den
 * Build ab.
 */
export function insertContact(html: string, contact: LegalContact = LEGAL_CONTACT): string {
  return html.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    if (key === 'emailLink') return emailLink(contact);
    if (!Object.hasOwn(contact, key)) throw new Error(`Unbekannte Kontaktangabe: ${key}`);
    return escapeHtml(contact[key as keyof LegalContact]);
  });
}

/** Angaben, die noch fehlen: leer oder Platzhalter in eckigen Klammern. */
export function missingContact(contact: LegalContact = LEGAL_CONTACT): string[] {
  return Object.entries(contact)
    .filter(([, value]: [string, string]) => isMissing(value))
    .map(([key]) => key);
}
