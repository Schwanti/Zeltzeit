-- Nachbildung des Supabase-Teils, den die Migrationen voraussetzen (nur für Tests).
-- In echten Supabase-Projekten gibt es Schema, Rollen und auth.uid() schon.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);

-- Wie in Supabase: Nutzer-ID aus den Claims des JWT der Anfrage.
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid $$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;

-- Supabase vergibt Standardrechte auf neue Tabellen; die Migration muss sie einschränken.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
