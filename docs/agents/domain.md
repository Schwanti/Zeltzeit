# Domänendoku

Wie die Engineering-Skills die Domänendoku dieses Repositorys lesen und pflegen. Aufbau: **single-context**, eine Domäne für das ganze Repository (die Workspaces `packages/core` und `apps/web` sind Schichten, keine eigenen Kontexte).

## Vor dem Erkunden lesen

- **`docs/KONZEPT.md`**: Abschnitt 3 ist das Glossar, Abschnitt 4 das Domänenmodell, Abschnitt 5 die verbindlichen Rechenregeln. Es gibt **kein** `GLOSSARY.md`; diese Rolle übernimmt KONZEPT.md.
- **`packages/core/src/domain/README.md`**: Zuordnung der deutschen Fachbegriffe zu den englischen Code-Namen.
- **`docs/adr/`**: die ADRs, die den Bereich betreffen, an dem du arbeitest. Übersicht in `docs/adr/README.md`.
- Bei Bedarf `docs/ANFORDERUNGEN.md` (Anforderungs-IDs), `docs/TESTKONZEPT.md` und `docs/BACKLOG.md`.

## Vokabular des Glossars verwenden

Wenn deine Ausgabe einen Fachbegriff nennt (Issue-Titel, Refactoring-Vorschlag, Hypothese, Testname), nimm den Begriff aus KONZEPT.md Abschnitt 3, im Code den Code-Namen aus dem Domain-README. Keine Synonyme.

Fehlt ein Begriff, ist das ein Signal: Entweder erfindest du Sprache, die das Projekt nicht nutzt, oder es gibt eine echte Lücke (für `/domain-modeling` notieren).

## Glossar und ADRs ändern

- Neue oder geschärfte Begriffe kommen in **KONZEPT.md Abschnitt 3** (und, falls es einen Code-Namen gibt, ins Domain-README), nicht in ein neues `GLOSSARY.md`.
- Neue ADRs: `docs/adr/NNNN-titel-in-kebab-case.md` nach `docs/adr/0000-vorlage.md`, auf Deutsch, fortlaufend nummeriert, und in `docs/adr/README.md` eintragen.
- Geänderte Rechenregel: erst KONZEPT.md Abschnitt 5, dann Test, dann Code (CLAUDE.md, Regel 3).

## ADR-Konflikte offenlegen

Widerspricht deine Ausgabe einem bestehenden ADR, sag das ausdrücklich, statt es still zu übergehen:

> _Widerspricht ADR 0002 (Geld in Cent), lohnt aber eine neue Prüfung, weil …_
