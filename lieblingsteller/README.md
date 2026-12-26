# Lieblingsteller

Gesunde Rezepte entdecken und Lieblinge merken, auf Deutsch und Türkisch: https://pixdaumen123.github.io/lieblingsteller/

Öffentliche Fassung der gleichnamigen App in Claude. Alle Skripte und `stil.css` laufen in beiden Fassungen, nur `index.html` und `schrift/` sind hier eigen.

- Einträge liegen nur im Browser (`localStorage`, Schlüssel `lieblingsteller-v1`). In der Claude-Fassung liegen sie im Konto. Umziehen geht über Profil, Deine Daten, Sicherung.
- Rezeptvorschläge von Claude gibt es nur in der Claude-Fassung.
- Neue Texte immer mit `T('...')` und türkischer Übersetzung in `sprache.js`.
- Die ids der Gerichte nie ändern, daran hängen gespeicherte Lieblinge.
- Rezepte sind nicht nachgekocht, türkische Texte nicht von Muttersprachlern geprüft.
