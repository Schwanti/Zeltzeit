-- Konto löschen (FA-KON-07, ADR 0011).
--
-- Löscht das angemeldete Konto endgültig. Feste, Tage, Buchungen und Sicherungen hängen
-- mit `on delete cascade` am Konto und verschwinden in derselben Transaktion, ebenso
-- Sitzungen und verknüpfte Anmeldungen (Schema auth).
--
-- `security definer`, weil angemeldete Nutzer keine Rechte auf auth.users haben. Die
-- Funktion nimmt bewusst keine Parameter: Gelöscht wird immer nur das eigene Konto.
-- Ein zweiter Aufruf mit noch gültigem Token ist harmlos (z. B. nach einem Netzfehler).

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account uuid := auth.uid();
begin
  if account is null then
    raise exception 'nicht angemeldet' using errcode = '42501';
  end if;
  delete from auth.users where id = account;
end;
$$;

revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
