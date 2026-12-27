# 0011 – Server und Konten mit Supabase, offline eintragen mit Sync

- **Status:** angenommen
- **Datum:** 2026-11-30
- **Ersetzt:** ADR 0001 in den Punkten „Daten nur lokal“ und „keine Konten“
- **Ergänzt durch:** ADR 0014 (Team-Feste: Zugriff auch über Mitgliedschaft)
- **Nachtrag 16.12.2026:** Die Google-Anmeldung steht inzwischen jedem offen; „Wer darf rein“ (Abschnitt 2) beschreibt den Stand zum Start.

## Kontext

Die Daten sollen auf einem Server liegen und an ein Benutzerkonto gebunden sein, damit sie auf allen Geräten gleich aussehen. Offline muss nicht alles gehen, aber **Eintragen im Funkloch** muss klappen; die Einträge werden hochgeladen, sobald wieder Netz da ist. Der Betrieb soll **kostenlos** sein; es werden wenige Nutzer erwartet. Zunächst nutzt nur der Entwickler selbst die App, später sollen andere dazukommen. Anmeldung mit **Google-Konto**.

Die Architektur ist darauf vorbereitet (ADR 0009): Ports und Adapter, UUIDv7, `ownerId`, `updatedAt`, `deletedAt`, `rev`.

## Entscheidung

### 1. Supabase im kostenlosen Tarif, Region EU (Irland, eu-west-1)

- Postgres-Datenbank mit Tabellen `fests`, `shifts`, `entries`, gleiche Felder wie im Core (Spalten in `snake_case`, Umsetzung im Adapter). Datenvertrag bleiben die Zod-Schemas.
- **Zugriffsschutz in der Datenbank (Row Level Security):** Jeder darf nur Zeilen mit `owner_id = auth.uid()` lesen, anlegen und ändern. Kein hartes Löschen über die API (Soft Delete wie bisher).
- Ein Trigger setzt `server_updated_at` bei jedem Schreiben. Der Abgleich fragt danach („alles seit Stand X“), unabhängig von falsch gehenden Uhren auf den Geräten.
- Datenbank-Änderungen als SQL-Migrationen im Ordner `supabase/migrations`, versioniert im Repository.
- Kostenloser Tarif: 500 MB Datenbank, 50.000 aktive Nutzer im Monat. Für diese App reicht das für Jahre.
- **Pause nach einer Woche ohne Zugriffe:** Ein geplanter GitHub-Workflow fragt einmal täglich eine kleine Funktion an, damit das Projekt aktiv bleibt.

### 2. Anmeldung mit Google oder mit E-Mail und Passwort über Supabase Auth

