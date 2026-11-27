# Konzept – Verdienst-Tracker für Festbedienungen

> Arbeitstitel, Produktname noch offen (siehe Abschnitt 11).
> Status: Entwurf v0.1 · Stand: 27.11.2026

## 1. Vision

Eine App, mit der eine Bedienung auf Bierzelten, Volksfesten, Hochzeiten und Firmenfeiern ihre Einsätze, Einnahmen und Ausgaben **direkt nach der Schicht am Handy** erfasst. Summen, Durchschnitte und Netto-Verdienst rechnet die App immer korrekt und einheitlich aus.

Handschriftliche bzw. Notiz-App-Rechnungen führen nachweislich zu Fehlern (siehe Anhang A). Die App ersetzt sie durch eine einzige, getestete Rechenlogik.

## 2. Scope

### Im Scope (MVP)
- Nur ein Nutzer (Eigengebrauch), keine Konten, kein Server
- Erfassen von Festen, Schichten, Einnahmen und Ausgaben
- Automatische Auswertung pro Fest, pro Jahr und gesamt
- Offline-fähig, installierbar als App (PWA)
- Datensicherung per Export/Import (JSON) und Export als CSV
- Übernahme der Bestandsdaten 2025 und 2026

### Bewusst nicht im MVP
- Mehrere Nutzer, Cloud-Sync, Login
- Erfassung von Umsatz und Provisionssatz. Erfasst werden **nur ausgezahlte Beträge**; das Datenmodell wird aber so angelegt, dass Umsatz später ergänzt werden kann.
- Native App-Store-Apps
- Steuerberatung (später höchstens Aufbereitung von Daten)

## 3. Glossar

| Begriff | Bedeutung |
|---|---|
| **Fest** | Ein Einsatz bei einem Veranstalter, z. B. „Volksfest Musterstadt 2026“. Kann mehrere Wochenenden umfassen. |
| **Schicht** | Ein Arbeitstag bzw. Arbeitseinsatz innerhalb eines Festes (Datum, optional Uhrzeit und Rolle). |
| **Buchung** | Ein einzelner Geldbetrag: Einnahme oder Ausgabe, mit Kategorie. Gehört zu einer Schicht oder zum Fest. |
| **Sammelbuchung** | Ein Betrag, der für mehrere Schichten zusammen ausgezahlt wurde („Sa+So zusammen 500 €“). |
| **Nachzahlung** | Nachträgliche Auszahlung nach Festende, gehört zum Fest und keinem Tag. |
| **Soll** | Aus Stundensatz × Stunden berechneter, erwarteter Betrag. |
| **Ist** | Tatsächlich ausgezahlter Betrag. |

## 4. Domänenmodell

