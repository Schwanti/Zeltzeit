/**
 * Einstellungen:
 * - Automatische Sicherung im Konto: Liste und Wiederherstellen (FA-DAT-06, ADR 0013)
 * - Backup als Datei: exportieren und wiederherstellen, ersetzt alles (FA-DAT-01, -02),
 *   letztes Backup (FA-APP-04); CSV-Export (FA-DAT-04)
 * - Daten importieren: fügt Feste aus einer einfachen Import-Datei hinzu (FA-DAT-09)
 * - Vorgaben und Darstellung (FA-APP-03), Speicherstatus (NFA-ZUV-03), Version (FA-APP-04)
 * - Konto löschen, ebenfalls mit Eingabe „LÖSCHEN“ (FA-KON-07)
 * - Alle Daten löschen mit Eingabe „LÖSCHEN“ (FA-DAT-07)
 */
import {
  AuthError,
  BackupError,
  ImportError,
  THEMES,
  isoDate,
  toIsoDate,
  type BackupErrorCode,
  type DeviceSettings,
  type StorageStatus,
  type Theme,
} from '@zeltzeit/core';
import type { StoredBackup } from '@zeltzeit/core';
import { useEffect, useId, useState } from 'react';
import { LegalLinks } from '../../app/LegalLinks.tsx';
import { InstallSection } from '../../app/InstallHint.tsx';
import { useAutoBackup } from '../../app/AutoBackupContext.tsx';
import { useAuth } from '../../app/AuthContext.tsx';
import { useSync, type SyncStatus } from '../../app/SyncContext.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useNavigate } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t, type MessageKey } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { SelectField, TextField } from '../../ui/Field.tsx';
import { formatDay } from '../../ui/format.ts';
import { payModelOptions } from '../feste/labels.ts';
import styles from './EinstellungenPage.module.css';
import { useExports } from './useExports.ts';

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

const THEME_KEYS: Record<Theme, MessageKey> = {
  system: 'settings.theme.system',
  light: 'settings.theme.light',
  dark: 'settings.theme.dark',
};

const STORAGE_KEYS: Record<StorageStatus, MessageKey> = {
  persisted: 'settings.storage.persisted',
  not_persisted: 'settings.storage.not_persisted',
  unsupported: 'settings.storage.unsupported',
};

