insert into public.ds_filament (id, name, hex, gramm_rest, platz, reihenfolge) values
  ('ton','Ton','#A65D36', 1000, 1, 1), ('sand','Sand','#E6D3B3', 1000, null, 2), ('schlamm','Schlamm','#5A4333', 1000, null, 3);

insert into public.ds_produkte (id, kategorie, name, kurz, beschreibung, preis_cent, gramm, minuten, masse, farben, bilder, datei, datei_name, ist_muster, reihenfolge) values
  ('wellenvase','sonstiges','Wellenvase','Elf Wellen mit einer Vierteldrehung.',
   'Tischvase für Trockenblumen und Gräser. Die Wand ist 2,4 mm stark und bleibt matt. Für frische Blumen bitte ein Glasröhrchen einsetzen, PLA ist auf Dauer nicht wasserdicht.',
   2490, 185, 440, '12 x 12 x 18,5 cm', '{ton,sand,schlamm}',
   '{"ton":"assets/bilder/wellenvase-ton.webp","sand":"assets/bilder/wellenvase-sand.webp","schlamm":"assets/bilder/wellenvase-schlamm.webp"}',
   'modelle/wellenvase.stl','wellenvase.stl', true, 23),
  ('facettentopf','werkstatt','Facettentopf','Übertopf mit 54 Flächen und Ablaufloch.',
   'Für Pflanzen im Topf bis 9,5 cm Durchmesser. Unten ist ein Ablaufloch, der Boden ist 4 mm stark. Nicht für volle Sommersonne: PLA wird ab etwa 55 Grad weich.',
   1890, 160, 370, '12,4 x 12,6 x 10,4 cm', '{sand,ton,schlamm}',
   '{"ton":"assets/bilder/facettentopf-ton.webp","sand":"assets/bilder/facettentopf-sand.webp","schlamm":"assets/bilder/facettentopf-schlamm.webp"}',
   'modelle/facettentopf.stl','facettentopf.stl', true, 18),
  ('handystaender','technik','Handyständer','Ein einziger Schwung, hält hoch und quer.',
   'Passt für Handys bis 12 mm Dicke, auch mit Hülle. Das Ladekabel führt seitlich vorbei. Wird auf der Seite liegend gedruckt, deshalb laufen die Schichten längs und der Bogen bricht nicht.',
   1290, 70, 190, '9,7 x 7,4 x 11,1 cm', '{schlamm,ton,sand}',
   '{"ton":"assets/bilder/handystaender-ton.webp","sand":"assets/bilder/handystaender-sand.webp","schlamm":"assets/bilder/handystaender-schlamm.webp"}',
   'modelle/handystaender.stl','handystaender.stl', true, 2);
