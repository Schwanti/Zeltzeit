# Zeltzeit – Konzept

> Verdienst-Tracker für Festbedienungen. Name vorläufig (siehe Abschnitt 11).
> Status: v1.0 – Planung abgeschlossen · Stand: 16.12.2026
> Verwandte Dokumente: [ANFORDERUNGEN.md](ANFORDERUNGEN.md) · [TESTKONZEPT.md](TESTKONZEPT.md) · [adr/](adr/)

## 1. Vision

Eine App, mit der eine Bedienung auf Bierzelten, Volksfesten, Hochzeiten und Firmenfeiern ihre Einsätze, Einnahmen und Ausgaben **direkt nach der Schicht am Handy** erfasst. Summen, Durchschnitte und Netto-Verdienst rechnet die App immer korrekt und einheitlich aus.

Handschriftliche bzw. Notiz-App-Rechnungen führen nachweislich zu Fehlern (siehe Anhang A). Die App ersetzt sie durch eine einzige, getestete Rechenlogik.

## 2. Scope

### Im Scope (MVP)

- Zuerst ein Nutzer (Eigengebrauch), aber mit Konto: Anmeldung mit Google, Daten auf einem Server (Supabase, EU), auf allen Geräten gleich (ADR 0011)
- Erfassen von Festen, Schichten, Einnahmen und Ausgaben
- Automatische Auswertung pro Fest, pro Jahr und gesamt
- Installierbar als App (PWA); Eintragen geht auch offline und wird hochgeladen, sobald wieder Netz da ist
- Datensicherung per Export/Import (JSON) und Export als CSV
- Übernahme der Bestandsdaten 2025 und 2026

### Bewusst nicht im MVP

- Teilen von Festen im Team (Team-Feste, ADR 0014): kommt nach 1.0 in Meilenstein M7. Die Anmeldung mit Google steht jedem offen.
- Erfassung von Umsatz und Provisionssatz. Erfasst werden **nur ausgezahlte Beträge**; das Datenmodell wird aber so angelegt, dass Umsatz später ergänzt werden kann.
- Native App-Store-Apps
- Steuerberatung (später höchstens Aufbereitung von Daten)

## 3. Glossar

| Begriff           | Bedeutung                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Fest**          | Ein Einsatz bei einem Veranstalter, z. B. „Volksfest Musterstadt 2026“. Kann mehrere Wochenenden umfassen.                           |
| **Schicht**       | Ein Arbeitstag bzw. Arbeitseinsatz innerhalb eines Festes (Datum, optional Uhrzeit und Rolle).                                       |
| **Buchung**       | Ein einzelner Geldbetrag: Einnahme oder Ausgabe, mit Kategorie. Gehört zu einer Schicht oder zum Fest.                               |
| **Sammelbuchung** | Ein Betrag, der für mehrere Schichten zusammen ausgezahlt wurde („Sa+So zusammen 500 €“).                                            |
| **Nachzahlung**   | Nachträgliche Auszahlung nach Festende, gehört zum Fest und keinem Tag.                                                              |
| **Soll**          | Aus Stundensatz × Stunden berechneter, erwarteter Betrag.                                                                            |
| **Ist**           | Tatsächlich ausgezahlter Betrag.                                                                                                     |
| **Einbehalt**     | Teil der Provision, den der Veranstalter zurückhält; daraus zahlt er die Steuer, der Rest kommt als Nachzahlung. Wird nicht erfasst. |
| **Info-Posten**   | Betrag, der angezeigt wird, aber in keine Summe einfließt (einbehaltene Steuer).                                                     |
| **Team-Fest**     | Ein Fest, das mehrere Konten teilen, weil sie als Team in einen Geldbeutel arbeiten und die Kasse untereinander aufteilen (ADR 0014). |
| **Mitglied**      | Konto, das ein Team-Fest sieht und bearbeitet. Alle Mitglieder sind gleichberechtigt; der Ersteller kann zusätzlich das Fest für alle löschen. |
| **Teambuchung**   | Buchung in einem Team-Fest, die für jedes Mitglied gilt, das an dem Tag da war. Der Betrag ist der **Anteil pro Kopf**.            |
| **Einzelbuchung** | Buchung in einem Team-Fest für genau ein Mitglied (z. B. Fahrtkosten, Nachzahlung). Sichtbar nur für dieses Mitglied und wer sie eingetragen hat. |
| **Anwesenheit**   | Wer an einem Tag eines Team-Festes da war: die Mitglieder mit einer gearbeiteten Schicht an diesem Datum.                          |

## 4. Domänenmodell

Alle Datensätze tragen zusätzlich die Basisfelder `id` (UUIDv7), `ownerId`, `createdAt`, `updatedAt`, `deletedAt?` und `rev` (ADR 0009). Sie sind unten nicht jeweils wiederholt.

