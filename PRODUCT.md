# Product

<!-- impeccable:product-schema 1 -->

> Abgeleitet aus docs/KONZEPT.md und docs/ANFORDERUNGEN.md. Dort steht die verbindliche Fassung; bei Widersprüchen gelten sie.

## Platform

web (installierbare PWA, Schwerpunkt Handy im Hochformat; Desktop für Auswertungen)

## Users

Eine Festbedienung (Bierzelt, Volksfest, Hochzeit, Weihnachtsmarkt). Typische Lage: nach der Schicht, spät abends oder nachts, müde, oft im Zelt oder auf dem Heimweg, Handy in einer Hand, manchmal ohne Netz. Zwischen den Festen schaut sie in Ruhe auf das Jahr: Lohnt sich dieses Fest wieder, läuft es besser als letztes Jahr, was steht noch aus.

## Product Purpose

Einsätze, Einnahmen und Ausgaben direkt nach der Schicht erfassen und Summen, Durchschnitte und Netto immer gleich und richtig ausrechnen lassen. Ersetzt handschriftliche Rechnungen und Notiz-App-Listen, die nachweislich zu Fehlern führen. Erfolg: Ein Abend ist in drei Taps eingetragen („Einnahme → 480 → Speichern“), und jede Zahl stimmt.

## Positioning

Kein allgemeines Haushaltsbuch: Die App kennt die Welt der Festbedienung. Fest, Schicht, Arbeitstag bis 06:00, Sammelbuchung für mehrere Tage, Nachzahlung nach Festende, geschätzte Beträge, einbehaltene Steuer nur als Info. Pro Arbeitstag zählt standardmäßig genau eine Zahl, der Tagesverdienst.

## Operating Context

Hauptablauf: App öffnen → „Heute“ zeigt das laufende Fest mit Zwischenstand → „Einnahme“ → Betrag → Speichern. Navigation mit vier Einträgen: Heute, Feste, Auswertung, Einstellungen. Fest-Detail und Eintragen öffnen sich darüber. Daten liegen im Konto (Supabase, EU), Eintragen geht offline und wird später abgeglichen.

## Capabilities and Constraints

- Geld nur als ganze Cent; Rechenregeln stehen in KONZEPT.md Abschnitt 5.
- Status nie nur über Farbe: geschätzt = „≈“, theoretisch = durchgestrichen, Ausgaben = „−“.
- Touch-Ziele mindestens 44 px, 200 % Schriftgröße, ab 320 px Breite, Hell und Dunkel gleichwertig, WCAG 2.2 AA.
- Keine Webfonts heute (NFA-DES-05), keine Tracker, Netzwerk nur zur eigenen Supabase und zur Google-Anmeldung.
- Startbundle höchstens 230 KB gzip.
- Offen: ob die Gestaltungsregeln aus ANFORDERUNGEN.md 3.2 (Graustufen plus eine Akzentfarbe, Systemschrift) für ein neues Design gelockert werden. Die Nutzerin oder der Nutzer will Richtungen innerhalb und außerhalb dieser Regeln sehen.

## Brand Commitments

Name „Zeltzeit“ (vorläufig). Sprache Deutsch, Anrede „du“, sachlich und kurz, keine Ausrufezeichen, keine Marketing-Floskeln, Erfolg wird still bestätigt. Testdaten immer erfunden („Musterstadt“, „Beispielhausen“).
