-- Stunden × Stundenlohn an der Buchung (Konzept, Regel 17; FA-BUC-10).
--
-- Bisher stand die Rechnung nur als Text in der Notiz; damit ließ sich eine Lohn-Buchung
-- nicht mehr als Stunden × Lohn bearbeiten. Die Rechnung liegt jetzt als
-- { "seconds": ganze Sekunden, "rate": Stundenlohn in Cent } an der Buchung. Der Betrag
-- bleibt maßgeblich. Leer bei allen übrigen Buchungen und bei älteren Datensätzen.

alter table public.entries
  add column hourly jsonb,
  add constraint entries_hourly_valid check (
    hourly is null
    -- coalesce: ein fehlendes Feld ergibt null, und ein Check mit null gilt als erfüllt.
    or coalesce(
      jsonb_typeof(hourly) = 'object'
      and jsonb_typeof(hourly -> 'seconds') = 'number'
      and jsonb_typeof(hourly -> 'rate') = 'number'
      and (hourly ->> 'seconds')::numeric = trunc((hourly ->> 'seconds')::numeric)
      and (hourly ->> 'seconds')::numeric between 1 and 3596400
      and (hourly ->> 'rate')::numeric = trunc((hourly ->> 'rate')::numeric)
      and (hourly ->> 'rate')::numeric between 1 and 9999999
      and cardinality(shift_ids) = 1,
      false
    )
  );