```
Fest
 ├─ name, ort, veranstalter?, art, notiz?
 ├─ status: LÄUFT | NACHZAHLUNG_OFFEN | ABGESCHLOSSEN
 ├─ vergütung: { modell: PROVISION | STUNDENLOHN | PAUSCHALE | GEMISCHT, stundensatzCent? }
 ├─ Schicht[]
 │    ├─ datum, von?, bis?, rolle?, status, notiz?
 │    └─ (Buchungen verweisen auf Schicht)
 └─ Buchung[]
      ├─ festId, schichtIds[] (leer = Fest-Ebene; >1 = Sammelbuchung)
      ├─ richtung: EINNAHME | AUSGABE | INFO (ergibt sich aus der Kategorie)
      ├─ kategorie (stabiler Schlüssel, z. B. `provision`; Anzeige-Text aus dem Sprachkatalog)
      ├─ betragCent (immer positiv, Richtung bestimmt Vorzeichen)
      ├─ verteilung? (bei Sammelbuchung: GLEICHMÄSSIG | MANUELL + Anteile)
      ├─ status: BESTÄTIGT | GESCHÄTZT | THEORETISCH
      ├─ stundenlohn? (Rechnung nach Regel 17: Sekunden, Stundensatz in Cent; nur bei einem Tag)
      └─ notiz?
```

**Art des Festes:** Volksfest/Bierzelt, Kellerfest, Hochzeit, Firmenfeier, Weihnachtsmarkt, Ausschank, Sonstiges.

**Rolle:** Bedienung, Abräumer, Schänke, Sonstiges; Schichtzeit frei (früh, Mittelschicht, ganzer Tag …).

**Schicht-Status:** GEARBEITET, AUSGEFALLEN (z. B. Open Air abgesagt, Betrag nur theoretisch). Schichten werden **nur nachträglich** erfasst, eine Vorausplanung gibt es im MVP nicht.

**Fest-Status (Lebenszyklus):**

```
LÄUFT ──„Fest beenden“──┬── Nachzahlung erwartet? ja ──► NACHZAHLUNG_OFFEN ──Nachzahlung eingetragen / „abschließen“──► ABGESCHLOSSEN
                        └── nein ─────────────────────────────────────────────────────────────────────────────────────► ABGESCHLOSSEN
```

- Ein Fest wird über „Neues Fest“ angelegt und hat dann den Status LÄUFT. Schichten entstehen automatisch mit der ersten Buchung für ein Datum.
- „Nachzahlung offen“ ist **optional**: Beim Beenden fragt die App, ob noch eine Nachzahlung kommt. Viele Feste haben keine, dann geht es direkt auf ABGESCHLOSSEN.
- Wird eine Nachzahlung eingetragen, schlägt die App vor, das Fest abzuschließen.
- Ist der letzte Eintrag eines laufenden Festes mehr als 3 Tage her, schlägt die App auf „Heute“ „Fest beenden“ vor (Regel 21).
- Der Status ist reine Organisation und hat keinen Einfluss auf die Rechenregeln.

**Kategorien:**

| Einnahmen                                                            | Ausgaben                                         | Info                |
| -------------------------------------------------------------------- | ------------------------------------------------ | ------------------- |
| **Tagesverdienst** (Endbetrag aus Provision und Trinkgeld, Standard) | Trinkgeld abgegeben (Küche, Schänke, Toilette …) | Einbehaltene Steuer |
| Provision (nur wenn getrennt erfasst)                                |                                                  |                     |
| Lohn (Stunden/Pauschale)                                             | Besteckgeld                                      |                     |
| Trinkgeld erhalten                                                   | Strafe                                           |                     |
| Nachzahlung                                                          | Unterkunft                                       |                     |
| Bonus                                                                | Fahrtkosten                                      |                     |
| Sonstiges                                                            | Sonstiges                                        |                     |

**Einbehalt, Steuer und Nachzahlung:** Der Veranstalter behält einen Teil der Provision ein. Davon zahlt er die Steuer, der Rest kommt als Nachzahlung. Vom Einbehalt selbst bekommt die Bedienung nichts mit. Erfasst wird daher immer nur, **was tatsächlich ausgezahlt wurde**: die Tagesbeträge und später die Nachzahlung. Die einbehaltene Steuer kann optional als **Info-Posten** erfasst werden, falls sie bekannt ist. Sie ist keine Ausgabe und fließt in keine Summe ein (Abschnitt 5, Regel 12).

**Team-Feste (ADR 0014):** Ein Fest kann mit anderen Konten geteilt werden.

```
Fest (geteilt)
 ├─ Mitglied[]: userId, Ersteller?, nachzahlungOffen (persönlich), ausgetretenAm?
 ├─ Einladung[]: Link mit Ablauf (7 Tage), mehrfach nutzbar, widerrufbar
 ├─ Schicht[]: je Mitglied und Datum (ownerId = das Mitglied) → Anwesenheit
 ├─ Buchung[]
 │    ├─ umfang: TEAM | PERSON
 │    ├─ TEAM: tage[] (Datum; >1 = Sammelbuchung über Tage), Betrag = Anteil pro Kopf
 │    └─ PERSON: beguenstigt (Mitglied), schichtIds[] wie bisher
 └─ Protokoll: wer hat wann was geändert (nur anhängen, auf dem Server)
```

