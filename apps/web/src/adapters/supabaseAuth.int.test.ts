/** Supabase-Anmeldung ohne Netzwerk: Client und Umgebung sind nachgebaut (ADR 0011). */
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from '@supabase/auth-js';
import { AuthError, type Id } from '@zeltzeit/core';
import { describe, expect, it, vi } from 'vitest';
import {
  browserEnvironment,
  createAuthClient,
  createLocalAuth,
  createSupabaseAuth,
  SESSION_WAIT_MS,
  toAuthError,
  type AuthClient,
  type KnownUser,
  type KnownUserStore,
} from './supabaseAuth.ts';

const CONFIG = {
  url: 'https://beispiel.supabase.co',
  anonKey: 'oeffentlich',
  emailSignup: true,
};
const USER_ID = '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const session = (email = 'muster@example.com') => ({ user: { id: USER_ID, email } });

type Listener = (event: string, session: unknown) => void;

/** Ergebnis von `getSession`, wenn es nicht einfach eine Sitzung ist. */
class SessionResult {
  constructor(readonly value: { data: { session: unknown }; error: unknown }) {}
}

function fakeClient(initial: unknown = null) {
  let listener: Listener = () => undefined;
  const ok = () => Promise.resolve({ data: {}, error: null });
  const result =
    initial instanceof SessionResult ? initial.value : { data: { session: initial }, error: null };
  const client = {
    getSession: vi.fn(() => Promise.resolve(result)),
    onAuthStateChange: vi.fn((callback: Listener) => {
      listener = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
    signInWithOAuth: vi.fn(ok),
    signInWithPassword: vi.fn(ok),
    signUp: vi.fn(() => Promise.resolve({ data: { session: null, user: null }, error: null })),
    resetPasswordForEmail: vi.fn(ok),
    updateUser: vi.fn(ok),
    signOut: vi.fn(ok),
  };
  return {
    client,
    fire: (event: string, value: unknown) => {
      listener(event, value);
    },
  };
}

/** Merkt sich den zuletzt angemeldeten Nutzer im Speicher, wie `meta` in Dexie. */
function memoryKnownUsers(initial: KnownUser | null = null) {
  let stored = initial;
  const store: KnownUserStore = {
    load: () => Promise.resolve(stored),
    save: (user) => {
      stored = user;
      return Promise.resolve();
    },
    clear: () => {
      stored = null;
      return Promise.resolve();
    },
  };
  return { store, stored: () => stored };
}

function setup(
  initial: unknown = null,
  fetchImpl?: typeof fetch,
  redirect: string | null = null,
  known = memoryKnownUsers(),
  config = CONFIG,
) {
  const fake = fakeClient(initial);
  const env = {
    appUrl: 'https://schwanti.github.io/Zeltzeit/',
    fetch: fetchImpl ?? vi.fn(),
    cleanUrl: vi.fn(),
    readRedirectError: vi.fn((): string | null => redirect),
    offlineOrSlow: vi.fn(() => new Promise<void>(() => undefined)),
  };
  const auth = createSupabaseAuth(config, fake.client as unknown as AuthClient, known.store, env);
  return { ...fake, env, auth, known };
}

describe('[FA-KON-02] Sitzung', () => {
  it('lädt eine gespeicherte Sitzung und räumt die Adresse auf', async () => {
    const { auth, env } = setup(session());
    expect(await auth.state()).toEqual({
      user: { id: USER_ID, email: 'muster@example.com' },
      passwordRecovery: false,
    });
    expect(env.cleanUrl).toHaveBeenCalled();
  });

  it('meldet An- und Abmeldung sowie den Ablauf „Passwort vergessen“', async () => {
    const { auth, fire } = setup();
    expect((await auth.state()).user).toBeNull();
    const states: unknown[] = [];
    const unsubscribe = auth.onChange((state) => states.push(state));

    fire('SIGNED_IN', session());
    fire('PASSWORD_RECOVERY', session());
    fire('TOKEN_REFRESHED', session());
    fire('USER_UPDATED', session());
    fire('SIGNED_OUT', null);
    unsubscribe();
    fire('SIGNED_IN', session());

    expect(states).toEqual([
      { user: { id: USER_ID, email: 'muster@example.com' }, passwordRecovery: false },
      { user: { id: USER_ID, email: 'muster@example.com' }, passwordRecovery: true },
      { user: { id: USER_ID, email: 'muster@example.com' }, passwordRecovery: true },
      { user: { id: USER_ID, email: 'muster@example.com' }, passwordRecovery: false },
      {
        user: null,
        passwordRecovery: false,
        previousUser: { id: USER_ID, email: 'muster@example.com' },
      },
    ]);
  });

  it('Konten ohne E-Mail haben email = null', async () => {
    const { auth } = setup({ user: { id: USER_ID } });
    expect((await auth.state()).user?.email).toBeNull();
  });
});

const KNOWN: KnownUser = { id: USER_ID as Id, email: 'muster@example.com', offlineAccess: true };
/** Abgelaufene Sitzung ohne Netz: Die Bibliothek kann sie nicht erneuern. */
const offline = () =>
  new SessionResult({
    data: { session: null },
    error: new AuthRetryableFetchError('Failed to fetch', 0),
  });

describe('[FA-KON-02] [NFA-KOM-04] Angemeldet bleiben ohne Netz', () => {
  it('bleibt angemeldet, wenn die Sitzung offline nicht erneuert werden kann', async () => {
    const { auth } = setup(offline(), undefined, null, memoryKnownUsers(KNOWN));
    expect((await auth.state()).user).toEqual({ id: USER_ID, email: 'muster@example.com' });
  });

  it('merkt sich den Nutzer jeder gültigen Sitzung', async () => {
    const { auth, known, fire } = setup(session());
    await auth.state();
    expect(known.stored()).toEqual(KNOWN);
    fire('SIGNED_IN', session('neu@example.com'));
    await vi.waitFor(() => {
      expect(known.stored()?.email).toBe('neu@example.com');
    });
  });

  it('lässt offline niemanden herein, der hier nie angemeldet war', async () => {
    const { auth } = setup(offline());
    expect((await auth.state()).user).toBeNull();
  });

  it('lässt offline niemanden herein, der abgemeldet wurde', async () => {
    const known = memoryKnownUsers({ ...KNOWN, offlineAccess: false });
    const { auth } = setup(offline(), undefined, null, known);
    expect(await auth.state()).toEqual({
      user: null,
      passwordRecovery: false,
      previousUser: { id: USER_ID, email: 'muster@example.com' },
    });
  });

  it('[FA-KON-10] lehnt der Server die Sitzung ab, kommt die Anmeldeseite und offline ist gesperrt', async () => {
    const rejected = new SessionResult({
      data: { session: null },
      error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });
    const { auth, fire, known } = setup(rejected, undefined, null, memoryKnownUsers(KNOWN));
    expect((await auth.state()).user).toBeNull();
    expect(known.stored()?.offlineAccess).toBe(false);

    const states: unknown[] = [];
    auth.onChange((state) => states.push(state));
    fire('SIGNED_OUT', null);
    expect(states).toEqual([
      {
        user: null,
        passwordRecovery: false,
        previousUser: { id: USER_ID, email: 'muster@example.com' },
      },
    ]);
    await vi.waitFor(() => {
      expect(known.stored()?.offlineAccess).toBe(false);
    });
  });

  it('übergeht die erste Meldung der Bibliothek; den Startzustand bestimmt state()', async () => {
    const { auth, fire } = setup(offline(), undefined, null, memoryKnownUsers(KNOWN));
    const states: unknown[] = [];
    auth.onChange((state) => states.push(state));
    fire('INITIAL_SESSION', null);
    expect(states).toEqual([]);
    expect((await auth.state()).user?.id).toBe(USER_ID);
  });

  it('wartet ohne Netz nicht, bis die Bibliothek aufgibt', async () => {
    let finish: (value: unknown) => void = () => undefined;
    const fake = fakeClient();
    fake.client.getSession.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }) as never,
    );
    const env = {
      appUrl: 'https://schwanti.github.io/Zeltzeit/',
      fetch: vi.fn(),
      cleanUrl: vi.fn(),
      readRedirectError: () => null,
      offlineOrSlow: () => Promise.resolve(),
    };
    const known = memoryKnownUsers(KNOWN);
    const auth = createSupabaseAuth(CONFIG, fake.client as unknown as AuthClient, known.store, env);
    expect((await auth.state()).user?.id).toBe(USER_ID);

    // Später lehnt der Server die Sitzung ab: Anmeldeseite (FA-KON-10).
    const states: unknown[] = [];
    auth.onChange((state) => states.push(state));
    finish({
      data: { session: null },
      error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });
    await vi.waitFor(() => {
      expect(states).toEqual([
        {
          user: null,
          passwordRecovery: false,
          previousUser: { id: USER_ID, email: 'muster@example.com' },
        },
      ]);
    });
    expect(known.stored()?.offlineAccess).toBe(false);
  });

  it('wartet nicht auf das Netz, wenn offline niemand angemeldet bleiben darf', async () => {
    const { auth, env } = setup(offline());
    env.offlineOrSlow.mockReturnValue(Promise.resolve());
    expect((await auth.state()).user).toBeNull();
  });

  it('[FA-KON-03] Abmelden geht auch offline und sperrt danach', async () => {
    const { auth, client, fire, known } = setup(null, undefined, null, memoryKnownUsers(KNOWN));
    client.signOut
      .mockResolvedValueOnce({ error: new AuthRetryableFetchError('Failed to fetch', 0) } as never)
      .mockImplementationOnce(() => {
        fire('SIGNED_OUT', null);
        return Promise.resolve({ data: {}, error: null });
      });
    await auth.signOut();
    expect(client.signOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
    await vi.waitFor(() => {
      expect(known.stored()?.offlineAccess).toBe(false);
    });
  });
});

