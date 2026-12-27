# Supabase und Google-Anmeldung einrichten

Einmalige Einrichtung durch den Repo-Inhaber für Meilenstein M6 (ADR 0011). Anmeldung mit Google oder mit E-Mail und Passwort. Alles im kostenlosen Tarif. Dauer etwa 20 Minuten.

**Wichtig:** Der „service_role“-Schlüssel und das Datenbank-Passwort sind geheim. Sie kommen nie in den Chat, ins Repository oder in die App. In die App kommen nur die Projekt-URL und der öffentliche Schlüssel („anon“ bzw. „publishable“).

## 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) mit GitHub oder E-Mail registrieren (kostenlos, keine Kreditkarte).
2. **New project**:
   - Name: `zeltzeit`
   - Datenbank-Passwort: erzeugen lassen und im Passwort-Manager speichern
   - Region: eine EU-Region, z. B. **West EU (Ireland)** (so eingerichtet) oder **Central EU (Frankfurt)**
   - Plan: **Free**
3. Unter **Project Settings → API** notieren:
   - Project URL, z. B. `https://abcd1234.supabase.co`
   - öffentlicher Schlüssel (`anon` / `publishable`)

## 2. Google-Anmeldung vorbereiten (Google Cloud, kostenlos)

1. [console.cloud.google.com](https://console.cloud.google.com) öffnen und ein Projekt `Zeltzeit` anlegen.
2. **Google Auth Platform → Branding:** App-Name „Zeltzeit“, deine E-Mail als Support- und Kontaktadresse.
3. **Zielgruppe (Audience):** „Extern“ und **im Testmodus lassen**. Unter **Testnutzer** dein Google-Konto eintragen. Nur eingetragene Konten können sich anmelden. (Stand der Einrichtung; seit dem 16.12.2026 ist die App dort für alle veröffentlicht.)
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
3. **Email** unter Providers eingeschaltet lassen, mit **Confirm email** an. Mindestlänge für Passwörter: 10 Zeichen.
4. **Eigenes Konto anlegen:** einmal in der App registrieren (oder in Supabase unter Authentication → Users → Add user). Danach unter **Authentication → Sign In / Providers → User Signups** „Allow new users to sign up“ **ausschalten**. Bestehende Konten können sich weiter mit Google und E-Mail anmelden, neue Konten gibt es erst wieder, wenn du das einschaltest.

## 4. Datenbank-Tabellen einspielen

Die Tabellen mit Zugriffsschutz stehen als Migration im Repository (`supabase/migrations/`).

1. Supabase → **SQL Editor → New query**.
2. Den Inhalt der Migrationsdatei(en) in Reihenfolge einfügen und **Run** klicken.
3. Danach unter **Table Editor** prüfen: Es gibt `fests`, `shifts`, `entries` und `backups`, jeweils mit dem Hinweis „RLS enabled“.

Stand 01.12.2026: `20261130120000_grundschema.sql` ist im Projekt eingespielt (über die Supabase-Werkzeuge, Migration `grundschema`). `20261201120000_automatische_backups.sql` (ADR 0013) muss noch eingespielt werden; bis dahin schlägt nur das automatische Sichern still fehl. Neue Migrationen spielt später ein GitHub-Workflow automatisch ein (Secret `SUPABASE_DB_PASSWORD`).

`20261223120000_konto_loeschen.sql` (FA-KON-07) muss eingespielt sein, bevor die App-Version mit „Konto löschen“ ausgeliefert wird; ohne sie meldet die App, dass das Konto nicht gelöscht wurde. Der Supabase-Hinweis, dass angemeldete Nutzer eine `security definer`-Funktion aufrufen dürfen, ist hier beabsichtigt.

## 5. Öffentliche Werte für die App

Projekt-URL und öffentlicher Schlüssel stehen in `apps/web/.env.production` im Repository. Sie sind dafür gedacht, im Browser zu stehen. Wird der öffentliche Schlüssel neu erzeugt, muss diese Datei angepasst werden.

## 6. Datenschutzerklärung aktuell halten

`apps/web/datenschutz.html` beschreibt, welche Dienste Daten bekommen. Bei jeder Änderung anpassen, zusammen mit dem Stand in `apps/web/legalContact.ts`: eigener E-Mail-Dienst (SMTP) mit Anbieter und Land, andere Region, neuer Dienst, Team-Feste (andere Mitglieder sehen Einträge). Kontaktdaten stehen nur in `legalContact.ts`; `npm run legal --workspace @zeltzeit/web` warnt, solange Platzhalter übrig sind.

## 7. Andere zulassen: E-Mails und Anmeldung

Der eingebaute E-Mail-Versand von Supabase ist nur zum Ausprobieren: Er stellt **nur an Mitglieder des Supabase-Teams** zu und nur wenige E-Mails pro Stunde. Bei allen anderen schlagen „Konto anlegen“ und „Passwort vergessen“ fehl ([Supabase: Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)).

Für den Test im kleinen Kreis (Weg A) gehen Impressum und Datenschutzerklärung zunächst mit Platzhaltern online. Vor Weg B müssen die Kontaktdaten eingetragen sein (Abschnitt 6).

### Weg A: wenige Tester, nur mit Google

Braucht keinen E-Mail-Dienst und keine Domain.

1. Supabase → **Authentication → Sign In / Providers → User Signups:** „Allow new users to sign up“ einschalten.
2. Die Tester melden sich mit „Mit Google anmelden“ an; das Konto entsteht dabei.
3. Sind alle dabei: „Allow new users to sign up“ wieder ausschalten. Bestehende Konten funktionieren weiter.

**Das ist die einzige Sperre:** Die Google-Anmeldung ist seit dem 16.12.2026 für jeden freigegeben (ADR 0011). Solange die Registrierung offen ist, kann sich jeder mit einem Google-Konto anmelden, der die Adresse der App kennt.

„Neues Konto anlegen“ mit E-Mail blendet die App aus, solange in `apps/web/.env.production` `VITE_EMAIL_SIGNUP=off` steht. „Passwort vergessen“ bleibt für bestehende Konten mit Passwort sichtbar.

### Weg B: für alle, mit eigenem E-Mail-Dienst

Braucht eine **eigene Domain** (kostet jährlich etwas). Mit einer Adresse von Gmail, GMX und ähnlichen geht es nicht zuverlässig: Brevo ersetzt solche Absender durch eine eigene Adresse und nennt das selbst eine Übergangslösung ([Brevo: Anforderungen an Absender](https://help.brevo.com/hc/en-us/articles/14925263522578)). `schwanti.github.io` gehört GitHub und lässt sich nicht verwenden.

Vorschlag ist Brevo: laut Anbieter Server in der EU, der Vertrag zur Auftragsverarbeitung ist Teil der Nutzungsbedingungen ([Brevo: Datenschutz](https://www.brevo.com/de/datenschutz-uebersicht/)), kostenlos bis 300 E-Mails am Tag. Bedingungen vor dem Anmelden prüfen.

1. Domain bei einem Anbieter registrieren.
2. Konto bei [brevo.com](https://www.brevo.com/de/) anlegen, kostenloser Tarif.
3. Brevo → **Absender und Domains:** Domain hinzufügen. Die angezeigten DNS-Einträge (Brevo-Code, DKIM, DMARC) beim Domain-Anbieter eintragen und warten, bis Brevo sie bestätigt. Danach den Absender anlegen, z. B. `anmeldung@<deine-domain>`.
4. Brevo → **SMTP und API → SMTP:** einen SMTP-Schlüssel erzeugen (nicht den API-Schlüssel). Er ist geheim und kommt nur in Supabase.
5. In Brevo das Nachverfolgen von Links und Öffnungen für diese E-Mails ausschalten, falls angeboten. Es kann die Bestätigungslinks unbrauchbar machen, und die Datenschutzerklärung verspricht „keine Tracker“.
6. Supabase → **Authentication → Emails → SMTP Settings:** Custom SMTP einschalten.

   | Feld | Wert |
   | --- | --- |
   | Sender email | der Absender aus Schritt 3 |
   | Sender name | `Zeltzeit` |
   | Host | `smtp-relay.brevo.com` |
   | Port | `587` |
   | Username | SMTP-Login aus Brevo |
   | Password | SMTP-Schlüssel aus Brevo |

7. Supabase → **Authentication → Emails → Templates:** die Texte unten eintragen.
8. `apps/web/datenschutz.html` um Brevo ergänzen (Abschnitt 6) und veröffentlichen.
9. In `apps/web/.env.production` `VITE_EMAIL_SIGNUP=on` setzen, in der Datenschutzerklärung den Satz „Neue Konten gibt es zurzeit nur über Google“ streichen, veröffentlichen und in Supabase „Allow new users to sign up“ einschalten.
10. **Prüfen** mit einer Adresse, die nicht zum Supabase-Team gehört: Konto anlegen, Bestätigung kommt an (auch im Spam-Ordner nachsehen), Link öffnet die App. Dann „Passwort vergessen“. Zum Schluss das Testkonto mit „Konto löschen“ entfernen.

Mit eigenem E-Mail-Dienst erlaubt Supabase zunächst 30 E-Mails pro Stunde, einstellbar unter **Authentication → Rate Limits**. Melden sich massenhaft fremde Adressen an, die Registrierung sofort wieder ausschalten.

**Vorlage „Confirm signup“** – Betreff: `Zeltzeit: E-Mail-Adresse bestätigen`

```html
<p>Hallo,</p>
<p>mit dieser Adresse wurde ein Konto bei Zeltzeit angelegt. Bestätige sie am besten auf dem Gerät und im Browser, in dem du dich registriert hast:</p>
<p><a href="{{ .ConfirmationURL }}">E-Mail-Adresse bestätigen</a></p>
<p>Warst du das nicht, brauchst du nichts zu tun.</p>
```

**Vorlage „Reset password“** – Betreff: `Zeltzeit: Neues Passwort festlegen`

```html
<p>Hallo,</p>
<p>du möchtest für Zeltzeit ein neues Passwort festlegen. Öffne den Link auf dem Gerät und im Browser, in dem du ihn angefordert hast:</p>
<p><a href="{{ .ConfirmationURL }}">Neues Passwort festlegen</a></p>
<p>Warst du das nicht, brauchst du nichts zu tun. Dein Passwort bleibt, wie es ist.</p>
```

## Fehlersuche

| Beobachtung | Ursache | Abhilfe |
| --- | --- | --- |
| Nach der Google-Anmeldung landet man auf `http://localhost:3000/…` | Site URL bzw. Redirect URLs fehlen; Supabase nimmt dann seine Standard-Adresse | Schritt 3: Site URL und Redirect URLs eintragen |
| `error_description=Unable to exchange external code`, im Auth-Protokoll `invalid_client` | Clientschlüssel von Google falsch eingetragen (z. B. Leerzeichen oder Punkt am Ende) | Schlüssel in Supabase neu einfügen oder in Google Cloud einen neuen anlegen |
| Google meldet `redirect_uri_mismatch` | Weiterleitungs-URI im Google-Client stimmt nicht | Genau `https://<projekt-id>.supabase.co/auth/v1/callback` eintragen |
| Google meldet „Zugriff blockiert“ / App nicht verifiziert | Konto ist kein Testnutzer | In Google Cloud unter Zielgruppe als Testnutzer eintragen |
| Im Auth-Protokoll `email_address_not_authorized` | Eingebauter E-Mail-Versand, Empfänger nicht im Supabase-Team | Abschnitt 7 |

Die Auth-Protokolle stehen in Supabase unter **Logs → Auth**.
