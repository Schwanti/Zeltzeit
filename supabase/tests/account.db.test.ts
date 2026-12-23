/** Konto löschen in der Datenbank (FA-KON-07). Alle Daten sind erfunden. */
import { randomUUID } from 'node:crypto';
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

const NOW = '2026-09-11T20:00:00.000Z';

/** Je eine Zeile in jeder Tabelle mit Nutzerdaten. */
async function fill(owner: string) {
  const fest = randomUUID();
  const shift = randomUUID();
  await db.asUser(
    owner,
    `insert into public.fests (id, owner_id, created_at, updated_at, rev, name, kind, status, pay_model)
     values ($1, $2, $3, $3, 1, 'Volksfest Musterstadt', 'folk_festival', 'running', 'commission')`,
    [fest, owner, NOW],
  );
  await db.asUser(
    owner,
    `insert into public.shifts (id, owner_id, created_at, updated_at, rev, fest_id, date, status)
     values ($1, $2, $3, $3, 1, $4, '2026-09-11', 'worked')`,
    [shift, owner, NOW, fest],
  );
  await db.asUser(
    owner,
    `insert into public.entries (id, owner_id, created_at, updated_at, rev, fest_id, shift_ids, category, amount, certainty)
     values ($1, $2, $3, $3, 1, $4, array[$5]::uuid[], 'daily_earnings', 33300, 'confirmed')`,
    [randomUUID(), owner, NOW, fest, shift],
  );
  await db.asUser(
    owner,
    `insert into public.backups (fest_count, entry_count, data) values (1, 1, '{}')`,
  );
}

/** Alle Tabellen in `public` mit Besitzer; neue Tabellen sind so automatisch dabei. */
async function rowsOf(owner: string): Promise<Record<string, number>> {
  const tables = await db.admin<{ name: string }>(
    `select table_name as name from information_schema.columns
     where table_schema = 'public' and column_name = 'owner_id' order by table_name`,
  );
  const counts: Record<string, number> = {};
  for (const { name } of tables.rows) {
    const { rowCount } = await db.admin(`select 1 from public.${name} where owner_id = $1`, [
      owner,
    ]);
    counts[name] = rowCount ?? 0;
  }
  return counts;
}

const accountExists = async (id: string) =>
  (await db.admin('select 1 from auth.users where id = $1', [id])).rowCount === 1;

beforeEach(async () => {
  alice = await db.createUser();
  bob = await db.createUser();
  await fill(alice);
  await fill(bob);
});

describe('[FA-KON-07] [IT-SRV-03] delete_account', () => {
  it('löscht das eigene Konto mit allen Daten, fremde bleiben unberührt', async () => {
    const full = { backups: 1, entries: 1, fests: 1, shifts: 1 };
    expect(await rowsOf(alice)).toEqual(full);

    await db.asUser(alice, 'select public.delete_account()');

    expect(await accountExists(alice)).toBe(false);
    expect(await rowsOf(alice)).toEqual({ backups: 0, entries: 0, fests: 0, shifts: 0 });
    expect(await accountExists(bob)).toBe(true);
    expect(await rowsOf(bob)).toEqual(full);
  });

  it('danach kann ein anderes Gerät mit altem Token nichts mehr hochladen', async () => {
    await db.asUser(alice, 'select public.delete_account()');
    await expect(fill(alice)).rejects.toThrow(/foreign key/);
    // Erneuter Aufruf, z. B. weil die Antwort verloren ging: kein Fehler.
    await db.asUser(alice, 'select public.delete_account()');
  });

  it('ohne Anmeldung nicht aufrufbar', async () => {
    await expect(db.asAnon('select public.delete_account()')).rejects.toThrow(/permission denied/);
    await expect(db.asUser('', 'select public.delete_account()')).rejects.toThrow(
      /nicht angemeldet/,
    );
  });
});