- Google-Anmeldung (OAuth mit PKCE) ist im kostenlosen Tarif enthalten; der Google-OAuth-Client für die einfache Anmeldung (Name, E-Mail) ist kostenlos. Angefragt wird nur `openid email profile`.
- Zusätzlich **E-Mail und Passwort** (Supabase Auth, mit E-Mail-Bestätigung und „Passwort vergessen“). Beide Wege führen zum selben Konto, wenn die E-Mail-Adresse gleich und bestätigt ist.
- **Wer darf rein:** Zunächst nur der Entwickler. Er legt sein Konto an, danach wird in Supabase „Allow new users to sign up“ ausgeschaltet; das sperrt neue Konten über beide Wege. Die Google-App bleibt zusätzlich im Testmodus (nur eingetragene Test-Nutzer). Die App zeigt „Registrieren“ nur, wenn Supabase Registrierungen erlaubt.
- Der eingebaute E-Mail-Versand von Supabase schickt nur wenige E-Mails pro Stunde und nur an Mitglieder des Supabase-Teams. Für den Entwickler reicht das. Wenige Tester können sich ohne E-Mail-Dienst mit Google anmelden; bevor die Registrierung mit E-Mail für andere öffnet, wird ein eigener SMTP-Dienst mit eigener Domain eingetragen (SUPABASE.md, Abschnitt 7).
- Später: Veröffentlichung der Google-App, Registrierung öffnen, plus Impressum und Datenschutzerklärung.
- **Konto löschen (FA-KON-07):** Die Datenbankfunktion `delete_account()` löscht die Zeile des angemeldeten Kontos in `auth.users`; alle Tabellen hängen mit `on delete cascade` daran. Sie läuft als `security definer` und hat keine Parameter, damit immer nur das eigene Konto gelöscht werden kann. Eine Edge Function wäre die Alternative, bräuchte aber den geheimen Service-Schlüssel. Danach entfernt die App Daten, Einstellungen und Abgleichsstand von diesem Gerät und meldet ab. Andere Geräte verlieren die Anmeldung spätestens, wenn ihr Token abläuft (etwa eine Stunde), und können nichts mehr hochladen; ihre lokale Kopie bleibt, bis die Websitedaten gelöscht werden. Darauf weist die Rückfrage hin. Neue Tabellen mit Nutzerdaten müssen ebenfalls kaskadieren (IT-SRV-03).
- `ownerId` ist ab jetzt die Nutzer-ID aus Supabase. Das ist eine UUID, aber keine UUIDv7. Das Schema für `ownerId` erlaubt deshalb jede UUID; Datensatz-IDs bleiben UUIDv7.
- Die Sitzung bleibt auf dem Gerät gespeichert, auch offline. Ohne Anmeldung zeigt die App nur die Anmeldeseite.
- **Offline öffnen (FA-KON-02, FA-KON-10):** Das Zugangs-Token läuft nach etwa einer Stunde ab und lässt sich ohne Netz nicht erneuern. Die App merkt sich deshalb in `meta` das zuletzt angemeldete Konto (nur Nutzer-ID, E-Mail und ob offline erlaubt, kein Token). Scheitert die Erneuerung an einem Netzfehler, öffnet die App für dieses Konto mit den lokalen Daten: ohne Netz sofort, bei langsamem Netz nach höchstens 3 Sekunden. Lehnt der Server die Sitzung ab oder meldet sich jemand ab, ist der Offline-Zugang gesperrt, bis wieder eine gültige Sitzung vom Server kommt; die Anmeldeseite nennt dann die noch wartenden Änderungen. Hochgeladen werden sie nur nach Anmeldung mit demselben Konto, denn der Abgleich arbeitet je `ownerId`. Eine Zeitgrenze für den Offline-Zugang gibt es nicht: Die Daten liegen ohnehin auf dem Gerät, eine Sperre würde nichts schützen.
- Der Port `CurrentUser` liefert den angemeldeten Nutzer. Use Cases und Oberfläche ändern sich dadurch nicht.

### 3. Lokaler Speicher bleibt, dazu ein Abgleich (Sync)

- Die Oberfläche liest und schreibt weiter über die Use Cases in die **lokale Datenbank (Dexie)**. Dadurch bleibt alles schnell, und Eintragen geht auch ohne Netz.
- Ein **Sync-Dienst** im Adapter-Bereich gleicht die lokale Datenbank mit dem Server ab:
  - **Hochladen:** Datensätze, deren lokale `rev` größer ist als die zuletzt hochgeladene, werden gesendet. Welche Revision der Server sicher kennt, steht je Konto als JSON in der Tabelle `meta` (`sync:<ownerId>`); eine neue Schema-Version ist dafür nicht nötig. Der Server meldet beim Hochladen, welche Datensätze er übernommen hat (`return=representation`); verworfene gelten weiter als ausstehend.
  - **Herunterladen:** alles mit `server_updated_at` nach dem letzten Abgleich.
  - **Konflikte:** Höhere `rev` gewinnt; bei gleicher `rev` gewinnt das spätere `updatedAt`. Die unterlegene Fassung wird protokolliert, nicht still verworfen.
  - **Auslöser:** App-Start, Anmeldung, Netz wieder da (`online`), kurz nach jeder lokalen Änderung, und alle paar Minuten, solange die App offen ist.
- Ein Port `RemoteStore` trennt den Sync-Dienst von Supabase. Getestet wird gegen einen Fake-Server im Speicher und zusätzlich gegen eine lokale Supabase.

### 4. Übergang für vorhandene Daten

