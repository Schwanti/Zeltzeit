# Zeltzeit – Testkonzept

> Ergänzt [KONZEPT.md](KONZEPT.md) und [ANFORDERUNGEN.md](ANFORDERUNGEN.md).
> Status: v1.0 – Planung abgeschlossen · Stand: 30.11.2026

## 1. Ziele

1. **Jeder Euro stimmt.** Die Rechenlogik ist vollständig und nachvollziehbar getestet. Fehler wie in den alten Handnotizen (vergessene Nachzahlung, doppelt abgezogene Steuer, vermischtes Brutto und Netto) sind durch Tests ausgeschlossen.
2. **Keine Daten gehen verloren**, weder durch Updates und Migrationen noch durch Backup/Restore oder das Schließen der App.
3. **Die Hauptabläufe funktionieren auf echten Browser-Engines**, insbesondere auf WebKit (iOS Safari).
4. **Tests sind schnell und verlässlich.** Ein Test, der mal grün und mal rot ist, gilt als Fehler und wird sofort behoben oder entfernt.

## 2. Grundsätze

- **Testpyramide:** viele schnelle Unit-Tests, eine mittlere Zahl Integrationstests und wenige, gezielte E2E-Tests für die Abläufe, die für dich zählen.
- **Rechnen wird nur im Unit-Test geprüft.** Integrations- und E2E-Tests prüfen, dass die richtigen Zahlen _ankommen_, nicht jede Rechenvariante erneut.
- **Deterministisch:** feste Uhrzeit, feste Zeitzone `Europe/Berlin`, feste Sprache `de-DE`, keine Zufallswerte ohne festen Seed.
- **Nur fiktive Testdaten im Repository** (Randbedingung RB-03). Echte Daten werden nur lokal und optional geprüft (Abschnitt 8.3).
- **Erst der Test, dann der Fix:** Jeder gefundene Fehler bekommt zuerst einen Test, der ihn nachweist.
- **Rückverfolgbarkeit:** Jeder Test, der eine Anforderung prüft, trägt deren ID im Namen, z. B. `it('[FA-BUC-04] verteilt Sammelbetrag gleichmäßig')`.

## 3. Teststufen im Überblick

|                        | Unit                                    | Integration                                                     | E2E                                                     |
| ---------------------- | --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| **Prüft**              | Einzelne Funktionen der Domäne isoliert | Zusammenspiel von Domäne, Datenbank und Oberflächen-Komponenten | Komplette Abläufe in der gebauten App im echten Browser |
| **Umgebung**           | Node                                    | jsdom und `fake-indexeddb`                                      | Produktions-Build in Chromium und WebKit                |
| **Werkzeug**           | Vitest                                  | Vitest, Testing Library, fake-indexeddb                         | Playwright                                              |
| **Ort im Repo**        | `*/src/**/*.test.ts` (neben dem Code)   | `*/src/**/*.int.test.ts(x)`                                     | `apps/web/e2e/*.spec.ts`                                |
| **Laufzeit (Ziel)**    | < 5 s gesamt                            | < 30 s gesamt                                                   | < 3 min gesamt                                          |
| **Anzahl (Richtwert)** | viele (> 150)                           | mittel (30–60)                                                  | wenige (15–25)                                          |
| **Läuft**              | bei jedem Speichern lokal und in der CI | lokal und in der CI                                             | in der CI und lokal vor dem Push                        |

---

## 4. Unit-Tests

**Gegenstand:** alles im Paket `@zeltzeit/core` (`packages/core/`): Domäne, Use Cases und Zod-Schemas. Das Paket ist frei von React, Datenbank und Browser-APIs, deshalb lässt es sich ohne Umgebung testen. Use Cases werden mit den In-Memory-Adaptern getestet (ADR 0009).

**Abdeckungsziel:** `packages/core/src/domain/` 100 % Zeilen und Zweige (NFA-WAR-03), übriges `@zeltzeit/core` ≥ 95 %. Die CI bricht darunter ab.

### 4.1 Module und Prüfpunkte

