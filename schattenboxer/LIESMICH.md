# Schattenboxer

Boxspiel, das mit der Kamera gesteuert wird. Läuft im Browser, ohne Installation:
https://pixdaumen123.github.io/schattenboxer/

## Was es kann

- Erkennt linke und rechte Schläge: Gerade, Haken, Aufwärtshaken.
- Erkennt Abstand (vor und zurück), Deckung, Ausweichen und Ducken.
- Drei Computergegner und ein Training, bei dem niemand zurückschlägt.
- Online gegen Freunde mit Raumcode. Man sieht nur die Figur des anderen, nie das Kamerabild.
- Selfie als Gesicht der eigenen Figur, auf Wunsch auch auf dem Computergegner.
- Beide Hände hoch halten drückt den Hauptknopf (Bereit, Weiter, Noch einmal).

## Regeln

| Was | Wirkung |
|---|---|
| Einen Schritt vor | Gerade trifft, ganz nah auch Haken und Aufwärtshaken |
| Einen Schritt zurück | Schläge des Gegners gehen ins Leere |
| Beide Fäuste am Kinn | Gerade und Haken geblockt, Aufwärtshaken nur halb |
| Ducken | Gerade und Haken gehen drüber, Aufwärtshaken trifft |
| Zur Seite lehnen | Gerade geht vorbei, Haken trifft |
| Viele Schläge hintereinander | Ausdauer sinkt, Schläge werden schwächer |
| In den Schlag des Gegners schlagen | Konter, 40 Prozent mehr Wirkung |

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `stil.css` | Seiten und Aussehen |
| `js/app.js` | Ablauf: Menü, Einrichten, Kampf, Ergebnis |
| `js/erkennung.js` | aus Körperpunkten werden Bewegungen; Schwellen stehen oben in `STANDARD` |
| `js/kampf.js` | Regeln; Schaden, Reichweite und Ausdauer stehen oben in `REGELN` |
| `js/gegner.js` | Computergegner; Tempo, Deckung und Kombos stehen in `GEGNER` |
| `js/buehne.js` | Ring, Figur, Handschuhe |
| `js/netz.js` | Online-Verbindung |
| `js/kamera.js`, `js/pose-arbeiter.js` | Kamera und Erkennungsmodell |
| `tests/` | automatische Tests, Aufruf im Ordner: `npm test` |

Zum Testen: `?tastatur` spielt ohne Kamera. `?netz=lokal` verbindet zwei Fenster auf demselben Rechner.

## Noch offen

1. Mit echter Webcam testen und Empfindlichkeit abstimmen (Einstellungen, danach die Vorgaben in `erkennung.js`).
2. Online-Kampf zwischen zwei Wohnungen testen.
3. Schwierigkeit der drei Gegner nach echten Kämpfen anpassen.
4. Ideen: Rangliste, Niederschlag mit Anzählen, Körpertreffer, weitere Gegner.

## Kosten und Daten

- Keine kostenpflichtigen Dienste. Die Online-Vermittlung nutzt Supabase Realtime in Projekt B, ohne Tabellen.
- Steht keine direkte Verbindung, laufen etwa 32 Nachrichten pro Sekunde über Supabase. Bei vielen Spielern das Monatskontingent im Blick behalten.
- Selfies werden nur live aufgenommen, nicht hochgeladen. So landen keine fremden Gesichter auf den Figuren.

## Fremde Bestandteile

MediaPipe Tasks Vision und Pose Landmarker Lite (Google, Apache 2.0), three.js (MIT), Schriften Bowlby One und Archivo (SIL Open Font License). Alles liegt auf dem eigenen Server.