- **Vorgabe für den Umfang nach Kategorie**, beim Eintragen umschaltbar: Teambuchung für Tagesverdienst, Provision, Trinkgeld erhalten, Trinkgeld abgegeben, Besteckgeld, Strafe und Bonus; Einzelbuchung für Fahrtkosten, Unterkunft, Lohn, einbehaltene Steuer, Sonstiges. **Nachzahlung ist immer eine Einzelbuchung.**
- **Anwesenheit:** Beim Eintragen einer Teambuchung sind alle Mitglieder als „da“ vorgewählt. Jedes Mitglied kann sich und andere an einem Tag aus- und eintragen.
- **Status:** „Läuft“ und „abgeschlossen“ gelten für alle. „Nachzahlung offen“ ist ein persönlicher Merker je Mitglied; für dich ist das Fest abgeschlossen, wenn es beendet ist und deine Nachzahlung da ist oder du den Merker entfernst.
- **Ein bestehendes Fest teilen:** Bisherige Buchungen werden nach der Vorgabe oben zu Team- oder Einzelbuchungen; anwesend ist zunächst nur, wer teilt. Vorschau vor dem Teilen.
- **Beitreten mit eigenem Fest:** Wer dasselbe Fest schon angelegt hat, wählt es beim Beitritt aus. Seine Einzelbuchungen werden übernommen, seine Kassenbuchungen nicht (es gilt der Stand des Teams); sein Fest wird danach weich gelöscht. Vorschau vor dem Beitritt.
- **Austreten oder entfernt werden:** Die Person bekommt eine private Kopie mit ihren Tagen, ihren Anteilen und ihren Einzelbuchungen bis dahin.
- **Sichtbarkeit:** Jedes Mitglied sieht nur die eigenen Zahlen (Regel 24), die Teambuchungen und an jedem Tag, wer da war. Mitglieder sehen voneinander nur den Anzeigenamen.

Vorbereitung auf später: `Schicht` bekommt optionale Felder `umsatzCent` und `provisionssatz`, die im MVP nicht in der Oberfläche auftauchen.

## 5. Rechenregeln (verbindlich)

Alle Beträge werden als **ganze Cent (Integer)** gespeichert und gerechnet. Gerundet wird nur bei Multiplikationen (Stunden × Satz), kaufmännisch auf ganze Cent.

