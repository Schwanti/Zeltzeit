# 0007 – Keine echten Daten im Repository

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

Das Repository ist öffentlich. Die Entwicklung startet mit echten Verdienstdaten der Nutzerin bzw. des Nutzers aus 2025 und 2026. Diese dürfen nicht öffentlich werden, auch nicht in der Git-Historie.

## Entscheidung

- Echte Verdienstdaten, Festnamen und Beträge gelangen **nie** ins Repository: weder in Code, Tests, Fixtures, Dokumentation, Commit-Nachrichten noch in Issues oder Pull Requests. Auch nicht verschleiert oder kodiert.
- Echte Daten liegen nur lokal im Ordner `private/`, der in `.gitignore` steht.
- Alle Testdaten sind erfunden („Musterstadt“, „Beispielhausen“). Das gilt auch für **einzelne Beträge, Daten und Rechenbeispiele**: Sie werden frei erfunden und nie aus den Notizen der Nutzerin bzw. des Nutzers übernommen, auch nicht ohne Festnamen. Vor jedem Commit werden neue Testwerte gegen diese Regel geprüft.
- `npm run test:private` prüft echte Daten nur lokal und läuft nie in der CI.

## Begründung

Was einmal in einer öffentlichen Git-Historie war, gilt als veröffentlicht, auch wenn es später gelöscht wird. Verschleierung (z. B. Base64) schützt nicht.

## Folgen

- Vor jedem Commit wird geprüft, dass keine echten Daten enthalten sind.
- Rückfragen zu einzelnen echten Festen werden im Chat geklärt, nicht im Repository.