| Modul                              | Prüfpunkte                                                                                                                                                                                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Geld** (`money`)                 | Rechnen nur in ganzen Cent; Formatierung `1.234,56 €`; negative Werte mit „−“; Grenzen 0 und 99.999,99 €                                                                                                                                                                   |
| **Betragseingabe** (`parseAmount`) | „480“, „480,5“, „480,50“, „0,01“ werden korrekt gelesen; abgelehnt werden „“, „,“, „1,234“, „-5“, „100000“ sowie Buchstaben; Punkt als Tausender- oder Dezimaltrenner wird eindeutig behandelt                                                                             |
| **Rechenregeln** (`calc`)          | Regeln 1–13 aus dem Konzept einzeln: Brutto, Abzüge, Netto, Arbeitstage, Ø Brutto/Tag, Ø Netto/Tag, Ø/Stunde nur bei vollständigen Zeiten, Status THEORETISCH zählt nicht, GESCHÄTZT wird gekennzeichnet, Steuer als Info-Posten ändert keine Summe, Jahressumme = Σ Netto |
| **Sammelbuchung** (`distribute`)   | Gleichmäßige Verteilung, Rest-Cent auf die erste Schicht; manuelle Anteile müssen exakt den Gesamtbetrag ergeben, sonst Fehler                                                                                                                                             |
| **Stunden** (`shiftHours`)         | 18:00–01:30 ergibt 7,5 h; Schicht über die Zeitumstellung (z. B. 24./25.10.2026) ergibt die tatsächlich gearbeiteten Stunden; fehlende Zeiten ergeben „unbekannt“                                                                                                          |
| **Arbeitstag** (`workday`)         | Eingabe um 01:15 wird dem Vortag zugeordnet, um 06:00 dem neuen Tag (FA-SCH-05)                                                                                                                                                                                            |
| **Soll/Ist** (`target`)            | Stunden × Satz, kaufmännisch auf Cent gerundet; Differenz mit Vorzeichen                                                                                                                                                                                                   |
| **Fest-Status** (`festStatus`)     | Erlaubte Übergänge LÄUFT → NACHZAHLUNG_OFFEN → ABGESCHLOSSEN sowie Wieder-Öffnen; unerlaubte Übergänge werfen einen Fehler                                                                                                                                                 |
| **Plausibilität** (`plausibility`) | Hinweis bei Betrag > 3× bisherigem Ø und bei gleichem Betrag doppelt am selben Tag; kein Hinweis beim ersten Tag                                                                                                                                                           |
| **Validierung** (Zod-Schemas)      | Gültige und ungültige Feste, Schichten, Buchungen und Backup-Dateien                                                                                                                                                                                                       |
| **Auswertung** (`reports`)         | Jahresübersicht, Vorjahresvergleich gleichnamiger Feste, Ranking, Summen pro Kategorie                                                                                                                                                                                     |
| **CSV** (`csv`)                    | Semikolon, Dezimalkomma, Escaping von `;`, `"` und Zeilenumbrüchen in Notizen                                                                                                                                                                                              |

### 4.2 Abnahmefälle aus dem Konzept

Die Testfälle T1–T7 aus Konzept, Anhang A, werden als eigene, gut lesbare Testdatei `packages/core/src/domain/acceptance.test.ts` umgesetzt. Jede Änderung der Rechenregeln muss dort einen neuen Fall bekommen.

### 4.3 Eigenschaftsbasierte Tests

Für Rechenlogik, die mit beliebigen Beträgen funktionieren muss, prüft **fast-check** Hunderte zufällige, aber reproduzierbare Eingaben (fester Seed) gegen Invarianten:

- Verteilung: Die Summe der Anteile ist immer exakt gleich dem Gesamtbetrag, und kein Anteil weicht mehr als 1 Cent vom anderen ab.
- Netto = Brutto − Abzüge für jede Buchungsmenge.
- Die Reihenfolge der Buchungen ändert kein Ergebnis.
- `parseAmount(format(x)) === x` für alle gültigen Beträge.
- Ein Info-Posten (Steuer) ändert nie Brutto oder Netto.

---

## 5. Integrationstests

**Gegenstand:** das Zusammenspiel mehrerer Teile, aber ohne kompletten Browser.

**Abdeckungsziel:** `apps/web/src/adapters/` ≥ 90 %, gesamt ≥ 80 % Zeilen.

### 5.1 Datenschicht (Dexie mit `fake-indexeddb`)