interface Pending {
  readonly kind: 'restore' | 'restoreStored' | 'import';
  /** Datei-Inhalt; bei einer Sicherung im Konto deren ID. */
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteWord, setDeleteWord] = useState('');
  const exports = useExports();
  const sync = useSync();
  const autoBackup = useAutoBackup();
  const settings = useLiveQuery((uc) => uc.getSettings(), '', { cacheAs: 'settings' });
  const storage = useLiveQuery((uc) => uc.ensurePersistentStorage(), '', { cacheAs: 'storage' });

  const describe = (caught: unknown): Problem => {
    if (caught instanceof ImportError) {
      return { text: t('settings.importErrors'), details: caught.details };
    }
    const code = caught instanceof BackupError ? caught.code : 'unreadable';
    return { text: t(ERROR_KEYS[code]), details: [] };
  };

  async function exportBackup() {
    await exports.backup();
    showToast({ text: t('settings.exported') });
  }

  async function exportCsv() {
    await exports.csv();
    showToast({ text: t('settings.csvExported') });
  }

  async function deleteAll() {
    setConfirmDelete(false);
    setDeleteWord('');
    await useCases.deleteAllData();
    showToast({ text: t('settings.deleted') });
    await navigate('/');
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
      if (current.kind === 'restore' || current.kind === 'restoreStored') {
        // Erst abgleichen, damit das Backup auch gegen neuere Stände vom Server gewinnt
        // (ADR 0011); danach lädt der Abgleich das Wiederhergestellte hoch.
        await sync?.runNow();
        if (current.kind === 'restoreStored' && autoBackup) {
          await autoBackup.restore(String(current.raw));
        } else {
          await useCases.restoreBackup(current.raw);
        }
        void sync?.runNow();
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

      <AccountSection />

      {autoBackup ? (
        <AutoBackupSection
          onRestore={(backup) => {
            setProblem(undefined);
            setPending({
              kind: 'restoreStored',
              raw: backup.id,
              empty: false,
              message: t('settings.auto.restoreQuestion', {
                date: backupTime(backup),
                fests: plural('count.fests', backup.fests),
                entries: plural('count.entries', backup.entries),
              }),
            });
          }}
        />
      ) : null}

      <section className={styles['section']} aria-labelledby="backup-title">
        <h2 id="backup-title" className={styles['title']}>
          {t('settings.backupTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.backupHint')}</p>
        {settings.status === 'ready' ? <LastBackup settings={settings.data} /> : null}
        <p className={styles['muted']}>{t('settings.backupPrivacy')}</p>

        <Button variant="primary" fullWidth onClick={() => void exportBackup()}>
          {t('settings.export')}
        </Button>

        <label htmlFor={restoreInputId} className={styles['fileButton']}>
          {t('settings.import')}
        </label>
        {fileInput(restoreInputId, chooseBackup)}
      </section>

      <section className={styles['section']} aria-labelledby="csv-title">
        <h2 id="csv-title" className={styles['title']}>
          {t('settings.csvTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.csvHint')}</p>
        <Button fullWidth onClick={() => void exportCsv()}>
          {t('settings.csv')}
        </Button>
      </section>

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

      {settings.status === 'ready' ? <Defaults settings={settings.data} /> : null}

      <section className={styles['section']} aria-labelledby="install-title">
        <h2 id="install-title" className={styles['title']}>
          {t('settings.installTitle')}
        </h2>
        <InstallSection />
      </section>

      <section className={styles['section']} aria-labelledby="storage-title">
        <h2 id="storage-title" className={styles['title']}>
          {t('settings.storageTitle')}
        </h2>
        {storage.status === 'ready' ? (
          <p className={styles['text']} data-testid="storage-status">
            {t(STORAGE_KEYS[storage.data])}
          </p>
        ) : null}
      </section>

      <section className={styles['section']} aria-labelledby="about-title">
        <h2 id="about-title" className={styles['title']}>
          {t('settings.aboutTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.version', { version: __APP_VERSION__ })}</p>
        <LegalLinks className={styles['link']} />
      </section>

      <section className={styles['section']} aria-labelledby="delete-title">
        <h2 id="delete-title" className={styles['title']}>
          {t('settings.deleteTitle')}
        </h2>
        <p className={styles['text']}>{t('settings.deleteHint')}</p>
        <Button
          fullWidth
          onClick={() => {
            setConfirmDelete(true);
          }}
        >
          {t('settings.deleteButton')}
        </Button>
      </section>

      <DeleteAccountSection />

      {confirmDelete ? (
        <ConfirmDialog
          title={t('settings.deleteTitle')}
          message={t('settings.deleteQuestion')}
          actions={[
            {
              label: t('settings.deleteConfirm'),
              disabled: deleteWord.trim() !== t('settings.deleteWord'),
              onSelect: () => void deleteAll(),
            },
          ]}
          onCancel={() => {
            setConfirmDelete(false);
            setDeleteWord('');
          }}
        >
          <TextField
            label={t('settings.deleteInput')}
            value={deleteWord}
            onChange={setDeleteWord}
            maxLength={20}
          />
        </ConfirmDialog>
      ) : null}

      {pending ? (
        <ConfirmDialog
          title={t(
            pending.kind === 'import' ? 'settings.importDialogTitle' : 'settings.restoreTitle',
          )}
          message={pending.message}
          actions={
            pending.empty
              ? []
              : [
                  {
                    label: t(
                      pending.kind === 'import'
                        ? 'settings.importConfirm'
                        : 'settings.restoreConfirm',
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

function LastBackup({ settings }: { readonly settings: DeviceSettings }) {
  const { lastBackupAt } = settings;
  return (
    <p className={styles['text']} data-testid="last-backup">
      {lastBackupAt === null
        ? t('settings.lastBackupNever')
        : t('settings.lastBackup', { date: formatDay(toIsoDate(new Date(lastBackupAt))) })}
    </p>
  );
}

const BACKUP_TIME = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

/** „Di 01.12., 08:15“ */
function backupTime(backup: StoredBackup): string {
  const at = new Date(backup.createdAt);
  return `${formatDay(toIsoDate(at))}, ${BACKUP_TIME.format(at)}`;
}

/** So viele Sicherungen stehen offen da, ältere hinter „Ältere Sicherungen“. */
const VISIBLE_BACKUPS = 3;

/**
 * Automatische Sicherungen im Konto (ADR 0013, FA-DAT-06): Die App sichert täglich nach
 * dem Abgleich; hier lassen sie sich ansehen und wiederherstellen.
 */
function AutoBackupSection({ onRestore }: { readonly onRestore: (backup: StoredBackup) => void }) {
  const autoBackup = useAutoBackup();
  const sync = useSync();
  const lastSyncedAt = sync?.status.lastSyncedAt ?? null;
  const [backups, setBackups] = useState<StoredBackup[] | 'loading' | 'error'>('loading');

  // Nach jedem Abgleich neu laden: Dann kann gerade eine Sicherung entstanden sein.
  useEffect(() => {
    if (!autoBackup) return;
    let active = true;
    autoBackup.list().then(
      (list) => {
        if (active) setBackups(list);
      },
      () => {
        if (active) setBackups('error');
      },
    );
    return () => {
      active = false;
    };
  }, [autoBackup, lastSyncedAt]);

  const row = (backup: StoredBackup) => (
    <li key={backup.id} className={styles['backupRow']}>
      <span className={styles['backupText']}>
        <span>{backupTime(backup)}</span>
        <span className={styles['muted']}>
          {t('settings.auto.counts', {
            fests: plural('count.fests', backup.fests),
            entries: plural('count.entries', backup.entries),
          })}
        </span>
      </span>
      <button
        type="button"
        className={styles['restoreButton']}
        aria-label={t('settings.auto.restoreFor', { date: backupTime(backup) })}
        onClick={() => {
          onRestore(backup);
        }}
      >
        {t('settings.auto.restore')}
      </button>
    </li>
  );

  return (
    <section className={styles['section']} aria-labelledby="auto-backup-title">
      <h2 id="auto-backup-title" className={styles['title']}>
        {t('settings.auto.title')}
      </h2>
      <p className={styles['text']}>{t('settings.auto.hint')}</p>
      {backups === 'loading' ? <p className={styles['muted']}>{t('common.loading')}</p> : null}
      {backups === 'error' ? <p className={styles['muted']}>{t('settings.auto.error')}</p> : null}
      {Array.isArray(backups) && backups.length === 0 ? (
        <p className={styles['muted']}>{t('settings.auto.none')}</p>
      ) : null}
      {Array.isArray(backups) && backups.length > 0 ? (
        <>
          <ul className={styles['backupList']} aria-label={t('settings.auto.listLabel')}>
            {backups.slice(0, VISIBLE_BACKUPS).map(row)}
          </ul>
          {backups.length > VISIBLE_BACKUPS ? (
            <details className={styles['older']}>
              <summary>
                {t('settings.auto.older', { count: backups.length - VISIBLE_BACKUPS })}
              </summary>
              <ul className={styles['backupList']}>{backups.slice(VISIBLE_BACKUPS).map(row)}</ul>
            </details>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** Vorgaben für neue Feste und Darstellung (FA-APP-03). */
function Defaults({ settings }: { readonly settings: DeviceSettings }) {
  const useCases = useUseCases();
  return (
    <section className={styles['section']} aria-labelledby="defaults-title">
      <h2 id="defaults-title" className={styles['title']}>
        {t('settings.defaultsTitle')}
      </h2>
      <SelectField
        label={t('settings.defaultPayModel')}
        value={settings.defaultPayModel}
        options={payModelOptions(settings.defaultPayModel)}
        onChange={(defaultPayModel) => void useCases.updateSettings({ defaultPayModel })}
      />
      <p className={styles['label']} aria-hidden="true">
        {t('settings.theme')}
      </p>
      <ChipGroup legend={t('settings.theme')}>
        {THEMES.map((theme) => (
          <Chip
            key={theme}
            name="theme"
            checked={settings.theme === theme}
            onChange={() => void useCases.updateSettings({ theme })}
            label={t(THEME_KEYS[theme])}
          />
        ))}
      </ChipGroup>
    </section>
  );
}

const TIME = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Stand des Abgleichs in Worten (FA-SYN-03). */
export function syncStatusText(status: SyncStatus): string {
  if (status.state === 'syncing') return t('sync.syncing');
  if (status.state === 'offline') return t('sync.offline');
  if (status.state === 'error') return t('sync.error');
  if (status.pending > 0) return plural('sync.pending', status.pending);
  return status.lastSyncedAt
    ? t('sync.syncedAt', { time: TIME.format(status.lastSyncedAt) })
    : t('sync.notYet');
}

/** Konto, Abgleich und Abmelden (FA-KON-03, FA-SYN-03); im lokalen Modus nur ein Hinweis. */
function AccountSection() {
  const session = useAuth();
  const sync = useSync();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  if (!session) return null;
  const { auth, user } = session;
  const pending = sync?.status.pending ?? 0;
  return (
    <section className={styles['section']} aria-labelledby="account-title">
      <h2 id="account-title" className={styles['title']}>
        {t('settings.accountTitle')}
      </h2>
      {user.email === null ? (
        <p className={styles['text']}>{t('settings.localOnly')}</p>
      ) : (
        <>
          <p className={styles['text']}>{t('settings.signedInAs', { email: user.email })}</p>
          {sync ? (
            <>
              <p className={styles['muted']} role="status" data-testid="sync-status">
                {syncStatusText(sync.status)}
              </p>
              <Button
                fullWidth
                disabled={sync.status.state === 'syncing'}
                onClick={() => void sync.runNow()}
              >
                {t('sync.now')}
              </Button>
            </>
          ) : null}
          <Button
            fullWidth
            onClick={() => {
              if (pending > 0) setConfirmSignOut(true);
              else void auth.signOut();
            }}
          >
            {t('settings.signOut')}
          </Button>
        </>
      )}
      {confirmSignOut ? (
        <ConfirmDialog
          title={t('settings.signOut')}
          message={plural('settings.signOutPending', pending)}
          actions={[
            {
              label: t('settings.signOutConfirm'),
              onSelect: () => {
                setConfirmSignOut(false);
                void auth.signOut();
              },
            },
          ]}
          onCancel={() => {
            setConfirmSignOut(false);
          }}
        />
      ) : null}
    </section>
  );
}

/** Konto samt allen Daten löschen (FA-KON-07); nur mit Server. */
function DeleteAccountSection() {
  const session = useAuth();
  const [asking, setAsking] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  if (!session?.deleteAccount) return null;
  const { deleteAccount, user } = session;

  const close = () => {
    setAsking(false);
    setWord('');
  };

  async function run(work: () => Promise<void>) {
    close();
    setError(undefined);
    setBusy(true);
    try {
      // Danach zeigt die App die Anmeldeseite, diese Seite gibt es dann nicht mehr.
      await work();
    } catch (caught) {
      const offline = caught instanceof AuthError && caught.code === 'network';
      setError(offline ? 'settings.deleteAccountOffline' : 'settings.deleteAccountFailed');
      setBusy(false);
    }
  }

  return (
    <section className={styles['section']} aria-labelledby="delete-account-title">
      <h2 id="delete-account-title" className={styles['title']}>
        {t('settings.deleteAccount')}
      </h2>
      <p className={styles['text']}>{t('settings.deleteAccountHint')}</p>
      {error ? (
        <p role="alert" className={styles['error']}>
          {t(error)}
        </p>
      ) : null}
      <Button
        fullWidth
        disabled={busy}
        onClick={() => {
          setAsking(true);
        }}
      >
        {t(busy ? 'settings.deleteAccountBusy' : 'settings.deleteAccount')}
      </Button>
      {asking ? (
        <ConfirmDialog
          title={t('settings.deleteAccount')}
          message={t('settings.deleteAccountQuestion', { email: user.email ?? '' })}
          actions={[
            {
              label: t('settings.deleteAccountConfirm'),
              disabled: word.trim() !== t('settings.deleteWord'),
              onSelect: () => void run(deleteAccount),
            },
          ]}
          onCancel={close}
        >
          <TextField
            label={t('settings.deleteInput')}
            value={word}
            onChange={setWord}
            maxLength={20}
          />
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
