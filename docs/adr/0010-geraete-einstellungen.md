# ADR 0010: Einstellungen je Gerät

**Status:** angenommen · **Datum:** 30.11.2026

## Kontext

M3 braucht Einstellungen: Vergütung bei neuen Festen, Darstellung, Zeitpunkt des letzten Backups und eine wegklickbare Backup-Erinnerung (FA-APP-03, FA-APP-04, FA-DAT-06).

## Entscheidung

- Die Einstellungen sind **Gerätezustand**, keine Fachdaten: Port `DeviceSettingsStore` im Core, Typ `DeviceSettings` mit `parseSettings` (fehlerhafte Werte fallen einzeln auf Standardwerte zurück).
- Gespeichert je Besitzer als JSON in der vorhandenen Tabelle `meta` (Schlüssel `settings:<ownerId>`). Keine neue Schema-Version.
- Nicht im Backup und nicht für Sync gedacht.
- Dauerhafter Speicher (NFA-ZUV-03) über den optionalen Port `StoragePersistence`.

## Folgen

- Mit Konten und Server (siehe Planung Server-Speicherung) wandert `defaultPayModel` in ein Nutzerprofil auf dem Server. Darstellung und Backup-Zeitpunkte bleiben je Gerät.
