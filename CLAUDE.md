# Zeltzeit – Hinweise für Claude

Zeltzeit ist eine Progressive Web App, mit der eine Festbedienung (Bierzelt, Volksfest, Hochzeit, Weihnachtsmarkt) ihre Einsätze, Einnahmen und Ausgaben erfasst. Daten liegen auf einem Server (Supabase, EU) und gehören zu einem Konto (Anmeldung mit Google oder E-Mail und Passwort); eingetragen wird lokal, auch offline, und automatisch abgeglichen (ADR 0011).

## Pflichtlektüre vor Änderungen

- `docs/KONZEPT.md`: Begriffe, Datenmodell, **verbindliche Rechenregeln** (Abschnitt 5)
- `docs/ANFORDERUNGEN.md`: Anforderungen mit IDs und Prioritäten
- `docs/TESTKONZEPT.md`: Teststufen, Regeln, Definition of Done
- `docs/adr/`: getroffene Architekturentscheidungen
- `docs/BACKLOG.md`: Meilensteine und Arbeitspakete

## Harte Regeln

1. **Keine echten Verdienstdaten im Repository**, auch nicht verschleiert, auch nicht in Commits, Issues oder PRs. Testdaten sind erfunden („Musterstadt“, „Beispielhausen“), auch einzelne Beträge und Rechenbeispiele: nie Werte aus den Notizen des Nutzers übernehmen. Echte Daten nur in `private/` (ignoriert). Siehe ADR 0007.
2. **Geld nur als ganze Cent** (Typ `Cent`), nie als Gleitkomma-Euro. Siehe ADR 0002.
3. **Rechenregeln nur in `packages/core/src/domain/`** und nur so, wie in KONZEPT.md Abschnitt 5 beschrieben. Neue oder geänderte Regel = erst Konzept anpassen, dann Test, dann Code.
4. **Ports und Adapter (ADR 0009):** `@zeltzeit/core` (Domäne, Use Cases, Ports) ist frei von React, Dexie und Browser-APIs. Die Oberfläche ruft nur Use Cases auf, nie direkt die Datenbank.
4a. **Jeder Datensatz** hat `id` (UUIDv7), `ownerId`, `createdAt`, `updatedAt`, `deletedAt`, `rev`. Löschen ist Soft Delete. Keine fortlaufenden IDs. Kategorien als stabile Schlüssel, Texte aus dem Sprachkatalog.
4b. **Erweiterbarkeit mitdenken:** Bei jeder Entscheidung prüfen, ob sie mehrere Nutzer, Sync oder ein späteres Backend verbaut. Teures jetzt richtig machen, Ergänzbares nur vorbereiten.
5. **Tests gehören zu jeder Änderung**, auf der passenden Stufe (Unit, Integration, E2E). Anforderungs-ID im Testnamen: `it('[FA-BUC-04] …')`. Bugfix = zuerst ein Test, der den Fehler zeigt.
6. **Gestaltung ohne „AI-Look“** (ANFORDERUNGEN.md, Abschnitt 3.2): Zahlen im Vordergrund, Listen statt Kacheln, Graustufen plus eine Akzentfarbe (Ausnahme: Diagramme unterscheiden Feste farbig, „Löschen“ beim Wischen ist rot, NFA-DES-03), Systemschrift, keine Verläufe, keine Emojis, keine Marketing-Texte, Werte nur über Design-Tokens.
7. **Oberfläche, Kommentare, Commits und Doku auf Deutsch**, Anrede „du“. Bezeichner im Code auf Englisch (Domänenbegriffe siehe `packages/core/src/domain/README.md`).
8. **Netzwerk nur zur eigenen Supabase-Adresse und zur Google-Anmeldung**, keine Tracker, keine neuen Abhängigkeiten ohne Begründung. Geheime Schlüssel (Service-Key) nie in App oder Repository.
8a. **Zugriffsschutz in der Datenbank:** Jede Tabelle hat Row Level Security (`owner_id = auth.uid()`, bei Team-Festen zusätzlich über die Mitgliedschaft, ADR 0014), jede Datenbank-Änderung ist eine Migration in `supabase/migrations` mit Test.
9. **Workflow:** Branch + Pull Request nach `main`, Merge nur bei grüner CI. Kleine, zusammenhängende Pakete in einem Pull Request bündeln (Bündel im Backlog). Siehe ADR 0008.

## Sprache der Domäne

Fest · Team-Fest · Mitglied · Schicht · Buchung (Einnahme, Ausgabe, Info-Posten; im Team-Fest Teambuchung oder Einzelbuchung) · Anwesenheit · Sammelbuchung · Nachzahlung · einbehaltene Steuer (nur Info, zählt nie) · Brutto (alles Erhaltene) · Netto (Brutto − eigene Ausgaben) · Arbeitstag (endet um 06:00).

## Agent-Skills

Projekt-Skills aus `mattpocock/skills` liegen in `.claude/skills/` (Stand in `skills-lock.json`, aktualisieren mit `npx skills update -p`). Bei Widersprüchen gelten die Harten Regeln oben.

Design-Skills zum Prüfen: `web-design-guidelines` (vercel-labs/agent-skills), `fixing-accessibility` und `fixing-motion-performance` (ibelick/skills), `impeccable` (pbakaus/impeccable). Sie gestalten nichts neu: Stil-Vorschläge wie „bolder“, „delight“, „colorize“, Webfonts oder Verläufe gelten hier nicht, maßgeblich ist ANFORDERUNGEN.md Abschnitt 3.2 (Modus „Operate“). Impeccable lädt beim ersten Aufruf seines Skripts eine Programmdatei von GitHub (geprüfte Prüfsumme, nur Entwicklungswerkzeug, nicht Teil der App).

### Issue-Tracker

Specs und Tickets als GitHub Issues in `Schwanti/Zeltzeit`, `docs/BACKLOG.md` bleibt die Meilenstein-Übersicht. Siehe `docs/agents/issue-tracker.md`.

### Domänendoku

Single-context: Glossar in `docs/KONZEPT.md` Abschnitt 3 (kein `GLOSSARY.md`), ADRs in `docs/adr/`. Siehe `docs/agents/domain.md`.
