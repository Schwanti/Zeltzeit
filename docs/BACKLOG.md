# Zeltzeit – Backlog

> Arbeitspakete pro Meilenstein mit den zugehörigen Anforderungs-IDs. Zusammengehörige kleine Pakete werden in einem Pull Request gebündelt (ADR 0008); die Bündel stehen unter jedem Meilenstein.
> Stand: 22.12.2026

Ein Paket ist fertig, wenn die Definition of Done aus TESTKONZEPT.md, Abschnitt 12, erfüllt ist.

## M0 – Fundament

Ergebnis: lauffähiges Projektgerüst mit CI, fertig getestete Rechenlogik, leere App auf GitHub Pages.

| Nr.   | Paket                                                                                                                                                   | Anforderungen                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| M0-01 | Projekt-Setup: Vite, React, TypeScript strict, ESLint, Prettier, `.nvmrc`, npm-Skripte, README-Befehle                                                  | NFA-WAR-01, ADR 0006                                                |
| M0-02 | CI mit GitHub Actions: Lint, Typecheck, Tests, Build                                                                                                    | NFA-WAR-05                                                          |
| M0-03 | Test-Infrastruktur: Vitest-Projekte Unit/Integration mit Abdeckungsgrenzen, Playwright mit 3 Projekten und einem Smoke-Test, feste Zeitzone und Sprache | NFA-WAR-03, NFA-WAR-04                                              |
| M0-04 | Importgrenzen per ESLint (core ↛ apps, features/ui ↛ adapters); `packages/core/src/domain/README.md` mit Code-Namen der Fachbegriffe                    | NFA-WAR-02, NFA-ERW-01                                              |
| M0-05 | Geld: Typ `Cent`, `parseAmount`, `formatAmount`, Eigenschaftstests                                                                                      | NFA-ZUV-01, FA-BUC-09, ADR 0002                                     |
| M0-06 | Domänentypen mit Basisfeldern (UUIDv7, `ownerId`, Zeitstempel, `deletedAt`, `rev`), Kategorien als Schlüssel, versionierte Zod-Schemas                  | Konzept Abschnitt 4, NFA-ERW-02, NFA-ERW-03, NFA-ERW-08, NFA-ERW-09 |
| M0-07 | Rechenregeln 1–13 mit Abnahmetests T1–T7 und Eigenschaftstests                                                                                          | FA-AUS-01, FA-AUS-05, FA-ABR-02, FA-BUC-04                          |
| M0-08 | Zeit: Schichtstunden (Mitternacht, Zeitumstellung), Arbeitstag-Grenze 06:00                                                                             | FA-SCH-04, FA-SCH-05, ADR 0005                                      |
| M0-09 | Fest-Status-Automat mit erlaubten Übergängen                                                                                                            | FA-FEST-04, FA-FEST-08                                              |
| M0-10 | Design-Tokens (Hell/Dunkel), Grundlayout mit unterer Navigation, Basis-Bausteine Button und Liste                                                       | NFA-DES-01–11, ADR 0003                                             |
| M0-11 | Deployment nach GitHub Pages aus `main`, Hash-Routing                                                                                                   | NFA-BET-01, NFA-BET-02, ADR 0004                                    |
| M0-13 | Ports (Repositories mit Abo-Funktion, Clock, IdGenerator, CurrentUser, Logger), In-Memory-Adapter, Contract-Test-Satz, erste Use Cases                  | NFA-ERW-04, NFA-ERW-05, NFA-ERW-06, NFA-ERW-11, NFA-ERW-13          |
| M0-14 | Sprachkatalog `de` und Lint-Regel gegen Textliterale in der Oberfläche                                                                                  | NFA-ERW-10                                                          |
| M0-12 | Branch-Schutz für `main` mit Pflicht-CI (Einstellung in GitHub, durch Repo-Inhaber)                                                                     | NFA-WAR-06, ADR 0008                                                |

**Pull Requests:**

| PR                     | Pakete                                     | Stand   |
| ---------------------- | ------------------------------------------ | ------- |
| Projekt-Setup          | M0-01                                      | gemergt |
| CI                     | M0-02                                      | gemergt |
| Test-Infrastruktur     | M0-03                                      | gemergt |
| Importgrenzen und Geld | M0-04, M0-05                               | gemergt |
| Domäne                 | M0-06, M0-07, M0-08, M0-09                 | gemergt |
| Ports und Use Cases    | M0-13                                      | gemergt |
| Oberflächen-Fundament  | M0-10, M0-14, M0-11                        | gemergt |
| –                      | M0-12 (Einstellung durch den Repo-Inhaber) |         |

