/**
 * Hinweis „Neue Version verfügbar“ (FA-APP-02). Neu geladen wird nur, wenn du es
 * bestätigst, damit nie eine Eingabe verloren geht. Solange die App offen ist, sucht
 * sie stündlich nach einer neuen Version.
 */
import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { t } from '../i18n/index.ts';
import { Button } from '../ui/Button.tsx';
import styles from './UpdateNotice.module.css';

export const UPDATE_CHECK_MS = 60 * 60 * 1000;

export function UpdateNotice() {
  const [dismissed, setDismissed] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) {
        setInterval(() => {
          void registration.update();
        }, UPDATE_CHECK_MS);
      }
    },
  });

  if (!needRefresh || dismissed) return null;
  return (
    <div className={styles['notice']} role="status">
      <p className={styles['text']}>{t('update.available')}</p>
      <div className={styles['actions']}>
        <Button variant="primary" onClick={() => void updateServiceWorker(true)}>
          {t('update.reload')}
        </Button>
        <Button
          onClick={() => {
            setDismissed(true);
          }}
        >
          {t('update.later')}
        </Button>
      </div>
    </div>
  );
}
