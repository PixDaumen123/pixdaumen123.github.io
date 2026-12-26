# Schattenboxer

Boxspiel, das mit der Kamera gesteuert wird. Läuft im Browser, ohne Installation:
https://pixdaumen123.github.io/schattenboxer/

## Was es kann

- Erkennt vier Schläge: Frontstoß, Schwinger von links, Schwinger von rechts, Aufwärtshaken.
- Niemand muss laufen. Vorbeugen bringt dich näher an den Gegner, Zurücklehnen weicht aus.
- Arena mit Publikum, Werbebande, Licht und realistischen Boxern.
- Drei Computergegner und ein Training, das zeigt, welcher Schlag erkannt wurde.
- Online gegen Freunde mit Raumcode, auf Wunsch mit Mikrofon. Man sieht nur die Figur des anderen, nie das Kamerabild.
- Eigenes Foto als Gesicht der Figur, dazu Figur Mann oder Frau.
- Rangliste: wer gegen wen gekämpft hat und wer ungeschlagen ist.
- Beide Hände hoch halten drückt den Hauptknopf (Bereit, Weiter, Noch einmal).

## Regeln

| Was | Wirkung |
|---|---|
| Aufrecht stehen | Frontstoß und Schwinger treffen einen aufrechten Gegner |
| Vorbeugen | Aufwärtshaken erreicht den Gegner, alle Schläge treffen härter, du steckst aber auch mehr ein |
| Zurücklehnen | Schläge des Gegners gehen vorbei. Wer dauerhaft so stehen bleibt, verliert den Vorteil nach ein paar Sekunden |
| Beide Fäuste am Kinn | Frontstoß und Schwinger geblockt, Aufwärtshaken nur halb |
| Viele Schläge hintereinander | Ausdauer sinkt, Schläge werden schwächer |
| In den Schlag des Gegners schlagen | Konter, 40 Prozent mehr Wirkung |

## Rangliste einschalten

Einmal `datenbank/rangliste.sql` in Supabase Projekt B ausführen. Vorher zeigt das Spiel an, dass die Rangliste noch nicht freigeschaltet ist.

- Mitmachen ist freiwillig, mit Kampfname und Zustimmung. Auf dem Server liegt nur ein Hash des geheimen Schlüssels.
- Ein Online-Kampf zählt nur, wenn beide in der Rangliste sind und dasselbe Ergebnis melden. Wer mittendrin geht, hat verloren. Dieselben zwei können am Tag höchstens zehnmal gegeneinander punkten.
- Kämpfe gegen den Computer stehen in einer eigenen Liste, weil sie sich nicht prüfen lassen.
- Einen Namen sperren: `update boxen.spieler set gesperrt = true where name = '...';`

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `stil.css` | Seiten und Aussehen |
| `js/app.js` | Ablauf: Menü, Einrichten, Kampf, Ergebnis, Rangliste |
| `js/werbung.js` | Texte, Farben oder Bilder der Werbebande |
| `js/erkennung.js` | aus Körperpunkten werden Bewegungen; Schwellen stehen oben in `STANDARD` |
| `js/kampf.js` | Regeln; Schaden, Reichweite und Ausdauer stehen oben in `REGELN` |
| `js/gegner.js` | Computergegner; Tempo, Deckung und Kombos stehen in `GEGNER` |
| `js/buehne.js` | Arena, Licht, Publikum, eigene Handschuhe, Bildaufbereitung, Grafikstufen |
| `js/figur.js` | Boxfigur: Skelett, Kleidung, Mimik, Schlagbewegungen |
| `figuren/` | Körpermodelle und Oberflächen |
| `js/rangliste.js`, `datenbank/` | Rangliste |
| `js/netz.js`, `js/sprache.js` | Online-Verbindung, Mikrofon und Ton des Gegners |
| `js/foto.js` | Foto laden und zuschneiden |
| `js/kamera.js`, `js/pose-arbeiter.js` | Kamera und Erkennungsmodell |
| `werkzeug/` | Skripte, mit denen Figuren und Publikum gebaut wurden. Das Spiel braucht sie nicht |
| `tests/` | automatische Tests, Aufruf im Ordner: `npm test` |

Zum Testen: `?tastatur` spielt ohne Kamera. `?netz=lokal` verbindet zwei Fenster auf demselben Rechner.

## Noch offen

1. Mit echter Webcam testen und Empfindlichkeit abstimmen (Einstellungen, danach die Vorgaben in `erkennung.js`).
2. Online-Kampf mit Mikrofon zwischen zwei Wohnungen testen. Lassen zwei Netze keine direkte Verbindung zu (oft bei Mobilfunk), geht das Boxen, aber nicht das Reden. Abhilfe wäre ein TURN-Server, zum Beispiel von Cloudflare.
3. Schwierigkeit der drei Gegner nach echten Kämpfen anpassen.
4. Sobald echte Werbung auf der Bande steht, muss sie als Werbung gekennzeichnet sein, und die Seite braucht ein Impressum.

## Kosten und Daten

- Keine kostenpflichtigen Dienste. Online-Vermittlung und Rangliste nutzen Supabase Projekt B.
- Steht keine direkte Verbindung, laufen etwa 32 Nachrichten pro Sekunde über Supabase. Bei vielen Spielern das Monatskontingent im Blick behalten.
- Vom Foto bleibt nur der Ausschnitt (256 x 320 Punkte), ohne Aufnahmeort. Er liegt im Browser und geht nur an den Gegner im Raum. Supabase leitet ihn dabei durch, speichert ihn aber nicht.
- Der Ton geht verschlüsselt direkt von Gerät zu Gerät und wird vom Spiel nicht aufgenommen.

## Fremde Bestandteile

- MediaPipe Tasks Vision und Pose Landmarker Lite (Google, Apache 2.0), three.js (MIT), Schriften Bowlby One und Archivo (SIL Open Font License).
- Körper, Haut, Haare und Kleidung der Figuren und des Publikums stammen aus MakeHuman. Das Projekt gibt Grundkörper und mitgelieferte Inhalte unter CC0 frei: https://static.makehumancommunity.org/assets/assetpacks.html. Die Dateien wurden aus dem Ubuntu-Paket `makehuman-data` 1.1.1 übernommen, dessen Lizenztext von 2015 noch AGPL 3 nennt. Vor einem Verkauf des Spiels sollte das jemand prüfen, der sich damit auskennt.
- Handschuhe, Kopfschutz, Hosen, Ring und Halle sind selbst gebaut.
- Alles liegt auf dem eigenen Server.
