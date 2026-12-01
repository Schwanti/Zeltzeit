/**
 * Automatische Sicherungen in der Tabelle `backups` (ADR 0013), über die REST-Schnittstelle
 * von Supabase. Setzt den Port `BackupStore` um. Besitzer und Zeitpunkt setzt der Server;
 * er behält je Konto die letzten 30.
 */
import type { Backup, BackupStore, StoredBackup, Timestamp } from '@zeltzeit/core';
import type { SupabaseConfig } from './supabaseAuth.ts';
import { RemoteError, createRestRequest } from './supabaseRemote.ts';

export function createSupabaseBackups(
  config: SupabaseConfig,
  accessToken: () => Promise<string | null>,
  fetchImpl?: typeof fetch,
): BackupStore {
  const request = createRestRequest(config, accessToken, fetchImpl);

  return {
    async list(): Promise<StoredBackup[]> {
      const rows = await request(
        'backups?select=id,created_at,fest_count,entry_count&order=created_at.desc,id.desc',
      );
      return rows.map((row) => ({
        id: String(row['id']),
        // Postgres liefert z. B. „…+00:00“; der Core erwartet „…Z“.
        createdAt: new Date(String(row['created_at'])).toISOString() as Timestamp,
        fests: Number(row['fest_count']),
        entries: Number(row['entry_count']),
      }));
    },

    async save(backup: Backup, summary): Promise<void> {
      await request('backups', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({
          fest_count: summary.fests,
          entry_count: summary.entries,
          data: backup,
        }),
      });
    },

    async load(id: string): Promise<unknown> {
      const params = new URLSearchParams({ select: 'data', id: `eq.${id}` });
      const [row] = await request(`backups?${params.toString()}`);
      if (!row) throw new RemoteError(404, 'Sicherung nicht gefunden');
      return row['data'];
    },
  };
}
