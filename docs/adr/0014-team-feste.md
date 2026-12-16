# 0014 – Team-Feste: ein Fest mit mehreren Konten teilen

- **Status:** vorgeschlagen
- **Datum:** 2026-12-16
- **Ergänzt:** ADR 0011 (Zugriff nicht mehr nur über `owner_id`), ADR 0009 (Ausbaupfad Punkt 4)

## Kontext

Festbedienungen arbeiten oft im Team, meist zu viert, in wechselnder Besetzung. Ein Team wirtschaftet in **einen Geldbeutel**: Was am Tag zusammenkommt, wird aufgeteilt, jeder bekommt denselben Anteil. Heute müsste jedes Mitglied Fest, Tage und Beträge selbst eintragen.

Ziel: Eine Person legt das Fest an und teilt es. Die Kasse wird einmal eingetragen und zählt für alle, die an dem Tag da waren. Persönliches (Fahrtkosten, Nachzahlung …) bleibt persönlich.

Bisher gilt: Jede Zeile gehört genau einem Konto, Row Level Security prüft `owner_id = auth.uid()`, der Abgleich arbeitet je `ownerId` (ADR 0011).

Die fachlichen Entscheidungen sind im Gespräch vom 16.12.2026 gefallen und in KONZEPT.md (Abschnitte 3, 4, 5 Regel 24) und ANFORDERUNGEN.md (Abschnitt 2.5c, FA-TEAM) festgehalten.

## Entscheidung

### 1. Teilen pro Fest, kein Team-Objekt

- Ein Fest wird **lebendig geteilt**: Es gibt einen Datensatz, alle Mitglieder sehen dieselben Stammdaten, Tage und Teambuchungen.
- Das Team ist die Menge der Mitglieder eines Festes. Ein dauerhaftes Team mit Namen gibt es nicht; es lässt sich später ergänzen.
- Alle Mitglieder sind gleichberechtigt (eintragen, ändern, löschen, Fest bearbeiten und beenden, einladen, Mitglieder entfernen). Nur der Ersteller kann das ganze Fest für alle löschen.

### 2. Neue Tabellen (Supabase, je mit Migration und RLS-Tests)

- **`profiles`** (`user_id`, `display_name`): Anzeigename, den jeder selbst festlegt. Lesbar für Konten, mit denen man ein Fest teilt. E-Mail-Adressen sieht kein Mitglied.
- **`fest_members`** (Basisfelder, `fest_id`, `user_id`, `is_creator`, `awaiting_back_payment`, `left_at`): Mitgliedschaft. `awaiting_back_payment` ist der persönliche Merker „Nachzahlung offen“.
- **`fest_invites`** (Basisfelder, `fest_id`, `token_hash`, `expires_at`, `revoked_at`, `created_by`): Einladungslinks, 7 Tage gültig, mehrfach nutzbar, widerrufbar. Gespeichert wird nur ein Hash des Tokens.
- **`fest_log`** (`id`, `fest_id`, `actor_id`, `at`, `action`, `record_type`, `record_id`, `before`, `after`, `visible_to`): Protokoll. Nur zum Anhängen: Geschrieben wird ausschließlich per Trigger auf `fests`, `shifts`, `entries`, `fest_members`; Ändern und Löschen sind für alle gesperrt. `visible_to` ist leer (ganzes Team) oder enthält Begünstigten und Ersteller einer Einzelbuchung.

### 3. Erweiterte Felder

- **`Entry.scope`**: `team` (für alle, die da waren) oder `person` (für genau ein Mitglied). In nicht geteilten Festen immer `person`.
- **`Entry.beneficiaryId`**: bei `person` das Mitglied, für das die Buchung gilt. `ownerId` einer Buchung ist, wer sie eingetragen hat („eingetragen von“).
- **Anwesenheit über Schichten:** In einem geteilten Fest hat jedes Mitglied eigene Schichten (`Shift.ownerId` = das Mitglied, das gearbeitet hat). „Wer war da“ an einem Tag sind die Mitglieder mit einer Schicht im Status `worked` an diesem Datum. Andere Mitglieder dürfen diese Schichten anlegen und löschen (Vorgabe „alle waren da“).
- **Teambuchungen verweisen auf Tage, nicht auf Schichten:** `Entry.days[]` (Datum). Eine Teambuchung über mehrere Tage ist eine Sammelbuchung; ihre Verteilung (Regel 8) läuft über die Tage, die Anwesenheit wird pro Tag ausgewertet (Regel 24).
- Persönliche Buchungen in geteilten Festen verweisen weiter auf `shiftIds` des begünstigten Mitglieds.
- Bestehende Datensätze bekommen beim Migrieren `scope = person`, `beneficiaryId = ownerId`. Das Zod-Schema bekommt eine neue Version mit Migration (NFA-ERW-08), Backups älterer Versionen werden beim Import migriert.

### 4. Row Level Security über Mitgliedschaft