| ID        | Prüfung                                                                                                                                                  | Anforderung              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| IT-DAT-01 | Fest, Schicht und Buchung speichern, lesen, ändern, löschen über die Repositories                                                                        | FA-FEST-01–03, FA-BUC-07 |
| IT-DAT-02 | Erste Buchung für ein Datum legt die Schicht automatisch an; zweite Buchung am selben Tag landet in derselben Schicht                                    | FA-SCH-01, FA-SCH-02     |
| IT-DAT-03 | Fest löschen entfernt alle Schichten und Buchungen, aber keine fremden                                                                                   | FA-FEST-03               |
| IT-DAT-04 | Ein Fehler mitten in einer Transaktion hinterlässt keinen Teilzustand                                                                                    | NFA-ZUV-02               |
| IT-DAT-05 | Backup-Export → Import in eine leere Datenbank ergibt identische Daten                                                                                   | FA-DAT-01                |
| IT-DAT-06 | Fehlerhafte oder manipulierte Backup-Datei ändert nichts und liefert eine verständliche Meldung                                                          | FA-DAT-02                |
| IT-DAT-07 | **Migration:** Für jede Schema-Version liegt eine Beispiel-Datenbank als Fixture vor; jede wird auf die aktuelle Version migriert und inhaltlich geprüft | NFA-ZUV-04, FA-DAT-03    |
| IT-DAT-08 | Backup einer älteren Version lässt sich importieren                                                                                                      | FA-DAT-03                |
| IT-DAT-09 | CSV-Export aus der Datenbank enthält alle Buchungen mit korrekten Beträgen                                                                               | FA-DAT-04                |
| IT-DAT-10 | Es werden keine Summen gespeichert, Kennzahlen entstehen nur durch Berechnung                                                                            | NFA-ZUV-05               |
| IT-DAT-11 | Lasttest: 300 Feste und 5.000 Buchungen (generiert mit festem Seed) → Jahres- und Gesamtauswertung ≤ 200 ms                                              | NFA-PER-03               |

### 5.2 Oberflächen-Komponenten (Testing Library, jsdom)

Getestet wird aus Sicht des Nutzers: Elemente werden über Rolle und Beschriftung gefunden (`getByRole('button', { name: 'Speichern' })`), nie über CSS-Klassen.

| ID       | Prüfung                                                                                               | Anforderung          |
| -------- | ----------------------------------------------------------------------------------------------------- | -------------------- |
| IT-UI-01 | Eingabefenster: Ziffern tippen, Komma, Löschen; „Speichern“ erst bei gültigem Betrag aktiv            | FA-BUC-01, FA-BUC-09 |
| IT-UI-02 | Kategorie ist aus dem Vergütungsmodell vorbelegt (Provision bzw. Lohn)                                | FA-BUC-01            |
| IT-UI-03 | Nach dem Speichern zeigt das Fest-Detail den neuen Tag und die neuen Summen                           | FA-AUS-01            |
| IT-UI-04 | „Rückgängig“ nach dem Löschen stellt die Buchung wieder her                                           | FA-BUC-08            |
| IT-UI-05 | Sammelbuchung: Auswahl von Schichten, Vorschau der Verteilung, Fehler bei falschen manuellen Anteilen | FA-BUC-04            |
| IT-UI-06 | „Fest beenden“: Ja → NACHZAHLUNG_OFFEN, Nein → ABGESCHLOSSEN                                          | FA-FEST-05           |
| IT-UI-07 | Geschätzt wird mit „≈“, theoretisch durchgestrichen, Ausgaben mit „−“ dargestellt                     | NFA-DES-08           |
| IT-UI-08 | Ungespeicherte Eingabe: beim Schließen wird nachgefragt                                               | NFA-BED-04           |
| IT-UI-09 | Fehlerseite bei unerwartetem Fehler bietet „Backup exportieren“                                       | NFA-ZUV-06           |
| IT-UI-10 | Automatische Barrierefreiheitsprüfung (axe) für jede Bildschirm-Komponente                            | NFA-BAR-01           |
| IT-UI-11 | Wischen in der Buchungsliste: Knopf „Löschen“, Rückfrage bei Sammelbuchung, kein Öffnen beim Scrollen, Hinweis bis zur ersten Benutzung | FA-BUC-14 |

### 5.3 Contract-Tests für Ports (ADR 0009)

Für jeden Port (`FestRepository`, `ShiftRepository`, `EntryRepository`, `SettingsRepository`) gibt es in `packages/core/src/testing/` **einen** Test-Satz, der das erwartete Verhalten beschreibt. Er läuft gegen **jeden** Adapter:

| Adapter           | Läuft in                             |
| ----------------- | ------------------------------------ |
| In-Memory         | Unit-Stufe, Node                     |
| Dexie (IndexedDB) | Integrationsstufe mit fake-indexeddb |
| später: API/Sync  | Integrationsstufe gegen Test-Server  |

| ID        | Prüfung                                                                                                                                  | Anforderung           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| IT-CON-01 | Anlegen, Lesen, Ändern; `updatedAt` und `rev` steigen bei jeder Änderung                                                                 | NFA-ERW-03            |
| IT-CON-02 | Löschen setzt `deletedAt`; gelöschte Datensätze erscheinen in normalen Abfragen nicht mehr, „Wiederherstellen“ macht sie wieder sichtbar | NFA-ERW-04, FA-BUC-08 |
| IT-CON-03 | Abfragen liefern nur Datensätze des aktuellen `ownerId`                                                                                  | NFA-ERW-03            |
| IT-CON-04 | Abo-Funktion meldet jede Änderung genau einmal                                                                                           | NFA-ERW-05            |
| IT-CON-05 | IDs sind UUIDv7 und werden nie vom Speicher vergeben                                                                                     | NFA-ERW-02            |
| IT-CON-06 | Abfragen nach Jahr und Fest nutzen Indizes (kein Laden aller Daten)                                                                      | NFA-ERW-14            |
| IT-CON-07 | `listAll` liefert auch Gelöschtes, nur eigene Datensätze; `replaceAll` ersetzt atomar und lässt fremde Datensätze stehen                 | FA-DAT-01, FA-DAT-02  |

Ein neuer Adapter gilt erst als fertig, wenn er alle Contract-Tests besteht.

---

### 5.4 Server und Abgleich (ADR 0011, M6)

| ID        | Prüfung                                                                                                                       | Anforderung          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| IT-SRV-01 | Row Level Security gegen eine lokale Supabase (CLI in Docker): Nutzer B kann Zeilen von A weder lesen, anlegen, ändern noch löschen | FA-KON-04            |
| IT-SRV-02 | Migrationen laufen auf leerer Datenbank fehlerfrei durch; `server_updated_at` wird bei jedem Schreiben gesetzt                   | NFA-SRV-03           |
| IT-SRV-03 | Konto löschen: eigenes Konto samt allen Zeilen weg, fremde unberührt, altes Token kann nichts mehr hochladen, ohne Anmeldung gesperrt | FA-KON-07 |
| IT-SYN-01 | Sync-Dienst mit Fake-`RemoteStore`: Hochladen, Herunterladen, Löschungen über `deletedAt`                                         | FA-SYN-01, FA-SYN-02 |
| IT-SYN-02 | Konfliktregel als Eigenschaftstest: beide Geräte enden mit demselben Stand, egal in welcher Reihenfolge abgeglichen wird       | FA-SYN-04            |
| IT-SYN-03 | Netzfehler mitten im Hochladen: nichts geht verloren, nächster Versuch setzt fort                                              | FA-SYN-02            |
| IT-SYN-04 | Übernahme lokaler Daten: `ownerId` umgeschrieben, `rev` erhöht, alles hochgeladen                                              | FA-KON-06            |

Der Ablauf mit zwei Geräten (E2E-23), das Neuladen ohne Netz (E2E-25) und Konto löschen (E2E-26) laufen im CI-Job „E2E Abgleich“ gegen eine lokale Supabase (`supabase start`, Konfiguration `supabase/config.toml`, Test `apps/web/e2e-sync`, `playwright.sync.config.ts`). Der Supabase-Adapter für `RemoteStore` besteht denselben Contract-Test-Satz wie der Fake-Server. Migrationen und Row Level Security werden gegen einen echten Postgres getestet, in dem der benötigte Teil von Supabase nachgebildet ist (Schema `auth`, `auth.uid()`, Rollen `anon` und `authenticated`; `supabase/tests/auth-stub.sql`). Lokal: `npm run test:db` mit `DATABASE_URL`; in der CI ein eigener Job mit Postgres-Dienst. Google-Anmeldung lässt sich nicht automatisieren; Tests melden sich gegen die lokale Supabase mit Test-Nutzern per E-Mail und Passwort an. Diese Anmeldeart ist nur lokal aktiv.

## 6. End-to-End-Tests

**Gegenstand:** die gebaute App (`vite build` + `vite preview`) im echten Browser, mit echter IndexedDB und echtem Service Worker.

