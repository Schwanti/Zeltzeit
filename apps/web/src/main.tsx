/**
 * Composition Root (ADR 0009, ADR 0011): Die einzige Stelle, an der Use Cases mit den
 * Adaptern (Dexie, Anmeldung, Uhr, ID-Generator, Protokoll) verbunden werden.
 */
import {
  createUseCases,
  parseSettings,
  type AuthPort,
  type AuthUser,
  type Id,
} from '@zeltzeit/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ZeltzeitDb } from './adapters/db.ts';
import { createDexieRepositories } from './adapters/dexieRepositories.ts';
import {
  consoleLogger,
  createDexieSettingsStore,
  createIdGenerator,
  createStoragePersistence,
  loadLocalUser,
  systemClock,
} from './adapters/environment.ts';
import { createAuthClient, createLocalAuth, createSupabaseAuth } from './adapters/supabaseAuth.ts';
import { AuthGate } from './app/AuthGate.tsx';
import { t } from './i18n/index.ts';
import './ui/global.css';
import { applyTheme } from './ui/theme.ts';

/**
 * Supabase, wenn konfiguriert (apps/web/.env.production). Ohne Konfiguration oder mit
 * VITE_AUTH_MODE=local (E2E-Tests) läuft die App lokal ohne Konto und ohne Netzwerk.
 */
function chooseAuth(localUserId: Id): { auth: AuthPort; legacyOwnerId: Id | null } {
  const url = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  const anonKey = import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined;
  if (import.meta.env['VITE_AUTH_MODE'] === 'local' || !url || !anonKey) {
    return { auth: createLocalAuth(localUserId), legacyOwnerId: null };
  }
  const config = { url, anonKey };
  return { auth: createSupabaseAuth(config, createAuthClient(config)), legacyOwnerId: localUserId };
}

async function bootstrap(rootElement: HTMLElement) {
  const db = new ZeltzeitDb();
  const ids = createIdGenerator(systemClock);
  const settings = createDexieSettingsStore(db);
  const localUser = await loadLocalUser(db, ids);
  const { auth, legacyOwnerId } = chooseAuth(localUser.id());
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

  createRoot(rootElement).render(
    <StrictMode>
      <AuthGate auth={auth} createUseCases={useCasesFor} legacyOwnerId={legacyOwnerId}>
        <App />
      </AuthGate>
    </StrictMode>,
  );
}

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
