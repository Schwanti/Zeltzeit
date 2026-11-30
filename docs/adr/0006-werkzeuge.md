# 0006 – Werkzeuge und Projektstandards

- **Status:** angenommen
- **Datum:** 2026-11-30

## Entscheidung

| Bereich | Festlegung |
|---|---|
| Laufzeit | Node.js 22 LTS, Version in `.nvmrc` |
| Paketmanager | npm mit eingecheckter `package-lock.json`; in der CI `npm ci` |
| Build | Vite |
| Sprache | TypeScript mit `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; kein `any` |
| UI | React 18+ (Funktionskomponenten und Hooks) |
| Zustand | Kein globaler State-Manager. Daten kommen aus Dexie über `useLiveQuery`; lokaler UI-Zustand mit React-Hooks. |
| Routing | React Router mit Hash-Routing (ADR 0004) |
| Validierung | Zod für Formulare und Backup-Dateien |
| Lint/Format | ESLint (Flat Config, typescript-eslint, jsx-a11y) und Prettier |
| Importgrenzen | `src/domain/` darf nichts aus `ui/`, `features/`, `data/` oder React importieren (ESLint `no-restricted-imports`) |
| Tests | Vitest (Unit und Integration als getrennte Projekte), Testing Library, fake-indexeddb, fast-check, Playwright (siehe TESTKONZEPT.md) |
| Abhängigkeiten | So wenige wie möglich; Dependabot wöchentlich; neue Abhängigkeit nur mit Begründung im Pull Request |
| Sprache im Code | Bezeichner auf Englisch, Fachbegriffe der Domäne dürfen deutsch bleiben, wenn es keine eindeutige Übersetzung gibt (z. B. `Nachzahlung`). Kommentare, Commits, Dokumentation und Oberfläche auf Deutsch. |

## Begründung

Bewährte, verbreitete Werkzeuge mit guter TypeScript-Unterstützung. Strenge Compiler-Einstellungen fangen viele Fehler ab, bevor ein Test nötig ist.

## Folgen

- Fachbegriffe: Eine Liste der Code-Namen für Domänenbegriffe (z. B. `Fest` → `Fest`, `Schicht` → `Shift`, `Buchung` → `Entry`) wird in M0 in `src/domain/README.md` festgelegt und dann einheitlich verwendet.
