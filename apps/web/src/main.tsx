/**
 * Composition Root (ADR 0009, ADR 0011): Die einzige Stelle, an der Use Cases mit den
 * Adaptern (Dexie, Anmeldung, Uhr, ID-Generator, Protokoll) verbunden werden.
 */
import {
  createAutoBackup,
  createSync,
  createUseCases,
  parseSettings,
  type AuthPort,
  type AuthUser,
  type BackupStore,
  type Id,
  type RemoteStore,
  type UseCases,
} from '@zeltzeit/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ZeltzeitDb } from './adapters/db.ts';
import { createDexieRepositories } from './adapters/dexieRepositories.ts';
import {
  consoleLogger,
  createDexieKnownUserStore,
  createDexieSettingsStore,
  createDexieSyncStateStore,
  createIdGenerator,
  createStoragePersistence,
  loadLocalUser,
  systemClock,
} from './adapters/environment.ts';
import {
  createAuthClient,
  createLocalAuth,
  createSupabaseAuth,
  type KnownUserStore,
} from './adapters/supabaseAuth.ts';
import { createSupabaseBackups } from './adapters/supabaseBackups.ts';
import { createSupabaseRemote } from './adapters/supabaseRemote.ts';
import { AuthGate } from './app/AuthGate.tsx';
import { t } from './i18n/index.ts';
import './ui/global.css';
import { applyTheme } from './ui/theme.ts';

/**
 * Supabase, wenn konfiguriert (apps/web/.env.production). Ohne Konfiguration oder mit
 * VITE_AUTH_MODE=local (E2E-Tests) läuft die App lokal ohne Konto und ohne Netzwerk.
 */
function chooseAuth(
  localUserId: Id,
  knownUsers: KnownUserStore,
): {
  auth: AuthPort;
  legacyOwnerId: Id | null;
  remote: RemoteStore | null;
  backups: BackupStore | null;
} {
  const url = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  const anonKey = import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined;
  if (import.meta.env['VITE_AUTH_MODE'] === 'local' || !url || !anonKey) {
    return {
      auth: createLocalAuth(localUserId),
      legacyOwnerId: null,
      remote: null,
      backups: null,
    };
  }
  const emailSignup = import.meta.env['VITE_EMAIL_SIGNUP'] !== 'off';
  const config = { url, anonKey, emailSignup };
  const client = createAuthClient(config);
  const accessToken = async () => {
    const { data } = await client.getSession();
    return data.session?.access_token ?? null;
  };
  return {
    auth: createSupabaseAuth(config, client, knownUsers),
    legacyOwnerId: localUserId,
    remote: createSupabaseRemote(config, accessToken),
    backups: createSupabaseBackups(config, accessToken),
  };
}

async function bootstrap(rootElement: HTMLElement) {
  const db = new ZeltzeitDb();
  const ids = createIdGenerator(systemClock);
  const settings = createDexieSettingsStore(db);
  const localUser = await loadLocalUser(db, ids);
  const { auth, legacyOwnerId, remote, backups } = chooseAuth(
    localUser.id(),
    createDexieKnownUserStore(db),
  );
  // Darstellung vor dem ersten Zeichnen setzen, damit nichts aufblitzt; nach der
  // Anmeldung gelten die Einstellungen des Kontos.
  applyTheme(parseSettings(await settings.load(localUser.id())).theme);

  const repositories = createDexieRepositories(db);
  const storage = createStoragePersistence('storage' in navigator ? navigator.storage : undefined);
  const useCasesFor = (user: AuthUser) =>
    createUseCases({
      ...repositories,
      clock: systemClock,
      ids,
      currentUser: { id: () => user.id },
      logger: consoleLogger,
      settings,
      storage,
    });

  const syncState = createDexieSyncStateStore(db);
  const syncFor = remote
    ? (user: AuthUser) =>
        createSync({
          ...repositories,
          remote,
          syncState,
          currentUser: { id: () => user.id },
          clock: systemClock,
          logger: consoleLogger,
        })
    : undefined;
  // Automatische Sicherungen im Konto nach dem Abgleich (ADR 0013).
  const autoBackupFor = backups
    ? (useCases: UseCases) =>
        createAutoBackup({ useCases, store: backups, clock: systemClock, logger: consoleLogger })
    : undefined;

  createRoot(rootElement).render(
    <StrictMode>
      <AuthGate
        auth={auth}
        createUseCases={useCasesFor}
        createSync={syncFor}
        createAutoBackup={autoBackupFor}
        legacyOwnerId={legacyOwnerId}
      >
        <App />
      </AuthGate>
    </StrictMode>,
  );
}

// Safari auf dem iPhone zeigt den gedrückten Zustand (`:active`) nur, wenn die Seite auf
// Berührungen hört (NFA-BED-08).
document.addEventListener('touchstart', () => undefined, { passive: true });

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Element #root fehlt in index.html');
}

bootstrap(rootElement).catch((error: unknown) => {
  // Z. B. IndexedDB nicht verfügbar (privater Modus mancher Browser).
  consoleLogger.error('Start fehlgeschlagen', { error: String(error) });
  const message = document.createElement('p');
  message.textContent = t('app.startError');
  message.style.padding = 'var(--space-5)';
  rootElement.replaceChildren(message);
});
