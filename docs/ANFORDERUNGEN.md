# Zeltzeit – Anforderungskatalog

> Ergänzt [KONZEPT.md](KONZEPT.md). Begriffe, Datenmodell und Rechenregeln sind dort definiert.
> Status: v1.0 – Planung abgeschlossen · Stand: 16.12.2026

## 0. Konventionen

**IDs:** `FA-<Bereich>-<Nr>` für funktionale und `NFA-<Bereich>-<Nr>` für nicht-funktionale Anforderungen. IDs werden nie neu vergeben, entfallene Anforderungen werden als _gestrichen_ markiert.

**Priorität (MoSCoW):**

| Kürzel       | Bedeutung                                       | Zieltermin  |
| ------------ | ----------------------------------------------- | ----------- |
| **M** – Muss | Ohne sie ist Release 1.0 nicht sinnvoll nutzbar | Release 1.0 |
| **S** – Soll | Wichtig, darf aber nach 1.0 kommen              | 1.x         |
| **K** – Kann | Nice to have                                    | später      |

**Abnahme:** Jede Muss-Anforderung hat ein prüfbares Kriterium. Wo möglich wird es als automatisierter Test umgesetzt: Unit-Test für Rechenlogik, End-to-End-Test für Abläufe.

---

## 1. Randbedingungen

| ID    | Randbedingung                                                                                                                                                  |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RB-01 | Konten mit Google oder E-Mail und Daten auf dem Server (Supabase, EU, ADR 0011). Die Google-Anmeldung steht jedem offen; genutzt wird die App von einem kleinen Kreis Bekannter. Feste lassen sich im Team teilen (ADR 0014). |
| RB-02 | Daten liegen auf dem Server und lokal als Zwischenspeicher; Eintragen geht offline und wird abgeglichen (ADR 0011)                                             |
| RB-03 | Echte Verdienstdaten gelangen nie ins Git-Repository (auch nicht verschleiert). Testdaten sind fiktiv.                                                         |
| RB-04 | Laufende Kosten: 0 € (GitHub Pages und kostenloser Supabase-Tarif)                                                                                             |
| RB-05 | Umsetzung als Progressive Web App, Technik siehe Konzept, Abschnitt 8                                                                                          |
| RB-06 | Sprache der Oberfläche: Deutsch, Anrede „du“                                                                                                                   |

---

## 2. Funktionale Anforderungen

### 2.1 Feste (FEST)

| ID         | Anforderung                                                                                                                                                                       | Prio | Abnahmekriterium                                                                                    |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | --------------------------------------------------------------------------------------------------- |
| FA-FEST-01 | Fest anlegen mit Name und Art (Pflicht), Ort, Veranstalter, Vergütungsmodell und Notiz (optional). Kein Stundensatz: Lohn wird immer als Tages- oder Mehrtagesbetrag eingetragen. |  M   | Fest mit nur Name und Art speicherbar; Standard-Vergütung ist „Endbetrag (Provision und Trinkgeld)“ |
| FA-FEST-02 | Fest bearbeiten                                                                                                                                                                   |  M   | Alle Felder änderbar; Kennzahlen aktualisieren sich sofort                                          |
| FA-FEST-03 | Fest löschen inklusive aller Schichten und Buchungen                                                                                                                              |  M   | Bestätigungsdialog nennt Anzahl der betroffenen Tage und Buchungen                                  |
| FA-FEST-04 | Status-Lebenszyklus LÄUFT → (NACHZAHLUNG_OFFEN) → ABGESCHLOSSEN                                                                                                                   |  M   | Übergänge wie im Konzept, Abschnitt 4                                                               |
| FA-FEST-05 | „Fest beenden“ mit optionaler Frage „Kommt noch eine Nachzahlung?“                                                                                                                |  M   | „Nein“ setzt das Fest direkt auf ABGESCHLOSSEN                                                      |
| FA-FEST-06 | Nach Eintragen einer Nachzahlung wird „Fest abschließen“ vorgeschlagen                                                                                                            |  S   | Hinweis mit einer Aktion, kein automatischer Wechsel                                                |
| FA-FEST-07 | Vorschlag „Fest beenden“, wenn der letzte Eintrag eines laufenden Festes > 3 Tage zurückliegt                                                                                     |  S   | Hinweis auf „Heute“ mit „Fest beenden“ und „Läuft noch“ (Regel 21)                                                                      |
| FA-FEST-08 | Abgeschlossenes Fest wieder öffnen                                                                                                                                                |  S   | Status zurück auf LÄUFT bzw. NACHZAHLUNG_OFFEN                                                      |
| FA-FEST-09 | Mehrere Feste gleichzeitig mit Status LÄUFT                                                                                                                                       |  M   | „Heute“ zeigt das Fest mit dem jüngsten Eintrag; Wechsel mit einem Tap                              |
| FA-FEST-10 | Gleicher Festname in verschiedenen Jahren ist erlaubt                                                                                                                             |  M   | „Kellerfest“ 2025 und 2026 sind getrennte Feste                                                     |
| FA-FEST-11 | Schichten eines Festes dürfen Lücken haben (z. B. zwei Wochenenden)                                                                                                               |  M   | Kennzahlen zählen nur erfasste Tage                                                                 |
| FA-FEST-12 | Neues Fest als Kopie eines früheren anlegen („wie letztes Jahr“), ohne Schichten und Buchungen                                                                                    |  K   | Formular ausgefüllt, Jahreszahl im Namen neu (Regel 23)                                                                     |
| FA-FEST-13 | Suche in der Fest-Liste nach Name, Ort, Veranstalter und Jahr (nicht Notiz); Groß- und Kleinschreibung egal, Umlaute und ß wie ihre Umschreibung, alle Wörter müssen passen. Gilt zusammen mit dem Filter „Nachzahlung offen“. | S | Suchtext in der Adresse (`?q=`); bei aktiver Suche keine Jahressumme; Treffer über Ort oder Veranstalter zeigen diesen in der Zeile; sobald etwas eingegeben ist, leert ein Kreuz rechts im Feld (oder Escape) die Suche |

### 2.2 Schichten (SCH)

