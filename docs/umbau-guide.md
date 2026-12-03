# Umbau nach DESIGN.md – Stand und Zuordnung

## Umbau 2 (beschlossen, in Stufen): sechs Bereiche statt fünf Schritte

Entscheidung des Betreibers nach der unabhängigen Bewertung (`bewertung/`): Die fünf festen Schritte werden durch sechs
Bereiche ersetzt, im Zeichnen/CAM ist nur das CAM zu sehen (seit Stufe 3.2 des CAM-Umbaus mit eigenen Leisten und Fenstern auf dem Bild, s. „Umbau des CAM-Layouts“), die Kette „Weiter: …“ entfällt, der Startbildschirm bleibt.
Plan, Layout und Risiken: `bewertung/plan-bereichs-oberflaeche.md`. **Stand: Stufe 0 (Text), Stufe 1 (Plätze), Stufe 2 (CAM-Fokus) und Stufe 3 (angedockte Hauptaktion) sind erledigt;
Der Code zeigt sechs Reiter. Die Abschnitte „Etappe 11–13“ und „Wo liegt was?“ weiter unten
nennen noch die Namen ①–⑤ des früheren Stands – die Tabelle oben sagt, wo diese jetzt liegen.**

| Bisher (Code) | Künftig | Hinweis |
|---|---|---|
| ① Job | **Job** | Programm, Zuletzt verwendet, SD-Karte, Werkstück, Extras |
| ① Job, Ansicht Zeichnen (`ui.drawing`) | **Zeichnen/CAM** (`cam`) | nur CAM und Statusleiste; seit Stufe 3.2 mit Spalte, Leiste, Streifen und Fenstern (Layout M) |
| ② Werkzeuge | **Fräsen**, Ansicht Prüfen | Werkzeuge des Jobs |
| ③ Einrichten | **Einrichten & Fahren** (`setup`) | Nullpunkt · Antasten · Kamera · Ausrichten |
| ④ Prüfen | **Fräsen**, Ansicht Prüfen | Startklar-Liste, Simulation, Zeitleiste |
| ⑤ Fräsen | **Fräsen**, Ansicht Fräsen (`run`) | Start bleibt Halten, Sperre bleibt |
| Service & Diagnose, Einstellungen (Nebenbereiche) | **Service**, **Einstellungen** (Reiter) | Ansichten wie bisher |
| Werkzeugliste, Konsole | Hauptmenü | unverändert |

Stufen: **0** Text (diese Änderung) · **1** Plätze (`cam` neu, Reiter statt Stepper, `tools`/`check` in `run`, gespeicherter Platz mit Rückfall,
Kette „Weiter“ aus der Aktionsleiste, Schnellsuche und Tests nachgezogen) · **2** CAM-Fokus (Bühnenwerkzeuge, Ablauf-Karten, Jog-Knopf, Laufleiste, Kamera-Einblendung im CAM aus) ·
**3** angedockte Hauptaktion je Panel. Jede Stufe nur nach Freigabe, mit eigenem Commit; alle e2e-Projekte (desktop, tablet, ipad) und `pnpm check` grün; Screenshots bei 1280 und 800 px.

Umgesetzt in Stufe 1 (mit den Entscheidungen des Betreibers, `bewertung/entscheidungen.md` 21–24): kurze Reiternamen (Job · CAM ·
Einrichten · Fräsen · Service · Einstellungen; bis 1100 px behält nur der aktuelle sein Wort); in der Ansicht *Prüfen* unten
rechts keine Primäraktion; die Aktionsleiste kennt kein „Weiter“ mehr, Strg+→ ist weg; das CAM öffnet über `openCam()` und
ändert nie das Programm unter einem laufenden Job (`store/underway.ts`) – ein fremdes Programm ersetzt nur der Knopf
„Zeichnung auf den Tisch legen“.

Abweichungen vom Guide, die damit entfallen oder sich ändern: „genau eine Primäraktion unten rechts“ (jetzt: wo es eine gibt), „⑤ startet erst, wenn nichts blockiert“
(jetzt: der Start in Fräsen bleibt gesperrt, solange etwas blockiert), „Leertaste/Strg+→ nächster Schritt“ (die Taste entfällt mit der Kette).

Die Oberfläche wird nach dem UX-/HMI-Guide [`DESIGN.md`](../DESIGN.md) umgebaut. Stores, Bibliotheken
und Pakete bleiben; umgebaut werden Informationsarchitektur, Rahmen (Shell) und Designsystem. Der
Umbau lief in drei Etappen (11, 12 und 13 – alle gebaut). Dieses Dokument sagt, **wo jede bisherige
Karte jetzt liegt**, wo vom Guide abgewichen wurde, wie die Abnahme je Bildschirm ausfiel und was
noch aussteht.

## Etappe 11 (erledigt): Designsystem, Shell, Start

Schritte 1–3 der Reihenfolge aus §11.2 des Guides.

- **Tokens und Themes** (`apps/control/src/styles/theme.css`): die Farben aus §7 (Blau als Akzent,
  Grün/Amber/Rot/Violett mit fester Bedeutung, Achsfarben), Radius 8 px (Bedienelemente) und 12 px
  (Karten), Tiefe über Flächenhelligkeit statt Schatten, Inter für die Oberfläche und JetBrains Mono
  (im Bundle, offline) für G-Code und Konsole, Tabellenziffern. **Dunkel** ist Standard, **Hell**
  kommt dazu (_Einstellungen → Maschine → Darstellung_, wird gemerkt). Die Bühnenbilder (Canvas,
  three.js) haben ihre `--stage-*`-Farben je Theme. Ein Test rechnet die Kontraste beider Themes
  nach (Text ≥ 7:1, Bedienelemente ≥ 4,5:1).
- **Komponenten** (`apps/control/src/ui/`, coss ui bleibt die Basis): neu sind `stepper`,
  `status-badge`, `dro`, `toast`, `tooltip` (Tipp-Hinweis mit dem Grund an gesperrten
  Schaltflächen), `sheet` (Bottom Sheet), `numpad`. Der Button hat die Varianten des Guides
  (primär blau, sekundär neutral; Rot nur für NOT-HALT und Störung).
- **Shell** (`App.tsx`): Statusleiste (`StatusBar.tsx`) · Zeile der Schritte (`NavRow.tsx`) ·
  Hauptfläche mit einklappbarem Kontext-Panel · Aktionsleiste (`ActionBar.tsx`) mit genau einer
  Primäraktion unten rechts.
- **Start** (`StartScreen.tsx`): Zustand groß, eine Empfehlung „Als Nächstes“ (`lib/next.ts`),
  aktueller/letzter Job mit den fünf Schritten, Werkzeug und Material, letzte Meldung,
  Schnellzugriffe.
- **PAUSE und NOT-HALT** oben rechts, mit Abstand. PAUSE = Vorschub halten, ein Tipp, nie gesperrt;
  Leertaste pausiert, solange sich etwas bewegt; Esc fragt, ob der laufende Job abgebrochen wird.
- **Eigenes Zahlenfeld** (`NumpadLayer.tsx`, `lib/numpad.ts`) für alle Zahlenfelder unter dem
  Finger; mit Maus und Tastatur ändert sich nichts. Steht im Feld schon ein Text, ist er beim Öffnen
  ausgewählt (die Anzeige des Zahlenfeldes zeigt ihn als gefüllten Block): die erste Ziffer oder das
  Komma ersetzt ihn, ± und Löschen bearbeiten ihn, C leert das Feld.
- **Schnellsuche und Tasten** folgen den neuen Orten (`lib/commands.ts`, `lib/shortcuts.ts`).

## Wo liegt was? (alt → neu)

Zwei Ebenen, mehr nicht: der Ort (Start, Schritt ①–⑤, Nebenbereich) und – wo nötig – eine Ansicht
darin. Das Jog-Feld ist kein Ort: es legt sich aus jedem Bildschirm über das Kontext-Panel.

### Raum „Fahren“

| Bisher                                           | Jetzt                                           |
| ------------------------------------------------ | ----------------------------------------------- |
| Joggen: Steuerkreuz, Handrad, Joystick (JogCard) | **Jog / Manuell** (unten links _Jog_)           |
| Joggen: Referenzfahrt                            | **Jog / Manuell** (Schnellaktion)               |
| Joggen: Handrad, Joystick, 100-mm-Schritt,       | **Jog / Manuell → Mehr Optionen**; Eingänge     |
| einzelne Achsen, Entsperren, Eingänge, Makros    | auch unter Service & Diagnose                   |
| Nullpunkte: Nullpunkt setzen, G54–G59, Speicher  | **③ Einrichten → Nullpunkte** („Mehr Optionen“) |
| Antasten: Z antasten, Antast-Assistent           | **③ Einrichten → Antasten** (Kacheln)           |
| Kamera: Nullpunkt am Fadenkreuz, Feinschritte    | **③ Einrichten → Nullpunkte** (der eine Weg)    |
| Kamera: Bohrung, zwei Bohrungen, Fläche scannen, | **③ Einrichten → Kamera**                       |
| Mitschnitt                                       |                                                 |

### Raum „Job“

| Bisher                                                   | Jetzt                                            |
| -------------------------------------------------------- | ------------------------------------------------ |
| Programmkarte (G-Code öffnen, Zeichnen, Beispiel)        | **① Job**                                        |
| Zeichnen/CAM (CamCard, Serie, beide Seiten)              | **Zeichnen/CAM** (Reiter `cam`, s. „Umbau des CAM-Layouts“) |
| SD-Karte, Vorrichtungen (ohne Programm)                  | **① Job**; SD-Karte außerdem **⑤ Fräsen**        |
| Vorbereiten: Material, Rohteil                           | **① Job → Vorbereiten** (Werkstück)              |
| Vorbereiten: Werkzeug je T-Nummer, Schnittvorschlag      | **② Werkzeuge** (Zeile je Werkzeug)              |
| Vorbereiten: Spannmittel als Zahlen                      | **③ Einrichten → Nullpunkte**                    |
| Vorbereiten: Nullpunkt (Wege zu Antasten/Nullpunkt)      | **③ Einrichten → Nullpunkte** (Nullpunkt setzen) |
| Extras: Auf SD vorbereiten, Vorrichtungen/Marker drucken | **① Job → Extras**                               |
| Extras: Ausrichten, Autolevel                            | **③ Einrichten → Ausrichten**                    |
| Prüfen: Startklar-Liste                                  | **④ Prüfen** (Checkliste)                        |
| Prüfen: Simulation (Zeitleiste)                          | **④ Prüfen**, unter dem 3D-Bild                  |
| Prüfen: Programm-Daten, Verfahrweg                       | **④ Prüfen → Mehr Optionen**                     |
| Prüfen: Diagnose (Fehler im G-Code)                      | **④ Prüfen → Alle Parameter**                    |
| Fertigen: Start (SD)                                     | **Aktionsleiste** in ⑤ (Halten unten rechts)     |
| Fertigen: Rahmen abfahren                                | **⑤ Fräsen**                                     |
| Fertigen: Streamen, Einzelschritt, SD-Karte              | **⑤ Fräsen → Mehr Optionen**                     |
| Fertigen: Fortsetzen ab Zeile                            | **⑤ Fräsen → Alle Parameter**                    |
| Laufender Job: Fortschritt, Overrides                    | **⑤ Fräsen** (sonst Laufleiste mit Weg dorthin)  |
| Laufender Job: Pause / Fortsetzen / Abbrechen            | **Aktionsleiste** in ⑤ (und PAUSE oben rechts)   |
| Abläufe über den Schritten: Wenden, In Abschnitten,      | oben in **jedem** der Schritte ①–⑤               |
| Vorrichtung erkannt                                      |                                                  |
| Startleiste unten („Start gesperrt: n Punkte“)           | **Aktionsleiste** (Text) und Zustände im Stepper |
| Werkzeugwechsel (gehaltener Job)                         | über jedem Ort, wie bisher                       |

### Raum „Maschine“

| Bisher                                                        | Jetzt                                             |
| ------------------------------------------------------------- | ------------------------------------------------- |
| Werkzeuge: Werkzeug- und Materialbibliothek, Schnittwerte     | **Menü → Werkzeugliste** (Schnittwerte auch in ②) |
| Historie                                                      | **Reiter Service → Historie**          |
| – (neu) Laufzeit der aufgezeichneten Jobs                     | **Reiter Service → Historie**          |
| – (neu) Achstest, Verbindungsdaten                            | **Reiter Service → Diagnose**          |
| – (neu) Meldungshistorie                                      | **Reiter Service → Meldungen**         |
| Verbindung: Verbinden, Simulator, Companion                   | **Reiter Einstellungen → Verbindung**             |
| Verbindung: Protokoll                                         | **Reiter Service → Diagnose**          |
| Verbindung: Konsole (Experten)                                | **Menü → Konsole** (nur mit Expertenfunktionen)   |
| Einrichtung: Maschinenprofil, Steuerung, Profil teilen        | **Reiter Einstellungen → Maschine**               |
| Einrichtung: Kalibrieren (Genauigkeit, Kamera-Kalibrierung)   | **Reiter Service → Kalibrieren**       |
| Einrichtung: Kamera einrichten                                | **Reiter Einstellungen → Kamera**                 |
| Einrichtung: Werkstatt, Benachrichtigungen, Makros            | **Reiter Einstellungen → Maschine**               |
| Einrichtung: Expertenfunktionen anzeigen                      | **Reiter Einstellungen → Maschine**               |
| Experte: config.yaml, Datei-Editor, $-Einstellungen, Firmware | **Reiter Einstellungen → Experte**                |
| – (neu)                                                       | **Reiter Einstellungen → Maschine → Darstellung** |

### Rund um die Bühne

| Bisher                                           | Jetzt                                               |
| ------------------------------------------------ | --------------------------------------------------- |
| Kopfzeile: Zustand mit Punkt                     | Statusleiste: Zustandsmarke mit Zeichen und Wort    |
| Kopfzeile: Dateiname, Uhr                        | Dateiname in der Aktionsleiste; Uhr entfallen       |
| Kopfzeile: Suchen                                | Zeile der Schritte, rechts                          |
| Kacheln unter der Bühne: Position, Vorschub,     | Statusleiste                                        |
| Spindel                                          |                                                     |
| Kachel Job (Zeit/Fortschritt, Zeile, Abweichung) | Aktionsleiste                                       |
| Laufleiste (Job läuft, anderer Raum)             | auf Start, im Jog-Feld und in den Nebenbereichen    |
| Bühne, Werkzeuge, Großbild, Alarm-Banner         | unverändert; jeder Schritt bringt seine Ansicht mit |

### Der Zustand der Schritte

Die fünf Schritte lesen ihren Zustand aus der **einen** Startklar-Liste (`lib/readiness.ts` →
`lib/steps.ts`): jeder Punkt gehört zu dem Schritt, auf dem man ihn behebt.