- Hilfsfunktion `is_fest_member(fest_id)` (`security definer`, `stable`): Das angemeldete Konto ist aktives Mitglied (`left_at is null`) des Festes.
- `fests`, `shifts`: lesen und schreiben, wenn eigene Zeile **oder** Mitglied des Festes.
- `entries`: Teambuchungen wie oben. Einzelbuchungen lesen und schreiben nur Begünstigter und Ersteller.
- `fest_members`, `fest_invites`, `fest_log`: lesen nur Mitglieder; `fest_log` zusätzlich nach `visible_to`.
- Beitreten, Austreten, Entfernen und Löschen durch den Ersteller laufen als Datenbankfunktionen (`join_fest(token)`, `leave_fest(fest_id)`, `remove_member(fest_id, user_id)`, `delete_shared_fest(fest_id)`), damit Prüfung und Folgeänderungen atomar sind.
- Ein nicht geteiltes Fest verhält sich wie bisher (`owner_id = auth.uid()`); es ist ein Fest mit genau einem Mitglied bzw. ohne Mitgliedschaftszeilen.

### 5. Abgleich

- Herunterladen fragt nicht mehr nach `owner_id`, sondern nach allem, was RLS zeigt, seit `server_updated_at` (die Abfrage bleibt „alles seit Stand X“).
- Hochladen sendet auch Zeilen mit fremder `ownerId` (Schichten anderer Mitglieder). Der Stand des Abgleichs bleibt je angemeldetem Konto in `meta`.
- Verliert ein Konto den Zugriff (ausgetreten, entfernt, Fest gelöscht), meldet der Server die betroffenen Feste; die App entfernt sie lokal und lädt die private Kopie herunter.
- Konflikte wie bisher: höhere `rev` gewinnt, sonst späteres `updatedAt` (FA-SYN-04). Dubletten (zwei Personen tragen denselben Tag ein) sind kein Konflikt, sondern zwei Datensätze; die App weist darauf hin (Regel 24, FA-TEAM-10).

### 6. Lokale Datenbank und Core

- Dexie speichert geteilte Feste wie eigene. Abfragen „meine Feste“ laufen über die sichtbaren Feste statt über `ownerId` (NFA-ERW-14 bleibt: Index über `festId`).
- Der Core bekommt eine Funktion, die aus einem Fest die **Sicht eines Mitglieds** bildet (Regel 24). Alle bisherigen Rechenregeln laufen unverändert auf dieser Sicht. So entsteht keine zweite Rechenart (Regel 11).
- Neue Use Cases: `shareFest`, `createInvite`, `revokeInvite`, `joinFest`, `leaveFest`, `removeMember`, `setAttendance`, `setDisplayName`. Ports: `MembershipRepository`, `FestLogReader`.

### 7. Austreten und Entfernen

`leave_fest` und `remove_member` legen für die betroffene Person eine **private Kopie** an: neues Fest mit neuer ID, ihre Schichten, ihre Anteile aus Teambuchungen als eigene Buchungen (Regel 24 auf den Tag genau), ihre Einzelbuchungen. Danach wird die Mitgliedschaft beendet. Spätere Änderungen im Team erreichen die Kopie nicht.

## Begründung

- Lebendig geteilt statt Kopie: Die Kasse wird nur einmal eingetragen, Korrekturen erreichen alle. Das ist der eigentliche Nutzen.
- Mitgliedschaft und Zugriffsschutz sind teuer nachzurüsten und sicherheitskritisch; sie werden jetzt richtig gebaut (CLAUDE.md Regel 4b).
- Anwesenheit über Schichten nutzt das bestehende Modell: Arbeitstage, Ø pro Tag und Wochentags-Schnitt stimmen für jedes Mitglied ohne neue Regeln.
- Anteil pro Kopf statt Kassenbetrag: keine neue Teilungsregel mit Rest-Cent, Regel 11 bleibt.
- Protokoll per Trigger auf dem Server: Kein Gerät kann es umgehen oder fälschen.

## Alternativen

- **Kopie als Vorlage** (Fest wird verschickt und ist danach unabhängig): billig, aber jede Kasse müsste jeder selbst eintragen. Verworfen.
- **Dauerhaftes Team-Objekt**: Besetzung wechselt von Fest zu Fest; später ergänzbar. Zurückgestellt.
- **Einladung über E-Mail-Suche**: verrät, welche Adressen ein Konto haben. Verworfen.
- **Kassenbetrag plus Kopfzahl eintragen**: braucht eine neue Teilungsregel, im Alltag wird ohnehin bar geteilt. Verworfen.
- **Anwesenheit als Liste an jeder Buchung**: mehrere Buchungen desselben Tages könnten sich widersprechen. Verworfen zugunsten der Schichten.

## Folgen

- Neue Migrationen mit RLS-Tests für jede Tabelle und jede Datenbankfunktion, auch für die Sichtbarkeit von Einzelbuchungen und Protokoll (CLAUDE.md Regel 8a).
- CLAUDE.md Regel 8a, FA-KON-04 und ADR 0011 (Abschnitt 1, Row Level Security) gelten in der erweiterten Form: eigene Zeile oder Mitglied.
- Backup und CSV-Export enthalten geteilte Feste in der Sicht des Exportierenden (offener Punkt K-06).
- Beitreten, Austreten und Entfernen brauchen Netz; Eintragen in geteilten Festen geht offline wie bisher.
- Da sich jeder mit Google anmelden kann, werden Datenschutzerklärung, Impressum und Konto löschen (M6-08) wichtiger; sie blockieren das Teilen aber nicht.
- Umsetzung in Meilenstein M7 (BACKLOG.md).
