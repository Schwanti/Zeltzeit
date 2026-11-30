/**
 * Einstellungen. Bisher: Datensicherung per Backup-Datei (FA-DAT-01, FA-DAT-02, NFA-SIC-04).
 * Standardwerte, Darstellung und Backup-Erinnerung folgen mit M3.
 */
import { BackupError, isoDate, toIsoDate, type BackupErrorCode } from '@zeltzeit/core';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t, type MessageKey } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { downloadText } from '../../ui/download.ts';
import { formatDay } from '../../ui/format.ts';
import styles from './EinstellungenPage.module.css';

const ERROR_KEYS: Record<BackupErrorCode | 'unreadable', MessageKey> = {
  not_a_backup: 'settings.error.not_a_backup',
  newer_version: 'settings.error.newer_version',
  invalid: 'settings.error.invalid',
  inconsistent: 'settings.error.inconsistent',
  unreadable: 'settings.error.unreadable',
};

interface PendingRestore {
  readonly raw: unknown;
  readonly message: string;
}

export function EinstellungenPage() {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const fileInputId = useId();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<PendingRestore | null>(null);

  async function exportBackup() {
    const backup = await useCases.exportBackup();
    const date = toIsoDate(new Date(backup.exportedAt));
    downloadText(
      `zeltzeit-backup-${date}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    );
    showToast({ text: t('settings.exported') });
  }

  async function chooseFile(file: File) {
    setError(undefined);
    try {
      const raw: unknown = JSON.parse(await file.text());
      const summary = useCases.inspectBackup(raw);
      setPending({
        raw,
        message: t('settings.restoreQuestion', {
          date: formatDay(isoDate(toIsoDate(new Date(summary.exportedAt)))),
          fests: plural('count.fests', summary.fests),
          entries: plural('count.entries', summary.entries),
        }),
      });
    } catch (caught) {
      setError(t(ERROR_KEYS[caught instanceof BackupError ? caught.code : 'unreadable']));
    }
  }

  async function restore(raw: unknown) {
    setPending(null);
    try {
      await useCases.restoreBackup(raw);
      showToast({ text: t('settings.restored') });
      await navigate('/');
    } catch (caught) {
      setError(t(ERROR_KEYS[caught instanceof BackupError ? caught.code : 'unreadable']));
    }
  }

  return (
    <section className={styles['section']} aria-labelledby="backup-title">
      <h2 id="backup-title" className={styles['title']}>
        {t('settings.backupTitle')}
      </h2>
      <p className={styles['text']}>{t('settings.backupHint')}</p>
      <p className={styles['muted']}>{t('settings.backupPrivacy')}</p>

      <Button variant="primary" fullWidth onClick={() => void exportBackup()}>
        {t('settings.export')}
      </Button>

      <label htmlFor={fileInputId} className={styles['fileButton']}>
        {t('settings.import')}
      </label>
      <input
        id={fileInputId}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void chooseFile(file);
        }}
      />

      {error ? (
        <p role="alert" className={styles['error']}>
          {error}
        </p>
      ) : null}

      {pending ? (
        <ConfirmDialog
          title={t('settings.restoreTitle')}
          message={pending.message}
          actions={[
            {
              label: t('settings.restoreConfirm'),
              variant: 'primary',
              onSelect: () => void restore(pending.raw),
            },
          ]}
          onCancel={() => {
            setPending(null);
          }}
        />
      ) : null}
    </section>
  );
}