### 6.1 Browser und Geräte (Playwright-Projekte)

| Projekt            | Engine   | Gerät           | Warum                                              |
| ------------------ | -------- | --------------- | -------------------------------------------------- |
| `mobile-webkit`    | WebKit   | iPhone 14       | Steht für iOS Safari, die wichtigste Zielplattform |
| `mobile-chromium`  | Chromium | Pixel 7         | Steht für Android Chrome                           |
| `desktop-chromium` | Chromium | Desktop 1280 px | Auswertung am PC (Soll)                            |

Alle Projekte laufen mit `locale: 'de-DE'`, `timezoneId: 'Europe/Berlin'` und fester Uhrzeit über `page.clock`.

### 6.2 Szenarien

| ID     | Szenario                                                                                                                                                                              | Anforderungen                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| E2E-01 | **Erster Start:** leerer Zustand → „Erstes Fest anlegen“ → Fest mit Name und Art speichern                                                                                            | FA-APP-05, FA-FEST-01            |
| E2E-02 | **Nach der Schicht:** App öffnen → „Einnahme“ → Betrag → Speichern; dabei Taps zählen (≤ 3 plus Ziffern)                                                                     | FA-BUC-01, NFA-BED-02            |
| E2E-03 | **Ein ganzes Fest:** 4 Tage eintragen, einen davon als geschätzt, dazu Trinkgeld abgegeben, Unterkunft und Nachzahlung → Kennzahlen im Fest-Detail und in der Jahresübersicht stimmen | FA-BUC-02/03/05, FA-AUS-01/03/05 |
| E2E-04 | **Nach Mitternacht:** Uhr auf 01:15 → Eintrag landet beim Vortag                                                                                                                      | FA-SCH-05                        |
| E2E-05 | **Sammelbuchung:** „Sa+So zusammen“ eintragen → Tageswerte verteilt, Fest-Summe einmal gezählt                                                                                        | FA-BUC-04                        |
| E2E-06 | **Fest beenden mit Nachzahlung:** Beenden → „Ja“ → erscheint unter „Nachzahlung offen“ → Nachzahlung eintragen → „Fest abschließen“                                                   | FA-FEST-04/05/06, FA-ABR-01/04   |
| E2E-07 | **Fest beenden ohne Nachzahlung:** Beenden → „Nein“ → direkt abgeschlossen                                                                                                            | FA-FEST-05                       |
| E2E-08 | **Steuer-Info:** einbehaltene Steuer eintragen → Netto unverändert, Info sichtbar                                                                                                     | FA-ABR-02                        |
| E2E-09 | **Daten bleiben:** Daten eintragen → Seite neu laden und Browser-Kontext neu öffnen → alles da                                                                                        | NFA-ZUV-02                       |
| E2E-10 | **Backup und Wiederherstellen:** Export herunterladen → neuen, leeren Browser-Kontext öffnen → Datei importieren → identische Übersicht                                               | FA-DAT-01/02                     |
| E2E-11 | **Kaputtes Backup:** fehlerhafte Datei importieren → Meldung, bestehende Daten unverändert                                                                                            | FA-DAT-02                        |
| E2E-12 | **Offline:** App einmal laden → `context.setOffline(true)` → neu laden, eintragen, auswerten                                                                                          | NFA-KOM-04, FA-APP-01            |
| E2E-13 | **Update:** neue Version des Service Workers bereitstellen → Hinweis erscheint → während offener Eingabe kein automatisches Neuladen                                                  | FA-APP-02                        |
| E2E-14 | **Löschen mit Rückgängig** und **Fest löschen mit Bestätigung**                                                                                                                       | FA-BUC-08, FA-FEST-03            |
| E2E-15 | **Alle Daten löschen** mit Eingabe „LÖSCHEN“                                                                                                                                          | FA-DAT-07                        |
| E2E-16 | **Automatische Sicherung** im Konto nach dem Abgleich (in E2E-23 gegen lokale Supabase)                                                                                                                                  | FA-DAT-06                        |
| E2E-17 | **CSV-Export:** Datei herunterladen und Inhalt prüfen                                                                                                                                 | FA-DAT-04                        |
| E2E-18 | **Keine Fremdanfragen:** Während aller Szenarien werden Netzwerkanfragen mitgeschnitten; jede Anfrage an eine andere Domain als die App und die (lokale) Supabase lässt den Test scheitern                                  | NFA-SIC-01/02                    |
| E2E-19 | **Barrierefreiheit:** axe-Prüfung auf jedem Bildschirm in Hell und Dunkel                                                                                                             | NFA-BAR-01, NFA-DES-10           |
| E2E-20 | **Schmale Bildschirme:** Hauptabläufe bei 320 px Breite ohne horizontales Scrollen; Layout bei 200 % Schriftgröße                                                                     | NFA-KOM-03, NFA-BAR-04           |
| E2E-21 | **Tag bearbeiten:** Uhrzeiten über Mitternacht, Rolle, „ausgefallen“ setzen → Anzeige am Tag und Arbeitstage stimmen → Tag löschen mit Rückfrage                                      | FA-SCH-04/06/07/08               |
| E2E-22 | **Dashboard:** nach dem Eintragen zeigen „Dein Jahr“ und die Auswertung dieselbe Summe; Blöcke führen zu den Details                                                                  | FA-DSH-01/02/11, FA-AUS-04       |
| E2E-23 | **Zwei Geräte:** zwei Browser-Kontexte mit demselben Test-Nutzer; Gerät A offline eintragen → online → Gerät B zeigt den Eintrag | FA-SYN-01/02/05 |
| E2E-24 | **Anmeldung:** ohne Sitzung nur Anmeldeseite; nach Anmeldung Übernahme lokaler Daten mit Rückfrage; Abmelden mit wartenden Änderungen fragt nach | FA-KON-01/03/06 |
| E2E-25 | **Offline neu laden:** angemeldet eintragen → Sitzung abgelaufen → offline neu laden zeigt den letzten Stand, Eintragen geht → online wird hochgeladen, zweites Gerät sieht alles (gegen lokale Supabase) | FA-KON-02, NFA-KOM-04 |
| E2E-26 | **Konto löschen:** eintragen und abgleichen → Konto löschen → abgemeldet, alte Zugangsdaten gelten nicht mehr → Neuanmeldung mit derselben Adresse beginnt leer (gegen lokale Supabase) | FA-KON-07 |
| E2E-27 | **Rechtliches:** Datenschutz und Impressum aus den Einstellungen öffnen, auch mit aktivem Service Worker; axe-Prüfung hell und dunkel, kein Querscrollen, zurück zur App | FA-APP-08 |
| E2E-28 | **App-Gefühl:** Liste scrollen → Fest öffnen → Zurück an dieselbe Stelle; anderer Bereich beginnt oben; Filtern lässt die Seite stehen; gedrückter Zustand sichtbar | NFA-BED-07, NFA-BED-08 |
| E2E-29 | **Bewegung:** Unterseiten schieben sich herein und zurück, Bereiche blenden über, die Markierung unten wandert mit, beim Wischen vom Rand folgt die Seite dem Finger, Abbrechen behält sie, Rückfrage hält an; Tippen während des Wechsels geht nicht verloren; Leiste „Einnahme \| Ausgabe“ bleibt stehen; Blatt fährt ein und aus; geänderte Summe tritt nach dem Speichern hervor; „Bewegung reduzieren“ ohne Verschieben | NFA-DES-09 |
| E2E-30 | **Wischen zum Löschen:** Buchung im Fest-Detail nach links schieben → „Löschen“ → „Rückgängig“; axe-Prüfung mit offener Zeile | FA-BUC-14 |