| ID        | Anforderung                                                                           | Prio | Abnahmekriterium                                                                 |
| --------- | ------------------------------------------------------------------------------------- | :--: | -------------------------------------------------------------------------------- |
| FA-SCH-01 | Eine Schicht entsteht automatisch mit der ersten Buchung für ein Datum                |  M   | Kein separater Schritt „Schicht anlegen“ nötig                                   |
| FA-SCH-02 | Pro Fest und Datum höchstens eine Schicht; mehrere Buchungen pro Schicht möglich      |  M   | Zweiter Eintrag am selben Tag wird derselben Schicht zugeordnet                  |
| FA-SCH-03 | Datum frei wählbar, Standard ist heute                                                |  M   | Nachtragen vergangener Tage möglich                                              |
| FA-SCH-04 | Optionale Uhrzeiten von/bis, auch über Mitternacht                                    |  M   | 18:00–01:30 ergibt 7,5 h; die Schicht gehört zum Datum des Beginns               |
| FA-SCH-05 | „Heute“ endet nicht um Mitternacht: Bis 06:00 Uhr schlägt die App den Vortag vor      |  M   | Eintrag um 01:15 wird standardmäßig dem Vortag zugeordnet                        |
| FA-SCH-06 | Optionale Rolle (Bedienung, Abräumer, Schänke, Sonstiges) und Freitext zur Schichtart |  S   | Rolle in Fest-Detail sichtbar                                                    |
| FA-SCH-07 | Status GEARBEITET / AUSGEFALLEN                                                       |  M   | Ausgefallene Tage zählen nicht als Arbeitstag                                    |
| FA-SCH-08 | Schicht bearbeiten und löschen                                                        |  M   | Löschen entfernt zugehörige Einzelbuchungen; Sammelbuchungen werden neu verteilt |

### 2.3 Buchungen (BUC)

| ID        | Anforderung                                                                                                                                                 | Prio | Abnahmekriterium                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | --------------------------------------------------------------------------- |
| FA-BUC-01 | Schnelleingabe: ein Betrag pro Tag, Kategorie automatisch aus dem Vergütungsmodell; Standard ist der Tagesverdienst (Endbetrag aus Provision und Trinkgeld) |  M   | Vom Start bis Speichern ≤ 3 Taps plus Zifferneingabe                        |
| FA-BUC-02 | Zusätzliche Posten zu einer Schicht mit wählbarer Kategorie (Trinkgeld erhalten/abgegeben, Besteckgeld, Strafe …)                                           |  M   | Kategorien gemäß Konzept, Abschnitt 4                                       |
| FA-BUC-03 | Buchungen auf Fest-Ebene (Nachzahlung, Bonus, Unterkunft, einbehaltene Steuer …)                                                                            |  M   | Erscheinen getrennt von den Tagen                                           |
| FA-BUC-04 | Sammelbuchung über mehrere Schichten mit gleichmäßiger oder manueller Verteilung                                                                            |  M   | Verteilung sichtbar; manuelle Anteile müssen den Gesamtbetrag exakt ergeben |
| FA-BUC-05 | Status BESTÄTIGT / GESCHÄTZT / THEORETISCH                                                                                                                  |  M   | Darstellung gemäß NFA-DES-08; Rechenwirkung gemäß Konzept, Abschnitt 5      |
| FA-BUC-06 | Optionale Notiz pro Buchung                                                                                                                                 |  M   | Notiz in der Detailansicht sichtbar                                         |
| FA-BUC-07 | Buchung bearbeiten                                                                                                                                          |  M   | Alle Felder änderbar                                                        |
| FA-BUC-08 | Buchung löschen mit „Rückgängig“ (ohne Bestätigungsdialog; Ausnahme Sammelbuchung in FA-BUC-14)                                                                                                  |  M   | Rückgängig 5 s lang möglich                                                 |
| FA-BUC-09 | Betragseingabe: Dezimalkomma, max. 2 Nachkommastellen, nur positive Werte, max. 99.999,99 €                                                                 |  M   | Ungültige Eingaben nicht speicherbar, mit verständlicher Meldung            |
| FA-BUC-10 | Lohn wahlweise als Gesamtbetrag oder als Stunden × Stundenlohn eintragen, nur bei „Stundenlohn und Trinkgeld“ und „Provision und Lohn“; beide Felder in beliebiger Reihenfolge, Betrag wird sofort ausgerechnet (Regel 17). Der Stundenlohn wird je Fest gemerkt und vorgeschlagen; Stunden und Stundenlohn bleiben an der Buchung gespeichert und sind beim Bearbeiten wieder änderbar | S | „6,5“ h × 13,50 € ergibt 87,75 €; Feste mit Stundenlohn starten in diesem Modus; bei Endbetrag und Pauschale gibt es nur das Betragsfeld; Bearbeiten zeigt Stunden und Stundenlohn der Buchung |
| FA-BUC-11 | Plausibilitätshinweis (nicht blockierend) bei ungewöhnlichen Beträgen, z. B. > 3× bisheriger Tagesschnitt oder gleicher Betrag zweimal am selben Tag        |  S   | Hinweis vor dem Speichern, „Trotzdem speichern“ möglich (Regel 22)                     |
| FA-BUC-12 | Eigene Kategorien anlegen                                                                                                                                   |  K   | Eigene Kategorie in Auswertungen getrennt ausgewiesen                       |
| FA-BUC-13 | Beim Eintragen einer Einnahme für einen Tag optional Beginn und Ende unter „Mehr Angaben“, bei jeder Vergütung; die Zeiten gehören zur Schicht (FA-SCH-04) | S | Vorhandene Zeiten des gewählten Tages sind vorausgefüllt; geändert überschreiben sie die Schicht, beide leer löschen sie; nicht bei mehreren Tagen, Fest-Posten und Ausgaben |
| FA-BUC-14 | Buchung direkt im Fest-Detail löschen: Zeile mit dem Finger nach links schieben, dann „Löschen“ antippen. Gilt für jede einzelne Buchung (auch Abzüge und Fest-Posten), nicht für die Summenzeile eines Tages. Abkürzung für Touch; ohne Touch bleibt der Weg über das Bearbeiten | S | Der rote Knopf mit Papierkorb fährt mit der Zeile herein, zu weites Ziehen federt nach. Ganz durchziehen löscht nicht; danach „Rückgängig“ wie FA-BUC-08. Eine Sammelbuchung fragt vorher nach, weil sie an allen ihren Tagen verschwindet. Ein Hinweis unter der Tagesliste erklärt die Geste, bis sie auf dem Gerät einmal benutzt wurde |

### 2.4 Abrechnung: Einbehalt, Steuer, Nachzahlung (ABR)

Fachlicher Hintergrund: Der Veranstalter behält einen Teil der Provision ein. Davon wird die Steuer bezahlt, der Rest wird als Nachzahlung ausgezahlt. Vom Einbehalt bekommt die Bedienung nichts mit; erfasst wird nur, was tatsächlich ausgezahlt wurde.

