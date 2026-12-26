# Druckshop (Arbeitstitel „Schichtgut“)

Shop für 3D-gedruckte Produkte. Zurzeit ein Schaufenster: 23 Produkte in vier Kategorien, Bestellen ist aus. Eingeschaltet laufen Bestellung, Zahlung, Meldung, Druckstart und Kundenmails von selbst. Von Hand bleiben: Filament auffüllen, fertiges Teil von der Platte nehmen, Versand freigeben.

| Teil | Ort |
| --- | --- |
| Shop | `index.html`, `assets/`, `bestellung/`, Rechtstexte |
| Werkstatt (App für Betreiber, installierbar) | `admin/` |
| Druck-Programm für den PC oder Raspberry Pi | `agent/druck_agent.py` |
| Datenbank und Server | `supabase/` (Tabellen `ds_*`, Function `druckshop`) |

## Ablauf

1. Kunde bestellt und zahlt mit PayPal. Der Server prüft Betrag und Zahlung selbst.
2. Meldung aufs Gerät und per E-Mail: welche Datei, welche Farbe, wie oft.
3. Das Druck-Programm holt den Auftrag, sobald die Farbe eingelegt, genug Filament da und die Platte frei ist.
4. Nach dem Druck kommt die nächste Meldung. „Teil entnommen“ startet den nächsten Auftrag.
5. „Versand freigeben“ schickt die Versandmail.

## Schaufenster, Test, Verkauf

Umschalten in der Werkstatt unter „Einrichtung“ (`ds_einstellungen.modus`):

- `schau`: Besucher sehen nur die Produkte. Der Server lehnt Bestellungen ab. So startet der Shop.
- `test`: Testkäufe ohne Geld.
- `live`: echter Verkauf.

Testkäufe kosten nichts, laufen auf einem simulierten Testdrucker (40 Sekunden je Teil) und verbrauchen kein Filament. Mit PayPal-Sandbox-Zugang läuft der ganze Bezahlweg mit Spielgeld. Die drei Testprodukte sind im echten Verkauf unsichtbar.

## Einrichtung für echte Verkäufe

Alles in der Werkstatt unter „Einrichtung“: Impressumsangaben, PayPal (Client-ID und Secret der Live-App), E-Mail (SMTP), Drucker. Dazu mindestens ein eigenes Produkt mit geslicter Druckdatei (GCODE, BGCODE oder 3MF). Dann „Verkauf starten“.

## Produkte und Modelle

Kategorien stehen in `assets/gemeinsam.js` (Name, Kachelfarbe) und als Prüfregel in `01_schema.sql` und in der Function. Das Kachelbild `assets/bilder/kachel-<id>.webp` hat genau die Kachelfarbe als Grund.

Die 20 Produkte aus `04_produkte.sql` sind selbst konstruiert (Python, manifold3d). Weil dieses Repo öffentlich ist, liegen ihre Druckdateien nicht offen hier. Die Skripte für Teile, Druckplatten und Bilder sind verschlüsselt in `modelle/konstruktion.zip.enc`, der Schlüssel liegt im Supabase Vault (`ds_modelle`):

    openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in konstruktion.zip.enc -out konstruktion.zip

Gewicht und Druckzeit kommen aus PrusaSlicer. Jedes Teil vor dem Verkauf einmal real drucken und prüfen.

## Druck-Programm

Braucht nur Python 3.8 oder neuer. `druck_agent.py` und die `config.json` aus der Werkstatt in einen Ordner legen, dann:

    python druck_agent.py --pruefen
    python druck_agent.py

Unterstützt Bambu Lab (LAN-Modus mit Entwicklermodus), PrusaLink, Klipper (Moonraker) und OctoPrint. Geprüft gegen nachgebaute Schnittstellen, noch nicht an einem echten Drucker. Den ersten Druck bitte beaufsichtigen.

## Server neu aufsetzen

`supabase/01_schema.sql`, `02_testdaten.sql`, `04_produkte.sql`, `03_zeitplan.sql` ausführen, Function `druckshop` ohne JWT-Prüfung bereitstellen, in `ds_einstellungen.admin_hash` den SHA-256-Wert eines selbst gewählten Schlüssels eintragen. PayPal-, Mail- und Push-Zugänge liegen im Supabase Vault, nie im Repo.

Schriften: Gabarito und Onest, SIL Open Font License (Texte in `assets/schrift/`).
