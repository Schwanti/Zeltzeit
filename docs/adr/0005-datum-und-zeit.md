# 0005 – Umgang mit Datum, Uhrzeit und Zeitzone

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

Schichten gehen oft über Mitternacht, Einträge werden nachts gemacht, und die Zeitumstellung fällt in die Kirchweih- und Herbstfestzeit. Fehler bei Datum und Uhrzeit verfälschen Arbeitstage und Stundenschnitt.

## Entscheidung

- Ein **Schichtdatum** ist ein reines Kalenderdatum im Format `JJJJ-MM-TT` (String), ohne Uhrzeit und ohne Zeitzone. Es ist das Datum des **Schichtbeginns**.
- **Uhrzeiten** werden als lokale Uhrzeit `HH:MM` gespeichert. Liegt `bis` vor `von`, endet die Schicht am Folgetag.
- **Stunden** werden aus Datum und Uhrzeiten über die Zeitzone des Geräts berechnet, damit die Zeitumstellung korrekt berücksichtigt wird (20:00–04:00 in der Nacht der Umstellung im Oktober ergibt 9 h, im März 7 h; 18:00–01:30 bleibt 7,5 h, weil die Uhr erst um 03:00 bzw. 02:00 umgestellt wird).
- **Arbeitstag:** Vor 06:00 Uhr schlägt die App als „heute“ den Vortag vor (FA-SCH-05). Die Grenze ist eine Konstante in der Domäne.
- Zeitstempel für interne Zwecke (Erstellt, Geändert, Letztes Backup) als ISO-8601 in UTC.
- Keine Datumsbibliothek zum Start. Die wenigen Berechnungen liegen getestet in `packages/core/src/domain/time.ts`. Wird es komplexer, wird die Temporal-API (bzw. ein Polyfill) per neuem ADR eingeführt.

## Begründung

Kalenderdaten als Strings sind eindeutig und unabhängig davon, in welcher Zeitzone das Gerät gerade ist. Die meisten Datumsfehler entstehen, wenn ein Kalenderdatum als Zeitpunkt (`Date`) gespeichert wird.

## Alternativen

- **Alles als `Date`/Zeitstempel:** führt bei Zeitzonen- oder Sommerzeitwechsel zu „verschobenen“ Tagen.
- **date-fns / Day.js von Anfang an:** zusätzliche Abhängigkeit für wenige Funktionen.

## Folgen

- Alle Tests laufen mit `TZ=Europe/Berlin` und fester Uhrzeit (Testkonzept, Abschnitt 2).
- Eigene Unit-Tests für Mitternacht und beide Zeitumstellungen sind Pflicht.