| ID            | Anforderung                                                                                                                                                     | Prio | Abnahmekriterium                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | ----------------------------------------------------------------- |
| FA-ABR-01     | Nachzahlung auf Fest-Ebene erfassen                                                                                                                             |  M   | Kategorie „Nachzahlung“, zählt als Einnahme                       |
| FA-ABR-02     | Einbehaltene Steuer optional als Info-Posten auf Fest-Ebene erfassen                                                                                            |  S   | Wird angezeigt, ändert aber weder Brutto noch Netto (Testfall T7) |
| ~~FA-ABR-03~~ | _gestrichen:_ Den Einbehalt bekommt die Bedienung nicht mit, er wird nicht erfasst.                                                                             |  –   | –                                                                 |
| FA-ABR-04     | Übersicht aller Feste mit Status NACHZAHLUNG_OFFEN                                                                                                              |  M   | Filter in der Fest-Liste, Anzahl auf „Heute“                      |
| FA-ABR-05     | _zurückgestellt:_ Soll/Ist-Vergleich bei Stundenlohn. Die Rechenregel liegt getestet im Core, wird aber nicht angezeigt, solange kein Stundensatz erfasst wird. |  K   | –                                                                 |

### 2.5 Auswertung (AUS)

| ID        | Anforderung                                                                               | Prio | Abnahmekriterium                                      |
| --------- | ----------------------------------------------------------------------------------------- | :--: | ----------------------------------------------------- |
| FA-AUS-01 | Fest-Kennzahlen: Brutto, Abzüge, Netto, Arbeitstage, Ø Brutto/Tag (Standard), Ø Netto/Tag |  M   | Werte entsprechen den Testfällen in Konzept, Anhang A |
| FA-AUS-02 | Ø pro Stunde, nur wenn für alle gearbeiteten Schichten Zeiten vorliegen                   |  S   | Sonst Hinweis „Uhrzeiten unvollständig“               |
| FA-AUS-03 | Jahresübersicht: alle Feste mit Brutto, Netto, Ø/Tag, sortierbar; Jahressumme             |  M   | Jahressumme = Σ Netto der Feste                       |
| FA-AUS-04 | Gesamtübersicht über alle Jahre                                                           |  M   | Summe pro Jahr und gesamt                             |
| FA-AUS-05 | Summen mit geschätzten Anteilen sind gekennzeichnet                                       |  M   | Kennzeichnung „enthält Schätzungen“                   |
| FA-AUS-06 | Vergleich mit dem Vorjahr: Jahressumme und gleichnamige Feste                             |  S   | „Kellerfest 2026 vs. 2025“ mit Differenz des Ø Brutto/Tag (Regel 18); Jahr gegen Vorjahr, laufendes Jahr bis heute (Regel 19) |
| FA-AUS-07 | Ranking der Feste nach Ø/Tag bzw. Ø/Stunde                                                |  S   | Umschalter Ø/Tag, Netto, Ø/Stunde (nur mit Uhrzeiten); Feste ohne Wert am Ende |
| FA-AUS-08 | Aufschlüsselung nach Kategorien pro Jahr (z. B. Trinkgeld abgegeben gesamt)               |  S   | Summe pro Kategorie, Einnahmen = Brutto, Ausgaben = Abzüge (Regel 20) |
| FA-AUS-09 | Verlauf als Diagramm (Monat/Jahr)                                                         |  K   | —                                                     |
| FA-AUS-10 | Jahresbericht als Grundlage für die Steuererklärung (PDF/CSV)                             |  K   | Keine Steuerberatung, nur Aufbereitung                |

### 2.5a Startseite mit Dashboard (DSH)

Konzept, Abschnitt 6a „Startseite mit Dashboard“; Rechenregeln 14–16. Umsetzung nach den Muss-Anforderungen (Release 1.x).

| ID         | Anforderung                                                                                                                                              | Prio | Abnahmekriterium                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | ---------------------------------------------------------------------- |
| FA-DSH-01  | Startseite zeigt unter dem laufenden Fest den Abschnitt „Dein Jahr“; ohne laufendes Fest steht er oben                                                   |  S   | „Einnahme“ und „Ausgabe“ bleiben bei laufendem Fest ohne Scrollen erreichbar |
| FA-DSH-02  | Jahr bisher: Netto groß, Anzahl Feste, Arbeitstage, Ø Netto/Tag; Kennzeichnung bei Schätzungen                                                           |  S   | Werte = Jahresübersicht (FA-AUS-03)                                    |
| FA-DSH-03  | Vergleich zum Vorjahr bis zum heutigen Kalendertag in € und % (Regel 15)                                                                                 |  S   | Prozent nur bei Vorjahr > 0; im ersten Jahr kein Block                 |
| FA-DSH-04  | Offene Nachzahlungen mit Namen, antippbar                                                                                                                |  S   | Gleiche Feste wie Filter „Nachzahlung offen“                           |
| FA-DSH-05  | Monatsverlauf als Balkendiagramm, Vorjahr zum Vergleich (Regel 14)                                                                                       |  K   | Werte zusätzlich als Text bzw. für Screenreader lesbar (NFA-BAR-03)    |
| FA-DSH-06  | Bestes Fest des Jahres nach Ø Brutto/Tag                                                                                                                 |  S   | Bei Gleichstand das frühere Fest                                       |
| FA-DSH-07  | Bester Tag (höchste Tageseinnahmen) mit Datum und Fest                                                                                                   |  S   | Theoretische Beträge zählen nicht                                      |
| FA-DSH-08  | Ø pro Wochentag (Regel 16)                                                                                                                               |  K   | Nur Wochentage mit mindestens einem Arbeitstag                         |
| FA-DSH-09  | Abzüge nach Kategorie und einbehaltene Steuer (Info) im Jahr                                                                                             |  K   | Summe = Abzüge der Jahresübersicht                                     |
| FA-DSH-10  | Gesamt-Netto über alle Jahre                                                                                                                             |  S   | = FA-AUS-04                                                            |
| FA-DSH-11  | Jeder Block führt zur passenden Detailansicht                                                                                                            |  S   | E2E-Navigation je Block                                                |
| FA-DSH-12  | Blöcke ohne aussagekräftige Daten werden ausgeblendet                                                                                                    |  S   | Leere App zeigt nur den leeren Zustand                                 |
| FA-DSH-13  | Feste des Jahres mit Netto, nach erstem Tag sortiert, antippbar; Monatsbalken nach diesen Festen aufgeteilt; Tipp auf einen Balken hebt sein Fest hervor |  S   | Summe der Feste = Netto des Jahres (Regel 11)                          |
| NFA-DSH-01 | Dashboard lädt bei 10 Jahren Daten in ≤ 200 ms (wie NFA-PER-03); Diagramme ohne zusätzliche Bibliothek oder mit einer kleinen (Bundle-Budget NFA-PER-04) |  S   | Lasttest                                                               |

### 2.5b Konto und Abgleich (KON, SYN)

ADR 0011. Umsetzung in Meilenstein M6, vor Release 1.0.

