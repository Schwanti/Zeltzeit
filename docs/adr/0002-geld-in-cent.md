# 0002 – Geldbeträge als ganze Cent

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

JavaScript-Zahlen sind Gleitkommazahlen. `0.1 + 0.2` ergibt `0.30000000000000004`. In einer App, deren Kernversprechen korrekte Summen sind, ist das nicht akzeptabel.

## Entscheidung

- Alle Beträge werden in **ganzen Cent** als `number` (Integer) gespeichert und gerechnet.
- Im Code gibt es einen eigenen Typ `Cent` (Branded Type), damit Euro- und Cent-Werte nicht verwechselt werden können.
- Umrechnung findet nur an zwei Stellen statt: bei der Eingabe (`parseAmount`) und bei der Anzeige (`formatAmount`).
- Gerundet wird nur bei Multiplikationen (Stunden × Stundensatz), kaufmännisch auf ganze Cent.

## Begründung

Ganzzahlen sind bis 2⁵³ exakt. Selbst 90 Billionen Euro wären noch exakt darstellbar. Eine Dezimal-Bibliothek ist dafür unnötig.

## Alternativen

- **Dezimal-Bibliothek (decimal.js, big.js):** korrekt, aber zusätzliche Abhängigkeit und umständlicher Code.
- **Euro als Gleitkommazahl mit Rundung bei der Anzeige:** fehleranfällig, Summen können um Cent abweichen.

## Folgen

- Eine Lint- bzw. Typregel verhindert Gleitkomma-Geldwerte in Domäne und Speicher (NFA-ZUV-01).
- Eigenschaftsbasierte Tests prüfen `parseAmount(formatAmount(x)) === x` (Testkonzept 4.3).
