# Zeltzeit

Verdienst-Tracker für Festbedienungen: Einsätze auf Bierzelten, Volksfesten, Hochzeiten und Weihnachtsmärkten direkt nach der Schicht am Handy erfassen. Summen, Durchschnitte und Netto rechnet die App immer korrekt aus.

- Läuft als installierbare Web-App auf iPhone, Android und PC, auch offline
- Geplant (M6): Anmeldung mit Google, Daten auf allen Geräten gleich (Server in der EU); eintragen geht auch offline
- Bis dahin bleiben alle Daten auf dem Gerät, ohne Konto und ohne Server
- Datensicherung per Backup-Datei und CSV-Export

**Status:** In Entwicklung, Meilenstein M0 (Fundament).

**App:** https://schwanti.github.io/Zeltzeit/ (wird bei jedem grünen Stand von `main` automatisch veröffentlicht)

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [Konzept](docs/KONZEPT.md) | Vision, Datenmodell, Rechenregeln, Bedienkonzept, Roadmap |
| [Anforderungen](docs/ANFORDERUNGEN.md) | Funktionale und nicht-funktionale Anforderungen |
| [Testkonzept](docs/TESTKONZEPT.md) | Unit-, Integrations- und E2E-Tests |
| [Architekturentscheidungen](docs/adr/) | Getroffene technische Entscheidungen |
| [Backlog](docs/BACKLOG.md) | Arbeitspakete pro Meilenstein |
| [Import-Format](docs/IMPORTFORMAT.md) | Daten aus Notizen importieren, mit Anleitung für eine KI |
| [Supabase einrichten](docs/SUPABASE.md) | Server und Google-Anmeldung einrichten (M6) |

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
npm run check        # Alles zusammen: Format, Lint, Typen, Tests, Build
```

### Tests

```bash
npm test                 # Unit- und Integrationstests im Watch-Modus
npm run test:unit        # Nur Unit-Tests (@zeltzeit/core, Node)
npm run test:int         # Nur Integrationstests (apps/web, jsdom)
npm run test:coverage    # Alle Vitest-Tests mit Abdeckungsgrenzen
npm run test:db          # Migrationen und Zugriffsschutz gegen Postgres (DATABASE_URL)
npm run test:e2e         # E2E-Tests mit Playwright (baut die App vorher)
```

E2E-Tests laufen in drei Browser-Projekten: `mobile-webkit` (iPhone), `mobile-chromium` (Android), `desktop-chromium`. Einzelnes Projekt lokal:

```bash
cd apps/web && npx playwright test --project=mobile-chromium
```

Vor dem ersten lokalen E2E-Lauf die Browser installieren: `cd apps/web && npx playwright install chromium webkit`. Details: [Testkonzept](docs/TESTKONZEPT.md).

### Aufbau

```
packages/core/   @zeltzeit/core – Domäne, Use Cases, Ports (ohne Browser-APIs)
supabase/        Datenbank-Migrationen und Tests für Zugriffsschutz
apps/web/        React-PWA
docs/            Konzept, Anforderungen, Testkonzept, ADRs, Backlog
```

Details zur Architektur: [ADR 0009](docs/adr/0009-erweiterbarkeit.md).