1. **Berücksichtigte Buchungen:** Status BESTÄTIGT und GESCHÄTZT zählen. THEORETISCH wird angezeigt, zählt aber in **keiner** Summe. GESCHÄTZTE Beträge werden in Summen als „enthält Schätzungen“ markiert.
2. **Brutto (Fest)** = Summe aller Einnahmen (Schichten und Fest-Ebene).
3. **Abzüge (Fest)** = Summe aller Ausgaben.
4. **Netto (Fest)** = Brutto − Abzüge.
5. **Arbeitstage** = Anzahl Schichten mit Status GEARBEITET.
6. **Ø pro Tag** wird als Ø Brutto/Tag (**Standardanzeige**) und Ø Netto/Tag (im Detail) ausgewiesen. Nachzahlungen und Abzüge auf Fest-Ebene fließen ein, weil sie zum Fest gehören.
7. **Ø pro Stunde** = Brutto (Standard) bzw. Netto / Summe der Arbeitsstunden. Wird nur angezeigt, wenn für alle gearbeiteten Schichten Uhrzeiten vorliegen.
8. **Sammelbuchung:** Zählt für Fest-Summen einmal voll. Für Tageswerte wird sie verteilt: gleichmäßig (Rest-Cents nacheinander auf die zeitlich ersten Schichten, kein Anteil weicht mehr als 1 Cent ab) oder manuell mit Anteilen, die exakt den Gesamtbetrag ergeben müssen.
9. **Soll/Ist** (zurückgestellt, wird nicht angezeigt; Lohn wird als Tages- oder Mehrtagesbetrag erfasst): Bei Stundenlohn ist Soll = Σ (Stunden × Stundensatz) über alle Schichten und Ist = Σ Lohn-Einnahmen. Die Differenz wird angezeigt, aber nicht gebucht.
10. **Jahreszuordnung:** Ein Fest gehört zum Jahr seiner ersten Schicht; ohne Schichten zum Jahr, in dem es angelegt wurde.
11. **Jahres-/Gesamtsumme** = Summe der Netto-Werte der Feste. Es gibt keine zweite Rechenart.
12. **Einbehaltene Steuer** ist ein reiner Info-Posten: Sie wird im Fest-Detail und in der Jahresübersicht angezeigt, ist aber weder Einnahme noch Ausgabe und ändert Brutto und Netto nicht. Grund: Dieses Geld wurde nie ausgezahlt. Wer sie zusätzlich abzieht, zieht sie doppelt ab.
13. **Begriffe:** _Brutto_ = alles Erhaltene vor eigenen Ausgaben (Tagesbeträge + Nachzahlung + Bonus + Trinkgeld erhalten …). _Netto_ = Brutto − eigene Ausgaben (Unterkunft, Trinkgeld abgegeben, Besteckgeld, Strafe …).
14. **Zeitliche Zuordnung von Beträgen** (für Monatsverlauf und Vergleich „bis heute“): Tagesbuchungen gehören zum Datum ihres Tages, Anteile von Sammelbuchungen zu ihren jeweiligen Tagen. Fest-Posten (Nachzahlung, Unterkunft …) haben kein eigenes Datum und gehören zum **letzten Tag** des Festes; ein Fest ohne Tage zum Tag seiner Anlage.
15. **Vorjahresvergleich „bis heute“:** Netto des laufenden Jahres bis zum heutigen Kalendertag gegen Netto des Vorjahres bis zum selben Kalendertag (29. Februar zählt im Nicht-Schaltjahr als 28. Februar), jeweils nach Regel 14. Veränderung in Euro und Prozent; Prozent nur, wenn das Vorjahr größer als 0 ist.
16. **Wochentags-Schnitt:** Ø Tageseinnahmen (Tageswerte nach Regel 8, ohne Fest-Posten) je Wochentag, nur über gearbeitete Tage.
17. **Betrag aus Stunden × Stundenlohn** (Eingabehilfe, FA-BUC-10): Betrag = Stunden × Stundenlohn, kaufmännisch auf ganze Cent gerundet. Stunden werden als Dezimalzahl mit höchstens zwei Nachkommastellen („6,5“) oder als Stunden:Minuten („6:30“) eingegeben und intern in ganzen Sekunden gerechnet. Gespeichert werden an der Lohn-Buchung der Betrag und die Rechnung (Stunden und Stundenlohn); der Betrag bleibt maßgeblich, die Rechnung ist nur Herkunft. Die Rechnung gibt es nur bei Buchungen für genau einen Tag. Beim Bearbeiten lassen sich Stunden und Stundenlohn wieder ändern; wird der Betrag direkt eingegeben, entfällt die Rechnung. Ältere Buchungen, deren Rechnung nur in der Notiz steht („6,5 Std. × 12,00 €“), werden beim Bearbeiten so übernommen, wenn die Rechnung den Betrag ergibt. Der Stundenlohn wird am Fest für die nächste Eingabe gemerkt.
18. **Vergleich gleicher Feste über die Jahre:** Feste gelten als dasselbe Fest, wenn ihre Namen gleich sind; Groß- und Kleinschreibung, Leerzeichen am Rand und mehrfache Leerzeichen, Umlaute und ß (wie ihre Umschreibung) sowie Akzente zählen dabei nicht. Verglichen werden nur Namen, die in mindestens zwei verschiedenen Jahren (Regel 10) vorkommen. Je Fest stehen Ø Brutto/Tag (Regel 6), Arbeitstage und Netto, nach dem ersten Tag sortiert (ohne Tage nach dem Jahr). Die Veränderung ist Ø Brutto/Tag minus dem Ø Brutto/Tag des vorigen Festes mit diesem Namen, in Euro und ganzen Prozent; Prozent nur, wenn der vorige Wert größer als 0 ist; ohne Ø Brutto/Tag bei einem der beiden gibt es keine Veränderung.
19. **Jahresvergleich in der Auswertung:** Ein Jahr wird mit dem Vorjahr verglichen, wenn das Vorjahr Feste hat (Regel 10). Für das **laufende Jahr** gilt Regel 15 (Netto bis heute). Für **andere Jahre** werden die ganzen Jahre verglichen: Netto, Brutto, Arbeitstage und Ø Netto/Tag (Netto ÷ Arbeitstage) nach Regel 10 und 11; die Veränderung des Netto in Euro und ganzen Prozent, Prozent nur, wenn das Netto des Vorjahres größer als 0 ist.
20. **Kategorien im Jahr:** Je Kategorie die Summe der gezählten Buchungen (Regel 1) aller Feste des Jahres (Regel 10), getrennt nach Einnahmen und Ausgaben, absteigend nach Betrag; Sammelbuchungen zählen einmal voll (Regel 8), Fest-Posten zählen mit. Die Summe der Einnahmen ist das Brutto, die Summe der Ausgaben die Abzüge des Jahres. Eine Kategorie mit geschätzten Beträgen wird markiert. Einbehaltene Steuer steht getrennt als Info (Regel 12).
21. **Vorschlag „Fest beenden“:** Die letzte Aktivität eines Festes ist das Spätere von seinem letzten Tag und dem Arbeitstag (Ende um 06:00), an dem zuletzt eine Buchung angelegt wurde; ohne Buchungen zählt der Arbeitstag der Anlage. Liegt sie bei einem laufenden Fest mehr als 3 Tage vor dem heutigen Arbeitstag, schlägt die App „Fest beenden“ vor und nennt die Zahl der Tage. „Läuft noch“ blendet den Vorschlag aus, bis die letzte Aktivität später liegt als beim Ausblenden; gemerkt wird das auf dem Gerät.
22. **Hinweis bei ungewöhnlichen Beträgen** (nie blockierend): Geprüft wird nur eine Buchung für genau einen Tag. (a) **Hoher Betrag:** Eine Einnahme, die mehr als das Dreifache des Ø Brutto/Tag (Regel 6) des Festes ist, wenn das Fest ohne diese Buchung mindestens 3 Arbeitstage hat. (b) **Doppelt:** Am selben Tag gibt es schon eine Buchung mit gleichem Betrag und gleicher Kategorie (Einnahme oder Ausgabe). Beim Bearbeiten zählt die Buchung selbst weder im Schnitt noch als Doppel.
23. **Neues Fest nach Vorlage:** Übernommen werden Name, Art, Vergütung, Stundensatz, Ort und Veranstalter, nicht Notiz, Status, Tage und Buchungen. Steht im Namen eine Jahreszahl (19xx oder 20xx als eigenes Wort), wird sie durch das aktuelle Jahr ersetzt; sonst bleibt der Name gleich, damit der Vergleich nach Regel 18 greift.
24. **Team-Fest: Sicht eines Mitglieds** (ADR 0014): Alle Zahlen eines Team-Festes werden je Mitglied aus seiner Sicht gerechnet; danach gelten die Regeln 1–23 unverändert, es gibt keine Team-Summe. Zur Sicht eines Mitglieds gehören (a) seine eigenen Schichten, (b) seine Einzelbuchungen, (c) von jeder Teambuchung der Anteil der Tage, an denen es anwesend war: Bei einem Tag der volle Betrag, sonst die Tagesanteile nach Regel 8 (über die Tage der Buchung verteilt, nicht über die Mitglieder), gezählt nur für die anwesenden Tage. In der Sicht ist dieser Anteil eine Buchung des Mitglieds auf seine Schichten dieser Tage. (d) Eine Teambuchung ohne Tag (Fest-Ebene) zählt voll für jedes Mitglied mit mindestens einem Arbeitstag im Fest. Der Betrag einer Teambuchung ist immer der Anteil pro Kopf und wird nie durch die Zahl der Mitglieder geteilt. **Hinweis Dublette** (nie blockierend, wie Regel 22 b): Gibt es für einen Tag schon eine Teambuchung derselben Kategorie, nennt die App beim Eintragen Betrag und wer sie eingetragen hat; entsteht eine solche Dublette trotzdem (offline), zeigt das Fest nach dem Abgleich einen Hinweis.

