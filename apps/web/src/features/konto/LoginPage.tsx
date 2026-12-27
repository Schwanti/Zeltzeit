/**
 * Anmeldeseite (FA-KON-01, -05, -08, -09): Google oder E-Mail und Passwort,
 * Passwort vergessen und, solange erlaubt, ein neues Konto anlegen.
 */
import { AuthError, type AuthPort, type SignupMode } from '@zeltzeit/core';
import { useEffect, useState } from 'react';
import { plural, t } from '../../i18n/index.ts';
import { LegalLinks } from '../../app/LegalLinks.tsx';
import { InstallHint } from '../../app/InstallHint.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import styles from './LoginPage.module.css';
import { authErrorText } from './authErrors.ts';

type Mode = 'signIn' | 'signUp' | 'reset';

interface LoginPageProps {
  readonly auth: AuthPort;
  /** Noch nicht hochgeladene Änderungen des zuletzt angemeldeten Kontos (FA-KON-10). */
  readonly pendingChanges?: number;
  /** Das Konto wurde gerade gelöscht (FA-KON-07). */
  readonly accountDeleted?: boolean;
}

export function LoginPage({ auth, pendingChanges = 0, accountDeleted = false }: LoginPageProps) {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>(() => {
    const code = auth.redirectError();
    return code ? authErrorText(new AuthError(code)) : undefined;
  });
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState<SignupMode>('closed');

  useEffect(() => {
    void auth.signupMode().then(setSignup);
  }, [auth]);

  const switchTo = (next: Mode) => {
    setMode(next);
    setError(undefined);
    setNotice(undefined);
  };

  async function attempt(work: () => Promise<void>) {
    setError(undefined);
    setNotice(undefined);
    setBusy(true);
    try {
      await work();
    } catch (caught) {
      setError(authErrorText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (mode === 'reset') {
      if (email.trim() === '') {
        setError(t('auth.emailRequired'));
        return;
      }
      await attempt(async () => {
        await auth.requestPasswordReset(email);
        setNotice(t('auth.resetSent'));
      });
    }
    if (email.trim() === '' || password === '') {
      setError(t('auth.required'));
      return;
    }
    await attempt(async () => {
      if (mode === 'signIn') {
        await auth.signInWithPassword(email, password);
      } else if ((await auth.signUp(email, password)) === 'confirm_email') {
        setNotice(t('auth.confirmSent'));
        setMode('signIn');
        setPassword('');
      }
    });
  }

  const title =
    mode === 'signUp' ? t('auth.signUpTitle') : mode === 'reset' ? t('auth.resetTitle') : null;

  return (
    <main className={styles['page']}>
      <h1 className={styles['brand']}>{t('auth.title')}</h1>
      <p className={styles['muted']}>{t('auth.intro')}</p>
      {accountDeleted ? <p role="status">{t('auth.accountDeleted')}</p> : null}
      {pendingChanges > 0 ? <p role="status">{plural('auth.pending', pendingChanges)}</p> : null}

      {mode === 'signIn' ? (
        <>
          <Button
            fullWidth
            disabled={busy}
            onClick={() => void attempt(() => auth.signInWithGoogle())}
          >
            {t('auth.google')}
          </Button>
          {signup === 'google' ? (
            <p className={styles['muted']}>{t('auth.signUpWithGoogle')}</p>
          ) : null}
          <p className={styles['divider']}>{t('auth.or')}</p>
        </>
      ) : (
        <h2 className={styles['title']}>{title}</h2>
      )}

      <form
        className={styles['form']}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {mode === 'reset' ? <p className={styles['muted']}>{t('auth.resetHint')}</p> : null}
        <TextField
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          maxLength={254}
        />
        {mode === 'reset' ? null : (
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            value={password}
            onChange={setPassword}
            maxLength={128}
          />
        )}
        {mode === 'signUp' ? <p className={styles['muted']}>{t('auth.passwordHint')}</p> : null}

        {error ? (
          <p role="alert" className={styles['error']}>
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className={styles['notice']}>
            {notice}
          </p>
        ) : null}

        <Button type="submit" variant="primary" fullWidth disabled={busy}>
          {mode === 'signIn'
            ? t('auth.signIn')
            : mode === 'signUp'
              ? t('auth.signUp')
              : t('auth.resetSend')}
        </Button>
      </form>

      <div className={styles['links']}>
        {mode === 'signIn' ? (
          <>
            <button
              type="button"
              className={styles['link']}
              onClick={() => {
                switchTo('reset');
              }}
            >
              {t('auth.forgot')}
            </button>
            {signup === 'all' ? (
              <button
                type="button"
                className={styles['link']}
                onClick={() => {
                  switchTo('signUp');
                }}
              >
                {t('auth.toSignUp')}
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className={styles['link']}
            onClick={() => {
              switchTo('signIn');
            }}
          >
            {t('auth.toSignIn')}
          </button>
        )}
      </div>
      <InstallHint />
      <footer className={styles['legal']}>
        <LegalLinks className={styles['legalLink']} />
      </footer>
    </main>
  );
}

/** Nach dem Link „Passwort vergessen“: neues Passwort setzen (FA-KON-08). */
export function NewPasswordPage({ auth }: { readonly auth: AuthPort }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <main className={styles['page']}>
      <h1 className={styles['brand']}>{t('auth.title')}</h1>
      <h2 className={styles['title']}>{t('auth.newPasswordTitle')}</h2>
      <form
        className={styles['form']}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(undefined);
          void (async () => {
            try {
              await auth.updatePassword(password);
            } catch (caught) {
              setError(authErrorText(caught));
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        <TextField
          label={t('auth.passwordNew')}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          maxLength={128}
        />
        <p className={styles['muted']}>{t('auth.passwordHint')}</p>
        {error ? (
          <p role="alert" className={styles['error']}>
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" fullWidth disabled={busy}>
          {t('auth.newPasswordSave')}
        </Button>
      </form>
    </main>
  );
}
