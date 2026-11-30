-- Grundschema für Zeltzeit (ADR 0011, M6-01).
--
-- Gleiche Felder wie im Core (packages/core/src/domain/model.ts), Spalten in snake_case.
-- Datenvertrag sind die Zod-Schemas im Core; die Datenbank sichert zusätzlich ab, was
-- für Zugriffsschutz und Abgleich unverzichtbar ist.
--
-- Zugriffsschutz: Row Level Security, jeder sieht und ändert nur Zeilen mit
-- owner_id = auth.uid(). Gelöscht wird nur weich (deleted_at), deshalb gibt es keine
-- DELETE-Berechtigung.
--
-- Abgleich: Ein Trigger setzt server_updated_at bei jedem Schreiben. Ein Update mit
-- nicht höherer Revision wird still verworfen (bei gleicher rev gewinnt das spätere
-- updated_at), damit eine veraltete Fassung nie eine neuere überschreibt (FA-SYN-04).

-- ---------------------------------------------------------------------------
-- Gemeinsame Trigger-Funktion
-- ---------------------------------------------------------------------------

create or replace function public.zeltzeit_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Besitz und Identität sind unveränderlich.
    if new.id <> old.id or new.owner_id <> old.owner_id or new.created_at <> old.created_at then
      raise exception 'id, owner_id und created_at sind unveränderlich'
        using errcode = 'check_violation';
    end if;
    -- Ältere oder gleich alte Fassung: Update verwerfen (kein Fehler, der Client holt
    -- sich beim nächsten Herunterladen die gültige Fassung).
    if new.rev < old.rev or (new.rev = old.rev and new.updated_at <= old.updated_at) then
      return null;
    end if;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

create table public.fests (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null check (rev >= 1),
  server_updated_at timestamptz not null default clock_timestamp(),
  name text not null check (char_length(name) between 1 and 100),
  kind text not null,
  status text not null,
  pay_model text not null,
  hourly_rate integer check (hourly_rate > 0),
  location text check (char_length(location) <= 100),
  organizer text check (char_length(organizer) <= 100),
  note text check (char_length(note) <= 1000)
);

create table public.shifts (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null check (rev >= 1),
  server_updated_at timestamptz not null default clock_timestamp(),
  -- Ohne Fremdschlüssel: Beim Abgleich können Tage vor ihrem Fest ankommen.
  fest_id uuid not null,
  date date not null,
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  role text,
  role_note text check (char_length(role_note) <= 50),
  status text not null,
  note text check (char_length(note) <= 1000),
  revenue integer check (revenue >= 0),
  commission_rate_bp integer check (commission_rate_bp between 0 and 10000),
  check ((start_time is null) = (end_time is null))
);

create table public.entries (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null check (rev >= 1),
  server_updated_at timestamptz not null default clock_timestamp(),
  fest_id uuid not null,
  shift_ids uuid[] not null default '{}',
  category text not null,
  -- Geld immer als ganze Cent (ADR 0002).
  amount integer not null check (amount > 0 and amount <= 9999999),
  certainty text not null,
  distribution jsonb,
  note text check (char_length(note) <= 1000)
);

-- Abfragen laufen über Besitzer und Fest bzw. Stand des Abgleichs (NFA-ERW-14).
create index fests_owner_sync on public.fests (owner_id, server_updated_at);
create index shifts_owner_sync on public.shifts (owner_id, server_updated_at);
create index entries_owner_sync on public.entries (owner_id, server_updated_at);
create index shifts_owner_fest on public.shifts (owner_id, fest_id);
create index entries_owner_fest on public.entries (owner_id, fest_id);

-- ---------------------------------------------------------------------------
-- Trigger und Zugriffsschutz
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['fests', 'shifts', 'entries'] loop
    execute format(
      'create trigger %1$s_before_write before insert or update on public.%1$I
         for each row execute function public.zeltzeit_before_write()', t);

    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %1$s_select on public.%1$I for select to authenticated
         using (owner_id = (select auth.uid()))', t);
    execute format(
      'create policy %1$s_insert on public.%1$I for insert to authenticated
         with check (owner_id = (select auth.uid()))', t);
    execute format(
      'create policy %1$s_update on public.%1$I for update to authenticated
         using (owner_id = (select auth.uid()))
         with check (owner_id = (select auth.uid()))', t);

    -- Nur Lesen, Anlegen und Ändern; kein hartes Löschen, keine Rechte für anon.
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lebenszeichen gegen die Pause im kostenlosen Tarif (NFA-SRV-02)
-- ---------------------------------------------------------------------------

create or replace function public.ping()
returns text
language sql
stable
set search_path = ''
as $$ select 'ok'::text $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
