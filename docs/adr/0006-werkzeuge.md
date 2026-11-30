# 0006 – Werkzeuge und Projektstandards

- **Status:** angenommen
- **Datum:** 2026-11-30

## Entscheidung

| Bereich         | Festlegung                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Struktur        | Monorepo mit npm workspaces: `packages/core` und `apps/web` (ADR 0009)                                                                                                                                                                            |
| Laufzeit        | Node.js 22 LTS, Version in `.nvmrc`                                                                                                                                                                                                               |
| Paketmanager    | npm mit eingecheckter `package-lock.json`; in der CI `npm ci`                                                                                                                                                                                     |
| Build           | Vite                                                                                                                                                                                                                                              |
| Sprache         | TypeScript mit `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; kein `any`                                                                                                                                                     |
| UI              | React 18+ (Funktionskomponenten und Hooks)                                                                                                                                                                                                        |
| Zustand         | Kein globaler State-Manager. Daten kommen über Use Cases und die Abo-Funktion der Repository-Ports (ADR 0009); der Dexie-Adapter nutzt intern `liveQuery`. Lokaler UI-Zustand mit React-Hooks.                                                    |
| Routing         | React Router mit Hash-Routing (ADR 0004)                                                                                                                                                                                                          |
| Validierung     | Zod für Formulare und Backup-Dateien                                                                                                                                                                                                              |
| Lint/Format     | ESLint (Flat Config, typescript-eslint, jsx-a11y) und Prettier                                                                                                                                                                                    |
| Importgrenzen   | `@zeltzeit/core` importiert nichts aus `apps/`, kein React, keine Browser-APIs. In `apps/web` greifen `features/` und `ui/` nur auf Use Cases zu, nie auf `adapters/`; nur der Composition Root verbindet beides (ESLint `no-restricted-imports`) |
| IDs             | UUIDv7 über einen `IdGenerator`-Port (ADR 0009)                                                                                                                                                                                                   |
| Tests           | Vitest (Unit und Integration als getrennte Projekte), Testing Library, fake-indexeddb, fast-check, Playwright (siehe TESTKONZEPT.md)                                                                                                              |
| Abhängigkeiten  | So wenige wie möglich; Dependabot wöchentlich; neue Abhängigkeit nur mit Begründung im Pull Request                                                                                                                                               |
| Sprache im Code | Bezeichner auf Englisch, Fachbegriffe der Domäne dürfen deutsch bleiben, wenn es keine eindeutige Übersetzung gibt (z. B. `Nachzahlung`). Kommentare, Commits, Dokumentation und Oberfläche auf Deutsch.                                          |

## Begründung

Bewährte, verbreitete Werkzeuge mit guter TypeScript-Unterstützung. Strenge Compiler-Einstellungen fangen viele Fehler ab, bevor ein Test nötig ist.

## Folgen

- Fachbegriffe: Eine Liste der Code-Namen für Domänenbegriffe (z. B. `Fest` → `Fest`, `Schicht` → `Shift`, `Buchung` → `Entry`) wird in M0 in `packages/core/src/domain/README.md` festgelegt und dann einheitlich verwendet.
