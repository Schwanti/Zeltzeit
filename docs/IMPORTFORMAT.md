# Zeltzeit – Import-Format

Mit einer Import-Datei kommen Feste in die App, die nicht dort eingetippt wurden, z. B. aus Notizen. Die Datei enthält nur das Fachliche: Fest, Tage, Beträge. IDs, Zuordnung zum Nutzer und Zeitstempel erzeugt die App selbst.

**Import oder Backup?**

|             | Import-Datei (`zeltzeit-import`)                                                     | Backup (`zeltzeit-backup`)                |
| ----------- | ------------------------------------------------------------------------------------ | ----------------------------------------- |
| Erzeugt von | Mensch, KI oder Skript                                                               | nur von der App                           |
| In der App  | Einstellungen → „Daten importieren“                                                  | Einstellungen → „Backup wiederherstellen“ |
| Wirkung     | **fügt hinzu**; Feste mit gleichem Namen und gleichem ersten Tag werden übersprungen | **ersetzt** alle Daten auf dem Gerät      |

Die App prüft die Datei vollständig, bevor sie etwas ändert. Fehler werden mit Fundstelle angezeigt, z. B. `fests.2.days.0.amount: …` (drittes Fest, erster Tag, Betrag). Unbekannte Felder werden abgelehnt, damit Tippfehler nicht still verloren gehen.

## Aufbau

```json
{
  "format": "zeltzeit-import",
  "version": 1,
  "fests": [ … ]
}
```

### Fest

| Feld                    | Pflicht | Bedeutung                                                                                | Standard        |
| ----------------------- | :-----: | ---------------------------------------------------------------------------------------- | --------------- |
| `name`                  |   ja    | Name des Festes, höchstens 100 Zeichen                                                   |                 |
| `kind`                  |         | Art, siehe unten                                                                         | `folk_festival` |
| `payModel`              |         | Vergütung, siehe unten                                                                   | `commission`    |
| `status`                |         | `running` (läuft), `awaiting_back_payment` (Nachzahlung offen), `closed` (abgeschlossen) | `closed`        |
| `location`, `organizer` |         | Ort, Veranstalter                                                                        |                 |
| `note`                  |         | Notiz zum Fest                                                                           |                 |
| `days`                  |         | Beträge für einzelne Tage                                                                | `[]`            |
| `multiDays`             |         | Ein Betrag für mehrere Tage zusammen (z. B. „Sa+So 500 €“), wird gleichmäßig verteilt    | `[]`            |
| `posts`                 |         | Posten für das ganze Fest: Nachzahlung, Unterkunft, Steuer-Info …                        | `[]`            |

### Tag (`days`)

| Feld        | Pflicht | Bedeutung                                                                                                |
| ----------- | :-----: | -------------------------------------------------------------------------------------------------------- |
| `date`      |   ja    | Datum `JJJJ-MM-TT`; bei Schichten nach Mitternacht der Tag des Schichtbeginns                            |
| `amount`    |   ja    | Betrag in Euro: Zahl (`480`, `37.5`) oder Text (`"37,50"`); positiv, höchstens 2 Nachkommastellen        |
| `category`  |         | Kategorie, siehe unten. Ohne Angabe: `daily_earnings` bei Vergütung `commission`, sonst `wage`           |
| `certainty` |         | `confirmed` (Standard), `estimated` (geschätzt, z. B. „~850“), `hypothetical` (theoretisch, zählt nicht) |
| `note`      |         | Notiz                                                                                                    |

Mehrere Einträge mit demselben Datum sind erlaubt (z. B. Tagesverdienst und Trinkgeld abgegeben).

### Mehrere Tage (`multiDays`)

Wie ein Tag, aber `dates` statt `date`: mindestens zwei verschiedene Tage.

### Fest-Posten (`posts`)

`category` (Pflicht), `amount` (Pflicht), `certainty`, `note`.

### Werte

**`kind`:** `folk_festival` (Volksfest/Bierzelt), `cellar_festival` (Kellerfest), `wedding` (Hochzeit), `corporate_event` (Firmenfeier), `christmas_market` (Weihnachtsmarkt), `bar_service` (Ausschank), `other`

