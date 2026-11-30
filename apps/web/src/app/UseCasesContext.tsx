/**
 * Stellt die Use Cases der Oberfläche bereit (ADR 0009). Features greifen nur über
 * `useUseCases()` auf Daten zu, nie direkt auf Adapter oder Datenbank.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { UseCases } from '@zeltzeit/core';

const UseCasesContext = createContext<UseCases | null>(null);

export function UseCasesProvider({
  useCases,
  children,
}: {
  readonly useCases: UseCases;
  readonly children: ReactNode;
}) {
  return <UseCasesContext value={useCases}>{children}</UseCasesContext>;
}

export function useUseCases(): UseCases {
  const useCases = useContext(UseCasesContext);
  if (!useCases) throw new Error('useUseCases() braucht einen <UseCasesProvider> darüber');
  return useCases;
}
