# Utaz

Hauptseite mit Übersicht aller Projekte: https://pixdaumen123.github.io/

## Neues Projekt eintragen

1. In `index.html` in der Liste `PROJECTS` einen Eintrag ergänzen, am besten oben in seiner Kategorie. Das erste Projekt einer Kategorie wird groß gezeigt.

   | Feld | Inhalt |
   |---|---|
   | `id` | kurzer Name für die Adresse, zum Beispiel `schulfighter` wird zu `#/schulfighter` |
   | `kat` | Kategorie: `lehre`, `geschaeftsprojekte`, `spiele`, `tools` oder `webprojekte` |
   | `name` | Name des Projekts |
   | `url` | Adresse des Projekts |
   | `kurz` | ein Satz für die Übersicht |
   | `text` | Beschreibung für die Kategorieseite |
   | `stand` | nur wenn nötig, zum Beispiel `Testversion` |

2. Ein Bild der Seite als `utaz/vorschau/<id>.webp` ablegen, 960 x 600 Pixel. Fehlt es, steht dort der Name des Projekts.

Ideen und Projekte, die noch nicht öffentlich sind, kommen in die Liste `IDEEN` und brauchen kein Bild.

## Dateien

- `index.html`: die ganze Hauptseite. Reiter links, Zähler, Suche und Reihen entstehen automatisch aus den Listen.
- `utaz/`: Vorschaubilder, Schrift (Special Gothic, SIL Open Font License), Symbol und Bild für geteilte Links. Alles liegt auf dem eigenen Server, es wird nichts von Google geladen.
- alle anderen Ordner: die einzelnen Projekte.