describe('[FA-KON-01] Fehler beim Rücksprung von Google oder aus E-Mail-Links', () => {
  it.each([
    ['unexpected_failure', 'provider_failed'],
    ['server_error', 'provider_failed'],
    ['otp_expired', 'link_expired'],
    ['access_denied', null],
    [null, null],
  ] as const)('%s → %s', async (raw, code) => {
    const { auth, env } = setup(null, undefined, raw);
    expect(auth.redirectError()).toBe(code);
    await auth.state();
    expect(env.cleanUrl).toHaveBeenCalled();
  });
});

describe('[FA-KON-01] Anmelden', () => {
  it('Google leitet mit Rückkehr zur App weiter', async () => {
    const { auth, client } = setup();
    await auth.signInWithGoogle();
    expect(client.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'https://schwanti.github.io/Zeltzeit/' },
    });
  });

  it('E-Mail und Passwort, mit bereinigter Adresse', async () => {
    const { auth, client } = setup();
    await auth.signInWithPassword(' muster@example.com ', 'geheim-geheim');
    expect(client.signInWithPassword).toHaveBeenCalledWith({
      email: 'muster@example.com',
      password: 'geheim-geheim',
    });
  });

  it('übersetzt Fehler aus Supabase', async () => {
    const { auth, client } = setup();
    client.signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
    } as never);
    await expect(auth.signInWithPassword('a@example.com', 'x')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    client.signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(auth.signOut()).rejects.toMatchObject({ code: 'network' });
  });

  it.each([
    [new AuthApiError('x', 400, 'email_not_confirmed'), 'email_not_confirmed'],
    [new AuthApiError('x', 422, 'user_already_exists'), 'user_exists'],
    [new AuthApiError('x', 422, 'email_exists'), 'user_exists'],
    [new AuthApiError('x', 422, 'signup_disabled'), 'signup_disabled'],
    [new AuthApiError('x', 429, 'over_email_send_rate_limit'), 'rate_limited'],
    [new AuthApiError('x', 429, 'over_request_rate_limit'), 'rate_limited'],
    [new AuthApiError('x', 500, 'irgendwas'), 'unknown'],
    [new AuthApiError('x', 500, undefined), 'unknown'],
    [new AuthWeakPasswordError('x', 422, ['length']), 'weak_password'],
    [new AuthRetryableFetchError('x', 0), 'network'],
    [new Error('x'), 'unknown'],
  ] as const)('toAuthError %#', (error, code) => {
    const result = toAuthError(error);
    expect(result).toBeInstanceOf(AuthError);
    expect(result.code).toBe(code);
  });
});