| Schritt      | Punkte der Liste                                                      |
| ------------ | --------------------------------------------------------------------- |
| ① Job        | Fehler im G-Code, FluidNC-Fallen, Serie                               |
| ② Werkzeuge  | Werkzeuge des Jobs gegen die Werkzeugliste (Warnung)                  |
| ③ Einrichten | Verbindung, Referenzfahrt, Nullpunkt, Vorrichtung, Wenden, Abschnitte |
| ④ Prüfen     | Verfahrweg, Z-Tiefe, Drehzahl/Vorschub, Kollisionen, Spannmittel,     |
|              | Maschinenprofil                                                       |
| ⑤ Fräsen     | ✕ solange irgendein Punkt sperrt; ✓ wenn der Job gefräst ist          |

### Tasten

| Bisher                         | Jetzt                                             |
| ------------------------------ | ------------------------------------------------- |
| `1` `2` `3` wechseln den Raum  | entfallen; `Strg/Cmd+→` entfiel mit der Kette     |
| –                              | `Leertaste` = Pause, solange sich etwas bewegt    |
| –                              | `Esc` = laufenden Job abbrechen, mit Rückfrage    |
| –                              | `1`–`5` = Jog-Schrittweite (bei offenem Jog-Feld) |
| Pfeile/Bild↑↓ im Raum Fahren   | bei offenem Jog-Feld                              |
| `T` `K` `D` `E` `?` `/` Strg+K | unverändert                                       |

## Abweichungen vom Guide (bewusst)

- **NOT-HALT bleibt** als Software-Taste neben PAUSE (Entscheidung des Besitzers). Der Guide nennt
  Not-Halt reine Hardware; die Taste ersetzt keinen Not-Aus und sagt das ohne Verbindung auch.
- **Einstellungen stehen im Menü**, nicht hinter einem eigenen Zahnrad in der Zeile: bei 1024 px
  hätten Start, fünf Schritte, Suche und vier Bereiche mit Beschriftung nicht nebeneinander gepasst,
  und Icons ohne Beschriftung schließt der Guide aus. Der Menüknopf trägt den Namen des offenen
  Bereichs.
- **Start: die Empfehlung liegt in der Aktionsleiste** („Als Nächstes“ + Text + die eine Aktion
  unten rechts) statt als Karte mit eigenem Knopf – sonst gäbe es zwei Primäraktionen.
- **Statusleiste unter 1280 px**: die Positionsziffern werden kleiner (22 px statt 28 px), damit
  Zustand, PAUSE und NOT-HALT ihre Größe behalten; unter 1024 px steht die Leiste in zwei Zeilen.
  Unter 1500 px zeigen Verbindung und Meldungen nur ihr Zeichen (das Wort steht für Vorleser im
  Namen; „Nicht verbunden“ steht ohnehin in der Zustandsmarke).
- **Schrift 16 px** überall (der Guide nennt 14 px am Desktop): Felder brauchen auf dem iPad 16 px,
  und die Bedienelemente sind auf 48 px ausgelegt.
- **Ziele:** 48 px, mit dem Finger unter 1024 px 56 px (das trifft das iPad hochkant; einen
  Maschinen-Touchscreen, für den die Regel gedacht war, gibt es nicht – Entscheidung 11 der Entscheidungsdatei).
  **Im Zeichnen/CAM sind es 44 px** (`.cam-chrome { --target: var(--cam-target) }`: Spalte, obere Leiste, Streifen,
  Fenster, Ansichtsknöpfe; DESIGN.md §8); PAUSE, NOT-HALT, Halten-Knöpfe und Jog behalten ihre Größe.
- **Leertaste** pausiert nur, **solange sich etwas bewegt**; im Stillstand behält sie ihre
  Bedeutung für die Schaltfläche mit dem Fokus (sonst wäre die Tastaturbedienung der Halteknöpfe weg).
- **Esc** pausiert nicht von selbst, sondern fragt; der Job läuft weiter, bis bestätigt ist (PAUSE
  bleibt über der Frage erreichbar).
- **„Im Material“ ist Blau** (Akzent, wie „Läuft“), nicht mehr Rot. Was auf dem Bild ausgewählt
  ist (Zwinge, Marke, Fadenkreuz der Kamera), war blau und ist jetzt hell-violett, damit es sich
  von der Fräsbahn abhebt – der Guide gibt Violett sonst dem Antasten; wer lieber die Bahn violett
  und die Auswahl blau hätte, tauscht zwei Zeilen in `styles/theme.css` (`--stage-cut`,
  `--stage-select`).
  Halteknöpfe für „nicht rückholbare“ Dinge (Job stoppen, Löschen) sind neutral; Rot tragen nur
  NOT-HALT, Alarm, Störung, sperrende Punkte der Startklar-Liste und Fehler im G-Code.
- **Sprachausgabe**: nicht gebaut (`docs/ideen.md`). Ein USB-Handrad gibt es nicht; Tastatur,
  Maus, Gamepad, Bildschirm-Handrad und Joystick laufen seit Etappe 13 über eine Aktionsschicht.
- **Drehachse A**: nur vorbereitet – die Statusleiste zeigt A, und das Jog-Feld bekommt A−/A+
  (Schritte in Grad, ohne Dauerlauf und ohne Grenzen), sobald das Maschinenprofil eine Drehachse
  hat. Mehr nicht.
- **Symbolknöpfe ohne sichtbares Wort im CAM** (Stufe 2 „Gesten“ begann es mit den vier Ansichtsknöpfen – Hand, Vergrößern, Verkleinern, Einpassen, rechts oben als Spalte, rechts unten als Reihe, wo das Bild höchstens 264 px hoch ist –, Stufe 3.2 hat es auf die Werkzeugspalte, die Reihen des Eigenschaftenfensters, die Symbole der oberen Leiste und den schmalen Streifen ausgeweitet; DESIGN.md §7). Das ist die Ausnahme von „Icons immer mit Label“, **vom Betreiber nicht bestätigt**. Jeder dieser Knöpfe hat seinen Namen als Beschriftung und `title`; **fast alle zeigen ihn außerdem beim langen Drücken (500 ms)** – die Werkzeugspalte, die Reihen des Fensters und die Hinweiszeile von Anfang an, die obere Leiste, der Streifen (auch mit seinen Wörtern), die Ansichtsknöpfe und das ✕ der Fenster erst seit der Nachbesserung nach der unabhängigen Prüfung –, Spalte und Reihen mit „Beschriftungen zeigen“ als Wort daneben. **Für das Auge und das × jeder Zeile im Fenster Teile und für „Großbild“ im Serienablauf bleibt der Name nur ein `title` (beim × nur die Beschriftung für Vorleser, kein `title`) – am Touchscreen nirgends sichtbar –, und das verletzt DESIGN.md §8 „Keine Information nur per Hover“** (Merkliste `cam-lm9`). Der Satz des Schalters „Beschriftungen zeigen“ sagt seit der Nachbesserung, was der Schalter tut (Spalte und Fenster), aber auch, ein langes Drücken nenne jeden Symbolknopf der Zeichnung – für diese drei Arten stimmt das nicht (`cam-lm8`, `cam-lm9`). Die Knöpfe hängen seit Stufe 3.2 an `CamStage` (die App wählt sie über `shellParts(place).chrome`; der Test `test/shell.test.ts` hält dieses Objekt, mit dem Teil `chrome`).
- **Einpassen reserviert keinen Platz für die Ansichtsknöpfe** (Merkliste `cam-view2`). `render/draw.ts` `fitViewport` lässt 32 px an den Seiten, oben den Platz der Legende (64 px bei einer und zwei Zeilen, bei drei der Kasten selbst: 88 px – seit Stufe 3.1) und 32 px unten. Seit Stufe 3.2 liegen Spalte, obere Leiste und Streifen angedockt und verdecken das Bild nicht; offen ist allein die Spalte der vier Knöpfe, die weiter über dem Bild liegt. Die Messung an **einer** Zeichnung von 130 × 110 mm (nichts war verdeckt) stammt von vor dem Layout M, auch die Größen 800 × 600 darin, und wurde nicht wiederholt.
- **Ein Finger auf leerer Fläche zieht im CAM einen Rahmen** (DESIGN.md §5 und §8, „Zeichnen/CAM – der Tisch“): die Voreinstellung für jedes Gerät, je Gerät umstellbar
  (Einstellungen → Maschine → „Ein Finger auf leerer Fläche“: Rahmen ziehen | Ansicht schieben, nie synchronisiert). Im Serienablauf zieht er keinen Rahmen, sondern schiebt die Ansicht (der Weg dorthin lässt die Auswahl los; die Hand ist dort zu und wirkungslos). Die Schalter „Mehrfach“ und „Rahmen“ und ihre
  Hinweise entfallen; der Satz zum Rahmen steht in der Hinweiszeile des Streifens (seit Stufe 3.2; vorher unter der Reihe der Betriebsarten, `FrameHint`). Am Touchscreen gibt es danach keinen Tipp, der ein einzelnes Teil
  zur Auswahl hinzufügt (Häkchen der Liste im Fenster „Teile“, „Alles auswählen“ und „Auswahl umkehren“ im Fenster „Eigenschaften“ bleiben; Merkliste `cam-sel16`). Das Gesetz „Gesten sind nie die einzige
  Bedienmöglichkeit“ (§8) bleibt erfüllt: Zoomen, Schieben und Einpassen haben die Knöpfe, der Rahmen die Häkchen der Liste.
- **Die Legende des Tisches und die Fertige Kontur** (Stufe 3.1 des CAM-Umbaus, DESIGN.md §5 „die Linien des Tisches“ und §7 „Linien auf dem Tisch“, Merkliste `cam-ux32`, `cam-sim5`): im CAM nennt die Legende die gezeichnete Linie, die Auswahl, ausgeblendete Teile, die Rückseite, die Farbgruppen und die
  Fertige Kontur – das Teil, wie der Fräser es stehen lässt, als dünne Phantomlinie zusätzlich zur gezeichneten und nur dort, wo sie abweicht –, mit einem Programm die Farben der Fräsbahn. Job, Einrichten und Fräsen haben die Legende von früher (die Schrift ist dort jetzt 14 statt 13 px, wie DESIGN.md §7 sie verlangt).
  Das Kästchen nimmt keinen Zeiger und trägt kein `title`: §8 „Keine Information nur per Hover“ ist dort erfüllt. **Offen:** Haltestege, Wendelinie, Passmarken und die übrigen
  Linien des Tisches sind gezeichnet und nicht benannt (`cam-ux33`), zwei davon sehen aus wie benannte. Eine Ansicht, die der Bediener nicht bewegt hat, wird nach einer Änderung neu eingepasst, wenn ein Teil unter den Kasten der Legende reicht – eine sichtbare Änderung gegenüber dem Stand davor, die der
  Betreiber nicht entschieden hat (`cam-ux39`, mit den gemessenen Fällen und der einen Zeile, die sie zurücknimmt, in `docs/cam-umbau-entscheidungen.md`).
- **Das X der Nullpunkt-Marke ist rot** (Stufe 4 des CAM-Umbaus, Annahme (30); DESIGN.md §7): die Buchstaben X und Y der Marke tragen die Achsfarben, und das X der Positionsanzeige und der Jog-Tasten ist rot (`--axis-x` hat den Wert von `--danger`). `--stage-axis-x` ist darum in beiden Themen derselbe Wert wie `--destructive` (`test/theme.test.ts` hält es); der Buchstabe trägt die Bedeutung, die Farbe stimmt nur zu, und kein anderes Token der Bühne ist so. Der Satz „Achsfarben überall gleich (DRO, Jog, 3D-Achsenkreuz)“ im Guide sagte ein Achsenkreuz im 3D-Bild zu Unrecht: `Stage3D` hat keines (Merkliste `cam-zero11`); er ist berichtigt.

## Etappe 12 (erledigt): die fünf Schritte im Einzelnen

Reihenfolge nach §11.2: ⑤ Fräsen → ③ Einrichten → ① Job → ② Werkzeuge → ④ Prüfen. Jeder Schritt
beantwortet seine Leitfrage, hat **eine** Primäraktion unten rechts und bringt seine Ansicht der
Bühne mit (①② Tisch, ③ Kamerabild – wo eine eingerichtete Kamera läuft, sonst Tisch –, ④⑤ 3D; wer
in einem Schritt von Hand umschaltet, behält dort seine Wahl).

- **⑤ Fräsen** (`RunScreen.tsx`, `store/start.ts`, `store/run.ts`):
  - **Der Start ist die Primäraktion der Aktionsleiste – und bleibt ein Halten** (1 s, „Fräsen
    starten“ bzw. „Teil 1/2 starten (T1)“). Antippen, Doppeltipp, zu kurzes Halten und Abrutschen
    starten nichts; eine Taste gibt es nicht. Solange ein Punkt der Startklar-Liste sperrt, steht
    dort kein Start, sondern der Weg zu „Prüfen“; ist die Maschine nur gerade nicht bereit, ist das
    Halten gesperrt und sagt bei Antippen, warum. Gestartet wird wie bisher von der SD-Karte.
  - **Bestätigungen nach §6.4** (`lib/startChecks.ts`, `StartConfirm.tsx`): Start ohne gesetzten
    Nullpunkt, Z unter der Sicherheitshöhe (nur wenn das Programm zuerst seitlich fährt, statt
    anzuheben) und Spindelstart mit einem als Messtaster markierten Werkzeug. Das Halten öffnet
    dann die Frage statt zu starten; gestartet wird mit einem **zweiten Halten in der Frage**.
    Nullpunkt und Z werden je Job einmal bestätigt, der Messtaster bei jedem Start.
  - **Vor dem Start:** was laufen wird (Programm, geschätzte Zeit, Teile je Werkzeug), was sperrt,
    Hinweise (bereinigte Zeilen, Fräsmotor von Hand), „Rahmen abfahren“ (Halten).
  - **Während des Jobs:** Fortschritt in 72 px, Restzeit in 48 px, aktuelle Operation in 24 px;
    Overrides für Vorschub und Spindel, 10–200 % (FluidNC), Schieber mit −10/+10 und „100 %“ (ein Tipp); die Knöpfe stoppen am Rand und sagen warum; PAUSE oben
    rechts und „Fräsen pausieren“ unten rechts, „Fräsen fortsetzen“ als kurzes Halten (damit ein
    Doppeltipp auf Pause nie fortsetzt), „Job abbrechen“ links mit Rückfrage. Eilgang-Override,
    Laufzeit, Abweichungsverlauf unter „Mehr Optionen“. 3D-Bild mit Werkzeug, Kamerabild als Bild
    im Bild (Antippen tauscht).
  - **Am Ende:** Zusammenfassung (Dauer, Teile, größte Abweichung, Stückzahl der Sitzung) und
    „Nächstes Teil: gleicher Job“ – das bringt nur den Start zurück, es startet nichts.
  - **Verbindungsverlust im Job** (`CriticalLayer.tsx`): kritische Meldung über der ganzen
    Arbeitsfläche mit Ursache, Auswirkung (SD-Job läuft weiter / Stream bleibt stehen) und
    Maßnahme, bis sie quittiert ist. Die App verbindet sich nie von selbst neu.
  - Streamen, Einzelschritt und die Dateien der SD-Karte: „Mehr Optionen“; Fortsetzen ab Zeile:
    „Alle Parameter“.