## 6. Anforderungen

Die vollständigen funktionalen und nicht-funktionalen Anforderungen mit Priorität und Abnahmekriterien stehen in [ANFORDERUNGEN.md](ANFORDERUNGEN.md).

## 6a. Bedienkonzept

**Grundsatz:** Pro Arbeitstag wird standardmäßig **eine Zahl** erfasst, nämlich der **Tagesverdienst**: der Endbetrag, den die Bedienung am Abend bekommt, Provision und Trinkgeld zusammen. Provision und Trinkgeld getrennt, Trinkgeld abgegeben, Abzüge usw. sind optionale Zusatzeinträge.

**Vergütungsmodell und Standard-Kategorie:** Endbetrag (Provision und Trinkgeld, Standard) → Tagesverdienst; Stundenlohn und Trinkgeld, Pauschale sowie Provision und Lohn → Lohn. Zur Wahl stehen beim Fest nur Endbetrag, „Stundenlohn und Trinkgeld“ und „Provision und Lohn“; die Pauschale bleibt im Datenmodell und erscheint nur bei Festen, die sie schon haben.

**Stunden beim Eintragen:** Stunden × Stundenlohn (Regel 17) gibt es nur bei „Stundenlohn und Trinkgeld“ (startet so) und „Provision und Lohn“ (auf Wunsch), beim Eintragen und beim Bearbeiten einer Einnahme für einen Tag. Beim Bearbeiten startet das Formular so, wie die Buchung erfasst wurde: mit Stunden und Stundenlohn oder mit dem Betrag. Bei Endbetrag-Festen steht nur das Betragsfeld da. Unabhängig davon lassen sich bei jeder Vergütung unter „Mehr Angaben“ Beginn und Ende der Schicht mit eintragen (FA-BUC-13); vorhandene Zeiten des Tages sind vorausgefüllt.

| #   | Bildschirm        | Inhalt                                                                                                                                                                                                                                              |
| --- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Heute** (Start) | Oben das laufende Fest mit Zwischenstand; unten die Knöpfe „+ Einnahme“ und „− Ausgabe“ (ohne laufendes Fest: schmale Zeile „Neues Fest anlegen“). Darunter das **Dashboard „Dein Jahr“** mit den interessantesten Zahlen, siehe unten.                                            |
| 2   | **Feste**         | Liste pro Jahr: Name, Zeitraum, Brutto, Netto, Ø/Tag, Status-Badge; Filter „Nachzahlung offen“                                                                                                                                                      |
| 3   | **Fest-Detail**   | Kennzahlen, Tage mit Beträgen, Posten auf Fest-Ebene, Aktionen (Eintragen, Fest beenden, Bearbeiten)                                                                                                                                                |
| 4   | **Eintragen**     | Großes Betragsfeld oben mit der Zahlentastatur des Handys, direkt darunter „Speichern“ (auch bei offener Tastatur erreichbar), Tag (Standard: heute), Kategorie (Standard aus dem Vergütungsmodell), Schalter „geschätzt“, Link „+ weiterer Posten“ |
| 5   | **Auswertung**    | Auswahl „Alle“ oder ein Jahr. Alle: Netto gesamt, Jahre, Feste im Vergleich über die Jahre (Regel 18). Jahr: Netto mit Vorjahresvergleich (Regel 19), Rangliste der Feste nach Ø/Tag, Netto oder Ø/Stunde, Einnahmen und Abzüge nach Kategorie (Regel 20) |
| 6   | **Einstellungen** | Backup/Wiederherstellen, CSV-Export, Standardwerte (z. B. Vergütung)                                                                                                                                                                                |

**Startseite mit Dashboard (Abschnitt „Dein Jahr“ auf „Heute“):**

Die Startseite bleibt zuerst ein Werkzeug für den Festabend: Das laufende Fest steht immer oben, „Einnahme“ und „Ausgabe“ immer unten im Daumenbereich. Darunter folgt, ohne Umweg, der Überblick über das Jahr. Zwischen den Festen, wenn nichts läuft, ist das Dashboard der Hauptinhalt.