describe('[FA-KON-09] [FA-KON-08] Registrieren und Passwort', () => {
  it('Registrieren mit Bestätigung per E-Mail oder direkter Anmeldung', async () => {
    const { auth, client } = setup();
    expect(await auth.signUp('neu@example.com', 'lang-genug-1')).toBe('confirm_email');
    expect(client.signUp).toHaveBeenCalledWith({
      email: 'neu@example.com',
      password: 'lang-genug-1',
      options: { emailRedirectTo: 'https://schwanti.github.io/Zeltzeit/' },
    });
    client.signUp.mockResolvedValueOnce({
      data: { session: session(), user: null },
      error: null,
    } as never);
    expect(await auth.signUp('neu@example.com', 'lang-genug-1')).toBe('signed_in');
  });

  it('Registrieren meldet Fehler', async () => {
    const { auth, client } = setup();
    client.signUp.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: new AuthApiError('x', 422, 'signup_disabled'),
    } as never);
    await expect(auth.signUp('a@example.com', 'lang-genug-1')).rejects.toMatchObject({
      code: 'signup_disabled',
    });
    client.signUp.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(auth.signUp('a@example.com', 'lang-genug-1')).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('Passwort zurücksetzen und neu setzen', async () => {
    const { auth, client } = setup();
    await auth.requestPasswordReset(' muster@example.com');
    expect(client.resetPasswordForEmail).toHaveBeenCalledWith('muster@example.com', {
      redirectTo: 'https://schwanti.github.io/Zeltzeit/',
    });
    await auth.updatePassword('neues-passwort-1');
    expect(client.updateUser).toHaveBeenCalledWith({ password: 'neues-passwort-1' });
  });
});

