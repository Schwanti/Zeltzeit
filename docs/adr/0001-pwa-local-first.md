# 0001 – Progressive Web App, Daten nur lokal

- **Status:** teilweise ersetzt durch [ADR 0011](0011-server-und-konten.md) (Daten auf dem Server, Konten); PWA und lokaler Speicher als Zwischenspeicher gelten weiter
- **Datum:** 2026-11-30

## Kontext

Die App wird von einer einzelnen Person am Handy genutzt, oft im Bierzelt ohne Netz. Verdienstdaten sind privat. Laufende Kosten sollen 0 € sein (RB-01, RB-02, RB-04).

## Entscheidung

- Zeltzeit ist eine **Progressive Web App** (React, TypeScript, Vite, vite-plugin-pwa), installierbar auf iOS und Android.
- Alle Daten liegen **ausschließlich lokal** in IndexedDB (über Dexie). Es gibt keinen Server und keine Konten.
- Datensicherung erfolgt über Backup-Dateien, die die Nutzerin bzw. der Nutzer selbst ablegt (z. B. iCloud Drive).

## Begründung

- Eine Codebasis für iPhone, Android und PC, ohne App-Store-Gebühren und -Prüfung.
- Offline-Betrieb ist mit Service Worker und IndexedDB vollständig möglich.
- Ohne Server gibt es keine Betriebskosten, keine Angriffsfläche und keine Datenschutzpflichten für gespeicherte Nutzerdaten.

## Alternativen

- **Native App (Swift/Kotlin) oder React Native/Flutter:** besserer Gerätezugriff, aber App-Store-Kosten bzw. -Aufwand und höhere Komplexität. Für den Funktionsumfang nicht nötig.
- **Web-App mit Backend (z. B. Supabase):** ermöglicht Sync, verursacht aber Kosten, Kontenverwaltung und Datenschutzaufwand. Bleibt eine Option für später (Mehrbenutzer).

## Folgen

- Browser dürfen lokale Daten unter Umständen löschen, besonders iOS Safari. Gegenmaßnahmen: `navigator.storage.persist()`, Backup-Erinnerung, Backup über den Teilen-Dialog (NFA-ZUV-03, FA-DAT-05/06).
- Die Domänenlogik bleibt unabhängig von Oberfläche und Speicher. Wie Backend, Konten und Sync später ergänzt werden, legt ADR 0009 fest.