- **③ Einrichten** (`SetZeroCard.tsx`, `ProbeTiles.tsx`):
  - **Ein Weg zum Nullpunkt, eine Schreibstelle** (seit Stufe 4 des CAM-Umbaus: das Bild wählt das Ziel, die Karte schreibt) in vier Schritten: Ziel im Bild antippen (zeigt nur das Ziel; Lupe, Pfeile und Zahlen
    verfeinern es) → „Hinfahren“ (Halten; Fadenkreuz oder Fräser) → fein korrigieren
    (Schritte 0,01/0,1/1 mm oder ein eigener) → „Nullpunkt hier setzen“ (Halten). Steht Z unter
    der Sicherheitshöhe und „vorher anheben“ ist aus, muss der freie Weg erst bestätigt werden.
    **Die dritte Wahl „Nullpunkt kommt auf: Ziel im Bild“** (nur solange das Werkzeug „Nullpunkt“ einen Eckpunkt hat) lässt Hinfahren, Hubbox, Sicherheitswarnung und das Feinschritt-Kreuz weg – auch den geschlossenen Halten-Knopf „Hinfahren entfällt“ der ersten Fassung, der wie eine abgeblendete Hauptaktion über der echten stand: es bleibt der Satz „Ohne Hinfahren: der Nullpunkt kommt auf das Ziel im Bild.“, und die Wahl trägt die sichtbare Überschrift „Nullpunkt kommt auf“ –: ein Halten „Nullpunkt aufs Ziel setzen“
    schreibt X und Y des Ziels (`G10 L2 P0`), gefahren wird nichts. **Das Werkzeug „Nullpunkt“ im Bild hat keinen eigenen Halten-Knopf mehr** (`HandOver` in `ZeroTool.tsx`; vorher
    standen nach dem Antippen zwei Halten-Knöpfe für denselben Punkt auf dem Schirm, die an verschiedene Stellen schrieben): in Einrichten sagt es „Setzen in der Karte „Nullpunkt setzen“.“ – nur dort, wo die Karte auch zu sehen ist, und seit Checkpoint 4 (61da92b) mit dem Zusatz „ – dort „Ziel im Bild“ wählen.“, solange die Wahl der Karte nicht „Ziel im Bild“ ist, nach einem Tipp im Bild also zunächst (die Karte folgt dem Tipp nicht, `cam-zero21`; von einem Unit-Test gehalten; im ganzen Lauf des Gates finden `zero.spec` und `control.spec` `zero-in-card`, lesen aber seine Worte nicht, und kein Auge hat die Zeile gesehen) –, sonst bietet es „Zur Karte „Nullpunkt setzen““ (auch in Einrichten, wo das Blatt des Sheet-Layouts auf seinen Griff „peek“ eingeklappt ist; der Tipp hebt es dann auf „half“ – eine Nachbesserung der e2e-Lane, gegated am 3.12.2026 auf 61da92b, Merkliste `cam-zero18`) – ein Tipp, der nur dorthin führt, „Ziel im Bild“ vorwählt und nichts schreibt. Die Zeilen des Werkzeugs im Bild (wie weit der Nullpunkt wandert, von → nach) beginnen mit „Ziel:“ – sie sprechen für das Ziel, die Karte für das, was ihr Halten schreibt. Bei „Fräser“ stehen trotzdem zwei beschriftete, verschiedene Verschiebungen auf einem Schirm, und nach einem Tipp ist die Vorwahl der Karte noch das Fadenkreuz (E4, `cam-zero29`).
  - **Nullpunkte dieses Jobs:** die letzten fünf, mit denen der Job gestartet wurde; X/Y kommen mit
    einem Halten zurück (Z nicht: es hängt vom Werkzeug ab).
  - **Antast-Assistenten als Kacheln** mit Skizze und Bewegungsrichtung: Z-Oberfläche, Ecke,
    Kante, Bohrungsmitte, Werkzeuglänge, Winkel ausrichten. Ecke, Kante und Bohrung **messen nur**;
    das Ergebnis zeigt die Abweichung zum bisherigen Nullpunkt → übernehmen (seit Stufe 4 ein Halten) oder verwerfen (ein Tipp).
  - Spannmittel als Zahlen liegen jetzt hier; X=0/Y=0/Z=0 (seit Stufe 4 Halten-Knöpfe), G54–G59 („Mehr Optionen“; die Wahl ist ein Tipp, sie schreibt keine Zahl) und der
    Nullpunkt-Speicher („Alle Parameter“; „Speichern“ ein Tipp, es schreibt den Speicher der Werkstatt, nicht die Maschine) darunter.
- **① Job** (`JobDashboard.tsx`, `store/recent.ts`, `WorkpieceCard.tsx`): Karte des geladenen Jobs
  mit Bahnvorschau, Größe, Laufzeit, Werkzeug; „Zuletzt verwendet“ (sechs Jobs, mit dem zuletzt
  benutzten Nullpunkt; ein Tipp lädt wieder); mehrere Dateien auf einmal (Ziehen oder Auswählen:
  die erste wird geladen, alle stehen in der Liste); leer = Ablagefläche mit einem Satz, die
  Primäraktion heißt dann „G-Code öffnen“. Werkstück: Material und Rohteil (die Größe aus dem Job
  ist die Empfehlung; eigene Maße unter „Mehr Optionen“).
- **② Werkzeuge** (`JobTools.tsx`, `lib/jobTools.ts`): je Werkzeug des Jobs eine Zeile mit
  Typ-Zeichen, Ø, Schneidenlänge, Frästiefe und Zustand ✓ passt / ⚠ prüfen / ✕ fehlt (nicht in der
  Liste, Schneide kürzer als die Frästiefe, anderer Ø als im CAM, Messtaster); passende Werkzeuge
  aus der Liste mit einem Tipp; Schnittvorschlag als „empfohlen“ markiert, Punkt bei abweichendem
  Vorschub; „Länge messen“ (Halten) in der Zeile, wenn ein Werkzeuglängensensor eingerichtet ist –
  sonst gesperrt mit Grund und Weg dorthin. Ein Werkzeug lässt sich in der Werkzeugliste als
  **Messtaster** markieren: Zeile und ⑤ zeigen „Spindelstart gesperrt“, der Start fragt jedes Mal.
- **④ Prüfen** (`Timeline.tsx`, `lib/operations.ts`, `lib/readiness.ts`): 3D-Simulation als
  Hauptfläche, darunter die Zeitleiste mit Abspielen, Schieber, Marken und Sprungtasten der
  Operationen; Checkliste aus der Startklar-Liste, jetzt auch mit **Z-Tiefe plausibel** (gegen die
  Rohteildicke), **Werkzeuge** und **Drehzahl/Vorschub in Grenzen** – jeder Punkt mit eigenem
  Zeichen, nie nur Farbe. Programm-Daten, Wiedergabe-Optionen und Verfahrweg: „Mehr Optionen“;
  Fehlerliste des G-Codes: „Alle Parameter“ (die Checkliste klappt sie auf, wenn ein Punkt dahin
  führt).
- **Über alle Schritte:** Bedientiefe §2 je Bereich (`Depth.tsx`, gemerkt in `useUi.depth`),
  „empfohlen“-Marke und Punkt bei Abweichung, Gründe an gesperrten Schaltflächen der neuen Teile.

### Abweichungen und Auslassungen der Etappe 12

- **„Nach Operation pausieren“ gibt es nicht.** FluidNC kennt keine Operationen und kann einen
  SD-Job nur sofort anhalten (Vorschub halten). Ehrlich wäre es nur für gestreamte Jobs zu bauen;
  der Standardweg ist die SD-Karte. Jobs mit mehreren Werkzeugen halten ohnehin zwischen den
  Teilen an (Werkzeugwechsel).
- **„Probelauf in der Luft“ (Z-Offset) fehlt.** Es gab ihn nicht, und sicher wäre er nur mit einer
  geprüften Umrechnung des Programms (alle Z-Wörter, Spindel aus) – das ist ein eigenes Stück in
  `gcode-core` mit vollständigen Tests, kein Nebenbei. Steht in `docs/ideen.md`.
- **Operationen** sind, was das Programm selbst nennt (Kommentarzeile vor den Fräsbahnen, wie
  Fusion sie schreibt) plus die Werkzeugwechsel. Programme aus dem eigenen „Zeichnen“ nennen noch
  keine – dort stehen nur die Werkzeuge. Nichts wird geraten.
- **Die kritische Meldung pulsiert nicht** (der Guide nennt „pulsierend“): Alarme werden in dieser
  App nie animiert (Sicherheitsregel aus CLAUDE.md). Sie ist rot, vollflächig und bleibt bis zur
  Quittierung.
- **Der Messtaster sperrt nicht hart, sondern verlangt bei jedem Start die Bestätigung** – so, wie
  §6.4 es nennt. Die App weiß nicht, was wirklich in der Spindel steckt.
- **Z unter der Sicherheitshöhe** wird beim Start nur gefragt, wenn das Programm zuerst seitlich
  fährt. Nach dem Z-Antasten steht der Fräser immer tief; ein Programm, das zuerst anhebt, ist von
  jeder Höhe aus sicher – sonst käme die Frage bei jedem Start.
- **Z-Antasten setzt den Nullpunkt weiterhin sofort** (der Rückzug danach fährt schon in
  Werkstückkoordinaten); die Abweichung steht danach da, und „Verwerfen“ stellt den alten
  Z-Nullpunkt wieder her (ein Tipp, auch seit Stufe 4: es nimmt zurück, was eben gesetzt wurde).
- **Nullpunkt-Historie:** gemerkt wird der Nullpunkt, mit dem ein Job gestartet wurde (und der im
  neuen Ablauf gesetzte), nicht jede Zwischenstellung. Wiederhergestellt werden nur X und Y. Die Karte merkt sich
  jeden Nullpunkt, den sie schreibt, auch den von „Nullpunkt aufs Ziel setzen“ (ein Eintrag im Verlauf mit dem GESCHRIEBENEN Punkt – vorher stand der Nullpunkt vor dem Schreiben darin, einen Schreibvorgang zurück, Merkliste `cam-zero19`, behoben in der Nachbesserung nach der Prüfung, gegated am 3.12.2026 auf 61da92b; `e2e/zero.spec.ts`, von Lane B geschrieben, in der e2e-Lane vor dieser Nachbesserung grün, bei E3 danach noch einmal und im ganzen Lauf des Gates ein drittes Mal, der Fall mit dem Eintrag „X 612.50 · Y 1207.00“ eingeschlossen).
- **„Zuletzt verwendet“** merkt sich Programme bis rund 400 KB im Browser-Speicher; größere stehen
  mit Bild und Daten in der Liste, müssen aber neu geöffnet werden. Was in „Zeichnen“ entsteht,
  steht (noch) nicht in der Liste.
- **Zeitleiste nur unter dem 3D-Bild.** Steht die Bühne in ④ auf Tisch oder Kamera (etwa um eine
  Zwinge zu versetzen), liegt die Zeitleiste im Feld unter „Mehr Optionen“ – der Platz gehört dann
  den Tipp-Werkzeugen.
- **Drehachse:** keine Kachel „Drehachse Mitte“, keine abgewickelte Mantelansicht als eigene
  Prüfansicht (A bleibt nur vorbereitet).
- **Tastenkürzel für die Hauptaktion:** `Strg/Cmd+→` führte zum nächsten Schritt (mit Umbau 2,
  Stufe 1 und der Kette „Weiter“ entfallen); für den Start gibt es bewusst keine Taste.
- **Gründe an gesperrten Schaltflächen** trugen in Etappe 12 nur die neuen Teile; seit Etappe 13
  sagt jede gesperrte Schaltfläche bei Antippen etwas (siehe dort).

## Etappe 13 (erledigt): Nebenbereiche und Abschluss

- **Blatt unten (600–1023 px)** (`ui/sheet.tsx`): drei Stellungen – _zugeklappt_ (nur der Griff),
  _halb_ (so beginnt es: unter dem Bild, nie darüber) und _ganz_ (die Arbeitsfläche). Beschriftete
  Tasten im Griff („Zuklappen“, „Kleiner“, „Größer“) statt einer Geste; die Stellung wird je Ort
  gemerkt. Das Blatt reicht nie über Statusleiste oder Aktionsleiste, und es ändert seine Größe
  nicht, solange etwas gehalten wird. Das Jog-Feld nennt seinen Namen nur noch einmal (im Griff,
  mit „Jog schließen“ daneben).
- **Jog-Feld** (`JogPanel.tsx`, `JogCard.tsx`, `lib/jog.ts`): XY-Kreuz mit _Stopp_ in der Mitte, Z
  daneben, A bei Drehachse; die Achsen tragen die Farben der Tokens (wie Positionsanzeige und die
  Buchstaben der Nullpunkt-Marke auf dem Tisch; das 3D-Bild hat kein Achsenkreuz). Schrittweiten 0,01 · 0,1 · 1 · 10 mm · Dauer. Schnellaktionen, jede ein Halten und
  jede mit ihrem Grund, wenn sie nicht geht: _Gehe zu Null_ (X/Y zum Nullpunkt; Z hebt
  höchstens an, fährt nie hinunter), _Parkposition_ (eine unter „Mehr Optionen“ gemerkte Stelle
  in Maschinenkoordinaten; erst auf Sicherheitshöhe, dann hin) und _Referenzfahrt_. **Mausrad-
  Feinjog** der zuletzt bewegten Achse (höchstens 0,1 mm je Raste), aber nur solange die Maustaste
  auf seinem Feld gehalten ist – es lässt los wie jedes Halten. Im breiten Blatt liegt das Kreuz
  flach in zwei Reihen (wie die Pfeiltasten), damit es unter das Bild passt.
  **Eine Aktionsschicht** (`store/jog.ts`): Tasten, Tastatur, Mausrad, Gamepad, Bildschirm-Handrad
  und Joystick rufen dieselben wenigen Aktionen; nur sie sprechen mit der Maschine.
  „Mehr Optionen“: 100-mm-Schritt, Handrad und Joystick, Parkposition merken, einzelne Achsen
  referenzieren, Entsperren, Eingänge, Makros.
- **Service & Diagnose** (`ServiceCards.tsx`, `lib/service.ts`): _Diagnose_ – Verbindungsdaten der
  Steuerung, Eingänge live, **Achstest** (1/10/50 mm je Achse und Richtung, per Halten; danach
  steht da, was die Steuerung als gefahren meldet), Protokoll. _Meldungen_ – die Historie mit
  Filter nach Stufe. _Historie_ – Laufzeit der aufgezeichneten Jobs und die Job-Historie.
  _Kalibrieren_ – Genauigkeitsprüfung und Kamera-Kalibrierung (mit Bild).
- **Listen in voller Breite:** Werkzeugliste, Service & Diagnose (außer Kalibrieren),
  Einstellungen (außer Kamera) und Konsole brauchen kein Bild; ihre Karten liegen als Raster über
  die Hauptfläche. Das Jog-Feld bringt das Bild über jeder Liste zurück.
