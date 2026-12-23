/** Links zu Datenschutzerklärung und Impressum, eigenen Seiten neben der App (FA-APP-08). */
import { t } from '../i18n/index.ts';

export function LegalLinks({ className }: { readonly className: string | undefined }) {
  return (
    <>
      <a className={className} href="datenschutz.html">
        {t('legal.privacy')}
      </a>
      <a className={className} href="impressum.html">
        {t('legal.imprint')}
      </a>
    </>
  );
}
