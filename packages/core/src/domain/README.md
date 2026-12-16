# Domäne – Code-Namen der Fachbegriffe

Verbindliche Übersetzung der Fachbegriffe aus [KONZEPT.md](../../../../docs/KONZEPT.md) in Code-Namen (ADR 0006). Oberfläche und Dokumentation bleiben deutsch, im Code gelten ausschließlich die Namen dieser Liste. Neue Begriffe werden zuerst hier ergänzt.

Gespeicherte Werte (Status, Kategorien, Arten) sind **stabile Schlüssel** in `snake_case`. Sie werden nie umbenannt, weil sie in Datenbanken und Backups stehen (NFA-ERW-09). Anzeigetexte kommen aus dem Sprachkatalog.

## Objekte

| Fachbegriff | Code-Name | Hinweis |
|---|---|---|
| Fest | `Fest` | Bewusst deutsch: „Event“ oder „Festival“ treffen es nicht. |
| Schicht | `Shift` | |
| Buchung | `Entry` | |
| Sammelbuchung | `Entry` mit `shiftIds.length > 1` | Kein eigener Typ |
| Verteilung einer Sammelbuchung | `distribution` | `'even'` \| `'manual'` |
| Einstellungen | `Settings` | |
| Besitzer eines Datensatzes | `ownerId` | ADR 0009; bei Buchungen in Team-Festen: wer sie eingetragen hat |
| Team-Fest | `Fest` mit Mitgliedern | ADR 0014; kein eigener Typ |
| Mitglied | `FestMember` | |
| Einladung | `FestInvite` | |
| Protokoll | `FestLog` | |
| Anzeigename | `displayName` | |
| Umfang einer Buchung | `scope` | `'team'` (Teambuchung) \| `'person'` (Einzelbuchung) |
| Begünstigtes Mitglied | `beneficiaryId` | bei `scope = 'person'` |
| Tage einer Teambuchung | `days` | `JJJJ-MM-TT`[] |
| Anwesenheit | Schicht des Mitglieds mit `status = 'worked'` | Kein eigener Typ |
| Nachzahlung offen (persönlich) | `awaitingBackPayment` | an `FestMember` |
| Betrag in Cent | `Cent` | Branded Type, ADR 0002 |

## Basisfelder jedes Datensatzes (ADR 0009)

`id` (UUIDv7) · `ownerId` · `createdAt` · `updatedAt` · `deletedAt` · `rev`

## Fest

| Fachbegriff | Code-Name | Gespeicherte Werte |
|---|---|---|
| Art des Festes | `kind` | `folk_festival` (Volksfest/Bierzelt), `cellar_festival` (Kellerfest), `wedding` (Hochzeit), `corporate_event` (Firmenfeier), `christmas_market` (Weihnachtsmarkt), `bar_service` (Ausschank), `other` (Sonstiges) |
| Status | `status` | `running` (läuft), `awaiting_back_payment` (Nachzahlung offen), `closed` (abgeschlossen) |
| Vergütungsmodell | `payModel` | `commission` (Endbetrag aus Provision und Trinkgeld, Standard), `hourly` (Anzeige „Stundenlohn und Trinkgeld“; Stunden × Stundenlohn), `flat` (Pauschale; nicht mehr zur Wahl, nur für vorhandene Feste), `mixed` (Anzeige „Provision und Lohn“; Stunden × Stundenlohn auf Wunsch). Ob es Stunden × Stundenlohn gibt, sagt `usesHourlyRate` |
| Stundensatz | `hourlyRate` | in `Cent`; wird beim Eintragen mit Stunden × Stundenlohn gemerkt (FA-BUC-10) |
| Ort, Veranstalter, Notiz | `location`, `organizer`, `note` | |

## Schicht

| Fachbegriff | Code-Name | Gespeicherte Werte |
|---|---|---|
| Datum | `date` | `JJJJ-MM-TT` (ADR 0005) |
| Von, Bis | `start`, `end` | `HH:MM` |
| Rolle | `role` | `server` (Bedienung), `busser` (Abräumer), `bar` (Schänke), `other` |
| Status | `status` | `worked` (gearbeitet), `cancelled` (ausgefallen) |

## Buchung

| Fachbegriff | Code-Name | Gespeicherte Werte |
|---|---|---|
| Richtung | `direction` | `income` (Einnahme), `expense` (Ausgabe), `info` (Info-Posten); ergibt sich aus der Kategorie |
| Status | `certainty` | `confirmed` (bestätigt), `estimated` (geschätzt), `hypothetical` (theoretisch) |
| Betrag | `amount` | in `Cent`, immer positiv |
| Kategorie | `category` | siehe unten |

### Kategorien

| Kategorie | Schlüssel | Richtung |
|---|---|---|
| Tagesverdienst (Endbetrag aus Provision und Trinkgeld) | `daily_earnings` | income |
| Provision (getrennt erfasst) | `commission` | income |
| Lohn | `wage` | income |
| Trinkgeld erhalten | `tip_received` | income |
| Nachzahlung | `back_payment` | income |
| Bonus | `bonus` | income |
| Sonstige Einnahme | `other_income` | income |
| Trinkgeld abgegeben | `tip_out` | expense |
| Besteckgeld | `cutlery_fee` | expense |
| Strafe | `penalty` | expense |
| Unterkunft | `accommodation` | expense |
| Fahrtkosten | `travel` | expense |
| Sonstige Ausgabe | `other_expense` | expense |
| Einbehaltene Steuer | `tax_withheld` | info |

## Kennzahlen

| Fachbegriff | Code-Name |
|---|---|
| Brutto | `gross` |
| Abzüge | `deductions` |
| Netto | `net` |
| Arbeitstage | `workdays` |
| Ø Brutto/Tag, Ø Netto/Tag | `grossPerDay`, `netPerDay` |
| Ø pro Stunde | `grossPerHour`, `netPerHour` |
| Soll, Ist | `expected`, `actual` |
| Enthält Schätzungen | `hasEstimates` |
| Arbeitstag (endet 06:00) | `workday` |
| Gleiches Fest (Name ohne Schreibweise) | `festNameKey` |
| Feste im Vergleich | `festComparisons` |
| Jahresvergleich | `YearComparison`, `FullYearComparison` |
| Kategorien im Jahr | `categoryTotals` |
| Letzte Aktivität eines Festes | `lastActivity` |
| Vorschlag „Fest beenden“ | `endSuggestion` |
| Hinweis bei ungewöhnlichem Betrag | `entryHints`, `EntryHint` (`high`, `duplicate`) |
| Fest nach Vorlage | `festTemplate`, `FestTemplate` |