| Block                     | Inhalt                                                                                              | Warum                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Jahr bisher**           | Netto des Jahres groß, darunter in einem Satz Feste, Arbeitstage, Ø Netto/Tag                       | Die wichtigste Zahl auf einen Blick                   |
| **Vergleich zum Vorjahr** | „+1.234 € (+18 %) gegenüber dem Vorjahr bis heute“ (Regel 15)                                       | Faire Antwort auf „Läuft es besser als letztes Jahr?“ |
| **Offene Nachzahlungen**  | Anzahl und Namen, direkt antippbar                                                                  | Geld, das noch aussteht                               |
| **Monatsverlauf**         | Balken Netto je Monat, nach Fest aufgeteilt (Regel 14); Vorjahr als feine Linie                     | Saison im Überblick                                   |
| **Feste des Jahres**      | Jedes Fest des Jahres (Regel 10) mit Netto, Status bzw. Monat und Arbeitstagen, nach dem ersten Tag sortiert (wie die Balken von links nach rechts). Ein Tipp auf einen Balken hebt sein Fest in Diagramm und Liste hervor, die anderen treten zurück; ein zweiter Tipp oder „Alle Feste“ hebt das wieder auf | Woher das Jahres-Netto kommt                          |
| **Bestes Fest**           | Fest mit dem höchsten Ø Brutto/Tag im Jahr, mit Wert                                                | Wo lohnt es sich wieder hinzugehen                    |
| **Bester Tag**            | Höchster Tagesverdienst mit Datum und Fest                                                          | Persönlicher Rekord                                   |
| **Wochentage**            | Ø pro Wochentag (Regel 16), z. B. Sa am stärksten                                                   | Hilft bei der Planung, welche Tage man arbeitet       |
| **Wohin geht Geld**       | Summen der Abzüge nach Kategorie (Trinkgeld abgegeben, Unterkunft …) und einbehaltene Steuer (Info) | Transparenz über Kosten                               |
| **Gesamt**                | Netto über alle Jahre                                                                               | Langfristiger Überblick                               |

Gestaltung nach den Regeln aus Abschnitt 7: Zahlen im Vordergrund, Listen mit feinen Linien statt Kacheln, Diagramme schlicht; das laufende Fest ist blau, die anderen Feste bekommen nach ihrem ersten Tag feste Farbtöne (zehn Töne, zuerst Orange, Türkis, Gelb, Rosa, Grün, Violett; erst ab dem elften Fest wiederholt sich ein Ton), damit sich die Abschnitte der Monatsbalken unterscheiden lassen. Jeder Wert ist auch als Text lesbar (kein Wert nur im Diagramm). Jeder Block führt per Tap zur passenden Detailansicht unter „Auswertung“. Ohne Daten erscheinen die Blöcke nicht; mit wenig Daten nur die sinnvollen (z. B. kein Vorjahresvergleich im ersten Jahr).

Die Seite **„Auswertung“** bleibt die ausführliche Ansicht. Oben wählt man „Alle“ oder ein Jahr; die Wahl steht in der Adresse (`?jahr=2026`), damit „Dein Jahr“ direkt zum Jahr führt.

- **Alle:** Netto über alle Jahre, darunter die Jahre mit Netto (ein Tipp wählt das Jahr) und **„Feste im Vergleich“**: Feste, die es in mindestens zwei Jahren gibt, je Jahr mit Ø Brutto/Tag, Arbeitstagen, Netto und der Veränderung des Ø Brutto/Tag zum vorigen Mal (Regel 18). Beantwortet „Lohnt sich dieses Fest wieder?“.
- **Ein Jahr:** Netto des Jahres mit **Vorjahresvergleich** (Regel 19), die **Rangliste** der Feste mit Umschalter „Ø/Tag | Netto | Ø/Stunde“ (Standard Ø/Tag; Ø/Stunde nur, wenn mindestens ein Fest des Jahres vollständige Uhrzeiten hat; Feste ohne Wert stehen am Ende mit „–“; die Sortierung steht in der Adresse) und **Einnahmen und Abzüge nach Kategorie** mit der einbehaltenen Steuer als Info (Regel 20).

Die Liste aller Feste nach Jahren steht unter „Feste“; die Auswertung wiederholt sie nicht.

**Navigation:** untere Leiste mit vier Einträgen: Heute, Feste, Auswertung, Einstellungen. Fest-Detail und Eintragen öffnen sich darüber.

**Hauptablauf nach der Schicht (3 Taps; am iPhone ggf. ein Tap mehr, weil iOS die Tastatur nicht immer automatisch öffnet):**

```
App öffnen → „Heute“: Volksfest Musterstadt · Tag 5
→ „Einnahme“ → 480 → Speichern
```

**Neues Fest:** über „Neues Fest“ auf „Heute“ oder in der Fest-Liste. Name und Art sind Pflicht. Ort, Veranstalter, Vergütung und Notiz sind optional; Standard ist „Endbetrag (Provision und Trinkgeld)“. Ein Stundensatz wird nicht abgefragt; er wird beim ersten Eintragen mit „Stunden × Lohn“ am Fest gemerkt (Regel 17). Danach geht es zurück auf „Heute“. Im Fest-Detail legt „Neues Fest mit diesen Angaben“ ein Fest nach Vorlage an (Regel 23): Das Formular ist ausgefüllt, angelegt wird erst nach dem Prüfen.

