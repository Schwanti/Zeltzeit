# 0012 – Gestaltung: gruppierte Listen im Stil einer iPhone-App

- **Status:** angenommen
- **Datum:** 2026-12-01

## Kontext

Die erste Fassung war sehr schlicht: weiße Fläche, feine Trennlinien, kleine Radien. Beim Ausprobieren hat sie zwei Schwächen gezeigt. Das Eintragen war umständlich: alle Kategorien als Chips, Datum, Schätzung und Notiz auf einer langen Seite. Und die Oberfläche wirkte karg und technisch. Gewünscht ist eine Mischung aus iPhone-App und ruhig und reduziert. Die Entwürfe dazu wurden vorab abgestimmt.

## Entscheidung

- Graue Grundfläche, darauf weiße Gruppen mit großem Radius (16 px). Abschnitte haben eine kleine Überschrift in Großbuchstaben, Zeilen enden bei Links mit einem Pfeil.
- Hauptseiten haben einen großen Titel. Unterseiten haben eine kleine Kopfzeile mit „Zurück“.
- Die wichtigste Zahl steht in einer Karte. Darunter stehen höchstens vier kleine graue Kennzahl-Kacheln.
- Eintragen beginnt mit **Einnahme | Ausgabe**. Unten auf „Heute“ und im Fest-Detail stehen zwei Knöpfe, „+ Einnahme“ und „− Ausgabe“.
- Im Eintragen-Fenster wählst du den Tag über einen Umschalter (Heute | Gestern | Andere Tage). Die Kategorie wählst du in einem Blatt von unten, das nur die passenden Kategorien zeigt. Schätzung und Notiz liegen unter „Mehr Angaben“.
- Das Fest-Detail rechnet sichtbar vor: Brutto − Abzüge = Netto. Alle Abzüge stehen in einer eigenen Gruppe, jeder mit Herkunft und Summe.
- Ohne laufendes Fest zeigt „Heute“ oben nur eine schmale Karte, darunter gleich „Dein Jahr“.

Die übrigen Gestaltungsregeln bleiben: eine Akzentfarbe, Systemschrift, keine Verläufe, keine Emojis, alle Werte über Design-Tokens. Gruppen tragen keinen Schatten. Nur das gewählte Feld eines Umschalters hat einen feinen Schatten, damit es sich abhebt.

## Begründung

- Gruppierte Listen sind auf dem Handy vertraut und trennen Bereiche klarer als feine Linien auf weißer Fläche.
- „Einnahme | Ausgabe“ macht den häufigsten Fall (Tagesverdienst) und die Ausgabe gleich gut auffindbar. Unter „Schicht eintragen“ wäre eine Ausgabe nicht zu erwarten gewesen.
- Das Blatt für die Kategorie hält das Formular kurz. Der Standardfall bleibt bei drei Taps plus Ziffern (FA-BUC-01).

## Alternativen

- **Alte Gestaltung beibehalten und nur Abstände ändern:** löst das umständliche Eintragen nicht.
- **Kategorien weiter als Chips:** Bei Ausgaben auf Fest-Ebene sind es bis zu acht Chips. Das macht das Formular lang und unruhig.

## Folgen

- NFA-DES-02, NFA-DES-05 und NFA-DES-07 sind angepasst: Gruppen mit großem Radius, drei Schriftstärken, Radien bis 16 px.
- „Speichern“ steht unter Tag und Kategorie, nicht direkt unter dem Betrag. Bei offener Tastatur bleibt es sichtbar, weil das Formular kurz ist (NFA-BED-03).
- Neue Bausteine: `Section`, `EntryActionBar` (ui/List.tsx), `Segmented`, `Sheet`.
