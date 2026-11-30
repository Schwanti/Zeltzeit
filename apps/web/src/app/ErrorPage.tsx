/**
 * Fehlerseite (NFA-ZUV-06): Ein unerwarteter Fehler in der Oberfläche darf nie zu
 * Datenverlust führen. Die Daten liegen unverändert in der Datenbank; von hier lässt
 * sich ein Backup ziehen und die App neu laden.
 */
import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { useExports } from '../features/einstellungen/useExports.ts';
import { t } from '../i18n/index.ts';
import { Button } from '../ui/Button.tsx';
import styles from './ErrorPage.module.css';

export function ErrorPage() {
  const error = useRouteError();
  const exports = useExports();

  useEffect(() => {
    console.error('Unerwarteter Fehler', error);
  }, [error]);

  return (
    <main className={styles['page']}>
      <h1 className={styles['title']}>{t('error.title')}</h1>
      <p className={styles['hint']}>{t('error.hint')}</p>
      <Button variant="primary" fullWidth onClick={() => void exports.backup()}>
        {t('error.export')}
      </Button>
      <Button
        fullWidth
        onClick={() => {
          window.location.reload();
        }}
      >
        {t('error.reload')}
      </Button>
    </main>
  );
}
