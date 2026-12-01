/**
 * Automatische Sicherungen im Konto in der App (FA-DAT-06, ADR 0013): Nach dem Abgleich
 * entsteht eine Sicherung; die Einstellungen listen sie und stellen sie wieder her.
 * Alle Daten erfunden.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAutoBackup, createSync, createUseCases, type AuthUser } from '@zeltzeit/core';
import {
  InMemorySyncStateStore,
  MemoryAuth,
  MemoryRemote,
  createInMemoryAdapters,
  createMemoryBackupStore,
  euro,
} from '@zeltzeit/core/testing';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGate } from '../../app/AuthGate.tsx';
import { routes } from '../../app/routes.tsx';

afterEach(() => {
  vi.restoreAllMocks();
});

function setup() {
  const auth = new MemoryAuth();
  const account = auth.addAccount('muster@example.com', 'ein-langes-passwort');
  const adapters = createInMemoryAdapters(account.id);
  const server = new MemoryRemote();
  const store = createMemoryBackupStore(adapters.clock);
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
  const autoBackupFor = (useCases: ReturnType<typeof createUseCases>) =>
    createAutoBackup({ useCases, store, clock: adapters.clock, logger: adapters.logger });
  const useCases = makeUseCases(account);
  auth.signInAs(account);
  const view = (path = '/einstellungen') => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <AuthGate
        auth={auth}
        createUseCases={makeUseCases}
        createSync={syncFor}
        createAutoBackup={autoBackupFor}
        legacyOwnerId={null}
      >
        <RouterProvider router={router} />
      </AuthGate>,
    );
    return router;
  };
  return { adapters, store, useCases, view };
}

describe('[FA-DAT-06] Automatische Sicherung', () => {
  it('sichert nach dem Abgleich und zeigt die Sicherung in den Einstellungen', async () => {
    const { store, useCases, view } = setup();
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });

    view();
    await waitFor(() => {
      expect(store.saved).toHaveLength(1);
    });
    const list = await screen.findByRole('list', { name: 'Sicherungen im Konto' });
    expect(within(list).getByText('1 Fest · 1 Buchung')).toBeInTheDocument();
    expect(
      within(list).getByRole('button', { name: /^Sicherung vom .* wiederherstellen$/ }),
    ).toBeVisible();
    // Kein Hinweis mehr, selbst ein Backup zu machen.
    expect(screen.queryByText(/noch kein Backup gemacht/)).not.toBeInTheDocument();
  });

  it('ein Fehler beim Sichern stört den Abgleich nicht', async () => {
    const { store, useCases, view } = setup();
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });
    const save = vi.spyOn(store, 'save').mockRejectedValue(new Error('voll'));

    view();
    await waitFor(() => {
      expect(save).toHaveBeenCalled();
    });
    expect(await screen.findByText(/^Abgeglichen um \d\d:\d\d Uhr$/)).toBeInTheDocument();
    expect(store.saved).toEqual([]);
  });

  it('meldet, wenn es noch keine Sicherung gibt', async () => {
    const { view } = setup();
    view();
    expect(
      await screen.findByText('Noch keine Sicherung. Die erste entsteht beim nächsten Abgleich.'),
    ).toBeInTheDocument();
  });

  it('[FA-DAT-02] stellt eine Sicherung nach Rückfrage wieder her', async () => {
    const user = userEvent.setup();
    const { adapters, store, useCases, view } = setup();
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });
    const auto = createAutoBackup({
      useCases,
      store,
      clock: adapters.clock,
      logger: adapters.logger,
    });
    await auto.runIfDue();
    // Danach geht etwas schief: Das Fest wird gelöscht.
    await useCases.deleteFest(fest.id);

    const router = view();
    await user.click(
      await screen.findByRole('button', { name: /^Sicherung vom .* wiederherstellen$/ }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Backup wiederherstellen' });
    expect(dialog).toHaveTextContent('mit 1 Fest und 1 Buchung wiederherstellen');
    await user.click(within(dialog).getByRole('button', { name: 'Ersetzen' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(
      await screen.findByRole('heading', { name: 'Volksfest Musterstadt' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Backup wiederhergestellt');
  });

  it('zeigt drei Sicherungen offen und ältere aufklappbar', async () => {
    const { adapters, store, useCases, view } = setup();
    const fest = await useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await useCases.addDayEntry({ festId: fest.id, amount: euro(333) });
    const auto = createAutoBackup({
      useCases,
      store,
      clock: adapters.clock,
      logger: adapters.logger,
    });
    for (let day = 0; day < 5; day += 1) {
      await auto.runIfDue();
      adapters.clock.advance(24 * 3_600_000);
    }
    view();
    const list = await screen.findByRole('list', { name: 'Sicherungen im Konto' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    // Die heutige Sicherung (nach dem Abgleich) kommt dazu: 6 insgesamt, 3 älter.
    expect(await screen.findByText('Ältere Sicherungen (3)')).toBeInTheDocument();
  });
});
