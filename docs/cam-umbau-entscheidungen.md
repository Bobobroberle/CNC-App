# CAM wie ein CAD-Programm: Entscheidungen des Betreibers (Stand 30.11.2026)

Gesammelt im Gespräch; **gebaut ist bisher nur Stufe 1** (Punkte 2, 3 und 4 unten, siehe „Stufen“), alles andere noch nicht. Vor jedem Bau gilt DESIGN.md §11.3 (Layouts braucht die Freigabe des Betreibers). Die Layoutseite mit den maßstäblichen Zeichnungen ist das Artefakt „CAM Layout-Varianten“ (https://claude.ai/artifact/LpMnY4pdsx7beiEc84LxRV, Stand 2). Die Zahlen darin sind aus den gemessenen Kästen der gebauten App gerechnet (Tablet 1138 × 712, Maschinenbildschirm 800 × 600, iPad hochkant 820 × 1180), nicht am fertigen Bild gemessen.

## Beschlossen

1. **Bedienung der Tischfläche.** Ein Tipp wählt aus. Ein Zug von etwas, das kein ausgewähltes Teil und kein Griff ist, zieht einen Rahmen. Nur ein ausgewähltes Teil oder ein Griff lässt sich greifen und verschieben. Die Ansicht bewegt man mit zwei Fingern, dem Mausrad, der mittleren Maustaste und mit festen Knöpfen (Hand, Plus, Minus, Einpassen). Die Leertaste scheidet aus, sie ist PAUSE. Die Chips „Mehrfach“ und „Rahmen“ entfallen; Umschalt/Strg bleibt am Rechner. In der Code-Lage ist „nur ein ausgewähltes Teil lässt sich greifen“ heute **nicht** gebaut: `TableView.grab` wählt ein Teil schon beim Aufsetzen und verschiebt es.
2. **Mehrfach anordnen.** Lebende Vorschau (Geister auf dem Tisch) für Spalten × Reihen × Abstand. Obergrenze **600 Elemente insgesamt**, darüber wird abgelehnt, der Hinweis nennt die Zahlen. Nach dem Raster ist **nichts** ausgewählt (nicht das ganze Ergebnis). **Gebaut in Stufe 1** unter dem Namen „Raster“ (die Faltkarte „Mehrfach anordnen“ und die Kachel „Lochraster“ entfallen; alte Lochraster-Zeichnungen und -Dateien lesen weiter): lebende Vorschau, Grenze 600 Stücke (Spalten × Reihen, das Original zählt), nichts ausgewählt danach.
3. **Positionskreuz auf dem Tisch.** Schneller (Statusberichte 10 Hz statt 200 ms Abfrage), nie über die gemeldete Position hinaus gerechnet. **Gebaut in Stufe 1:** Statusbericht alle 100 ms (`STATUS_INTERVAL_MS`), das Kreuz auf einer eigenen Schicht über dem Tisch (ein Bericht malt nur die Schicht), und Gleiten auf den neuesten Bericht zu (lineares Gleiten über ein Bericht-Intervall, nie darüber hinaus, höchstens ein Intervall Verzögerung, nie extrapoliert; Folgen, Idle/Hold/Alarm, reduzierte Bewegung und große Sprünge zeigen sofort).
4. **Override.** Der Bereich von FluidNC, 10–200 %, wird übernommen (vorher 50–150 % nach DESIGN.md §5; **gebaut in Stufe 1**, DESIGN.md §5 sagt es jetzt auch: die Knöpfe −10/+10 stoppen am Rand und sagen warum, „100 %“ ist ein Tipp von jedem Wert aus). Die Bemerkung „bei 190 % gestoppt“ ist ungeklärt: im Code steht keine Grenze von 190 % (gelesen, nicht an der Maschine geprüft).
5. **Nullpunkte.** Ein Modell mit zwei Nullpunkten: Maschinen-Nullpunkt und Nullpunkt. Die Zeichnung hat keinen dritten. Beschriftetes Achsenkreuz („Nullpunkt G54“) auf dem Tisch, graue Pfeile mit farbigen Buchstaben X und Y. Das CAM-Werkzeug heißt „Bezugspunkt der Zeichnung“ und zeigt nur, wo die Teile liegen; die Maschine schreibt weiter nur Einrichten. Die Nullpunkt-Knöpfe, die heute per Tippen schreiben, werden Halten-Knöpfe. Fund: nach „Ziel antippen“ stehen zwei Halten-Knöpfe für denselben Punkt auf dem Bildschirm, die an **verschiedene** Stellen schreiben (`ZeroTool.tsx` gegen `SetZeroCard.tsx`).
6. **„G-Code erzeugen“** wandert in den Streifen unten rechts.
7. **Layout M** (aus den Entwürfen A, B, C gemischt): Zeichenwerkzeuge links als Symbolspalte, eine feste Eigenschaftsleiste oben (die heutige Auswahlleiste, nur verschoben), Hand/Plus/Minus/Einpassen rechts, Streifen unten (Hinweiszeile, Nullpunkt, Fangen, Anzeigen, Probleme, Teile, „G-Code erzeugen“), Teile-Liste und Eigenschaftenfenster als Schubladen auf Wunsch. Keine Mini-Leiste am Teil (in einem Feld aus 200 Langlöchern eine Fehlbedienung).
8. **Symbole statt Text** für die Zeichenelemente. Die Eigenschaften in einem schmalen Fenster nach dem Vorbild von Estlcam: Name links, Wert rechts, darunter ein Raster aus Symbolknöpfen. Die farbigen Wertfelder von Estlcam werden nicht übernommen (Farbe bleibt bedeutungstragend).
9. **Zielgrößen ohne Handschuhe.** Der Betreiber trägt keine Handschuhe; die Handschuhe in DESIGN.md §1 und §11 und in der Projektbeschreibung sind nicht seine Angabe. **44 px** für Symbolleisten und Fenster auf Tablet und Desktop (bisher 48), **48 px** auf dem Maschinenbildschirm (bisher 56). Nichts darunter. Das schließt Jog-Tasten und Bedienelemente der Maschine ein: für PAUSE, NOT-HALT und die gehaltenen Knöpfe ist das eigens zu prüfen, bevor die Zahl dort gilt.

10. **Werkzeugleiste** links senkrecht auf dem Tablet, unten als Band auf dem Maschinenbildschirm (ok). **Kopf** auf dem Maschinenbildschirm in der CAM einzeilig (dem Betreiber war es egal; Empfehlung übernommen, abweichend von DESIGN.md §4: dort muss die Statusleiste überall gleich sein). **Ein Finger auf leerer Fläche zieht den Rahmen**, mit der Geräte-Einstellung „ein Finger: Rahmen | Ansicht“ als Rückfall (ja).

## Gezeichnet, Antwort steht aus

- Panel in der CAM: zu (Eigenschaften und Teile als Schubladen auf Wunsch, 60 % freie Bildfläche am Tablet) oder dauerhaft als Spalte (43 %; die Leiste oben verliert dann Fräser und Duplizieren an die Spalte). Die Zeichnungen stehen in der Layoutseite, Stand 3.
- Das kurze Wort neben dem Tiefenwert („Standard“, „Farbe A“, „eigener Wert“, „verschieden“, „nicht gefräst“; dazu das Zurücksetzen bei einem eigenen Wert), damit klar ist, woher die Zahl kommt. Gezeichnet in sechs Zuständen.
- Einrichten mit derselben Platzidee: die beiden Kopfzeilen des Bildes (118 px) werden schwebende Symbolleisten, die Spalte rechts 320 statt 384 px, der Ablauf „Nullpunkt setzen“ mit dem Halten-Knopf und die Fußleiste mit Jog bleiben. Bild 41 % statt 30 %. Skizze, nicht gebaut.

## Offen (nach der Antwort des Betreibers erst beschließen)

- Ausnahme in DESIGN.md §7 („Icons immer mit Label“) für die Zeichenwerkzeuge: der Name steht in der Hinweiszeile, sobald die Funktion gewählt ist, beim langen Drücken und mit einem Schalter „Beschriftungen zeigen“.
- „Bei 190 % gestoppt“: wo stand der Override, was hat gebremst?

## Was beim Bau in DESIGN.md und CLAUDE.md anzupassen ist

- §5 Override 10–200 % (erledigt in Stufe 1); §7 Icons (neue Ausnahme für die Zeichenwerkzeuge); Zielgrößen 44/48 px (`--target` in `theme.css`, `shell.css`; die Tests prüfen ≥ 47.5 und ≥ 55.5 px: 18 e2e-Dateien und `test/theme.test.ts`); §4 und `shellParts('cam')`: die CAM bekommt Leisten auf dem Bild (ein Teil `chrome`); die Regel „in der CAM nur das CAM und die Statusleiste“ wird umformuliert; die Dateien `docs/ipad.md` und CLAUDE.md zum Ein-Finger-Schieben.
- Die Quick-Search-Anker (`cam-multi`, `cam-draw` als letzte Anker der Ketten) und die Regeln `revealDecision` R1–R7, die feste Kopfhöhe `--cam-pinned` und die gehaltene Zeile `hold()` ändern sich.

## Reihenfolge, wie sie die Prüfer empfohlen haben

0. Obergrenze 600 mit Ablehnung, Vorschau für Raster (aus einem eigenen Zustand, nie aus `generate()`), beschriftete Nullpunkt-Marker. Keine Layoutänderung.
1. Gesten (Rahmen statt Chips, Ziehen wie beschlossen, Doppeltipp zum Einpassen weiterreichen, mittlere Maustaste, Ansichtsknöpfe).
2. Feste Auswahlleiste (mit den Einsätzen für Einpassen, `tableBox`, `inViewSpot` nur für die CAM).
3. Symbolspalte und Ansichtsknöpfe, dann die rechte Gruppe mit Anordnen-Palette.
4. Teile-Schublade mit Gruppen gleicher Teile.
5. Nullpunkt-Werkzeug, nur „Lesart 1“ (zeigt, wo die Teile liegen), Beschriftungen im DRO, Halten statt Tippen.
6. Später: „Gruppe betreten“ für DXF-Konturen, Schublade standardmäßig zu, ein echtes Raster-Objekt (Projektformat).

Messen vor dem Bau: 600 Geister pro Tastendruck, Ziehen von 600 gewählten Teilen, `generate()` für 600 Teile (gemessen sind bisher nur 300 Umrisse mit Stegen: 256 ms), der Maschinenbildschirm als ganzer Kasten (bisher aus zwei Sheet-Zeilen abgeleitet, jetzt gemessen: 776 × 383 px bei zweizeiligem Kopf).

## Ungetestet

Zwei-Finger-Schieben auf dem Maschinenbildschirm, Safari auf dem iPad, ein Feld aus 200 Langlöchern mit Vorschau, die englischen Beschriftungen in den neuen Breiten.

## Bau freigegeben (30.11.2026): Stufen und Annahmen

Der Betreiber hat „bau drauf los“ gesagt, Stand 2 M als Basis, das Raster als allgemeine Funktion mit Vorschau ohne Verzögerung, alles flüssig inklusive der Ist-Position, und alle Punkte der Ideenliste (die Einträge mit ★) übernommen. Spiegeln gibt es schon (an Ort und Stelle, ↔ und ↕); die Spiegelkopie kommt als Rang 7 des Katalogs.

**Annahmen, wo er nicht geantwortet hat (Empfehlung übernommen, er kann sie ändern):** Panel in der CAM zu, Eigenschaften und Teile als Schubladen auf Wunsch; das kurze Wort neben dem Tiefenwert bleibt; die Symbol-Ausnahme in DESIGN.md mit Hinweiszeile, Name beim langen Drücken und einem Schalter „Beschriftungen zeigen“; Einrichten erst nach der CAM.

**Annahmen beim Raster (Stufe 1, der Betreiber kann sie ändern):** ein Maß für beide Richtungen (Abstand oder Rastermaß); die 600 zählen Stücke, nicht Konturen (eine Gruppe aus 5 Konturen erreicht die 2000 der Projektdatei zuerst, dann lehnt der Plan mit den Zahlen ab); die Ausdehnung des Ergebnisses ist auf 20 m begrenzt (`MAX_EXTENT`, in X oder Y; darüber lehnt der Plan mit der Größe und der Grenze ab); sind alle gewählten Teile ausgeblendet, ist das Raster abgelehnt (wie beim Ausrichten, obwohl „Duplizieren“ ausgeblendete Teile kopiert), bei einer gemischten Auswahl werden ausgeblendete Teile mitkopiert und der Abstand von den sichtbaren gemessen; die Ansicht fährt beim Öffnen und beim Tippen heraus, bis das ganze Raster zu sehen ist, solange kein Finger oder Rad die Ansicht in diesem Öffnen genommen hat; ab 50 hinzukommenden Teilen sagt das Panel, dass Anwenden einen Moment dauern kann (50 stammt aus einem Lauf mit Software-Darstellung).

**Stufen:**
1. Flüssig und Raster: Fräsen mit laufendem Job, Bearbeitungsweg der CAM, Zeichnen des Tisches, Statusbericht 10 Hz und das Positionskreuz, Override 10–200 %, das Raster als allgemeine Funktion mit lebender Vorschau (Grenze 600), die Kachel „Lochraster“ entfällt. **Gebaut**; ganzer e2e-Lauf, `pnpm check` und Commit stehen noch aus.
2. Gesten: Rahmen statt Chips, nur das ausgewählte Teil lässt sich greifen, Ansichtsknöpfe, Trefferanzeige beim Ziehen des Rahmens (cam-sel15), Geräte-Einstellung „ein Finger: Rahmen | Ansicht“.
3. Layout M: Symbolspalte links, feste Eigenschaftsleiste, Streifen unten mit Hinweiszeile, Schubladen, Zielgrößen 44/48 px, einzeiliger Kopf auf dem Maschinenbildschirm, DESIGN.md anpassen.
4. Nullpunkt-Modell: beschriftetes Achsenkreuz, Halten statt Tippen, ein Ablauf, „Bezugspunkt der Zeichnung“.
5. CAD-Kern 1: Punktfang (★), Entwurf sichern (★), Verschieben um Maß, Bezugspunkt, Rohteil im CAM (★) und Ausrichten am Rohteil (★ cam-sel11), Spiegelkopie.
6. CAD-Kern 2: Versatzkontur (★ cam-cont2), Verbinden, Vereinigen und Abziehen, Linienzug (★ cam-draw1), in freie Konturen umwandeln, Knoten.
7. Die übrigen ★: Anordnen im Kreis (cam-arr1), Reihenfolge durch Ziehen (cam-arr4), Schriftmuster (cam-font1), Ausgabe SVG/DXF (cam-io1), Planfräsen (cam-path10), Fase mit V-Fräser (cam-path15), Anfahrbögen (cam-path3), Trochoidal (cam-path9), Tasten für Gruppieren und Ausrichten (cam-sel10), Teile sperren (cam-sel5), gleiche Art wählen (cam-sel7), Zeit und Materialverbrauch (cam-sim2), Eilgang gestrichelt zeigen (cam-sim4 – nachträglich in der Merkliste mit ★ markiert), Scan-Geschwindigkeit vorab messen (scan-a).

Jede Stufe: Umsetzung durch Agenten, unabhängige Prüfung, `pnpm check`, ganzer e2e-Lauf, Commit, Push, Zip und Prüfsumme, Merkliste, Bericht.
