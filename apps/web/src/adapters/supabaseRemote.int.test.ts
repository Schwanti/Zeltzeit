/** REST-Adapter für den Abgleich ohne Netzwerk (ADR 0011). Daten erfunden. */
import 'fake-indexeddb/auto';
import { shiftSchema, type BaseRecord, type Id } from '@zeltzeit/core';
import { aFest } from '@zeltzeit/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ZeltzeitDb } from './db.ts';
import { createDexieSyncStateStore } from './environment.ts';
import { RemoteError, createSupabaseRemote, fromRow, toRow } from './supabaseRemote.ts';

const CONFIG = { url: 'https://beispiel.supabase.co', anonKey: 'oeffentlich' };

const built = aFest()
  .day('2026-09-11', 333, { start: '18:00', end: '01:30' })
  .festEntry('back_payment', 44)
  .build();
const shift = built.shifts[0] as BaseRecord;

function setup(responses: { status?: number; body: unknown }[], token: string | null = 'jwt') {
  const fetchMock = vi.fn<typeof fetch>(() => {
    const next = responses.shift() ?? { body: [] };
    return Promise.resolve(new Response(JSON.stringify(next.body), { status: next.status ?? 200 }));
  });
  const remote = createSupabaseRemote(CONFIG, () => Promise.resolve(token), fetchMock);
  return { remote, fetchMock };
}

describe('Zeilen und Datensätze', () => {
  it('benennt Felder um und wieder zurück', () => {
    const row = toRow(shift);
    expect(row).toMatchObject({
      owner_id: shift.ownerId,
      fest_id: (shift as unknown as { festId: string }).festId,
      start_time: '18:00',
      end_time: '01:30',
      tags: [],
      commission_rate_bp: null,
    });
    expect(row).not.toHaveProperty('start');
    expect(fromRow({ ...row, server_updated_at: '2026-11-30T12:00:00.123456+00:00' })).toEqual(
      shift,
    );
  });

  it('[FA-SCH-06] nimmt die Tags der Zeile, nicht die alten Spalten Rolle und Schichtart', () => {
    const row = { ...toRow(shift), tags: ['Bedienung'], role: 'bar', role_note: 'alt' };
    expect(shiftSchema.parse(fromRow(row)).tags).toEqual(['Bedienung']);
  });

  it('wandelt Zeitstempel von Postgres in das Format des Core', () => {
    expect(
      fromRow({
        created_at: '2026-09-11T20:00:00+00:00',
        updated_at: '2026-09-11T20:00:00.5+00:00',
        deleted_at: null,
        date: '2026-09-11',
      }),
    ).toEqual({
      createdAt: '2026-09-11T20:00:00.000Z',
      updatedAt: '2026-09-11T20:00:00.500Z',
      deletedAt: null,
      date: '2026-09-11',
    });
  });
});

describe('[FA-SYN-01] Hochladen', () => {
  it('sendet einen Upsert und liefert die übernommenen IDs', async () => {
    const { remote, fetchMock } = setup([{ body: [{ id: built.fest.id }] }]);
    expect(await remote.push('fests', [built.fest, { ...built.fest, id: 'x' as Id }])).toEqual([
      built.fest.id,
    ]);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://beispiel.supabase.co/rest/v1/fests?on_conflict=id&select=id');
    expect(init).toMatchObject({
      method: 'POST',
      headers: {
        apikey: 'oeffentlich',
        Authorization: 'Bearer jwt',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
    });
    expect(JSON.parse(init?.body as string)).toHaveLength(2);
  });

  it('fragt bei leerer Liste nicht an', async () => {
    const { remote, fetchMock } = setup([]);
    expect(await remote.push('entries', [])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('[FA-SYN-01] Herunterladen', () => {
  const row = { ...toRow(built.fest), server_updated_at: '2026-11-30T12:00:00.123456+00:00' };

  it('liest geordnet ab dem Anfang und liefert Datensatz und Stand', async () => {
    const { remote, fetchMock } = setup([{ body: [row] }]);
    expect(await remote.pull('fests', null, 500)).toEqual([
      {
        record: built.fest,
        cursor: { at: '2026-11-30T12:00:00.123456+00:00', id: built.fest.id },
      },
    ]);
    const url = new URL(fetchMock.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe('/rest/v1/fests');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      select: '*',
      order: 'server_updated_at.asc,id.asc',
      limit: '500',
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'GET' });
  });

  it('liest nach einem Stand mit (Zeitpunkt, ID) bzw. nach dem Zurückspulen ab dem Zeitpunkt', async () => {
    const { remote, fetchMock } = setup([{ body: [] }, { body: [] }]);
    await remote.pull('shifts', { at: '2026-11-30T12:00:00.1+00:00', id: 'abc' }, 10);
    await remote.pull('shifts', { at: '2026-11-30T11:59:00.000Z', id: '' }, 10);
    const first = new URL(fetchMock.mock.calls[0]?.[0] as string).searchParams;
    expect(first.get('or')).toBe(
      '(server_updated_at.gt."2026-11-30T12:00:00.1+00:00",and(server_updated_at.eq."2026-11-30T12:00:00.1+00:00",id.gt.abc))',
    );
    const second = new URL(fetchMock.mock.calls[1]?.[0] as string).searchParams;
    expect(second.get('server_updated_at')).toBe('gte.2026-11-30T11:59:00.000Z');
  });
});

describe('Fehler', () => {
  it('ohne Anmeldung', async () => {
    const { remote, fetchMock } = setup([], null);
    await expect(remote.pull('fests', null, 1)).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Fehlerantwort des Servers', async () => {
    const { remote } = setup([{ status: 403, body: { message: 'RLS' } }]);
    const error = await remote.push('fests', [built.fest]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RemoteError);
    expect((error as RemoteError).status).toBe(403);
    expect((error as RemoteError).message).toContain('RLS');
  });

  it('nutzt ohne eigenes fetch das des Browsers', async () => {
    const spy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('[]'));
    const remote = createSupabaseRemote(CONFIG, () => Promise.resolve('jwt'));
    expect(await remote.pull('entries', null, 1)).toEqual([]);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('Stand des Abgleichs in Dexie', () => {
  it('speichert je Konto', async () => {
    const db = new ZeltzeitDb(`sync-${String(Math.random())}`);
    const store = createDexieSyncStateStore(db);
    const owner = '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' as Id;
    expect(await store.load(owner)).toBeUndefined();
    await store.save(owner, { pushed: { a: 2 }, cursors: {} });
    expect(await store.load(owner)).toEqual({ pushed: { a: 2 }, cursors: {} });
    await db.delete();
  });
});
