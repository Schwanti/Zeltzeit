/**
 * Automatische Sicherungen im Konto (ADR 0013) für die Oberfläche: Liste und
 * Wiederherstellen in den Einstellungen. `null` ohne Server (lokaler Modus).
 */
import type { AutoBackup } from '@zeltzeit/core';
import { createContext, useContext, type ReactNode } from 'react';

const AutoBackupContext = createContext<AutoBackup | null>(null);

export function AutoBackupProvider({
  autoBackup,
  children,
}: {
  readonly autoBackup: AutoBackup | null;
  readonly children: ReactNode;
}) {
  return <AutoBackupContext.Provider value={autoBackup}>{children}</AutoBackupContext.Provider>;
}

export function useAutoBackup(): AutoBackup | null {
  return useContext(AutoBackupContext);
}
