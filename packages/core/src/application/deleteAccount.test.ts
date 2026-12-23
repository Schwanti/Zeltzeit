/** Konto löschen: Reihenfolge und Zusammenspiel mit dem Abgleich (FA-KON-07). Daten erfunden. */
import { describe, expect, it } from 'vitest';
import type { Id } from '../domain/model.ts';
import type { RemoteStore } from '../ports/index.ts';
import { createInMemoryAdapters } from '../testing/inMemory.ts';
import { MemoryAuth } from '../testing/memoryAuth.ts';
import { InMemorySyncStateStore, MemoryRemote } from '../testing/memoryRemote.ts';
import { createDeleteAccount } from './deleteAccount.ts';
import { createSync } from './sync.ts';
import { createUseCases } from './useCases.ts';

const EMAIL = 'muster@example.com';
const OTHER = '6c4b2a1f-2d3e-4f5a-9b0c-1d2e3f4a5b6c' as Id;

function setup(wrap: (remote: RemoteStore) => RemoteStore = (remote) => remote) {
  const auth = new MemoryAuth();
  const account = auth.addAccount(EMAIL, 'ein-langes-passwort');
  auth.signInAs(account);
  const adapters = createInMemoryAdapters(account.id);
  const syncState = new InMemorySyncStateStore();
  const server = new MemoryRemote();
  const useCases = createUseCases(adapters);
  const other = createUseCases({ ...adapters, currentUser: { id: () => OTHER } });
  const sync = createSync({ ...adapters, remote: wrap(server.as(account.id)), syncState });
  const deleteAccount = createDeleteAccount({ auth, useCases, sync });
  return { auth, account, adapters, syncState, server, useCases, other, sync, deleteAccount };
}

const FEST = { name: 'Volksfest Musterstadt', kind: 'folk_festival' } as const;

describe('[FA-KON-07] Konto löschen', () => {
  it('entfernt Daten, Einstellungen und Abgleichsstand nur dieses Kontos vom Gerät', async () => {
    const { auth, account, adapters, syncState, useCases, other, sync, deleteAccount } = setup();
    await useCases.createFest(FEST);
    await useCases.updateSettings({ theme: 'dark' });
    await other.createFest(FEST);
    await other.updateSettings({ theme: 'light' });
    await sync.run();

    await deleteAccount();

    expect(await adapters.fests.listAll(account.id)).toEqual([]);
    expect(await adapters.settings.load(account.id)).toBeUndefined();
    expect(await syncState.load(account.id)).toBeUndefined();
    expect(await adapters.fests.listAll(OTHER)).toHaveLength(1);
    expect(await adapters.settings.load(OTHER)).toMatchObject({ theme: 'light' });
    expect(await auth.state()).toMatchObject({ user: null, accountDeleted: true });
  });

  it('lässt alles unverändert, wenn der Server nicht löscht; der Abgleich läuft weiter', async () => {
    const { auth, account, adapters, server, useCases, sync, deleteAccount } = setup();
    await useCases.createFest(FEST);
    auth.failNext('network');

    await expect(deleteAccount()).rejects.toMatchObject({ code: 'network' });

    expect((await auth.state()).user).toEqual(account);
    expect(await adapters.fests.listAll(account.id)).toHaveLength(1);
    expect((await sync.run()).pushed).toBe(1);
    expect(server.rows('fests')).toHaveLength(1);
  });

  it('wartet auf einen laufenden Abgleich, damit keine Daten zurückkommen', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { auth, account, adapters, syncState, useCases, sync, deleteAccount } = setup(
      (remote) => ({
        push: (...args) => remote.push(...args),
        pull: async (...args) => {
          await gate;
          return remote.pull(...args);
        },
      }),
    );
    await useCases.createFest(FEST);
    const running = sync.run();
    const deleting = deleteAccount();
    await Promise.resolve();
    expect((await auth.state()).user).toEqual(account);
    release();
    await running;
    await deleting;
    expect(await adapters.fests.listAll(account.id)).toEqual([]);
    expect(await syncState.load(account.id)).toBeUndefined();
  });

  it('gleicht während des Löschens nicht ab', async () => {
    const { server, useCases, sync } = setup();
    await useCases.createFest(FEST);
    let during: unknown;
    await sync.pauseFor(async () => {
      await Promise.resolve();
      void sync.run().then((result) => {
        during = result;
      });
    });
    await Promise.resolve();
    expect(during).toEqual({ pushed: 0, pulled: 0, conflicts: 0 });
    expect(server.rows('fests')).toEqual([]);
  });
});