```
Fest
 ├─ id, name, ort, veranstalter?, art, notiz?
 ├─ status: LÄUFT | NACHZAHLUNG_OFFEN | ABGESCHLOSSEN
 ├─ vergütung: { modell: PROVISION | STUNDENLOHN | PAUSCHALE | GEMISCHT, stundensatzCent? }
 ├─ Schicht[]
 │    ├─ id, datum, von?, bis?, rolle?, status, notiz?
 │    └─ (Buchungen verweisen auf Schicht)
 └─ Buchung[]
      ├─ id, festId, schichtIds[] (leer = Fest-Ebene; >1 = Sammelbuchung)
      ├─ richtung: EINNAHME | AUSGABE
      ├─ kategorie
      ├─ betragCent (immer positiv, Richtung bestimmt Vorzeichen)
      ├─ verteilung? (bei Sammelbuchung: GLEICHMÄSSIG | MANUELL + Anteile)
      ├─ status: BESTÄTIGT | GESCHÄTZT | THEORETISCH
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

- Ein Fest entsteht mit der ersten Eintragung und hat dann den Status LÄUFT.
- „Nachzahlung offen“ ist **optional**: Beim Beenden fragt die App, ob noch eine Nachzahlung kommt. Viele Feste haben keine, dann geht es direkt auf ABGESCHLOSSEN.
- Wird eine Nachzahlung eingetragen, schlägt die App vor, das Fest abzuschließen.
- Ist der letzte Eintrag eines laufenden Festes mehr als 3 Tage her, schlägt die App „Fest beenden“ vor.
- Der Status ist reine Organisation und hat keinen Einfluss auf die Rechenregeln.

**Kategorien:**

| Einnahmen | Ausgaben |
|---|---|
| Lohn (Stunden/Pauschale) | Trinkgeld abgegeben (Küche, Schänke, Toilette …) |
| Provision | Besteckgeld |
| Trinkgeld erhalten | Strafe |
| Nachzahlung | Unterkunft |
| Bonus | Steuer |
| Sonstiges | Fahrtkosten |
| | Sonstiges |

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
8. **Sammelbuchung:** Zählt für Fest-Summen einmal voll. Für Tageswerte wird sie verteilt: gleichmäßig (Rest-Cent auf die erste Schicht) oder manuell mit Anteilen, die exakt den Gesamtbetrag ergeben müssen.
9. **Soll/Ist:** Bei Stundenlohn ist Soll = Σ (Stunden × Stundensatz) über alle Schichten und Ist = Σ Lohn-Einnahmen. Die Differenz wird angezeigt, aber nicht gebucht.
10. **Jahreszuordnung:** Ein Fest gehört zum Jahr seiner ersten Schicht.
11. **Jahres-/Gesamtsumme** = Summe der Netto-Werte der Feste. Es gibt keine zweite Rechenart.

## 6. Kern-Anwendungsfälle (MVP)

| # | Als Bedienung möchte ich … | Akzeptanzkriterium |
|---|---|---|
| UC1 | ein Fest anlegen | Name, Ort, Art, Vergütungsmodell; in unter 30 s möglich |
| UC2 | nach der Schicht den Tagesverdienst eintragen | Höchstens 3 Taps vom Start bis „Speichern“ für den Standardfall (heute, letztes Fest, Betrag) |
| UC3 | Trinkgeld, Abzüge und Nachzahlungen erfassen | Kategorie wählbar, auch nachträglich |
| UC4 | einen Betrag für mehrere Tage erfassen | Schichten auswählen, Verteilung sichtbar |
| UC5 | einen Betrag als geschätzt/theoretisch markieren | Kennzeichnung in Listen und Summen sichtbar |
| UC6 | eine Fest-Übersicht sehen | Brutto, Abzüge, Netto, Arbeitstage, Ø/Tag, ggf. Ø/Stunde, Soll/Ist |
| UC7 | eine Jahresübersicht sehen | Alle Feste mit Netto und Ø/Tag, sortierbar; Jahressumme; Vergleich mit Vorjahr |
| UC8 | meine Daten sichern und wiederherstellen | JSON-Export/-Import ohne Datenverlust (Roundtrip-Test) |
| UC9 | Daten für Excel exportieren | CSV mit einer Zeile pro Buchung |
| UC10 | offline arbeiten | Alle Funktionen ohne Netz nutzbar |
| UC11 | ein Fest beenden und offene Nachzahlungen sehen | Beim Beenden optionale Frage nach Nachzahlung; Liste „Nachzahlung offen“ in der Fest-Übersicht |

## 6a. Bedienkonzept

**Grundsatz:** Pro Arbeitstag wird standardmäßig **eine Zahl** erfasst, nämlich der Tagesverdienst. Trinkgeld erhalten oder abgegeben, Abzüge usw. sind optionale Zusatzeinträge.

| # | Bildschirm | Inhalt |
|---|---|---|
| 1 | **Heute** (Start) | Laufendes Fest mit Zwischenstand (Brutto bisher, Tag X, Ø/Tag) und großer Button „Schicht eintragen“. Ohne laufendes Fest: „Neues Fest“. |
| 2 | **Feste** | Liste pro Jahr: Name, Zeitraum, Brutto, Netto, Ø/Tag, Status-Badge; Filter „Nachzahlung offen“ |
| 3 | **Fest-Detail** | Kennzahlen, Tage mit Beträgen, Posten auf Fest-Ebene, Aktionen (Eintragen, Fest beenden, Bearbeiten) |
| 4 | **Eintragen** (Eingabefenster von unten) | Große Zahlentastatur, Tag (Standard: heute), Kategorie (Standard aus dem Vergütungsmodell), Schalter „geschätzt“, Link „+ weiterer Posten“ |
| 5 | **Auswertung** | Jahressumme, Vorjahresvergleich, Ranking der Feste nach Ø/Tag bzw. Ø/Stunde |
| 6 | **Einstellungen** | Backup/Wiederherstellen, CSV-Export, Standardwerte (z. B. Stundensatz) |

**Hauptablauf nach der Schicht (3 Taps):**

```
App öffnen → „Heute“: Volksfest Musterstadt · Tag 5
→ „Schicht eintragen“ → 590 → Speichern
```

**Neues Fest:** Name und Art sind Pflicht. Ort, Vergütungsmodell und Stundensatz sind optional, Standard ist Provision. Danach geht es direkt in „Eintragen“.

## 7. Nicht-funktionale Anforderungen

- **Mobile first**, einhändig bedienbar, große Touch-Ziele, auch mit müden Augen um 1 Uhr nachts gut lesbar (Dark Mode).
- **Offline-first:** Daten liegen lokal (IndexedDB). Es werden keine Daten an Dritte gesendet.
- **Datensicherheit lokal:** Beim ersten Start wird `navigator.storage.persist()` angefragt, damit der Browser (v. a. iOS Safari) die Daten nicht löscht. Dazu kommt eine regelmäßige Backup-Erinnerung, wenn der letzte Export länger als 30 Tage her ist.
- **Schema-Versionierung** der lokalen Datenbank mit Migrationen ab Version 1.
- **Sprache:** Deutsch. Texte zentral abgelegt, damit eine spätere Übersetzung möglich ist.
- **Formatierung:** de-DE (1.234,56 €, TT.MM.JJJJ).
- **Qualität:** Die Rechenlogik hat 100 % Testabdeckung, CI muss vor jedem Merge grün sein.

## 8. Technische Architektur

| Bereich | Entscheidung |
|---|---|
| Sprache | TypeScript (strict) |
| UI | React + Vite |
| PWA | vite-plugin-pwa (Service Worker, installierbar) |
| Lokale Datenbank | IndexedDB über Dexie |
| Validierung | Zod (Formulare und Import) |
| Routing | React Router |
| Tests | Vitest (Unit), Playwright (End-to-End) |
| Qualität | ESLint, Prettier, GitHub Actions (Lint, Typecheck, Test, Build) |
| Hosting | Statisches Hosting, z. B. GitHub Pages oder Cloudflare Pages |

**Schichten im Code:**

```
src/
  domain/      reine Logik, kein React, kein Dexie: Geld, Modelle, Berechnungen
  data/        Dexie-Schema, Migrationen, Repositories, Export/Import
  features/    feste/, schichten/, buchungen/, auswertung/, einstellungen/
  ui/          wiederverwendbare Komponenten