| ID         | Anforderung                                                                                                    | Prio | Abnahmekriterium                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------- | :--: | -------------------------------------------------------------------- |
| FA-KON-01  | Anmelden mit Google-Konto oder mit E-Mail und Passwort                                                         |  M   | Ohne Anmeldung nur die Anmeldeseite                                  |
| FA-KON-02  | Angemeldet bleiben, auch nach Neustart und offline                                                             |  M   | Kein erneutes Anmelden bei jedem Öffnen; offline öffnet die App sofort mit dem letzten Stand, auch wenn die Sitzung abgelaufen ist |
| FA-KON-03  | Abmelden; liegen noch nicht hochgeladene Änderungen vor, fragt die App nach                                    |  M   | Keine Änderung geht durch Abmelden verloren                          |
| FA-KON-04  | Jeder sieht nur eigene Daten und die Team-Feste, in denen er Mitglied ist (ADR 0014)                          |  M   | Row-Level-Security-Tests: fremde Zeilen weder lesbar noch änderbar, außer über Mitgliedschaft |
| FA-KON-05  | Neue Konten nur, solange die Registrierung in Supabase offen ist; die Google-Anmeldung ist für jeden offen (Stand 16.12.2026) |  M   | Bei geschlossener Registrierung kein „Registrieren“, neues Konto wird abgewiesen |
| FA-KON-08  | Passwort vergessen: Link per E-Mail, neues Passwort setzen                                                     |  M   | Ablauf mit lokaler Supabase im E2E-Test                              |
| FA-KON-09  | Registrieren mit E-Mail und Passwort, mit Bestätigung per E-Mail                                               |  S   | Nur sichtbar bei offener Registrierung und mit eigenem E-Mail-Dienst; sonst Hinweis auf Google |
| FA-KON-10  | Lehnt der Server die Sitzung ab (widerrufen, abgemeldet), zeigt die App die Anmeldeseite und öffnet offline nicht mehr | M | Anmeldeseite nennt wartende Änderungen; hochgeladen nur nach Anmeldung mit demselben Konto |
| FA-KON-06  | Daten dieses Geräts aus der Zeit vor den Konten bei der ersten Anmeldung ins Konto übernehmen                   |  M   | Rückfrage mit Anzahl Feste/Buchungen; danach auf dem Server          |
| FA-KON-07  | Konto und alle Daten löschen                                                                                   |  M   | Eingabe von „LÖSCHEN“; danach nichts mehr auf Server und diesem Gerät, Anmeldung nicht mehr möglich; ohne Netz Hinweis statt Löschen. Pflicht, bevor andere Nutzer zugelassen werden |
| FA-SYN-01  | Änderungen erscheinen auf anderen Geräten desselben Kontos                                                     |  M   | Nach spätestens einem Abgleich (Start, Netz zurück, alle paar Minuten) |
| FA-SYN-02  | Offline eintragen, bearbeiten, löschen; automatisch hochladen, sobald Netz da ist                              |  M   | E2E: offline eintragen → online → auf zweitem Gerät sichtbar          |
| FA-SYN-03  | Abgleich-Status sichtbar: aktuell, „x Änderungen warten“, Fehler                                               |  M   | Anzeige in der Kopfzeile bzw. den Einstellungen                      |
| FA-SYN-04  | Konflikte: höhere Revision gewinnt, bei Gleichstand die spätere Änderung; unterlegene Fassung wird protokolliert |  M   | Unit-Tests der Konfliktregel                                         |
| FA-SYN-05  | Neues Gerät: nach der Anmeldung sind alle Daten da                                                             |  M   | E2E mit leerem Browser                                               |
| NFA-SRV-01 | Server in der EU (Irland)                                                                                      |  M   | Projekteinstellung                                                   |
| NFA-SRV-02 | Betrieb im kostenlosen Tarif; täglicher Abruf verhindert die Pause bei Inaktivität                             |  M   | Geplanter GitHub-Workflow                                            |
| NFA-SRV-03 | Datenbank-Änderungen nur als versionierte Migrationen, getestet gegen eine lokale Supabase in der CI           |  M   | CI-Job „Datenbank“                                                   |
| NFA-SRV-04 | Kein geheimer Schlüssel in App, Repository oder CI-Logs; im Browser nur der öffentliche Schlüssel              |  M   | Secret-Scan in der CI                                                |

### 2.5c Team-Feste (TEAM)

ADR 0014, KONZEPT.md Abschnitt 4 und Regel 24. Ein Team arbeitet in einen Geldbeutel und teilt die Kasse; das Fest wird geteilt, die Kasse einmal eingetragen. Umsetzung in Meilenstein M7, nach Release 1.0.