**`payModel`:** `commission` (Endbetrag aus Provision und Trinkgeld), `hourly` (Lohn), `flat` (Pauschale), `mixed` (Provision und Lohn)

**`category`:**

| Schlüssel        | Bedeutung                                              | Wirkung             |
| ---------------- | ------------------------------------------------------ | ------------------- |
| `daily_earnings` | Tagesverdienst (Endbetrag aus Provision und Trinkgeld) | Einnahme            |
| `commission`     | Provision, getrennt erfasst                            | Einnahme            |
| `wage`           | Lohn                                                   | Einnahme            |
| `tip_received`   | Trinkgeld erhalten                                     | Einnahme            |
| `back_payment`   | Nachzahlung                                            | Einnahme            |
| `bonus`          | Bonus                                                  | Einnahme            |
| `other_income`   | Sonstige Einnahme                                      | Einnahme            |
| `tip_out`        | Trinkgeld abgegeben (Küche, Schänke …)                 | Ausgabe             |
| `cutlery_fee`    | Besteckgeld                                            | Ausgabe             |
| `penalty`        | Strafe                                                 | Ausgabe             |
| `accommodation`  | Unterkunft                                             | Ausgabe             |
| `travel`         | Fahrtkosten                                            | Ausgabe             |
| `other_expense`  | Sonstige Ausgabe                                       | Ausgabe             |
| `tax_withheld`   | Einbehaltene Steuer                                    | nur Info, zählt nie |

**Wichtig:** Beträge werden immer **positiv** angegeben. Ob etwas abgezogen wird, ergibt sich aus der Kategorie.

## Beispiel (erfunden)

```json
{
  "format": "zeltzeit-import",
  "version": 1,
  "fests": [
    {
      "name": "Volksfest Musterstadt",
      "kind": "folk_festival",
      "days": [
        { "date": "2026-09-11", "amount": 333 },
        { "date": "2026-09-11", "amount": 11, "category": "tip_out", "note": "Küche" },
        { "date": "2026-09-14", "amount": "222,50", "certainty": "estimated" }
      ],
      "multiDays": [
        { "dates": ["2026-09-12", "2026-09-13"], "amount": 888, "note": "Sa+So zusammen" }
      ],
      "posts": [
        { "category": "back_payment", "amount": 66 },
        { "category": "accommodation", "amount": 155, "note": "Zimmer" },
        { "category": "tax_withheld", "amount": 99 }
      ]
    },
    {
      "name": "Hochzeit Familie Muster",
      "kind": "wedding",
      "payModel": "hourly",
      "days": [
        { "date": "2026-08-01", "amount": 204, "note": "8 h à 25,50 €" },
        { "date": "2026-08-01", "amount": 33, "category": "tip_received" }
      ]
    }
  ]
}
```

## Anleitung für eine KI

Diesen Text zusammen mit den Notizen an eine KI geben:

> Wandle die folgenden Notizen über meine Einsätze als Festbedienung in eine JSON-Datei im Zeltzeit-Import-Format um. Halte dich genau an die Beschreibung unter https://github.com/Schwanti/Zeltzeit/blob/main/docs/IMPORTFORMAT.md:
>
> - `"format": "zeltzeit-import"`, `"version": 1`, eine Liste `fests`.
> - Pro Fest `name` und, wenn erkennbar, `kind`. Tage mit Datum `JJJJ-MM-TT` unter `days`; Beträge für mehrere Tage zusammen unter `multiDays`; Nachzahlung, Bonus, Unterkunft, Strafe, Besteckgeld, Trinkgeld an Küche usw. für das ganze Fest unter `posts`.
> - Beträge immer positiv; Abzüge über die passende Kategorie (`tip_out`, `cutlery_fee`, `penalty`, `accommodation`, `other_expense`). Steuer, die der Veranstalter einbehält, als `tax_withheld`.
> - Ungefähre Beträge („~“, „ca.“, „oder so“) mit `"certainty": "estimated"`.
> - Rechne nichts zusammen und lass Summen und Durchschnitte weg; die App rechnet selbst.
> - Wenn ein Datum fehlt oder etwas unklar ist, frag nach, statt zu raten.
> - Gib nur das JSON aus.