### 6.3 Regeln für E2E-Tests

- **Page Objects** für jeden Bildschirm (`e2e/pages/heute.ts` …), damit Abläufe lesbar bleiben und Änderungen an der Oberfläche nur eine Stelle betreffen.
- Elemente nur über Rolle, Beschriftung oder sichtbaren Text finden, nie über CSS-Klassen. `data-testid` nur als Ausnahme.
- **Keine festen Wartezeiten** (`waitForTimeout`). Gewartet wird nur auf Zustände.
- Jeder Test startet mit **leerer Datenbank** in einem eigenen Browser-Kontext. Testdaten werden über die Oberfläche oder über einen Backup-Import mit fiktiver Fixture angelegt.
- Bei Fehlschlag speichert die CI **Trace, Screenshot und Video** als Artefakt.

### 6.4 Visuelle Regressionstests (Soll)

Screenshots der Hauptbildschirme (Heute, Eintragen, Fest-Detail, Feste, Einstellungen) in Hell und Dunkel, verglichen mit freigegebenen Referenzbildern. Sie laufen nur im Linux-Container der CI, damit Schriftdarstellung und Kantenglättung gleich bleiben. Neue Referenzbilder werden nur bewusst per Pull Request übernommen.

---

## 7. Manuelle Tests vor jedem Release

