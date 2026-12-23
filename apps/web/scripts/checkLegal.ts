/**
 * Prüft, dass Impressum und Datenschutzerklärung echte Kontaktdaten enthalten (FA-APP-08).
 * Läuft in der CI: `npm run legal --workspace @zeltzeit/web`.
 */
import { missingContact } from '../legalContact.ts';

const missing = missingContact();
if (missing.length > 0) {
  console.error(
    `In apps/web/legalContact.ts fehlen Kontaktdaten: ${missing.join(', ')}. ` +
      'So dürfen Impressum und Datenschutzerklärung nicht online gehen.',
  );
  process.exit(1);
}
console.log('Kontaktdaten für Impressum und Datenschutzerklärung sind vollständig.');
