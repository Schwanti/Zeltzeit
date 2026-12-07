-- Tags statt Rolle und Schichtart (FA-SCH-06, Datenformat 2).
--
-- Eine Schicht hat jetzt frei gewählte Tags wie „Bedienung“ oder „Mittelschicht“.
-- Vorhandene Zeilen bekommen ihre Tags aus `role` und `role_note`, mit derselben
-- Zuordnung wie im Core (packages/core/src/domain/tags.ts) und in der lokalen
-- Datenbank. Die alten Spalten bleiben stehen, damit Geräte mit älterer App-Version
-- beim Abgleich nicht scheitern; neue Versionen lesen und schreiben nur `tags`.

-- Höchstens 10 Tags mit je 1 bis 30 Zeichen.
create or replace function public.zeltzeit_tags_valid(tags text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(tags) <= 10
    and coalesce((select bool_and(char_length(t) between 1 and 30) from unnest(tags) as t), true)
$$;

-- Tags aus Rolle und Schichtart des Datenformats 1: Leerzeichen bereinigt, höchstens
-- 30 Zeichen, gleiche Angabe in Rolle und Schichtart nur einmal (wie normalizeTags).
create or replace function public.zeltzeit_legacy_shift_tags(role text, role_note text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(tag order by position), '{}')
  from (
    select distinct on (lower(tag)) tag, position
    from (
      values
        (1, case role
              when 'server' then 'Bedienung'
              when 'busser' then 'Abräumer'
              when 'bar' then 'Schänke'
              when 'other' then 'Sonstiges'
            end),
        (2, btrim(left(regexp_replace(btrim(role_note), '\s+', ' ', 'g'), 30)))
    ) as candidates (position, tag)
    where tag is not null and tag <> ''
    order by lower(tag), position
  ) as unique_tags
$$;

-- Nur für diese Migration und Tests; nicht über die API aufrufbar.
revoke all on function public.zeltzeit_legacy_shift_tags(text, text) from public, anon, authenticated;

alter table public.shifts
  add column tags text[] not null default '{}'
  constraint shifts_tags_valid check (public.zeltzeit_tags_valid(tags));

-- Vorhandene Zeilen umwandeln, ohne Revision und Zeitstempel zu ändern: Der Trigger
-- würde ein Update mit gleicher Revision verwerfen, deshalb ist er dafür aus.
alter table public.shifts disable trigger shifts_before_write;
update public.shifts
set tags = public.zeltzeit_legacy_shift_tags(role, role_note)
where role is not null or role_note is not null;
alter table public.shifts enable trigger shifts_before_write;

comment on column public.shifts.role is 'Veraltet seit Datenformat 2, siehe tags';
comment on column public.shifts.role_note is 'Veraltet seit Datenformat 2, siehe tags';