Einiges lässt sich nur auf echten Geräten verlässlich prüfen. Diese Checkliste wird vor jedem Release auf einem iPhone und einem Android-Handy abgehakt:

- [ ] App über „Zum Home-Bildschirm“ installieren; Icon und Name „Zeltzeit“ korrekt
- [ ] Im Browser erscheint der Hinweis „Zeltzeit als App“: auf Android „Installieren“ öffnet den Dialog, auf dem iPhone stimmt die Anleitung; in der installierten App fehlt er (FA-APP-07)
- [ ] Persistenter Speicher wird gewährt (Anzeige in den Einstellungen)
- [ ] Ein kompletter Fest-Ablauf mit echter Bedienung, auch im Flugmodus
- [ ] App im Flugmodus neu starten (vom Startbildschirm): sie öffnet sich, Eintragen geht, nach dem Ausschalten des Flugmodus wird abgeglichen. Auf dem iPhone nur manuell prüfbar, weil Playwright-WebKit Service Worker offline nicht nachstellt (E2E-12 läuft nur in Chromium)
- [ ] Backup über den Teilen-Dialog in iCloud Drive bzw. Google Drive speichern und wiederherstellen
- [ ] VoiceOver bzw. TalkBack: Hauptablauf bedienbar, Beträge korrekt vorgelesen
- [ ] Dunkelmodus und große Systemschrift
- [ ] Update von der Vorversion: alle Daten noch vorhanden

---

## 8. Testdaten

### 8.1 Fiktive Fixtures

- **Builder** für lesbare Tests: `aFest().named('Volksfest Musterstadt').withDay('2026-09-11', 350).withNachzahlung(60).build()`.
- **Backup-Fixtures** in `apps/web/e2e/fixtures/` und `apps/web/src/adapters/__fixtures__/`: eine Datei pro Schema-Version und je eine typische Saison.
- Alle Namen und Beträge sind erfunden („Musterstadt“, „Beispielhausen“).

### 8.2 Generierte Daten

Ein Generator mit festem Seed erzeugt große Datenmengen für Lasttests (IT-DAT-11) und eigenschaftsbasierte Tests.

### 8.3 Echte Daten (nur lokal, optional)

- Echte Bestandsdaten liegen nur in `private/` (per `.gitignore` von Git ausgeschlossen).
- `npm run test:private` prüft die eigenen Daten gegen erwartete Summen in `private/`. Der Befehl wird übersprungen, wenn der Ordner fehlt, und läuft **nie** in der CI.

---

## 9. Testumgebung und Werkzeuge

| Werkzeug                                      | Zweck                                                          |
| --------------------------------------------- | -------------------------------------------------------------- |
| **Vitest**                                    | Unit- und Integrationstests, Abdeckungsmessung (v8)            |
| **@testing-library/react** und **user-event** | Komponenten aus Nutzersicht testen                             |
| **fake-indexeddb**                            | IndexedDB in Node für die Datenschicht                         |
| **fast-check**                                | Eigenschaftsbasierte Tests                                     |
| **vitest-axe** bzw. **@axe-core/playwright**  | Automatische Barrierefreiheitsprüfung                          |
| **Playwright**                                | E2E in Chromium und WebKit, Traces, Screenshots, Uhr-Steuerung |
| **GitHub Actions**                            | Ausführung bei jedem Push und Pull Request                     |

**npm-Skripte:**

| Befehl                  | Inhalt                                     |
| ----------------------- | ------------------------------------------ |
| `npm test`              | Unit- und Integrationstests im Watch-Modus |
| `npm run test:unit`     | Nur Unit-Tests                             |
| `npm run test:int`      | Nur Integrationstests                      |
| `npm run test:coverage` | Alle Vitest-Tests mit Abdeckungsgrenzen    |
| `npm run test:e2e`      | Build + Playwright, alle Projekte          |
| `npm run test:private`  | Echte Daten, nur lokal                     |

---

## 10. Ablauf in der CI