| ID         | Anforderung                                                                                                                                                       | Prio | Abnahmekriterium                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | -------------------------------------------------------------------------------------------------- |
| FA-TEAM-01 | Fest teilen: Jedes Mitglied erzeugt einen Einladungslink (7 Tage gültig, mehrfach nutzbar, widerrufbar) und verschickt ihn über den Teilen-Dialog des Systems    |  S   | Abgelaufener oder widerrufener Link führt nicht zum Beitritt (RLS- und E2E-Test)                   |
| FA-TEAM-02 | Beitreten über den Link; dafür sind Netz und Anmeldung nötig                                                                                                       |  S   | Nach dem Beitritt sind Fest, Tage und Teambuchungen da; ohne Netz klare Meldung                    |
| FA-TEAM-03 | Mitglieder sehen voneinander nur einen selbst gewählten Anzeigenamen, nie die E-Mail-Adresse                                                                      |  S   | RLS-Test: keine fremde E-Mail-Adresse abrufbar                                                     |
| FA-TEAM-04 | Alle Mitglieder sind gleichberechtigt: eintragen, ändern, löschen, Fest bearbeiten und beenden, einladen, Mitglieder entfernen; nur der Ersteller löscht das Fest für alle |  S   | RLS-Tests je Recht                                                                                 |
| FA-TEAM-05 | Beim Eintragen wählen: für alle (Teambuchung) oder für ein bestimmtes Mitglied (Einzelbuchung); Vorgabe nach Kategorie (KONZEPT 4); Nachzahlung immer Einzelbuchung |  S   | Vorgabe je Kategorie im Unit-Test; Umschalten im E2E-Test                                          |
| FA-TEAM-06 | Anwesenheit je Tag: Vorgabe alle Mitglieder; jedes Mitglied kann sich und andere für einen Tag aus- und eintragen                                                 |  S   | Teambuchung zählt nur für Anwesende (Regel 24, Abnahmetest T13)                                    |
| FA-TEAM-07 | Teambuchung über mehrere Tage: Verteilung nach Regel 8, Anwesenheit pro Tag                                                                                         |  S   | Abnahmetest T14                                                                                    |
| FA-TEAM-08 | Einzelbuchungen sehen nur das begünstigte Mitglied und wer sie eingetragen hat                                                                                     |  S   | RLS-Test: weitere Mitglieder können sie weder lesen noch ändern                                    |
| FA-TEAM-09 | Fest-Detail, Dashboard und Auswertung zeigen nur die eigenen Zahlen (Regel 24); keine Team-Summe, keine Zahlen anderer; je Tag sichtbar, wer da war                |  S   | Abnahmetests T13–T15; Summe der Feste = eigenes Netto (Regel 11)                                   |
| FA-TEAM-10 | Hinweis auf Dubletten: beim Eintragen, wenn es für den Tag schon eine Teambuchung derselben Kategorie gibt; nach dem Abgleich am Fest; nie automatisch zusammenführen |  S   | Unit-Test der Regel 24 (Hinweis Dublette); E2E mit zwei Konten offline                             |
| FA-TEAM-11 | Status „läuft“/„abgeschlossen“ gilt für alle; „Nachzahlung offen“ ist ein persönlicher Merker; der Filter „Nachzahlung offen“ zeigt den eigenen Stand             |  S   | Use-Case-Test: Merker eines Mitglieds ändert die Liste der anderen nicht                           |
| FA-TEAM-12 | Ein bestehendes Fest nachträglich teilen; bisherige Buchungen werden nach der Vorgabe zu Team- oder Einzelbuchungen, anwesend ist zunächst nur, wer teilt; Vorschau vorher |  S   | Use-Case-Test: eigenes Netto vor und nach dem Teilen gleich                                        |
| FA-TEAM-13 | Beitreten mit eigenem Fest: eigenes Fest auswählen, Einzelbuchungen übernehmen, Kassenbuchungen verwerfen, eigenes Fest weich löschen; Vorschau vorher            |  S   | Use-Case-Test mit Vorschau und Ergebnis                                                            |
| FA-TEAM-14 | Austreten (mit Rückfrage) oder entfernt werden: private Kopie mit eigenen Tagen, Anteilen und Einzelbuchungen bis dahin; spätere Änderungen erreichen sie nicht   |  S   | Eigenes Netto der Kopie = eigenes Netto im Team-Fest vor dem Austreten                             |
| FA-TEAM-15 | Protokoll je Team-Fest: wer hat wann Buchungen, Anwesenheit, Fest-Daten oder Mitgliedschaft angelegt, geändert, gelöscht; bei Beträgen alt und neu; nur anhängen, auf dem Server | S | RLS-Test: niemand kann Einträge ändern oder löschen; Einträge zu Einzelbuchungen nur für Begünstigten und Ersteller |
| FA-TEAM-16 | Eintragen, Ändern und Anwesenheit in Team-Festen gehen offline und werden abgeglichen; „eingetragen von“ an jeder Buchung                                            |  S   | E2E mit zwei Konten: offline eintragen → online → beim anderen Mitglied sichtbar                   |

### 2.6 Datenhaltung (DAT)

| ID        | Anforderung                                                                                                                                                                                                                                           | Prio | Abnahmekriterium                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: | -------------------------------------------------------------------------------------------------- |
| FA-DAT-01 | Vollständiges Backup als JSON-Datei inklusive Schema-Version                                                                                                                                                                                          |  M   | Roundtrip-Test: Export → Import ergibt identische Daten                                            |
| FA-DAT-02 | Backup wiederherstellen: Datei wird vollständig validiert, ersetzt nach Bestätigung alle Daten und wird atomar übernommen                                                                                                                             |  M   | Fehlerhafte Datei ändert nichts und liefert eine verständliche Meldung                             |
| FA-DAT-03 | Ältere Backup-Versionen werden beim Import migriert                                                                                                                                                                                                   |  M   | Test pro Schema-Version                                                                            |
| FA-DAT-04 | CSV-Export, eine Zeile pro Buchung, Excel-tauglich (Semikolon, Dezimalkomma, UTF-8 mit BOM)                                                                                                                                                           |  M   | Datei öffnet sich in Excel und Numbers korrekt                                                     |
| FA-DAT-05 | Backup über den Teilen-Dialog des Systems weitergeben (z. B. an iCloud Drive, Google Drive, Mail)                                                                                                                                                     |  S   | Auf iOS und Android funktionsfähig                                                                 |
| FA-DAT-06 | Automatische Sicherung: einmal am Tag nach dem Abgleich ein vollständiges Backup im Konto, die letzten 30 bleiben; wiederherstellen in den Einstellungen (ADR 0013). Ersetzt die frühere Backup-Erinnerung | M | Sicherung entsteht ohne Zutun; Wiederherstellen ersetzt die Daten auf allen Geräten |
| FA-DAT-07 | Alle Daten löschen                                                                                                                                                                                                                                    |  M   | Doppelte Bestätigung (Eingabe von „LÖSCHEN“)                                                       |
| FA-DAT-08 | Bestandsdaten 2025/2026 werden lokal als Datei aufbereitet und eingespielt                                                                                                                                                                            |  M   | Datei liegt nur lokal in `private/`, nie im Repository                                             |
| FA-DAT-09 | Daten importieren: einfaches Format ohne technische Felder (z. B. von einer KI aus Notizen erzeugt), wird **hinzugefügt**; Feste mit gleichem Namen und erstem Tag werden übersprungen; Fehler mit Fundstelle; Format dokumentiert in IMPORTFORMAT.md |  M   | Vorschau vor dem Import; ungültige Datei ändert nichts; zweimal importieren legt nichts doppelt an |

### 2.7 App-Rahmen (APP)

| ID        | Anforderung                                                                                                | Prio | Abnahmekriterium                                           |
| --------- | ---------------------------------------------------------------------------------------------------------- | :--: | ---------------------------------------------------------- |
| FA-APP-01 | App ist installierbar (Startbildschirm-Icon, Vollbild)                                                     |  M   | Auf iOS Safari und Android Chrome                          |
| FA-APP-02 | Update-Hinweis „Neue Version verfügbar“; neu geladen wird nur auf Bestätigung, nie mitten in einer Eingabe |  M   | Kein Datenverlust durch Updates                            |
| FA-APP-03 | Einstellungen: Standard-Vergütungsmodell, Standard-Stundensatz, Darstellung (System/Hell/Dunkel)           |  M   | Werte werden in neuen Festen vorbelegt                     |
| FA-APP-04 | Anzeige von App-Version und Datum des letzten Backups                                                      |  M   | In den Einstellungen                                       |
| FA-APP-05 | Kein Onboarding und keine Tour; der Startzustand erklärt sich selbst                                       |  M   | Leerer Zustand: ein Satz plus Button „Erstes Fest anlegen“ |
| FA-APP-06 | App-Sperre per Geräte-PIN/Biometrie                                                                        |  K   | —                                                          |
| FA-APP-07 | Im Browser schlägt die App vor, sie zu installieren: wo möglich mit einem Tipp (Installationsdialog), sonst mit kurzer Anleitung (iPhone: Teilen, Mac-Safari: Dock); wegklickbar, in den Einstellungen dauerhaft erreichbar | M | Nicht sichtbar in der installierten App; Wegklicken gilt pro Gerät |
| FA-APP-08 | Impressum und Datenschutzerklärung als eigene Seiten, verlinkt auf der Anmeldeseite und in den Einstellungen |  M   | Ohne Anmeldung und offline lesbar; CI warnt bei Platzhaltern in den Kontaktdaten; erlaubt nur für den Test im kleinen Kreis |

