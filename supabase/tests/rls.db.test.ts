/**
 * Zugriffsschutz und Abgleichsregeln der Datenbank (IT-SRV-01, IT-SRV-02).
 * Alle Daten sind erfunden.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, migrationFiles, type TestDatabase } from './database.ts';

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

const T0 = '2026-09-11T20:00:00.000Z';
const T1 = '2026-09-11T21:00:00.000Z';

function festValues(owner: string, overrides: Record<string, unknown> = {}) {
  const row = {
    id: randomUUID(),
    owner_id: owner,
    created_at: T0,
    updated_at: T0,
    deleted_at: null,
    rev: 1,
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
    status: 'running',
    pay_model: 'commission',
    ...overrides,
  };
  const columns = Object.keys(row);
  return {
    row,
    sql: `insert into public.fests (${columns.join(', ')}) values (${columns
      .map((_, i) => `$${String(i + 1)}`)
      .join(', ')})`,
    params: Object.values(row),
  };
}

async function insertFest(owner: string, overrides: Record<string, unknown> = {}) {
  const fest = festValues(owner, overrides);
  await db.asUser(owner, fest.sql, fest.params);
  return fest.row;
}

describe('[IT-SRV-02] Migrationen', () => {
  it('laufen auf leerer Datenbank durch und sind nach Datum benannt', () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it('aktivieren Row Level Security auf allen Tabellen', async () => {
    const { rows } = await db.admin<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    );
    expect(rows).toEqual([
      { relname: 'backups', relrowsecurity: true },
      { relname: 'entries', relrowsecurity: true },
      { relname: 'fests', relrowsecurity: true },
      { relname: 'shifts', relrowsecurity: true },
    ]);
  });
});

describe('[FA-KON-04] [IT-SRV-01] Jeder sieht nur eigene Daten', () => {
  it('Nutzer lesen, anlegen und ändern eigene Zeilen', async () => {
    const fest = await insertFest(alice);
    await db.asUser(
      alice,
      `update public.fests set name = 'Kellerfest Beispielhausen', rev = 2, updated_at = $2 where id = $1`,
      [fest.id, T1],
    );
    const { rows } = await db.asUser<{ name: string; rev: number }>(
      alice,
      'select name, rev from public.fests',
    );
    expect(rows).toEqual([{ name: 'Kellerfest Beispielhausen', rev: 2 }]);
  });

  it('fremde Zeilen sind weder lesbar noch änderbar', async () => {
    const fest = await insertFest(alice);

    const read = await db.asUser(bob, 'select * from public.fests where id = $1', [fest.id]);
    expect(read.rowCount).toBe(0);

    const update = await db.asUser(
      bob,
      `update public.fests set name = 'Übernommen', rev = 9, updated_at = $2 where id = $1`,
      [fest.id, T1],
    );
    expect(update.rowCount).toBe(0);
    const { rows } = await db.admin<{ name: string }>(
      'select name from public.fests where id = $1',
      [fest.id],
    );
    expect(rows[0]?.name).toBe('Volksfest Musterstadt');
  });

  it('niemand legt Zeilen für einen anderen Besitzer an', async () => {
    const forged = festValues(alice);
    await expect(db.asUser(bob, forged.sql, forged.params)).rejects.toThrow(/row-level security/);
  });

  it('der Besitzer einer Zeile lässt sich nicht ändern', async () => {
    const fest = await insertFest(alice);
    await expect(
      db.asUser(
        alice,
        `update public.fests set owner_id = $2, rev = 2, updated_at = $3 where id = $1`,
        [fest.id, bob, T1],
      ),
    ).rejects.toThrow();
  });

  it('hartes Löschen ist nicht erlaubt, nur Soft Delete', async () => {
    const fest = await insertFest(alice);
    await expect(
      db.asUser(alice, 'delete from public.fests where id = $1', [fest.id]),
    ).rejects.toThrow(/permission denied/);
    await db.asUser(
      alice,
      `update public.fests set deleted_at = $2, updated_at = $2, rev = 2 where id = $1`,
      [fest.id, T1],
    );
    const { rows } = await db.asUser<{ deleted_at: Date | null }>(
      alice,
      'select deleted_at from public.fests where id = $1',
      [fest.id],
    );
    expect(rows[0]?.deleted_at?.toISOString()).toBe(T1);
  });

  it('ohne Anmeldung gibt es keinen Zugriff auf Daten, nur das Lebenszeichen', async () => {
    await insertFest(alice);
    await expect(db.asAnon('select * from public.fests')).rejects.toThrow(/permission denied/);
    await expect(db.asAnon('select * from public.entries')).rejects.toThrow(/permission denied/);
    const { rows } = await db.asAnon<{ ping: string }>('select public.ping() as ping');
    expect(rows).toEqual([{ ping: 'ok' }]);
  });

  it.each(['shifts', 'entries'])('gilt genauso für %s', async (table) => {
    const fest = await insertFest(alice);
    const id = randomUUID();
    const insert =
      table === 'shifts'
        ? `insert into public.shifts (id, owner_id, created_at, updated_at, rev, fest_id, date, status)
           values ($1, $2, '${T0}', '${T0}', 1, $3, '2026-09-11', 'worked')`
        : `insert into public.entries (id, owner_id, created_at, updated_at, rev, fest_id, category, amount, certainty)
           values ($1, $2, '${T0}', '${T0}', 1, $3, 'daily_earnings', 33350, 'confirmed')`;
    await db.asUser(alice, insert, [id, alice, fest.id]);
    expect((await db.asUser(alice, `select id from public.${table}`)).rowCount).toBe(1);
    expect((await db.asUser(bob, `select id from public.${table}`)).rowCount).toBe(0);
    await expect(db.asUser(bob, insert, [randomUUID(), alice, fest.id])).rejects.toThrow(
      /row-level security/,
    );
  });
});

describe('[FA-SYN-04] Abgleichsregeln in der Datenbank', () => {
  it('setzt server_updated_at bei jedem Schreiben', async () => {
    const fest = await insertFest(alice);
    const before = await db.admin<{ at: Date }>(
      'select server_updated_at as at from public.fests where id = $1',
      [fest.id],
    );
    await db.asUser(alice, `update public.fests set rev = 2, updated_at = $2 where id = $1`, [
      fest.id,
      T1,
    ]);
    const after = await db.admin<{ at: Date }>(
      'select server_updated_at as at from public.fests where id = $1',
      [fest.id],
    );
    expect(after.rows[0]?.at.getTime()).toBeGreaterThan(before.rows[0]?.at.getTime() ?? 0);
  });

  it('verwirft ältere Fassungen, bei gleicher Revision gewinnt die spätere Änderung', async () => {
    const fest = await insertFest(alice, { rev: 3, updated_at: T1 });
    const set = (name: string, rev: number, at: string) =>
      db.asUser(
        alice,
        `update public.fests set name = $2, rev = $3, updated_at = $4 where id = $1`,
        [fest.id, name, rev, at],
      );
    const name = async () =>
      (await db.admin<{ name: string }>('select name from public.fests where id = $1', [fest.id]))
        .rows[0]?.name;

    await set('älter', 2, '2026-09-12T00:00:00.000Z');
    expect(await name()).toBe('Volksfest Musterstadt');
    await set('gleich alt', 3, T1);
    expect(await name()).toBe('Volksfest Musterstadt');
    await set('gleiche Revision, später', 3, '2026-09-11T22:00:00.000Z');
    expect(await name()).toBe('gleiche Revision, später');
    await set('höhere Revision, früher', 4, T0);
    expect(await name()).toBe('höhere Revision, früher');
  });

  it('prüft Geld als ganze Cent und Uhrzeiten paarweise', async () => {
    const fest = await insertFest(alice);
    await expect(
      db.asUser(
        alice,
        `insert into public.entries (id, owner_id, created_at, updated_at, rev, fest_id, category, amount, certainty)
         values ($1, $2, '${T0}', '${T0}', 1, $3, 'daily_earnings', 0, 'confirmed')`,
        [randomUUID(), alice, fest.id],
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.asUser(
        alice,
        `insert into public.shifts (id, owner_id, created_at, updated_at, rev, fest_id, date, status, start_time)
         values ($1, $2, '${T0}', '${T0}', 1, $3, '2026-09-11', 'worked', '18:00')`,
        [randomUUID(), alice, fest.id],
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe('[FA-SCH-06] Tags einer Schicht', () => {
  it('wandelt Rolle und Schichtart wie der Core in Tags um', async () => {
    const tags = async (role: string | null, note: string | null) =>
      (
        await db.admin<{ tags: string[] }>(
          'select public.zeltzeit_legacy_shift_tags($1, $2) as tags',
          [role, note],
        )
      ).rows[0]?.tags;
    expect(await tags('server', '  Mittel   schicht ')).toEqual(['Bedienung', 'Mittel schicht']);
    expect(await tags('busser', null)).toEqual(['Abräumer']);
    expect(await tags('bar', 'schänke')).toEqual(['Schänke']);
    expect(await tags('other', '')).toEqual(['Sonstiges']);
    expect(await tags(null, 'x'.repeat(40))).toEqual(['x'.repeat(30)]);
    expect(await tags(null, null)).toEqual([]);
  });

  it('speichert Tags und lehnt zu lange oder zu viele ab', async () => {
    const fest = await insertFest(alice);
    const insert = (tags: string[]) =>
      db.asUser(
        alice,
        `insert into public.shifts (id, owner_id, created_at, updated_at, rev, fest_id, date, status, tags)
         values ($1, $2, '${T0}', '${T0}', 1, $3, '2026-09-11', 'worked', $4)`,
        [randomUUID(), alice, fest.id, tags],
      );
    await insert(['Bedienung', 'Mittelschicht']);
    const { rows } = await db.asUser<{ tags: string[] }>(alice, 'select tags from public.shifts');
    expect(rows).toEqual([{ tags: ['Bedienung', 'Mittelschicht'] }]);
    await expect(insert(['x'.repeat(31)])).rejects.toThrow(/check constraint/);
    await expect(insert([''])).rejects.toThrow(/check constraint/);
    await expect(insert(Array.from({ length: 11 }, (_, i) => `Tag ${String(i)}`))).rejects.toThrow(
      /check constraint/,
    );
  });
});

describe('[FA-SCH-06] Umwandlungsfunktion', () => {
  it('ist für Nutzer nicht aufrufbar', async () => {
    await expect(
      db.asUser(alice, `select public.zeltzeit_legacy_shift_tags('server', null)`),
    ).rejects.toThrow(/permission denied/);
  });
});