```
Push / Pull Request
 ├─ 1. Lint + Typecheck
 ├─ 2. Unit + Integration mit Abdeckung   (bricht unter den Grenzwerten ab)
 ├─ 3. Build                              (inkl. Prüfung Bundle-Größe, NFA-PER-04)
 └─ 4. E2E: mobile-webkit, mobile-chromium, desktop-chromium (parallel)
        └─ bei Fehler: Trace, Screenshot, Video als Artefakt
Merge in main
 └─ gleiche Schritte, danach Deployment
```

- Ein Pull Request darf nur gemergt werden, wenn alle Schritte grün sind (Branch-Schutz).
- **Wiederholungen:** lokal 0, in der CI höchstens 1. Ein Test, der erst im zweiten Versuch grün wird, wird als „flaky“ gemeldet und wie ein Fehler behandelt.

---

## 11. Abdeckung der Anforderungen

| Bereich                                       | Unit | Integration | E2E | Manuell |
| --------------------------------------------- | :--: | :---------: | :-: | :-----: |
| Rechenregeln (Konzept, Abschnitt 5)           |  ●   |      ○      |  ○  |         |
| Feste und Status (FA-FEST)                    |  ●   |      ●      |  ●  |         |
| Schichten (FA-SCH)                            |  ●   |      ●      |  ●  |         |
| Buchungen (FA-BUC)                            |  ●   |      ●      |  ●  |         |
| Abrechnung (FA-ABR)                           |  ●   |      ●      |  ●  |         |
| Auswertung (FA-AUS)                           |  ●   |      ●      |  ○  |         |
| Datenhaltung (FA-DAT)                         |  ●   |      ●      |  ●  |    ●    |
| App-Rahmen (FA-APP)                           |      |      ○      |  ●  |    ●    |
| Benutzbarkeit / Gestaltung (NFA-BED, NFA-DES) |      |      ●      |  ●  |    ●    |
| Zuverlässigkeit (NFA-ZUV)                     |  ●   |      ●      |  ●  |    ●    |
| Performance (NFA-PER)                         |      |      ●      |  ○  |         |
| Sicherheit / Datenschutz (NFA-SIC)            |      |             |  ●  |         |
| Barrierefreiheit (NFA-BAR)                    |      |      ●      |  ●  |    ●    |
| Kompatibilität (NFA-KOM)                      |      |             |  ●  |    ●    |

● = Schwerpunkt · ○ = wird mitgeprüft

**Rückverfolgbarkeit (Soll):** Ein Skript sucht alle Muss-Anforderungen aus `ANFORDERUNGEN.md` und meldet jede, deren ID in keinem Testnamen und nicht in der manuellen Checkliste vorkommt.

---

## 12. Definition of Done (Tests)

Eine Änderung ist fertig, wenn:

1. für neue oder geänderte Logik Tests auf der passenden Stufe existieren,
2. alle Tests lokal und in der CI grün sind,
3. die Abdeckungsgrenzen eingehalten sind (Domäne 100 %, Datenschicht ≥ 90 %, gesamt ≥ 80 %),
4. betroffene Anforderungs-IDs in den Testnamen stehen,
5. bei einem Bugfix ein Regressionstest den Fehler vorher nachgewiesen hat.

---

## 13. Risiken und Gegenmaßnahmen

| Risiko                                                                 | Gegenmaßnahme                                                                                              |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Rundungsfehler bei Geldbeträgen                                        | Nur ganze Cent, eigenschaftsbasierte Tests (4.3)                                                           |
| iOS Safari verhält sich bei IndexedDB oder Service Worker anders       | E2E-Projekt `mobile-webkit`, manuelle Tests auf echtem iPhone                                              |
| Zeitzonen, Zeitumstellung, Schichten nach Mitternacht                  | Feste Zeitzone in allen Tests, eigene Unit-Tests für Zeitumstellung und Mitternacht, gesteuerte Uhr im E2E |
| Datenverlust durch Schema-Änderungen                                   | Migrationstest pro Version mit Beispiel-Datenbank (IT-DAT-07)                                              |
| Späterer Backend- oder Sync-Adapter verhält sich anders als der lokale | Gemeinsame Contract-Tests für alle Adapter (5.3)                                                           |
| Echte Daten gelangen in Tests oder ins Repo                            | Nur fiktive Fixtures, `private/` in `.gitignore`, `test:private` nie in der CI                             |
| Instabile E2E-Tests                                                    | Keine festen Wartezeiten, isolierte Browser-Kontexte, Flaky-Meldung bei Wiederholung                       |
