# 0004 – Hosting über GitHub Pages

- **Status:** angenommen
- **Datum:** 2026-11-30

## Kontext

Die App besteht nur aus statischen Dateien. Das Repository ist öffentlich. Laufende Kosten sollen 0 € sein (RB-04), HTTPS ist Pflicht für PWAs (NFA-BET-02).

## Entscheidung

- Auslieferung über **GitHub Pages**, automatisches Deployment aus `main` per GitHub Actions (NFA-BET-01).
- Die App läuft unter dem Unterpfad des Repositorys (`https://<nutzer>.github.io/<repo>/`). Der Basispfad steht an **einer** Stelle in der Vite-Konfiguration.
- **Hash-Routing** (`/#/feste`), weil GitHub Pages keine Weiterleitung aller Pfade auf `index.html` kennt.
- Eine eigene Domain ist optional und kann später ergänzt werden.

## Begründung

- Kostenlos für öffentliche Repositories, HTTPS inklusive, kein weiterer Dienst nötig.
- Hash-Routing funktioniert auf jedem statischen Hosting ohne Sonderregeln und ist für eine installierte App unsichtbar.

## Alternativen

- **Cloudflare Pages / Netlify:** saubere URLs ohne `#`, auch bei privatem Repository kostenlos. Zusätzlicher Dienst und zusätzliches Konto; bei öffentlichem Repository kein Vorteil, der das rechtfertigt.
- **404.html-Trick für saubere URLs auf GitHub Pages:** funktioniert, ist aber fehleranfällig mit Service Worker.

## Folgen

- Wird das Repository umbenannt, ändert sich der Basispfad und damit die Adresse der installierten App. Bereits installierte Apps behalten ihre lokalen Daten nur unter der alten Adresse. **Vor Release 1.0 den endgültigen Repo-Namen bzw. eine eigene Domain festlegen.**
- Der Quellcode ist öffentlich. Das ist unkritisch, weil keine Daten im Repository liegen (ADR 0007).
- Ob für die öffentlich erreichbare Seite ein Impressum nötig ist, wird vor Release 1.0 geklärt (K-03).
