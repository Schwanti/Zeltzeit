/**
 * Anmeldung im Speicher für Tests (ADR 0011). Konten werden mit `addAccount` angelegt;
 * Fehlerfälle lassen sich mit `failNext` erzwingen.
 */
import type { Id } from '../domain/model.ts';
import {
  AuthError,
  type AuthErrorCode,
  type AuthPort,
  type AuthState,
  type AuthUser,
  type SignupMode,
} from '../ports/index.ts';

/** Wie ein echter Dienst: Fehler kommen als abgelehntes Promise, nie synchron. */
function settle<T>(work: () => T): Promise<T> {
  try {
    return Promise.resolve(work());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

interface Account {
  readonly user: AuthUser;
  password: string;
  confirmed: boolean;
}

export class MemoryAuth implements AuthPort {
  private current: AuthState = { user: null, passwordRecovery: false };
  private readonly accounts = new Map<string, Account>();
  private readonly listeners = new Set<(state: AuthState) => void>();
  private nextError: AuthErrorCode | null = null;
  private nextUserNumber = 1;

  /** Ob neue Konten erlaubt sind (FA-KON-05). */
  signup: SignupMode = 'all';
  /** Mit Bestätigung per E-Mail registrieren (Standard wie in Supabase). */
  confirmEmail = true;
  readonly googleSignIns: number[] = [];
  readonly resetRequests: string[] = [];
  /** Fehler vom Rücksprung der Anmeldung, z. B. `provider_failed`. */
  redirectErrorCode: AuthErrorCode | null = null;

  addAccount(email: string, password: string, id?: Id): AuthUser {
    const user = { id: id ?? this.newId(), email };
    this.accounts.set(email, { user, password, confirmed: true });
    return user;
  }

  /** Simuliert eine gespeicherte Sitzung oder die Rückkehr von Google. */
  signInAs(user: AuthUser, passwordRecovery = false): void {
    this.emit({ user, passwordRecovery });
  }

  failNext(code: AuthErrorCode): void {
    this.nextError = code;
  }

  passwordOf(email: string): string | undefined {
    return this.accounts.get(email)?.password;
  }

  state(): Promise<AuthState> {
    return Promise.resolve(this.current);
  }

  onChange(listener: (state: AuthState) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  signInWithGoogle(): Promise<void> {
    return settle(() => {
      this.throwIfFailing();
      this.googleSignIns.push(Date.now());
      return;
    });
  }

  signInWithPassword(email: string, password: string): Promise<void> {
    return settle(() => {
      this.throwIfFailing();
      const account = this.accounts.get(email);
      if (account?.password !== password) throw new AuthError('invalid_credentials');
      if (!account.confirmed) throw new AuthError('email_not_confirmed');
      this.emit({ user: account.user, passwordRecovery: false });
      return;
    });
  }

  signUp(email: string, password: string): Promise<'confirm_email' | 'signed_in'> {
    return settle(() => {
      this.throwIfFailing();
      if (this.signup !== 'all') throw new AuthError('signup_disabled');
      if (this.accounts.has(email)) throw new AuthError('user_exists');
      if (password.length < 10) throw new AuthError('weak_password');
      const user = { id: this.newId(), email };
      this.accounts.set(email, { user, password, confirmed: !this.confirmEmail });
      if (this.confirmEmail) return 'confirm_email' as const;
      this.emit({ user, passwordRecovery: false });
      return 'signed_in' as const;
    });
  }

  requestPasswordReset(email: string): Promise<void> {
    return settle(() => {
      this.throwIfFailing();
      this.resetRequests.push(email);
      return;
    });
  }

  updatePassword(password: string): Promise<void> {
    return settle(() => {
      this.throwIfFailing();
      const email = this.current.user?.email;
      const account = email ? this.accounts.get(email) : undefined;
      if (!account) throw new AuthError('unknown');
      if (password.length < 10) throw new AuthError('weak_password');
      account.password = password;
      this.emit({ user: account.user, passwordRecovery: false });
      return;
    });
  }

  signOut(): Promise<void> {
    this.endSession();
    return Promise.resolve();
  }

  async deleteAccount(removeLocalData: () => Promise<void>): Promise<void> {
    this.throwIfFailing();
    const email = this.current.user?.email;
    if (!email) throw new AuthError('unknown');
    this.accounts.delete(email);
    await removeLocalData();
    this.emit({ user: null, passwordRecovery: false, previousUser: null, accountDeleted: true });
  }

  /** Simuliert eine Sitzung, die der Server ablehnt, z. B. widerrufen (FA-KON-10). */
  endSession(): void {
    this.emit({ user: null, passwordRecovery: false, previousUser: this.current.user });
  }

  signupMode(): Promise<SignupMode> {
    return Promise.resolve(this.signup);
  }

  redirectError(): AuthErrorCode | null {
    return this.redirectErrorCode;
  }

  private newId(): Id {
    const n = String(this.nextUserNumber++).padStart(12, '0');
    return `0a0a0a0a-0000-4000-8000-${n}` as Id;
  }

  private throwIfFailing(): void {
    const code = this.nextError;
    this.nextError = null;
    if (code) throw new AuthError(code);
  }

  private emit(state: AuthState): void {
    this.current = state;
    this.listeners.forEach((listener) => {
      listener(state);
    });
  }
}
