/**
 * Anmeldung vor der App (ADR 0011, FA-KON-01/02/06): Ohne Sitzung nur die Anmeldeseite.
 * Mit Sitzung entstehen die Use Cases für genau dieses Konto (`CurrentUser`); vorher
 * wird einmal gefragt, ob Daten aus der Zeit vor den Konten übernommen werden sollen.
 */
import {
  createDeleteAccount,
  type AuthPort,
  type AuthState,
  type AuthUser,
  type AutoBackup,
  type Id,
  type Sync,
  type UseCases,
} from '@zeltzeit/core';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { LoginPage, NewPasswordPage } from '../features/konto/LoginPage.tsx';
import { plural, t } from '../i18n/index.ts';
import { Button } from '../ui/Button.tsx';
import { AuthProvider } from './AuthContext.tsx';
import { AutoBackupProvider } from './AutoBackupContext.tsx';
import styles from './AuthGate.module.css';
import { SyncProvider } from './SyncContext.tsx';
import { UseCasesProvider } from './UseCasesContext.tsx';

interface AuthGateProps {
  readonly auth: AuthPort;
  readonly createUseCases: (user: AuthUser) => UseCases;
  /** Abgleich mit dem Server; ohne (lokaler Modus) bleibt alles auf dem Gerät. */
  readonly createSync?: ((user: AuthUser) => Sync) | undefined;
  /** Automatische Sicherungen im Konto (ADR 0013); nur mit Server. */
  readonly createAutoBackup?: ((useCases: UseCases) => AutoBackup) | undefined;
  /** Besitzer der Daten aus der Zeit vor den Konten; `null` im lokalen Modus. */
  readonly legacyOwnerId: Id | null;
  readonly children: ReactNode;
}

export function AuthGate({
  auth,
  createUseCases,
  createSync,
  createAutoBackup,
  legacyOwnerId,
  children,
}: AuthGateProps) {
  const [state, setState] = useState<AuthState | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = auth.onChange((next) => {
      setState(next);
    });
    void auth.state().then((initial) => {
      if (active) setState((current) => current ?? initial);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [auth]);

  if (state === null) {
    return (
      <main className={styles['page']}>
        <p className={styles['muted']}>{t('auth.loading')}</p>
      </main>
    );
  }
  if (state.passwordRecovery) return <NewPasswordPage auth={auth} />;
  if (state.user === null) {
    return (
      <SignedOut
        auth={auth}
        previousUser={state.previousUser ?? null}
        accountDeleted={state.accountDeleted ?? false}
        createSync={createSync}
      />
    );
  }
  return (
    <SignedIn
      key={state.user.id}
      auth={auth}
      user={state.user}
      createUseCases={createUseCases}
      createSync={createSync}
      createAutoBackup={createAutoBackup}
      legacyOwnerId={legacyOwnerId}
    >
      {children}
    </SignedIn>
  );
}

/**
 * Anmeldeseite; zeigt, wie viele Änderungen des zuletzt angemeldeten Kontos noch auf
 * diesem Gerät warten (FA-KON-10). Hochgeladen werden sie nur mit genau diesem Konto.
 */
function SignedOut({
  auth,
  previousUser,
  accountDeleted,
  createSync,
}: {
  readonly auth: AuthPort;
  readonly previousUser: AuthUser | null;
  readonly accountDeleted: boolean;
  readonly createSync?: ((user: AuthUser) => Sync) | undefined;
}) {
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!previousUser || !createSync) return;
    let active = true;
    void createSync(previousUser)
      .pendingCount()
      .then((count) => {
        if (active) setPending(count);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [previousUser, createSync]);
  return <LoginPage auth={auth} pendingChanges={pending} accountDeleted={accountDeleted} />;
}

interface SignedInProps extends Omit<AuthGateProps, 'auth'> {
  readonly auth: AuthPort;
  readonly user: AuthUser;
}

type Adoption = 'checking' | 'none' | { fests: number; entries: number };

function SignedIn({
  auth,
  user,
  createUseCases,
  createSync,
  createAutoBackup,
  legacyOwnerId,
  children,
}: SignedInProps) {
  const useCases = useMemo(() => createUseCases(user), [createUseCases, user]);
  const sync = useMemo(() => createSync?.(user) ?? null, [createSync, user]);
  const autoBackup = useMemo(
    () => createAutoBackup?.(useCases) ?? null,
    [createAutoBackup, useCases],
  );
  const afterSync = useMemo(
    () => (autoBackup ? () => autoBackup.runIfDue() : undefined),
    [autoBackup],
  );
  const deleteAccount = useMemo(
    () => (sync ? createDeleteAccount({ auth, useCases, sync }) : null),
    [auth, useCases, sync],
  );
  const [adoption, setAdoption] = useState<Adoption>(legacyOwnerId ? 'checking' : 'none');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void useCases.ensurePersistentStorage();
    if (!legacyOwnerId) return;
    void useCases.inspectLocalData(legacyOwnerId).then((found) => {
      setAdoption(found ?? 'none');
    });
  }, [useCases, legacyOwnerId]);

  if (adoption === 'checking') {
    return (
      <main className={styles['page']}>
        <p className={styles['muted']}>{t('common.loading')}</p>
      </main>
    );
  }

  if (adoption !== 'none' && legacyOwnerId) {
    const decide = (work: () => Promise<void>) => {
      setBusy(true);
      void work().then(() => {
        setAdoption('none');
      });
    };
    return (
      <main className={styles['page']}>
        <h1 className={styles['title']}>{t('adoption.title')}</h1>
        <p>
          {t('adoption.question', {
            fests: plural('count.fests', adoption.fests),
            entries: plural('count.entries', adoption.entries),
          })}
        </p>
        <Button
          variant="primary"
          fullWidth
          disabled={busy}
          onClick={() => {
            decide(() => useCases.adoptLocalData(legacyOwnerId));
          }}
        >
          {t('adoption.accept')}
        </Button>
        <Button
          fullWidth
          disabled={busy}
          onClick={() => {
            decide(() => useCases.declineLocalData());
          }}
        >
          {t('adoption.decline')}
        </Button>
        <p className={styles['muted']}>{t('adoption.declineHint')}</p>
      </main>
    );
  }

  return (
    <AuthProvider value={{ auth, user, deleteAccount }}>
      <UseCasesProvider useCases={useCases}>
        <AutoBackupProvider autoBackup={autoBackup}>
          {sync ? (
            <SyncProvider sync={sync} useCases={useCases} afterSync={afterSync}>
              {children}
            </SyncProvider>
          ) : (
            children
          )}
        </AutoBackupProvider>
      </UseCasesProvider>
    </AuthProvider>
  );
}