- **Einstellungen:** Verbindung · Maschine (Darstellung, Maschinenprofil, Werkstatt und
  Benachrichtigungen, Makros, Expertenschalter) · Kamera (eigene Ansicht, mit Bild) · Experte.
  Schaltflächen in den Karten sind sekundär – die eine Primäraktion steht unten rechts.
- **Konsole** (nur mit Expertenfunktionen): JetBrains Mono, Protokoll mit Filter (alles · gesendet
  und empfangen · Meldungen der App), Befehlszeile mit Verlauf (↑/↓ oder Antippen einer Zeile –
  das füllt nur das Feld).
- **Meldungszentrum** (§6.3; `lib/messages.ts`, `store/messages.ts`, `Messages.tsx`): öffnet sich
  über die Flagge der Statusleiste, unter der Statusleiste (PAUSE und NOT-HALT bleiben frei).
  _Information_ – kurz eingeblendet, verschwindet. _Hinweis_ – bleibt im Zentrum, ohne
  Einblendung. _Warnung_ – eingeblendet, zählt in der Flagge, bis sie bestätigt ist; sperrt
  nichts. _Störung_ – der Alarm der Steuerung: sperrt Fahren und Starten (das tut FluidNC, die
  App zeigt es), lässt sich nicht wegbestätigen und bietet den Ausweg an (Entsperren als Halten,
  Weg zur Referenzfahrt). _Kritisch_ – Verbindung im Job verloren: über die ganze Arbeitsfläche,
  bis quittiert. Jede Meldung: Bezeichnung · Ursache · Auswirkung · nächste Maßnahme, der Code der
  Steuerung klein dahinter (`ALARM:1`, `error:20`). Die Liste bleibt über einen Neustart erhalten.
- **Telefon** (unter 600 px, `Monitor.tsx`): Fortschritt in 72 px, Restzeit, aktuelle Operation,
  „pausiert“, Position, das Bild (das Kamerabild, wo eine Kamera läuft), die wartende Meldung mit
  Weg ins Meldungszentrum, „Job abbrechen …“ mit Rückfrage. PAUSE und NOT-HALT oben, wie überall.
- **Gründe an gesperrten Schaltflächen** (`lib/reason.ts`, `ReasonLayer.tsx`): jede gesperrte
  Schaltfläche sagt bei Antippen, warum. Halteknöpfe nennen von selbst, was der Zustand der
  Maschine dagegen hat (nicht verbunden, Verbindung im Aufbau, Alarm, pausiert, fährt gerade);
  die übrigen den Maschinenzustand oder – wo die Ursache in der Karte liegt – „Voraussetzung
  fehlt – steht in dieser Karte“. Ein gesperrter Knopf nimmt keine Zeigerereignisse an: der Treffertest
  des Browsers übergeht ihn, `ReasonLayer` findet ihn über seinen Kasten (`disabledAt`), ein gesperrtes
  Zahlenfeld trägt den Grund an einem Umschlag; der Hinweis liegt unter der Statusleiste. Gemessen per
  Touch in Chromium für das CAM (Rückgängig, Zurücksetzen und Tiefenfeld der Leiste – seit Layout M die obere Leiste), nicht für
  einen Halteknopf und nicht in Safari (Merkliste cam-ux18).
- **Aufgeräumt:** 78 ungenutzte Wörterbuch-Schlüssel (alte Räume, alter Assistent, alte Kopfzeile)
  aus beiden Sprachen entfernt, eine tote Klasse aus `rooms.css`, 22 eigene Icon-Pfade durch
  Lucide ersetzt (geblieben sind die Zeichen der Werkstatt: Fräser, Zwinge, Rahmenfahrt, Langloch
  …). „Zuletzt verwendet“ auf Start führt jetzt zu den zuletzt verwendeten Jobs.

### Abweichungen und Auslassungen der Etappe 13

- **800 × 600** *(Stand vor Entscheidung 11: den Bildschirm gibt es nicht; das Blatt bleibt für das iPad hochkant; im CAM gibt es kein Blatt, außer für das Panel des Serienablaufs)*: Statusleiste (zwei Zeilen), Schritte und Aktionsleiste lassen rund 300 px für
  Bild und Blatt. In der Stellung „halb“ teilen sie sich diese Höhe; das Bild zeigt dann nur sich
  selbst (seine Schalter und Werkzeuge kommen mit „Zuklappen“ zurück), und der Bereichswechsel
  eines Schritts rollt mit, statt oben zu kleben. Beim Jog-Feld macht die Zeile der Schritte Platz
  (der Griff sagt, wo man ist, und schließt es), damit Kreuz und Bild zusammen passen.
- **Die kritische Meldung pulsiert nicht** (wie in Etappe 12): Alarme werden nie animiert.
- **Störung = Alarm der Steuerung.** Andere Fehler der App (Upload gescheitert, Taster ohne
  Kontakt …) sind Warnungen: Sie sperren danach nichts, also wäre „Störung“ für sie gelogen.
- **Ursache · Auswirkung · Maßnahme je Gruppe:** Alarme und abgelehnte Befehle haben ihren
  eigenen Text je Code; die übrigen Meldungen der App bekommen die drei Angaben aus ihrer Gruppe
  (Verbindung, SD-Karte, Kamera, Datei …). Informationen und Hinweise tragen sie auch, obwohl dort
  wenig zu sagen ist („Keine Maßnahme nötig“).
- **Betriebsstunden der Spindel** zählt FluidNC nicht. Gezeigt wird die Laufzeit der Jobs aus der
  Historie – ausdrücklich als das, was sie ist.
- **Der Achstest misst nicht.** Er zeigt, was die Steuerung als gefahren meldet (und damit
  Richtung, Grenzen, Abbruch). Den wirklichen Weg misst die Genauigkeitsprüfung.
- **Mausrad-Feinjog nur gehalten**, nicht frei laufend wie bei Estlcam: ein Rad dreht sich zu
  leicht aus Versehen. Auf Geräten ohne Maus gibt es das Feld nicht.
- **Parkposition** ist neu und eine gemerkte Stelle (X/Y in Maschinenkoordinaten); ohne
  Referenzfahrt ist sie gesperrt, weil die Koordinaten dann nichts bedeuten.
- **Eine Primäraktion:** In den Nebenbereichen war es der Weg zurück in den Ablauf („Weiter: …“;
  mit Umbau 2, Stufe 1 entfallen – dort gibt es keine Hauptaktion mehr). Dialoge (Meldungszentrum,
  Rückfragen) haben ihre eigene.
- **Tastenkürzel für die Hauptaktion:** `Strg/Cmd+→` (nächster Schritt) überall, wo die
  Hauptaktion ein Weg war (mit Umbau 2, Stufe 1 entfallen); für Start, Referenzfahrt und NOT-HALT
  bewusst keine.
- **Nicht in dieser Etappe** (bleiben in `docs/ideen.md`): Probelauf in der Luft, „Nach Operation
  pausieren“, Operationsnamen aus dem eigenen CAM, Ansichten der Drehachse, Sprachausgabe,
  USB-Handrad.

## Etappe 14 (erledigt): erste Nutzung an der Maschine

Was der erste Abend an der echten Maschine (Pi 192.168.0.198 → Jackpot 192.168.0.200, FluidNC
3.9.1) gezeigt hat, und was daraus wurde:

- **Verbinden über den Pi.** Mit einem Companion, der weiterleitet, steht in der Verbindungskarte
  genau ein Weg: _Über den Pi verbinden_ (verbindet wirklich), darüber der Weg „dieses Gerät → Pi →
  Jackpot“. Adresse, Simulator und Demo liegen unter _Andere Verbindung_. Der alte Knopf in der
  Companion-Karte (schrieb nur die Adresse ins Feld) ist weg; die Karte nennt nur noch das Ziel.
- **Warum es nicht geht.** „Verbunden“ heißt jetzt: FluidNC hat geantwortet (Statusabfrage beim
  Öffnen, 8 s Frist) – ein Socket, der auf- und gleich wieder zugeht, ist kein „Verbunden“ mehr.
  Drei Fälle mit Bezeichnung · Ursache · Auswirkung · nächstem Schritt (Meldungszentrum, Karte,
  Statusleiste): _Pi nicht erreichbar_ · _Pi erreicht den Jackpot nicht (Adresse)_ – der Pi schließt
  mit 1011 und nennt die Adresse, die er versucht – · _Jackpot nicht erreichbar (Adresse)_. Der
  nächste Schritt sagt die WLAN-Lehre: FluidNC wählt sich nur beim Einschalten ein.
- **Von selbst wieder – nur ohne Job.** 2 s, 4 s, 8 s, 16 s, dann alle 30 s; _Jetzt versuchen_,
  _Aufhören_ (gemerkt, Schalter in der Karte). Nie während eines Jobs und nie nach einem
  Verbindungsverlust im Job, bis von Hand verbunden wurde (`CriticalLayer` bleibt, wie er war).
  Ein neuer Versuch fragt nur (`?`, `$I`, `$G`, `$#`). Der Pi verwirft Befehle, die kommen, bevor
  FluidNC da ist.
- **Grenzen der Steuerung.** Eigene Karte unter _Maschine → Maschinenprofil_: Höchstgeschwindigkeit
  und Beschleunigung je Achse, gelesen per `$CD`, geschrieben per `$/axes/<a>/<item>=<v>` (halten,
  nur im Stillstand, Bereich 60–20 000 mm/min und 10–2000 mm/s², Warnung bei jeder Erhöhung,
  +20 %-Schritt empfohlen), zurückgelesen und angezeigt. Dauerhaft nur über den Pi: config.yaml
  byteweise lesen (`/api/fluidnc/files/…` des Companion), Sicherung `config.yaml.bak`, nur die
  geänderten Schlüssel ersetzen, beides hochladen und vergleichen. Ohne Pi: „gilt bis zum
  Neustart“. Die Tippgeschwindigkeit der App heißt jetzt so und zeigt die Grenze daneben.
- **Rückmeldung auf jede Taste.** Gedrückt-Zustand auf jedem Bedienelement (`data-press` ab
  `pointerdown`, Tönung über jede Fläche, beide Themes – vorher sah ein gedrückter Umriss-Knopf mit
  der Maus aus wie ein überfahrener, Segmente, Tabs und Schritte hatten gar keinen). Ergebnis, wo es
  nicht von selbst zu sehen ist: Haken/Kreuz/Kreisel am Knopf (Halten-Knöpfe mit Promise, Übernehmen,
  Companion testen/abgleichen, Von der Maschine lesen) und die Antwort der Steuerung auf den letzten
  Befehl unter dem Jog-Kreuz und in der Konsole (ok oder `error:n` mit Bedeutung).

### Abweichungen und Auslassungen der Etappe 14

- Der Companion versucht FluidNC nicht selbst weiter, während Browser warten: die Versuche macht
  die App (jeder Versuch öffnet den Weg zum Pi neu, der Pi versucht dabei FluidNC). Ein Weg statt
  zwei, gleiches Verhalten direkt und über den Pi.
- Dauerhaftes Speichern der Grenzen ohne Pi gibt es nicht: über den WebSocket kommt die Datei ohne
  Leerzeilen zurück, und FluidNCs eigenes `$CD=config.yaml` schriebe die ganze Datei ohne
  Kommentare neu. Lieber „bis zum Neustart“ als eine veränderte Datei.
- An der echten Maschine ist nichts davon geprüft; das Speichern in die config.yaml zuerst mit
  Vergleich und Neustart prüfen (docs/erste-schritte.md).

## Umbau des CAM-Panels: Auswahl zuerst (Stufen 0–4, erledigt)

_(Zur Benennung: „Stufe 0–4“ sind hier die Stufen **dieses** Umbaus des CAM-Panels. Die Stufen des **CAM-Umbaus** – 1, 2, 3.1, 3.2, 3.3 und die Stufe 4, das Nullpunkt-Modell – zählt `docs/cam-umbau-entscheidungen.md`; sie haben ihre eigenen Abschnitte weiter unten, und die „Stufe 4“ dort ist nicht die „Stufe 4“ hier.)_

*(Stand 2.12.2026: Dieser Abschnitt beschreibt das Panel neben dem Bild, das es seit Stufe 3.2 des CAM-Umbaus nicht mehr gibt. Weg sind das Panel, der angeheftete Kopf, die Aufdeck-Regeln (`revealDecision`, `useCamReveal`, `tableReveal`, `lib/pointers.ts`), `--cam-pinned` am Kopf des CAM und die gehaltene Zeile der Liste; die Leiste ist die obere Leiste, die Karte und die Liste sind Fenster. Wo was jetzt liegt: der nächste Abschnitt. Der Text bleibt als Geschichte und als Quelle der Messungen stehen; die Stellen, die ein Blatt oder 800 × 600 nennen, sind überholt.)*

Anlass waren zwei Sätze des Betreibers: Wer im CAM ein gezeichnetes Teil anklickt, muss im Menü rechts so lange scrollen, bis das
Feld zum Bearbeiten wieder zu sehen ist – und es ist nicht eindeutig, welche Eingabe die Bearbeitungstiefe festlegt. Entschieden
wurde nach drei Entwürfen und drei Gutachten (ohne die Layout-Freigabe des Betreibers, s. u.): ein scrollendes Panel, keine Seitenwechsel, kein Eingriff in die Bühne (im CAM
bleiben nur das CAM und die Statusleiste; seit Stufe 2 „Gesten“ des CAM-Umbaus trägt das Bild vier Ansichtsknöpfe, s. „Abweichungen vom Guide“). Fünf Stufen, jede mit eigenem Commit und grünem `pnpm check`:

- **Stufe 0 – die Wörter.** Das Tiefenfeld heißt nach der Bearbeitung _Frästiefe_, _Bohrtiefe_ oder _Gravurtiefe_ und sagt in Worten,
  woher die Zahl kommt (_Wie die Zeichnung: 6 mm_, _Eigener Wert · die Zeichnung hat 6 mm_); _Zurücksetzen_ ist immer da. Die Werte der
  ganzen Zeichnung heißen _Standard-Frästiefe_ und _Standard-Gravurtiefe_, die Zustellung _Zustellung je Durchgang_, die Stegfelder
  _Anzahl Stege_, _Stegbreite_, _Steghöhe_ (`lib/camDepth.ts`, `e2e/depth.spec.ts`).
- **Stufe 1 – die Karte nach dem Tipp auf den Tisch.** Hat eine Geste auf dem Tisch eine andere, nicht leere Auswahl hinterlassen,
  scrollt das Panel einmal so, dass der Name der Karte der Auswahl unter dem angehefteten Kopf liegt – nie aus dem Panel heraus,
  nie von Tasten, nie bei einem aufliegenden Finger (`lib/camReveal.ts`, `e2e/camreveal.spec.ts`). Die Karte ist verdichtet: Name,
  Maße, Duplizieren/Löschen, Alles auswählen/Auswahl umkehren, die Betriebsarten als Schalter in einer Reihe (seit Stufe 2 „Gesten“ des CAM-Umbaus nur noch „Messen“: „Mehrfach“ und „Rahmen“ sind entfallen, darunter steht ein Satz zum Rahmen).