**Lohn für mehrere Tage:** Beim Eintragen gibt es neben „Heute“, „Gestern“ und „Anderes Datum“ die Wahl „Mehrere Tage“ (Von–Bis). Der Betrag wird als Sammelbuchung gleichmäßig verteilt (Regel 8).

## 7. Gestaltung

Schlicht und sachlich, ohne typischen „AI-Look“: Zahlen im Vordergrund, Listen statt Kacheln, Graustufen plus eine Akzentfarbe (Diagramme dürfen Feste farbig unterscheiden), Systemschrift, keine Verläufe, Emojis oder Marketing-Texte. Die verbindlichen Regeln stehen in ANFORDERUNGEN.md, Abschnitt 3.2.

## 8. Technische Architektur

| Bereich          | Entscheidung                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Sprache          | TypeScript (strict)                                                                                                        |
| UI               | React + Vite                                                                                                               |
| PWA              | vite-plugin-pwa (Service Worker, installierbar)                                                                            |
| Lokale Datenbank | IndexedDB über Dexie, angebunden als Adapter hinter Repository-Ports                                                       |
| Struktur         | Monorepo mit npm workspaces: `@zeltzeit/core` (Domäne, Use Cases, Ports) und `apps/web` (PWA)                              |
| Validierung      | Zod (Formulare und Import)                                                                                                 |
| Routing          | React Router                                                                                                               |
| Tests            | Vitest (Unit, Integration), Testing Library, fake-indexeddb, Playwright (E2E); Details in [TESTKONZEPT.md](TESTKONZEPT.md) |
| Qualität         | ESLint, Prettier, GitHub Actions (Lint, Typecheck, Test, Build)                                                            |
| Hosting          | GitHub Pages (öffentliches Repository, kostenlos), siehe ADR 0004                                                          |

**Aufbau (Ports und Adapter, ADR 0009):**

```
packages/core/               @zeltzeit/core – läuft in Browser und Node
  src/domain/                Typen, Geld, Zeit, Rechenregeln, Zod-Schemas (reine Logik)
  src/application/           Use Cases, z. B. addEntry, closeFest, exportBackup
  src/ports/                 Schnittstellen: Repositories, Clock, IdGenerator, CurrentUser, Logger
  src/testing/               In-Memory-Adapter und Contract-Tests für alle Ports
apps/web/                    React-PWA
  src/adapters/              Dexie-Umsetzung der Ports, Migrationen
  src/features/              feste/, eintragen/, auswertung/, einstellungen/
  src/ui/                    Design-Tokens und Bausteine
  src/i18n/                  Sprachkatalog (de)
  src/main.tsx               Composition Root: verbindet Use Cases mit Adaptern
  e2e/                       Playwright-Tests
später: apps/api/            Backend mit demselben @zeltzeit/core und Datenbank-Adapter
```

Abhängigkeiten zeigen immer nach innen: Die Oberfläche kennt Use Cases, Use Cases kennen Domäne und Ports, nur Adapter kennen Dexie. Dadurch lassen sich Server, Konten und Sync später ergänzen, ohne Rechenlogik oder Oberfläche umzubauen.

## 9. Roadmap

| Meilenstein                    | Inhalt                                                                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M0 – Fundament**             | Projekt-Setup, CI, Linting, Geld-Typ, Domänenmodell, Rechenregeln mit Tests (inkl. Anhang A)                                                         |
| **M1 – Erfassen**              | Feste, Schichten und Buchungen anlegen, bearbeiten, löschen; Datenbank                                                                               |
| **M2 – Auswerten**             | Fest-Übersicht, Jahresübersicht, Gesamtübersicht                                                                                                     |
| **M3 – Absichern**             | JSON-Backup/-Restore, CSV-Export, Persistenz, Backup-Erinnerung                                                                                      |
| **M4 – Bestandsdaten**         | Eigene Feste 2025/2026 lokal als Backup-Datei aufbereiten, importieren und mit `npm run test:private` gegen die erwarteten Summen prüfen (nur lokal) |
| **M6 – Server und Konten**     | Supabase (EU), Anmeldung mit Google, Sync mit Offline-Warteschlange, Übernahme der lokalen Daten (ADR 0011); vor Release 1.0                      |
| **M5 – PWA & Release 1.0**     | Offline, installierbar, Hosting, Feinschliff                                                                                                         |
| **M7 – Team-Feste**            | Feste im Team teilen: Einladungslink, Teambuchungen mit Anwesenheit, Einzelbuchungen, Protokoll (ADR 0014); nach 1.0                              |
| später (1.x)                   | Alle Soll-Anforderungen, z. B. Soll/Ist, Vorjahresvergleich, Plausibilitätshinweise                                                                  |
| Ideen                          | Vorlagen „wie letztes Jahr“, Diagramme, Umsatz/Provision, Steuer-Jahresbericht                                                                       |
| Ausbau (vorbereitet, ADR 0009) | Konto löschen (M6-08), dauerhafte Teams                                                                                                              |

Die Umsetzung jedes Meilensteins wird als GitHub-Issues mit den zugehörigen Anforderungs-IDs geplant.

## 10. Offene Fragen

Offene Punkte werden zentral in ANFORDERUNGEN.md, Abschnitt 5, geführt.

Fragen zu einzelnen echten Festen werden nicht im Repository geführt (siehe Anhang A).

## 11. Name

**Vorläufig: Zeltzeit.** Kurz (8 Zeichen), passt vollständig unter das App-Icon und bleibt durch den doppelten Anlaut gut im Kopf.

