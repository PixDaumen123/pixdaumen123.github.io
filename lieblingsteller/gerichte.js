// Gerichte-Katalog. Eine Zeile je Gericht, Mengen in Gramm fuer eine Portion:
// id|Name|Mahlzeiten (F M A S)|Kueche|Minuten|Geschirr|Zutaten
// Geschirr: T Teller, P Teller mit Unterlage, S Schuessel, U Suppe, G Glas, B Brett; r = roh/ungekocht; :Farbe der Fluessigkeit
// zutat^X ueberschreibt nur die Zeichnung (^- = nicht zeichnen). Eine vergebene id nie aendern: gespeicherte Eintraege verweisen darauf.
const GERICHTE_TEXT = `
# Frühstück
porridge-apfel|Porridge mit Apfel und Walnüssen|F|deutsch|10|S|hafer 50, milch15 200, apfel 120, walnuss 12, zimt 1
porridge-beeren|Porridge mit Beeren und Mandeln|F|international|10|S|hafer 50, haferdrink 220, heidelbeere 60, himbeere 60, mandel 15, leinsamen 8
overnight-oats|Overnight Oats mit Himbeeren|F|international|5|Sr|hafer 50, joghurt 120, milch15 80, himbeere 100, chia 10, honig 5
bircher|Bircher Müsli|F|deutsch|10|Sr|hafer 50, joghurt 150, apfel 100, haselnuss 15, rosine 10, zitronensaft 5
muesli-banane|Müsli mit Joghurt und Banane|F|deutsch|5|Sr|hafer 50, joghurt 150, banane 100, sonnenblumenkern 8, leinsamen 8
joghurt-beeren|Naturjoghurt mit Beeren und Walnüssen|FS|international|5|Sr|joghurt 200, heidelbeere 60, erdbeere 80, walnuss 15, leinsamen 8
skyr-heidelbeere|Skyr mit Heidelbeeren und Mandeln|FS|international|5|Sr|skyr 200, heidelbeere 100, mandel 15, honig 5
quark-obst|Magerquark mit Obst und Leinöl|FS|deutsch|5|Sr|quarkmager 200, milch15 30, apfel 80, orange 80, haselnuss 10, leinoel 5
chia-mango|Chia-Pudding mit Mango|FS|international|10|Sr|haferdrink 120, kokosmilch 50, chia 25, mango 120, kokosraspel 5
smoothie-bowl|Smoothie-Bowl mit Beeren und Kernen|F|international|10|Sr|banane 100, himbeere 80, heidelbeere 60, haferdrink 100, hafer 25, kuerbiskern 10, kokosraspel 5
smoothie-gruen|Grüner Smoothie mit Spinat und Banane|FS|international|5|Gr:7fb24a|spinat 60, banane 100, apfel 80, orange 80, ingwer 3, leinsamen 5
shake-buttermilch|Buttermilch-Beeren-Shake|FS|international|5|Gr:d98bb0|buttermilch 250, erdbeere 100, banane 60
hirsebrei-birne|Hirsebrei mit Birne|F|deutsch|25|S|hirse 50, milch15 200, birne 120, mandel 12, honig 5, zimt 1
quinoa-fruehstueck|Quinoa-Brei mit Apfel und Nüssen|F|international|20|S|quinoa 50, mandeldrink 180, apfel 100, haselnuss 15, ahornsirup 8, zimt 1
haferpfannkuchen|Bananen-Hafer-Pfannkuchen|F|international|15|T|hafer^P 50, banane 100, ei^- 55, milch15 50, heidelbeere 60, rapsoel 6
buchweizen-pfannkuchen|Buchweizen-Pfannkuchen mit Himbeeren|FM|international|20|T|buchweizen^P 60, ei^- 55, milch15 100, himbeere 80, joghurt 50, ahornsirup 8, rapsoel 6
vollkornpfannkuchen|Vollkorn-Pfannkuchen mit Apfelmus|FM|deutsch|25|T|vollkornmehl^P 60, milch15 120, ei^- 55, apfelmus 120, rapsoel 8
griessbrei-kirschen|Grießbrei mit Kirschen|FS|deutsch|15|S|griess 40, milch15 250, sauerkirsche 120, zucker 10
milchreis|Milchreis mit Zimt und Zucker|FMS|deutsch|35|S|risottoreis 60, milch 300, zucker 15, butter 3, zimt 1
ruehrei-gemuese|Rührei mit Gemüse und Vollkornbrot|FA|deutsch|15|T|ei^R 110, paprika 60, zucchini 60, vollkornbrot 50, fruehlingszwiebel 15, rapsoel 6, salz .5
omelett-spinat-feta|Omelett mit Spinat und Feta|FMA|mediterran|15|T|ei^O 110, spinat 100, feta 30, zwiebel 20, olivenoel 6, salz .2
shakshuka|Shakshuka|FMA|orientalisch|25|P|tomatendose 200, ei 110, paprika 100, zwiebel 50, fladenbrot^- 60, petersilie 5, olivenoel 8, knoblauch 3, kreuzkuemmel 1, salz .8
tofu-ruehrei|Tofu-Rührei mit Gemüse|FA|international|15|T|tofu^R 150, tomate 60, paprika 60, spinat 40, vollkornbrot 50, fruehlingszwiebel 15, rapsoel 6, kurkuma 1, salz .6
brot-huettenkaese|Vollkornbrot mit Hüttenkäse und Tomate|FA|deutsch|5|Br|vollkornbrot 100, huettenkaese 100, tomate 100, schnittlauch 5
brot-avocado-ei|Vollkornbrot mit Avocado und Ei|FA|international|10|B|vollkornbrot 100, avocado 70, ei 55, tomate 60, zitronensaft 3, salz .3
brot-hummus|Vollkornbrot mit Hummus und Gurke|FA|orientalisch|5|Br|vollkornbrot 100, hummus 60, gurke 80, paprika 50
brot-erdnuss-banane|Vollkornbrot mit Erdnussmus und Banane|FS|international|5|Br|vollkornbrot 100, erdnussmus 25, banane 80
brot-kaese|Vollkornbrot mit Gouda und Paprika|FA|deutsch|5|Br|vollkornbrot 100, gouda 40, paprika 80, radieschen 30, butter 5
brot-raeucherlachs|Vollkornbrot mit Räucherlachs|FA|deutsch|5|Br|vollkornbrot 100, raeucherlachs 50, frischkaese 25, gurke 60, dill 2
brot-quark-marmelade|Vollkornbrot mit Quark und Marmelade|F|deutsch|5|Br|vollkornbrot 100, quarkmager 60, marmelade 20
fruehstuecksei|Vollkornbrötchen mit gekochtem Ei|F|deutsch|10|B|vollkornbroetchen 60, ei 55, tomate 60, butter 5, salz .3
marmeladenbroetchen|Brötchen mit Butter und Marmelade|F|deutsch|5|Br|broetchen 60, marmelade 25, butter 10
croissant-marmelade|Croissant mit Marmelade|F|französisch|5|Tr|croissant 60, marmelade 20
wurstbroetchen|Brötchen mit Salami und Käse|FA|deutsch|5|Br|broetchen 60, salami 25, gouda 25, butter 8
schokotoast|Toast mit Nuss-Nougat-Creme|FS|international|5|Br|toast 50, nussnougat 30
brezel-butter|Butterbrezel|FS|deutsch|5|Br|brezel 85, butter 15
# Suppen und Eintöpfe
linseneintopf|Linseneintopf mit Gemüse|MA|deutsch|40|U:9a6a38|linse 70, moehre 80, sellerie 50, lauch 50, kartoffel 120, zwiebel 40, petersilie 5, rapsoel 6, essig 5, bruehe 3
linseneintopf-wuerstchen|Linseneintopf mit Würstchen|MA|deutsch|40|U:9a6a38|linse 65, moehre 60, sellerie 40, lauch 40, kartoffel 100, wiener 90, zwiebel 40, rapsoel 5, bruehe 3.5
kartoffelsuppe|Kartoffelsuppe mit Gemüse|MA|deutsch|35|U:e8c96c|kartoffel 250, moehre 60, lauch 50, sellerie 40, zwiebel 40, milch15 60, petersilie 5, rapsoel 6, bruehe 3
kartoffelsuppe-wiener|Kartoffelsuppe mit Würstchen und Sahne|MA|deutsch|35|U:e8c96c|kartoffel 250, moehre 50, lauch 40, wiener 90, zwiebel 40, sahne^- 30, rapsoel 5, bruehe 4
kuerbissuppe|Kürbissuppe mit Ingwer und Kokosmilch|MA|international|30|U:ee8b22|kuerbis^- 300, moehre^- 60, zwiebel^- 40, kokosmilch 60, kuerbiskern 10, ingwer 5, rapsoel 5, bruehe 3
tomatensuppe|Tomatensuppe mit Basilikum und Brot|MA|italienisch|25|U:d8412c|tomatendose^- 300, zwiebel^- 50, moehre^- 40, vollkornbrot^- 50, basilikum 5, olivenoel 8, knoblauch 3, bruehe 2.5
gemuesesuppe|Klare Gemüsesuppe|MA|deutsch|30|U:e6c766|moehre 80, lauch 50, sellerie 40, kohlrabi 60, blumenkohl 60, erbsen 40, kartoffel 100, petersilie 5, rapsoel 4, bruehe 3
minestrone|Minestrone mit weißen Bohnen|MA|italienisch|35|U:d0572f|tomatendose^- 150, zucchini 70, moehre 60, staudensellerie 40, weissebohne 80, nudel 30, zwiebel 40, parmesan 8, basilikum 4, olivenoel 8, knoblauch 3, bruehe 2.5
erbseneintopf|Erbseneintopf|MA|deutsch|60|U:9a9a3c|erbsetrocken 75, kartoffel 120, moehre 60, lauch 40, sellerie 40, zwiebel 40, rapsoel 6, bruehe 3
huehnersuppe|Hühnersuppe mit Nudeln|MA|deutsch|60|U:ecc85a|haehnchen^w 100, moehre 70, lauch 50, sellerie 50, nudel 35, petersilie 5, bruehe 3.5
brokkolisuppe|Brokkolisuppe mit Mandeln|MA|international|25|U:93b255|brokkoli 250, kartoffel^- 100, zwiebel^- 40, milch15 80, frischkaese 20, mandel 8, rapsoel 5, bruehe 2.5
moehrensuppe|Möhren-Ingwer-Suppe mit Orange|MA|international|30|U:f0932b|moehre^- 250, kartoffel^- 60, zwiebel^- 40, orange^- 60, kokosmilch 30, koriander 4, ingwer 6, rapsoel 5, bruehe 2.5
mercimek|Türkische rote Linsensuppe|MA|orientalisch|30|U:d98a2f|linserot^- 70, moehre^- 50, zwiebel^- 50, tomatenmark 15, fladenbrot^- 40, minze 3, olivenoel 8, zitronensaft 8, knoblauch 3, kreuzkuemmel 1, bruehe 2.5
borschtsch|Borschtsch mit Roter Bete|MA|osteuropäisch|60|U:a11d4a|rotebete 150, weisskohl 100, moehre 50, kartoffel 100, zwiebel 40, rindgulasch 70, saurerahm 25, tomatenmark 10, rapsoel 5, dill 3, bruehe 2.5
pho|Vietnamesische Nudelsuppe mit Rind|MA|asiatisch|35|U:d9b06a|reisnudel 60, rindersteak 90, sprossen 60, pakchoi 50, fruehlingszwiebel 25, koriander 5, limettensaft 8, chili 3, ingwer 5, fischsauce 8, bruehe 1.5
misosuppe|Misosuppe mit Tofu und Pilzen|MAS|asiatisch|15|U:cfa66a|tofu 100, shiitake 40, spinat 30, fruehlingszwiebel 15, nori 2, miso 18
tomkha|Tom Kha mit Hähnchen|MA|asiatisch|30|U:f1e2c4|haehnchen^w 110, champignon 80, kokosmilch^- 120, reis^- 45, zwiebel 30, koriander 5, limettensaft 10, ingwer 8, chili 4, fischsauce 8
chili-con-carne|Chili con Carne|MA|mexikanisch|45|S|rinderhack 110, kidney 120, mais 50, tomatendose 200, paprika 70, zwiebel 50, reis^- 40, rapsoel 5, knoblauch 3, chili 3, kreuzkuemmel 1, salz 1
chili-sin-carne|Chili sin Carne|MA|mexikanisch|40|S|kidney 130, linse 35, mais 60, tomatendose 220, paprika 80, zwiebel 50, vollkornreis^- 40, rapsoel 7, knoblauch 3, chili 3, kreuzkuemmel 1, salz 1
kohleintopf|Weißkohleintopf mit Kartoffeln|MA|deutsch|45|U:d6c272|weisskohl 200, kartoffel 150, moehre 70, zwiebel 40, petersilie 5, rapsoel 6, kreuzkuemmel .5, bruehe 3
gruenkohleintopf|Grünkohleintopf mit weißen Bohnen|MA|deutsch|50|U:7d9a4c|gruenkohl 180, kartoffel 180, weissebohne 80, zwiebel 50, rapsoel 8, senf 5, bruehe 3
bohneneintopf|Grüner Bohneneintopf mit Rindfleisch|MA|deutsch|50|U:b9b56a|bohnengruen 200, kartoffel 150, moehre 60, rindgulasch 80, zwiebel 40, rapsoel 4, bruehe 3
wirsingeintopf|Wirsingeintopf mit Linsen|MA|deutsch|45|U:b9b56a|wirsing 200, kartoffel 150, moehre 60, linse 40, zwiebel 40, rapsoel 7, bruehe 3
gulaschsuppe|Gulaschsuppe|MA|osteuropäisch|90|U:a63a20|rindgulasch 130, kartoffel 120, paprika 100, zwiebel 80, roggenbrot^- 40, tomatenmark 15, rapsoel 6, paprikapulver 2, bruehe 3
spargelsuppe|Spargelcremesuppe|MA|deutsch|35|U:efe6b8|spargel 250, milch15 100, sahne^- 30, mehl 12, schnittlauch 3, butter 8, bruehe 3
gazpacho|Gazpacho|MAS|spanisch|15|Ur:dd4a30|tomate^- 250, gurke 80, paprika 80, weissbrot^- 30, zwiebel 20, olivenoel 10, weinessig 5, knoblauch 2, salz .8
zwiebelsuppe|Französische Zwiebelsuppe|MA|französisch|50|U:b07a35|zwiebel 250, weissbrot 40, bergkaese 25, weisswein 30, butter 8, bruehe 4
fischsuppe|Mediterrane Fischsuppe|MA|mediterran|40|U:d8642f|kabeljau^w 120, garnele 50, tomatendose^- 150, fenchel 80, kartoffel 100, zwiebel 40, petersilie 5, weisswein 30, olivenoel 8, knoblauch 3, bruehe 2
pichelsteiner|Pichelsteiner Eintopf|MA|deutsch|75|U:c79a4a|rindgulasch 60, schweinefilet^w 50, kartoffel 150, moehre 70, sellerie 50, lauch 40, weisskohl 80, zwiebel 40, petersilie 4, rapsoel 5, bruehe 3
kaese-lauch-suppe|Käse-Lauch-Suppe mit Hackfleisch|MA|deutsch|30|U:ecd9a0|lauch 120, hackgemischt 110, frischkaese^- 70, sahne^- 40, zwiebel 30, weissbrot^- 40, rapsoel 4, bruehe 4
harira|Marokkanische Kichererbsensuppe|MA|orientalisch|40|U:c9602b|kichererbse 100, linse 30, tomatendose^- 180, staudensellerie 40, moehre 40, zwiebel 50, koriander 5, petersilie 5, zitronensaft 8, olivenoel 8, kurkuma 1, zimt .3, bruehe 2
pilzsuppe|Pilzcremesuppe|MA|deutsch|30|U:c9a880|champignon 200, kartoffel^- 80, zwiebel^- 40, milch15 120, frischkaese^- 20, petersilie 4, rapsoel 6, bruehe 2.5
# Salate und Bowls
griechischer-salat|Griechischer Bauernsalat|MA|griechisch|15|Sr|tomate 150, gurke 120, paprikagruen 70, feta 60, olive 20, zwiebel 20, vollkornbrot^- 50, olivenoel 12, weinessig 5, oregano .5
linsensalat-feta|Linsensalat mit Feta|MA|mediterran|30|S|linse 65, tomate 80, paprika 60, feta 40, fruehlingszwiebel 20, petersilie 8, olivenoel 10, balsamico 8, salz .4
quinoa-salat|Quinoa-Salat mit Minze und Kichererbsen|MA|orientalisch|25|S|quinoa 65, gurke 80, tomate 80, paprika 60, kichererbse 60, petersilie 10, minze 4, zitronensaft 10, olivenoel 10, salz .7
couscous-salat|Couscous-Salat|MA|orientalisch|15|S|couscous 65, tomate 80, gurke 70, paprika 60, petersilie 10, zitronensaft 10, tomatenmark 10, olivenoel 10, salz .8
taboule|Taboulé mit Bulgur und viel Petersilie|MA|orientalisch|25|S|bulgur 55, petersilie 40, tomate 120, fruehlingszwiebel 25, minze 8, zitronensaft 15, olivenoel 12, salz .7
kichererbsensalat|Kichererbsensalat mit Avocado|MA|mediterran|15|Sr|kichererbse 150, avocado 70, tomate 100, gurke 80, zwiebel 20, petersilie 8, zitronensaft 10, olivenoel 6, salz .6
nudelsalat-gemuese|Vollkorn-Nudelsalat mit Rucola|MA|italienisch|25|S|vollkornnudel 70, tomate 100, paprika 60, rucola 30, mozzarella^w 40, olive 15, olivenoel 10, balsamico 8, salz .7
nudelsalat-mayo|Nudelsalat mit Mayonnaise|MA|deutsch|25|S|nudel 75, mayo^- 35, leberkaese^w 40, gewuerzgurke 40, erbsen 30, mais 30, joghurt^- 20, salz .6
kartoffelsalat-bruehe|Kartoffelsalat mit Brühe und Gurke|MA|deutsch|35|S|kartoffel^s 250, gurke 60, zwiebel 30, schnittlauch 4, rapsoel 10, essig 10, senf 5, bruehe 2, salz .3
kartoffelsalat-mayo|Kartoffelsalat mit Mayonnaise|MA|deutsch|35|S|kartoffel^s 220, mayo^- 40, gewuerzgurke 40, ei^- 30, zwiebel 20, salz .8
salat-haehnchen|Bunter Salat mit Hähnchenbrust|MA|international|20|S|haehnchen 130, romana 80, tomate 80, gurke 80, paprika 60, moehre 40, vollkornbrot^- 40, sonnenblumenkern 8, olivenoel 10, balsamico 8, salz .7
caesar|Caesar Salad mit Hähnchen|MA|amerikanisch|20|S|romana 130, haehnchen 110, parmesan 20, weissbrot^w 30, mayo^- 20, joghurt^- 20, zitronensaft 5, olivenoel 5, sardelle 4
nizza|Nizza-Salat mit Thunfisch und Ei|MA|französisch|25|S|thunfischdose 90, ei 55, bohnengruen 80, kartoffel 120, tomate 80, kopfsalat 60, olive 15, zwiebel 15, olivenoel 10, weinessig 5, salz .3
feldsalat-birne|Feldsalat mit Birne und Walnüssen|MA|deutsch|15|Sr|feldsalat 80, birne 100, walnuss 20, ziegenkaese 30, vollkornbrot^- 50, walnussoel 8, balsamico 6, salz .3
rotebete-salat|Rote-Bete-Salat mit Apfel und Walnüssen|MA|deutsch|15|Sr|rotebete 180, apfel 80, walnuss 20, feta 30, petersilie 4, rapsoel 6, balsamico 8, salz .3
moehrensalat|Möhren-Apfel-Rohkost|MAS|deutsch|10|Sr|moehre^n 150, apfel 80, haselnuss 10, zitronensaft 10, rapsoel 7, salz .2
krautsalat|Krautsalat|MA|deutsch|15|Sr|weisskohl 180, moehre^n 40, zwiebel 15, rapsoel 10, essig 10, zucker 4, salz .8
gurkensalat|Gurkensalat mit Joghurt und Dill|MAS|deutsch|10|Sr|gurke 200, joghurt 60, zwiebel 10, dill 5, zitronensaft 5, rapsoel 4, salz .6
caprese|Tomate-Mozzarella mit Basilikum|MA|italienisch|10|Tr|tomate 200, mozzarella 90, basilikum 8, olivenoel 10, balsamico 5, salz .5
melone-feta|Wassermelonen-Salat mit Feta und Minze|MAS|mediterran|10|Sr|wassermelone 250, feta 50, gurke 60, minze 5, olivenoel 6, limettensaft 5
buddha-bowl|Buddha-Bowl mit Süßkartoffel|MA|international|35|S|suesskartoffel 150, kichererbse 100, spinat 40, avocado 50, rotkohl 50, moehre 50, quinoa 35, tahini 12, zitronensaft 8, olivenoel 5, salz .6
poke-lachs|Poké-Bowl mit rohem Lachs|MA|asiatisch|25|S|risottoreis 65, lachsroh^w 100, avocado 50, gurke 60, edamame 40, moehre 30, sesam 4, nori 1, sojasauce 12, sesamoel 3
tofu-bowl|Tofu-Bowl mit Edamame und Sesam|MA|asiatisch|25|S|tofu 130, vollkornreis 55, edamame 50, moehre 50, rotkohl 50, gurke 50, sesam 6, sojasauce 12, rapsoel 6, ingwer 3
falafel-bowl|Falafel-Bowl mit Joghurtsoße|MA|orientalisch|40|S|kichererbsetrocken 55, romana 60, tomate 80, gurke 80, joghurt 60, bulgur 35, zwiebel 25, petersilie 10, tahini^- 8, rapsoel 10, knoblauch 3, kreuzkuemmel 1, salz .9
spinatsalat-ei|Spinatsalat mit Ei und Kürbiskernen|MA|deutsch|15|Sr|spinat 90, ei 110, champignon 50, tomate 60, kuerbiskern 15, vollkornbrot^- 50, rapsoel 8, balsamico 6, salz .5
bohnensalat-thunfisch|Weiße-Bohnen-Salat mit Thunfisch|MA|italienisch|10|Sr|weissebohne 150, thunfischdose 80, tomate 80, zwiebel 25, rucola 20, petersilie 5, olivenoel 10, zitronensaft 8
sommerrollen|Sommerrollen mit Tofu und Erdnuss-Dip|MA|asiatisch|30|Tr|reispapier 40, tofu 80, moehre^n 50, gurke 60, kopfsalat 40, reisnudel 20, erdnussmus 18, minze 4, koriander 4, sojasauce 10, limettensaft 5
burrito-bowl|Burrito-Bowl mit schwarzen Bohnen|MA|mexikanisch|25|S|vollkornreis 55, schwarzebohne 120, mais 50, avocado 60, tomate 80, paprika 60, zwiebel 20, koriander 4, limettensaft 8, rapsoel 5, kreuzkuemmel 1, salz .8
rucola-parmesan|Rucola-Salat mit Parmesan und Tomaten|MA|italienisch|10|Sr|rucola 70, tomate 120, parmesan 25, pinienkern 10, vollkornbrot^- 50, olivenoel 10, balsamico 8
heringssalat|Heringssalat mit Roter Bete|MA|deutsch|20|Sr|bismarck^w 100, rotebete 80, apfel 60, kartoffel 120, gewuerzgurke 30, zwiebel 20, joghurt^- 40, dill 2
sellerie-apfel-salat|Sellerie-Apfel-Salat mit Walnüssen|MA|deutsch|15|Sr|sellerie^n 120, apfel 100, joghurt^- 60, walnuss 18, traube 40, zitronensaft 8, salz .4
# Nudeln, Reis und Getreide
spaghetti-tomate|Vollkornspaghetti mit Tomatensoße|MA|italienisch|20|P|vollkornnudel 90, tomatendose 200, moehre^- 40, zwiebel^- 40, parmesan 12, basilikum 5, olivenoel 8, knoblauch 3, salz 1
bolognese|Spaghetti Bolognese|MA|italienisch|40|P|nudel 90, tomatendose 180, rinderhack 100, moehre^- 40, staudensellerie^- 30, zwiebel^- 40, tomatenmark 10, parmesan 12, basilikum 2, olivenoel 6, salz 1.1
linsen-bolognese|Linsen-Bolognese mit Vollkornnudeln|MA|italienisch|35|P|vollkornnudel 80, tomatendose 200, linserot 50, moehre^- 50, staudensellerie^- 30, zwiebel^- 40, basilikum 4, tomatenmark 10, olivenoel 8, knoblauch 3, salz 1.1
carbonara|Spaghetti Carbonara|MA|italienisch|20|P|nudel 100, speck 50, ei^- 70, parmesan 30, pfeffer .5, salz .6
pesto-pasta|Nudeln mit Basilikumpesto|MA|italienisch|20|P|nudel 90, basilikum 20, tomate 80, parmesan 18, pinienkern 12, olivenoel 16, knoblauch 2, salz .8
pasta-brokkoli|Vollkornnudeln mit Brokkoli und Mandeln|MA|italienisch|20|P|vollkornnudel 80, brokkoli 200, mandel 15, olivenoel 10, knoblauch 5, zitronensaft 5, chili 2, salz 1
pasta-lachs|Nudeln mit Lachs und Spinat|MA|italienisch|25|P|vollkornnudel 75, spinat 120, lachs^w 100, zwiebel 30, frischkaese^- 25, milch15 50, rapsoel 5, zitronensaft 5, salz .9
pasta-thunfisch|Nudeln mit Thunfisch und Tomate|MA|italienisch|20|P|nudel 85, tomatendose 180, thunfischdose 80, olive 10, zwiebel 40, kapern 5, petersilie 4, olivenoel 7, knoblauch 3, salz .6
arrabbiata|Penne all’arrabbiata|MA|italienisch|20|P|nudel 95, tomatendose 220, chili 4, petersilie 4, olivenoel 10, knoblauch 5, salz 1
lasagne|Lasagne mit Hackfleisch|MA|italienisch|75|T|nudel^L 60, hackgemischt^- 100, tomatendose 150, milch 120, gouda^- 40, moehre^- 30, zwiebel^- 30, parmesan 8, butter 10, mehl 8, olivenoel 4, salz 1.2
gemueselasagne|Gemüselasagne mit Ricotta|MA|italienisch|75|T|vollkornnudel^L 55, zucchini 100, aubergine^- 80, paprika 60, spinat 60, tomatendose 150, ricotta^- 50, mozzarella^- 40, zwiebel^- 30, olivenoel 8, salz 1.1
nudelauflauf|Nudelauflauf mit Schinken und Sahne|MA|deutsch|45|P|nudel 80, schinken^w 60, sahne^- 70, gouda 45, erbsen 40, ei^- 30, salz .8
kaesespaetzle|Käsespätzle mit Röstzwiebeln|MA|deutsch|30|P|spaetzle 280, bergkaese 60, zwiebel 60, butter 15, schnittlauch 3, salz .5
linsen-spaetzle|Linsen mit Spätzle|MA|deutsch|45|T|linse 60, spaetzle 180, moehre 40, lauch 30, zwiebel 30, rapsoel 6, essig 8, senf 4, mehl 4, bruehe 2.5
maultaschen|Maultaschen in Brühe|MA|deutsch|20|U:e2bf62|mehl^M 45, hackgemischt^- 60, spinat^- 50, ei^- 25, zwiebel 25, broetchen^- 10, schnittlauch 4, petersilie 3, bruehe 5
pilzrisotto|Pilzrisotto|MA|italienisch|35|P|risottoreis 75, champignon 150, zwiebel^- 40, parmesan 20, petersilie 5, weisswein 30, olivenoel 8, bruehe 3
graupen-kuerbis|Graupenrisotto mit Kürbis und Spinat|MA|italienisch|40|P|gerste 70, kuerbis 180, spinat 40, zwiebel^- 40, parmesan 15, kuerbiskern 8, olivenoel 8, bruehe 2.5
spargelrisotto|Spargelrisotto|MA|italienisch|35|P|risottoreis 70, spargel 200, erbsen 40, zwiebel^- 30, parmesan 18, weisswein 30, butter 6, bruehe 3
gebratener-reis|Gebratener Reis mit Gemüse und Ei|MA|asiatisch|20|P|reis 70, ei^R 55, erbsen 50, moehre^w 60, paprika 50, fruehlingszwiebel 30, sojasauce 14, rapsoel 8, ingwer 3
paella|Paella mit Meeresfrüchten|MA|spanisch|50|P|risottoreis 75, garnele 70, muschel 50, tintenfisch 40, paprika 70, erbsen 40, tomate^- 60, zwiebel^- 40, olivenoel 10, zitronensaft 5, knoblauch 3, kurkuma .5, bruehe 2.5
djuvec|Djuvec-Reis mit Hähnchen|MA|osteuropäisch|35|P|reis 65, haehnchen^w 120, paprika 100, zucchini 60, tomatendose^- 120, erbsen 30, zwiebel 40, rapsoel 7, paprikapulver 2, salz 1.1
paprika-gefuellt|Gefüllte Paprika mit Hackfleisch und Reis|MA|osteuropäisch|60|T|paprika^G 250, rinderhackmager^- 110, reis 45, tomatendose 150, zwiebel^- 40, petersilie 4, rapsoel 5, salz 1.2
paprika-gefuellt-veg|Gefüllte Paprika mit Bulgur und Feta|MA|griechisch|50|T|paprika^G 250, bulgur 45, feta 50, tomatendose 120, zwiebel^- 30, petersilie 6, olivenoel 7, salz .4
polenta-ratatouille|Polenta mit Ratatouille|MA|italienisch|35|P|polenta 65, zucchini 100, aubergine 100, paprika 80, tomatendose^- 120, zwiebel 40, olivenoel 12, knoblauch 3, thymian 1, salz 1.2
couscous-ofengemuese|Couscous mit Ofengemüse und Feta|MA|orientalisch|35|P|couscous 60, kuerbis 100, zucchini 80, paprika 80, feta 40, zwiebel 40, petersilie 5, olivenoel 10, salz .6
gnocchi-tomate|Gnocchi mit Tomaten und Mozzarella|MA|italienisch|20|P|gnocchi 250, tomate 150, mozzarella^w 50, basilikum 5, olivenoel 8, knoblauch 3, salz .5
buchweizen-pilze|Buchweizenpfanne mit Pilzen und Lauch|MA|osteuropäisch|30|P|buchweizen 65, champignon 150, lauch 80, moehre 50, sonnenblumenkern 8, petersilie 6, rapsoel 9, bruehe 2
hirsepfanne|Hirsepfanne mit Gemüse|MA|international|30|P|hirse 65, zucchini 80, paprika 80, moehre 60, kichererbse 60, zwiebel 30, petersilie 5, rapsoel 8, currypulver 1, salz 1
zucchininudeln|Zucchininudeln mit Linsen-Tomaten-Soße|MA|italienisch|25|P|zucchini^n 250, tomatendose 180, linserot 40, zwiebel^- 40, basilikum 4, olivenoel 9, knoblauch 3, salz 1
soba-erdnuss|Soba-Nudeln mit Gemüse und Erdnusssoße|MA|asiatisch|20|P|soba 70, brokkoli 80, moehre 50, paprika 50, erdnussmus^- 22, sesam 4, sojasauce 12, limettensaft 6, rapsoel 4
pad-thai|Pad Thai mit Garnelen|MA|asiatisch|25|P|reisnudel 80, garnele 90, ei^R 45, sprossen 50, fruehlingszwiebel 25, erdnuss 15, koriander 3, sojasauce 12, limettensaft 8, zucker 8, rapsoel 9
bratnudeln|Gebratene Nudeln mit Gemüse|MA|asiatisch|20|P|eiernudel 75, weisskohl 70, moehre 50, paprika 50, sprossen 30, fruehlingszwiebel 20, sojasauce 16, rapsoel 9, ingwer 3
gallo-pinto|Reis mit schwarzen Bohnen (Gallo Pinto)|MA|mexikanisch|25|P|vollkornreis 65, schwarzebohne 130, paprika 60, zwiebel 40, koriander 4, rapsoel 7, knoblauch 3, salz .9
krautnudeln|Krautnudeln|MA|deutsch|35|P|nudel 75, weisskohl 200, zwiebel 50, rapsoel 10, zucker 2, paprikapulver 1, kreuzkuemmel .5, salz 1.1
# Curry, Wok und Orient
dal|Linsen-Dal mit Spinat und Reis|MA|indisch|30|S|linserot 70, spinat 80, tomatendose 80, vollkornreis 45, kokosmilch 40, zwiebel 40, koriander 3, ingwer 5, knoblauch 4, rapsoel 6, kurkuma 1, kreuzkuemmel 1, salz 1.1
chana-masala|Kichererbsen-Curry (Chana Masala)|MA|indisch|30|S|kichererbse 160, tomatendose 150, spinat 50, zwiebel 60, reis 50, koriander 4, ingwer 5, knoblauch 4, rapsoel 8, currypulver 2, salz .9
gemuese-curry|Gemüsecurry mit Kokosmilch|MA|indisch|30|S|blumenkohl 80, moehre 60, paprika 60, erbsen 50, zucchini 60, kokosmilch 60, vollkornreis 55, zwiebel 40, cashew 10, ingwer 5, currypulver 2, rapsoel 5, salz 1
thai-curry|Rotes Thai-Curry mit Hähnchen|MA|asiatisch|30|S|haehnchen^w 120, kokosmilch 110, paprika 80, bohnengruen 60, reis 60, zwiebel 30, basilikum 4, chili 3, ingwer 4, limettensaft 5, fischsauce 6, rapsoel 4
suesskartoffel-curry|Süßkartoffel-Linsen-Curry|MA|indisch|35|S|suesskartoffel 160, linserot 50, spinat 50, kokosmilch 60, tomatendose 80, zwiebel 40, koriander 3, ingwer 5, knoblauch 3, currypulver 2, rapsoel 6, salz 1.1
palak-tofu|Spinat-Curry mit Tofu (Palak Tofu)|MA|indisch|30|S|spinat 220, tofu 130, tomate 60, vollkornreis 45, zwiebel 50, joghurt 40, ingwer 5, knoblauch 4, rapsoel 8, kreuzkuemmel 1, kurkuma 1, salz 1
butter-chicken|Butter Chicken mit Reis|MA|indisch|40|S|haehnchen^w 130, tomatendose 120, sahne 50, reis 65, joghurt^- 30, zwiebel^- 40, koriander 2, butter 18, ingwer 4, knoblauch 3, currypulver 2, salz 1.3
tandoori|Tandoori-Hähnchen mit Gurkenjoghurt|MA|indisch|35|T|haehnchen 150, vollkornreis 55, joghurt 100, gurke 100, zwiebel 30, paprikapulver 2, currypulver 2, zitronensaft 8, ingwer 4, knoblauch 3, rapsoel 5, salz 1
wok-tofu|Wok-Gemüse mit Tofu|MA|asiatisch|25|P|vollkornreis 55, tofu 150, brokkoli 100, moehre 60, paprika 60, zuckerschote 50, sesam 4, sojasauce 14, ingwer 4, knoblauch 3, rapsoel 8
wok-rind|Rindfleisch mit Brokkoli aus dem Wok|MA|asiatisch|25|P|reis 60, rindersteak^w 120, brokkoli 180, paprika 50, zwiebel 30, sojasauce 14, maisstaerke 3, ingwer 4, knoblauch 3, rapsoel 8
suess-sauer|Hähnchen süß-sauer|MA|asiatisch|30|P|reis 65, haehnchen^w 120, ananas 80, paprika 80, zwiebel 40, moehre 40, ketchup^- 20, zucker 12, essig 10, sojasauce 10, maisstaerke 5, rapsoel 9
sushi-lachs|Sushi mit rohem Lachs|MA|asiatisch|45|Tr|risottoreis^U 80, lachsroh 90, gurke 30, avocado 25, nori^- 4, ingwer 5, sesam 2, sojasauce 14, essig 8, zucker 4
sushi-gemuese|Gemüse-Sushi mit Avocado und Gurke|MA|asiatisch|45|Tr|risottoreis^U 80, avocado 50, gurke 50, moehre 30, tofu 40, nori^- 5, sesam 4, sojasauce 12, essig 8, zucker 4
teriyaki-lachs|Teriyaki-Lachs mit Pak Choi|MA|asiatisch|25|T|lachs 125, pakchoi 180, vollkornreis 55, sesam 4, sojasauce 14, honig 6, ingwer 4, knoblauch 2, rapsoel 3
bibimbap|Bibimbap mit Rind und Ei|MA|asiatisch|35|S|reis 65, rinderhackmager 80, ei 55, spinat 60, moehre^n 50, sprossen 50, gurke 40, chili 3, sesam 3, sojasauce 14, sesamoel 5
falafel-brot|Falafel im Fladenbrot|MA|orientalisch|35|T|fladenbrot 110, kichererbsetrocken 45, tomate 50, kopfsalat 30, rotkohl 30, joghurt 40, zwiebel^- 20, petersilie 8, tahini^- 8, rapsoel 12, salz .7
doener|Döner Kebab im Fladenbrot|MA|orientalisch|10|T|fladenbrot 140, rinderhack 110, kopfsalat 30, rotkohl 30, tomate 40, gurke 30, zwiebel 20, joghurt 40, mayo^- 15, rapsoel 5, salz 1.5
koefte|Köfte mit Bulgur und Joghurt|MA|orientalisch|35|T|rinderhackmager^K 120, bulgur 55, joghurt 60, tomate 80, gurke 60, zwiebel^- 30, petersilie 10, olivenoel 6, kreuzkuemmel 1, knoblauch 2, salz 1.2
tajine|Gemüse-Tajine mit Couscous|MA|orientalisch|45|P|couscous 50, kichererbse 100, moehre 80, zucchini 80, suesskartoffel 80, aprikosetrocken 15, zwiebel 40, tomatendose^- 80, mandel 8, olivenoel 9, kreuzkuemmel 1, kurkuma 1, zimt .5, salz 1
aubergine-gefuellt|Gefüllte Aubergine mit Tomaten|MA|orientalisch|50|T|aubergine^G 250, tomate 120, zwiebel 60, paprika 40, fladenbrot 50, petersilie 8, olivenoel 14, knoblauch 5, salz 1
moussaka|Moussaka|MA|griechisch|90|T|aubergine 150, kartoffel^s 100, lammhack 90, tomatendose 100, milch 80, zwiebel^- 40, feta 25, butter 6, mehl 6, olivenoel 10, salz 1
souvlaki|Souvlaki mit Tzatziki und Salat|MA|griechisch|30|T|schweinefilet^w 140, joghurtgriech 70, gurke 80, tomate 100, romana 50, fladenbrot 50, zwiebel 20, olivenoel 9, zitronensaft 5, knoblauch 3, oregano .5, salz 1
gyros|Gyros mit Pommes und Tzatziki|MA|griechisch|30|T|schweinebraten^h 160, pommes 150, joghurtgriech 60, gurke 40, zwiebel 30, rapsoel 8, knoblauch 3, salz 2
ramen|Ramen mit Ei und Schweinefleisch|MA|asiatisch|40|U:c98d4a|eiernudel 90, schweinebraten 70, ei 55, mais 30, sprossen 30, fruehlingszwiebel 20, nori 2, miso 15, sojasauce 16, rapsoel 3, bruehe 3
fruehlingsrollen|Frittierte Frühlingsrollen|MA|asiatisch|40|T|mehl^F 50, weisskohl^- 60, moehre^- 40, schweinehack^- 50, sprossen^- 30, kopfsalat 20, chili 2, rapsoel 20, sojasauce 10, zucker 6
tempeh-pfanne|Tempeh-Pfanne mit Erdnuss und Pak Choi|MA|asiatisch|25|P|vollkornreis 50, tempeh 110, pakchoi 150, paprika 60, erdnussmus^- 15, sojasauce 10, limettensaft 6, ingwer 4, knoblauch 3, rapsoel 6
hummus-teller|Hummus-Teller mit Gemüse und Fladenbrot|MAS|orientalisch|10|Tr|hummus 100, moehre 60, gurke 60, paprika 60, fladenbrot 60, kichererbse 20, olivenoel 4
# Fisch und Meeresfrüchte
lachs-brokkoli|Ofenlachs mit Brokkoli und Kartoffeln|MA|deutsch|30|T|lachs 130, brokkoli 200, kartoffel 200, zitronensaft 8, dill 2, rapsoel 6, salz 1
lachs-linsen|Lachs auf Linsengemüse|MA|französisch|35|T|lachs 125, linse 60, moehre^w 50, lauch 40, staudensellerie 30, petersilie 4, rapsoel 5, senf 5, balsamico 5, salz .9
kabeljau-ofengemuese|Kabeljau mit Ofengemüse|MA|mediterran|35|T|kabeljau 160, zucchini 100, tomate 100, paprika 80, kartoffel 150, zitronensaft 8, olivenoel 10, thymian 1, salz 1.1
seelachs-spinat|Seelachs mit Spinat und Kartoffeln|MA|deutsch|30|T|seelachs 150, spinat 180, kartoffel 200, zwiebel^- 30, milch15 40, rapsoel 8, salz 1.1
forelle-mandel|Forelle mit Mandeln und Kartoffeln|MA|deutsch|30|T|forelle 160, kartoffel 200, kopfsalat 50, mandel 15, petersilie 4, butter 8, mehl 8, zitronensaft 8, rapsoel 5, salz 1
rotbarsch-tomate|Rotbarsch mit Tomaten und Oliven|MA|mediterran|30|T|rotbarsch 160, tomate 150, bohnengruen 100, kartoffel 150, olive 15, zwiebel 30, kapern 3, olivenoel 8, knoblauch 3, salz .4
makrele-brot|Geräucherte Makrele auf Vollkornbrot|MA|deutsch|5|Br|vollkornbrot 100, makrelegeraeuchert 70, gurke 60, rotebete^s 50, zwiebel 10, meerrettich 4
sardinen-salat|Sardinen mit Tomatensalat|MA|mediterran|10|Tr|sardine 85, tomate 180, vollkornbrot 60, zwiebel 20, petersilie 5, olivenoel 5, weinessig 5, salz .2
garnelen-zucchini|Garnelenpfanne mit Zucchini und Reis|MA|mediterran|25|P|vollkornreis 55, garnele 140, zucchini 150, tomate 100, petersilie 5, olivenoel 9, zitronensaft 6, knoblauch 4, salz .9
muscheln|Miesmuscheln in Weißweinsud|MA|französisch|30|S|muschel 150, moehre 40, lauch 40, staudensellerie 40, zwiebel 30, weissbrot^- 50, petersilie 6, weisswein 80, olivenoel 6, knoblauch 3
matjes|Matjes mit Pellkartoffeln|MA|deutsch|30|T|matjes 100, kartoffel^k 220, apfel 50, joghurt 50, saurerahm^- 30, zwiebel 30, gewuerzgurke 25, dill 2
thunfisch-sandwich|Thunfisch-Sandwich|MA|amerikanisch|10|Br|vollkornbrot 100, thunfischdose 70, tomate 40, gurke 30, kopfsalat 20, joghurt^- 20, mayo^- 10, zwiebel^- 8
fischstaebchen|Fischstäbchen mit Kartoffelpüree und Erbsen|MA|deutsch|30|T|fischstaebchen 150, kartoffel^p 200, erbsen 120, milch15 50, butter 6, rapsoel 6, salz .7
backfisch-pommes|Backfisch mit Pommes und Remoulade|MA|deutsch|20|T|seelachs^f 150, pommes 160, mehl 30, mayo 30, gewuerzgurke 10, rapsoel 15, salz 1.6
# Fleischgerichte
haehnchen-ofengemuese|Hähnchenbrust mit Ofengemüse|MA|mediterran|40|T|haehnchen 150, zucchini 100, paprika 100, kartoffel 150, zwiebel 40, olivenoel 10, rosmarin 1, salz 1.1
haehnchen-reis-brokkoli|Hähnchen mit Reis und Brokkoli|MA|international|30|T|haehnchen 150, vollkornreis 65, brokkoli 180, sojasauce 6, rapsoel 7, knoblauch 2, salz .6
putengeschnetzeltes|Putengeschnetzeltes mit Champignons|MA|deutsch|30|T|pute^w 140, champignon 150, vollkornreis 60, joghurt 40, zwiebel^- 40, sahne^- 20, petersilie 5, mehl 4, rapsoel 6, salz 1.1
huehnerfrikassee|Hühnerfrikassee mit Reis|MA|deutsch|45|T|haehnchen^w 130, spargel 80, champignon 60, erbsen 60, reis 65, milch15 80, mehl 10, butter 8, zitronensaft 4, salz 1.2
fajitas|Hähnchen-Fajitas|MA|mexikanisch|25|T|weizentortilla 90, haehnchen^w 120, paprika 100, avocado 40, tomate 60, zwiebel 40, joghurt 30, limettensaft 5, chili 2, rapsoel 6, kreuzkuemmel 1, salz .8
steak-ofenkartoffel|Rindersteak mit Ofenkartoffel und Salat|MA|amerikanisch|45|T|rindersteak 170, kartoffel^k 250, kopfsalat 60, tomate 80, quarkmager 50, schnittlauch 4, essig 4, rapsoel 10, salz 1.1
hack-gemuese-pfanne|Hackfleisch-Gemüse-Pfanne|MA|mediterran|25|S|rinderhackmager 130, zucchini 120, paprika 100, champignon 80, zwiebel 40, feta 25, tomatenmark 15, rapsoel 6, salz .9
schweinefilet-bohnen|Schweinefilet mit grünen Bohnen|MA|deutsch|35|T|schweinefilet 150, bohnengruen 200, kartoffel 200, zwiebel^- 20, thymian 1, rapsoel 9, salz 1.1
lamm-bohnen|Lamm mit grünen Bohnen und Kartoffeln|MA|mediterran|50|T|lammkeule 150, bohnengruen 200, kartoffel 200, zwiebel 30, knoblauch 4, rosmarin 1, olivenoel 9, salz 1.1
rehragout|Rehragout mit Rotkohl und Klößen|MA|deutsch|90|T|reh 150, rotkohl 180, kartoffelkloss 150, champignon^- 50, zwiebel^- 40, moehre^- 30, cranberry 8, rotwein 40, rapsoel 7, salz 1.2
leber-apfel|Leber mit Apfel, Zwiebeln und Püree|MA|deutsch|30|T|rindleber 120, apfel 80, zwiebel 80, kartoffel^p 200, milch15 50, butter 5, mehl 6, rapsoel 8, salz 1
frikadellen|Frikadellen mit Kartoffeln und Möhren|MA|deutsch|40|T|hackgemischt^K 130, kartoffel 200, moehre 180, broetchen^- 15, ei^- 15, zwiebel^- 25, petersilie 4, butter 5, rapsoel 8, salz 1.3
klopse|Königsberger Klopse|MA|deutsch|50|T|hackgemischt^K 130, kartoffel 200, rotebete^s 80, sahne 40, broetchen^- 15, ei^- 15, zwiebel^- 25, kapern 10, mehl 8, butter 8, sardelle 4, bruehe 3
rouladen|Rinderrouladen mit Rotkohl|MA|deutsch|120|T|rindersteak 150, rotkohl 180, kartoffel 200, gewuerzgurke^- 30, speck^- 15, zwiebel^- 40, senf 8, rapsoel 7, salz 1.1
gulasch-nudeln|Rindergulasch mit Nudeln|MA|osteuropäisch|120|T|rindgulasch 150, nudel 75, zwiebel 100, paprika 80, tomatenmark 15, rapsoel 7, paprikapulver 3, salz 1.3
sauerbraten|Sauerbraten mit Rotkohl und Klößen|MA|deutsch|180|T|rindgulasch^f 160, kartoffelkloss 180, rotkohl 180, apfel^- 30, zwiebel^- 40, rosine 8, weinessig 10, zucker 5, rapsoel 6, salz 1.6
kohlrouladen|Kohlrouladen mit Kartoffeln|MA|deutsch|75|T|weisskohl^G 200, hackgemischt^- 110, kartoffel 200, broetchen^- 12, ei^- 12, zwiebel^- 30, speck 8, tomatenmark 10, rapsoel 6, salz 1.2
spargel-schinken|Spargel mit Schinken und Hollandaise|MA|deutsch|35|T|spargel 350, schinken 80, kartoffel 200, ei^- 20, petersilie 3, butter 25, salz .8
schweinebraten|Schweinebraten mit Knödeln und Sauerkraut|MA|deutsch|150|T|schweinebraten 180, semmelknoedel 160, sauerkraut 150, zwiebel^- 30, rapsoel 4, salz 1.4
schnitzel-pommes|Schnitzel mit Pommes|MA|deutsch|30|T|schweineschnitzel 150, pommes 180, kopfsalat 20, paniermehl 25, ei^- 20, mehl 8, zitronensaft 5, rapsoel 22, salz 1.6
zuercher|Zürcher Geschnetzeltes mit Rösti|MA|deutsch|40|T|kalb^w 140, kartoffel^P 250, champignon 80, sahne 70, zwiebel^- 30, petersilie 3, weisswein 40, mehl 4, butter 18, salz 1.5
gruenkohl-kassler|Grünkohl mit Kassler und Wurst|MA|deutsch|90|T|gruenkohl 220, kassler 120, bratwurst 60, kartoffel 200, zwiebel^- 40, hafer^- 8, senf 8, rapsoel 8, bruehe 2
bratwurst-sauerkraut|Bratwurst mit Sauerkraut und Püree|MA|deutsch|30|T|bratwurst 130, sauerkraut 180, kartoffel^p 200, milch 50, senf 10, butter 8, salz .6
currywurst|Currywurst mit Pommes|MA|deutsch|20|T|bratwurst^s 150, pommes 180, ketchup 60, currypulver 2, salz .8
leberkaese|Leberkäse mit Spiegelei und Kartoffelsalat|MA|deutsch|30|T|leberkaese 150, kartoffel^s 200, ei 55, zwiebel 20, rapsoel 12, essig 8, senf 8, bruehe 2
brathaehnchen|Halbes Hähnchen mit Pommes|MA|deutsch|20|T|haehnchenschenkel 250, pommes 160, ketchup 20, paprikapulver 2, rapsoel 3, salz 2.2
hamburger|Hamburger|MA|amerikanisch|20|B|broetchen 80, rinderhack^K 125, tomate 30, kopfsalat 15, gewuerzgurke 15, zwiebel 15, ketchup 20, mayo^- 12, salz .8
cheeseburger-pommes|Cheeseburger mit Pommes|MA|amerikanisch|25|T|broetchen^b 80, rinderhack^K 125, pommes 150, gouda 25, ketchup 25, mayo 20, gewuerzgurke 15, zwiebel^- 10, salz 1.2
hotdog|Hot Dog|MA|amerikanisch|10|B|broetchen 60, wiener 60, gewuerzgurke 20, zwiebel 10, ketchup^- 20, mayo^- 15, senf 8
toast-hawaii|Toast Hawaii|MA|deutsch|15|B|toast 60, schinken 50, ananas^s 70, gouda^- 40, butter 5
strammer-max|Strammer Max|MA|deutsch|10|B|roggenbrot 80, schinkenroh 40, ei 110, gewuerzgurke 20, butter 6, rapsoel 4
bauernfruehstueck|Bauernfrühstück|MA|deutsch|25|T|kartoffel^s 250, ei^R 110, speck 30, zwiebel 40, gewuerzgurke 30, schnittlauch 3, rapsoel 8, salz .6
flammkuchen|Flammkuchen mit Speck und Zwiebeln|MA|französisch|30|P|mehl^o 90, saurerahm 80, speck 50, zwiebel 60, rapsoel 6, salz .6
pizza-salami|Pizza Salami|MA|italienisch|30|P|pizzateig 220, tomatendose 80, mozzarella 80, salami 45, olivenoel 6, oregano .5, salz .5
# Vegetarisch und Gemüse
pellkartoffeln-quark|Pellkartoffeln mit Kräuterquark und Leinöl|MA|deutsch|25|T|kartoffel^k 300, quarkmager 180, radieschen 40, zwiebel^- 15, milch15 30, schnittlauch 8, petersilie 5, leinoel 10, salz .9
ofengemuese-joghurt|Ofengemüse mit Kräuterjoghurt|MA|international|45|T|kuerbis 120, moehre 80, rotebete 80, pastinake 70, kartoffel 100, joghurt 100, zwiebel 40, petersilie 5, olivenoel 12, thymian 1, salz 1.1
linsenbratlinge|Linsen-Bratlinge mit Salat|MA|international|35|T|linserot^K 70, romana 60, tomate 60, joghurt 40, hafer^- 25, moehre^- 50, zwiebel^- 30, petersilie 6, rapsoel 10, kreuzkuemmel 1, salz 1
haferbratlinge|Hafer-Gemüse-Bratlinge mit Kräuterquark|MA|deutsch|35|T|hafer^K 55, quarkmager 80, gurke 60, moehre 60, zucchini^- 60, ei^- 55, zwiebel^- 30, petersilie 5, rapsoel 9, salz 1
gruenkernbratlinge|Grünkern-Bratlinge mit Tomatensalat|MA|deutsch|45|T|dinkel^K 60, tomate 150, ei^- 30, zwiebel 40, moehre^- 40, petersilie 6, rapsoel 10, weinessig 5, bruehe 1.5, salz .5
zucchinipuffer|Zucchinipuffer mit Joghurt-Dip|MA|griechisch|30|T|zucchini^P 220, joghurt 80, feta^- 25, ei^- 55, mehl 25, fruehlingszwiebel 20, dill 3, rapsoel 10, knoblauch 2, salz .7
kartoffelpuffer|Kartoffelpuffer mit Apfelmus|MA|deutsch|35|T|kartoffel^P 280, apfelmus 150, ei^- 25, zwiebel^- 25, mehl 10, rapsoel 22, salz 1
spinat-spiegelei|Spinat mit Kartoffeln und Spiegelei|MA|deutsch|25|T|spinat 220, kartoffel 220, ei 110, zwiebel^- 30, milch15 40, rapsoel 8, salz .9
senfeier|Senfeier mit Kartoffeln|MA|deutsch|30|T|ei 110, kartoffel 220, milch15 120, kopfsalat 40, petersilie 4, mehl 10, butter 8, senf 15, bruehe 1.5
gruene-sosse|Frankfurter Grüne Soße mit Eiern|MA|deutsch|30|T|kartoffel^k 250, ei 110, joghurt 80, saurerahm^- 40, petersilie 15, schnittlauch 10, spinat 10, dill 5, senf 4, zitronensaft 4, salz .9
spargel-quark|Spargel mit Kartoffeln und Kräuterquark|MA|deutsch|35|T|spargel 350, kartoffel 200, quarkmager 120, radieschen 30, schnittlauch 8, petersilie 5, rapsoel 8, salz 1
blumenkohl-tahini|Ofen-Blumenkohl mit Tahini und Granatapfel|MA|orientalisch|40|T|blumenkohl 300, kichererbse 80, granatapfel 40, tahini 18, petersilie 6, zitronensaft 8, olivenoel 10, kreuzkuemmel 1, salz .9
blumenkohl-auflauf|Blumenkohl-Kartoffel-Auflauf|MA|deutsch|50|S|blumenkohl 250, kartoffel 150, milch 100, gouda 35, mehl 8, butter 6, salz .9
kartoffelgratin|Kartoffelgratin mit Sahne|MA|französisch|60|S|kartoffel^s 280, sahne 100, milch 50, bergkaese 35, butter 5, knoblauch 2, salz 1.2
quiche-lauch|Lauchquiche|MA|französisch|60|T|mehl^L 45, lauch 130, kopfsalat 40, ei^- 60, sahne^- 40, milch 40, gouda^- 30, butter 22, salz .7
ratatouille|Ratatouille mit Vollkornbrot|MA|französisch|40|S|aubergine 120, zucchini 120, paprika 100, tomate 150, vollkornbrot^- 60, zwiebel 50, olivenoel 13, knoblauch 4, thymian 1, salz 1
zucchini-gefuellt|Gefüllte Zucchini mit Hirse und Feta|MA|griechisch|45|T|zucchini^G 280, hirse 40, feta 45, tomate 80, zwiebel^- 30, petersilie 5, olivenoel 8, salz .5
parmigiana|Auberginen-Auflauf (Parmigiana)|MA|italienisch|60|P|tomatendose 180, aubergine 250, mozzarella 70, parmesan 15, basilikum 5, olivenoel 15, knoblauch 3, salz .8
suesskartoffel-bohnen|Ofen-Süßkartoffel mit schwarzen Bohnen|MA|mexikanisch|50|T|suesskartoffel^G 280, schwarzebohne 100, mais 40, avocado 50, tomate 50, fruehlingszwiebel 15, koriander 3, limettensaft 6, olivenoel 5, kreuzkuemmel 1, salz .8
halloumi-gemuese|Gemüsepfanne mit Halloumi|MA|orientalisch|25|S|halloumi 80, zucchini 120, paprika 100, aubergine 80, tomate 80, bulgur 40, zwiebel 30, minze 3, olivenoel 8, salz .2
kichererbsen-spinat|Kichererbsen-Spinat-Pfanne|MA|spanisch|20|S|kichererbse 170, spinat 200, tomate 100, zwiebel 40, vollkornbrot^- 40, olivenoel 10, zitronensaft 6, knoblauch 4, kreuzkuemmel 1, salz .7
bohnen-tomate|Weiße Bohnen in Tomatensoße|MA|griechisch|30|S|weissebohne 180, tomatendose 200, moehre 40, zwiebel 40, vollkornbrot^- 50, petersilie 4, olivenoel 9, knoblauch 3, thymian 1, salz .3
rosenkohl-pfanne|Rosenkohl-Kartoffel-Pfanne mit Walnüssen|MA|deutsch|30|S|rosenkohl 220, kartoffel 200, walnuss 18, zwiebel 40, senf 5, rapsoel 9, salz 1
kuerbis-feta-blech|Kürbis vom Blech mit Feta und Kichererbsen|MA|mediterran|40|T|kuerbis 250, kichererbse 90, feta 45, zwiebel 40, kuerbiskern 10, olivenoel 10, rosmarin 1, salz .4
tofu-bohnen|Grüne Bohnen mit Sesam-Tofu|MA|asiatisch|25|P|vollkornreis 50, bohnengruen 200, tofu 150, sesam 10, sojasauce 12, knoblauch 3, rapsoel 6
tofu-geschnetzeltes|Tofu-Geschnetzeltes mit Pilzen|MA|international|30|T|tofu 150, champignon 150, vollkornreis 55, zwiebel^- 40, sojadrink 80, petersilie 5, maisstaerke 4, senf 5, rapsoel 7, bruehe 1.5, salz .4
sellerieschnitzel|Sellerieschnitzel mit Kartoffelsalat|MA|deutsch|40|T|sellerie^f 200, kartoffel^s 200, zwiebel 20, paniermehl 25, ei^- 25, mehl 8, essig 8, senf 4, rapsoel 16, bruehe 1.5, salz .5
pilze-knoedel|Pilzragout mit Semmelknödeln|MA|deutsch|45|T|champignon 200, semmelknoedel 160, pfifferling 50, sahne 40, zwiebel^- 40, petersilie 6, mehl 4, butter 6, bruehe 2
wrap-hummus|Gemüse-Wrap mit Hummus|MA|orientalisch|10|Tr|weizentortilla^W 70, hummus 50, moehre^n 50, gurke 50, paprika 50, kopfsalat 30, kichererbse 40
quesadilla|Quesadilla mit Bohnen und Käse|MA|mexikanisch|20|T|weizentortilla^O 100, gouda^- 50, kidney 70, mais 30, paprika 50, fruehlingszwiebel 15, joghurt 30, rapsoel 4, salz .3
tacos-bohnen|Tacos mit schwarzen Bohnen|MA|mexikanisch|25|T|maistortilla^O 80, schwarzebohne 130, avocado 50, tomate 80, rotkohl 40, zwiebel 20, koriander 4, limettensaft 8, rapsoel 5, kreuzkuemmel 1, salz .7
bohnen-burger|Kidneybohnen-Burger|MA|amerikanisch|30|B|vollkornbroetchen 80, kidney^K 110, hafer^- 20, tomate 40, kopfsalat 20, gewuerzgurke 15, zwiebel 20, ketchup^- 15, rapsoel 8, salz .3
tortilla-espanola|Spanische Kartoffel-Tortilla|MA|spanisch|40|T|kartoffel^- 220, ei^O 130, kopfsalat 50, tomate 60, zwiebel^- 50, olivenoel 14, salz 1
pizza-gemuese|Vollkornpizza mit Gemüse|MA|italienisch|45|P|vollkornmehl^o 90, tomatendose 90, mozzarella 60, paprika 60, champignon 50, zucchini 50, rucola 20, olivenoel 8, hefe 2, salz 1.2
pizza-margherita|Pizza Margherita|MA|italienisch|30|P|pizzateig 220, tomatendose 90, mozzarella 100, basilikum 4, olivenoel 7, salz .5
kaiserschmarrn|Kaiserschmarrn mit Apfelmus|MS|deutsch|25|T|mehl^h 60, milch 100, ei^- 110, apfelmus 100, rosine 15, zucker 20, butter 18
# Brotzeit und Kleinigkeiten
abendbrot-kaese|Abendbrot mit Käse und Rohkost|A|deutsch|10|Br|roggenbrot 100, emmentaler 40, gurke 80, radieschen 40, gewuerzgurke 20, butter 8
abendbrot-schinken|Vollkornbrot mit Kochschinken und Gurke|A|deutsch|5|Br|vollkornbrot 100, schinken 50, gurke 80, tomate 60, butter 5
abendbrot-leberwurst|Graubrot mit Leberwurst|A|deutsch|5|Br|roggenbrot 100, leberwurst 50, gewuerzgurke 40, senf 4
avocado-brot|Avocado-Brot mit Kürbiskernen|FAS|international|10|Br|vollkornbrot 80, avocado 80, tomate 50, kuerbiskern 10, zitronensaft 4, salz .4
bruschetta|Bruschetta|AS|italienisch|10|Br|weissbrot 70, tomate 150, basilikum 4, olivenoel 9, knoblauch 2, salz .5
kraeuterquark-sticks|Kräuterquark mit Gemüsesticks|AS|deutsch|10|Tr|quarkmager 150, moehre^i 80, gurke^i 80, paprika^i 80, milch15 20, schnittlauch 5, petersilie 4, leinoel 4, salz .5
hummus-sticks|Gemüsesticks mit Hummus|AS|orientalisch|10|Tr|hummus 60, moehre^i 80, gurke^i 80, kohlrabi^i 80
edamame-snack|Edamame mit Salz|AS|asiatisch|8|S|edamame 120, salz .6
# Snacks und Süßes
apfel|Apfel|S|international|1|Tr|apfel 150
banane|Banane|S|international|1|Tr|banane 120
orange|Orange|S|international|2|Tr|orange 150
obstsalat|Obstsalat|FS|international|10|Sr|apfel 70, orange 70, banane 50, kiwi 60, traube 50, zitronensaft 4
apfel-mandelmus|Apfel mit Mandelmus|S|international|3|Tr|apfel 150, mandelmus 15
nuesse|Eine Handvoll Nüsse|S|international|1|Sr|walnuss 9, mandel 8, haselnuss 8
studentenfutter|Studentenfutter|S|deutsch|1|Sr|mandel 10, cashew 8, walnuss 8, rosine 14
joghurt-honig|Joghurt mit Honig und Walnüssen|FS|griechisch|3|Sr|joghurt 150, walnuss 15, honig 10
quark-himbeer|Himbeerquark|FS|deutsch|5|Sr|quarkmager 150, himbeere 100, joghurt^- 30, honig 6
rote-gruetze|Rote Grütze mit Joghurt|S|deutsch|20|S|sauerkirsche 60, himbeere 60, johannisbeere 40, joghurt 80, zucker 12, maisstaerke 6
bratapfel|Bratapfel mit Nüssen|S|deutsch|30|T|apfel^A 180, joghurt 50, haselnuss 12, rosine 8, honig 5, zimt .5
dattelkugeln|Dattel-Nuss-Kugeln|S|international|15|Tr|dattel^K 30, mandel^- 12, hafer^- 8, kakao 3, kokosraspel 2
popcorn|Selbst gemachtes Popcorn|S|amerikanisch|8|S|popcorn 25, rapsoel 5, salz .3
dunkle-schokolade|Dunkle Schokolade, drei Stücke|S|international|1|Tr|schokodunkel 20
milchschokolade|Milchschokolade, halbe Tafel|S|international|1|Tr|schokomilch 50
chips|Kartoffelchips, eine Schale|S|international|1|Sr|chips 50
vanilleeis|Vanilleeis, zwei Kugeln|S|international|2|Sr|vanilleeis 100
apfelkuchen|Apfelkuchen|S|deutsch|60|T|mehl^L 35, apfel 90, butter 18, zucker 18, ei^- 10
kaesekuchen|Käsekuchen|S|deutsch|70|T|quark^L 75, mehl 18, sahne^- 10, ei^- 20, zucker 22, butter 14
schokokuchen|Schokoladenkuchen|S|deutsch|50|T|schokodunkel^L 15, mehl 25, ei^- 18, zucker 25, butter 18, kakao 3
waffeln|Waffeln mit Puderzucker|S|deutsch|20|T|mehl^P 45, milch 50, ei^- 35, zucker 15, butter 22
# Getränke
kaffee|Kaffee, schwarz|FS|international|3|G:3b2314|kaffee 200
kaffee-milch|Kaffee mit Milch|FS|international|3|G:a47148|kaffee 180, milch15 30
cappuccino|Cappuccino|FS|italienisch|3|G:c69c6d|kaffee 60, milch15 120
kakao|Heißer Kakao|FS|international|5|G:7b4a2b|milch15 200, zucker 12, kakao 6
milch-glas|Glas Milch|FS|international|1|Gr:fbfaf4|milch15 200
gruener-tee|Grüner Tee|FS|asiatisch|3|G:c9cf7a|gruentee 250
orangensaft|Glas Orangensaft|FS|international|2|Gr:f6a21a|orangensaft 200
apfelschorle|Apfelschorle|MAS|deutsch|1|Gr:f0cf6b|apfelsaft 150
cola|Cola, 0,33 l|MAS|amerikanisch|1|Gr:3a1a10|cola 330
bier|Bier, 0,5 l|AS|deutsch|1|Gr:e7a81e|bier 500
rotwein|Glas Rotwein|AS|italienisch|1|Gr:6d1026|rotwein 200
`;