- **Stufe 2 – die Auswahlleiste.** Art und Tiefe stehen in einer Leiste im angehefteten Kopf des Panels, in jedem Zustand gleich hoch,
  und gelten für das gewählte Teil oder für alle gewählten Teile auf einmal (`components/CamBar.tsx`, `setItems` im Store: ein Schritt
  für _Rückgängig_). Die Zeilen der Liste sagen nur noch in Worten, wie ihr Teil gefräst wird (`e2e/bar.spec.ts`).
- **Stufe 3 – der Zahlenblock ersetzt.** Öffnet er auf einem Feld mit Text, ist der Text ausgewählt: die erste Ziffer ersetzt ihn, eine neue
  Tiefe über einer eigenen 8 gibt 5 und nicht mehr 85 (`lib/numpad.ts`, zwei Fälle in `e2e/ipad.spec.ts`).
- **Stufe 4 – gemessen als ein Ablauf.** (Die Stufe 4 _dieses_ Umbaus des CAM-Panels – nicht die Stufe 4 des CAM-Umbaus, das Nullpunkt-Modell: Abschnitt „Stufe 4 des CAM-Umbaus“ unten.) `e2e/camflow.spec.ts` (Tablet 1138 × 712, Desktop 1280 × 720, das Blatt 800 × 600) und der letzte
  Fall von `e2e/ipad.spec.ts` (iPad quer 1180 × 820, echte Touches über CDP): ein Tipp auf ein Teil auf dem Tisch, Art, Tiefe und
  Maße in Reichweite, eine Tiefe und eine Breite getippt, das Programm ist so tief wie getippt, **null Scroll-Gesten** (von vornherein null, siehe unten); dazu der Weg
  über den Namen einer Zeile und die Zustände „verschieden“, Gravur neben Fräsungen und „Nicht fräsen“.

Abweichungen und Kosten, bewusst:

- Der angeheftete Kopf mit der Leiste kostet am Tablet 150 von 572 px des Panels (26 %), auch wenn nichts gewählt ist.
- Ein Tipp auf den Namen oder den Haken einer Zeile zeigt die Karte nicht (die Zeile muss unter dem Finger bleiben): Art und Tiefe
  stehen dann in der Leiste, die Maße liegen oberhalb. Nur ein Tipp auf den Tisch holt die Karte.
- Die Zeilen der Liste sind am Tablet 240–300 px hoch; eine Liste mit vielen Teilen ist lang, und eine Zeile zu finden heißt, die
  Liste zu scrollen (das ist nicht die Beschwerde, aber es bleibt).
- Die Datei eines Imports ist eine Gruppe: die Leiste ändert alle ihre Konturen, einzelne erst nach „Gruppierung aufheben“.
- Im Blatt am Maschinen-Bildschirm (800 × 600) stehen Art und Tiefe in der einen Zeile des Kopfes und sind schon bei „halb“ zu
  bedienen; „voll“ deckt den Tisch zu, dort ist kein Tipp auf den Tisch möglich. Schmaler als 700 px scrollt der Kopf bei „halb“ mit und zählt dann für das Aufdecken und die Scroll-Ränder nicht als angeheftet (`--cam-pinned` ist 0).

Nicht geprüft: ein echtes iPad (Safari: `position: sticky` im Panel, die Auswahlliste des Systems, der Zahlenblock über dem Kopf, der
Hinweis eines gesperrten Knopfs auf dem Finger; im Browser-Test stehen Chromium mit abgeschalteter Scroll-Verankerung und die
Touch-Emulation dafür), der Maschinen-Bildschirm, englische Texte in diesen Breiten und was ein Bediener an der Werkbank daraus macht.

**Die Layout-Freigabe nach DESIGN.md §11.3 fehlt.** Der Guide verlangt vor jedem Screen ein ASCII-Layout mit Elementliste und die
Freigabe des Betreibers. Für das umgebaute CAM-Panel (die Leiste im angehefteten Kopf, die Zeilen mit dem Satz „Außen · 6 mm tief“,
die Karte oberhalb der Liste, die Schalter) ist das nicht geschehen: Es wurde aus den beiden Sätzen des Betreibers nach den drei
Entwürfen und Gutachten gebaut, ohne dass ihm das Layout vorgelegt und von ihm freigegeben wurde – die Wahl unter den Entwürfen traf
nicht er. Er hat es noch nicht beurteilt; sein erster Blick am iPad (Merkliste cam-ux26) ist diese Freigabe, und was er dort ändern
will, ändert sich. Was nicht gebaut ist, steht mit Grund in der Merkliste (`docs/merkliste.md`, Gruppe
„Umbau des CAM-Panels: nicht gebaut“).

*(Stand 2.12.2026: Das Layout M des CAM-Umbaus ist die Wahl des Betreibers (Entscheidung 7 der Entscheidungsdatei), also kein Layout ohne seine Freigabe mehr. Was er nicht beantwortet hat – das Panel im CAM „zu“ mit Fenstern auf Wunsch, die Ausnahme „Symbole ohne Wort“, 44 px nur im CAM –, steht als Annahme in `docs/cam-umbau-entscheidungen.md`, „Stufe 3.2 – gebaut“, und in DESIGN.md.)*

## Umbau des CAM-Layouts: Layout M (Stufe 3.2 des CAM-Umbaus, gebaut)

Das Zeichnen/CAM hat kein Panel neben dem Bild und keine Aktionsleiste mehr (nur der Serienablauf behält sein Panel). Um den Tisch liegen angedockt, als Zeilen und Spalte eines Rasters, die **Werkzeugspalte** (links), die **obere Leiste** und der **Streifen** (unten); Teile, Eigenschaften und Probleme sind **Fenster** über dem Bild. Die Entscheidungen, die Annahmen (einzeln änderbar) und was ungeprüft ist: `docs/cam-umbau-entscheidungen.md`, „Stufe 3.2 – gebaut“. Wie es aussieht und wo die Maße liegen: DESIGN.md §4 und §5. Code: `components/cam/*` (`CamStage`, `CamTools`, `CamTopBar`, `CamStrip`, `CamHint`, `CamDrawers`, `PartsDrawer`, `GroupRow` (Stufe 3.3), `PropsWindow`, `ProblemsWindow`, `PartOptions`, `SelectionOptions` (Stufe 3.3), `DrawingProps`, `PropFields`), `ui/float.tsx`, `ui/name-hint.tsx`, `ui/prop-row.tsx`, `lib/longPress.ts`, `lib/camHint.ts`, die Stile `camchrome.css`, `cambar.css`, `camtools.css`, `camprops.css`, `float.css`.

**Wo die alten Karten des Panels jetzt liegen** (alt → neu):

| Bisher (das Panel der Stufen 1–2 „Gesten“) | Jetzt (Layout M) |
|---|---|
| Kopf: Zurück, Auswahlleiste (Art, Tiefe), Rückgängig, Wiederholen | **Obere Leiste** (eine Zeile, in jedem Zustand gleich hoch); dazu Größe, Fräser, Kopie, Löschen und das „…“ zum Eigenschaftenfenster |
| „1 · Zeichnen“: die Kacheln Rechteck, Kreis, Langloch, Text, Datei | **Werkzeugspalte** links (ein Tipp legt die Form sofort auf den Tisch) |
| „Weitere Grundformen“ (die Falte) | Flyout „Weitere Formen“ der Spalte (Ellipse, Stern, Zahnrad, Spirale) |
| Modus „Messen“ (Chip) | „Messen“, ein Schalter der Spalte; das Messergebnis steht in der Hinweiszeile |
| Der Satz zum Rahmen (`FrameHint`), die Notizen zur zuletzt geöffneten Datei | **Hinweiszeile** im Streifen (die Notizen 8 s, die Einzelheiten im Fenster Probleme) |
| Karte der Auswahl: Name, Maße, Duplizieren, Löschen, Alles auswählen, Auswahl umkehren, Gruppieren, Drehen und Spiegeln, Ausrichten und Verteilen, Verschachteln, Raster, Farbe, Eintauchen, Reihenfolge | **Fenster Eigenschaften, Reiter „Teil“**: Zeilen „Name links, Wert rechts“ und Reihen von Symbolknöpfen; Größe, Kopie und Löschen zusätzlich in der oberen Leiste |
| Die Wahlen der Zeile: Seite, Haltestege, Richtung, Ecken, Werkzeug | Fenster Eigenschaften, Reiter „Teil“, **Optionen** (`PartOptions`): bei **einem** Teil dessen Block; **seit Stufe 3.3 bei zwei oder mehr Teilen die Karte „Auswahl“** (`SelectionOptions`; vorher bei einer gewählten Gruppe ein Block je Kontur und bei mehreren Gruppen keine), dazu bei einer Gruppe bis 24 Konturen die Falte „Konturen einzeln“ mit dem Block jeder Kontur |
| „Fangen und Abstände“ (die Falte) | Streifen: „Fangen“ (Schalter); Menü „Anzeigen“: „Abstände zeigen“ und „Beschriftungen zeigen“ |
| „2 · Wie wird gefräst?“, die Liste der Teile | **Fenster Teile** (die Zeilen sind nur eingehängt, solange es offen ist); „Zeichnung leeren“ und „Alle einblenden“ darin; **seit Stufe 3.3 eine Zeile je Gruppe** (`GroupRow`: ein Raster aus 600 Löchern ist eine Zeile, aufklappbar zu den Teilen) |
| Werkzeug der Zeichnung, Standardtiefen, Erweitert, Farbgruppen, Serie, „Von beiden Seiten fräsen“, Projekt öffnen und speichern, „Als .nc speichern“ | Fenster Eigenschaften, **Reiter „Zeichnung“** |
| „3 · Ansehen und übergeben“: Probleme, Unterschiede, Werkzeughinweise, Hinweise zur Zweiseitenarbeit, die Notizen zur Datei | **Fenster Probleme** (die Zahl steht am Knopf „Probleme“ im Streifen) |
| „Zeichnung auf den Tisch legen“ und der Satz „Auf dem Tisch liegt …“ | Hinweiszeile (ein Zustand mit Knopf; er bleibt, bis die Zeichnung auf dem Tisch liegt); der volle Satz im Fenster Probleme |
| „G-Code erzeugen“ (Knopf am Fuß der Karte) | **Streifen, rechtes Ende** (ein Tipp, gesperrt mit Grund) |
| „Großbild“ im Kopf der Bühne | nur im Serienablauf; die Suche „Großbild“ führt aus dem CAM nach Einrichten |
| Das Alarm-Banner (lag über dem Fuß der Bühne und deckte dort den Streifen) | **Zeile des Rasters** zwischen Bild und Streifen; solange ein Alarm steht, liegen die Toasts oben im Bild |
| – (neu) „Beschriftungen zeigen“ | Einstellungen → Maschine und das Menü „Anzeigen“ |

**Abweichungen vom Guide in diesem Umbau** (DESIGN.md beschreibt das Layout M selbst; hier steht, was der Guide für die Umsetzung offen sagt oder wo sie hinter ihm bleibt):

- **Der Name eines Symbolknopfs ist fast überall ohne Hover zu lesen** (langes Drücken), nicht beim Auge und beim × jeder Zeile im Fenster Teile, **beim Aufklappknopf und beim Auge einer Gruppenzeile (seit Stufe 3.3)** und bei „Großbild“ im Serienablauf (DESIGN.md §7/§8; Abweichungen oben, Merkliste `cam-lm9`, `cam-grp9`).
- **„Beschriftungen zeigen“ reicht nur bis zur Werkzeugspalte und den Reihen des Eigenschaftenfensters**, und mit ihm fällt das freie Bild am Tablet unter die 55 % der Abnahme (54,3 % bei 1138 × 712; Merkliste `cam-lm8`).
- **Ein offenes Fenster liegt über der Legende** (Absicht der Umsetzung; DESIGN.md §4 nennt die gemessenen Zahlen; Merkliste `cam-lm6`) **und über dem Teil, das gerade bearbeitet wird**; die Ansicht macht keinen Platz und das Fenster lässt sich nicht verschieben (DESIGN.md §4, „Bekannt und nicht geprüft“; Merkliste `cam-lm13`).
- **Die Hinweiszeile nennt Funktionen nach dem Gebrauch**, nicht beim Hovern oder Fokussieren (Merkliste `cam-lm12`); sie hat bis zu zwei Zeilen Text in 44 px (seit der Nachbesserung nach der unabhängigen Prüfung, vorher eine Zeile; der Entwurf sah zwei vor) und sagt auch, was im Weg steht (Art `attention`) und – seit Stufe 3.3 – dass eine Gruppe gewählt ist (Art `group`, danach, vor dem Standardsatz).
- **Das freie Bild ist nicht in jedem Fenster 55 %** (DESIGN.md §4: 53,6 % bei 600 × 800, 54,3 % bei 1280 × 600, 54,5 % bei 1024 × 600; Messung eines Skeptikers der unabhängigen Prüfung); die Spec hält die Schwelle nur im Fenster des Projekts und bei 820 × 1180.
- **Der Alarm ist eine Zeile des Rasters zwischen Bild und Streifen** (nach der unabhängigen Prüfung; vorher lag das Banner über dem Streifen und deckte seine Knöpfe), die Toasts liegen dann oben im Bild; gehalten von `e2e/camchrome.spec.ts` im Fenster des Projekts, bei 820 × 1180 nur in einer Wegwerfprobe, nicht bei 600 px und nicht auf Englisch gemessen (DESIGN.md §4).
- **„G-Code erzeugen“ ist ein Tipp**, kein Halten und kein Dock – wie der Knopf der Karte es war.
- **Kein Werkzeug „Auswählen“, kein Nullpunkt-Chip, kein Zeichnen durch Ziehen** (`cam-lm1`, `cam-lm2`, `cam-lm3`; die Stufe 4 hat den Chip nicht nachgeholt: der Nullpunkt steht als Marke auf dem Tisch und „Bezugspunkt der Zeichnung“ als Schalter im Menü „Anzeigen“, Abschnitt „Stufe 4 des CAM-Umbaus“ unten, `cam-zero3`); **kein einzeiliger Kopf** der Statusleiste (Entscheidung 10 war nur für 800 × 600 begründet, Entscheidung 11 streicht den Bildschirm): die Statusleiste ist überall gleich.

