# 0003 – Eigenes CSS mit Design-Tokens, keine UI-Bibliothek

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

Die App soll schlicht und sachlich aussehen, ausdrücklich ohne typischen „AI-Look“ (NFA-DES-01 bis 11). Das Bundle soll klein bleiben (NFA-PER-04).

## Entscheidung

- **CSS Modules** pro Komponente plus eine zentrale Datei `apps/web/src/ui/tokens.css` mit **CSS Custom Properties** für Farben, Abstände, Schriftgrößen, Radien.
- Hell- und Dunkelmodus über `prefers-color-scheme` und ein `data-theme`-Attribut für die manuelle Wahl.
- **Systemschrift** (`system-ui`), keine Webfonts; Zahlen mit `font-variant-numeric: tabular-nums`.
- **Icons:** Lucide (`lucide-react`), einzeln importiert, Linienstärke einheitlich. Nur wo ein Icon Text ersetzt oder klar ergänzt.
- **Keine UI-Komponentenbibliothek** (kein MUI, Chakra, shadcn usw.) und **kein Tailwind**.
- Wiederverwendbare Bausteine (Button, Liste, Eingabefenster, Dialog, Hinweis) entstehen selbst in `apps/web/src/ui/` und orientieren sich am Prototyp.

## Begründung

- Fertige Bibliotheken bringen einen erkennbaren eigenen Look mit, gegen den man ständig anarbeiten müsste.
- Wenige, eigene Bausteine mit festen Tokens erzwingen Einheitlichkeit und erfüllen die Gestaltungsregeln direkt.
- CSS Modules brauchen keine zusätzliche Laufzeit und halten das Bundle klein.

## Alternativen

- **Tailwind:** schnell, aber Klassen-Wildwuchs im Markup und Tendenz zu generischen Layouts.
- **Komponentenbibliothek:** spart Arbeit bei Dialogen und Formularen, widerspricht aber dem gewünschten Look und vergrößert das Bundle.

## Folgen

- Zugängliche Dialoge und das Eingabefenster müssen selbst sauber gebaut werden (Fokusführung, Escape, Screenreader). Grundlage ist das native `<dialog>`-Element.
- Einzelwerte für Farben oder Abstände im Code sind nicht erlaubt (NFA-DES-11), alles läuft über Tokens.
