# Bis dann

Nachrichten, die sich erst zu einem gewählten Zeitpunkt öffnen: https://pixdaumen123.github.io/bisdann/

## Wie es funktioniert

- Konto mit Name, Benutzername und Passwort. Statt einer E-Mail-Adresse gibt es einen Ersatzcode für vergessene Passwörter.
- Eine Nachricht geht an einen Benutzernamen, per Link an jemanden ohne Konto oder an sich selbst.
- Das Zeitschloss sitzt in der Datenbank (`bd_oeffnen`). Vor dem Zeitpunkt bekommt die Empfängerseite nur Namen und Datum.
- Auf dem Deckblatt steht ein Satz: „Max Mustermann hat dir für den 24. März 2030 eine Nachricht hinterlassen.“ (`satz` in `blatt.js`). Seine Farbe ist die des Himmels zu der Stunde, in der sich die Nachricht öffnet (`HIMMEL` in `zeit.js`, Farben in `stil.css`).

## Dateien

| Datei | Inhalt |
|---|---|
| `app.js` | Seiten und Abläufe |
| `blatt.js` | Verschlossene Nachricht: ziehen, zurückfedern, aufreißen |
| `zeit.js` | Datum, Restzeit, Farben, Vorschläge |
| `api.js`, `push.js`, `sw.js` | Datenbank, Benachrichtigungen, Start ohne Netz |
| `supabase/` | Schema `bisdann` in Projekt A, Funktionen `public.bd_*`, Edge Function `bisdann-push`, Zeitplan |
| `schrift/` | Besley und Schibsted Grotesk, beide SIL Open Font License |

Kommt eine Datei dazu, die auch ohne Netz gebraucht wird, in `sw.js` bei `DATEIEN` ergänzen. Ändern sich Schriften oder Bilder, dort `LAGER` hochzählen.

## Prüfen

```
npm i --no-save @electric-sql/pglite http_ece
node --test bisdann/tests/*.test.mjs
node bisdann/tests/server.mjs      # dann http://localhost:8123/bisdann/
```

Der Testserver bringt eine eigene Datenbank im Speicher mit und berührt die echten Daten nicht.

## Gemeldete Nachrichten

Wer Meldungen bearbeiten soll, braucht einmalig in der Datenbank: `update bisdann.konten set leitung = true where benutzer = '…'`. Danach erscheint unter Konto der Punkt „Gemeldete Nachrichten“.
