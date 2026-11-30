# 0008 – Git-Workflow und Releases

- **Status:** angenommen
- **Datum:** 2026-11-30

## Entscheidung

- `main` ist immer releasefähig und wird automatisch veröffentlicht (ADR 0004).
- Jede Änderung entsteht auf einem eigenen Branch und kommt per **Pull Request** nach `main`. Branch-Namen: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `test/…`.
- **Merge nur bei grüner CI** (Lint, Typecheck, Unit, Integration, Build, E2E). Dafür wird in den GitHub-Einstellungen ein Branch-Schutz für `main` eingerichtet.
- Merge per **Squash**, damit `main` eine lesbare Historie mit einem Commit pro Änderung hat.
- **Commit-Nachrichten** auf Deutsch im Imperativ („Rechenregel für Sammelbuchungen ergänzen“), betroffene Anforderungs-IDs im Text.
- **Versionen** nach SemVer. 1.0.0 = Abschluss von M5. Änderungen im `CHANGELOG.md`, Release als Git-Tag `v1.0.0`.
- **Kleine, zusammenhängende Arbeitspakete werden in einem Pull Request gebündelt**, wenn sie fachlich zusammengehören. Ein Pull Request bleibt dabei bei einem Thema und in einer Sitzung prüfbar. Die Bündel stehen im Backlog.
- Ein Pull Request beschreibt: was, warum, welche Anforderungs-IDs, wie getestet.

## Begründung

Pull Requests mit Pflicht-CI verhindern, dass ungetesteter Code veröffentlicht wird, auch wenn nur eine Person entwickelt.

## Folgen

- Der Branch-Schutz kann erst die CI-Prüfungen verlangen, wenn diese in M0 existieren. Bis dahin gilt die Regel als Absprache.
