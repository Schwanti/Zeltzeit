# 0013 – Automatische Sicherungen im Konto

- **Status:** angenommen
- **Datum:** 2026-12-01

## Kontext

Bisher hat die App daran erinnert, selbst ein Backup als Datei zu exportieren (FA-DAT-06). Seit es Konten gibt (ADR 0011), liegen die Daten zwar auf dem Server. Dort sind sie aber nicht gegen Versehen geschützt. Ein gelöschtes Fest, ein falsch wiederhergestelltes Backup oder ein Fehler beim Abgleich wird sofort auf alle Geräte übertragen. Gewünscht ist, dass das System die Backups selbst macht.

## Entscheidung

- Neue Tabelle `backups` in Supabase (Migration `20261201120000_automatische_backups.sql`). Jede Zeile enthält ein vollständiges Backup im Format des Datei-Exports (FA-DAT-01) und die Zahl der Feste und Buchungen.
- Row Level Security: Jeder liest und legt nur eigene Sicherungen an. Ändern und Löschen sind nicht erlaubt. Ein Trigger behält je Konto die letzten 30.
- Nach jedem erfolgreichen Abgleich prüft die App, ob die letzte Sicherung älter als 20 Stunden ist, und legt dann eine neue an. Ohne Feste und Buchungen sichert sie nichts.
- Die Einstellungen zeigen die Sicherungen: die neuesten drei offen, ältere aufklappbar. Jede lässt sich nach Rückfrage wiederherstellen, auf dieselbe Weise wie ein Datei-Backup (FA-DAT-02).
- Die Erinnerung zum Export entfällt. Export und Wiederherstellen als Datei bleiben für Sonderfälle.
- Im lokalen Modus ohne Server gibt es keine automatischen Sicherungen.

## Begründung

- Die Sicherungen entstehen ohne Zutun. Wer die App täglich öffnet, hat jeden Tag eine.
- Gespeichert wird im selben Format wie beim Datei-Backup. Wiederherstellen, Prüfen und Migrieren alter Versionen nutzen denselben Weg (NFA-ERW-08).
- Leere Sicherungen werden ausgelassen. Ein frisch angemeldetes Gerät oder versehentlich gelöschte Daten verdrängen so nicht nach und nach die guten Sicherungen.
- Kostenlos im bestehenden Tarif. Ein Backup mit einigen Tausend Buchungen ist wenige hundert Kilobyte groß, 30 davon passen leicht.

## Alternativen

- **Sicherungen von Supabase (Pro-Tarif):** kostet etwa 25 $ im Monat und stellt nur die ganze Datenbank wieder her, nicht ein einzelnes Konto in der App.
- **Zusätzlich auf dem Gerät:** schützt auch, wenn der Server ausfällt. iOS kann diesen Speicher aber leeren, und es macht die App komplizierter. Bewusst nicht umgesetzt.
- **Geplante Sicherung auf dem Server (Cron):** bräuchte einen Dienst mit Zugriff auf alle Konten. Das widerspricht dem Grundsatz, dass nur der Nutzer selbst seine Daten liest.

## Folgen

- Schützt vor Versehen und Fehlern beim Abgleich, nicht vor einem Ausfall von Supabase. Dafür bleibt der Datei-Export.
- Die Migration muss im Supabase-Projekt eingespielt sein, sonst schlägt das Sichern still fehl; der Abgleich läuft trotzdem.
- Konto löschen (M6-08) entfernt die Sicherungen mit (`on delete cascade`).
