/**
 * Einstellungen:
 * - Daten importieren: fügt Feste aus einer einfachen Import-Datei hinzu (FA-DAT-09)
 * - Datensicherung: Backup exportieren und wiederherstellen, ersetzt alles (FA-DAT-01, -02)
 * Standardwerte, Darstellung und Backup-Erinnerung folgen mit M3.
 */
import { BackupError, ImportError, isoDate, toIsoDate, type BackupErrorCode } from '@zeltzeit/core';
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

/** Öffentliche Beschreibung des Import-Formats (Dokumentation im Repository). */
export const IMPORT_FORMAT_URL =
  'https://github.com/Schwanti/Zeltzeit/blob/main/docs/IMPORTFORMAT.md';

const ERROR_KEYS: Record<BackupErrorCode | 'unreadable', MessageKey> = {
  not_a_backup: 'settings.error.not_a_backup',
  newer_version: 'settings.error.newer_version',
  invalid: 'settings.error.invalid',
  inconsistent: 'settings.error.inconsistent',
  unreadable: 'settings.error.unreadable',
};

interface Pending {
  readonly kind: 'restore' | 'import';
  readonly raw: unknown;
  readonly message: string;
  /** Beim Import: nichts Neues in der Datei. */
  readonly empty: boolean;
}

interface Problem {
  readonly text: string;
  readonly details: readonly string[];
}

async function readJson(file: File): Promise<unknown> {
  return JSON.parse(await file.text()) as unknown;
}

export function EinstellungenPage() {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const restoreInputId = useId();
  const importInputId = useId();
  const [problem, setProblem] = useState<Problem>();
  const [pending, setPending] = useState<Pending | null>(null);

  const describe = (caught: unknown): Problem => {
    if (caught instanceof ImportError) {
      return { text: t('settings.importErrors'), details: caught.details };
    }
    const code = caught instanceof BackupError ? caught.code : 'unreadable';
    return { text: t(ERROR_KEYS[code]), details: [] };
  };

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

  async function chooseBackup(file: File) {
    setProblem(undefined);
    try {
      const raw = await readJson(file);
      const summary = useCases.inspectBackup(raw);
      setPending({
        kind: 'restore',
        raw,
        empty: false,
        message: t('settings.restoreQuestion', {
          date: formatDay(isoDate(toIsoDate(new Date(summary.exportedAt)))),
          fests: plural('count.fests', summary.fests),
          entries: plural('count.entries', summary.entries),
        }),
      });
    } catch (caught) {
      setProblem(describe(caught));
    }
  }

  async function chooseImport(file: File) {
    setProblem(undefined);
    try {
      const raw = await readJson(file);
      const summary = await useCases.previewImport(raw);
      const parts = [
        summary.fests > 0
          ? t('settings.importQuestion', {
              fests: plural('count.fests', summary.fests),
              entries: plural('count.entries', summary.entries),
            })
          : t('settings.importNothing'),
      ];
      if (summary.skipped.length > 0) {
        parts.push(t('settings.importSkipped', { names: summary.skipped.join(', ') }));
      }
      setPending({ kind: 'import', raw, empty: summary.fests === 0, message: parts.join(' ') });
    } catch (caught) {
      setProblem(describe(caught));
    }
  }

  async function confirm(current: Pending) {
    setPending(null);
    try {
      if (current.kind === 'restore') {
        await useCases.restoreBackup(current.raw);
        showToast({ text: t('settings.restored') });
        await navigate('/');
      } else {
        const summary = await useCases.importData(current.raw);
        showToast({
          text: t('settings.imported', { fests: plural('count.fests', summary.fests) }),
        });
        await navigate('/feste');
      }
    } catch (caught) {
      setProblem(describe(caught));
    }
  }

  const fileInput = (id: string, onFile: (file: File) => Promise<void>) => (
    <input
      id={id}
      type="file"
      accept="application/json,.json"
      className="visually-hidden"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void onFile(file);
      }}
    />
  );

  return (
    <>
      {problem ? (
        <div role="alert" className={styles['problem']}>
          <p className={styles['error']}>{problem.text}</p>
          {problem.details.length > 0 ? (
            <ul className={styles['details']}>
              {problem.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className={styles['section']} aria-labelledby="import-title">
        <h2 id="import-title" className={styles['title']}>
          {t('settings.importTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.importHint')}</p>
        <a className={styles['link']} href={IMPORT_FORMAT_URL} target="_blank" rel="noreferrer">
          {t('settings.importFormatLink')}
        </a>
        <label htmlFor={importInputId} className={styles['fileButton']}>
          {t('settings.importButton')}
        </label>
        {fileInput(importInputId, chooseImport)}
      </section>

      <section className={styles['section']} aria-labelledby="backup-title">
        <h2 id="backup-title" className={styles['title']}>
          {t('settings.backupTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.backupHint')}</p>
        <p className={styles['muted']}>{t('settings.backupPrivacy')}</p>

        <Button variant="primary" fullWidth onClick={() => void exportBackup()}>
          {t('settings.export')}
        </Button>

        <label htmlFor={restoreInputId} className={styles['fileButton']}>
          {t('settings.import')}
        </label>
        {fileInput(restoreInputId, chooseBackup)}
      </section>

      {pending ? (
        <ConfirmDialog
          title={t(
            pending.kind === 'restore' ? 'settings.restoreTitle' : 'settings.importDialogTitle',
          )}
          message={pending.message}
          actions={
            pending.empty
              ? []
              : [
                  {
                    label: t(
                      pending.kind === 'restore'
                        ? 'settings.restoreConfirm'
                        : 'settings.importConfirm',
                    ),
                    variant: 'primary',
                    onSelect: () => void confirm(pending),
                  },
                ]
          }
          onCancel={() => {
            setPending(null);
          }}
        />
      ) : null}
    </>
  );
}