**Abnahme für das Layout M** (DESIGN.md §11; im Browser gemessen auf privaten Fassungen in Chromium ohne GPU, an `e2e/camchrome.spec.ts`, `bar`, `depth`, `camflow`, `viewcluster`, `legend` und den CAM-Fällen von `control`, `steps`, `series`, `areas`; `usability` hat keinen CAM-Inhalt und lief unverändert; Stand am Ende von Phase 3b, Gates der Stufe: siehe unten): Ziele 44 px in Spalte, Leiste, Streifen und Fenstern bei 1138 × 712, 1280 × 720 und 820 × 1180 (für die Fenster misst die Spec nur die Schließknöpfe und die Reiter; der Inhalt der Fenster ist einmalig gemessen, ohne Spec) und 8 px Abstand in Spalte, Leiste, Streifen und bei den Ansichtsknöpfen (nicht in den Fenstern; die zwei Reiter des Eigenschaftenfensters liegen 2 px auseinander); PAUSE und NOT-HALT unverändert, 24 px auseinander, bei offener Spalte, Leiste, Streifen und jedem Fenster frei; das Bild ändert beim Wählen und beim Öffnen eines Fensters weder Größe noch Lage und ist mit Beschriftungen aus 61 % (Tablet, Desktop) bzw. 66 % (hochkant) des Fensters (Gegenprüfung: 60,8 und 66,2 %; **nicht überall ≥ 55 %**, s. o.); ein Fenster zugleich, kein Dialog, die Suche öffnet es ohne Klick und ohne Fokus; die Stufen der oberen Leiste und des Streifens fünf Breiten lang (1280 / 1138 / 1024 / 820 / 700) ohne Überlappung und mit gleicher Höhe. **Nicht geprüft:** ein echtes iPad, Safari, ein Windows-Rechner, eine GPU, das lange Drücken ohne Chromium, die englischen Texte und das helle Thema in diesen Breiten (nicht in e2e-Fällen), die Specs `arrange`, `tabs`, `hide`, `colors`, `toolpath-options`, `tools`, `select`, `snap`, `measure`, `frame`, `onefinger`, `drawlayers`, `camperf`, `raster`, `shapes`, `fonts`, `nest`, `find`, `flip` und `ipad` zum Zeitpunkt der Messungen (Phase 3c hat sie migriert; nach den Berichten der Lanes W2a bis W2c, die im Repo nicht stehen, grün auf privaten Fassungen in `tablet`, `desktop` und `ipad`); ein Fall der Spec war absichtlich rot (der Reiter des Eigenschaftenfensters beginnt oben – ein echter Fehler, danach in `PropsWindow` behoben; dieser Absatz stammt von vor den Läufen der Nachbesserung, in denen `camchrome.spec` in beiden Projekten grün gelaufen ist – Lane F1 vor ihren letzten Änderungen, Lane F3 im Projekt `tablet` auf ihrem endgültigen Quelltext).

**Stand nach der unabhängigen Prüfung und der Nachbesserung (2.12.2026):** `tsc` sauber und die Unit-Suite grün mit 233 Dateien und 3182 Tests (ein Lauf der Lane F3 am Ende), das Projekt `ipad` mit 49 Fällen grün (Lanen F1 und F3, private Fassungen, Chromium mit Touch-Emulation); der ganze e2e-Lauf und `pnpm check` auf dem endgültigen Baum: voller e2e-Lauf auf dem endgültigen Baum 930 von 939 bestanden, 1 fehlgeschlagen (Last: einzeln dreimal grün), 8 durch ihre Projektbedingung übersprungen; `pnpm check` grün – Einzelheiten in `CLAUDE.md`, „Commands“. Was die Prüfung fand und was daraus wurde: `docs/cam-umbau-entscheidungen.md`, „Nach der unabhängigen Prüfung“.

### Stufe 3.3 des CAM-Umbaus (2.12.2026): die Karte „Auswahl“, das Raster als eine Gruppe, eine Zeile je Gruppe, die Reihenfolge als Block

Anlass ist der Wunsch des Betreibers vom 2.12.2026 („Wenn ich mehrere Objekte in CAM ausgewählt habe, z. B. eine Lochreihe, werden mir die ganzen einzelnen Karten dafür angezeigt; wenn ich jetzt den Fräser wechseln möchte, muss ich das für alle einzeln tun. Ich möchte so etwas zusammenfassen können, z. B. Elemente gruppieren und für alle gruppierten Elemente nur noch eine Karte anzeigen mit Einstellungen wie Frästparameter und Fräser. Das macht dann auch das Schieben der Bearbeitungsreihenfolge einfacher.“) und seine Entscheidung: **„Ja, Raster starre Gruppe. Leg los“.** Das Layout M – Raster, Spalte, Leisten, Fenster – blieb, wie es war; die Stufe ändert drei Stellen in ihm. Die Entscheidung, die Annahmen (jede wird dem Betreiber noch vorgelegt), der Stand der Prüfung und was offen ist: `docs/cam-umbau-entscheidungen.md`, „Stufe 3.3 – gebaut“; Maße und Verhalten: DESIGN.md §4, §5, §8; die Gates: `CLAUDE.md`, „Commands“.

| Bisher (Stufe 3.2) | Jetzt (Stufe 3.3) |
|---|---|
| Optionen im Eigenschaftenfenster: bei einer gewählten Gruppe ein Block je Kontur (eine Reihe aus 20 Löchern: 20 Blöcke), bei mehreren Gruppen oder „allem“ über mehrere Teile keine | **Eine Karte „Auswahl“ für zwei oder mehr Teile** (`SelectionOptions`): je Wert eine Zeile (Seite, Haltestege, Laufrichtung, Ecken, Werkzeug), die den gemeinsamen Wert zeigt oder „verschieden“; eine Wahl gilt in einem Schritt (ein Schritt Rückgängig) für die Teile, für die die Zeile etwas bedeutet; wo sie nur für n von m gilt, steht „2 von 3“ hinter dem Namen der Zeile. Ein Teil: sein Block wie zuvor. Die Blöcke der Konturen einer Gruppe bis 24 Konturen stehen in der Falte „Konturen einzeln“ (zu, bis sie geöffnet wird), darüber hinaus gilt „Gruppierung aufheben“ |
| Fräser mehrerer Teile zugleich: nur in der oberen Leiste, die ihn unter 1170 px Leistenbreite weglässt | auch in der Karte („Werkzeug für die Auswahl“); die erste Wahl der Liste nennt, womit die Teile gefräst werden, wenn sie keinen eigenen Fräser haben (bei der Laufrichtung ebenso) |
| Raster: jede Kopie eine Gruppe für sich | **das ganze Raster eine starre Gruppe** (Entscheidung des Betreibers): verschieben, drehen, skalieren, ausrichten, verschachteln und kopieren als Ganzes; ein einzelnes Loch erst nach „Gruppierung aufheben“; das Programm ändert sich dadurch nicht |
| Fenster Teile: eine Zeile je Teil | **Eine Zeile je Gruppe** (`GroupRow`, aufklappbar, ab Werk zu): Häkchen, Aufklappknopf, Name („1–4 · Gruppe aus 4 Konturen“), Farbmarke und Auge für die ganze Gruppe, darunter der Zustand des Auges und wie die Gruppe gefräst wird, daneben das × für die ganze Gruppe |
| Reihenfolge von Hand: für ein Teil; für eine Gruppe nur ein Hinweis | **Eine Gruppe ist ein Block** (`moveGroupInOrder`): „Früher“, „Später“, „Automatisch“ für den Block, die Zeilen „Schnitt a–b von m (Bohrungen)“ je Art |
| Hinweiszeile: … Modi, was im Weg steht, der Standardsatz | dazwischen neu die Art `group`: „Gruppe aus n Konturen: zusammen bewegt. Einzeln: Gruppierung aufheben.“ |

**Abweichungen und Annahmen** (nur die starre Gruppe hat der Betreiber entschieden): die Zeilen der Gruppen sind ab Werk zugeklappt und der Zustand wird nicht gemerkt (er fällt, wenn ein anderes Projekt geöffnet wird); Häkchen, Name und Wort eines Teils in einer aufgeklappten Gruppe wirken auf die ganze Gruppe, nur sein Auge und sein × sind die des Teils; ein × einer Gruppenzeile entfernt die ganze Gruppe ohne Rückfrage (ein Schritt Rückgängig); eine Gruppe ist **ein** Fang- und Abstandsziel (ein Teil neben einem Raster rastet nur an den drei Linien je Achse seines Gesamtkastens ein und bekommt zwischen den Stücken keine Abstandszahlen); ein Blockzug nummeriert den ganzen Rang, danach ordnet „Fahrwege kürzen“ ihn nicht mehr neu, bis „Automatisch“ oder „Reihenfolge zurücksetzen“ gilt, und ausgeblendete Teile der Gruppen des Rangs werden mit nummeriert; wo die Teile einer Gruppe in einer Art mit verschiedenen Fräsern gefräst werden, sagt das Fenster, dass sich die Gruppe dort nicht zusammenschieben lässt, statt es zu versprechen (die Bibliothek ordnet nach dem Fräser zuerst); an der Gruppenzeile gibt es kein Abzeichen für den Platz in der Reihenfolge; Aufklappknopf und Auge der Gruppenzeile haben kein langes Drücken (DESIGN.md §8, Merkliste `cam-grp9`). Die erste Fassung hatte „gilt für n von m Teilen“ nur im `title` – die unabhängige Prüfung hielt das gegen DESIGN.md §8, es steht jetzt auch sichtbar da.

**Abnahme, soweit sie von Stufe 3.3 berührt wird** (DESIGN.md §11): Ziele 44 px und 8 px Abstand – gemessen von Lane D am Baum 6f91b4d, **vor** der Nachbesserung, in den Projekten `tablet` und `desktop` (bei 1138 × 712 und bei 820 × 1180 gleich): Karte, Falte und die Blöcke der Konturen 13 Bedienelemente, das kleinste 44,0 px hoch, das engste Paar 8,0 px auseinander; der Block der Reihenfolge drei Knöpfe von 114,5 px Breite (Tablet), 44,0 px hoch, 8,0 px auseinander; die Gruppenzeile: Häkchen, Aufklappknopf, Auge und × je 44 × 44, der Name 184 × 44 px, die Zusammenfassung 276 × 44 px, die Zeile höchstens 1 px von der Höhe der Zeile eines Teils entfernt; mit allen Teilen ausgeblendet schrumpfte der Name dort auf 86 px – das ist der Mangel, den die Nachbesserung behob, indem das Wort des Zustands unter den Kopf zog (der Name mindestens 120 px breit, in drei Zuständen und zwei Größen, **bis zur Nachbesserung ungemessen und danach nur in einer Spec gehalten, deren Ergebnis die Zeile „Gate of Stage 3.3“ in `CLAUDE.md` trägt**). Die 600-Teile-Zahlen der Prüfung (Chromium ohne GPU, Software-Raster, ein Raster aus 600 Kreisen, fünf Läufe, Mediane; Fenster Teile öffnen 24 ms gegen 181 ms der Fassung davor, „Alles auswählen“ 148 gegen 348 ms, Antippen einer Zeile 130 gegen 312 ms, Anwenden 2 030 gegen 2 061 ms; Aufklappen der Gruppe aus 600 210 ms ohne Vergleich): `CLAUDE.md`, „Teile“. **Nicht geprüft:** ein echtes iPad, Safari, eine GPU, Windows, die englischen Texte der Karte, der Gruppenzeile und des Blocks, das helle Thema dort.

**Was offen ist** (Merkliste, Gruppe „Layout M (Stufe 3.2): nicht gebaut oder offen“, `cam-lm1` bis `cam-lm17`): das Werkzeug „Auswählen“, der Nullpunkt-Chip (in Stufe 4 nicht gebaut, `cam-zero3`), das Zeichnen durch Ziehen, die Legende im Menü „Anzeigen“, mehrere DXF-Dateien auf einmal, Fenster über der Legende, die Werkzeugspalte unter etwa 520 px Fensterhöhe, die Reichweite von „Beschriftungen zeigen“, der Name ohne Hover, ein Durchgang am echten iPad, Fenster offen oder als Spalte, die Hinweiszeile beim Hovern; nach der unabhängigen Prüfung dazu das Fenster, das das bearbeitete Teil deckt (`cam-lm13`), das noch etwa 2,6 Bildschirme hohe Eigenschaftenfenster bei drei gewählten Teilen (`cam-lm14`), der dauerhafte Platz der Zahl am Knopf „Probleme“ (`cam-lm15`), das leere Kopfband im Serienablauf (`cam-lm16`) und der Platz am Fuß eines Fensters nach dem Zahlenblock (`cam-lm17`). Aus dem Wunsch des Betreibers vom 2.12.2026 (Gruppe „Gruppen und mehrere gewählte Teile“, `cam-grp1` bis `cam-grp3`) ist **in Stufe 3.3 gebaut**: eine Karte für jede Auswahl (Fräser, Richtung, Seite, Relief, Haltestege für mehrere Teile zugleich), eine Gruppe als eine Zeile der Teileliste mit einem Raster als einer Gruppe, die Reihenfolge einer Gruppe als Block (Abschnitt „Stufe 3.3“ oben). **Offen nach der unabhängigen Prüfung der Stufe 3.3** (`cam-grp4` bis `cam-grp11`): kein Abzeichen für den Platz an der Gruppenzeile, „Fahrwege kürzen“ nach einem Blockzug, ein Block bei mehreren Fräsern in einer Art, die Karte unter dem ersten Bildschirm des Fensters bei 1138 × 712 und 1280 × 720, ein Raster als ein Fangziel, Aufklappknopf und Auge der Gruppenzeile ohne langes Drücken, Kleinigkeiten an Karte und Gruppenzeile, die Nummer eines ausgeblendeten Teils einer ganz ausgeblendeten Gruppe.

### Stufe 4 des CAM-Umbaus (2.12.2026, gegated am 3.12.2026): das Nullpunkt-Modell

_(Nicht zu verwechseln mit der „Stufe 4“ des Umbaus des CAM-Panels weiter oben: das war die Messung als ein Ablauf. Hier ist die Stufe 4 des CAM-Umbaus gemeint, Punkt 5 der Entscheidungen, `docs/cam-umbau-entscheidungen.md`, „Stufe 4 – gebaut“.)_

Anlass ist die Entscheidung 5 des Betreibers: ein Modell mit zwei Nullpunkten – Maschinen-Nullpunkt und Nullpunkt, die Zeichnung hat keinen dritten –, ein beschriftetes Achsenkreuz („Nullpunkt G54“) auf dem Tisch mit grauen Pfeilen und farbigen Buchstaben X und Y, das CAM-Werkzeug „Bezugspunkt der Zeichnung“ zeigt nur, wo die Teile liegen, und die Nullpunkt-Knöpfe, die per Tippen schreiben, werden Halten-Knöpfe. Dazu der Fund, dass nach „Ziel antippen“ zwei Halten-Knöpfe für denselben Punkt auf dem Bildschirm standen, die an verschiedene Stellen schrieben (`ZeroTool.tsx` gegen `SetZeroCard.tsx`). **Der Stand ist gegated** (3.12.2026, Baum 61da92b: `pnpm check` und der ganze e2e-Lauf grün, die Zahlen stehen in `CLAUDE.md`, Zeile „Gate of Stage 4“; die Commits der Stufe heißen in ihren Nachrichten „WIP“ (alle außer 2c38c92 mit dem Zusatz „NOT gated“) und bleiben, was sie waren): die unabhängige Prüfung ist gelaufen, ihre Nachbesserung auch; von den Bau-Lanes ist kein e2e-Fall dieser Stufe in einem Browser gelaufen, danach liefen die e2e-Lanen und zuletzt der ganze Lauf (siehe unten, „Abnahme“). Der Betreiber hat nur die Entscheidung 5 getroffen; alles andere sind Annahmen des Baus, (29) bis (34) der Entscheidungsdatei.

