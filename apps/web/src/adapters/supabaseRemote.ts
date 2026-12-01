/**
 * Server für den Abgleich über die REST-Schnittstelle von Supabase (PostgREST), ADR 0011.
 * Setzt den Port `RemoteStore` um, ohne zusätzliche Bibliothek.
 *
 * - Hochladen: Upsert je Tabelle. Der Trigger in der Datenbank verwirft ältere Fassungen;
 *   mit `return=representation` kommen nur übernommene Zeilen zurück.
 * - Herunterladen: Zeilen nach (server_updated_at, id), seitenweise.
 * - Zugriffsschutz: Row Level Security mit dem Token des angemeldeten Nutzers.
 *
 * Spalten heißen wie die Felder im Core, nur in snake_case; Ausnahme: `start`/`end` der
 * Schicht heißen `start_time`/`end_time`.
 */
import type { BaseRecord, RemoteStore, SyncCursor, SyncTable } from '@zeltzeit/core';
import type { SupabaseConfig } from './supabaseAuth.ts';

export class RemoteError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`Server antwortet mit ${String(status)}: ${detail}`);
    this.name = 'RemoteError';
  }
}

const COLUMN_FOR: Record<string, string> = { start: 'start_time', end: 'end_time' };
const FIELD_FOR: Record<string, string> = { start_time: 'start', end_time: 'end' };
const TIMESTAMP_FIELDS = new Set(['createdAt', 'updatedAt', 'deletedAt']);

const toSnake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toCamel = (key: string) =>
  key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** Datensatz des Core → Zeile der Datenbank. */
export function toRow(record: BaseRecord): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [COLUMN_FOR[key] ?? toSnake(key), value]),
  );
}

/** Zeile der Datenbank → Datensatz in der Form des Core (wird danach mit Zod geprüft). */
export function fromRow(row: Record<string, unknown>): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(row)) {
    if (column === 'server_updated_at') continue;
    const field = FIELD_FOR[column] ?? toCamel(column);
    // Postgres liefert z. B. „2026-09-11T20:00:00+00:00“; der Core erwartet „…Z“.
    record[field] =
      TIMESTAMP_FIELDS.has(field) && typeof value === 'string'
        ? new Date(value).toISOString()
        : value;
  }
  return record;
}

/** Filter für die Zeilen nach `after`; Werte in Anführungszeichen wegen „:“ und „.“. */
function afterFilter(after: SyncCursor): [string, string] {
  if (after.id === '') return ['server_updated_at', `gte.${after.at}`];
  return [
    'or',
    `(server_updated_at.gt."${after.at}",and(server_updated_at.eq."${after.at}",id.gt.${after.id}))`,
  ];
}

export type RestRequest = (
  path: string,
  options?: { method?: string; prefer?: string; body?: string },
) => Promise<Record<string, unknown>[]>;

/** Anfrage an die REST-Schnittstelle mit dem Token des angemeldeten Nutzers. */
export function createRestRequest(
  config: SupabaseConfig,
  accessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = (...args) => window.fetch(...args),
): RestRequest {
  return async (path, options = {}) => {
    const token = await accessToken();
    if (!token) throw new RemoteError(401, 'nicht angemeldet');
    const headers: Record<string, string> = {
      apikey: config.anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
    if (options.prefer) headers['Prefer'] = options.prefer;
    const response = await fetchImpl(`${config.url}/rest/v1/${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body === undefined ? {} : { body: options.body }),
    });
    if (!response.ok) throw new RemoteError(response.status, await response.text());
    // Ohne `return=representation` antwortet der Server beim Anlegen ohne Inhalt.
    const text = await response.text();
    return text === '' ? [] : (JSON.parse(text) as Record<string, unknown>[]);
  };
}

export function createSupabaseRemote(
  config: SupabaseConfig,
  accessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = (...args) => window.fetch(...args),
): RemoteStore {
  const request = createRestRequest(config, accessToken, fetchImpl);

  return {
    async push(table: SyncTable, records: readonly BaseRecord[]) {
      if (records.length === 0) return [];
      const rows = await request(`${table}?on_conflict=id&select=id`, {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: JSON.stringify(records.map(toRow)),
      });
      return rows.map((row) => String(row['id']));
    },

    async pull(table: SyncTable, after: SyncCursor | null, limit: number) {
      const params = new URLSearchParams({
        select: '*',
        order: 'server_updated_at.asc,id.asc',
        limit: String(limit),
      });
      if (after) params.set(...afterFilter(after));
      const rows = await request(`${table}?${params.toString()}`);
      return rows.map((row) => ({
        record: fromRow(row),
        cursor: { at: String(row['server_updated_at']), id: String(row['id']) },
      }));
    },
  };
}
