/** Zugriff auf die Anmeldung für Oberflächenteile wie „Abmelden“ (ADR 0011). */
import type { AuthPort, AuthUser, DeleteAccount } from '@zeltzeit/core';
import { createContext, useContext, type ReactNode } from 'react';

export interface AuthContextValue {
  readonly auth: AuthPort;
  readonly user: AuthUser;
  /** Konto löschen (FA-KON-07); `null` ohne Server. */
  readonly deleteAccount: DeleteAccount | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  value,
  children,
}: {
  readonly value: AuthContextValue;
  readonly children: ReactNode;
}) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** `null` außerhalb der Anmeldung, z. B. in einzelnen Komponententests. */
export function useAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