describe('[FA-KON-05] Registrierung erlaubt?', () => {
  const response = (body: unknown, ok = true) =>
    Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

  it('fragt die Einstellungen von Supabase ab', async () => {
    const fetchMock = vi.fn(() => response({ disable_signup: false }));
    const { auth } = setup(null, fetchMock);
    expect(await auth.signupMode()).toBe('all');
    expect(fetchMock).toHaveBeenCalledWith('https://beispiel.supabase.co/auth/v1/settings', {
      headers: { apikey: 'oeffentlich' },
    });
  });

  it('ohne eigenen E-Mail-Dienst nur über Google', async () => {
    const { auth } = setup(
      null,
      vi.fn(() => response({ disable_signup: false })),
      null,
      memoryKnownUsers(),
      { ...CONFIG, emailSignup: false },
    );
    expect(await auth.signupMode()).toBe('google');
  });

  it.each([
    ['gesperrt', () => response({ disable_signup: true })],
    ['Serverfehler', () => response({}, false)],
    ['kein Netz', () => Promise.reject(new TypeError('offline'))],
  ])('%s: nicht erlaubt', async (_name, impl) => {
    const { auth } = setup(null, vi.fn(impl));
    expect(await auth.signupMode()).toBe('closed');
  });
});

describe('createAuthClient', () => {
  it('erzeugt einen Supabase-Client', () => {
    const client = createAuthClient(CONFIG);
    expect(typeof client.signInWithOAuth).toBe('function');
  });
});

describe('Lokaler Modus', () => {
  it('ist immer als lokaler Nutzer angemeldet und tut sonst nichts', async () => {
    const id = '01900000-0000-7000-8000-00000000beef' as Id;
    const auth = createLocalAuth(id);
    expect(await auth.state()).toEqual({ user: { id, email: null }, passwordRecovery: false });
    auth.onChange(() => undefined)();
    await auth.signInWithGoogle();
    await auth.signInWithPassword('a', 'b');
    expect(await auth.signUp('a', 'b')).toBe('signed_in');
    await auth.requestPasswordReset('a');
    await auth.updatePassword('a');
    await auth.signOut();
    expect(await auth.signupMode()).toBe('closed');
  });
});

