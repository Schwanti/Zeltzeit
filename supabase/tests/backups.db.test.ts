/**
 * Automatische Sicherungen im Konto (FA-DAT-06, IT-SRV-01): Zugriffsschutz und Aufräumen.
 * Alle Daten sind erfunden.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from './database.ts';

let db: TestDatabase;
let alice: string;
let bob: string;

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  alice = await db.createUser();
  bob = await db.createUser();
});

const DATA = JSON.stringify({ format: 'zeltzeit-backup', fests: [], shifts: [], entries: [] });

const insert = (user: string, owner?: string) =>
  db.asUser<{ id: string }>(
    user,
    owner === undefined
      ? `insert into public.backups (fest_count, entry_count, data) values (1, 2, $1) returning id`
      : `insert into public.backups (owner_id, fest_count, entry_count, data) values ($2, 1, 2, $1) returning id`,
    owner === undefined ? [DATA] : [DATA, owner],
  );

describe('[FA-DAT-06] [IT-SRV-01] Sicherungen im Konto', () => {
  it('gehören dem angemeldeten Nutzer und sind nur für ihn lesbar', async () => {
    const { rows } = await insert(alice);
    const own = await db.asUser<{ owner_id: string; fest_count: number }>(
      alice,
      'select owner_id, fest_count from public.backups',
    );
    expect(own.rows).toEqual([{ owner_id: alice, fest_count: 1 }]);
    const foreign = await db.asUser(bob, 'select id from public.backups where id = $1', [
      rows[0]?.id,
    ]);
    expect(foreign.rowCount).toBe(0);
  });

  it('niemand legt Sicherungen für einen anderen an', async () => {
    await expect(insert(bob, alice)).rejects.toThrow(/row-level security/);
  });

  it('lassen sich weder ändern noch löschen', async () => {
    const { rows } = await insert(alice);
    await expect(
      db.asUser(alice, 'update public.backups set fest_count = 9 where id = $1', [rows[0]?.id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(alice, 'delete from public.backups where id = $1', [rows[0]?.id]),
    ).rejects.toThrow(/permission denied/);
  });

  it('ohne Anmeldung gibt es keinen Zugriff', async () => {
    await insert(alice);
    await expect(db.asAnon('select * from public.backups')).rejects.toThrow(/permission denied/);
  });

  it('behält je Konto nur die letzten 30', async () => {
    for (let i = 0; i < 32; i += 1) {
      await db.admin(
        `insert into public.backups (owner_id, created_at, fest_count, entry_count, data)
         values ($1, $2, $3, 0, $4)`,
        [alice, new Date(Date.UTC(2026, 8, 1 + i)).toISOString(), i, DATA],
      );
    }
    await insert(bob);
    const { rows } = await db.admin<{ count: string; oldest: number }>(
      'select count(*) as count, min(fest_count) as oldest from public.backups where owner_id = $1',
      [alice],
    );
    expect(rows[0]).toEqual({ count: '30', oldest: 2 });
    const others = await db.admin('select id from public.backups where owner_id = $1', [bob]);
    expect(others.rowCount).toBe(1);
  });
});