## M1 – Erfassen

Ergebnis: Feste, Tage und Posten lassen sich am Handy erfassen, ändern und löschen.

| Nr.   | Paket                                                                                                                               | Anforderungen                                                                              |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| M1-01 | Dexie-Adapter für alle Repository-Ports (Schema v1 mit Indizes, Transaktionen, Migrations-Grundgerüst), besteht alle Contract-Tests | FA-SCH-01, FA-SCH-02, NFA-ZUV-02, NFA-ZUV-04, NFA-ZUV-05, NFA-ERW-14                       |
| M1-02 | Neues Fest anlegen und bearbeiten                                                                                                   | FA-FEST-01, FA-FEST-02, FA-FEST-10                                                         |
| M1-03 | Bildschirm „Heute“ inklusive leerem Zustand und mehreren laufenden Festen                                                           | FA-FEST-09, FA-APP-05                                                                      |
| M1-04 | Eingabefenster „Schicht eintragen“: Zahlentastatur, Datum, Kategorie, geschätzt, Notiz                                              | FA-BUC-01, FA-BUC-02, FA-BUC-05, FA-BUC-06, FA-BUC-09, FA-SCH-03, FA-SCH-05, NFA-BED-01–04 |
| M1-05 | Fest-Posten: Nachzahlung, Bonus, Unterkunft, einbehaltene Steuer (Info)                                                             | FA-BUC-03, FA-ABR-01, FA-ABR-02                                                            |
| M1-06 | Sammelbuchung über mehrere Tage (gleichmäßig: vorgezogen in „Eintragen“; manuelle Verteilung mit den Schicht-Details)               | FA-BUC-04                                                                                  |
| M1-07 | Schicht: Uhrzeiten, Rolle, Status ausgefallen; bearbeiten und löschen                                                               | FA-SCH-04, FA-SCH-06, FA-SCH-07, FA-SCH-08                                                 |
| M1-08 | Buchung bearbeiten, löschen mit „Rückgängig“; Fest löschen mit Bestätigung                                                          | FA-BUC-07, FA-BUC-08, FA-FEST-03                                                           |
| M1-09 | Fest beenden, Nachzahlung offen, abschließen, wieder öffnen                                                                         | FA-FEST-05, FA-FEST-08, FA-ABR-04                                                          |

**Pull Requests:** Datenbank (M1-01) · Fest anlegen und Heute (M1-02, M1-03) · Eintragen (M1-04, M1-05, M1-06 gleichmäßig) · Schicht-Details und manuelle Verteilung (M1-06 manuell, M1-07; im PR mit Auswertung und Dashboard) · Bearbeiten, Löschen, Fest-Status (M1-08, M1-09)

## M2 – Auswerten

| Nr.   | Paket                                                                                                                                             | Anforderungen                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| M2-01 | Fest-Detail mit allen Kennzahlen, Tagen und Fest-Posten (vorgezogen in „Bearbeiten, Löschen, Fest-Status“)                                        | FA-AUS-01, FA-AUS-05, FA-FEST-11         |
| M2-02 | Fest-Liste pro Jahr mit Jahressumme und Filter „Nachzahlung offen“                                                                                | FA-AUS-03, FA-ABR-04                     |
| M2-03 | Auswertung: Gesamtübersicht über alle Jahre                                                                                                       | FA-AUS-04                                |
| M2-04 | Rechenregeln 14–16 im Core: zeitliche Zuordnung, Vorjahresvergleich bis heute, Wochentags-Schnitt, bester Tag, bestes Fest, Abzüge nach Kategorie | FA-DSH-02 bis -10                        |
| M2-05 | Startseite mit Dashboard „Dein Jahr“ (Blöcke ohne Diagramme)                                                                                      | FA-DSH-01 bis -04, -06, -07, -10 bis -12 |
| M2-06 | Monatsverlauf, Wochentage, Abzüge nach Kategorie (Diagramme)                                                                                      | FA-DSH-05, -08, -09, NFA-DSH-01          |
| M2-07 | Suche in der Fest-Liste (Name, Ort, Veranstalter, Jahr), zusammen mit dem Filter „Nachzahlung offen“ | FA-FEST-13 |

**Pull Requests:** Schicht-Details, Auswertung und Dashboard (M1-06 manuell, M1-07, M2-02 bis M2-05; in einem PR zusammen mit der Dashboard-Planung) · Dashboard-Diagramme (M2-06: Monatsverlauf als Diagramm; Wochentage und Abzüge stehen schon als Listen auf der Startseite; kann nach Release 1.0 kommen)

## M3 – Absichern