---

## 3. Nicht-funktionale Anforderungen

### 3.1 Benutzbarkeit (BED)

| ID         | Anforderung                                                                                                                    | Prio | Abnahmekriterium                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ | :--: | ----------------------------------------------------------- |
| NFA-BED-01 | Mobile first, einhändig bedienbar; Hauptaktionen im unteren Bildschirmdrittel                                                  |  M   | Review auf 6,1″-Gerät                                       |
| NFA-BED-02 | Tagesbetrag nach Schichtende in ≤ 10 s erfasst                                                                                 |  M   | Gemessen im E2E-Szenario                                    |
| NFA-BED-03 | Betragseingabe über die Zahlentastatur des Handys; Betragsfeld oben und beim Eintragen fokussiert, „Speichern“ kurz darunter  |  M   | `inputmode="decimal"`; Betrag bei offener Tastatur sichtbar |
| NFA-BED-04 | Keine Datenverluste durch Abbrechen: ungespeicherte Eingabe wird beim Schließen nachgefragt                                    |  M   | —                                                           |
| NFA-BED-05 | Fehlermeldungen sagen, was falsch ist und wie man es behebt                                                                    |  M   | Copy-Review                                                 |
| NFA-BED-06 | Fachsprache der Bedienungen (Provision, Nachzahlung, Abräumer) statt Buchhaltungs- oder Technikbegriffen                       |  M   | Copy-Review                                                 |
| NFA-BED-07 | Orientierung beim Wechseln: Zurück führt an die alte Scrollposition, andere Seiten beginnen oben, Filter und Suche lassen die Seite stehen; der Bereich bleibt auf seinen Unterseiten in der Navigation markiert | M | E2E-28 |
| NFA-BED-08 | Alles Antippbare zeigt sofort einen gedrückten Zustand | M | E2E-28 |
| NFA-BED-09 | Bereits besuchte Ansichten zeigen beim Öffnen sofort den letzten Stand und aktualisieren ihn dann; Formulare starten immer mit frischen Daten | M | Integrationstest |

### 3.2 Gestaltung (DES) – schlicht, kein „AI-Look“

| ID         | Anforderung                                                                                                                                                                                        | Prio |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--: |
| NFA-DES-01 | **Zahlen stehen im Vordergrund.** Beträge sind das größte Element, rechtsbündig, mit Ziffern gleicher Breite (`tabular-nums`).                                                                     |  M   |
| NFA-DES-02 | **Listen statt Kachel-Raster.** Weiße Gruppen auf grauer Fläche, ohne Schatten; Zeilen mit feinen Trennlinien. Kleine Kennzahl-Kacheln nur innerhalb einer Karte (ADR 0012). |  M   |
| NFA-DES-03 | **Farbe sparsam:** Graustufen plus genau eine Akzentfarbe für Hauptaktionen. Farbe hat immer Bedeutung, nie Dekoration. Ausnahme Diagramme: Feste dürfen in festen, auf Farbfehlsichtigkeit geprüften Farbtönen unterschieden werden (Tokens `--color-series-*`). Ausnahme Löschen: Der Knopf hinter einer nach links geschobenen Zeile ist rot, wie auf dem Handy üblich (Token `--color-danger`, FA-BUC-14). |  M   |
| NFA-DES-04 | **Verboten:** Farbverläufe, Glas-/Blur-Effekte, Glow, Neon, Emojis als Icons, „Sparkle“-Symbole, Maskottchen, Stock-Illustrationen, große Hero-Bereiche.                                           |  M   |
| NFA-DES-05 | **Systemschrift** (`system-ui`), wenige Schriftgrößen, drei Schriftstärken (normal, halbfett, fett für große Titel und Summen). Keine Webfonts.                                                    |  M   |
| NFA-DES-06 | **Texte sachlich und kurz.** Keine Marketing-Floskeln („Dein smarter Begleiter“), keine Ausrufezeichen, keine Begeisterungs-Meldungen. Erfolg wird still bestätigt (kurzer Hinweis „Gespeichert“). |  M   |
| NFA-DES-07 | Einheitliches 4/8-px-Raster, Eckenradien aus den Tokens (bis 16 px für Gruppen), ein Icon-Set (dünne Linien), Icons nur, wo sie Text ersetzen oder klar ergänzen.                                 |  M   |
| NFA-DES-08 | Status sind nie nur über Farbe erkennbar: geschätzt = „≈“ vor dem Betrag, theoretisch = durchgestrichen und grau, Ausgaben = „−“ vor dem Betrag                                                    |  M   |
| NFA-DES-09 | Animationen nur funktional: Sie zeigen Rückmeldung, Zustand oder Richtung, nie Dekoration, und sind deutlich sichtbar. Gedrücktes reagiert sofort und federt ≤ 250 ms zurück; Unterseiten schieben sich über die ganze Breite herein, zurück umgekehrt, ≤ 350 ms; Bereiche blenden über und die Markierung unten wandert mit, ≤ 250 ms; Blatt ≤ 350 ms, Hinweis und Umschalter ≤ 250 ms (Schließen schneller), einzige Ausnahme ist die geänderte Summe nach dem Speichern (≤ 800 ms, wartet auf nichts). Tippen während einer Bewegung geht nicht verloren. Nur Verschieben, Größe, Deckkraft und bei der Summe die Farbe. Bei `prefers-reduced-motion` kein Verschieben, sanftes Einblenden bleibt. Beim Wischen vom linken Rand hängt die Seite am Finger und lässt sich zurücklegen; wo der Browser das nicht kann, bleibt die Geste des Geräts ohne eigene Bewegung. Eine Buchung, die nach links geschoben wird, hängt ebenso am Finger und rastet ≤ 350 ms ein; gelöscht gleitet sie hinaus und die Lücke schließt sich, ≤ 350 ms (FA-BUC-14) | M |
| NFA-DES-10 | Hell- und Dunkelmodus gleichwertig gestaltet; Standard folgt dem System                                                                                                                            |  M   |
| NFA-DES-11 | Design-Tokens (Farben, Abstände, Schriftgrößen) zentral definiert; keine Einzelwerte im Code                                                                                                       |  M   |

### 3.3 Zuverlässigkeit und Datenintegrität (ZUV)