| Bisher | Jetzt (Stufe 4) |
|---|---|
| Am Nullpunkt des Tisches ein unbeschriftetes Kreuz von 14 px | **Die Nullpunkt-Marke** (`lib/zeroMark.ts`, `drawZeroMark` und `drawZeroChip` in `render/draw.ts`): zwei graue Pfeile entlang +X und +Y, an den Spitzen die Buchstaben X und Y in den Achsfarben, daneben ein Wort – „Nullpunkt“ ohne Status, „Nullpunkt G54“ mit dem aktiven System, „Nullpunkt G54 = Maschinen-Nullpunkt“ bei Versatz null; ein Ring „Maschinen-Nullpunkt“, wo er ein eigener Punkt ist (verbunden, referenziert, Versatz bekannt und nicht null); ein Chip am Rand, wo der Nullpunkt außerhalb des Bildes liegt; die abgewickelte Ansicht der Drehachse behält das alte Kreuz. Unter der Zeichnung, über dem Rahmen des Arbeitsbereichs und der Kontur des Rohteils, kein Eintrag in der Legende |
| Nach dem Antippen des Ziels zwei Halten-Knöpfe für denselben Punkt, die an verschiedene Stellen schrieben | **Eine Schreibstelle, die Karte „Nullpunkt setzen“** (`SetZeroCard`): die Wahl „Nullpunkt kommt auf“ hat als dritten Wert „Ziel im Bild“, der eine Halten-Knopf heißt „Nullpunkt aufs Ziel setzen“ (`setZeroAt`, `G10 L2 P0`, nur X und Y); das Werkzeug im Bild (`ZeroTool`, `HandOver`) wählt und verfeinert das Ziel und verweist auf die Karte |
| „X = 0 … XYZ = 0“, „Nullpunkt übernehmen“ des Tastzyklus und der Stifte-Knopf des Wendens schrieben per Tippen | **Halten-Knöpfe** (`ZeroCard`, `ProbeWizard`, `FlipCard`; beim Wenden steht darunter eine Notiz, wo der Nullpunkt sich seit der Vorderseite verschoben hat). Tipps bleiben aus Gründen: „Verwerfen“ des Tastens, die Wahl G54 … G59, „Speichern“ der gespeicherten Nullpunkte, „Job danach ausrichten“, die beiden „Längenkorrektur setzen“ (DESIGN.md §6.4) |
| „Werkstück“, „Z-Null“, „Maschinennullpunkt“ (fünf Wörter für drei Dinge) | **Ein Wort für jedes Ding** (Annahme (29)): Nullpunkt, Maschinen-Nullpunkt, Z-Nullpunkt, „Z0“ nur für die Höhe, Referenzfahrt, Bezugspunkt der Zeichnung; die Positionsanzeige „Position (Nullpunkt) G54“ und „Position (Maschine)“; acht Schlüssel in `de.ts` und `en.ts`, vierzehn Werte |
| Menü „Anzeigen“: Abstände zeigen, Beschriftungen zeigen | Eine dritte Zeile **„Bezugspunkt der Zeichnung“** (`cam-origin`, ab Werk aus, je Gerät in `lowrider-control.dragAids`): die Hinweiszeile sagt in der eigenen Art `origin` (nach `attention`, vor `group`) „Auswahl ab Nullpunkt: X 12 … 62 · Y 5 … 35 mm“ (jeder Achsbereich mit seiner Einheit durch feste Leerzeichen gebunden, seit Checkpoint 4, von keinem Auge gesehen; `camchrome.spec` liest sie so im ganzen Lauf des Gates); sie liest keinen Maschinenspeicher und schreibt nichts (`lib/camOrigin.ts`); Schnellsuche `camOrigin` |
| DESIGN.md §7: „Achsfarben überall gleich (DRO, Jog, 3D-Achsenkreuz)“ | berichtigt, ein Achsenkreuz im 3D-Bild gibt es nicht; neue Tokens `--stage-axis-x`, `-y`, `-z` (einfache Hex-Werte, in beiden Themen genau die Farben von `--axis-*`) |

**Wo etwas liegt, das früher woanders lag:** der Halten-Knopf des Werkzeugs im Bild ist weg, die Karte „Nullpunkt setzen“ (Einrichten → Nullpunkt) ist die Stelle; die Beschriftung des Achsenkreuzes liegt nicht in der Legende, sondern an der Marke; die Anzeige der Lage der Zeichnung liegt nicht in der Werkzeugspalte und nicht im Streifen als eigener Knopf, sondern als Schalter im Menü „Anzeigen“ und als Satz in der Hinweiszeile. Der Eintrag „Nullpunkt“ im Streifen (Entscheidung 7) und ein Knopf in der Spalte sind **nicht gebaut** (Annahme (32), Merkliste `cam-zero3`, `cam-zero4`).

**Abweichungen und Annahmen** (nur die Entscheidung 5 hat der Betreiber getroffen; die Gründe, die verworfenen Entwürfe und die Lücken stehen in der Entscheidungsdatei): (29) die Wörter; (30) die Gestalt der Marke – das X ist rot, Wort in der Textfarbe, der erste Platz des Wortes 34 px angehoben (gedacht, nicht gemessen), der Platz des Maschinen-Wortes wird gesucht, das Einpassen kennt die Marke nicht; (31) die Karte schreibt, das Bild wählt, und was Halten wird und was Tipp bleibt; (32) „Bezugspunkt der Zeichnung“ als Schalter mit der Zeile `origin` – er **ersetzt**, solange er an ist, den Satz der Gruppe und den Standardsatz zum Rahmen; (33) was mit Absicht nicht gebaut ist (Streifenknopf, Säulenknopf, Maßlinien, Maschinenzeile in der Hinweiszeile, 3D-Achsenkreuz, ein Halten für „Längenkorrektur setzen“); (34) die Nachbesserung nach der Prüfung und die zwei Runden danach – ein Tipp im Bild wählt „Ziel im Bild“ in der Karte nicht (verworfen: es kehrte die gewollte Vorwahl und die Wahl, die stehen bleibt, um), das Werkzeug nennt das Ziel als Gegenstand seiner Zeilen („Ziel: …“) und seit Checkpoint 4 die Wahl, die das Ziel schreibt; bei „Ziel im Bild“ kein Hinfahren-Knopf, nur ein Satz; die sichtbare Überschrift „Nullpunkt kommt auf“; ein Wort, „Karte“, für die Karte; `rememberZero` nimmt den geschriebenen Punkt; `zero()` gibt einen Wahrheitswert zurück; eine G54–G59-Zeile über `command()` löst eine Neulesung von `$G` und `$#` aus; der Platz des Maschinen-Wortes wird gesucht; die Marke liegt nach dem Rahmen des Arbeitsbereichs und der Kontur des Rohteils; das Menü „Anzeigen“ ist 17rem breit; die Lage-Zeile bindet jeden Achsbereich mit festen Leerzeichen.

**Abnahme, soweit sie von Stufe 4 berührt wird** (DESIGN.md §11): Die Bau-Lanes liefen nur Unit-Läufe, auf einem Baum, den die anderen Lanes noch änderten – nicht das Gate. Danach liefen die e2e-Lanes in privaten Läufen (Chromium ohne GPU): **E1** `zero` und `zeromark` je 6 von 6 auf tablet und desktop (der Pixelfall von `zeromark`, der Fall mit der Lupe in `control` und der Fall „the green grows with the job“ in `drawlayers` waren falsche Specs und wurden repariert; der Fehler `cam-zero18` im Werkzeug „Nullpunkt“ wurde in `src` behoben), dazu `control`, `steps`, `jigs`, `series`, `flip`, `find`, `snap`, `camchrome`, `ipad` (49 von 49) und die Nachbarn `rim`, `status`, `legend`, `result`, `raster`, `colors` grün; **E2** die ganze Gruppe `cam` (254 auf tablet, 249 auf desktop), `control` und weitere grün ohne Reparatur und etwa 70 Bildschirmfotos (14 Funde, von der Prüfung zum Teil bestätigt). **Alles das lief vor den Änderungen der Nachbesserung nach der unabhängigen Prüfung** (Malreihenfolge der Marke, Platz des Maschinen-Wortes, Karte „Nullpunkt setzen“ und Werkzeug im Bild, `zero()` und der Verlauf, das Menü „Anzeigen“ mit 17rem). **Danach lief E3** (private Läufe auf dem Baum der Nachbesserung, ein Worker, vor Checkpoint 4): die Gruppe `zero` (`zero zeromark rim status legend result raster colors drawlayers`) 146 grün auf tablet und desktop – die sechs Fälle von `zero.spec`, die die Nachbesserung geändert hatte und die noch kein Browser gesehen hatte, der Pixelfall von `zeromark` und die Pixelspecs gegen die neue Malreihenfolge –, `camchrome find snap` 98 grün und 2 durch ihre Projektbedingung übersprungen, `control steps jigs series flip` im ersten Durchgang 186 grün und 4 rot (je zwei Fälle auf beiden Projekten, beide in der Spec: sie lasen noch die alte Zeile „Maschine: X …“ des Werkzeugs, die die Nachbesserung zu „Ziel: Maschine X …“ umbenannt hatte – repariert, danach 190 grün) und `ipad` 49 grün; zusammen 483 grün, 0 rot, 2 übersprungen. Keine Spec prüft die einmalige Neulesung von `$G` nach einer G5x-Zeile (von den gelaufenen Specs nicht gebrochen, gehalten von `zeroWrites`). **E4** sah danach die behobenen Zustände auf Bildschirmfotos an (dunkel und hell, deutsch, einmal englisch): das Wort des Maschinen-Nullpunkts liegt nicht mehr über der Marke des Nullpunkts, der Rand der Marke schneidet den gestrichelten Rahmen, die Karte mit „Ziel im Bild“ hat keinen abgeblendeten Hinfahren-Knopf mehr, das Menü „Anzeigen“ ist 272 × 194 px mit der dritten Zeile auf einer Zeile; **nicht behoben:** bei „Fräser“ stehen weiter zwei beschriftete, verschiedene Verschiebungen auf einem Schirm, und nach einem Tipp ist die Vorwahl der Karte noch das Fadenkreuz (Checkpoint 4 sagt es in Worten, `cam-zero29`). **Das Gate (3.12.2026, Baum 61da92b):** `pnpm check` grün (Unit-Suite von `control` 245 Dateien / 3567 Tests; die vier Bibliotheken unangetastet bei 100 %; Companion 16 / 291) und der ganze e2e-Lauf (`pnpm e2e --trace off`, Chromium ohne GPU, zwei Worker) **997 Fälle, 989 bestanden, 0 fehlgeschlagen, 0 unbeständig, 8 durch ihre Projektbedingung übersprungen, 1,2 h** (tablet 472 / 0 / 2, desktop 468 / 0 / 6, `ipad` 49 / 0 / 0; übersprungen sind `areas.spec:276` auf tablet, `restwait.spec:478` auf beiden und auf desktop `camchrome.spec:1005` und `:1107`, `camwindow.spec:86` zweimal und `viewcluster.spec:453`) – Einzelheiten in `CLAUDE.md`, Zeile „Gate of Stage 4“. **Von E3 nicht gelaufen waren:** der Rest der CAM-Familie (`bar`, `depth`, `camflow`, `selection` und die anderen; E1 und E2 liefen sie vor der Nachbesserung), `dock`, `dock-results`, `feedback`, `areas`, `connection`, `limits`, `sections`, `features`, `scale`, `usability`, `diagnose` – der ganze Lauf ließ sie alle laufen, ohne Fehler. Der Checkpoint 4 (61da92b) – die Zeile des Werkzeugs mit der Wahl der Karte und die Lage-Zeile mit festen Leerzeichen – ist durch die Specs gegangen, die ihn lesen: `camchrome.spec` liest die Lage-Zeile mit den festen Leerzeichen als einfache, `zero.spec` und `control.spec` finden `zero-in-card`; die Unit-Tests beider Änderungen und die Abdeckung von `lib/media.ts` sind im grünen `pnpm check`. **Nicht beantwortet hat der Lauf:** keine Spec prüft die einmalige Neulesung von `$G` und `$#` nach einer G5x-Zeile (gehalten von `zeroWrites`), keine Spec liest die Worte von `zero-in-card`, und kein Auge hat die zwei Änderungen des Checkpoints 4 gesehen. **Nicht gesehen:** die Marke mit Berührung und mit „Beschriftungen zeigen“, englisch nur ein Bild der Marke und die Karte, das Werkzeug und die Wahl (E4), ihr Platz neben Legende, Raster und Teilen beim Foto des Bretts nur bei 1280 × 720, die Hinweiszeile mit der Lage in englisch und bei 700 px (E4 sah sie deutsch: bei 700 × 900 mit Beschriftungen nur „Auswahl ab…“, die Zahlen im `title`), ein Treffertest des angedockten Knopfes am Fuß der Karte, das Menü „Anzeigen“ bei 600 px und mit Beschriftungen (E3 maß es mit einer Sonde auf dem Projekt `desktop`: 272 px breit, eine Grenze bei 600 px und mit Beschriftungen, `cam-zero8`; seine Höhe maß E1 mit 14rem); die Halten-Knöpfe im Tastzyklus und im Gitter von „X = 0 …“ hat E1 gemessen (alle mindestens 48 px; „Nullpunkt übernehmen“ läuft um 9 px über seine Fläche hinaus, im Bild ganz); ein echtes iPad, Safari, eine GPU, Windows, Berührung über das Projekt `ipad` hinaus.

**Was offen ist** (Merkliste, Gruppe „Nullpunkt-Modell (Stufe 4): nicht gebaut oder offen“, `cam-zero1` bis `cam-zero29`; der Betreiber hat nichts davon entschieden): der Streifenknopf und der Säulenknopf (`cam-zero3`, `cam-zero4`); die Lücken der Lage-Anzeige, ihre Kosten bei 600 Teilen (die Prüfung maß etwa 2,6 ms je Schritt beim Ziehen eines Rasters aus 600 Teilen) und die Grenzen ihres Menüs bei 600 px und mit Beschriftungen (E3 hat die Breite von 272 px gemessen; `cam-zero5`, `cam-zero7`, `cam-zero8`); das Wort „Bezugspunkt“, das Stufe 5 (`cad-refpoint`) nicht mehr hat (`cam-zero6`); die Marke am Bildschirm, das Einpassen ohne Marke, das fehlende 3D-Kreuz, „G54“ bei einem G92 (`cam-zero9`, `cam-zero10`, `cam-zero11`, `cam-zero17`); die Grenzen des Ablaufs (`cam-zero21`; `cam-zero12`, `cam-zero18` und `cam-zero19` sind behoben, am 3.12.2026 gegated und im Katalog abgehakt) und das Wort „Werkstück“ im Hinweis der Punktzeile (`cam-zero20`); Fragen an den Betreiber zu den Schreibern (`cam-zero13` bis `cam-zero16`); Maschinenzeile und Maßlinien (`cam-zero1`, `cam-zero2`); was die Nachbesserung nach der Prüfung dem Betreiber überlässt – der Chip am Rand über der Bahn, das von beweglichen Dingen überkreuzte Wort, die Scheibe des simulierten Werkzeugs auf dem Nullpunkt, eine G5x-Zeile im Programm, das Wort des Maschinen-Nullpunkts ohne Leitlinie, das englische „work zero“ (`cam-zero22` bis `cam-zero27`); was E4 an den behobenen Zuständen fand – das Wort des Maschinen-Nullpunkts auf der gestrichelten Kante des Rahmens und seine schwache Zuordnung zum Ring, die Marke der Maschine und die Scheibe des Werkzeugs neben der Marke (`cam-zero23`, `cam-zero24`, `cam-zero27`), der Schritt „2 · Hinfahren“ ohne Fahrt, gemischte Dezimaltrennzeichen und steifes Englisch (`cam-zero28`), die Lage-Zeile bei 700 × 900 mit Beschriftungen und die zwei beschrifteten Verschiebungen bei „Fräser“ (`cam-zero29`).