| Nr.   | Paket                                                                                                                                 | Anforderungen                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| M3-01 | Backup exportieren und wiederherstellen (validiert, atomar, mit Migration) – vorgezogen, damit Bestandsdaten importiert werden können | FA-DAT-01, FA-DAT-02, FA-DAT-03, NFA-SIC-04 |
| M3-02 | CSV-Export                                                                                                                            | FA-DAT-04                                   |
| M3-03 | Persistenter Speicher und Backup-Erinnerung                                                                                           | NFA-ZUV-03, FA-DAT-06                       |
| M3-04 | Einstellungen: Standardwerte, Darstellung, Version, letztes Backup, alle Daten löschen                                                | FA-APP-03, FA-APP-04, FA-DAT-07             |
| M3-05 | Fehlerseite mit „Backup exportieren“                                                                                                  | NFA-ZUV-06                                  |

**Pull Requests:** Backup und Export (M3-01) · CSV, Einstellungen und Absicherung (M3-02 bis M3-05; mit im PR „Schicht-Details, Auswertung und Dashboard“). Standard-Stundensatz aus FA-APP-03 entfällt, weil Lohn als Tagesbetrag erfasst wird.

## M4 – Bestandsdaten (nur lokal)

| Nr.   | Paket                                                                                             | Anforderungen       |
| ----- | ------------------------------------------------------------------------------------------------- | ------------------- |
| M4-01 | Eigene Feste 2025/2026 in `private/` aufbereiten (offene Fragen vorher im Chat klären) – erledigt | FA-DAT-08, ADR 0007 |
| M4-03 | Import im einfachen Format mit Dokumentation und KI-Anleitung                                     | FA-DAT-09           |
| M4-02 | `npm run test:private` mit erwarteten Summen; Import auf dem eigenen Handy                        | Testkonzept 8.3     |

**Pull Requests:** nur das Skript `test:private` (M4-02); die Daten selbst bleiben lokal.

## M6 – Server und Konten (vor Release 1.0)

Ergebnis: Anmeldung mit Google, Daten auf dem Server (Supabase, EU), auf allen Geräten gleich; offline eintragen mit automatischem Hochladen (ADR 0011). Vorbereitung durch den Repo-Inhaber: Supabase-Projekt und Google-Anmeldung nach [SUPABASE.md](SUPABASE.md) einrichten.

| Nr.   | Paket                                                                                                                                                  | Anforderungen                              |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| M6-01 | Datenbank: Migrationen für `fests`, `shifts`, `entries` mit Row Level Security und `server_updated_at`; CI-Job gegen lokale Supabase mit RLS-Tests       | FA-KON-04, NFA-SRV-01, NFA-SRV-03          |
| M6-02 | Anmeldung: Supabase-Client, Anmeldeseite mit Google und E-Mail/Passwort, Passwort vergessen, Sitzung, `CurrentUser` aus dem Konto, Abmelden; `ownerId` als UUID allgemein | FA-KON-01, -02, -03, -05, -08, -09 |
| M6-03 | Sync-Dienst: Port `RemoteStore`, Stand des Abgleichs in `meta`, Hochladen und Herunterladen, Konfliktregel, Auslöser; Tests mit Fake-Server                 | FA-SYN-01, -02, -04                        |
| M6-04 | Übergang: lokale Daten bei der ersten Anmeldung übernehmen; neues Gerät lädt alles                                                                      | FA-KON-06, FA-SYN-05                       |
| M6-05 | Abgleich-Status in der Oberfläche; Warnung beim Abmelden; Backup-Erinnerung auf 90 Tage                                                                | FA-SYN-03, FA-KON-03, FA-DAT-06            |
| M6-06 | Betrieb: täglicher Keep-alive-Workflow, CSP mit Supabase-Adresse, Build-Variablen in GitHub, Secret-Scan                                               | NFA-SRV-02, NFA-SRV-04, NFA-SIC-01         |
| M6-07 | E2E gegen lokale Supabase: zwei Browser = zwei Geräte, offline eintragen und abgleichen                                                                 | FA-SYN-02, FA-SYN-05                       |
| M6-09 | Automatische Sicherungen im Konto: Tabelle `backups` mit RLS, täglich nach dem Abgleich, Liste und Wiederherstellen in den Einstellungen (ADR 0013) | FA-DAT-06 |
| M6-10 | Offline öffnen mit abgelaufener Sitzung: letztes Konto merken, nicht auf die Bibliothek warten, Anmeldeseite mit wartenden Änderungen, Abmelden offline (E2E-25) | FA-KON-02, FA-KON-10, NFA-KOM-04 |
| M6-08 | Konto löschen: Datenbankfunktion, Aufräumen auf dem Gerät, Einstellungen, E2E-26 | FA-KON-07 |
| M6-11 | Impressum und Datenschutzerklärung als eigene Seiten, ohne Anmeldung erreichbar (bevor andere Nutzer zugelassen werden) | FA-APP-08, K-03 |

