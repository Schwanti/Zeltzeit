# 0009 – Erweiterbarkeit: mehrere Nutzer, Sync und Backend vorbereitet

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

Version 1.x ist für eine Person mit Daten nur auf dem Gerät gedacht (RB-01, RB-02, ADR 0001). Später sollen sich mehrere Nutzer, Synchronisation zwischen Geräten und ein Backend ohne Neubau ergänzen lassen. Das gilt für alle wichtigen Bereiche des Projekts.

## Grundsatz

> **Was später teuer nachzurüsten ist, wird jetzt eingebaut. Was sich später ergänzen lässt, wird jetzt nur vorbereitet, nicht gebaut.**

Teuer nachzurüsten sind vor allem Datenstrukturen (IDs, Pflichtfelder, Löschverhalten) und die Trennung der Schichten im Code. Ein Server, Logins und Sync lassen sich dagegen später ergänzen, wenn diese Grundlagen stimmen.

## Entscheidung

### 1. Architektur: Ports und Adapter

```
UI (React)  →  Use Cases (application)  →  Ports (Schnittstellen)  ←  Adapter (Dexie heute, API/Postgres später)
                         ↓
                    Domäne (Rechenregeln, Typen, Validierung)
```

- **Domäne** und **Use Cases** kennen keine Datenbank, keinen Browser und kein React.
- Die **Oberfläche** ruft ausschließlich Use Cases auf (z. B. `addEntry`, `closeFest`), nie direkt die Datenbank.
- **Ports** sind TypeScript-Schnittstellen: `FestRepository`, `ShiftRepository`, `EntryRepository`, `SettingsRepository`, `Clock`, `IdGenerator`, `CurrentUser`.
- **Adapter** setzen die Ports um. Heute: Dexie (IndexedDB). Für Tests: In-Memory. Später: HTTP-API bzw. Sync-Adapter.
- Repositories bieten neben Lesen/Schreiben eine **Abo-Funktion** (`subscribe`), damit die Oberfläche bei Änderungen automatisch aktualisiert, egal ob die Änderung lokal oder später per Sync kommt.
- Zusammengesteckt wird alles an **einer Stelle** (Composition Root in `apps/web`).

### 2. Monorepo

```
packages/core/        @zeltzeit/core: Domäne, Use Cases, Ports, Zod-Schemas, In-Memory-Adapter
                      läuft in Browser UND Node, keine Browser-APIs
apps/web/             React-PWA, Dexie-Adapter, Oberfläche
später: apps/api/     Backend, nutzt dasselbe @zeltzeit/core mit Datenbank-Adapter
```

Verwaltung über **npm workspaces**. Rechenregeln und Validierung existieren damit genau einmal und gelten später automatisch auch auf dem Server.

### 3. Daten: sync- und mehrbenutzerfähig von Anfang an

Jeder gespeicherte Datensatz (Fest, Schicht, Buchung, Einstellungen) hat:

| Feld                                     | Zweck heute                      | Zweck später                                                                       |
| ---------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------- |
| `id` – **UUIDv7**, auf dem Gerät erzeugt | Eindeutig, zeitlich sortierbar   | Keine ID-Konflikte zwischen Geräten und Nutzern; offline anlegen, später hochladen |
| `ownerId`                                | Konstante ID des lokalen Nutzers | Zuordnung zu Konten, Zugriffsrechte auf dem Server                                 |
| `createdAt`, `updatedAt` (UTC)           | Anzeige, Sortierung              | Erkennen, was sich seit dem letzten Sync geändert hat                              |
| `deletedAt` (**Soft Delete**)            | „Rückgängig“ beim Löschen        | Löschungen lassen sich auf andere Geräte übertragen                                |
| `rev` (Zähler pro Änderung)              | Migrations- und Backup-Prüfung   | Konflikterkennung beim Sync                                                        |

Weitere Festlegungen:

