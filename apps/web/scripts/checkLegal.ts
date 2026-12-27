/**
 * Warnt, solange Impressum und Datenschutzerklärung Platzhalter statt Kontaktdaten
 * enthalten (FA-APP-08). Blockiert nicht: Für den Test im kleinen Kreis sind Platzhalter
 * erlaubt. Läuft in der CI: `npm run legal --workspace @zeltzeit/web`.
 */
import { missingContact } from '../legalContact.ts';

const missing = missingContact();
if (missing.length > 0) {
  // `::warning::` zeigt GitHub als Hinweis am CI-Lauf an.
  console.log(
    `::warning::In apps/web/legalContact.ts fehlen Kontaktdaten: ${missing.join(', ')}. ` +
      'Vor der Öffnung über den kleinen Kreis hinaus eintragen.',
  );
} else {
  console.log('Kontaktdaten für Impressum und Datenschutzerklärung sind vollständig.');
}