**Stand:** M6-01 bis M6-06 umgesetzt; Schema am 30.11.2026 in Supabase eingespielt. M6-07: CI-Job „E2E Abgleich“ startet eine lokale Supabase mit den Migrationen und spielt den Ablauf mit zwei Geräten durch (`apps/web/e2e-sync`, E2E-23). Backup wiederherstellen mit Konto gelöst (ADR 0011). M6-10 umgesetzt: Die App öffnet offline auch mit abgelaufener Sitzung. M6-08 umgesetzt (23.12.2026); die Migration `20261223120000_konto_loeschen.sql` muss vor dem Ausliefern in Supabase eingespielt sein. M6-11: Seiten umgesetzt; vor dem Merge Kontaktdaten in `apps/web/legalContact.ts` eintragen.

**Pull Requests:** Server-Fundament und Anmeldung (M6-01, M6-02, M6-04, M6-06; die Übernahme der lokalen Daten muss mit der Anmeldung kommen, sonst wären vorhandene Daten nach dem Anmelden nicht sichtbar) · Sync (M6-03, M6-05, M6-07) · Konto löschen (M6-08) · später: Öffnen für andere (M6-11)

## M5 – PWA und Release 1.0

| Nr.   | Paket                                                                                                                            | Anforderungen                                  |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| M5-01 | Manifest, Icons, Installierbarkeit                                                                                               | FA-APP-01                                      |
| M5-02 | Offline-Betrieb und Update-Hinweis                                                                                               | NFA-KOM-04, FA-APP-02                          |
| M5-03 | Content Security Policy, Prüfung auf Fremdanfragen, Abhängigkeits-Audit                                                          | NFA-SIC-01, NFA-SIC-02, NFA-SIC-03, NFA-SIC-06 |
| M5-04 | Barrierefreiheit und schmale Bildschirme                                                                                         | NFA-BAR-01–04, NFA-KOM-01–03                   |
| M5-05 | Performance-Budget und Lasttest; prüfen: `zod/mini` statt `zod` (Stand M1-01: 164 KB gzip; mit Anmeldung, M6-02: 215 KB, über dem Budget von 200 KB) | NFA-PER-01–04                                  |
| M5-06 | Feedback zum Prototyp bzw. zur MVP-Version einarbeiten                                                                           | —                                              |
| M5-07 | Manuelle Release-Checkliste auf iPhone und Android                                                                               | Testkonzept 7                                  |
| M5-08 | Endgültiger Name (Markenprüfung), Repo-Name/Domain festlegen, Impressum klären                                                   | K-02, K-03, ADR 0004                           |
| M5-09 | Version 1.0.0, CHANGELOG, Git-Tag                                                                                                | NFA-WAR-08                                     |

**Stand:** M5-01 und M5-02 umgesetzt (vite-plugin-pwa, Service Worker mit `clientsClaim`, Update nur auf Bestätigung, E2E-12). Für M5-03 notiert: `npm audit` meldet 4 Schwachstellen „moderate“ in `glob`/`minimatch` über `workbox-build`; betrifft nur den Build, nicht die ausgelieferte App.

**Pull Requests:** PWA (M5-01, M5-02) · Härtung (M5-03, M5-04, M5-05) · Release (M5-06 bis M5-09)

**Stand Release (01.12.2026):** Name entschieden: **Zeltzeit** (M5-08; Repository `Schwanti/Zeltzeit`, App unter `schwanti.github.io/Zeltzeit`). Impressum und Datenschutzerklärung zu M6-08 verschoben. Version 0.9.0 als Release-Kandidat mit `CHANGELOG.md`. Offen bis 1.0.0: M5-06 (Rückmeldungen aus der Nutzung) und M5-07 (Prüfung auf iPhone und Android nach TESTKONZEPT.md, Abschnitt 7) durch den Repo-Inhaber; danach Version 1.0.0 und Tag `v1.0.0` (M5-09).

**Stand Release (22.12.2026):** Prüfung auf echten Geräten durch den Repo-Inhaber bestanden (M5-07), Rückmeldungen aus der Nutzung eingearbeitet (M5-06). Version 1.0.0 (M5-09), damit ist M5 abgeschlossen. M6-08 (Konto löschen, Impressum, Datenschutzerklärung) bleibt offen, bis andere Nutzer zugelassen werden.

