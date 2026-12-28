# Bis dann

Nachrichten, die sich erst zu einem gewählten Zeitpunkt öffnen: https://pixdaumen123.github.io/bisdann/

## Wie es funktioniert

- Die Startseite ist das Schreibfeld: Text, Tag, weiter. Ein Konto mit Passwort gibt es nicht.
- **Per Link:** ohne alles. Das Gerät merkt sich ein Geheimnis je Nachricht und kann sie damit ansehen und zurückziehen.
- **Per E-Mail und an sich selbst:** Die eigene Adresse wird einmal je Gerät mit einem Code bestätigt. Die andere Person bekommt sofort eine Ankündigung und zum Zeitpunkt eine E-Mail mit dem Link.
- Wer einen Link bekommt, kann sich per E-Mail erinnern lassen. Mit bestätigter Adresse gibt es die eigene Liste auf allen Geräten.
- Das Zeitschloss sitzt in der Datenbank (`bd_oeffnen`). Vor dem Zeitpunkt gibt sie nur Namen und Datum heraus. In keiner E-Mail steht der Text.
- Auf dem Deckblatt steht ein Satz: „Max Mustermann hat dir für den 24. März 2030 eine Nachricht hinterlassen.“ (`satz` in `blatt.js`). Seine Farbe ist die des Himmels zu der Stunde, in der sich die Nachricht öffnet (`HIMMEL` in `zeit.js`, Farben in `stil.css`, für die E-Mails noch einmal in `bisdann-post/kern.js`).

## Dateien

| Datei | Inhalt |
|---|---|
| `app.js` | Seiten und Abläufe |
| `blatt.js` | Verschlossene Nachricht: ziehen, zurückfedern, aufreißen |
| `zeit.js` | Datum, Restzeit, Farben, Vorschläge |
| `adresse.js` | E-Mail-Adressen prüfen, Tippfehler erkennen |
| `api.js`, `push.js`, `sw.js` | Datenbank, Benachrichtigungen, Start ohne Netz |
| `supabase/` | Schema `bisdann` in Projekt A, Funktionen `public.bd_*`, Zeitplan |
| `supabase/functions/bisdann-post` | E-Mails: Texte und Ablauf in `kern.js`, Versand über Brevo in `index.ts` |
| `supabase/functions/bisdann-push` | Benachrichtigungen auf Geräten |
| `schrift/` | Besley und Schibsted Grotesk, beide SIL Open Font License |

Kommt eine Datei dazu, die auch ohne Netz gebraucht wird, in `sw.js` bei `DATEIEN` ergänzen. Ändern sich Schriften oder Bilder, dort `LAGER` hochzählen.

## E-Mails

- Alles, was rausgeht, steht in `bisdann.post`, auch die E-Mail, die erst in fünf Jahren fällig ist. Jede Minute sieht der Zeitplan nach.
- Fehlschläge werden mehrere Wochen lang wiederholt. Kommt eine Ankündigung nicht an, erfährt es der Absender.
- Absender ist `bisdann@…brevosend.com`, die Versanddomain, die Brevo dem Konto zugeteilt hat. Mit eigener Domain, die bei Brevo bestätigt ist, das Secret `BISDANN_MAIL_FROM` setzen. Das wirkt seriöser und landet seltener im Spam. `MAIL_FROM` nicht verwenden, das ist eine private Adresse.
- Brevo erlaubt kostenlos 300 E-Mails am Tag, für alle Apps im Projekt zusammen. Codes und Ankündigungen hören bei 200 auf (`bisdann.post_voll`).
- In den E-Mails steht bewusst keine Werbung für die App, denn die Empfänger haben nicht darum gebeten (BGH, I ZR 208/12).
- Im kostenlosen Tarif hält Supabase ein Projekt an, das eine Woche kaum benutzt wird. Dann geht auch keine Post raus.

## Prüfen

```
npm i --no-save @electric-sql/pglite http_ece
node --test bisdann/tests/*.test.mjs
node bisdann/tests/server.mjs      # dann http://localhost:8123/bisdann/
```

Der Testserver bringt eine eigene Datenbank im Speicher mit und berührt die echten Daten nicht. Seine E-Mails, auch die Codes, stehen unter http://localhost:8123/test/post.

## Gemeldete Nachrichten

Wer Meldungen bearbeiten soll, bestätigt einmal seine Adresse und bekommt dann in der Datenbank die Leitung: `update bisdann.adressen set leitung = true where email = '…'`. Danach gibt es unter Nachrichten, Einstellungen den Punkt „Gemeldete Nachrichten“, und neue Meldungen kommen per E-Mail.
