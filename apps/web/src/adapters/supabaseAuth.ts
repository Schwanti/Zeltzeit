/**
 * Anmeldung über Supabase Auth (ADR 0011): Google (OAuth mit PKCE) sowie E-Mail und
 * Passwort. Setzt den Port `AuthPort` um; Fehler werden zu `AuthError` mit festen Codes.
 *
 * Der Client wird hereingereicht, damit Tests ohne Netzwerk auskommen.
 */
import {
  GoTrueClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthWeakPasswordError,
  type Session,
} from '@supabase/auth-js';
import {
  AuthError,
  type AuthErrorCode,
  type AuthPort,
  type AuthState,
  type AuthUser,
  type Id,
} from '@zeltzeit/core';

export interface SupabaseConfig {
  readonly url: string;
  readonly anonKey: string;
  /**
   * Ob Konten mit E-Mail und Passwort angelegt werden können. Braucht einen eigenen
   * E-Mail-Dienst in Supabase (docs/SUPABASE.md, Abschnitt 7).
   */
  readonly emailSignup: boolean;
}

/** Die Teile des Supabase-Clients, die die App braucht. */
export type AuthClient = Pick<
  GoTrueClient,
  | 'getSession'
  | 'onAuthStateChange'
  | 'signInWithOAuth'
  | 'signInWithPassword'
  | 'signUp'
  | 'resetPasswordForEmail'
  | 'updateUser'
  | 'signOut'
>;

