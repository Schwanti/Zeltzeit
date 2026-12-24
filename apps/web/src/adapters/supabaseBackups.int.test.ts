/** Adapter für die automatischen Sicherungen ohne Netzwerk (ADR 0013). Daten erfunden. */
import type { Backup } from '@zeltzeit/core';
import { describe, expect, it, vi } from 'vitest';
import { createSupabaseBackups } from './supabaseBackups.ts';
import { RemoteError } from './supabaseRemote.ts';

const CONFIG = {
  url: 'https://beispiel.supabase.co',
  anonKey: 'oeffentlich',
  emailSignup: true,
};

function setup(responses: { status?: number; body?: unknown }[], token: string | null = 'jwt') {
  const fetchMock = vi.fn<typeof fetch>(() => {
    const next = responses.shift() ?? { body: [] };
    const body = next.body === undefined ? null : JSON.stringify(next.body);
    return Promise.resolve(new Response(body, { status: next.status ?? 200 }));
  });
  const store = createSupabaseBackups(CONFIG, () => Promise.resolve(token), fetchMock);
  return { store, fetchMock };
}

const BACKUP = {
  format: 'zeltzeit-backup',
  schemaVersion: 1,
  exportedAt: '2026-09-12T08:00:00.000Z',
  fests: [],
  shifts: [],
  entries: [],
} as unknown as Backup;

describe('[FA-DAT-06] Sicherungen im Konto über REST', () => {
  it('listet die Sicherungen, neueste zuerst, im Format des Core', async () => {
    const { store, fetchMock } = setup([
      {
        body: [
          { id: 'b2', created_at: '2026-09-12T08:00:00+00:00', fest_count: 2, entry_count: 7 },
          { id: 'b1', created_at: '2026-09-11T08:00:00.5+00:00', fest_count: 1, entry_count: 3 },
        ],
      },
    ]);
    expect(await store.list()).toEqual([
      { id: 'b2', createdAt: '2026-09-12T08:00:00.000Z', fests: 2, entries: 7 },
      { id: 'b1', createdAt: '2026-09-11T08:00:00.500Z', fests: 1, entries: 3 },
    ]);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url as string).toBe(
      'https://beispiel.supabase.co/rest/v1/backups?select=id,created_at,fest_count,entry_count&order=created_at.desc,id.desc',
    );
    expect(init?.headers).toMatchObject({ apikey: 'oeffentlich', Authorization: 'Bearer jwt' });
  });

  it('speichert Inhalt und Zähler; Besitzer und Zeitpunkt setzt der Server', async () => {
    const { store, fetchMock } = setup([{ status: 201 }]);
    await store.save(BACKUP, { fests: 2, entries: 7 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url as string).toBe('https://beispiel.supabase.co/rest/v1/backups');
    expect(init).toMatchObject({ method: 'POST' });
    expect(init?.headers).toMatchObject({ Prefer: 'return=minimal' });
    const body = JSON.parse(init?.body as string) as Record<string, unknown>;
    expect(body).toEqual({ fest_count: 2, entry_count: 7, data: BACKUP });
    expect(body).not.toHaveProperty('owner_id');
  });

  it('lädt den Inhalt einer Sicherung', async () => {
    const { store, fetchMock } = setup([{ body: [{ data: BACKUP }] }]);
    expect(await store.load('b2')).toEqual(BACKUP);
    expect(fetchMock.mock.calls[0]?.[0] as string).toBe(
      'https://beispiel.supabase.co/rest/v1/backups?select=data&id=eq.b2',
    );
  });

  it('meldet eine fehlende Sicherung, Serverfehler und fehlende Anmeldung', async () => {
    await expect(setup([{ body: [] }]).store.load('weg')).rejects.toThrow(RemoteError);
    await expect(setup([{ status: 500, body: 'kaputt' }]).store.list()).rejects.toMatchObject({
      status: 500,
    });
    const { store, fetchMock } = setup([], null);
    await expect(store.list()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
