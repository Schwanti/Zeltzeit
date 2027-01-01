# Änderungsprotokoll

Alle nennenswerten Änderungen an Zeltzeit. Versionen nach [SemVer](https://semver.org/lang/de/), Aufbau nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/) (ADR 0008).

## [Unveröffentlicht]

### Geändert

- „Alle Daten löschen“ sagt jetzt genau, was geschieht: Die Einträge verschwinden auf allen Geräten, Konto und Sicherungen bleiben (FA-DAT-07)
- App beim Start rund 16 KB kleiner (NFA-PER-04)
- Zurück führt an die Stelle, an der du warst; andere Bereiche beginnen oben (NFA-BED-07)
- Knöpfe, Links und Zeilen reagieren sichtbar, sobald du sie drückst (NFA-BED-08)
- Schon besuchte Ansichten sind beim Öffnen sofort da, ohne leeren Moment (NFA-BED-09)
- Die Navigation unten markiert den Bereich auch auf seinen Unterseiten (NFA-BED-07)
- Bewegung, die zeigt, was passiert: Unterseiten schieben sich über die ganze Breite herein und beim Zurück wieder hinaus, Bereiche blenden über, die Markierung unten wandert mit, Gedrücktes gibt nach, die Kategorie-Auswahl fährt von unten ein, Umschalter und Hinweise gleiten; mit „Bewegung reduzieren“ verschiebt sich nichts (NFA-DES-09)
- Zurückwischen vom linken Rand: Die Seite folgt dem Finger, die vorige liegt schon darunter (NFA-DES-09)
- Nach dem Speichern tritt die geänderte Summe kurz farbig hervor (NFA-DES-09)

### Neu

- Buchung im Fest nach links wischen und gleich dort löschen, mit „Rückgängig“; bei Sammelbuchungen mit Rückfrage. Der rote Knopf fährt mit der Zeile herein, Gelöschtes gleitet hinaus (FA-BUC-14)
- Anmeldeseite: Neue Konten entstehen vorerst nur über Google, „Neues Konto anlegen“ mit E-Mail ist ausgeblendet (FA-KON-09)
- Impressum und Datenschutzerklärung als eigene Seiten, verlinkt auf der Anmeldeseite und in den Einstellungen (FA-APP-08)
- Konto löschen in den Einstellungen: entfernt Konto, Feste, Buchungen und Sicherungen endgültig vom Server und von diesem Gerät (FA-KON-07)

## [1.0.0] – 2026-12-22

Erste stabile Version, geprüft auf echten Geräten (TESTKONZEPT.md, Abschnitt 7). Aufgeführt sind die Änderungen seit 0.9.0.

### Geändert

- Neue Gestaltung im Stil einer iPhone-App, ruhig und reduziert: graue Fläche, weiße Gruppen, große Titel, Dunkelmodus angepasst (ADR 0012)
- Eintragen: erst Einnahme oder Ausgabe wählen; unten auf „Heute“ und im Fest-Detail stehen die Knöpfe „+ Einnahme“ und „− Ausgabe“
- Eintragen: Tag über Heute | Gestern | Andere Tage, Kategorie in einer Auswahl von unten, Schätzung und Notiz unter „Mehr Angaben“
- Fest-Detail: Rechnung Brutto − Abzüge = Netto, alle Abzüge einzeln mit Herkunft und Summe
- „Heute“ ohne laufendes Fest: schmale Zeile statt großem Block, letztes Fest mit einem Tap erreichbar
- „Heute“ zeigt, wenn für den aktuellen Tag noch nichts eingetragen ist
- „Dein Jahr“ mit Balken für das Netto je Monat
- Stunden × Stundenlohn nur noch bei „Stundenlohn und Trinkgeld“ und „Provision und Lohn“; bei Endbetrag-Festen gibt es beim Eintragen nur das Betragsfeld (FA-BUC-10)
- Vergütung „Lohn“ heißt jetzt „Stundenlohn und Trinkgeld“; „Pauschale“ steht nicht mehr zur Wahl, vorhandene Feste behalten sie

### Neu

- Lohn-Buchungen aus Stunden × Stundenlohn lassen sich wieder als Stunden und Stundenlohn bearbeiten: beide Werte bleiben an der Buchung gespeichert, das Fest-Detail zeigt die Rechnung am Tag. Ältere Buchungen mit der Rechnung in der Notiz werden beim Bearbeiten übernommen (FA-BUC-10, Regel 17)
- Im Browser schlägt Zeltzeit vor, sich als App zu installieren: auf Android und am PC mit einem Tipp, auf dem iPhone und in Safari am Mac mit kurzer Anleitung; wegklickbar, in den Einstellungen unter „App installieren“ jederzeit erreichbar (FA-APP-07)
- Lohn als Stunden × Stundenlohn eintragen: beide Felder in beliebiger Reihenfolge, Betrag wird sofort ausgerechnet; der Stundenlohn wird je Fest gemerkt. Der Gesamtbetrag geht weiterhin (FA-BUC-10, Regel 17)
- Beginn und Ende der Schicht beim Eintragen unter „Mehr Angaben“, bei jeder Vergütung; vorhandene Zeiten sind vorausgefüllt (FA-BUC-13)
- Automatische Sicherung: einmal am Tag ein vollständiges Backup im Konto, die letzten 30 bleiben, wiederherstellen in den Einstellungen (ADR 0013)
- Auswertung mit Wahl „Alle | 2026 | 2025 …“: je Jahr Netto mit Vorjahresvergleich (laufendes Jahr bis heute, abgeschlossene Jahre ganz), Rangliste der Feste nach Ø/Tag, Netto oder Ø/Stunde, Einnahmen und Abzüge nach Art (FA-AUS-06, FA-AUS-07, FA-AUS-08)
- „Feste im Vergleich“: Feste mit gleichem Namen aus verschiedenen Jahren nebeneinander, mit Veränderung des Ø Brutto/Tag in Euro und Prozent (FA-AUS-06, Regel 18)
- „Dein Jahr“ führt direkt zur Auswertung dieses Jahres
- „Heute“ schlägt „Fest beenden“ vor, wenn seit mehr als 3 Tagen nichts eingetragen wurde; „Läuft noch“ blendet den Vorschlag bis zum nächsten Eintrag aus (FA-FEST-07)
- Im Fest-Detail „Neues Fest mit diesen Angaben“: Formular mit Name, Art, Vergütung, Ort und Veranstalter des früheren Festes, Jahreszahl im Namen aktuell (FA-FEST-12)
- Hinweis vor dem Speichern bei ungewöhnlichen Beträgen (mehr als das Dreifache des Schnitts) und bei gleichem Betrag am selben Tag; „Trotzdem speichern“ speichert (FA-BUC-11)

### Entfernt

- Erinnerung, selbst ein Backup zu exportieren; der Export als Datei bleibt

### Behoben

- Beträge brechen nicht mehr mitten in der Zahl oder vor dem „€“ um, auch bei 320 px Breite und fünfstelligen Summen; fehlt der Platz, rutscht eine Kachel in die nächste Reihe, große Summen werden etwas kleiner (NFA-KOM-03)
- „Ø“, „≈“ und Wochentag mit Datum („Di 28.07.“) stehen nie allein am Zeilenende
- Fest-Detail: Tage mit nur einer Einnahme stehen in einer Zeile statt Tag plus gleichem Betrag darunter; ein Tipp führt zum Betrag, von dort geht es über „Tag bearbeiten“ zu Uhrzeiten, Rolle und „ausgefallen“
- Fest-Liste zeigt den Zeitraum des Festes statt noch einmal das Jahr (FA-AUS-03)
- Der Import nimmt die Vergütung „Pauschale“ nicht mehr an, die es bei neuen Festen nicht mehr gibt; Backups behalten sie (FA-DAT-09)
- Alle Umschalter, Auswahl-Chips und Datumsfelder sind mindestens 44 px hoch, auch der Link zur Import-Anleitung (NFA-BAR-02)
- Bei 200 % Systemschrift rutscht der Wert einer Zeile in eine zweite Zeile statt die Beschriftung zu überdecken; die Navigation kürzt lange Namen (NFA-BAR-04)
- „Ø pro Wochentag“: Der stärkste Tag trägt den Zusatz „höchster Schnitt“, nicht nur die blaue Farbe (NFA-DES-08)
- „Rückgängig“ bleibt stehen, solange die Meldung den Fokus hat oder der Finger bzw. Zeiger darauf liegt
- Jahres-Überschriften in „Feste“ und „Auswertung“ werden als „2026, 321,00 €“ vorgelesen statt als eine Zahl
- Der Hinweis zu „Ausgefallen“ wird mit dem Schalter vorgelesen
- Letzte feste Maße und der Schatten im Umschalter kommen aus den Design-Tokens (NFA-DES-11)
- Ungespeicherte Eingaben beim Eintragen, im Fest-Formular und bei „Tag bearbeiten“ gehen nicht mehr ohne Rückfrage verloren, weder über „Zurück“ noch über die Navigation oder das Schließen (NFA-BED-04)
- Nach einem Fehler beim Speichern springt der Cursor in das erste fehlerhafte Feld (NFA-BED-05)
- Mit der Tab-Taste verdecken Kopfzeile, Navigation und „Einnahme | Ausgabe“ das gewählte Element nicht mehr; „Zum Inhalt“ springt an der Kopfzeile vorbei
- Statusleiste in der Farbe der Grundfläche, auch bei fest gewähltem Hell oder Dunkel
- Am Handy kein Warten auf einen möglichen Doppeltipp, Blätter scrollen nicht auf die Seite dahinter durch
- Mit Maus oder Trackpad zeigen Schaltflächen, Zeilen und Navigation beim Überfahren eine Rückmeldung
- Keine Rechtschreibprüfung im E-Mail-Feld der Anmeldung

## [0.9.0] – 2026-12-01 (Release-Kandidat für 1.0.0)

Erste vollständige Fassung. Version 1.0.0 folgt nach der Prüfung auf echten Geräten (TESTKONZEPT.md, Abschnitt 7).

### Erfassen

- Feste anlegen, bearbeiten, beenden, mit offener Nachzahlung führen, abschließen und wieder öffnen
- Schicht eintragen mit wenigen Taps: Tagesverdienst als Standard, Zahlentastatur des Handys, Arbeitstag endet um 06:00
- Beträge für mehrere Tage, gleichmäßig oder selbst verteilt
- Fest-Posten: Nachzahlung, Bonus, Unterkunft, einbehaltene Steuer (nur Info)
- Tage bearbeiten: Uhrzeiten (auch über Mitternacht), Rolle, Schichtart, ausgefallen; Tag löschen
- Buchungen bearbeiten und löschen mit „Rückgängig“

### Auswerten

- Fest-Detail mit Brutto, Abzügen, Netto, Ø pro Tag und Stunde
- Startseite mit „Dein Jahr“: Netto, Vergleich zum Vorjahr bis heute, bestes Fest, bester Tag, offene Nachzahlungen, Ø pro Wochentag, Abzüge nach Art
- Fest-Liste nach Jahren mit Filter „Nachzahlung offen“, Auswertung über alle Jahre

### Konto und Abgleich

- Anmeldung mit Google oder mit E-Mail und Passwort, Passwort vergessen
- Daten auf dem Server (Supabase, EU) mit Zugriffsschutz je Konto
- Offline eintragen; Abgleich, sobald wieder Netz da ist, auch zwischen mehreren Geräten
- Daten aus der Zeit vor den Konten einmalig ins Konto übernehmen

### Daten

- Backup exportieren und wiederherstellen, auch mit Konto
- Import aus einem einfachen Format, z. B. aus Notizen mit Hilfe einer KI
- CSV-Export für Excel und Numbers
- Backup-Erinnerung, Alle Daten löschen

### App

- Installierbar auf iPhone, Android und PC; startet offline; Updates nur auf Bestätigung
- Hell und Dunkel, Vergütung bei neuen Festen voreinstellbar
- Content Security Policy, geprüft auf Barrierefreiheit nach WCAG 2.2 AA

[Unveröffentlicht]: https://github.com/Schwanti/Zeltzeit/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Schwanti/Zeltzeit/releases/tag/v1.0.0
[0.9.0]: https://github.com/Schwanti/Zeltzeit/tree/b549d3fbd61b7d518f11338ed075f30d9f21dde7
