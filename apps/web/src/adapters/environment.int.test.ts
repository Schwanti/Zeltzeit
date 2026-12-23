import 'fake-indexeddb/auto';
import { DEFAULT_SETTINGS, type Id } from '@zeltzeit/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZeltzeitDb } from './db.ts';
import {
  consoleLogger,
  createDexieKnownUserStore,
  createDexieSettingsStore,
  createStoragePersistence,
} from './environment.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('[NFA-ERW-13] consoleLogger', () => {
  it.each(['info', 'warn', 'error'] as const)('schreibt „%s“ mit und ohne Details', (level) => {
    const spy = vi.spyOn(console, level).mockImplementation(() => undefined);
    consoleLogger[level]('Meldung', { festId: 'x' });
    consoleLogger[level]('Ohne Details');
    expect(spy.mock.calls).toEqual([
      ['Meldung', { festId: 'x' }],
      ['Ohne Details', ''],
    ]);
  });
});

describe('[NFA-ZUV-03] createStoragePersistence', () => {
  const storage = (persisted: boolean | Error, persist: boolean) => ({
    persisted: () =>
      persisted instanceof Error ? Promise.reject(persisted) : Promise.resolve(persisted),
    persist: () => Promise.resolve(persist),
  });

  it('meldet bereits dauerhaften Speicher', async () => {
    expect(await createStoragePersistence(storage(true, false)).request()).toBe('persisted');
  });

  it('fragt an und meldet das Ergebnis', async () => {
    expect(await createStoragePersistence(storage(false, true)).request()).toBe('persisted');
    expect(await createStoragePersistence(storage(false, false)).request()).toBe('not_persisted');
  });

  it('ohne Storage-API oder bei Fehlern', async () => {
    expect(await createStoragePersistence(undefined).request()).toBe('unsupported');
    expect(await createStoragePersistence(storage(new Error('x'), true)).request()).toBe(
      'not_persisted',
    );
  });
});

describe('[FA-APP-03] createDexieSettingsStore', () => {
  it('speichert je Besitzer und verträgt kaputte Einträge', async () => {
    const db = new ZeltzeitDb(`settings-${String(Math.random())}`);
    const store = createDexieSettingsStore(db);
    const owner = '01900000-0000-7000-8000-000000000001' as Id;
    expect(await store.load(owner)).toBeUndefined();

    await store.save(owner, { ...DEFAULT_SETTINGS, theme: 'dark' });
    expect(await store.load(owner)).toMatchObject({ theme: 'dark' });
    expect(await store.load('01900000-0000-7000-8000-000000000002' as Id)).toBeUndefined();

    await db.meta.put({ key: `settings:${owner}`, value: '{kaputt' });
    expect(await store.load(owner)).toBeUndefined();

    await store.remove(owner);
    expect(await db.meta.get(`settings:${owner}`)).toBeUndefined();
    await db.delete();
  });
});

describe('[FA-KON-02] createDexieKnownUserStore', () => {
  it('speichert nur ID, E-Mail und Offline-Zugang und verträgt kaputte Einträge', async () => {
    const db = new ZeltzeitDb(`known-${String(Math.random())}`);
    const store = createDexieKnownUserStore(db);
    expect(await store.load()).toBeNull();

    const user = {
      id: '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' as Id,
      email: 'muster@example.com',
      offlineAccess: true,
    };
    await store.save({ ...user, token: 'geheim' } as typeof user);
    expect(await store.load()).toEqual(user);
    expect((await db.meta.get('auth:knownUser'))?.value).not.toContain('geheim');

    await db.meta.put({ key: 'auth:knownUser', value: '{kaputt' });
    expect(await store.load()).toBeNull();
    await db.meta.put({ key: 'auth:knownUser', value: JSON.stringify({ id: 1 }) });
    expect(await store.load()).toBeNull();

    await store.clear();
    expect(await db.meta.get('auth:knownUser')).toBeUndefined();
  });
});
