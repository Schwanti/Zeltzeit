/** Abgleich in der App: Auslöser, Status, Hinweis und Abmelden (FA-SYN-01 bis -03). */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSync, createUseCases, type AuthUser } from '@zeltzeit/core';
import {
  InMemorySyncStateStore,
  MemoryAuth,
  MemoryRemote,
  createInMemoryAdapters,
  euro,
} from '@zeltzeit/core/testing';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGate } from './AuthGate.tsx';
import { SYNC_DEBOUNCE_MS } from './SyncContext.tsx';
import { routes } from './routes.tsx';

const EMAIL = 'muster@example.com';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Ein Gerät mit angemeldetem Konto und Server im Speicher. */
function setup(server = new MemoryRemote()) {
  const auth = new MemoryAuth();
  const account = auth.addAccount(EMAIL, 'ein-langes-passwort');
  const adapters = createInMemoryAdapters(account.id);
  const syncState = new InMemorySyncStateStore();
  const makeUseCases = (user: AuthUser) =>
    createUseCases({ ...adapters, currentUser: { id: () => user.id } });
  const syncFor = (user: AuthUser) =>
    createSync({
      ...adapters,
      remote: server.as(user.id),
      syncState,
      currentUser: { id: () => user.id },
    });
  const useCases = makeUseCases(account);
  const sync = syncFor(account);
  auth.signInAs(account);
  const view = (path = '/') => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <AuthGate auth={auth} createUseCases={makeUseCases} createSync={syncFor} legacyOwnerId={null}>
        <RouterProvider router={router} />
      </AuthGate>,
    );
    return router;
  };
  return { auth, account, adapters, server, useCases, sync, view };
}

const offline = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(!value);

describe('[FA-SYN-01] Abgleich nach der Anmeldung', () => {
  it('lädt vorhandene Daten hoch und zeigt den Stand in den Einstellungen', async () => {
    const { useCases, server, view } = setup();
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });

    view('/einstellungen');
    await waitFor(() => {
      expect(server.rows('entries')).toHaveLength(1);
    });
    expect(await screen.findByText(/^Abgeglichen um \d\d:\d\d Uhr$/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Nicht abgeglichen/ })).not.toBeInTheDocument();
  });

  it('[FA-SYN-05] zeigt Daten, die ein anderes Gerät hochgeladen hat', async () => {
    const server = new MemoryRemote();
    const laptop = setup(server);
    const phone = setup(server);
    const fest = await laptop.useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
    });
    await laptop.useCases.addDayEntry({ festId: fest.id, amount: euro(222) });
    await laptop.sync.run();

    phone.view('/feste');
    expect(
      await screen.findByRole('link', { name: /Kellerfest Beispielhausen/ }),
    ).toBeInTheDocument();
  });
});

describe('[FA-SYN-02] [FA-SYN-03] Offline und Fehler', () => {
  it('zeigt offline wartende Änderungen und lädt sie hoch, sobald Netz da ist', async () => {
    const { useCases, server, view } = setup();
    offline(true);
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    view('/einstellungen');

    const indicator = await screen.findByRole('link', { name: /Nicht abgeglichen: 1 Änderung/ });
    expect(within(indicator).getByText('1')).toBeInTheDocument();
    expect(screen.getByTestId('sync-status')).toHaveTextContent('Offline');

    offline(false);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => {
      expect(server.rows('fests').map((f) => f.id)).toEqual([fest.id]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Nicht abgeglichen/ })).not.toBeInTheDocument();
    });
  });

  it('meldet Fehler und versucht es mit „Jetzt abgleichen“ erneut', async () => {
    const user = userEvent.setup();
    const { useCases, server, view } = setup();
    await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    server.failNext = new Error('Serverfehler');
    view('/einstellungen');

    expect(await screen.findByText(/Der Abgleich hat nicht geklappt/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Nicht abgeglichen/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Jetzt abgleichen' }));
    expect(await screen.findByText(/^Abgeglichen um/)).toBeInTheDocument();
    expect(server.rows('fests')).toHaveLength(1);
  });

  it('gleicht kurz nach einer lokalen Änderung ab', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { useCases, server, view } = setup();
    view('/einstellungen');
    // Erst den Abgleich nach der Anmeldung abwarten.
    await screen.findByText(/^Abgeglichen um/);

    await act(async () => {
      await useCases.createFest({ name: 'Neu', kind: 'folk_festival' });
    });
    expect(server.rows('fests')).toHaveLength(0);
    expect(await screen.findByText('1 Änderung wartet auf den Abgleich.')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS + 10);
    });
    await waitFor(() => {
      expect(server.rows('fests')).toHaveLength(1);
    });
  });
});

