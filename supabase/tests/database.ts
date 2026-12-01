/**
 * Testdatenbank für Migrationen und Zugriffsschutz (TESTKONZEPT.md, Abschnitt 5.4).
 *
 * Jede Testdatei bekommt eine frische Datenbank: Supabase-Nachbildung, dann alle
 * Migrationen in Reihenfolge. Anfragen laufen als `authenticated` bzw. `anon` mit
 * gesetzten JWT-Claims, also genau wie über die Supabase-API.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const ADMIN_URL = process.env['DATABASE_URL'] ?? 'postgres://postgres@localhost:54329/postgres';
const dir = new URL('../', import.meta.url);

export function migrationFiles(): string[] {
  return readdirSync(new URL('migrations/', dir))
    .filter((name) => name.endsWith('.sql'))
    .sort();
}

export interface TestDatabase {
  readonly url: string;
  /** Als Superuser (Einrichtung, Prüfungen ohne RLS). */
  admin<T extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<T>>;
  /** Als angemeldeter Nutzer (`authenticated`, `auth.uid()` = userId). */
  asUser<T extends pg.QueryResultRow = pg.QueryResultRow>(
    userId: string,
    sql: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<T>>;
  /** Ohne Anmeldung (`anon`). */
  asAnon<T extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<T>>;
  /** Legt einen Nutzer in auth.users an und liefert seine ID. */
  createUser(): Promise<string>;
  close(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `zeltzeit_test_${randomUUID().replaceAll('-', '')}`;
  const root = new pg.Client({ connectionString: ADMIN_URL });
  await root.connect();
  await root.query(`create database ${name}`);
  await root.end();

  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();

  // Rollen gibt es pro Cluster nur einmal; bei weiteren Testdateien schon vorhanden.
  // Laufen Testdateien gleichzeitig, meldet Postgres das als `unique_violation`.
  const stub = readFileSync(new URL('tests/auth-stub.sql', dir), 'utf8').replace(
    /create role (\w+) nologin( bypassrls)?;/g,
    (_m, role: string, bypass: string | undefined) =>
      `do $$ begin create role ${role} nologin${bypass ?? ''}; exception when duplicate_object or unique_violation then null; end $$;`,
  );
  await client.query(stub);
  for (const file of migrationFiles()) {
    await client.query(readFileSync(new URL(`migrations/${file}`, dir), 'utf8'));
  }

  const as = async <T extends pg.QueryResultRow>(
    role: 'authenticated' | 'anon',
    claims: object,
    sql: string,
    params: unknown[] = [],
  ) => {
    await client.query('begin');
    try {
      await client.query(`set local role ${role}`);
      await client.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify(claims),
      ]);
      const result = await client.query<T>(sql, params);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
  };

  return {
    url: url.toString(),
    admin: (sql, params) => client.query(sql, params),
    asUser: (userId, sql, params) =>
      as('authenticated', { sub: userId, role: 'authenticated' }, sql, params),
    asAnon: (sql, params) => as('anon', { role: 'anon' }, sql, params),
    async createUser() {
      const id = randomUUID();
      await client.query('insert into auth.users (id) values ($1)', [id]);
      return id;
    },
    async close() {
      await client.end();
      const cleanup = new pg.Client({ connectionString: ADMIN_URL });
      await cleanup.connect();
      await cleanup.query(`drop database if exists ${name} with (force)`);
      await cleanup.end();
    },
  };
}
