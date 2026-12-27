// Gemeinsames Setup für Integrationstests (jsdom).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

// Service Worker gibt es in jsdom nicht; der Update-Hinweis wird eigens getestet.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  }),
}));

// jsdom scrollt nicht; die Scrollposition prüfen die E2E-Tests (E2E-28).
if (typeof window !== 'undefined') window.scrollTo = () => undefined;

// jsdom kennt showModal/close von <dialog> noch nicht; im Browser prüfen das die E2E-Tests.
if (typeof HTMLDialogElement !== 'undefined' && !('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}