```

Das Modul `domain/` ist das Herzstück und kennt keine Oberfläche. So bleibt die Logik testbar und lässt sich später für ein Backend oder eine native App wiederverwenden.

## 9. Roadmap

| Meilenstein | Inhalt |
|---|---|
| **M0 – Fundament** | Projekt-Setup, CI, Linting, Geld-Typ, Domänenmodell, Rechenregeln mit Tests (inkl. Anhang A) |
| **M1 – Erfassen** | Feste, Schichten und Buchungen anlegen, bearbeiten, löschen; Datenbank |
| **M2 – Auswerten** | Fest-Übersicht, Jahresübersicht, Gesamtübersicht |
| **M3 – Absichern** | JSON-Backup/-Restore, CSV-Export, Persistenz, Backup-Erinnerung |
| **M4 – Bestandsdaten** | Import aller Feste 2025/2026 und Abgleich mit Anhang A |
| **M5 – PWA & Release 1.0** | Offline, installierbar, Hosting, Feinschliff |
| später | Soll/Ist-Assistent, offene Nachzahlungen, Vorlagen „wie letztes Jahr“, Diagramme, Umsatz/Provision, Steuer-Jahresbericht, Mehrbenutzer & Sync |

## 10. Offene Fragen

1. Wie wird eine vom Veranstalter einbehaltene Steuer fachlich behandelt (Ausgabe vs. Minderung der Einnahme)?
2. Produktname (siehe 11).

Fragen zu einzelnen echten Festen werden nicht im Repository geführt (siehe Anhang A).

## 11. Namensvorschläge

| Name | Gedanke |
|---|---|
| **Zeltgeld** | Kurz, sofort verständlich, gut als App-Icon-Name |
| **Bedienbörse** | Anspielung auf den Bedienungsgeldbeutel, Insider-Charme |
| **Schichtbuch** | Seriös, klingt nach professionellem Werkzeug |
| **Festkasse** | Neutral, passt auch zu Hochzeiten und Firmenfeiern |
| **Maßwerk** | Wortspiel aus Maßkrug und „Werkzeug/Werk“ |
| **Kerwakasse** | Fränkisch, regional, sympathisch |

---

## Anhang A – Abnahmetests der Rechenregeln

**Datenschutz:** Echte Verdienstdaten gehören **nicht** ins Repository, auch nicht verschleiert. Sie liegen nur lokal im Ordner `private/`, der per `.gitignore` von Git ausgeschlossen ist. Ein optionaler Test prüft die echten Bestandsdaten nur, wenn diese Dateien lokal vorhanden sind.

Im Repository stehen ausschließlich **erfundene Beispielfälle**. Sie decken die Fehlerarten ab, die in handschriftlichen Notizen typischerweise auftreten:

| # | Fall (fiktiv) | Erwartetes Netto | Geprüfte Regel |
|---|---|---:|---|
| T1 | Fr 300 €, Sa 400 €, So 200,50 € (geschätzt), Nachzahlung 150,25 € | 1.050,75 € | Nachzahlung zählt zum Fest; geschätzt zählt mit Markierung |
| T2 | wie T1, zusätzlich Steuer −100 €, Trinkgeld Küche −20 € | 930,75 € | Ausgaben auf Fest-Ebene mindern Netto, Jahressumme nutzt Netto |
| T3 | Sammelbuchung Sa+So 500,01 € | Sa 250,01 € / So 250,00 € | Gleichmäßige Verteilung, Rest-Cent auf erste Schicht |
| T4 | 3 Schichten à 4,75 h bei 15 €/h, ausgezahlt 220 € | 220,00 €, Soll 213,75 €, Differenz +6,25 € | Soll/Ist, Rundung auf Cent |
| T5 | Fr 250 € THEORETISCH, Sa 300 € | 300,00 €, 1 Arbeitstag | Theoretisch zählt nicht |
| T6 | Fest A 1.000 € + Fest B 2.000,01 € netto | 3.000,01 € | Jahressumme = Σ Netto der Feste, keine Rundung zwischendurch |
