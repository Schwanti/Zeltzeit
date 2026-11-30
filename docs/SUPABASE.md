# Supabase und Google-Anmeldung einrichten

Einmalige Einrichtung durch den Repo-Inhaber für Meilenstein M6 (ADR 0011). Alles im kostenlosen Tarif. Dauer etwa 20 Minuten.

**Wichtig:** Der „service_role“-Schlüssel und das Datenbank-Passwort sind geheim. Sie kommen nie in den Chat, ins Repository oder in die App. In die App kommen nur die Projekt-URL und der öffentliche Schlüssel („anon“ bzw. „publishable“).

## 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) mit GitHub oder E-Mail registrieren (kostenlos, keine Kreditkarte).
2. **New project**:
   - Name: `zeltzeit`
   - Datenbank-Passwort: erzeugen lassen und im Passwort-Manager speichern
   - Region: **Central EU (Frankfurt)**
   - Plan: **Free**
3. Unter **Project Settings → API** notieren:
   - Project URL, z. B. `https://abcd1234.supabase.co`
   - öffentlicher Schlüssel (`anon` / `publishable`)

## 2. Google-Anmeldung vorbereiten (Google Cloud, kostenlos)

1. [console.cloud.google.com](https://console.cloud.google.com) öffnen und ein Projekt `Zeltzeit` anlegen.
2. **Google Auth Platform → Branding:** App-Name „Zeltzeit“, deine E-Mail als Support- und Kontaktadresse.
3. **Zielgruppe (Audience):** „Extern“ und **im Testmodus lassen**. Unter **Testnutzer** dein Google-Konto eintragen. Nur eingetragene Konten können sich anmelden (FA-KON-05).
4. **Datenzugriff:** nur `openid`, `email`, `profile` (Standard). Keine weiteren Bereiche.
5. **Clients → Client erstellen → Webanwendung**:
   - Autorisierte JavaScript-Quellen: `https://schwanti.github.io` und `http://localhost:5173`
   - Autorisierte Weiterleitungs-URIs: `https://<deine-projekt-id>.supabase.co/auth/v1/callback`
6. Client-ID und Client-Secret kopieren (das Secret nur in Supabase eintragen, sonst nirgends).

## 3. Google in Supabase aktivieren

1. Supabase → **Authentication → Sign In / Providers → Google**: aktivieren, Client-ID und Client-Secret eintragen, speichern.
2. **Authentication → URL Configuration**:
   - Site URL: `https://schwanti.github.io/Zeltzeit/`
   - Redirect URLs: `https://schwanti.github.io/Zeltzeit/**` und `http://localhost:5173/**`
3. **E-Mail-Anmeldung** unter Providers ausschalten, damit nur Google möglich ist.

## 4. Werte an GitHub geben

Im Repository **Settings → Secrets and variables → Actions → Variables** (Variablen, keine Secrets, weil beide Werte öffentlich sind):

| Name                     | Wert                       |
| ------------------------ | -------------------------- |
| `VITE_SUPABASE_URL`      | Project URL aus Schritt 1  |
| `VITE_SUPABASE_ANON_KEY` | öffentlicher Schlüssel     |

Für die Datenbank-Migrationen aus der CI kommen später zwei **Secrets** dazu (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`). Die Anleitung dafür folgt mit Paket M6-01.

Danach im Chat Bescheid geben, dass die Variablen gesetzt sind. Die Werte selbst nicht in den Chat schreiben.
