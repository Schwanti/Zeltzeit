/**
 * Konto löschen (FA-KON-07, ADR 0011).
 *
 * Reihenfolge: erst der Server, dann dieses Gerät, zuletzt die Sitzung. Schlägt das Löschen
 * auf dem Server fehl, bleibt alles unverändert. Währenddessen läuft kein Abgleich, damit
 * keine Daten zurückkommen.
 */
import type { AuthPort } from '../ports/index.ts';
import type { Sync } from './sync.ts';
import type { UseCases } from './useCases.ts';

export interface DeleteAccountDependencies {
  readonly auth: AuthPort;
  readonly useCases: Pick<UseCases, 'removeLocalData'>;
  readonly sync: Pick<Sync, 'pauseFor' | 'forget'>;
}

/** Wirft `AuthError`, wenn der Server das Konto nicht gelöscht hat. */
export function createDeleteAccount({ auth, useCases, sync }: DeleteAccountDependencies) {
  return (): Promise<void> =>
    sync.pauseFor(() =>
      auth.deleteAccount(async () => {
        await useCases.removeLocalData();
        await sync.forget();
      }),
    );
}

export type DeleteAccount = ReturnType<typeof createDeleteAccount>;