| Verwendung                                     | Schreibweise |
| ---------------------------------------------- | ------------ |
| App-Name (Kopfzeile, Browser, Manifest `name`) | Zeltzeit     |
| Name unter dem Icon (Manifest `short_name`)    | Zeltzeit     |
| Technisch (Repository, Paketname, Domain)      | `zeltzeit`   |

Vor der endgültigen Festlegung werden Markenregister (DPMA/EUIPO), App-Stores und Domains geprüft. Engere Alternativen: Zelttage, Zelttagebuch, Festchronik, Stimmt so.

---

## Anhang A – Abnahmetests der Rechenregeln

**Datenschutz:** Echte Verdienstdaten gehören **nicht** ins Repository, auch nicht verschleiert. Sie liegen nur lokal im Ordner `private/`, der per `.gitignore` von Git ausgeschlossen ist. Ein optionaler Test prüft die echten Bestandsdaten nur, wenn diese Dateien lokal vorhanden sind.

Im Repository stehen ausschließlich **erfundene Beispielfälle**. Sie decken die Fehlerarten ab, die in handschriftlichen Notizen typischerweise auftreten:

| #   | Fall (fiktiv)                                                     |                           Erwartetes Netto | Geprüfte Regel                                                 |
| --- | ----------------------------------------------------------------- | -----------------------------------------: | -------------------------------------------------------------- |
| T1  | Fr 303 €, Sa 400 €, So 200,50 € (geschätzt), Nachzahlung 150,25 € |                                 1.053,75 € | Nachzahlung zählt zum Fest; geschätzt zählt mit Markierung     |
| T2  | wie T1, zusätzlich Unterkunft −100 €, Trinkgeld Küche −22 €       |                                   931,75 € | Ausgaben auf Fest-Ebene mindern Netto, Jahressumme nutzt Netto |
| T3  | Sammelbuchung Sa+So 500,01 €                                      |                  Sa 250,01 € / So 250,00 € | Gleichmäßige Verteilung, Rest-Cent auf erste Schicht           |
| T4  | 3 Schichten à 4,5 h bei 17 €/h, ausgezahlt 236 €                  | 236,00 €, Soll 229,50 €, Differenz +6,50 € | Soll/Ist, Rundung auf Cent                                     |
| T5  | Fr 250 € THEORETISCH, Sa 303 €                                    |                     303,00 €, 1 Arbeitstag | Theoretisch zählt nicht                                        |
| T6  | Fest A 1.000 € + Fest B 2.000,01 € netto                          |                                 3.000,01 € | Jahressumme = Σ Netto der Feste, keine Rundung zwischendurch   |
| T7  | Tage 909 €, Nachzahlung 50 €, einbehaltene Steuer 155 € (Info)    |                    959,00 € (Brutto 959 €) | Steuer-Info ändert keine Summe                                 |
| T8  | Kellerfest A 2025: 3 Tage, 900 € brutto; „kellerfest  a“ 2026: 2 Tage, 660 € brutto |     Ø 300 €/Tag → Ø 330 €/Tag, +30 € (+10 %) | Gleiche Feste über Namen ohne Groß-/Kleinschreibung (Regel 18) |
| T9  | 2025 Netto 2.000 €, 10 Arbeitstage; 2024 Netto 1.600 €, 8 Arbeitstage            | +400 € (+25 %), Ø Netto/Tag 200 € gegen 200 € | Ganzes Jahr gegen Vorjahr (Regel 19)                           |
| T10 | Tag 300 €, Sammelbuchung 2 Tage 500 €, Nachzahlung 50 €, Unterkunft 80 €, Steuer 40 € | Tagesverdienst 800 €, Nachzahlung 50 €; Unterkunft 80 €; Steuer-Info 40 € | Kategorien im Jahr, Sammelbuchung einmal voll (Regel 20)       |
| T11 | Tage 300 €, 320 €, 310 € (Ø 310 €/Tag); neue Einnahme 931 € bzw. 930 € | Hinweis „hoher Betrag“ bei 931 €, nicht bei 930 € | Mehr als das Dreifache, ab 3 Arbeitstagen (Regel 22) |
| T12 | Letzter Tag Fr 03.07., letzte Buchung angelegt am 05.07.; heute 09.07. | Vorschlag „Fest beenden“, 4 Tage | Letzte Aktivität, mehr als 3 Tage (Regel 21) |
| T13 | Team-Fest mit A, B, C. Teambuchung Sa 120 € (alle da), So 90 € (C nicht da); Einzelbuchung Fahrtkosten 15 € für A | A 195 €, B 210 €, C 120 €; Arbeitstage A 2, B 2, C 1 | Anteil pro Kopf, nur an anwesenden Tagen; Einzelbuchung nur für A (Regel 24) |
| T14 | Team-Fest mit A, B. Teambuchung Sammelbuchung Fr+Sa 200,01 €; B nur Sa da | A 200,01 €, B 100,00 € | Verteilung über Tage nach Regel 8, Anteil nur für anwesende Tage (Regel 24) |
| T15 | Team-Fest mit A, B, C. Teambuchung Bonus 30 € ohne Tag; C hat keinen Arbeitstag | A 30 €, B 30 €, C 0 € | Fest-Ebene zählt für Mitglieder mit Arbeitstag (Regel 24 d) |
