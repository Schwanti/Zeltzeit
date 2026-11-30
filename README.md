# Zeltzeit

Verdienst-Tracker für Festbedienungen: Einsätze auf Bierzelten, Volksfesten, Hochzeiten und Weihnachtsmärkten direkt nach der Schicht am Handy erfassen. Summen, Durchschnitte und Netto rechnet die App immer korrekt aus.

- Läuft als installierbare Web-App auf iPhone, Android und PC, auch offline
- Alle Daten bleiben auf dem Gerät, ohne Konto und ohne Server
- Datensicherung per Backup-Datei und CSV-Export

**Status:** In Entwicklung, Meilenstein M0 (Fundament).

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [Konzept](docs/KONZEPT.md) | Vision, Datenmodell, Rechenregeln, Bedienkonzept, Roadmap |
| [Anforderungen](docs/ANFORDERUNGEN.md) | Funktionale und nicht-funktionale Anforderungen |
| [Testkonzept](docs/TESTKONZEPT.md) | Unit-, Integrations- und E2E-Tests |
| [Architekturentscheidungen](docs/adr/) | Getroffene technische Entscheidungen |
| [Backlog](docs/BACKLOG.md) | Arbeitspakete pro Meilenstein |

## Entwicklung

Voraussetzung: Node.js 22 (siehe `.nvmrc`).

```bash
npm install          # Abhängigkeiten aller Pakete installieren
npm run dev          # App lokal starten (http://localhost:5173)
npm run build        # Produktions-Build nach apps/web/dist
npm run preview      # Produktions-Build lokal ansehen
npm run lint         # ESLint, bricht bei jeder Warnung ab
npm run typecheck    # TypeScript-Prüfung aller Pakete
npm run format       # Code mit Prettier formatieren
npm run check        # Alles zusammen: Format, Lint, Typen, Build
```

### Aufbau

```
packages/core/   @zeltzeit/core – Domäne, Use Cases, Ports (ohne Browser-APIs)
apps/web/        React-PWA
docs/            Konzept, Anforderungen, Testkonzept, ADRs, Backlog
```

Details zur Architektur: [ADR 0009](docs/adr/0009-erweiterbarkeit.md).