- Nach der ersten Anmeldung erkennt die App Daten des bisherigen lokalen Nutzers und bietet an, sie in das Konto zu übernehmen. Dabei wird `ownerId` umgeschrieben und `rev` erhöht, danach werden die Daten hochgeladen.
- Auf einem neuen Gerät lädt die App nach der Anmeldung alle Daten herunter.
- JSON-Backup und CSV-Export bleiben. Der kostenlose Tarif von Supabase hat keine herunterladbaren Backups. Die Backup-Erinnerung bleibt deshalb, aber seltener (90 statt 30 Tage).

### 5. Netzwerk und Abhängigkeiten

- Erlaubt sind nur Anfragen an die eigene Supabase-Adresse und die Google-Anmeldeseite. Die Content Security Policy erlaubt genau diese Ziele.
- Neue Abhängigkeit: `@supabase/supabase-js`. Begründung: Anmeldung inklusive Token-Erneuerung, PKCE und Datenbankzugriff aus einer gepflegten Bibliothek; selbst gebaut wäre das fehleranfällig und sicherheitskritisch. Die Bundle-Größe wird mit dem Budget aus NFA-PER-04 geprüft.
- Adresse und öffentlicher Schlüssel (`anon key`) des Projekts kommen über die Umgebungsvariablen `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` beim Bauen. Der öffentliche Schlüssel ist dafür gedacht, im Browser zu stehen; geschützt wird über Row Level Security. Der geheime Service-Schlüssel kommt nie in die App oder ins Repository.

## Betrachtete Alternativen

- **Firebase:** ebenfalls kostenlos und mit eingebautem Offline-Puffer, aber Dokumenten-Datenbank statt Tabellen, stärkere Bindung an Google, und Transaktionen gehen offline nicht. Verworfen.
- **Cloudflare D1 und Workers:** kostenlos ohne Pause, aber die Anmeldung müsste selbst gebaut werden. Verworfen.
- **Eigener Server auf einer Gratis-VM:** Betrieb, Updates und Sicherheit lägen beim Entwickler. Verworfen.
- **Nur online ohne lokalen Speicher:** einfacher, aber kein Eintragen im Funkloch. Verworfen.
- **Fertige Sync-Bibliothek (PowerSync, ElectricSQL):** würde Konflikte und Warteschlange abnehmen, kostet aber im Betrieb bzw. braucht eigenen Dienst. Bei einem Nutzer mit wenigen Geräten reicht die einfache Regel oben. Neu bewerten, wenn viele Nutzer dazukommen.

## Folgen

- Es gibt einen Dienst, auf den die App angewiesen ist. Ohne Netz und ohne Anmeldung startet die App nicht zum ersten Mal; danach geht Eintragen offline.
- Verdienstdaten liegen auf Servern in der EU. Sobald andere Personen die App nutzen, sind Datenschutzerklärung, Impressum und Konto-Löschung Pflicht.
- Bestehende Regeln werden angepasst: CLAUDE.md Regel 8, RB-01, RB-02, NFA-SIC-01, NFA-KOM-04.
- Neue Tests: Row-Level-Security-Tests gegen eine lokale Supabase in der CI, Sync-Tests mit Fake-Server, E2E mit lokaler Supabase.
- Umgesetzt (M6-03): Abgleichsregel `isNewerVersion` im Core (`domain/sync.ts`), Dienst `createSync` (`application/sync.ts`), REST-Adapter ohne zusätzliche Bibliothek (`apps/web/src/adapters/supabaseRemote.ts`). „Alle Daten löschen“ löscht weich, damit die Löschung andere Geräte erreicht.
- Backup wiederherstellen mit Konto: Die App gleicht vorher ab; jeder wiederhergestellte Datensatz bekommt eine Revision über der bekannten und den Zeitpunkt der Wiederherstellung, Datensätze, die nicht im Backup stehen, werden weich gelöscht. So gewinnt das Backup beim Abgleich und gilt auf allen Geräten. Grenze: Ändert ein anderes Gerät denselben Datensatz zwischen dem Abgleich vorher und dem Hochladen danach, gewinnt nach der Regel die höhere Revision.