## Abnahme je Bildschirm (DESIGN.md §11)

Jeder Bildschirm wurde bei 1280 × 800 und 800 × 600 (dazu iPad quer 1180 × 820 und Telefon
390 × 780, einmal im hellen Theme) gegen die Liste „Abnahme je Screen“ geprüft – an den Bildern und
durch die Tests in `apps/control/e2e` (`areas.spec.ts`, `steps.spec.ts`, `control.spec.ts`,
`ipad.spec.ts`, `usability.spec.ts`, für das CAM-Panel `camflow.spec.ts`).
*(Stand 2.12.2026: Den Bildschirm 800 × 600 gibt es nicht – Entscheidung 11; die Prüfungen unten sind die von damals. Seither gilt für die Prüfung 1280, 1138 und 820 px hochkant, und für das Zeichnen/CAM der Abschnitt „Umbau des CAM-Layouts“ mit seiner Abnahme.)*

Die Kriterien:

1. **Primär** – eine Primäraktion unten rechts; Statusleiste und PAUSE sichtbar
2. **Zustände** – leer · lädt · Fehler · Warnung · Erfolg umgesetzt
3. **Rückmeldung** – nach §6.2 (jede Aktion zeigt ihr Ergebnis, gesperrte Schaltflächen sagen
   warum), Meldungen nach §6.3
4. **Tokens** – nur Tokens und vorhandene Komponenten
5. **Touch/Typo** – Ziele ≥ 48 px (mit dem Finger unter 1024 px 56 px; im Zeichnen/CAM 44 px), Typografie nach §7;
   geprüft bei 1280 und 800 px (damals; seither 1280, 1138 und 820 px hochkant)
6. **Taste** – Tastenkürzel für die Hauptaktion
7. **Bewegung** – keine Bewegung ohne ausdrückliche Bestätigung

✓ erfüllt · ◐ erfüllt mit einer Abweichung (Nummer unter der Tabelle) · – trifft nicht zu

| Bildschirm         | 1 Primär | 2 Zustände | 3 Rückmeldung | 4 Tokens | 5 Touch/Typo | 6 Taste | 7 Bewegung |
| ------------------ | -------- | ---------- | ------------- | -------- | ------------ | ------- | ---------- |
| Start              | ✓        | ✓          | ✓             | ✓        | ◐ (e)        | ✓       | ✓          |
| ① Job              | ✓        | ✓          | ◐ (c)         | ✓        | ◐ (e)        | ✓       | –          |
| ② Werkzeuge        | ✓        | ✓          | ✓             | ✓        | ◐ (e)        | ✓       | ✓          |
| ③ Einrichten       | ✓        | ✓          | ◐ (c)         | ◐ (d)    | ◐ (e)        | ✓       | ✓          |
| ④ Prüfen           | ✓        | ✓          | ✓             | ◐ (d)    | ◐ (e)        | ✓       | –          |
| ⑤ Fräsen           | ✓        | ✓          | ✓             | ◐ (d)    | ◐ (e)        | ◐ (f)   | ✓          |
| Jog / Manuell      | ◐ (a)    | ✓          | ✓             | ✓        | ◐ (e)        | ✓       | ✓          |
| Werkzeugliste      | ◐ (a)    | ✓          | ◐ (c)         | ✓        | ✓            | ◐ (g)   | –          |
| Service & Diagnose | ◐ (a)    | ✓          | ✓             | ✓        | ✓            | ◐ (g)   | ✓          |
| Einstellungen      | ◐ (a)    | ✓          | ◐ (c)         | ✓        | ✓            | ◐ (g)   | ✓          |
| Konsole (Experten) | ◐ (a)    | ✓          | ✓             | ✓        | ✓            | ✓       | ◐ (h)      |
| Meldungszentrum    | ◐ (b)    | ✓          | ◐ (i)         | ✓        | ✓            | ✓       | ✓          |
| Telefon (< 600 px) | ◐ (b)    | ✓          | ✓             | ✓        | ✓            | ✓       | ✓          |
| Zeichnen/CAM (Layout M) | ✓ | ✓          | ◐ (j)         | ◐ (d)    | ◐ (k)        | ◐ (g)   | –          |

Die Abweichungen und ihr Grund:

- **(a) Keine Hauptaktion in den Nebenbereichen und im Jog-Feld:** Service, Einstellungen, die Listen
  und das Jog-Feld haben keine eigene Hauptaktion (DESIGN.md §4: nur wo ein Bereich eine hat; die
  Aktionsleiste zeigt bei offenem Jog-Feld weiter die Hauptaktion des Bereichs darunter, wo er eine
  hat). Ihre Schaltflächen sind sekundär, was die Maschine bewegt, ist ein Halten. Ein „Weiter: …“
  von Bereich zu Bereich, das hier früher stand, gibt es seit Umbau 2, Stufe 1 nicht mehr.
- **(b) Kein „unten rechts“ der Aktionsleiste:** Das Meldungszentrum ist ein Dialog mit seiner
  eigenen Primäraktion unten rechts („Meldungen schließen“). Das Telefon hat keine Aktionsleiste
  und keine Primäraktion: es überwacht nur; PAUSE und NOT-HALT stehen oben.
- **(c) Allgemeiner Grund statt des genauen:** Jede gesperrte Schaltfläche sagt bei Antippen etwas.
  In den älteren Karten (Zeichnen, Abläufe, Kamera, Bibliotheken, Formulare) ist das der Zustand
  der Maschine oder „Voraussetzung fehlt – steht in dieser Karte“, nicht immer der genaue Grund.
- **(d) Bilder mit eigenen Farbwerten:** Tisch, Kamera und 3D zeichnen auf Canvas/WebGL und können
  `oklch`/`color-mix` nicht lesen; sie nehmen die festen `--stage-*`-Farben je Theme (neben den
  Tokens in `theme.css`). Schwarz hinter dem Kamerabild und Weiß auf NOT-HALT stehen als Wert da.
- **(e) 800 × 600** *(Stand vor Entscheidung 11: den Bildschirm gibt es nicht; der Code für schmale Fenster bleibt für das iPad hochkant)*: alle Ziele sind dort 56 px, die Schrift 16 px. Aber die Höhe reicht nicht für
  Bild und Feld zugleich: in der Stellung „halb“ zeigt das Bild nur sich selbst, das Feld zwei bis
  drei Zeilen; „Größer“ gibt dem Feld die Fläche, „Zuklappen“ dem Bild. Auf Start laufen die
  Karten dort als rollende Seite. Die Positionsziffern der Statusleiste sind unter 1280 px 22 px
  hoch (Guide: 28–40 px) und weichen bei sehr langen Werten zuerst – damit PAUSE und NOT-HALT
  nie schrumpfen.
- **(f) Kein Tastenkürzel für den Start:** „Fräsen starten“ ist ein Halten (Finger, Maus oder –
  mit dem Fokus darauf – die Eingabetaste). `Leertaste` pausiert, `Esc` fragt nach dem Abbruch.
- **(g) Keine Taste für eine Hauptaktion:** Es gibt keine Kette „Weiter“ und kein `Strg/Cmd+→`
  mehr (Umbau 2, Stufe 1); die Nebenbereiche haben keine eigenen Tasten (die Schnellsuche
  `Strg/Cmd+K` erreicht jede Funktion).
- **(h) Die Konsole schickt, was man tippt** – das ist ihr Zweck (MDI). Sie steht nur mit
  eingeschalteten Expertenfunktionen da und sagt es darunter; ein Antippen des Verlaufs füllt nur
  das Feld.
- **(i) Meldungen der App teilen sich Ursache · Auswirkung · Maßnahme je Gruppe**; die kritische
  Meldung pulsiert nicht (Alarme werden nie animiert).
- **(j) Zeichnen/CAM, Rückmeldung:** gesperrte Knöpfe (Rückgängig, Wiederholen, „G-Code erzeugen“, das Zurücksetzen der Tiefe) sagen auf Antippen, warum – im Browser per Berührung (Chromium-Touch-Emulation) in `e2e/ipad.spec.ts` („a closed button or field says why on a finger“, nach Layout M umgeschrieben) gemessen für Rückgängig bei leerer Zeichnung, das Zurücksetzen der Tiefe in der oberen Leiste, die gesperrte Tiefe und einen gesperrten Symbolknopf des Eigenschaftenfensters (Verteilen); **nicht** für Wiederholen und „G-Code erzeugen“ im Streifen (Merkliste `cam-ux18`).
- **(k) Zeichnen/CAM, Touch/Typo:** Ziele 44 px statt 48 und 56; der Name eines Symbolknopfs ist beim Auge, beim × jeder Zeile im Fenster Teile, beim Aufklappknopf und beim Auge einer Gruppenzeile (Stufe 3.3) und bei „Großbild“ im Serienablauf nicht ohne Hover zu lesen; mit „Beschriftungen zeigen“ bleiben am Tablet 54,3 % Bild; an keinem echten iPad erprobt (Abschnitt „Umbau des CAM-Layouts“, Merkliste `cam-lm8` bis `cam-lm10`). **Die ganze Zeile „Zeichnen/CAM (Layout M)“ ist von der Umsetzung ausgefüllt; die unabhängige Prüfung der Stufe 3.2 hat das Layout selbst geprüft (Fassung 65b1947), nicht diese Zeile, und die Nachbesserung ist nicht noch einmal unabhängig geprüft worden:** ✓ bei 1 und 2 heißt, die Elemente sind da („G-Code erzeugen“ unten rechts im Streifen; der leere Zustand, die Hinweise, das Fenster Probleme), nicht, dass jemand sie am Bildschirm abgenommen hat.

### Usability-Ziele (§11), gemessen

| Kriterium                                                             | Ziel            | Gemessen                                                                                |
| --------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------- |
| Bekannter Job von Start bis „Fräsen starten“                          | ≤ 8             | **6 Interaktionen** (`e2e/usability.spec.ts`)                                           |
| Pause                                                                 | 1               | **1** (PAUSE oben rechts, oder die Leertaste)                                           |
| Teil im CAM auf dem Tisch antippen: Art, Tiefe und Maße in Reichweite | 0 Scroll-Gesten | **0** – von vornherein, nicht beobachtet: die Hand scrollt nie und tippt nur auf Ziele, die vorher in Reichweite gemessen sind (`e2e/camflow.spec.ts`; **seit Layout M neu gemessen:** über das Eigenschaftenfenster 4 Tipps (das Teil, die Tiefe, „…“, die Breite) und 1 Taste – Strg+A –; die Breite allein über das Breitenfeld der oberen Leiste 2 Tipps und 1 Taste, ohne Fenster; Art und Tiefe stehen immer in der oberen Leiste; die getippten Ziffern zählen nicht mit. Davor, am Panel: 3 Tipps und 1 Taste) |

Der Weg mit sechs Interaktionen: _Zuletzt verwendet_ auf Start → Karte des Jobs → ③ Einrichten →
„X/Y wiederherstellen“ (Halten) → ⑤ Fräsen → „Fräsen starten“ (Halten). Gezählt ist jeder Tipp und
jedes Halten an einer verbundenen Maschine, deren Z-Nullpunkt noch stimmt. Muss Z neu angetastet
werden, kommen der Wechsel nach „Antasten“, die Kachel und das Halten des Tastzyklus dazu (neun,
gezählt am Ablauf, nicht im Test gemessen);
ohne Verbindung noch der Weg zur Verbindung und „Verbinden“. **Stufe 4 des CAM-Umbaus hat diesen Weg nicht verändert** („X/Y wiederherstellen“ war und bleibt ein Halten) und ihn nicht neu gemessen: `e2e/usability.spec.ts` lief von den Bau-Lanes auf dem Baum der Stufe 4 nicht; E2 ließ ihn vor der Nachbesserung nach der Prüfung laufen (grün), E3 danach nicht; der ganze Lauf des Gates (3.12.2026, 61da92b) hat ihn laufen lassen, grün.

Das Zeichnen/CAM hat sein eigenes Ziel, gemessen als Ablauf (`e2e/camflow.spec.ts`; siehe die Abschnitte „Umbau des CAM-Panels“ – die Messung stammt von dort – und „Umbau des CAM-Layouts“):
ein Tipp auf ein Teil auf dem Tisch, danach Art, Tiefe und die Maße des Teils erreichbar, **ohne dass eine Hand scrollt**. Das
Testwerkzeug tippt nur auf die Mitte eines Bedienelements, das es vorher als erreichbar gemessen hat (innerhalb der oberen Leiste oder des
Fensters, in dem es liegt, und von nichts verdeckt); ein Element außer Reichweite lässt den Test scheitern, statt dass der Test dorthin scrollt. Gezählt sind Tipps und
Tasten (getippte Ziffern nicht: „1 Taste“ ist Strg+A); Wheel-Drehungen und Finger-Züge, die die Seite erreichen, zählt ein
Zuhörer – er liest für diese Hand von vornherein null, denn Klick, Taste und Auswahl erzeugen keines der beiden Ereignisse. Die
Null heißt, dass der Ablauf keine Geste braucht, nicht, dass ein Zähler eine gesehen und keine gefunden hätte. Was den Test
scheitern lässt, wenn die Beschwerde zurückkäme, ist die Prüfung der Reichweite vor jedem Tipp und – in dem Fall mit einem
Tipp auf den Tisch und dem Eigenschaftenfenster (Tablet und Desktop) und im Touch-Fall (`e2e/ipad.spec.ts`) – der Stand des Fensters am Ende (das Panel und das Blatt, die es früher hielten, gibt es im CAM nicht mehr).

## Was noch offen ist

Steht mit Grund in [`docs/ideen.md`](ideen.md) („Umbau nach DESIGN.md – nach Etappe 13 offen“):
Probelauf in der Luft, „Nach Operation pausieren“, Operationsnamen aus dem eigenen CAM, genaue
Gründe und eigene Meldungstexte je Fall, echte Spindelstunden, USB-Handrad, Sprachausgabe, die
Ansichten der Drehachse.