export function createAuthClient(config: SupabaseConfig): AuthClient {
  return new GoTrueClient({
    url: `${config.url}/auth/v1`,
    headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` },
    storageKey: 'zeltzeit-auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  });
}

const API_CODES: Record<string, AuthErrorCode> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  weak_password: 'weak_password',
  user_already_exists: 'user_exists',
  email_exists: 'user_exists',
  signup_disabled: 'signup_disabled',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
};

/** Übersetzt Fehler aus Supabase in die festen Codes der App. */
export function toAuthError(error: unknown): AuthError {
  if (isAuthWeakPasswordError(error)) return new AuthError('weak_password');
  if (isAuthRetryableFetchError(error)) return new AuthError('network');
  if (isAuthApiError(error)) {
    return new AuthError((error.code ? API_CODES[error.code] : undefined) ?? 'unknown');
  }
  if (error instanceof TypeError) return new AuthError('network');
  return new AuthError('unknown');
}

const toUser = (session: Session | null): AuthUser | null =>
  session ? { id: session.user.id as Id, email: session.user.email ?? null } : null;

/**
 * Das Konto, das zuletzt auf diesem Gerät angemeldet war (FA-KON-02, FA-KON-10). Ohne
 * Token, nur Nutzer-ID und E-Mail. `offlineAccess`: Die App darf ohne Netz für dieses
 * Konto öffnen. Abmelden und eine vom Server abgelehnte Sitzung nehmen das zurück.
 */
export interface KnownUser extends AuthUser {
  readonly offlineAccess: boolean;
}

export interface KnownUserStore {
  load(): Promise<KnownUser | null>;
  save(user: KnownUser): Promise<void>;
  /** Nach dem Löschen des Kontos (FA-KON-07). */
  clear(): Promise<void>;
}

interface Environment {
  /** Adresse, zu der Google und E-Mail-Links zurückführen (Basis der App). */
  readonly appUrl: string;
  readonly fetch: typeof fetch;
  /** Entfernt `?code=…` und Fehlerangaben nach der Anmeldung aus der Adresse. */
  readonly cleanUrl: () => void;
  /** Fehlercode, mit dem Supabase zurückgeleitet hat (`error_code` bzw. `error`). */
  readonly readRedirectError: () => string | null;
  /** Erfüllt sofort ohne Netz, sonst nach kurzer Wartezeit auf den Server. */
  readonly offlineOrSlow: () => Promise<void>;
}

/** So lange wartet die App beim Start höchstens auf die Erneuerung der Sitzung. */
export const SESSION_WAIT_MS = 3000;

const URL_PARAMS = ['code', 'error', 'error_code', 'error_description'];

/** Fehler stehen je nach Ablauf in der Abfrage (`?error=…`) oder im Hash (`#error=…`). */
function redirectParams(): URLSearchParams[] {
  const hash = window.location.hash.startsWith('#error') ? window.location.hash.slice(1) : '';
  return [new URLSearchParams(window.location.search), new URLSearchParams(hash)];
}

/** Rohe Fehlercodes von Supabase; ein Abbruch durch den Nutzer ist kein Fehler. */
const REDIRECT_CODES: Record<string, AuthErrorCode | null> = {
  access_denied: null,
  otp_expired: 'link_expired',
  flow_state_expired: 'link_expired',
  flow_state_not_found: 'link_expired',
};

export function browserEnvironment(): Environment {
  return {
    appUrl: `${window.location.origin}${window.location.pathname}`,
    fetch: (...args) => window.fetch(...args),
    cleanUrl: () => {
      const url = new URL(window.location.href);
      const dirty =
        URL_PARAMS.some((name) => url.searchParams.has(name)) || url.hash.startsWith('#error');
      if (!dirty) return;
      URL_PARAMS.forEach((name) => {
        url.searchParams.delete(name);
      });
      if (url.hash.startsWith('#error')) url.hash = '';
      window.history.replaceState(window.history.state, '', url.toString());
    },
    offlineOrSlow: () =>
      new Promise((resolve) => {
        if (!navigator.onLine) resolve();
        else setTimeout(resolve, SESSION_WAIT_MS);
      }),
    readRedirectError: () => {
      for (const params of redirectParams()) {
        const code = params.get('error_code') ?? params.get('error');
        if (code) return code;
      }
      return null;
    },
  };
}

export function createSupabaseAuth(
  config: SupabaseConfig,
  client: AuthClient,
  knownUsers: KnownUserStore,
  env: Environment = browserEnvironment(),
): AuthPort {
  let current: AuthState = { user: null, passwordRecovery: false };
  // Vor dem Aufräumen der Adresse lesen (FA-KON-01: Fehler nicht verschlucken).
  const rawRedirectError = env.readRedirectError();
  const redirectError: AuthErrorCode | null =
    rawRedirectError === null
      ? null
      : rawRedirectError in REDIRECT_CODES
        ? (REDIRECT_CODES[rawRedirectError] ?? null)
        : 'provider_failed';
  const listeners = new Set<(state: AuthState) => void>();
  const emit = (next: AuthState) => {
    current = next;
    listeners.forEach((listener) => {
      listener(next);
    });
  };

  // Das zuletzt angemeldete Konto. Änderungen vor dem Laden werden danach auf den
  // gespeicherten Wert angewandt, damit ein alter Wert keinen neuen überschreibt.
  type KnownChange = (previous: KnownUser | null) => KnownUser | null;
  let known: KnownUser | null = null;
  let loaded = false;
  const early: KnownChange[] = [];
  const save = (next: KnownUser | null) =>
    next ? knownUsers.save(next).catch(() => undefined) : Promise.resolve();
  const knownLoaded = knownUsers
    .load()
    .catch(() => null)
    .then((stored) => {
      loaded = true;
      known = early.reduce<KnownUser | null>((value, change) => change(value), stored);
      return early.length > 0 ? save(known) : undefined;
    });
  const updateKnown = (change: KnownChange) => {
    known = change(known);
    if (loaded) void save(known);
    else early.push(change);
  };
  let accountDeleted = false;
  const remember = (user: AuthUser) => {
    accountDeleted = false;
    updateKnown(() => ({ ...user, offlineAccess: true }));
  };
  /** Ab jetzt nur noch mit gültiger Sitzung vom Server (FA-KON-10). */
  const revokeOfflineAccess = () => {
    updateKnown((previous) =>
      previous?.offlineAccess ? { ...previous, offlineAccess: false } : previous,
    );
  };
  const previousUser = (): AuthUser | null => (known ? { id: known.id, email: known.email } : null);
  const signedOut = (): AuthState => ({
    user: null,
    passwordRecovery: false,
    previousUser: previousUser(),
    ...(accountDeleted ? { accountDeleted } : {}),
  });

  client.onAuthStateChange((event, session) => {
    // Den Startzustand bestimmt `ready`: Offline meldet die Bibliothek hier `null`, obwohl
    // die Sitzung gespeichert bleibt (FA-KON-02).
    if (event === 'INITIAL_SESSION') return;
    const user = toUser(session);
    if (user === null) {
      revokeOfflineAccess();
      emit(signedOut());
      return;
    }
    remember(user);
    const passwordRecovery =
      event === 'PASSWORD_RECOVERY' || (current.passwordRecovery && event !== 'USER_UPDATED');
    emit({ user, passwordRecovery });
  });

  // Offline wiederholt die Bibliothek die Erneuerung bis zu 30 Sekunden. So lange wartet
  // die App nicht: Ohne Netz öffnet sie sofort, bei langsamem Netz nach kurzer Zeit für
  // das zuletzt angemeldete Konto (FA-KON-02). Die Antwort des Servers gilt trotzdem.
  let settled = false;
  const sessionLoaded = Promise.all([client.getSession(), knownLoaded]).then(
    ([{ data, error }]) => {
      env.cleanUrl();
      const user = toUser(data.session);
      let next: AuthState;
      if (user) {
        remember(user);
        next = { ...current, user };
      } else if (isAuthRetryableFetchError(error) && known?.offlineAccess) {
        // Kein Netz oder Server nicht erreichbar: Die Sitzung ist noch gespeichert, nur
        // nicht erneuert. Abgeglichen wird, sobald der Server wieder antwortet.
        next = { ...current, user: { id: known.id, email: known.email } };
      } else {
        // Keine Sitzung mehr gespeichert oder vom Server abgelehnt (FA-KON-10).
        revokeOfflineAccess();
        next = { ...signedOut(), passwordRecovery: current.passwordRecovery };
      }
      if (!settled) {
        settled = true;
        current = next;
      } else if (next.user?.id !== current.user?.id) {
        emit(next);
      }
    },
  );
  const offlineStart = knownLoaded
    .then(() => (known?.offlineAccess ? env.offlineOrSlow() : new Promise<void>(() => undefined)))
    .then(() => {
      if (settled || !known?.offlineAccess) return;
      settled = true;
      current = { ...current, user: { id: known.id, email: known.email } };
    });
  const ready = Promise.race([sessionLoaded, offlineStart]);

  const run = async (work: () => Promise<{ error: unknown }>) => {
    let result: { error: unknown };
    try {
      result = await work();
    } catch (error) {
      throw toAuthError(error);
    }
    if (result.error) throw toAuthError(result.error);
  };

  return {
    async state() {
      await ready;
      return current;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    signInWithGoogle: () =>
      run(() =>
        client.signInWithOAuth({ provider: 'google', options: { redirectTo: env.appUrl } }),
      ),
    signInWithPassword: (email, password) =>
      run(() => client.signInWithPassword({ email: email.trim(), password })),
    async signUp(email, password) {
      let result: Awaited<ReturnType<AuthClient['signUp']>>;
      try {
        result = await client.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: env.appUrl },
        });
      } catch (error) {
        throw toAuthError(error);
      }
      if (result.error) throw toAuthError(result.error);
      return result.data.session ? 'signed_in' : 'confirm_email';
    },
    requestPasswordReset: (email) =>
      run(() => client.resetPasswordForEmail(email.trim(), { redirectTo: env.appUrl })),
    updatePassword: (password) => run(() => client.updateUser({ password })),
    // Ohne Netz kann der Server die Sitzung nicht widerrufen; abgemeldet wird dieses
    // Gerät trotzdem (FA-KON-03).
    signOut: () =>
      run(async () => {
        const result = await client.signOut();
        if (isAuthRetryableFetchError(result.error)) return client.signOut({ scope: 'local' });
        return result;
      }),
    async deleteAccount(removeLocalData) {
      let response: Response;
      try {
        const { data, error } = await client.getSession();
        if (!data.session) throw toAuthError(error);
        response = await env.fetch(`${config.url}/rest/v1/rpc/delete_account`, {
          method: 'POST',
          headers: {
            apikey: config.anonKey,
            Authorization: `Bearer ${data.session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        });
      } catch (caught) {
        throw caught instanceof AuthError ? caught : toAuthError(caught);
      }
      if (!response.ok) throw new AuthError('unknown');

      // Ab hier gibt es das Konto nicht mehr: Aufräumen darf das Abmelden nicht verhindern.
      await removeLocalData().catch((caught: unknown) => {
        console.error('Lokale Daten nach dem Löschen des Kontos nicht entfernt', caught);
      });
      await knownLoaded;
      known = null;
      await knownUsers.clear().catch(() => undefined);
      accountDeleted = true;
      // `local` entfernt die Sitzung zuerst von diesem Gerät; dass der Server sie nicht mehr
      // kennt, ist zu erwarten. Die Bibliothek meldet danach `SIGNED_OUT`.
      await client.signOut({ scope: 'local' }).catch(() => undefined);
    },
    redirectError: () => redirectError,
    async signupMode() {
      try {
        const response = await env.fetch(`${config.url}/auth/v1/settings`, {
          headers: { apikey: config.anonKey },
        });
        if (!response.ok) return 'closed';
        const settings = (await response.json()) as { disable_signup?: boolean };
        if (settings.disable_signup === true) return 'closed';
        return config.emailSignup ? 'all' : 'google';
      } catch {
        return 'closed';
      }
    },
  };
}

/**
 * Lokaler Modus ohne Server (nur Entwicklung und E2E-Tests): immer angemeldet als
 * lokaler Nutzer dieses Geräts, kein Netzwerk.
 */
export function createLocalAuth(userId: Id): AuthPort {
  const state: AuthState = { user: { id: userId, email: null }, passwordRecovery: false };
  const nothing = () => Promise.resolve();
  return {
    state: () => Promise.resolve(state),
    onChange: () => () => undefined,
    signInWithGoogle: nothing,
    signInWithPassword: nothing,
    signUp: () => Promise.resolve('signed_in'),
    requestPasswordReset: nothing,
    updatePassword: nothing,
    signOut: nothing,
    deleteAccount: nothing,
    signupMode: () => Promise.resolve('closed'),
    redirectError: () => null,
  };
}