**Stand Härtung:** M5-03 Content Security Policy im Build (nur App und eigene Supabase-Adresse), geprüft per Unit- und E2E-Test sowie gegen den echten Server; Fremdanfragen prüft E2E-18. M5-04: axe-Prüfung nach WCAG 2.2 AA auf allen Bildschirmen hell und dunkel ohne Befund (E2E-19); schmale Bildschirme bereits mit NFA-KOM-03 geprüft. M5-05: Budget nach Entscheidung vom 01.12.2026 auf 230 KB angehoben (NFA-PER-04), Prüfung `npm run size` in der CI; Stand 214 KB gzip (react-dom 68, React Router 32, Dexie 31, Zod 27, Supabase-Anmeldung 23, App und Core 39). Nachladen einzelner Seiten spart nur ~4 KB und wurde verworfen; `zod/mini` spart geschätzt 15–20 KB. Umgesetzt am 23.12.2026: 213,4 KB statt 229,7 KB, Verhalten der Prüfungen unverändert.

## M7 – Team-Feste (nach 1.0)

Spec: #58. Ergebnis: Ein Team, das in einen Geldbeutel arbeitet, teilt ein Fest. Die Kasse wird einmal eingetragen und zählt für alle, die an dem Tag da waren; Persönliches bleibt persönlich (ADR 0014, KONZEPT.md Regel 24, ANFORDERUNGEN.md 2.5c). Nicht blockiert durch M6-11, das aber nicht vergessen. Konto löschen (M6-08) muss mit M7-02 Team-Feste berücksichtigen: Was mit einem geteilten Fest geschieht, wenn der Ersteller sein Konto löscht, ist dort zu entscheiden.

| Nr.   | Paket                                                                                                                                                       | Anforderungen                              |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| M7-01 | Core: Domänenmodell (Mitglied, `scope`, `beneficiaryId`, `days`), Schema-Version mit Migration, Regel 24 mit Abnahmetests T13–T15, Hinweis Dublette (#59) | FA-TEAM-05, -06, -07, -09, -10, NFA-ERW-08 |
| M7-02 | Datenbank: Migrationen `profiles`, `fest_members`, `fest_invites`, `fest_log`, neue Spalten, RLS über Mitgliedschaft, Funktionen `join_fest`, `leave_fest`, `remove_member`, `delete_shared_fest`; RLS-Tests (#60) | FA-KON-04, FA-TEAM-01, -03, -04, -08, -15 |
| M7-03 | Abgleich und lokale Datenbank: Herunterladen nach Sichtbarkeit statt `ownerId`, Hochladen fremder Schichten, Zugriff verloren → Fest lokal entfernen; Abfragen über sichtbare Feste (#61) | FA-TEAM-16, FA-SYN-01, -02                 |
| M7-04 | Teilen und Beitreten: Anzeigename, Einladungslink erzeugen und widerrufen, Beitritt, bestehendes Fest teilen (Vorschau), Beitritt mit eigenem Fest (Vorschau) (#62) | FA-TEAM-01, -02, -03, -12, -13             |
| M7-05 | Eintragen im Team: für alle oder für ein Mitglied, Anwesenheit je Tag, Teambuchung über mehrere Tage, „eingetragen von“, Hinweis Dublette (#63) | FA-TEAM-05, -06, -07, -10, -16             |
| M7-06 | Fest-Detail und Auswertung in der eigenen Sicht, Anwesende je Tag; gemeinsamer Status, persönlicher Merker „Nachzahlung offen“ (#64) | FA-TEAM-09, -11                            |
| M7-07 | Mitglieder: Liste, austreten, entfernen, private Kopie; Fest für alle löschen (nur Ersteller) (#65) | FA-TEAM-04, -14                            |
| M7-08 | Protokoll „Änderungen“ je Team-Fest in der App (#66) | FA-TEAM-15                                 |
| M7-09 | E2E gegen lokale Supabase mit zwei Konten: teilen, beitreten, offline eintragen, Dublette, austreten (#67) | FA-TEAM-01, -02, -10, -14, -16             |

Die Punkte K-04 bis K-06 sind entschieden (ANFORDERUNGEN.md Abschnitt 5).

**Pull Requests:** Fundament (M7-01, M7-02, M7-03) · Teilen und Eintragen (M7-04, M7-05, M7-06) · Mitglieder und Protokoll (M7-07, M7-08, M7-09)

## Nach 1.0

Alle Soll- und Kann-Anforderungen, priorisiert nach dem Feedback aus der ersten Saison mit der App.