- **Keine fortlaufenden Zahlen-IDs** aus der Datenbank.
- **Kategorien** haben stabile technische Schlüssel (`provision`, `tip_received`, `tax_withheld` …). Die Anzeige-Texte kommen aus dem Sprachkatalog. So sind später eigene Kategorien pro Nutzer und weitere Sprachen möglich.
- **Beträge** in Cent (ADR 0002). Die Währung ist eine Nutzer-Einstellung (heute fest `EUR`), formatiert wird über `Intl`.
- **Versionierte Zod-Schemas** sind der gemeinsame Vertrag für Datenbank, Backup-Datei und später die API.
- **Abfragen** laufen über Indizes (`ownerId` + Jahr, `festId`), nie „alles laden und filtern“. So bleibt die App auch mit vielen Daten schnell.

### 4. Nutzer und Anmeldung

- Ein Port `CurrentUser` liefert den aktuellen Nutzer. Heute ist das ein lokaler Nutzer, dessen ID beim ersten Start erzeugt wird.
- Später liefert derselbe Port den angemeldeten Nutzer (z. B. über OpenID Connect). Use Cases und Daten müssen dafür nicht geändert werden.

### 5. Weitere Bereiche

| Bereich                   | Heute                                                                  | Später ohne Umbau möglich                                                 |
| ------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Texte**                 | Alle Texte im Sprachkatalog `de`                                       | Weitere Sprachen                                                          |
| **Konfiguration**         | Basis-Pfad, Feature-Schalter über Vite-Umgebungsvariablen              | API-Adresse, Umgebungen (Test/Produktion)                                 |
| **Fehler und Protokolle** | Port `Logger`, heute nur lokal                                         | Opt-in-Fehlerberichte an einen Dienst                                     |
| **Backup-Format**         | Versioniert, mit IDs, Zeitstempeln und `ownerId`                       | Erst-Upload aller lokalen Daten zum Server = Backup-Import auf dem Server |
| **Hosting**               | Statische PWA auf GitHub Pages                                         | API als eigener Dienst; die PWA bleibt statisch                           |
| **Tests**                 | Contract-Tests für jeden Port                                          | Derselbe Test-Satz prüft später den API-Adapter                           |
| **Änderungsprotokoll**    | Nicht gebaut; `updatedAt`, `rev` und `deletedAt` reichen als Grundlage | Outbox-Tabelle bzw. Sync-Bibliothek (z. B. PowerSync, ElectricSQL)        |

## Späterer Ausbaupfad (nicht Teil von 1.x)

1. **Backend:** `apps/api` mit Postgres-Adapter für dieselben Ports, gleiche Zod-Schemas als API-Vertrag.
2. **Konten:** Anmeldung, `CurrentUser` liefert echte Nutzer, Server prüft `ownerId`.
3. **Sync:** Änderungen seit dem letzten Stand austauschen (`updatedAt`/`rev`), Löschungen über `deletedAt`, Konflikte zunächst „letzte Änderung gewinnt“ pro Datensatz.
4. **Mehrbenutzer-Funktionen:** z. B. Teams, gemeinsame Feste, Vergleiche, jeweils mit eigenem ADR. Gemeinsame Feste: ADR 0014.

## Alternativen

- **Erst später umbauen:** spart jetzt wenig Zeit, kostet später eine Datenmigration aller Nutzerdaten und einen Umbau der Oberfläche. Verworfen.
- **Sofort mit Backend und Konten starten:** widerspricht RB-01 bis RB-04 (Kosten, Datenschutz, Aufwand). Verworfen.

## Folgen

- Etwas mehr Grundgerüst in M0 (Monorepo, Ports, In-Memory-Adapter). Dafür sind Use Cases mit In-Memory-Adaptern sehr schnell testbar.
- Lint-Regeln erzwingen die Schichtentrennung (NFA-ERW-01).
- Jede neue Funktion wird zuerst als Use Case gebaut, dann an die Oberfläche angeschlossen.
