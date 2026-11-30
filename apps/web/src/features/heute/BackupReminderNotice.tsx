/** Backup-Erinnerung auf „Heute“ (FA-DAT-06): abweisbar, Export mit einem Tap. */
import type { BackupReminder } from '@zeltzeit/core';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useToast } from '../../app/Toast.tsx';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { useExports } from '../einstellungen/useExports.ts';
import styles from './BackupReminderNotice.module.css';

function reminderText(reminder: BackupReminder): string {
  switch (reminder.reason) {
    case 'never':
      return t('reminder.never');
    case 'days':
      return t('reminder.days', { days: reminder.daysSinceBackup ?? 0 });
    case 'entries':
      return t('reminder.entries', { count: reminder.entriesSinceBackup });
  }
}

export function BackupReminderNotice() {
  const useCases = useUseCases();
  const exports = useExports();
  const showToast = useToast();
  const query = useLiveQuery((uc) => uc.getBackupReminder());
  if (query.status !== 'ready' || query.data === null) return null;

  return (
    <section className={styles['notice']} aria-labelledby="backup-reminder">
      <p id="backup-reminder" className={styles['text']}>
        {reminderText(query.data)}
      </p>
      <p className={styles['hint']}>{t('reminder.hint')}</p>
      <div className={styles['actions']}>
        <Button
          variant="primary"
          onClick={() => {
            void exports.backup().then(() => {
              showToast({ text: t('settings.exported') });
            });
          }}
        >
          {t('reminder.export')}
        </Button>
        <Button onClick={() => void useCases.dismissBackupReminder()}>{t('reminder.later')}</Button>
      </div>
    </section>
  );
}
