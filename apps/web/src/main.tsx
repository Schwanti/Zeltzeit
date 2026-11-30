/**
 * Composition Root (ADR 0009): Die einzige Stelle, an der Use Cases mit den Adaptern
 * (Dexie, Uhr, ID-Generator, lokaler Nutzer, Protokoll) verbunden werden.
 */
import { createUseCases } from '@zeltzeit/core';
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
import { UseCasesProvider } from './app/UseCasesContext.tsx';
import { t } from './i18n/index.ts';
import './ui/global.css';
import { applyTheme } from './ui/theme.ts';

async function bootstrap(rootElement: HTMLElement) {
  const db = new ZeltzeitDb();
  const ids = createIdGenerator(systemClock);
  const useCases = createUseCases({
    ...createDexieRepositories(db),
    clock: systemClock,
    ids,
    currentUser: await loadLocalUser(db, ids),
    logger: consoleLogger,
    settings: createDexieSettingsStore(db),
    storage: createStoragePersistence('storage' in navigator ? navigator.storage : undefined),
  });
  // Darstellung vor dem ersten Zeichnen setzen, damit nichts aufblitzt.
  applyTheme((await useCases.getSettings()).theme);
  void useCases.ensurePersistentStorage();

  createRoot(rootElement).render(
    <StrictMode>
      <UseCasesProvider useCases={useCases}>
        <App />
      </UseCasesProvider>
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