describe('browserEnvironment', () => {
  it('kennt die Adresse der App und entfernt ?code= nach der Anmeldung', () => {
    window.history.replaceState(null, '', '/Zeltzeit/?code=abc&x=1#/feste');
    const env = browserEnvironment();
    expect(env.appUrl).toBe('http://localhost:3000/Zeltzeit/');
    expect(env.readRedirectError()).toBeNull();
    env.cleanUrl();
    expect(window.location.search).toBe('?x=1');
    expect(window.location.hash).toBe('#/feste');
    env.cleanUrl();
    expect(window.location.search).toBe('?x=1');
  });

  it('liest Fehler aus Adresse und Hash und räumt beides auf', () => {
    window.history.replaceState(
      null,
      '',
      '/Zeltzeit/?error=server_error&error_code=unexpected_failure&error_description=x#error=server_error&error_code=unexpected_failure',
    );
    const env = browserEnvironment();
    expect(env.readRedirectError()).toBe('unexpected_failure');
    env.cleanUrl();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/Zeltzeit/#error=access_denied&sb=');
    expect(browserEnvironment().readRedirectError()).toBe('access_denied');
  });

  it('[FA-KON-02] wartet ohne Netz nicht und mit Netz höchstens kurz', async () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, 'onLine', 'get');
    const resolved = vi.fn();
    online.mockReturnValue(false);
    await browserEnvironment().offlineOrSlow().then(resolved);
    expect(resolved).toHaveBeenCalledTimes(1);

    online.mockReturnValue(true);
    void browserEnvironment().offlineOrSlow().then(resolved);
    await vi.advanceTimersByTimeAsync(SESSION_WAIT_MS - 1);
    expect(resolved).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
    online.mockRestore();
  });

  it('nutzt fetch des Browsers', async () => {
    const spy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('{}'));
    await browserEnvironment().fetch('https://beispiel.supabase.co/auth/v1/settings');
    expect(spy).toHaveBeenCalledWith('https://beispiel.supabase.co/auth/v1/settings');
    spy.mockRestore();
  });
});

describe('[FA-KON-07] Konto löschen', () => {
  const active = { ...session(), access_token: 'jwt' };

  it('löscht erst auf dem Server, dann auf dem Gerät, und vergisst das Konto', async () => {
    const steps: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(() => {
      steps.push('server');
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    const { auth, client, fire, known } = setup(active, fetchMock);
    await auth.state();
    expect(known.stored()).not.toBeNull();
    client.signOut.mockImplementationOnce(() => {
      steps.push('abmelden');
      fire('SIGNED_OUT', null);
      return Promise.resolve({ data: {}, error: null });
    });
    const states: unknown[] = [];
    auth.onChange((state) => states.push(state));

    await auth.deleteAccount(() => {
      steps.push('gerät');
      return Promise.resolve();
    });

    expect(steps).toEqual(['server', 'gerät', 'abmelden']);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://beispiel.supabase.co/rest/v1/rpc/delete_account');
    expect(init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer jwt' } });
    expect(client.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(known.stored()).toBeNull();
    expect(states).toEqual([
      { user: null, passwordRecovery: false, previousUser: null, accountDeleted: true },
    ]);

    // Eine neue Anmeldung setzt den Hinweis zurück.
    fire('SIGNED_IN', session());
    fire('SIGNED_OUT', null);
    expect(states.at(-1)).not.toHaveProperty('accountDeleted');
  });

  it('meldet auch ab, wenn das Aufräumen auf dem Gerät scheitert', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { auth, client } = setup(active, () =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    await auth.deleteAccount(() => Promise.reject(new Error('kaputt')));
    expect(client.signOut).toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it.each([
    ['Server lehnt ab', () => Promise.resolve(new Response('', { status: 500 })), 'unknown'],
    ['kein Netz', () => Promise.reject(new TypeError('Failed to fetch')), 'network'],
  ])('ändert nichts, wenn das Löschen scheitert: %s', async (_name, fetchImpl, code) => {
    const { auth, client, known } = setup(active, fetchImpl);
    await auth.state();
    const removeLocalData = vi.fn(() => Promise.resolve());
    await expect(auth.deleteAccount(removeLocalData)).rejects.toMatchObject({ code });
    expect(removeLocalData).not.toHaveBeenCalled();
    expect(client.signOut).not.toHaveBeenCalled();
    expect(known.stored()).not.toBeNull();
  });

  it('geht ohne erneuerbare Sitzung nicht (offline)', async () => {
    const { auth } = setup(offline(), undefined, null, memoryKnownUsers(KNOWN));
    await expect(auth.deleteAccount(() => Promise.resolve())).rejects.toMatchObject({
      code: 'network',
    });
  });
});
