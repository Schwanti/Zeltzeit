/** App installieren (FA-APP-07): Hinweis im Browser, Installationsdialog, Anleitung. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InstallHint, InstallSection } from './InstallHint.tsx';
import { DISMISS_KEY, createInstallStore } from './install.ts';

const UA = {
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

interface FakeOptions {
  readonly userAgent?: string;
  readonly maxTouchPoints?: number;
  readonly standalone?: boolean;
  readonly iosStandalone?: boolean;
  readonly dismissed?: boolean;
}

/** Ein Fenster mit genau dem, was der Store liest. */
function fakeWindow(options: FakeOptions = {}) {
  const target = new EventTarget();
  const storage = new Map<string, string>(options.dismissed ? [[DISMISS_KEY, '1']] : []);
  return Object.assign(target, {
    navigator: {
      userAgent: options.userAgent ?? UA.android,
      maxTouchPoints: options.maxTouchPoints ?? 0,
      standalone: options.iosStandalone,
    },
    matchMedia: (query: string) => ({
      matches: query === '(display-mode: standalone)' && options.standalone === true,
    }),
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    storage,
  }) as unknown as Window & { storage: Map<string, string> };
}

function firePrompt(win: Window, outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(() => Promise.resolve()),
    userChoice: Promise.resolve({ outcome }),
  });
  act(() => {
    win.dispatchEvent(event);
  });
  return event;
}

describe('[FA-APP-07] App installieren', () => {
  it('bietet in Chrome direkt den Installationsdialog an', async () => {
    const user = userEvent.setup();
    const win = fakeWindow();
    const store = createInstallStore(win);
    render(<InstallHint store={store} />);
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();

    const event = firePrompt(win);
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByText('Zeltzeit als App')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Installieren' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
  });

  it('bleibt sichtbar, wenn du den Dialog abbrichst, und öffnet ihn nicht zweimal', async () => {
    const user = userEvent.setup();
    const win = fakeWindow({ userAgent: UA.macChrome });
    const store = createInstallStore(win);
    render(<InstallHint store={store} />);
    firePrompt(win, 'dismissed');
    await user.click(screen.getByRole('button', { name: 'Installieren' }));
    // Ohne neues Ereignis gibt es keinen Dialog mehr; ein Chrome auf dem Mac bekommt
    // dann auch keine Safari-Anleitung.
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
    expect(await store.install()).toBe('unavailable');
  });

  it('erklärt auf dem iPhone den Weg über „Teilen“', () => {
    const store = createInstallStore(fakeWindow({ userAgent: UA.iphone }));
    render(<InstallHint store={store} />);
    expect(screen.getByText(/„Teilen“.*„Zum Home-Bildschirm“/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Installieren' })).not.toBeInTheDocument();
  });

  it('erkennt das iPad, das sich als Mac ausgibt', () => {
    const store = createInstallStore(fakeWindow({ userAgent: UA.macSafari, maxTouchPoints: 5 }));
    expect(store.getSnapshot().way).toBe('ios');
  });

  it('erklärt in Safari auf dem Mac den Weg ins Dock', () => {
    const store = createInstallStore(fakeWindow({ userAgent: UA.macSafari }));
    render(<InstallHint store={store} />);
    expect(screen.getByText(/„Zum Dock hinzufügen“/)).toBeInTheDocument();
  });

  it('zeigt nichts, wenn die App schon installiert läuft', () => {
    for (const options of [{ standalone: true }, { userAgent: UA.iphone, iosStandalone: true }]) {
      const win = fakeWindow(options);
      const store = createInstallStore(win);
      const { unmount } = render(<InstallHint store={store} />);
      firePrompt(win);
      expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('verschwindet nach der Installation über das Browser-Menü', () => {
    const win = fakeWindow({ userAgent: UA.iphone });
    const store = createInstallStore(win);
    render(<InstallHint store={store} />);
    act(() => {
      win.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
  });

  it('merkt sich auf dem Gerät, dass du den Hinweis weggeklickt hast', async () => {
    const user = userEvent.setup();
    const win = fakeWindow({ userAgent: UA.iphone });
    render(<InstallHint store={createInstallStore(win)} />);
    await user.click(screen.getByRole('button', { name: 'Verstanden' }));
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
    expect(win.storage.get(DISMISS_KEY)).toBe('1');

    const again = createInstallStore(fakeWindow({ userAgent: UA.iphone, dismissed: true }));
    render(<InstallHint store={again} />);
    expect(screen.queryByText('Zeltzeit als App')).not.toBeInTheDocument();
  });

  it('bleibt in den Einstellungen erreichbar, auch nach dem Wegklicken', async () => {
    const user = userEvent.setup();
    const win = fakeWindow({ dismissed: true });
    const store = createInstallStore(win);
    render(<InstallSection store={store} />);
    expect(screen.getByText(/Menü deines Browsers/)).toBeInTheDocument();

    const event = firePrompt(win);
    await user.click(screen.getByRole('button', { name: 'Installieren' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.getByText('Zeltzeit läuft als installierte App.')).toBeInTheDocument();
  });
});