| ID         | Anforderung                                                                                                   | Prio | Abnahmekriterium                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------- | :--: | --------------------------------------------------------------------------- |
| NFA-ZUV-01 | Geldbeträge ausschließlich als ganze Cent (Integer)                                                           |  M   | Kein `number` mit Nachkommastellen in Domäne und Speicher (Typ-/Lint-Regel) |
| NFA-ZUV-02 | Jede Speicheroperation ist atomar (Datenbank-Transaktion)                                                     |  M   | Abbruch mitten im Speichern hinterlässt keinen Teilzustand                  |
| NFA-ZUV-03 | Persistenter Speicher wird angefordert (`navigator.storage.persist()`); bei Ablehnung wird darauf hingewiesen |  M   | Status in den Einstellungen sichtbar                                        |
| NFA-ZUV-04 | Datenbank-Schema ist versioniert, Migrationen sind getestet und nie destruktiv                                |  M   | Migrationstest von jeder Version auf die aktuelle                           |
| NFA-ZUV-05 | Kennzahlen werden immer aus den Buchungen berechnet, nie als Summe gespeichert                                |  M   | Keine gespeicherten Aggregatfelder                                          |
| NFA-ZUV-06 | Ein unerwarteter Fehler führt nie zu Datenverlust; die App zeigt eine Fehlerseite mit „Backup exportieren“    |  M   | Error Boundary mit Export                                                   |

### 3.4 Performance (PER)

| ID         | Anforderung                                                                         | Prio | Abnahmekriterium               |
| ---------- | ----------------------------------------------------------------------------------- | :--: | ------------------------------ |
| NFA-PER-01 | Start der installierten App bis bedienbar ≤ 1,5 s auf einem Mittelklasse-Smartphone |  M   | Lighthouse/Messung             |
| NFA-PER-02 | Speichern einer Buchung ≤ 100 ms                                                    |  M   | —                              |
| NFA-PER-03 | Auswertungen bei 10 Jahren Daten (≈ 300 Feste, 5.000 Buchungen) ≤ 200 ms            |  M   | Lasttest mit generierten Daten |
| NFA-PER-04 | Initiales JavaScript ≤ 230 KB (gzip); angehoben von 200 KB, weil mit Konten die Supabase-Anmeldung dazukam und der Service Worker die App nur beim ersten Öffnen und nach Updates lädt |  S   | Prüfung in der CI (`npm run size`) |

### 3.5 Sicherheit und Datenschutz (SIC)

| ID         | Anforderung                                                                          | Prio | Abnahmekriterium                   |
| ---------- | ------------------------------------------------------------------------------------ | :--: | ---------------------------------- |
| NFA-SIC-01 | Netzwerkanfragen nur an die App selbst, die eigene Supabase-Adresse und die Google-Anmeldung |  M   | CSP erlaubt genau diese Ziele      |
| NFA-SIC-02 | Keine Analyse-, Tracking- oder Werbedienste, keine Cookies                           |  M   | Abhängigkeits-Review               |
| NFA-SIC-03 | Strikte Content Security Policy, keine Inline-Skripte                                |  M   | CSP-Header bzw. Meta-Tag           |
| NFA-SIC-04 | Hinweis beim Backup: Die Datei ist unverschlüsselt und enthält Verdienstdaten        |  M   | Text im Export-Dialog              |
| NFA-SIC-05 | Optional passwortgeschütztes Backup (AES-GCM, Web Crypto)                            |  K   | —                                  |
| NFA-SIC-06 | Abhängigkeiten minimal halten und automatisch auf Sicherheitslücken prüfen           |  M   | `npm audit` / Dependabot in der CI |

### 3.6 Barrierefreiheit (BAR)

| ID         | Anforderung                                                                      | Prio | Abnahmekriterium             |
| ---------- | -------------------------------------------------------------------------------- | :--: | ---------------------------- |
| NFA-BAR-01 | Kontraste nach WCAG 2.2 AA in Hell und Dunkel                                    |  M   | Automatisierte Prüfung (axe) |
| NFA-BAR-02 | Touch-Ziele ≥ 44 × 44 px                                                         |  M   | —                            |
| NFA-BAR-03 | Bedienbar mit VoiceOver/TalkBack; Beträge werden korrekt vorgelesen („480 Euro“) |  S   | Manueller Test               |
| NFA-BAR-04 | Layout bricht bei 200 % Systemschriftgröße nicht                                 |  M   | —                            |

### 3.7 Kompatibilität (KOM)

| ID         | Anforderung                                                            | Prio |
| ---------- | ---------------------------------------------------------------------- | :--: |
| NFA-KOM-01 | iOS Safari ≥ 17, Android Chrome (aktuelle zwei Hauptversionen)         |  M   |
| NFA-KOM-02 | Desktop: aktuelle Chrome, Firefox, Safari, Edge (für Auswertung am PC) |  S   |
| NFA-KOM-03 | Bildschirmbreite ab 320 px ohne horizontales Scrollen                  |  M   |
| NFA-KOM-04 | Nach der ersten Anmeldung offline startbar; Eintragen und Ansehen gehen offline, Abgleich folgt |  M   |

### 3.8 Wartbarkeit und Qualität (WAR)

| ID         | Anforderung                                                                                          | Prio | Abnahmekriterium             |
| ---------- | ---------------------------------------------------------------------------------------------------- | :--: | ---------------------------- |
| NFA-WAR-01 | TypeScript im Strict-Modus, kein `any`                                                               |  M   | Compiler- und Lint-Regel     |
| NFA-WAR-02 | Rechenlogik in `packages/core/src/domain/` ohne Abhängigkeit zu UI, Datenbank oder Browser           |  M   | Lint-Regel für Importgrenzen |
| NFA-WAR-03 | Testabdeckung `packages/core/src/domain/`: 100 % Zeilen und Zweige                                   |  M   | CI bricht darunter ab        |
| NFA-WAR-04 | Unit-, Integrations- und E2E-Tests nach [TESTKONZEPT.md](TESTKONZEPT.md); E2E in WebKit und Chromium |  M   | Alle Stufen laufen in der CI |
| NFA-WAR-05 | CI bei jedem Push: Lint, Typecheck, Tests, Build                                                     |  M   | GitHub Actions               |
| NFA-WAR-06 | Änderungen über Branch und Pull Request, `main` ist immer releasefähig                               |  M   | Branch-Schutz                |
| NFA-WAR-07 | Architekturentscheidungen als ADR in `docs/adr/`                                                     |  M   | —                            |
| NFA-WAR-08 | Versionierung nach SemVer, Änderungen im `CHANGELOG.md`                                              |  S   | —                            |

### 3.9 Betrieb (BET)