describe('[FA-KON-03] Abmelden mit wartenden Änderungen', () => {
  it('fragt nach und meldet erst nach Bestätigung ab', async () => {
    const user = userEvent.setup();
    const { useCases, view } = setup();
    offline(true);
    await useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    view('/einstellungen');

    await screen.findByText(/Offline/);
    await user.click(screen.getByRole('button', { name: 'Abmelden' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/1 Änderung ist noch nicht hochgeladen/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.getByText(`Angemeldet als ${EMAIL}`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abmelden' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Trotzdem abmelden' }),
    );
    expect(await screen.findByRole('button', { name: 'Mit Google anmelden' })).toBeInTheDocument();
  });

  it('meldet ohne wartende Änderungen direkt ab', async () => {
    const user = userEvent.setup();
    const { view } = setup();
    view('/einstellungen');
    await screen.findByText(/^Abgeglichen um/);
    await user.click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(await screen.findByRole('button', { name: 'Mit Google anmelden' })).toBeInTheDocument();
  });
});

describe('[FA-DAT-02] Backup wiederherstellen mit Konto', () => {
  it('gleicht vorher ab und bringt das Backup auf den Server', async () => {
    const user = userEvent.setup();
    const server = new MemoryRemote();
    const laptop = setup(server);
    const phone = setup(server);
    const fest = await phone.useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await phone.sync.run();
    const backup = JSON.stringify(await phone.useCases.exportBackup());

    await laptop.sync.run();
    await laptop.useCases.updateFest(fest.id, { name: 'Versehentlich umbenannt' });
    await laptop.sync.run();

    phone.view('/einstellungen');
    await screen.findByText(/^Abgeglichen um/);
    await user.upload(
      screen.getByLabelText('Backup wiederherstellen'),
      new File([backup], 'backup.json', { type: 'application/json' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ersetzen' }),
    );

    await waitFor(() => {
      expect(server.rows('fests').find((f) => f.id === fest.id)).toMatchObject({
        name: 'Volksfest Musterstadt',
      });
    });
  });
});

describe('[FA-KON-10] Sitzung vom Server abgelehnt', () => {
  it('zeigt die Anmeldeseite mit wartenden Änderungen und lädt nach der Anmeldung hoch', async () => {
    const { auth, account, useCases, server, view } = setup();
    offline(true);
    await useCases.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
    view('/');
    await screen.findByRole('link', { name: /Nicht abgeglichen: 1 Änderung/ });

    act(() => {
      auth.endSession();
    });
    expect(
      await screen.findByText(/1 Änderung auf diesem Gerät ist noch nicht hochgeladen/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mit Google anmelden' })).toBeInTheDocument();

    offline(false);
    act(() => {
      auth.signInAs(account);
    });
    await waitFor(() => {
      expect(server.rows('fests')).toHaveLength(1);
    });
  });

  it('lädt wartende Änderungen nie unter einem anderen Konto hoch', async () => {
    const { auth, useCases, server, view } = setup();
    offline(true);
    await useCases.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
    view('/einstellungen');
    await screen.findByRole('link', { name: /Nicht abgeglichen: 1 Änderung/ });
    act(() => {
      auth.endSession();
    });
    await screen.findByText(/noch nicht hochgeladen/);

    offline(false);
    const other = auth.addAccount('beispiel@example.com', 'ein-anderes-passwort');
    act(() => {
      auth.signInAs(other);
    });
    expect(await screen.findByText('Angemeldet als beispiel@example.com')).toBeInTheDocument();
    await screen.findByText(/^Abgeglichen um/);
    expect(server.rows('fests')).toHaveLength(0);
  });

  it('zeigt ohne wartende Änderungen keinen Hinweis', async () => {
    const { auth, view } = setup();
    view('/einstellungen');
    await screen.findByText(/^Abgeglichen um/);
    act(() => {
      auth.endSession();
    });
    await screen.findByRole('button', { name: 'Mit Google anmelden' });
    expect(screen.queryByText(/noch nicht hochgeladen/)).not.toBeInTheDocument();
  });
});
