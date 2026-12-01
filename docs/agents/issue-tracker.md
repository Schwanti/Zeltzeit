# Issue-Tracker: GitHub

Specs und Tickets für dieses Repository liegen als GitHub Issues in `Schwanti/Zeltzeit`. `docs/BACKLOG.md` bleibt die Übersicht über Meilensteine und Pakete; ein Paket, zu dem es ein Issue gibt, verweist darauf (`#<nummer>`).

Issues schreibst du auf Deutsch, Anrede „du“. Keine echten Verdienstdaten, auch nicht in Issues (ADR 0007). Anforderungs-IDs (`FA-…`, `NFA-…`) und Paketnummern (`M1-02`) gehören in den Text, wenn das Issue sie betrifft.

## Befehle

- **Issue anlegen**: `gh issue create --title "…" --body "…"`, mehrzeilige Texte per Heredoc.
- **Issue lesen**: `gh issue view <nr> --json number,title,body,labels,comments`.
- **Issues auflisten**: `gh issue list --state open --json number,title,body,labels,comments` mit passenden `--label`- und `--state`-Filtern.
- **Unter-Issue**: `gh issue create --parent <eltern-nr> …` oder `gh issue edit <eltern-nr> --add-sub-issue <kind-nr>` (`gh` 2.94+). Ältere `gh`: `gh api --method POST repos/Schwanti/Zeltzeit/issues/<eltern-nr>/sub_issues -F sub_issue_id=<kind-db-id>`. Ohne Unter-Issues: `Teil von #<eltern-nr>` an den Anfang des Kind-Textes.
- **Blockiert durch**: native Abhängigkeiten, `gh issue create --blocked-by <nr>,<nr> …` oder `gh issue edit <kind> --add-blocked-by <blocker>` (`gh` 2.94+). Ältere `gh`: `gh api --method POST repos/Schwanti/Zeltzeit/issues/<kind>/dependencies/blocked_by -F issue_id=<blocker-db-id>`; die Datenbank-ID liefert `gh api repos/Schwanti/Zeltzeit/issues/<nr> --jq .id` (nicht `#nummer`, nicht `node_id`). Notlösung: Zeile `Blockiert durch: #<nr>, #<nr>` oben im Text. Ein Ticket ist frei, wenn alle Blocker geschlossen sind.
- **Offene Blocker zählen**: `gh api repos/Schwanti/Zeltzeit/issues/<nr> --jq .issue_dependencies_summary.blocked_by` (0 = startklar).
- **Kommentieren**: `gh issue comment <nr> --body "…"`.
- **Labels**: `gh issue edit <nr> --add-label "…"` / `--remove-label "…"`.
- **Schließen**: zuerst die Begründung mit `gh issue comment <nr> --body "…"`, dann `gh issue close <nr>`.

### In Cloud-Sitzungen (claude.ai/code)

Dort funktioniert nur `gh api` (REST), nicht `gh issue …`. Gleichwertige Aufrufe:

- Anlegen: `gh api repos/Schwanti/Zeltzeit/issues -f title="…" -f body="…"`
- Lesen: `gh api repos/Schwanti/Zeltzeit/issues/<nr>` und `…/issues/<nr>/comments`
- Auflisten: `gh api 'repos/Schwanti/Zeltzeit/issues?state=open&per_page=100'` (Einträge mit `pull_request` sind PRs, überspringen)
- Kommentieren: `gh api repos/Schwanti/Zeltzeit/issues/<nr>/comments -f body="…"`
- Labels: `gh api repos/Schwanti/Zeltzeit/issues/<nr>/labels -f "labels[]=…"`
- Schließen: `gh api -X PATCH repos/Schwanti/Zeltzeit/issues/<nr> -f state=closed`

Issues nur in `Schwanti/Zeltzeit` anlegen, nie in `mattpocock/skills`.

## Pull Requests als Triage-Quelle

**PRs als Anfrage-Quelle: nein.** _(Auf `ja` setzen, wenn externe PRs wie Feature-Wünsche behandelt werden sollen; `/triage` liest diesen Schalter.)_

GitHub teilt einen Nummernraum zwischen Issues und PRs: `#42` kann beides sein.

## Wenn ein Skill sagt „im Issue-Tracker veröffentlichen“

Ein GitHub Issue anlegen.

## Wenn ein Skill sagt „das Ticket holen“

Wie unter **Issue lesen**.
