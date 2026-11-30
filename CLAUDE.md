# Zeltzeit – Hinweise für Claude

Zeltzeit ist eine Progressive Web App, mit der eine Festbedienung (Bierzelt, Volksfest, Hochzeit, Weihnachtsmarkt) ihre Einsätze, Einnahmen und Ausgaben erfasst. Einzelnutzer, Daten nur lokal auf dem Gerät.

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
6. **Gestaltung ohne „AI-Look“** (ANFORDERUNGEN.md, Abschnitt 3.2): Zahlen im Vordergrund, Listen statt Kacheln, Graustufen plus eine Akzentfarbe, Systemschrift, keine Verläufe, keine Emojis, keine Marketing-Texte, Werte nur über Design-Tokens.
7. **Oberfläche, Kommentare, Commits und Doku auf Deutsch**, Anrede „du“. Bezeichner im Code auf Englisch (Domänenbegriffe siehe `packages/core/src/domain/README.md`).
8. **Keine Netzwerkanfragen zur Laufzeit**, keine Tracker, keine neuen Abhängigkeiten ohne Begründung.
9. **Workflow:** Branch + Pull Request nach `main`, Merge nur bei grüner CI. Kleine, zusammenhängende Pakete in einem Pull Request bündeln (Bündel im Backlog). Siehe ADR 0008.

## Sprache der Domäne

Fest · Schicht · Buchung (Einnahme, Ausgabe, Info-Posten) · Sammelbuchung · Nachzahlung · einbehaltene Steuer (nur Info, zählt nie) · Brutto (alles Erhaltene) · Netto (Brutto − eigene Ausgaben) · Arbeitstag (endet um 06:00).
