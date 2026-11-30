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

interface Environment {
  /** Adresse, zu der Google und E-Mail-Links zurückführen (Basis der App). */
  readonly appUrl: string;
  readonly fetch: typeof fetch;
  /** Entfernt `?code=…` und Fehlerangaben nach der Anmeldung aus der Adresse. */
  readonly cleanUrl: () => void;
  /** Fehlercode, mit dem Supabase zurückgeleitet hat (`error_code` bzw. `error`). */
  readonly readRedirectError: () => string | null;
}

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

  client.onAuthStateChange((event, session) => {
    const passwordRecovery =
      event === 'PASSWORD_RECOVERY' || (current.passwordRecovery && event !== 'USER_UPDATED');
    emit({ user: toUser(session), passwordRecovery: passwordRecovery && session !== null });
  });

  const ready = client.getSession().then(({ data }) => {
    env.cleanUrl();
    current = { ...current, user: toUser(data.session) };
  });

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
    signOut: () => run(() => client.signOut()),
    redirectError: () => redirectError,
    async signupAllowed() {
      try {
        const response = await env.fetch(`${config.url}/auth/v1/settings`, {
          headers: { apikey: config.anonKey },
        });
        if (!response.ok) return false;
        const settings = (await response.json()) as { disable_signup?: boolean };
        return settings.disable_signup !== true;
      } catch {
        return false;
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
    signupAllowed: () => Promise.resolve(false),
    redirectError: () => null,
  };
}