| ID         | Anforderung                                                                                          | Prio |
| ---------- | ---------------------------------------------------------------------------------------------------- | :--: |
| NFA-BET-01 | Auslieferung als statische Dateien über GitHub Pages, automatisches Deployment aus `main` (ADR 0004) |  M   |
| NFA-BET-02 | HTTPS erzwungen (Voraussetzung für PWA)                                                              |  M   |
| NFA-BET-03 | Neue Versionen dürfen bestehende lokale Daten nie unbrauchbar machen (siehe NFA-ZUV-04)              |  M   |

### 3.10 Erweiterbarkeit (ERW)

Ziel: mehrere Nutzer, Sync zwischen Geräten und ein Backend lassen sich später ohne Neubau und ohne Datenverlust ergänzen (ADR 0009).

| ID         | Anforderung                                                                                                                                | Prio | Abnahmekriterium                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | :--: | ------------------------------------------------------------------------- |
| NFA-ERW-01 | Schichtentrennung nach Ports und Adaptern: Oberfläche → Use Cases → Ports ← Adapter; die Oberfläche greift nie direkt auf die Datenbank zu |  M   | Lint-Regeln für Importgrenzen; Adapter nur im Composition Root verdrahtet |
| NFA-ERW-02 | Alle IDs sind UUIDv7, auf dem Gerät erzeugt; keine fortlaufenden Datenbank-IDs                                                             |  M   | Contract-Test IT-CON-05                                                   |
| NFA-ERW-03 | Jeder Datensatz hat `ownerId`, `createdAt`, `updatedAt`, `deletedAt` und `rev`                                                             |  M   | Schema-Prüfung, Contract-Tests IT-CON-01/03                               |
| NFA-ERW-04 | Löschen ist Soft Delete (`deletedAt`); endgültiges Entfernen nur über eine eigene Bereinigung                                              |  M   | Contract-Test IT-CON-02                                                   |
| NFA-ERW-05 | Repositories bieten eine Abo-Funktion für Änderungen, unabhängig von der Datenbank                                                         |  M   | Contract-Test IT-CON-04                                                   |
| NFA-ERW-06 | Jede fachliche Aktion ist ein Use Case in `@zeltzeit/core` (z. B. `addEntry`, `closeFest`)                                                 |  M   | Use-Case-Tests mit In-Memory-Adaptern                                     |
| NFA-ERW-07 | `@zeltzeit/core` ist ein eigenes Paket im Monorepo und läuft ohne Browser (auch in Node)                                                   |  M   | Unit-Tests laufen in Node ohne jsdom                                      |
| NFA-ERW-08 | Versionierte Zod-Schemas sind der einzige Datenvertrag für Datenbank, Backup und später API                                                |  M   | Backup und Datenbank validieren gegen dieselben Schemas                   |
| NFA-ERW-09 | Kategorien haben stabile technische Schlüssel; Anzeige-Texte kommen aus dem Sprachkatalog                                                  |  M   | Kein Anzeigetext in gespeicherten Daten                                   |
| NFA-ERW-10 | Alle Oberflächentexte stehen im Sprachkatalog (`de`); Zahlen, Beträge und Datum werden über `Intl` formatiert                              |  M   | Lint-Regel gegen Textliterale in JSX (Ausnahmen begründet)                |
| NFA-ERW-11 | Der aktuelle Nutzer kommt über den Port `CurrentUser`; heute ein lokaler Nutzer mit beim ersten Start erzeugter ID                         |  M   | Kein Code liest die Nutzer-ID an anderer Stelle                           |
| NFA-ERW-12 | Umgebungsabhängige Werte (Basis-Pfad, später API-Adresse, Feature-Schalter) nur über Konfiguration                                         |  S   | Keine fest eingebauten Adressen im Code                                   |
| NFA-ERW-13 | Fehler und Protokolle laufen über einen Port `Logger`                                                                                      |  S   | Heute nur lokal, austauschbar                                             |
| NFA-ERW-14 | Abfragen laufen über Indizes (`ownerId` + Jahr, `festId`), nie über das Laden aller Daten                                                  |  S   | Contract-Test IT-CON-06, Lasttest NFA-PER-03                              |
| NFA-ERW-15 | Währung ist eine Nutzer-Einstellung (heute fest EUR)                                                                                       |  K   | Formatierung nutzt die Einstellung                                        |

---

## 4. Abgrenzung (bewusst nicht vorgesehen)

- Erfassung von Umsatz, Provisionssatz und Bonabrechnung (vorbereitet im Datenmodell, nicht in der Oberfläche)
- Vorausplanung von Festen und Schichten, Kalender
- Dauerhafte Teams mit Namen (Team-Feste werden pro Fest geteilt, ADR 0014); Team-Summen und Zahlen anderer Mitglieder
- Steuerberatung oder Steuerberechnung
- Native Apps in App Store und Google Play

## 5. Offene Punkte

| ID       | Frage                                                                                                                                | Betrifft              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| ~~K-01~~ | ~~Tagesbeträge vor oder nach dem Einbehalt?~~ Geklärt: Es wird immer nur der ausgezahlte Betrag erfasst; Steuer ist ein Info-Posten. | —                     |
| ~~K-02~~ | ~~Produktname~~ Entschieden am 01.12.2026: **Zeltzeit**. Eine Markenrecherche (DPMA, EUIPO) ist vor einer breiteren Veröffentlichung sinnvoll (keine Rechtsberatung). | Konzept, Abschnitt 11 |
| K-03     | Impressum und Datenschutzerklärung: als Entwurf umgesetzt (FA-APP-08). Online zunächst mit Platzhaltern (Test im kleinen Kreis, entschieden am 27.12.2026). Offen, bevor weitere Nutzer dazukommen: Kontaktdaten eintragen, Texte prüfen lassen (keine Rechtsberatung) | M6-11                 |
| ~~K-04~~ | ~~Team-Fest: Soll eine Teambuchung ohne Tag (Fest-Ebene) für jedes Mitglied mit Arbeitstag zählen? Vorläufig ja (Regel 24 d)~~ Entschieden am 22.12.2026: ja (Regel 24 d). | FA-TEAM-09, M7 |
| ~~K-05~~ | ~~Team-Fest: Bekommen die anderen Mitglieder eine private Kopie, wenn der Ersteller das Fest für alle löscht? Vorläufig nein, Rückfrage mit Hinweis~~ Entschieden am 22.12.2026: keine Kopie, Rückfrage mit Hinweis. | FA-TEAM-04, M7 |
| ~~K-06~~ | ~~Team-Fest in Backup, automatischer Sicherung und CSV-Export: vorläufig in der Sicht des Exportierenden (Regel 24); Wiederherstellen als privates Fest~~ Entschieden am 22.12.2026: Sicht des Exportierenden, Wiederherstellen als privates Fest. | FA-DAT-01, M7 |
