import { AuthError, type AuthErrorCode } from '@zeltzeit/core';
import { t, type MessageKey } from '../../i18n/index.ts';

const KEYS: Record<AuthErrorCode, MessageKey> = {
  invalid_credentials: 'auth.error.invalid_credentials',
  email_not_confirmed: 'auth.error.email_not_confirmed',
  weak_password: 'auth.error.weak_password',
  user_exists: 'auth.error.user_exists',
  signup_disabled: 'auth.error.signup_disabled',
  rate_limited: 'auth.error.rate_limited',
  provider_failed: 'auth.error.provider_failed',
  link_expired: 'auth.error.link_expired',
  network: 'auth.error.network',
  unknown: 'auth.error.unknown',
};

/** Verständliche Meldung zu einem Anmeldefehler (NFA-BED-05). */
export function authErrorText(error: unknown): string {
  return t(KEYS[error instanceof AuthError ? error.code : 'unknown']);
}
