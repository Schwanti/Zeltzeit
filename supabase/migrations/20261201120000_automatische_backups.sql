-- Automatische Sicherungen im Konto (ADR 0013, FA-DAT-06).
--
-- Die App legt einmal am Tag ein vollständiges Backup (dasselbe Format wie der
-- Datei-Export, FA-DAT-01) in dieser Tabelle ab. Je Konto bleiben die letzten 30.
--
-- Zugriffsschutz: Row Level Security, jeder liest und legt nur eigene Sicherungen an.
-- Ändern und Löschen sind nicht erlaubt; ältere Sicherungen räumt ein Trigger auf.
-- Löscht jemand sein Konto, verschwinden die Sicherungen mit (on delete cascade).

create table public.backups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  fest_count integer not null check (fest_count >= 0),
  entry_count integer not null check (entry_count >= 0),
  data jsonb not null,
  -- Schutz vor versehentlich riesigen Zeilen; ein Backup mit Tausenden Buchungen
  -- bleibt weit darunter.
  constraint backups_data_size check (octet_length(data::text) <= 10485760)
);

create index backups_owner_created on public.backups (owner_id, created_at desc);

alter table public.backups enable row level security;

create policy backups_select on public.backups for select to authenticated
  using (owner_id = (select auth.uid()));
create policy backups_insert on public.backups for insert to authenticated
  with check (owner_id = (select auth.uid()));

revoke all on public.backups from anon, authenticated;
grant select, insert on public.backups to authenticated;

-- ---------------------------------------------------------------------------
-- Aufräumen: je Konto nur die letzten 30 Sicherungen behalten
-- ---------------------------------------------------------------------------

create or replace function public.zeltzeit_prune_backups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.backups
  where owner_id = new.owner_id
    and id not in (
      select id from public.backups
      where owner_id = new.owner_id
      order by created_at desc, id desc
      limit 30
    );
  return null;
end;
$$;

revoke all on function public.zeltzeit_prune_backups() from public, anon, authenticated;

create trigger backups_prune after insert on public.backups
  for each row execute function public.zeltzeit_prune_backups();
