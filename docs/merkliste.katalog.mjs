// Source of the "Merkliste": categories, groups, items. One line per item: [id, group, title, text, kind, flags?]
// kind: vorhanden | klein | gross | forschung | hardware | aufgabe
// flags: { done, want, building }
export const NEW = '2026-11-26';

export const CATS = [
  {
    id: 'scan',
    title: 'Scan & Kamera',
    note: 'Position und Schärfe der Aufnahmen, Kamera und Licht.',
  },
  {
    id: 'cam',
    title: 'CAM / Zeichnen',
    note: 'Wunschliste für den Zeichenbereich. ★ = will ich haben, ✓ = gebaut.',
  },
  {
    id: 'cad',
    title: 'CAD-Katalog: CAM wie ein CAD-Programm',
    note: 'Was die CAM noch aufnehmen könnte. Der Kern ist die erste Tranche in dieser Reihenfolge; Größen und Werte sind Schätzungen, nur die 13 Kern-Einträge sind gegen den Code geprüft. ★ = will ich haben.',
  },
  {
    id: 'ideen',
    title: 'Ideen mit Kamera',
    note: 'Was sich aus dem kalibrierten Auge machen lässt.',
  },
  {
    id: 'bed',
    title: 'Bedienung & Oberfläche',
    note: 'Abläufe glatt machen, bevor neue Funktionen kommen.',
  },
  { id: 'pi', title: 'Pi & Betrieb', note: 'Der Pi beobachtet und meldet, er schützt nicht.' },
  { id: 'hw', title: 'Hardware & Aufbau', note: 'Was gebaut oder gekauft werden muss.' },
  {
    id: 'test',
    title: 'Testen & offene Punkte',
    note: 'Kleine Dinge, die noch zu klären oder an der Maschine zu prüfen sind.',
  },
];

const A = [];
const add = (cat, grp, rows) =>
  rows.forEach(([id, title, text, kind, flags = {}]) =>
    A.push({ id, cat, grp, title, text, kind, ...flags }),
  );

// ───────────────────────── Scan & Kamera
add('scan', 'Position der Aufnahmen (Timing)', [
  [
    'tim-a',
    'Eine Uhr für Bild und Position',
    'Der Pi stempelt Kamerabild und Statusbericht mit derselben Uhr. Im Simulator sank die Streuung der Zeit von 11–33 ms auf 1–2 ms, die fertige Karte wurde dort nicht genauer; bei sehr schlechtem Link gab der Browser-Takt auf, der Pi-Takt nicht. An der echten Maschine ist die Genauigkeit ungemessen.',
    'klein',
    { done: true },
  ],
  [
    'tim-b',
    'Hardware-Trigger statt Uhr',
    'Eine Global-Shutter-Kamera wird von einem FluidNC-Ausgang ausgelöst (M62/M63); die Position des Bildes ist die befohlene Position, es gibt keine Uhr. Ob M62/M63 auf der Jackpot bewegungssynchron schaltet, ist ungeprüft.',
    'gross',
  ],
  [
    'tim-c',
    'Absolute Referenz im Bild',
    'Ein Streifen mit gedruckten Marken am Tischrand gibt die Position aus dem Bild selbst; wirkt gegen jede Verzögerung, aber nur nahe am Streifen.',
    'gross',
  ],
  [
    'tim-d',
    'Adaptives Warten im Stopp-Modus',
    'Das Bild wird gemacht, sobald Position und Bild ruhig sind, nicht nach fester Pause. Schneller, ohne Uhr. Gebaut mit Beleg: nur wo die Bilder selbst zeigen, dass sie frisch sind (Rauschen der Kamera, die Fahrt im Bild gesehen, ruhig über mindestens 150 ms, nicht vor der auf den ersten drei Punkten gelernten Zeit), sonst die feste Zeit wie bisher; die Serie bleibt bei der festen Zeit. Im Simulator fiel die Pause je Bild bei einer Kamera ohne Verzögerung von etwa 1,0 s auf 0,2 s, wo ein Beleg da ist (auf dem Tisch des Simulators kam er erst beim 26. Bild, vermutlich weil die ersten Reihen über blanker Fläche lagen – nicht gemessen; der Scan eines 725 × 290 mm großen Tisches dauerte statt 204 s noch 170 s); bei 0,8 s Verzögerung lag mit fester Zeit ein Bild 1,8 mm daneben, mit Wartezeit keines. An der echten Kamera ist weder der Gewinn noch die Empfindlichkeit gemessen. Grenzen: Ein Bild, das bei der festen Zeit die Fahrt nicht zeigt, wird bei der festen Zeit genommen (und kann von vor dem Halt sein); eine Kamera, die mehrere Sekunden zu spät ist, kann einen älteren Halt als Beleg zeigen (im Simulator bei 5 s: 2 von 8 Bildern 52 mm daneben) – beides tim-j; ein Bild, das bei der längsten Wartezeit noch im Wandel war, wird aufgelegt und einmal je Scan gemeldet (tim-i).',
    'klein',
    { want: true, done: true },
  ],
  [
    'tim-e',
    'Verzögerung an der Maschine messen',
    'Einen Streifen-Scan mit Aufzeichnung fahren und mit dem Auswerter die Verzögerung der Kamera bestimmen (Anleitung in docs/scan.md).',
    'aufgabe',
  ],
  [
    'tim-f',
    'Zeitstempel von ustreamer prüfen',
    'Am Pi mit curl nachsehen, welche Kopfzeilen der Stream pro Bild sendet und was der Stempel bedeutet (Aufnahme, Kodierung oder Senden).',
    'aufgabe',
  ],
  [
    'tim-g',
    'M62/M63 an der Jackpot prüfen',
    'Pulst der Ausgang wirklich in der Bewegung, ohne sie anzuhalten? Mit einer LED oder dem Oszilloskop messen.',
    'aufgabe',
  ],
]);
add('scan', 'Bewegungsunschärfe', [
  [
    'blur-a',
    'Belichtung von Hand kurz stellen',
    'Automatik aus, Belichtung ≤ 2 ms, dafür mehr Licht. Unschärfe = Geschwindigkeit × Belichtungszeit: 50 mm/s und 10 ms sind 0,5 mm, bei 1 ms nur 0,05 mm.',
    'klein',
  ],
  [
    'blur-b',
    'Belichtung aus der App einstellen',
    'Der Companion setzt Belichtung und Verstärkung über v4l2 (Karte in den Kameraeinstellungen), statt per SSH. Gebaut und gegen eine nachgebaute Kamera getestet (eine Attrappe von v4l2-ctl, die Ausgabe nach dem Format von v4l-utils 1.22 geschrieben, nicht von einer Kamera aufgenommen); an einer echten Kamera und mit einem echten v4l2-ctl nicht geprüft – ob ein zweiter Prozess Regler setzen darf, während ustreamer das Gerät hält, und ob die Werte einen Neustart von ustreamer überstehen, ist offen (blur-g).',
    'klein',
    { want: true, done: true },
  ],
  [
    'blur-c',
    'Tempo aus der Belichtung ableiten',
    'Die größte Scan-Geschwindigkeit folgt aus der erlaubten Unschärfe (v ≤ 0,3 mm / Belichtungszeit): Feld „Belichtung (ms)“ im Scan-Panel, 0 heißt unbekannt; unter 5 mm/s wird in Stopps gescannt.',
    'klein',
    { done: true },
  ],
  [
    'blur-d',
    'Schärfstes Bild wählen',
    'Bei mehreren Bildern derselben Stelle das mit dem größten Kontrast nehmen (Varianz des Laplace-Filters).',
    'klein',
  ],
  [
    'blur-e',
    'Unschärfe herausrechnen',
    'Richtungs-Entfaltung bei bekannter Fahrtrichtung und Länge. Hilft begrenzt und verstärkt das Rauschen.',
    'forschung',
  ],
  [
    'blur-f',
    'Blitz oder gepulste LED im Takt der Belichtung',
    'Ein Blitz von 100 µs macht die Unschärfe praktisch null und legt den Zeitpunkt fest. Braucht Trigger oder Strobe-Ausgang der Kamera.',
    'hardware',
  ],
]);
add('scan', 'Kamera & Licht (Hardware)', [
  [
    'cam-hw1',
    'Global-Shutter-Kamera mit USB (UVC)',
    'Arducam OV9782 (Farbe, 1 MP, Trigger über F/G-Pads) oder OV2311 (Mono, 2 MP, Trigger und Strobe). Rolling Shutter schert das Bild in der Fahrt; Global Shutter nicht. Details im Chat vom 26.11.',
    'hardware',
  ],
  [
    'cam-hw2',
    'Objektiv mit geringer Verzeichnung',
    'M12-Objektiv 4–6 mm, Blickfeld auf die Montagehöhe abgestimmt. Die App rechnet keine Verzeichnung heraus.',
    'hardware',
  ],
  [
    'cam-hw3',
    'Licht vom Pi schaltbar',
    'LED-Ring oder Streifen, gestreut, über einen GPIO-Schalttransistor; später als Blitz nutzbar.',
    'hardware',
  ],
  [
    'cam-hw4',
    'Kamerahalterung als Druckteil',
    'Fest verschraubt, senkrecht nach unten, ohne Spiel, mit Anschlag. Fokusring fixieren, Späneschutz vor der Linse.',
    'hardware',
  ],
  [
    'cam-hw5',
    'Zweite Kamera für den Fräser',
    'Waveshare OV4689 USB (MJPEG, 720p@120) plus M12-Objektiv 6–8 mm für Makro, als zweiter Stream im Mitschnitt.',
    'hardware',
  ],
]);
add('scan', 'Scan-Bedienung', [
  [
    'scan-a',
    'Scan-Geschwindigkeit vorab messen',
    'Vor dem ersten großen Scan ein kurzer Probelauf, der Verzögerung und Schärfe an dieser Maschine ermittelt und das Tempo vorschlägt.',
    'klein',
    { want: true },
  ],
  [
    'scan-b',
    'Scan mit Pause und Fortsetzen',
    'Ein abgebrochener Scan macht an der Stelle weiter, statt von vorn.',
    'klein',
  ],
]);

// ───────────────────────── CAM
add('cam', 'Auswählen & Anordnen', [
  [
    'cam-sel1',
    'Mehrfachauswahl',
    'Schalter „Mehrfachauswahl“: ein Tipp auf dem Tisch nimmt ein Teil in die Auswahl oder heraus, ein Tipp daneben lässt sie, wie sie ist; ein Häkchen vor jeder Zeile der Liste tut dasselbe; „Alles auswählen“ und „Auswahl umkehren“ stehen bei der Auswahl. Umschalt/Strg+Tipp und Rahmen aufziehen: cam-sel8, cam-sel9. Stand seit Stufe 2 „Gesten“ des CAM-Umbaus: der Schalter und der Chip „Mehrfach“ sind entfallen – ein Tipp wählt das Teil allein, Umschalt/Strg + Tipp nimmt es hinzu oder heraus, ein Zug auf Leerem zieht einen Rahmen; am Touchscreen bleiben die Häkchen der Liste, „Alles auswählen“ und „Auswahl umkehren“ (cam-sel16).',
    'klein',
    { done: true },
  ],
  [
    'cam-sel2',
    'Ausrichten',
    'Sechs Knöpfe: links, waagerecht mittig, rechts, oben, senkrecht mittig, unten – an der Auswahl (das äußerste Teil bleibt); eine Gruppe zählt als ein Teil. Am Rohteil oder am Tisch ausrichten ist nicht gebaut (cam-sel11, cam-sel12).',
    'klein',
    { done: true },
  ],
  [
    'cam-sel3',
    'Gleichmäßig verteilen',
    'Waagerecht und senkrecht, mit gleichen Abständen oder gleichen Mitten; ab drei Teilen, die beiden äußeren bleiben stehen.',
    'klein',
    { done: true },
  ],
  [
    'cam-sel4',
    'Gruppieren und auflösen',
    'Gruppieren verbindet die gewählten Teile zu einer Gruppe, die sich gemeinsam wählen, schieben, drehen, skalieren und ausrichten lässt; „Gruppierung aufheben“ macht aus jeder Kontur wieder ein eigenes Teil (so lassen sich auch die einzelnen Konturen einer DXF- oder SVG-Datei wählen).',
    'klein',
    { done: true },
  ],
  [
    'cam-sel5',
    'Teile sperren',
    'Ein gesperrtes Teil lässt sich nicht versehentlich schieben.',
    'klein',
    { want: true },
  ],
  [
    'cam-sel6',
    'Teile ausblenden',
    'Auge je Teil: ausgeblendete Teile werden nicht gefräst und stören nicht beim Anordnen. Gebaut: Das Programm erwähnt ein ausgeblendetes Teil nicht (eingeblendet ist es wieder dasselbe Programm, Byte für Byte); auf dem Tisch steht es gestrichelt und blass, lässt sich dort nicht antippen und fehlt bei „Alles auswählen“, „Auswahl umkehren“ und beim Ausrichten; in der Liste bleibt es, abgeblendet, und lässt sich dort wählen und wieder einblenden („Alle einblenden“ steht unter der Liste). Eine Gruppe ist starr: Ein ausgeblendetes Teil einer Gruppe mit sichtbaren Teilen rückt mit. Die Projektdatei merkt es sich (optionales „hidden“, damals Version 1; jede Datei ist seit der Korrektur der Fräsrichtung Version 3 – cam-dir1 – und seit der Taschenstrategie Version 4 – cam-path4). Kein ausgeblendetes Teil schlägt Passlöcher vor oder zählt bei den Hinweisen zum Wenden.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-sel7',
    'Gleiche Art auswählen',
    'Alle Bohrungen, alle Taschen oder alle Teile mit demselben Werkzeug mit einem Tipp wählen.',
    'klein',
    { want: true },
  ],
  [
    'cam-sel8',
    'Umschalt/Strg+Tipp',
    'Am Rechner mit Umschalt oder Strg (Cmd) auf ein Teil tippen nimmt es in die Auswahl oder heraus, ohne den Schalter „Mehrfachauswahl“ anzufassen; Umschalt/Strg und Ziehen auf einem Teil der Auswahl nimmt die ganze Auswahl mit. Gebaut: Die Gestenschicht gibt die Tasten an Tippen und Greifen weiter, aber nur wo eine gehalten ist; der Schalter selbst wird nie umgelegt. Die Tastenliste führt es. Das Mausrad mit Strg (Pinch) bleibt Zoom. Seit Stufe 2 „Gesten“ des CAM-Umbaus gibt es den Schalter „Mehrfachauswahl“ nicht mehr; Umschalt/Strg ist der einzige Weg, am Rechner mit einem Tipp hinzuzunehmen oder herauszunehmen.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-sel9',
    'Rahmen aufziehen',
    'Mit Finger oder Maus einen Rahmen über mehrere Teile ziehen; alles, was er berührt, wird gewählt. Gebaut als Schalter „Rahmen aufziehen“: Beim Loslassen kommen die Gruppen aller sichtbaren Teile in die Auswahl, deren eigener Umriss den Rahmen berührt (Passlöcher und ausgeblendete Teile nie); mit „Mehrfachauswahl“ oder gehaltener Umschalt-/Strg-Taste kommen sie dazu, sonst ersetzen sie die Auswahl. Ein zweiter Finger und ein verlorener Finger nehmen nichts in die Auswahl (am iPad-Lauf mit echten Berührungen geprüft). Solange der Schalter an ist, zieht ein Finger oder die Maus nie ein Teil, sondern immer einen Rahmen; die Ansicht verschieben geht dann mit zwei Fingern, das Doppeltippen zum Einpassen fällt weg („Einpassen“ bleibt). Stand seit Stufe 2 „Gesten“ des CAM-Umbaus: kein Schalter mehr – ein Finger oder die Maus auf leerer Fläche, in einer Fläche oder auf der Linie eines nicht gewählten Teils zieht den Rahmen (je Gerät umstellbar auf „Ansicht schieben“, dann nur noch mit Umschalt/Strg); ein Teil lässt sich erst nach einem Tipp greifen (ein Druck, der 500 ms oder länger auf der Stelle liegt, ist kein Tipp); Hand, zwei Finger, Mausrad, mittlere Maustaste und die Ansichtsknöpfe schieben die Ansicht; der Doppeltipp gilt wieder (Treffer beim Ziehen: cam-sel15).',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-sel10',
    'Tasten für Gruppieren und Ausrichten',
    'Strg+G gruppiert, Strg+Umschalt+G löst auf, Tasten zum Ausrichten – jede mit Zeile in der Tastenliste und in der Schnellsuche.',
    'klein',
    { want: true },
  ],
  [
    'cam-sel11',
    'Am Rohteil ausrichten',
    'Links, mittig, rechts … am eingegebenen Rohteil statt an der Auswahl, etwa zum Mittigsetzen auf der Platte. Der Speicher kennt das Rohteil schon (enteredStock), es fehlt die Wahl in der Oberfläche.',
    'klein',
    { want: true },
  ],
  [
    'cam-sel12',
    'Am Tisch ausrichten',
    'Dasselbe am Arbeitsbereich der Maschine. Der Zeichen-Speicher kennt die Tischgröße noch nicht; sie wird nur im Tischbild aus dem Maschinenprofil abgeleitet.',
    'klein',
  ],
  [
    'cam-snap1',
    'Fangen an Kanten, Mitten und Rohteil',
    'Beim Schieben rastet ein Teil an Kanten und Mitten anderer Teile und am Rohteil ein, mit sichtbarer Hilfslinie. Gebaut als Schalter „Fangen“ (an, das Gerät merkt es sich): Das Teil – oder die ganze Auswahl als ein Kasten – rastet mit links, rechts und mittig (unten, oben, mittig) an der gleichen Linie des Kastens einer anderen Gruppe oder des eingegebenen Rohteils ein, wenn sie näher als 8 Bildschirmpunkte kommt (bei jedem Zoom gleich); x und y getrennt, das nächste gewinnt. Wo nichts nahe ist, gilt das Raster Bit für Bit wie bisher (eine einzige Rundung, in snapMove). Ziel sind nie Passlöcher, ausgeblendete Teile oder Teile der Auswahl; ein ausgeblendetes Teil der bewegten Gruppe zählt nicht mit (gemessen wird der Kasten der Teile, die nicht ausgeblendet sind; das Raster behält den Kasten der ganzen Gruppe); ein Passloch allein rastet nirgends ein. Der Schalter steht zusammen mit „Abstände zeigen“ eingeklappt unter „Fangen und Abstände“. Die gestrichelte Hilfslinie in der Auswahlfarbe steht nur, solange der Finger unten ist. Am Rechner schaltet die Alt-Taste (Option) das Einrasten für einen Zug aus (auch mitten im Zug). Bewusst nur gleiche Linien (links an links, Mitte an Mitte): Kante an Gegenkante würde Teile ohne Fräserraum aneinanderlegen – cam-snap5. Fangen beim Ändern der Größe und Drehen mit den Griffen: cam-snap4. Im Browser mit Maus und mit echten Berührungen geprüft; nicht an der Maschine.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-snap2',
    'Abstände zwischen Teilen anzeigen',
    'Beim Schieben erscheinen die Maße zu den Nachbarn (wie bei Illustrator). Gebaut als eigener Schalter „Abstände zeigen“ (an, das Gerät merkt es sich; unabhängig von „Fangen“): Beim Ziehen steht auf jeder Seite, wo ein Nachbarteil gegenüberliegt (er überlappt in der anderen Achse), eine Maßlinie mit der Zahl in Millimetern („12,3 mm“, Monoschrift, neben der Linie, nicht unter dem Finger). Berührende Kästen haben 0, überlappende keinen Abstand; Teile, die sich nur an einer Ecke treffen, sind keine Nachbarn. Sind zwei Abstände gegenüber gleich (auf 0,05 mm), stehen beide in der Auswahlfarbe und tragen ein „=“. Nicht gebaut: der Abstand zum Rohteilrand (cam-snap6).',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-snap4',
    'Fangen auch beim Ändern der Größe und Drehen',
    'Die Griffe der Auswahl rasten an denselben Linien ein wie das Schieben (Größe an Kanten und Mitten, Drehen an den Winkeln anderer Teile). Bisher rastet nur das Schieben; die Griffe nutzen weiter ihr Raster und die 15°-Schritte.',
    'klein',
  ],
  [
    'cam-snap5',
    'Fangen mit Abstand (Kante an Gegenkante)',
    'Teile nebeneinanderlegen: Eine Kante rastet an der Gegenkante eines Nachbarn ein, aber nicht auf 0, sondern mit einem einstellbaren Abstand (zum Beispiel Fräserdurchmesser + 2 mm). Bisher rasten nur gleiche Linien; Kante an Gegenkante würde ohne Abstand Teile aneinanderlegen, die der Fräser nicht trennen kann.',
    'klein',
  ],
  [
    'cam-snap6',
    'Abstand zum Rohteilrand beim Ziehen',
    'Beim Ziehen auch das Maß zu den vier Rändern des Rohteils zeigen (der Rand, der stehen bleibt), wo ein Rohteil eingegeben ist. Die Abstände zeigen bisher nur Nachbarteile.',
    'klein',
  ],
  [
    'cam-snap3',
    'Raster und Hilfslinien',
    'Raster mit einstellbarem Maß, Lineale, Hilfslinien aus dem Lineal ziehen.',
    'klein',
  ],
  [
    'cam-arr1',
    'Anordnen im Kreis',
    'Kreisförmige Anordnung (Polar-Array) mit Anzahl und Winkel.',
    'klein',
    { want: true },
  ],
  [
    'cam-arr2',
    'Automatisch verschachteln (Nesting)',
    'Der Knopf „Verschachteln“ im Feld „Ausrichten und verteilen“ packt die ausgewählten Teile auf das Rohteil – nach ihren RECHTECKIGEN RAHMEN, nicht nach ihren Umrissen: Formen greifen nicht ineinander, ein L oder ein Ring nimmt den ganzen Rahmen, und was in den Ecken bleibt, bleibt frei. Das Verfahren ist ein einfaches Packen (MaxRects), ein gutes Ergebnis, nicht das beste; es probiert vier Reihenfolgen und nimmt, was am meisten Fläche unterbringt. Es braucht ein eingegebenes Rohteil (Job → Rohteil; ohne ist der Knopf zu, mit Grund) und einen Abstand zwischen den Teilen (ohne Eingabe: Fräserdurchmesser + 2 mm). Drehen ist freiwillig und nur um 90°; erlaubt, ist das Ergebnis nie schlechter als ohne. Zum Rand des Rohteils bleibt kein Abstand, ein Fräser, der außen um ein Teil am Rand läuft, geht um seinen Radius über das Rohteil hinaus. Was ganz im Rahmen eines gepackten Teils liegt (ein Loch in der Platte), geht mit ihm, auch wenn es nicht ausgewählt oder ausgeblendet ist. Wo die Regel aufhört (im Test festgehalten): ein Teil, das nur in den Rahmen hineinragt (eine Kerbe quer über den Rand der Platte), zählt als eigenes Teil und wird getrennt gepackt – vorher mit der Platte gruppieren; Löcher, die ohne ihre Platte ausgewählt sind, werden aus ihr herausgepackt. Was nicht ausgewählt ist und in keinem Rahmen liegt, bleibt, wo es ist – und kann dann unter gepackten Teilen liegen. Ein Teil ohne Platz bleibt liegen und steht mit Namen in der Antwort der Karte. Ein Schritt zum Rückgängigmachen; ändert sich nichts, wird nichts gemerkt. Bei zwei Seiten gehören Vorder- und Rückseite eines Teils vorher in eine Gruppe.',
    'gross',
    { want: true, done: true },
  ],
  [
    'cam-arr3',
    'Reihenfolge der Bearbeitung von Hand',
    'Für ein ausgewähltes Teil: Früher, Später, Automatisch und für alle „Reihenfolge zurücksetzen“; die Karte sagt „Schnitt 2 von 5 (Bohrungen)“, in der Liste trägt jedes Teil mit Nummer ein kleines „Nr. n“. Die Nummer gilt nur unter Teilen, die gleich gefräst werden (Bohrungen, Taschen, Gravuren, Innenkonturen, Außenkonturen): Teile mit Nummer kommen zuerst, die übrigen danach nach Fahrweg. Die Reihenfolge der Arten und „was in einer Kontur liegt, kommt vor ihr“ bleiben immer; wo eine Nummer das bräche, kommt das Teil später und ein Hinweis sagt es. Eine Nummer wird in der Projektdatei gespeichert (0 bis 9999). Ziehen in der Liste ist nicht gebaut (cam-arr4).',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-arr4',
    'Reihenfolge durch Ziehen in der Liste',
    'Teile in der Liste mit dem Finger verschieben, statt „Früher“ und „Später“ zu tippen. Ein Griff in der Zeile, der die Zeilenhöhe nicht ändert und beim Ziehen nichts Falsches anfasst.',
    'klein',
    { want: true },
  ],
]);
add('cam', 'Zeichnen & Formen', [
  [
    'cam-draw1',
    'Freie Linie und Vieleck zeichnen',
    'Punkte antippen, schließen, fertig. Mit Eingabe von Länge und Winkel.',
    'klein',
    { want: true },
  ],
  [
    'cam-draw2',
    'Bögen und Kurven',
    'Bogen und Bézier-Kurven zeichnen und ihre Griffe ziehen.',
    'gross',
  ],
  [
    'cam-draw3',
    'Knoten bearbeiten',
    'Punkte einer Kontur verschieben, einfügen, löschen; Linie in Kurve wandeln. Auch für geladene Konturen.',
    'gross',
  ],
  [
    'cam-draw4',
    'Weitere Grundformen',
    'Das Langloch gab es schon vorher. Neu: ein Rechteck mit einem Radius je Ecke (vier Felder unter „Ecken einzeln“; das Feld „Eckenradius“ setzt alle vier gleich und sagt „verschieden“, wenn sie es nicht sind; ein Radius ist höchstens die halbe kürzere Seite), Ellipse (zwei Radien; zwei gleiche sind ein Kreis), Stern (3 bis 32 Spitzen, Außen- und Innenradius), Zahnrad (6 bis 80 Zähne, Außen- und Fußradius) und Spirale (archimedisch, 0,25 bis 50 Windungen, eine offene Linie). Das Zahnrad hat Trapezzähne und KEIN Evolventenprofil: es sieht aus wie ein Zahnrad und fräst sich als Zahnscheibe, Kettenrad oder Knauf – die Zähne rollen nicht aufeinander ab, zwei davon sind kein Getriebe (cam-draw12). Alle Kurven sind Streckenzüge höchstens 0,01 mm von der wahren Kurve. Ellipse, Stern und Zahnrad werden wie jede Außenkontur geschnitten (außen, mit Stegen); die Spirale wird graviert (auf der Linie, ohne Stege). Die vier Formen stehen zugeklappt unter „Weitere Grundformen“ in der Karte „Zeichnen“. Stern, Zahnrad und Spirale behalten beim Ziehen am Griff ihr Seitenverhältnis und hören auf zu wachsen oder zu schrumpfen, wo ein Maß das Ende seines Bereichs (Radius 0,25 bis 2500 mm) erreicht – sie bleiben, was sie sind. Bekannte Grenze: Gibt man ein Maß ein zweites Mal hintereinander jenseits seines Bereichs ein, bleibt die getippte Zahl im Feld stehen, obwohl Zeichnung, Beschriftung und Datei den Wert des Bereichs haben. Die Projektdatei speichert und liest alle (ein Maß außerhalb des Bereichs wird so gespeichert, wie es gezeichnet ist; ein Maß, das keine Zahl ist oder jenseits des Bereichs liegt, lässt die Skizze weg, die Konturen bleiben). Ein Rechteck mit Eckenradien über 5 m verliert beim Öffnen seine Skizze; die fünf älteren Arten behalten sie wie bisher auch über 5 m.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-draw5',
    'Eigene Schriften',
    'TTF/OTF-Schriften in Konturen umwandeln; Zeilenabstand, Buchstabenabstand, Text auf Linie oder Kreis.',
    'gross',
  ],
  [
    'cam-draw6',
    'Maße als Formel',
    'Eine Tabelle mit Maßen (Breite = 2 × Höhe), die das Teil neu zeichnet.',
    'gross',
  ],
  [
    'cam-draw7',
    'Bild nachzeichnen',
    'PNG/JPG in Konturen umwandeln (Vektorisieren), mit Schwelle und Glättung.',
    'gross',
  ],
  [
    'cam-draw8',
    'Foto des Tisches als Vorlage',
    'Die Fotokarte liegt hinter der Zeichnung und kann zum Abpausen genutzt werden (Kontur der Vorlage nachfahren).',
    'klein',
  ],
  [
    'cam-draw9',
    'Seitenverhältnis sperren',
    'Beim Ziehen am Griff bleibt das Verhältnis; Schloss neben den Maßen.',
    'klein',
  ],
  [
    'cam-draw10',
    'Anmerkungen und Maße',
    'Maßpfeile und Texte, die auf dem Tisch stehen, aber nicht gefräst werden.',
    'klein',
  ],
]);
add('cam', 'Konturen bearbeiten', [
  [
    'cam-cont1',
    'Boolesche Operationen',
    'Vereinigen, Abziehen, Schneiden, Ausschließen zweier Teile zu einer neuen Kontur.',
    'gross',
  ],
  [
    'cam-cont2',
    'Versatzkontur',
    'Eine Kontur um ein Maß nach innen oder außen kopieren (zum Beispiel für Rand oder Rille).',
    'klein',
    { want: true },
  ],
  [
    'cam-cont3',
    'Ecken verrunden und anfasen',
    'Rundung oder Fase an gewählten Ecken oder an allen.',
    'klein',
  ],
  [
    'cam-cont4',
    'Konturen schließen und verbinden',
    'Offene Konturen schließen, Lücken bis zu einem Maß überbrücken, Linien zu einer Kontur verbinden.',
    'klein',
  ],
  [
    'cam-cont5',
    'Trimmen und Verlängern',
    'Linien an einer anderen Linie abschneiden oder bis dahin verlängern.',
    'gross',
  ],
  [
    'cam-cont6',
    'Vereinfachen und aufräumen',
    'Doppelte Punkte und Linien entfernen, zu viele Punkte ausdünnen, Richtung umkehren, Selbstüberschneidungen anzeigen.',
    'klein',
  ],
  ['cam-cont7', 'Neigen (Scheren)', 'Zusätzlich zu Drehen und Spiegeln: ein Teil neigen.', 'klein'],
]);
add('cam', 'Haltestege', [
  [
    'cam-tab1',
    'Haltestege je Teil einstellen',
    'Anzahl, Breite und Höhe für jedes Teil einzeln (statt einer globalen Einstellung).',
    'klein',
    { done: true },
  ],
  [
    'cam-tab2',
    'Automatisch verteilen oder von Hand setzen',
    'Gleichmäßig verteilen oder Stege per Tipp setzen, verschieben und löschen.',
    'klein',
    { done: true },
  ],
  [
    'cam-tab3',
    'Stege auf dem Tisch anzeigen',
    'Markierungen in echter Breite an der Stelle, wo der Steg stehen bleibt.',
    'klein',
    { done: true },
  ],
  [
    'cam-tab4',
    'Stege meiden Ecken',
    'Beim automatischen Verteilen rückt ein Steg, der den Fräser über eine Ecke heben würde, auf den nächsten freien Platz zwischen zwei Ecken (gemessen an der Bahn des Fräsers, nicht an der gezeichneten Linie). Kleine Teile ohne ein langes genug gerades Stück und Rundungen behalten ihre gleichmäßigen Plätze; verschoben wird nur die gleichmäßige Verteilung, ein von Hand gesetzter Steg nie. Ein Haken im Stegfeld des Teils und der Standard der Zeichnung unter „Erweitert“; beim Start der Anwendung an (wer eine ältere Datei öffnet, behält deren Werte für die nächsten Zeichnungen der Sitzung, wie bei jeder anderen Einstellung); eine gespeicherte Datei ohne die Angabe wird wie bisher gefräst (aus). Die Markierung auf dem Tisch und der Schnitt fragen dieselbe Funktion der Bibliothek.',
    'klein',
    { want: true, done: true },
  ],
  ['cam-tab5', 'Verteilen nach Abstand', 'Ein Steg alle X mm statt einer festen Anzahl.', 'klein'],
  [
    'cam-tab6',
    'Keilförmige Stege',
    'Dreieckige Stege, die sich leichter abschneiden lassen und weniger Reststeg lassen.',
    'klein',
  ],
  [
    'cam-tab7',
    'Stege nachträglich entfernen',
    'Ein kleines Programm, das die Stege nach dem Herauslösen glatt fräst.',
    'gross',
  ],
  [
    'cam-tab8',
    'Steg-Vorlagen merken',
    'Zuletzt benutzte Steg-Maße je Material und Werkzeug vorschlagen.',
    'klein',
  ],
]);
add('cam', 'Bahnen & Strategien', [
  [
    'cam-path1',
    'Taschenmuster',
    'Spirale oder Zickzack für Taschen; Boden und Wand getrennt schlichten. Teilweise gebaut (4.12.2026, cam-path4): die Spirale gibt es als Wahl „Ausräumen“ – auf Wunsch, nicht als Voreinstellung, und mit Grenzen (Insel, Engstelle, Bahnabstand über 50 % gehen in Ringen, mit Hinweis; cam-pocket4). Nicht gebaut sind Zickzack und der Boden mit eigener Zugabe (cad-pockets); darum bleibt der Eintrag offen.',
    'gross',
  ],
  [
    'cam-path2',
    'Restmaterial mit kleinerem Fräser',
    'Dort nachfräsen, wo der große Fräser nicht hinkam (Ecken, enge Stellen).',
    'gross',
  ],
  [
    'cam-path3',
    'Anfahrbögen',
    'Tangentiales Ein- und Ausfahren an Konturen, damit keine Marke im Schnitt bleibt.',
    'klein',
    { want: true },
  ],
  [
    'cam-path4',
    'Helix zum Eintauchen',
    'Eintauchen in eine Tasche je Teil: Rampe (wie bisher), Helix oder gerade. Die Helix bohrt in jeder Zustellung ein Loch von 1,5 × Fräser (einstellbar von Fräser + 0,5 mm bis 2 × Fräser), das mit der Schlichtzugabe in die Tasche und außerhalb ihrer Inseln liegen muss; passt es nicht, wird mit der Rampe eingetaucht und ein Hinweis („gefräst, aber anders“) sagt es. „Gerade“ sticht mit der ganzen Fräserbreite ins volle Material und gehört nur zu einem Fräser, der in der Mitte schneidet. Vorbohren an einem Punkt ist nicht gebaut (cam-path16). **Gebaut in der Taschenstrategie (4.12.2026; Bibliothek ee127cc und 3e386b1, App 73f4adb, Nachbesserungen fe162ae und 98c1d37; Entscheidungen (39) bis (47) in CLAUDE.md, „The pocket strategy“, und docs/cam-umbau-entscheidungen.md):** Der Bediener wünschte (seine Worte): „Mach Helix-Eintauchen automatisch und bau die Spirale als Strategie.“, fragte nach dem senkrechten Eintauchen („Ich finde das senkrechte Eintauchen nicht gut insgesamt, lieber seitliche Zustellung und in der Tiefe bleiben, macht das Sinn?“) und wollte den Eintauchwinkel je Werkzeug in der Werkzeugverwaltung selbst einstellen („ich möchte den Eintauchwinkel/Winkel der Helix für jedes Werkzeug in der Werkzeugverwaltung selber einstellen können“); sein Prüfstück ist eine Tasche für ein 35-mm-Loch (Kreis Ø 35, Fräser 6 mm). Entschieden hat er damit drei Dinge – das Helix-Eintauchen ist automatisch, die Spirale ist eine Strategie, der Eintauchwinkel gehört zum Werkzeug –; alles Weitere (die Breiten des automatischen Lochs, die Rückfälle, die Grenzen der Spirale, dass „Automatisch“ die Voreinstellung jeder Tasche ist, die nichts nennt, die Dateiversion, die Wörter der Hinweise, wie der Winkel den Fräser der Zeichnung erreicht) ist ein Vorschlag, der in seiner Abwesenheit gebaut wurde und nicht gefragt wurde. Die Falte der Tasche heißt „Eintauchen und Ausräumen“. **Eintauchen:** „Automatisch“ (zuerst in der Wahl, die Voreinstellung für jede Tasche ohne Angabe) bohrt eine Helix mit einem Loch von 1,5 × und, wo das nicht passt, 1,25 × Fräser, wenn der Weg der Helix mindestens 0,75 mm Radius hat – das 1,5-fache also ab einem Fräser von 3 mm, das 1,25-fache ab 6 mm –, sonst taucht es mit der Rampe ein, ohne Hinweis; die Breite des Helix-Lochs liest es nicht. „Rampe“ steht nun ausdrücklich zur Wahl (und als `entry: ramp` in der Datei), „Helix“ und „Gerade“ wie bisher. **Ausräumen:** Ringe (Voreinstellung, kein Schlüssel in der Datei) oder Spirale (cam-pocket4). **Eintauchwinkel je Werkzeug:** Feld „Eintauchwinkel (°)“ in der Werkzeugliste, eine Zahl für Rampe und Helix (cam-ramp1). **Projektdatei Version 4:** eine Datei der Version 3 oder älter wird so gelesen, dass jede Tasche ohne Eintrag „Rampe“ bekommt – was die alte App tat; jede neue Datei lehnt eine ältere App mit „newer-version“ ab (400 von 400 Dateien der Version 4 lehnte der Stand c5a2e54 ab, die Zeichnung blieb unberührt). **Das Programm einer bestehenden Datei bleibt, wie es war:** 96 Zufallszeichnungen der alten App (259 Taschen) als Version 3, 2 und 1 geöffnet, dazu ein zweiter Vergleich mit 400 Dateien: kein Unterschied im Programm; die Fixtures `oldPocketsV3.lowrider.json` und `.nc` stammen von der App vor der Stufe (nie neu erzeugen). Die Bibliothek ohne Angabe von Eintauchen und Strategie macht dasselbe Programm wie c5a2e54 (1 500 Zufallszeichnungen; die drei Goldenen ohne Diff). Eine neu gezeichnete Tasche ohne Angabe wird dagegen automatisch gefräst – das ist die Änderung. **Belegt** am Höhenfeld des Simulators, an einem blinden Prüfer (`packages/cam/test/spiralOracle.test.ts`, `autoEntry.test.ts`), in Eigenschafts- und Fuzz-Tests und in Läufen der Lanes; an der gebauten App probiert: Kreis Ø 35 mit 6-mm-Fräser gibt mit Automatisch 12 G2-Bögen und keinen senkrechten Zug ins Material (7 Einstiege und 7 Abheber bei 7 Ringen), mit „Rampe“ keinen Bogen, mit „Gerade“ drei senkrechte Züge. **Nicht belegt:** ein echter Schnitt – das erste Programm mit Helix oder Spirale gehört auf Abfall mit geringer Tiefe (cam-pocket6) –, die Drehrichtung des Fräsmotors hinter `M3` (cam-dir2), ein echtes iPad, Safari, eine GPU, Windows. Gate (4.12.2026, Code-Stand 98c1d37): `pnpm check` grün, der volle `pnpm e2e` 1008 Tests, 1000 bestanden, 0 fehlgeschlagen, 8 durch ihre Projektbedingung übersprungen (Zahlen: CLAUDE.md, „Commands“, Zeile „Gate of the pocket strategy“). Offen aus dieser Stufe: cam-ramp1, cam-pocket1 bis cam-pocket6.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-path5',
    'Bohren mit Spanbrechen',
    'Tiefe Bohrungen in Stufen (ab 0,05 mm): ohne Rückzug fährt der Fräser nach jeder Stufe ganz hoch und mit Eilgang in sein Loch zurück, mit „Rückzug“ nur so weit hoch (Spanbrechen). Nur für Löcher im Werkzeugdurchmesser; ein größeres Loch wird in einer Helix gefräst und sagt es als Hinweis. Zentrieren vor dem Bohren ist nicht gebaut (cam-path17). Eine Projektdatei, in der Stufe und Tiefe einer Bohrung mehr als 2000 Stufen ergäben (die App kann so etwas selbst speichern: Stufe bis 0,05 mm, Tiefe bis 500 mm), öffnet sich trotzdem: die Stufe und der Rückzug dieser Bohrung entfallen, sie wird in einem Zug gebohrt, und die Meldung nennt das Teil.',
    'klein',
    { want: true, done: true },
  ],
  ['cam-path6', 'Gewindefräsen', 'Innengewinde mit einem Gewindefräser als Helix.', 'gross'],
  [
    'cam-path7',
    'V-Carving',
    'Schrift und Formen mit V-Fräser, Tiefe folgt der Breite (Füllung).',
    'gross',
  ],
  [
    'cam-path8',
    'Mehrere Werkzeuge in einem Programm',
    'Zum Beispiel V-Fräser für die Schrift und Schaftfräser für den Ausschnitt, mit Werkzeugwechsel. Gebaut: Jedes Teil der Liste hat ein Feld „Werkzeug von Teil n“ (Voreinstellung „Wie die Zeichnung“; es erscheint, wenn die Werkzeugliste mehr als einen Fräser hat). Nennen die Teile mehr als ein Werkzeug, ist es ein Programm mit Werkzeugwechsel: die Werkzeuge im Kopf, „Tn M6“ vor dem ersten Schnitt und an jedem Wechsel, die Drehzahl des neuen Werkzeugs danach; die Karte „Ansehen und übergeben“ nennt die Werkzeuge, die im Programm wirklich etwas fräsen, in der Reihenfolge des Programms (ein Werkzeug, dessen Teile alle ungefräst bleiben – ein zu großer Fräser, ein zu kleines Loch –, zählt nicht mit; gelesen aus den Plätzen der Schnitte). Jedes andere Werkzeug fräst mit seinen eigenen Schnittwerten aus der Werkzeugliste (Vorschub, Eintauchvorschub, Zustellung, Bahnabstand, Drehzahl und seit der Taschenstrategie der Eintauchwinkel für Rampe und Helix, cam-ramp1); hat es keine, nimmt es die der Zeichnung und die Karte sagt es; das Werkzeug der Zeichnung nimmt immer die Werte der Zeichnung – den Eintauchwinkel seines Werkzeugs erst nach „Werte aus Werkzeug und Material vorschlagen“. Die Reihenfolge der Arten bleibt (Bohrungen, Taschen, Gravuren, Innenkonturen, Außenkonturen zuletzt), innerhalb einer Art kommt zuerst, was das eingespannte Werkzeug fräst; eine Nummer von „Früher/Später“, die dafür übergangen wird, meldet die App nicht als Hinweis, die Marke „Nr. n (Wunsch m)“ zeigt aber den wahren Platz. Mit einem Werkzeug bleibt jedes Programm Zeichen für Zeichen wie bisher (Test gegen das von Hand gebaute Programm von früher, die Goldenen und die Dateien vor der Fräsbahn-Tranche). Ein V-Fräser, Kugelfräser, Fasenfräser oder Bohrer ist nur für Gravur und Bohren wählbar: die Bibliothek rechnet jeden Fräser als Zylinder seines Durchmessers, ein V-Fräser schneidet aber je nach Tiefe breiter oder schmaler – das ist nicht gerechnet (V-Carving: cam-path7). Als Werkzeug der Zeichnung bietet das Feld die Werkzeuge an, die kein Messtaster sind, und das gerade gewählte; ein Messtaster, der es schon ist (gespeicherte Einstellung, Projektdatei), bleibt zu sehen, gesperrt und als Messtaster benannt, und wird weiter gefräst, ohne Hinweis – die Absage ist nicht gebaut (cam-path26). Nur wo mindestens zwei Werkzeuge im Programm stehen und ihre Nummern genannt werden müssen: Kommt eine T-Nummer in der Werkzeugliste zweimal vor (auch bei einem Werkzeug, das die Zeichnung nicht braucht), ist sie keine ganze Zahl ab 1, oder fehlt das Werkzeug der Zeichnung in der Liste, entsteht kein Programm (die Karte sagt warum; ein Job, der läuft, behält seines); mit einem Werkzeug prüft nichts davon, das Programm bleibt das von früher; ein Werkzeug eines Teils, das es nicht mehr gibt, ein Messtaster oder ein V-Fräser für eine Kontur wird durch das Werkzeug der Zeichnung ersetzt und sagt es. Eine Änderung eines Werkzeugs in der Liste macht das Programm neu. Projektdatei: Version 2 genau dann, wenn ein Teil ein eigenes Werkzeug nennt oder eine Farbe im Gebrauch ist (ein Teil trägt eine Farbe oder die Farbtabelle setzt etwas – cam-ux4); eine ältere App lehnt sie ab; sonst blieb die Datei Version 1 Zeichen für Zeichen wie bisher (Stand 4.12.2026: seit der Korrektur der Fräsrichtung, cam-dir1, war jede Datei Version 3, seit der Taschenstrategie, cam-path4, ist jede Datei Version 4, und jede ältere App lehnt sie ab). Die Durchmesser der genannten Werkzeuge stehen darin, soweit der Leser sie nimmt (0,001 bis 100 mm): ein größerer Fräser steht nur mit seiner Kennung, damit sich die Datei wieder öffnen lässt (der Durchmesser ist nur der Hinweis „hier anders“). Der Start eines Teils nach einem Wechsel fragt nach der gemessenen Länge (zweiter Halt, bei jedem Wechsel im Job; auch das erste Teil des nächsten Stücks fragt, gegen das Werkzeug, mit dem zuletzt gestartet wurde; nicht gefragt wird auf den Wegen unter „Mehr Optionen“ und beim nächsten Abschnitt – genau in cam-path23). Im Simulator schneidet jedes Teil so breit wie sein Werkzeug (der Simulator liest den Durchmesser je T-Nummer aus dem Kopf des Programms: Gravur 3 mm, Ausschnitt 8 mm gemessen in e2e/tools.spec.ts); ein Programm ohne solchen Kopf behält die eine Breite. NICHT gebaut und eigene Einträge: Wenden und Serie mit mehreren Werkzeugen (cam-path21, cam-path22), Messen nach dem Wechsel erzwingen und auch beim Streamen (cam-path23), Kollisions- und Spannmittelprüfung je Werkzeug (cam-path24), die Werkzeug-Identität eines Programms mit einem Werkzeug (cam-path25). Nicht an der Maschine geprüft: ein echter Werkzeugwechsel mit dem Programm (ob die Steuerung nach dem Wechsel richtig weiterfräst, ob G43.1 nach einem Teil bleibt – docs/offene-fragen.md).',
    'gross',
    { want: true, done: true },
  ],
  [
    'cam-path9',
    'Trochoidal schruppen',
    'Kreisende Bahn mit kleiner Eingriffsbreite für Hartholz und Metall.',
    'gross',
    { want: true },
  ],
  [
    'cam-path10',
    'Fläche planfräsen',
    'Opferplatte oder Rohteil planen, mit Muster und Überlappung.',
    'klein',
    { want: true },
  ],
  [
    'cam-path11',
    'Fahrwege kürzen',
    'Die Reihenfolge der Teile einer Art (etwa aller Bohrungen) wird mit einem 2-opt-Verfahren verkürzt, wo die Regeln es erlauben (Art vor Art, Inneres vor der Kontur, nummerierte Teile zuerst); benutzt wird sie nur, wenn der Eilgang im fertigen Programm wirklich kürzer ist als bei „nächstes zuerst“ – nie länger. Das Suchen hat ein festes Budget und hört bei sehr vielen Teilen früher auf. Ein Haken unter „Erweitert“; beim Start der Anwendung an (wer eine ältere Datei öffnet, behält deren Werte für die nächsten Zeichnungen der Sitzung), eine gespeicherte Datei ohne die Angabe wird wie bisher gefräst (aus). Gemessen im Test (vitest auf diesem Rechner, kein Browser, kein iPad): ein Programm aus 300 Löchern 37 ms, aus 300 Außenkonturen mit Stegen 256 ms.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-path12',
    'Tiefe und Materialdicke je Teil',
    'Jedes Teil mit eigener Materialdicke und eigenem Z-Versatz (Stufen im Rohteil).',
    'klein',
  ],
  [
    'cam-path13',
    'Einstieg nur außerhalb des Teils',
    'Bei Ausschnitten außerhalb der Kontur einstechen, wo der Verschnitt liegt.',
    'klein',
  ],
]);
add('cam', 'Prüfen & Simulieren', [
  [
    'cam-sim1',
    'Abtrag simulieren',
    '3D-Vorschau des Ergebnisses: was bleibt stehen, wo liegen Stege, was wird zu tief.',
    'gross',
  ],
  [
    'cam-sim2',
    'Zeit und Materialverbrauch',
    'Geschätzte Fräszeit je Teil und für alles, Länge der Schnitte, Anzahl der Werkzeugwechsel.',
    'klein',
    { want: true },
  ],
  [
    'cam-sim3',
    'Warnung, wenn ein Teil über das Rohteil ragt',
    'Rot markieren, mit Maß, wie weit es herausragt.',
    'klein',
  ],
  [
    'cam-sim4',
    'Eilgang gestrichelt zeigen',
    'In der Vorschau Eilgänge anders zeichnen als Schnitte.',
    'klein',
    { want: true },
  ],
]);
add('cam', 'Import, Export, Projekt', [
  [
    'cam-io1',
    'Zeichnung als SVG oder DXF ausgeben',
    'Die aktuelle Zeichnung für andere Programme speichern.',
    'klein',
    { want: true },
  ],
  [
    'cam-io2',
    'Weitere Formate lesen',
    'PDF-Vektoren, HPGL und Konturen aus STL-Schnitten.',
    'gross',
  ],
  [
    'cam-io3',
    'Vorlagen-Bibliothek',
    'Häufige Teile (Untersetzer, Schlüsselbrett, Schilder) als Vorlage mit Maßen zum Einstellen.',
    'gross',
  ],
  [
    'cam-io4',
    'Mehrere Zeichnungen gleichzeitig',
    'Zeichnungen in Reitern, Teile zwischen ihnen kopieren.',
    'gross',
  ],
  [
    'cam-io5',
    'Benannte Teile und Nummern',
    'Jedes Teil bekommt einen Namen; auf Wunsch eine Nummer im Bild und im Programmkopf.',
    'klein',
  ],
]);
add('cam', 'Komfort', [
  [
    'cam-ux1',
    'Kontextmenü',
    'Langes Tippen oder Rechtsklick auf ein Teil: Kopieren, Löschen, Gruppieren, Ausrichten.',
    'klein',
  ],
  ['cam-ux2', 'Zoom auf Auswahl', 'Ansicht passt sich dem gewählten Teil an.', 'klein'],
  [
    'cam-ux3',
    'Messen in der Zeichnung',
    'Abstand zwischen zwei Punkten der Zeichnung ablesen, ohne etwas zu verändern. Gebaut als Betriebsart „Messen“ (Schalter wie „Mehrfachauswahl“ und „Rahmen aufziehen“, aus beim Schließen der Zeichnung, kein Schritt für „Rückgängig“): Ein Tipp auf den Tisch setzt Punkt A, der nächste Punkt B, ein dritter beginnt neu. Die Punkte rasten nur an klaren Merkmalen ein – Ecken (Abknick ab 30°), Mitten gerader Kanten, Kreismitten, auch von Passlöchern und der Rückseite, nicht von ausgeblendeten Teilen – sonst bleiben sie, wo sie gesetzt wurden; mit der Alt-Taste (Option) sind sie frei. Ein Finger auf einem Punkt verschiebt ihn; ein Doppeltipp setzt keine zwei Punkte, sondern nimmt den ersten Tipp zurück und passt die Ansicht an. Auf dem Tisch stehen Linie, Abstand, ΔX, ΔY und der Winkel (gegen den Uhrzeigersinn von der X-Achse, Y nach hinten), in der Karte dieselben Zahlen und „Messung löschen“. Es wird nichts ausgewählt oder verändert; die Betriebsart beendet Mehrfachauswahl, Rahmen und Stege setzen und wird von ihnen beendet, mit ihrem Ende gehen die Punkte weg. Das Messen der Einrichtung (Messpunkte für den Nullpunkt) bleibt, wie es war. Nicht gebaut: Ecken und Kantenmitten des Rohteils als Ziel (cam-ux7). Seit Stufe 2 „Gesten“ des CAM-Umbaus beendet die Betriebsart die Hand und „Stege setzen“ und wird von ihnen beendet; „Mehrfachauswahl“ und „Rahmen“ gibt es nicht mehr.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-ux7',
    'Messen: Rohteil als Ziel',
    'Die Ecken und Kantenmitten des eingegebenen Rohteils rasten beim Messen mit ein – der Abstand eines Teils zur Rohteilecke wäre damit ein Tipp. Bisher sind nur Teile Ziel.',
    'klein',
  ],
  [
    'cam-ux4',
    'Farben als Bearbeitungsgruppen',
    'Teile einer Farbe teilen sich Tiefe, Werkzeug und Laufrichtung (wie die Farbzuordnung in Estlcam). Gebaut: Vier Farben A–D (Orange, Limette, Türkis, Rosa) – mehr lassen sich unter den Farben, die die Oberfläche für Störung, Schnitt, Auswahl, Fertig und Aktuell vergibt, nicht sauber auseinanderhalten (im Entwurf aus den Farbwerten gerechnet: Orange und Limette ΔE 12 bei Rot-Grün-Schwäche, Türkis und Rosa 17–22 bei Protan; die Schwelle „um 10–12 kaum zu unterscheiden“ ist eine Faustregel, nicht aus dem Projekt). Ein Teil hat höchstens eine Farbe: das Feld „Farbe“ in der Karte der Auswahl gilt für alle gewählten Teile in einem Schritt (ein Passloch nie; ein ausgeblendetes Teil behält sie und zählt als „ausgeblendet“; ein neues Teil bekommt keine – cam-col3). Eine Farbe trägt nur, was an einem Teil schon „ungesetzt“ sein kann: Tiefe, Gravurtiefe, Laufrichtung, Werkzeug und die Vorgaben der Haltestege (Anzahl, Breite, Höhe). Es gilt Teil vor Farbe vor Zeichnung, je Wert, und das rechnet eine einzige Funktion (lib/camGroups.ts, effective): das Programm, die Prüfung von Vorder- und Rückseite gegeneinander, die Stegmarken auf dem Tisch, die Serie, die Platzhalter der Felder und die Obergrenze der Passzahl beim Lesen einer Projektdatei fragen sie; was gezeichnet ist, ist, was gefräst wird. Eine Farbe ohne Werte lässt das Programm Zeichen für Zeichen, wie es ohne Farbe ist (Test mit Außenkontur, Tasche, Bohrungen und Gravur). NICHT von der Farbe getragen: die Art der Bearbeitung, Stege an/aus und Ecken freistellen (das sind je Teil immer feste Werte – cam-col5) und die Reihenfolge der Schnitte (cam-col1). Die Karte „Farbgruppen“ liegt unter der Liste (damit nichts unter dem Finger wegrutscht), ist zugeklappt, bis sie einmal geöffnet wurde, und zeigt nur Farben, die ein Teil trägt, mit ihren Teilen; eine Farbe, die kein Teil mehr trägt, hat keine Werte mehr („Rückgängig“ bringt sie mit dem Teil zurück). Wert und Zuweisung sind Schritte von „Rückgängig“, die Tabelle wird dabei ersetzt, nie überlagert. Auf dem Tisch: der Umriss in der Farbe, 2 px auf einem Rand der Tischfarbe (lesbar auch auf einem Foto); der Buchstabe am Teil ist der Träger, die Farbe das Zweite, ein Zustand nie nur durch Farbe; nur in der Zeichnung, nicht im 3D-Bild und nicht im Lauf (die Kontraste der vier Farben gegen Tisch und Karte stehen in test/theme.test.ts, wie sie auf einem Bildschirm in der Werkstatt aussehen, ist ungeprüft). In der Liste eine kleine Marke fester Größe mit dem Buchstaben, ohne dass sich die Höhe einer Zeile ändert (gemessen in e2e/colors.spec.ts, auch im 800 × 600 Blatt). Der Punkt am Feld einer Farbe sagt „Weicht von der Zeichnung ab (6 mm)“: verglichen wird mit der Einstellung der Zeichnung, nicht mit einer Empfehlung. Kopieren und Einfügen bringt mit, was die Farbe dort setzte – für Buchstaben, die die Zeichnung noch nicht hat; hat sie den Buchstaben schon, gilt ihre eigene Festlegung, nichts wird überlagert; alles in dem einen Schritt von „Rückgängig“. Projektdatei: Version 2, sobald ein Teil eine Farbe hat oder die Tabelle etwas setzt (eine ältere App würde Farben und Tiefen stumm verwerfen und lehnt die Datei deshalb ab); ohne das blieb sie Version 1 Zeichen für Zeichen wie bisher (seit der Korrektur der Fräsrichtung, cam-dir1, war jede Datei Version 3, seit der Taschenstrategie, cam-path4, ist jede Datei Version 4); Werte außerhalb ihrer Grenzen werden weggelassen und gemeldet, ein Werkzeug, das die Werkstatt nicht hat, bleibt gewählt und wird gesagt. Ein V-Fräser, Kugelfräser oder Bohrer als Werkzeug einer Farbe gilt nur für Gravur und Bohren – andere Teile der Farbe werden mit dem Werkzeug der Zeichnung gefräst, die Karte sagt es; Wenden und Serie lehnen ein Werkzeug einer Farbe ab wie das eines Teils (cam-path21, cam-path22). Nicht an der Maschine geprüft.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-ux5',
    'Verlauf der Änderungen',
    'Rückgängig-Liste mit Namen der Schritte, Sprung zu einem früheren Stand.',
    'klein',
  ],
  [
    'cam-ux6',
    'Kopieren zwischen Projekten',
    'Teile in die Zwischenablage legen und in einem anderen Projekt einfügen.',
    'klein',
  ],
]);
add('cam', 'Schon da', [
  [
    'cam-have1',
    'Formen, Text, SVG, DXF; Griffe, Drehen, Spiegeln, Reihen und Spalten',
    'Zeichnen wie in einem Zeichenprogramm, mit Maßen als Zahlen, Rückgängig/Wiederholen und Tasten.',
    'vorhanden',
    { done: true },
  ],
  [
    'cam-have2',
    'Dogbone und T-Bone, Schlichtzugabe, innen vor außen',
    'Ecken freischneiden, Schruppen und Schlichten, sinnvolle Reihenfolge.',
    'vorhanden',
    { done: true },
  ],
  [
    'cam-have3',
    'Beidseitig fräsen, Serien auf Rohlingen, Teile in Abschnitten',
    'Abläufe, die die Kamera nutzen.',
    'vorhanden',
    { done: true },
  ],
  [
    'cam-have4',
    'Projekt speichern und öffnen',
    'Zeichnung als Datei sichern, strikt gelesen, in einem Schritt rückgängig.',
    'vorhanden',
    { done: true },
  ],
]);

// ───────────────────────── Ideen mit Kamera
add('ideen', 'Im Werkstattalltag', [
  [
    'k1',
    'Job aufs Material schieben',
    'Tisch scannen, Job auf dem Foto schieben und drehen: Reststücke nutzen, Astlöcher und Schrauben umgehen, Maserung ausrichten. Für Gezeichnetes geht es schon; offen ist fertiger G-Code aus anderen Programmen.',
    'klein',
  ],
  [
    'k2',
    'Nullpunkt per Fingertipp',
    'Werkzeug „Nullpunkt“ auf Tisch und Kamera: Ecke antippen, Lupe mit Feinschritten, zwei Punkte an der Kante richten eine schiefe Platte aus. Seit Stufe 4 des CAM-Umbaus (2.12.2026) schreibt das Werkzeug den Punkt nicht mehr selbst: es wählt und verfeinert das Ziel, gesetzt wird in der Karte „Nullpunkt setzen“ (Wahl „Ziel im Bild“, ein Halten-Knopf); der Kantenschritt blieb im Werkzeug.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k3',
    'Messen per Fingertipp',
    'Zwei Punkte antippen, Abstand, ΔX/ΔY und Winkel; im Livebild rastet der Tipp auf Löcher ein. Etwa 0,2–0,5 mm genau.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k4',
    'Spannmittel markieren',
    'Antippen, schieben, Größe und Höhe; Warnung mit Namen, wenn Fräsbahn oder Eilfahrt darüber oder hindurch geht.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k5',
    'Auf vorhandene Teile weiterarbeiten',
    'Zwei Bohrungen finden, der Job dreht sich passend.',
    'vorhanden',
    { done: true },
  ],
  [
    'k6',
    'Beidseitig fräsen',
    'In „Zeichnen“ der Schalter „Von beiden Seiten fräsen“; der Job-Raum führt durchs Wenden. Braucht die Y-Achse; an der Maschine noch erproben.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k7',
    'Nachricht mit Foto',
    '„Job fertig“ oder „Alarm“ kommt mit Kamerabild aufs Handy.',
    'klein',
  ],
  [
    'k8',
    'Job-Tagebuch',
    'Foto vorher und nachher, Zeitraffer und Werte zu jedem Job in der Historie.',
    'klein',
  ],
]);
add('ideen', 'Die Kuh fliegt', [
  [
    'k9',
    'Vorlage abfräsen',
    'Schablone, kaputtes Teil oder Edding-Skizze scannen, Kontur erkennen lassen, als Fräsbahn ins CAM, Kopie fräsen.',
    'gross',
  ],
  [
    'k10',
    'Seriengravur auf verstreuten Rohlingen',
    'In „Zeichnen“ „Serie: auf Rohlinge verteilen“: scannen, Rohlinge finden, Motiv oder Namensliste auf alle.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k11',
    'Vorrichtungen mit Markern',
    'Extras → „Vorrichtungen mit Markern“: Marker drucken, Vorrichtung einmal anlernen; danach erkennt die Kamera sie, misst ein und lädt den Job.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k12',
    'Höhe messen mit Laserlinie',
    'Schräger Linienlaser neben der Kamera: Materialdicke, Höhenkarte für Gravuren auf welligem Holz, Reliefs scannen.',
    'gross',
  ],
  [
    'k13',
    'Teile länger als der Tisch',
    'Die Prüfliste bietet „In Abschnitten fräsen“ an: Abschnitt fräsen, zwei Marker aufkleben, schieben, Kamera findet das Teil wieder.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'k14',
    'Optischer Werkzeugcheck',
    'Makrokamera prüft vor dem Job: Fräser gebrochen, Durchmesser, Länge.',
    'forschung',
  ],
  [
    'k15',
    'Soll-Ist-Vergleich',
    'Nach dem Job scannen und mit dem Plan vergleichen: fehlende Schnitte, abgebrochene Haltestege.',
    'forschung',
  ],
]);

// ───────────────────────── Bedienung
add('bed', 'Abläufe', [
  [
    'u1',
    'Die 5 häufigsten Abläufe festlegen',
    'Was wird wirklich oft gefräst? Jeden Ablauf durchgehen und die Schritte zählen.',
    'aufgabe',
  ],
  [
    'u2',
    'Tisch-Ansicht statt vieler Umschalter',
    'Bühne mit Tisch / Kamera / 3D; die Draufsicht ist die Fotokarte mit Job und Fräser.',
    'vorhanden',
    { done: true, want: true },
  ],
  [
    'u3',
    'Nur zeigen, was gerade geht',
    'Ohne Pi kein Mitschnitt, ohne Sensor kein Lastbalken, ohne kalibrierte Kamera nur „Kamera einrichten“.',
    'klein',
  ],
  [
    'u4',
    'Job-Raum nur als Ablauf',
    'Material und Nullpunkt → Prüfen → Fräsen. Kamera als Werkzeug im ersten Schritt.',
    'klein',
  ],
  [
    'u5',
    'Experimentelles ausblenden',
    'Spindellast, Rattererkennung, adaptiver Vorschub, Autolevel unsichtbar, bis die Hardware da ist.',
    'klein',
  ],
  [
    'u6',
    'Feature-Stopp',
    'Keine neuen Funktionen, bis die Kernabläufe sich selbstverständlich anfühlen.',
    'aufgabe',
  ],
  ['u7', 'Mehrere Dateien auf einmal laden', 'Aus dem Umbau-Guide, noch nicht gebaut.', 'klein'],
  [
    'u8',
    'Nach Operation pausieren',
    'Das Programm hält nach einer gewählten Operation an.',
    'klein',
  ],
  [
    'u9',
    'Probelauf in der Luft (Z-Versatz)',
    'Das Programm einmal mit angehobenem Z durchfahren.',
    'klein',
  ],
  ['u10', 'Overrides für die Spindel', 'Spindeldrehzahl während des Laufs verändern.', 'klein'],
  ['u11', 'Eigene Tastenbelegung', 'Tasten selbst festlegen.', 'klein'],
  [
    'u12',
    'Schnellsuche: Treffer in Inhalten',
    'Werkzeuge, Materialien, SD-Dateien, Makros und $-Einstellungen mit der Schnellsuche finden.',
    'klein',
  ],
  [
    'u13',
    'Nullpunkt hat fünf Eingänge',
    'Einen Weg wählen, die anderen zeigen dorthin. Teilweise beantwortet in Stufe 4 des CAM-Umbaus (2.12.2026; im Code und in Tests gelesen, von den e2e-Lanen E1 und E3 in Chromium gelaufen und von E4 auf Bildschirmfotos gesehen, an einem Gerät nicht): ein Punkt wird nur noch an EINER Stelle geschrieben – die Karte „Nullpunkt setzen“ in Einrichten; das Werkzeug „Nullpunkt“ im Bild wählt und verfeinert das Ziel und hat keinen eigenen Halten-Knopf mehr, wo es nicht in Einrichten steht führt „Zur Karte „Nullpunkt setzen““ dorthin; „Ziel im Bild“ ist die dritte Wahl der Karte. Offen: das Kamera-Fadenkreuz und der Fräser sind weiter zwei Wahlen derselben Karte (gewollt), und die Schreiber „X = 0 … XYZ = 0“, das Übernehmen des Tastzyklus, der Stifte-Knopf des Wendens, die Bohrung und das Wiederherstellen aus dem Verlauf schreiben je in ihrem eigenen Ablauf – jetzt alle als Halten, aber nicht über die Karte. Ob das „einer ist der Weg“ genügt, entscheidet der Bediener (cam-zero14 und cam-zero15 sind Fragen dazu). Darum bleibt der Eintrag offen: nur teilweise beantwortet.',
    'klein',
  ],
]);

// ───────────────────────── Pi
add('pi', 'Pi und Betrieb', [
  [
    'p1',
    'Pi per USB-Kabel am Jackpot',
    'Robuste Verbindung zur Maschine statt WLAN; das Tablet hängt nur noch an der Anzeige.',
    'gross',
  ],
  [
    'p2',
    'Pi überwacht jeden Job',
    'Nachricht und Historie auch, wenn Tablet oder PC schlafen.',
    'klein',
  ],
  [
    'p3',
    'Streaming vom Pi statt vom Browser',
    'Zeilenweises Senden so zuverlässig wie der SD-Start.',
    'gross',
  ],
  [
    'p4',
    'Automatische Sicherungen',
    'FluidNC-Konfiguration, Datenbank und Jobs regelmäßig sichern, vor jeder Config-Änderung.',
    'klein',
  ],
  [
    'p5',
    'Wartungszähler',
    'Betriebsstunden und gefahrene Meter pro Achse, mit Erinnerung an Riemen und Lager.',
    'klein',
  ],
  [
    'p6',
    'Mikrofon für Rattern und Bruch',
    'USB-Mikrofon als Ergänzung zum Vibrationssensor.',
    'forschung',
  ],
  [
    'p7',
    'Zweiter Kamera-Stream',
    'Makrokamera am Fräser als zweite Ansicht, im Mitschnitt mit Zeitlupe.',
    'klein',
  ],
  [
    'p8',
    'Jackpot vom Pi aus neu starten',
    'Relais in der 24-V-Leitung, wenn er nach einem Stromausfall nicht im WLAN ist.',
    'klein',
  ],
]);

// ───────────────────────── Hardware
add('hw', 'Hardware', [
  [
    'h1',
    'Licht an der Kamera',
    'LED-Ring oder Streifen, gestreut. Hilft Bilderkennung und Video, verkürzt die Belichtung.',
    'hardware',
  ],
  [
    'h2',
    'Linienlaser für Höhenmessung',
    'Eine einzelne Linie, 1–5 mW, 5 V, fokussierbar, 12 mm. Schräg zur Kamera montiert, vom Pi schaltbar.',
    'hardware',
  ],
  [
    'h3',
    'Tastplatte für Z0',
    'Für den genauen Z-Nullpunkt bleibt die Tastplatte die beste und günstigste Lösung.',
    'hardware',
  ],
  [
    'h4',
    'Pi am 24-V-Netzteil',
    'Step-Down 24 V → 5,1 V, USB-C, mindestens 3 A, mit Sicherung 1–2 A in der Plusleitung.',
    'hardware',
  ],
  [
    'h5',
    'Y-Achse fertig bauen',
    'Erst dann gehen Scan als Fläche, Bohrungen zentrieren und „hierhin“ abseits der Linie.',
    'hardware',
  ],
]);

// ───────────────────────── Testen & offen
add('test', 'An der Maschine', [
  [
    'o1',
    'Not-Halt-Verdrahtung klären',
    'Trennt er die Netzteilspannung oder ist er nur ein Signal an FluidNC? Entscheidet, wo der Pi seinen Strom bekommt.',
    'aufgabe',
  ],
  ['o2', 'Netzteil-Leistung notieren', 'Wie viel Ampere hat das 24-V-Netzteil?', 'aufgabe'],
  [
    'o3',
    'Kamera genau kalibrieren',
    'Nach fester Halterung: Kamerahöhe, Maßstab, Versatz, dann Kurztest „Fräser hierhin“.',
    'aufgabe',
  ],
  [
    'o4',
    'Fotokarte als Streifen testen',
    'Nach der Kalibrierung: Lineal-Zahlen müssen über die Bildgrenzen durchlaufen.',
    'aufgabe',
  ],
  [
    'o5',
    'Mitschnitt am echten Job testen',
    'Zeitraffer und Video, Abspielen auf dem iPad.',
    'aufgabe',
  ],
  [
    'o6',
    'VMware-Adressbereich ändern',
    'VMnet8 nutzt 192.168.178.1, denselben Bereich wie die Fritzbox. Bei Netzproblemen umstellen.',
    'aufgabe',
  ],
  [
    'o7',
    'Streifen-Scan an der Maschine erproben',
    'Mit Aufzeichnung fahren, Verzögerung und Unschärfe messen, Ergebnis auswerten (docs/scan.md).',
    'aufgabe',
  ],
  [
    'o8',
    'Genauigkeits-Check mit Lineal fahren',
    'Vier Punkte bohren, sechs Abstände messen, Korrektur schreiben, Kontrollmessung (README, Abschnitt Genauigkeit).',
    'aufgabe',
  ],
  [
    'o9',
    'Messprotokoll der Kamera ausfüllen',
    'docs/messprotokoll-kamera.md: Maßstab, Wiederholbarkeit, Versatz.',
    'aufgabe',
  ],
]);

add('cam', 'Haltestege', [
  [
    'cam-tab9',
    'Angehobene Strecken im Werkzeugweg zeigen',
    'In der Vorschau des Werkzeugwegs (Tisch und 3D) die Strecken anders zeichnen, auf denen der Fräser über einem Steg angehoben ist. Bisher zeigt nur die Zeichnung die Stege.',
    'klein',
  ],
  [
    'cam-tab10',
    'Stegfeld: Wechsel zwischen Automatisch und Von Hand verschiebt die Knöpfe darunter',
    'Gemessen im Browser: Beim Wechsel schrumpft das Feld der Werte (das Feld „Anzahl“ fällt weg und die Felder rücken zusammen), die Knöpfe darunter wandern bei 1280 px Breite um 82 px. Gefunden, als „Ecken meiden“ dazukam (dessen Kasten steht jetzt in beiden Arten, damit er nichts zusätzlich verschiebt); der Wechsel selbst ist unverändert und nicht behoben. Behebung: das Feld „Anzahl“ von Hand gesperrt stehen lassen, mit Grund.',
    'klein',
  ],
]);

add('cam', 'Auswählen & Anordnen', [
  [
    'cam-sel13',
    'Beziehungen festhalten',
    'Teile an Regeln binden, die beim Ändern bestehen bleiben: ein Loch bleibt mittig im Teil, ein Abstand bleibt 10 mm, zwei Teile bleiben bündig, auch wenn eines größer wird (wie Einschränkungen in CAD).',
    'gross',
  ],
  [
    'cam-sel14',
    'Haltestege-Feld schiebt die Liste beim Abhaken',
    'Das Feld der Haltestege klappte unter dem ersten abgehakten Teil auf und schob die Zeilen darunter um etwa 380 px. Behoben: Das Feld öffnet nur noch auf Wunsch – mit „Stege einstellen“ in jeder Zeile, die Stege hat (ob sie gewählt ist oder nicht), mit dem Häkchen „Haltestege“ oder mit „Stege setzen“ – und schließt mit „Schließen“. Auswählen, Abhaken, Antippen auf dem Tisch, Zeichnen und die Mehrfachauswahl ändern keine Zeilenhöhe mehr (im Browser an drei Zeilen gemessen, jede an einem Platz getippt, der vor dem ersten Haken berechnet war). Dafür wird jede Zeile mit Stegen um den Knopf höher.',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-sel15',
    'Rahmen: Treffer schon beim Ziehen zeigen',
    'Während der Rahmen aufgezogen wird, die Teile hervorheben, die er beim Loslassen nimmt – bisher ändert sich die Auswahl erst beim Loslassen und der Rahmen ist die einzige Rückmeldung. Gebaut (Stufe 2 „Gesten“ des CAM-Umbaus): Der Tisch zeichnet beim Ziehen den Umriss der Gruppen, die der Rahmen nähme (durchgezogen, 2,5 px, in der Auswahlfarbe über dem Rahmen), und über der Mitte seiner Oberkante die Zahl („Kein Teil“, „1 Teil“, „n Teile“ – Gruppen, wie in der Kopfzeile der Karte). Dieselbe Funktion (rectSelection) liefert die Treffer und die Auswahl beim Loslassen, es ist also dieselbe Menge; gehalten an 4 Auswahlen × 2 Arten × 169 Rahmen mit einem ausgeblendeten Teil unter den Teilen (test/camPress.test.ts; Passlöcher sind nicht in dieser Reihe – sie stehen in einem eigenen Rahmen dort, im reinen rectSelection-Test und in e2e/frame.spec.ts; die Reihe vergleicht gezeigte Treffer und Auswahl mit derselben Funktion, sie prüft also die Verdrahtung, kein unabhängiges Soll). Gemessen (Chromium ohne GPU, 1138 × 712 bei DPR 2,25, Slots mit 52 Punkten, ein Rahmen in 90 Schritten über alles, je ein Lauf; vorher = Stufe 1 mit dem Schalter „Rahmen“, ohne Treffer): bei 200 Teilen Handler je Bewegung 0,2 → 0,3 ms (Median), Zeichnen 7,0 → 7,6 ms, 60 → 60 Bilder/s; bei 600 Teilen 0,1 → 0,3 ms, 7,2 → 7,9 ms, 60 → 60 Bilder/s, dazu ein Bild von 41 ms, wenn der Umriss aller 600 beim Stillstand erscheint. Der Umriss wird nur bis 8000 Punkte sofort gezeichnet, darüber erst nach 80 ms Ruhe (cam-sel17); Zahl und Gruppen sind immer sofort. Dieser Lauf hatte meist keinen Umriss (eine Prüfung auf dem privaten Build vor der Korrekturrunde, ein Lauf: von 90 Schritten bei 600 Teilen 11 mit Umriss, bei 200 Teilen 58), und ist der Umriss einer großen Menge nach der Ruhe einmal da, malt ihn jede weitere Bewegung ganz neu (cam-sel17). Nicht an einer GPU und nicht an einem iPad gemessen.',
    'klein',
    { want: true, done: true },
  ],
]);
add('cam', 'Zeichnen & Formen', [
  [
    'cam-draw11',
    'Verbindungen erzeugen',
    'Zinken, Schlitz und Zapfen, Nut und Feder als Vorlage mit Maßen: erzeugt beide Teile passend zur Materialstärke und zum Fräserdurchmesser.',
    'gross',
  ],
  [
    'cam-draw12',
    'Zahnrad mit Evolventenzahn',
    'Ein Zahnrad, dessen Zähne aufeinander abrollen: Evolventenprofil nach Modul, Zähnezahl und Eingriffswinkel, mit Wellenloch. Das Zahnrad von „Weitere Grundformen“ hat Trapezzähne und ist keine Zahnradstufe.',
    'gross',
  ],
]);
add('cam', 'Auswählen & Anordnen', [
  [
    'cam-arr5',
    'Verschachteln nach dem Umriss',
    'Teile nach ihrem Umriss ineinander schieben statt nach ihren Rahmen (ein L in die Ecke eines anderen). Heute packt „Verschachteln“ nur Rahmen. Braucht Geometrie auf Polygonen (No-Fit-Polygon) und wiegt schwerer für die Sicherheit: ein Abstand zwischen Umrissen muss auch für die Bahn des Fräsers gelten.',
    'forschung',
  ],
  [
    'cam-arr6',
    'Verschachteln: Rand zum Rohteil einstellbar',
    'Ein Abstand zum Rand des Rohteils, damit ein Fräser, der außen um ein Teil am Rand läuft, nicht über das Rohteil hinausfährt. Heute ist der Rand 0.',
    'klein',
  ],
  [
    'cam-arr7',
    'Verschachteln auf mehrere Platten',
    'Teile, die auf das Rohteil nicht mehr passen, auf eine zweite Platte legen (eine zweite Zeichnung oder ein zweites Programm), statt sie liegen zu lassen.',
    'gross',
  ],
  [
    'cam-arr8',
    'Verschachteln: nicht Ausgewähltes meiden',
    'Teile, die nicht ausgewählt sind und liegen bleiben, als belegte Fläche behandeln, damit die gepackten Teile nicht darauf kommen. Heute bleiben sie liegen und können unter gepackten Teilen liegen – die Karte nennt diese Teile und warnt davor (nicht aber ein Teil, das ganz im Rahmen eines gepackten liegt: das geht mit, wie ein Loch in einer Platte).',
    'klein',
  ],
]);
add('cam', 'Bahnen & Strategien', [
  [
    'cam-path14',
    'Flächen schraffieren',
    'Eine geschlossene Form mit Linien füllen (Gravur mit kleinem Fräser oder V-Fräser), mit Abstand und Winkel.',
    'klein',
  ],
  [
    'cam-path15',
    'Fase mit V-Fräser entlang der Kontur',
    'Eine Kante anfasen: der V-Fräser fährt die Kontur ab, die Tiefe bestimmt die Fasenbreite.',
    'klein',
    { want: true },
  ],
  [
    'cam-path18',
    'Hinweise der Bahnen auch in der Serie',
    'Die Serie auf Rohlingen nimmt Eintauchen, Spanbrechen und die Nummer der Reihenfolge aus der Zeichnung mit, ihr Programm behält aber nur die Fahrten: passt eine Helix nicht und wird mit der Rampe eingetaucht, sagt die Serie das nicht (die Zeichnung sagt es). Kein Test setzt in der Serie eine dieser Wahlen und fräst es – nur dass sie mitkommen. Seit der Taschenstrategie (cam-path4) kommen „Automatisch“ und die Spirale auf demselben Weg mit (die Serie ruft `itemOperation`); ihre Meldung „Die Spirale geht hier nicht“ (`spiral-not-possible`) sagt die Serie ebenso nicht, denn sie liest von `toolpaths` nur die Fahrten – im Code gelesen, keine Serie mit Spirale gefahren.',
    'klein',
  ],
  [
    'cam-path16',
    'Vorbohren an einem Punkt',
    'Vor dem Fräsen einer Tasche an einem Punkt (etwa dem Einstieg) bohren, mit dem Bohrer oder dem Fräser. Braucht einen eigenen Schritt im Programm und gehört zu „mehrere Werkzeuge in einem Programm“, wenn ein anderer Bohrer dafür gedacht ist.',
    'klein',
  ],
  [
    'cam-path17',
    'Zentrieren vor dem Bohren',
    'Ein Loch vor dem Bohren flach ankörnen (Zentrierbohrer oder Gravur-Fräser), damit der Bohrer nicht wandert. Ein zusätzlicher Schritt je Bohrung, meist mit einem anderen Werkzeug.',
    'klein',
  ],
]);

// Reste aus dem Review der Fräsbahnen (Tranche C): gefunden, nicht gebaut
add('cam', 'Bahnen & Strategien', [
  [
    'cam-path19',
    'Helix: das Feld zeigt auch eine Zahl, die nicht gefräst wird',
    'Wer eine Helixbreite außerhalb von „Fräser + 0,5 mm bis 2 × Fräser“ tippt, sieht im Feld, in der Datei und im Speicher diese Zahl; gefräst wird der nächste erlaubte Wert, und der Hinweis darunter nennt das. Besser: die tatsächliche Breite neben dem Feld zeigen („gefräst mit 12 mm“) oder die getippte Zahl auf den Bereich des Fräsers setzen (die Datei muss die äußeren Grenzen behalten).',
    'klein',
  ],
  [
    'cam-path20',
    'Reihenfolge: Verschieben kann Teile ohne Nummer anderer Arten umordnen',
    'Früher/Später auf einem Teil verspricht nur die Reihenfolge seiner Art. In einer Reihe von Zufallsläufen änderte sich in etwa 13 von 1000 Verschiebungen auch die Reihenfolge einer anderen Art; wahrscheinlich, weil die Bibliothek die kürzere Route nur nimmt, wenn der ganze Eilgang wirklich kürzer ist, und eine Nummer diese Entscheidung kippen kann (nicht weiter verfolgt). Behebung: im Hinweis sagen oder die verdrängten Teile mit nummerieren.',
    'klein',
  ],
]);

add('cam', 'Auswählen & Anordnen', [
  [
    'cam-arr9',
    'Verschachteln in einem eigenen, zugeklappten Feld',
    'Der Block „Verschachteln“ (Titel, Hinweis, Abstand, Drehen, Knopf, Ergebnis) steht aufgeklappt im Feld „Ausrichten und verteilen“ und macht die Karte ab zwei ausgewählten Teilen etwa 300 px höher – für eine Funktion, die ein eingegebenes Rohteil braucht. DESIGN.md §2 und das Vorbild „Fangen und Abstände“ sprechen für ein eigenes Feld, bis zum ersten Öffnen zu, mit der Suche über registerFold.',
    'klein',
  ],
  [
    'cam-ux8',
    'Teilnamen in der Liste am Touchgerät ganz lesbar',
    'Der Name jeder Zeile ist eine Zeile lang und wird abgeschnitten (damit kein Kürzel die Zeilenhöhe ändert); der ganze Name steht nur im Titel der Zeile, den ein Finger nicht lesen kann. Die neuen Formen haben die längsten Namen („Zahnrad mit 16 Zähnen, Ø 60 mm“). Der ganze Name steht in der Karte der Auswahl, sobald die Zeile angetippt ist; besser wäre eine zweite, kleinere Zeile mit fester Höhe oder ein längerer Fingerdruck.',
    'klein',
  ],
]);

add('cam', 'Import, Export, Projekt', [
  [
    'cam-io6',
    'Projektdatei: Rechteck mit Eckenradien über 5 m verliert die Skizze',
    'Ein Rechteck mit einzelnen Eckenradien, breiter als 5000 mm, wird so gespeichert, wie es getippt wurde, und verliert beim Öffnen still seine Skizze (die Konturen bleiben und sind schneidbar). Dasselbe Rechteck ohne Radien behält die Skizze. Für eine LowRider unrealistisch; die Behebung wäre, beim Schreiben auf die Grenze zu setzen.',
    'klein',
  ],
  [
    'cam-io7',
    'Projektdatei Version 1: eine ältere App liest neue Felder ohne Meldung',
    'Die Version blieb 1 (wie bei „hidden“ und „tabSpec“), also öffnete eine ältere App eine Datei mit Eckenradien, neuen Formen, Nummer, Eintauchen, Spanbrechen oder „Ecken meiden“, ohne zu warnen: die Skizzen und Felder fielen weg, die Teile blieben schneidbar, schnitten aber bei „Ecken meiden“ anders. Gemessen mit dem Stand vor der Tranche. **Erledigt am 3.12.2026 mit der Korrektur der Fräsrichtung (cam-dir1):** jede Datei, die die App schreibt, war seither Version 3 und ist seit der Taschenstrategie (4.12.2026, cam-path4) Version 4, und jede ältere App lehnt sie mit „newer-version“ ab – eine stille Fehllesung neuer Felder gibt es nicht mehr (der Preis: zwei Geräte mit verschiedenen Ständen der App tauschen keine Projektdateien mehr). Der Titel bleibt als Spur dessen, was gemessen wurde.',
    'klein',
    { done: true },
  ],
]);

add('test', 'An der Maschine', [
  [
    'o10',
    'Scan mit Pi-Takt an der Maschine erproben',
    'Mit dem Pi als Weiterleitung scannen und im Panel nachsehen, welche Uhr lief und warum nicht die des Pi, falls nicht. Offen sind die echte ustreamer-Version, der iPad-Safari mit dem Kamerastrom und die echte Streuung (die beiden curl-Befehle stehen in docs/scan.md).',
    'aufgabe',
  ],
  [
    'o11',
    'Aufzeichnung: einmal fehlten Ankerbilder im Zip',
    'In einem von etwa sieben Läufen fehlten drei Ankerbilder in der Aufzeichnung, obwohl nichts verworfen wurde; Ursache offen, nicht wieder aufgetreten. Wenn es an der Maschine passiert: die Aufzeichnung behalten und melden.',
    'aufgabe',
  ],
]);

add('scan', 'Position der Aufnahmen (Timing)', [
  [
    'tim-h',
    'Verstreute Tischmarken als Ankerpunkte',
    'Kleine gedruckte Marken (wie die der Vorrichtungen) fest auf der Opferplatte verteilen, einmal einmessen und speichern. Im Scan kennt jedes Bild mit einer Marke seine Position absolut: die Verzögerung lässt sich mitten im Lauf lernen, Maßstabsfehler werden korrigiert, und auf einem Brett ohne Maserung hat die Bildzuordnung einen Halt. Dünn halten (Papier), weil die App die Höhe der Marke nicht herausrechnet; es gibt nur 48 Nummern, nicht in jedem Bild muss eine liegen.',
    'gross',
  ],
]);

// Reste der Arbeit an „Mehrere Werkzeuge in einem Programm“ (cam-path8): nicht gebaut, mit Grund
add('cam', 'Bahnen & Strategien', [
  [
    'cam-path21',
    'Wenden mit mehreren Werkzeugen',
    'Eine Zeichnung für beide Seiten fräst heute alles mit dem Werkzeug der Zeichnung; hat ein Teil ein eigenes, entsteht kein Programm und die Karte sagt warum (in beiden Reihenfolgen, auch bei einer Projektdatei mit beidem getestet). Grund: Die Bibliothek schneidet die Rückseite nach dem, was die Vorderseite tat, die Passlöcher werden mit dem Werkzeug der Zeichnung gebohrt, und der Ablauf „Wenden“ hält die Vorderseite für fertig, sobald ein SD-Teil endet – bei einem Programm mit Werkzeugwechsel nach dem ersten Teil (nach dem Code in store/flip.ts, nicht ausprobiert; der Ablauf der Abschnitte prüft auf das letzte Teil, dieser nicht). Zu tun: den Ablauf auf das letzte Teil prüfen lassen, die Passlöcher und die Prüfungen der Seiten je Werkzeug rechnen, dann die Sperre aufheben.',
    'gross',
  ],
  [
    'cam-path22',
    'Serie mit mehreren Werkzeugen',
    'Die Serie auf Rohlingen fräst alles mit dem Werkzeug der Zeichnung; hat ein Teil ein eigenes, öffnet sie nicht (Knopf zu, Grund in der Karte) und macht kein Programm. Grund: Sie schneidet Rohling für Rohling mit einem Aufruf je Rohling und einem Satz Werte; mit mehreren Werkzeugen würde das Werkzeug bei jedem Rohling wechseln. Gebraucht wird eine Schleife „erst alle Rohlinge mit dem einen, dann mit dem anderen“ und Prüfungen der Passung je Werkzeug.',
    'gross',
  ],
  [
    'cam-path23',
    'Messen nach dem Werkzeugwechsel erzwingen',
    'Gebaut ist nur eine Frage: Der Start eines Teils nach einem Wechsel fragt „Werkzeug gewechselt – Länge neu gemessen?“ und verlangt einen zweiten Halt – jedes Mal, auch wenn es schon bestätigt war. Sie gilt für den Start in der Aktionsleiste und den Start in der Karte des Werkzeugwechsels, für ein Teil nach einem Wechsel im Job und für das erste Teil des nächsten Stücks („Nächstes Teil: gleicher Job“; verglichen wird mit dem Werkzeug des zuletzt gestarteten Teils desselben Jobs; getestet in startHook.test.ts, auch nach „Job abbrechen“ zwischen zwei Teilen; der erste Start eines Jobs und ein Job mit einem Werkzeug fragen nichts). NICHT gefragt wird (im Code gelesen; der Fall der Abschnitte im Test festgehalten): auf den Wegen unter „Mehr Optionen“ und „Alle Parameter“ – „Starten“ in der Liste der SD-Karte (sie sieht nur Fehler im Teil und den Verfahrweg, nicht die Startklar-Liste), „Programm starten“ (Streamen) und „Ab Zeile fortsetzen“ –, die weder Nullpunkt noch Z, Messtaster oder Werkzeugwechsel bestätigen lassen und nur zwischen zwei Teilen gesperrt sind; ein dort gestartetes Teil merkt sich die App nicht als zuletzt gestartetes; das zuletzt gestartete Werkzeug steht nur im Speicher der Seite und gilt nur für denselben Job: nach dem Neuladen der Seite, wenn dazwischen ein anderer Job gestartet wurde oder das Programm der Zeichnung mit einer anderen Zeilenzahl neu gemacht wurde (der Schlüssel ist Dateiname und Zeilenzahl), fragt das erste Teil des nächsten Stücks nichts (beschlossen so, nicht gebaut: dafür bräuchte es einen Speicher über das Neuladen und den Wechsel hinaus); beim Streamen hält der Job an jedem Wechsel, und „Job fortsetzen“ in der Karte des Wechsels fragt nichts; und nicht beim nächsten Abschnitt eines langen Teils („In Abschnitten“): jeder Abschnitt liegt unter eigenem Dateinamen auf dem Tisch, ist für die App also ein anderer Job, und sein erstes Teil fragt nicht nach dem letzten Werkzeug des Abschnitts davor, obwohl jeder Abschnitt die T- und M6-Zeilen behält. Die App weiß nie, ob gemessen wurde („gemessen“ ist in der Karte des Wechsels nur ein lokaler Zustand). Besser: ein Speicher „seit dem Wechsel gemessen“ (Sensor oder Platte), der die Frage nur stellt, wo nicht gemessen wurde, und alle Wege fragen oder sperren lässt (Streamen, SD-Liste, Abschnitte). Ob G43.1 nach dem Wechsel eines Teils gilt, ist offen (docs/offene-fragen.md).',
    'klein',
  ],
  [
    'cam-path24',
    'Kollisions- und Spannmittelprüfung je Werkzeug',
    'Die Prüfung gegen Rohteil, Halter, Portal und Spannmittel nimmt ein Werkzeug für das ganze Programm – jetzt das, mit dem das Programm beginnt (die Reihenfolge des Programms, nicht die kleinste Nummer; getestet für die Spannmittel und für die Kollisionsprüfung), vorher das mit der kleinsten Nummer. Bei einem Programm mit mehreren Werkzeugen sind Auskragung, Halter und Durchmesser der anderen nicht geprüft. Die Segmente tragen ihre T-Nummer; die Prüfungen ließen sich je Nummer aufrufen und die Treffer zusammenführen.',
    'klein',
  ],
  [
    'cam-path25',
    'Ein Programm mit einem Werkzeug sagt nicht, welches',
    'Das Programm aus der Zeichnung mit einem Werkzeug hat keinen Kopf und kein T-Wort (damit es Zeichen für Zeichen das von früher bleibt). Die Karten des Jobs (Werkzeuge des Jobs, Kollision, Spannmittel) lösen es deshalb wie ein Programm ohne T-Wort auf – nach dem Code das erste Werkzeug der Liste, nicht das der Zeichnung (gelesen in lib/setup.ts toolForJob, nicht gemessen). Behebung: ein Kopf „(Tn D=…)“ auch bei einem Werkzeug, was die Programme und Goldenen ändert und eine Entscheidung des Betreibers ist.',
    'klein',
  ],
  [
    'cam-path26',
    'Ein Messtaster als Werkzeug der Zeichnung wird nicht abgelehnt',
    'Das Feld „Werkzeug“ der Zeichnung bietet keinen Messtaster mehr an. Ist aber einer es schon (gespeicherte Einstellung, Projektdatei), wird mit ihm gefräst: das Programm hat M3 und kein T-Wort, es gibt keinen Hinweis, und die Sperre des Starts für einen Messtaster sieht ihn nur zufällig: sie liest die Werkzeuge, die das Programm nennt, und ein Programm ohne T-Wort und ohne Kopf löst sie auf das Werkzeug auf, das der Bediener für den Job gewählt hat, sonst auf das mit der Nummer 0, sonst auf das erste der Liste (cam-path25; gelesen in lib/setup.ts toolForJob und store/jobTools.ts, nicht an der Maschine probiert) – ein Messtaster, der nicht das erste Werkzeug der Liste ist, wird so nicht gesehen. Das Feld zeigt ihn gesperrt und als Messtaster benannt. Besser: eine Absage wie bei dem Werkzeug eines Teils (der Messtaster wird durch einen Fräser ersetzt und das gesagt, oder es entsteht kein Programm). Nicht gebaut, weil es Programme ändert, die ein Betreiber so gespeichert hat.',
    'klein',
  ],
]);

add('cam', 'CAM Funktionen', [
  [
    'u-mwxlpobg',
    'Schrift',
    'Überarbeiteter Texteditor, Auswahlmöglichkeiten verschiedener Schriftarten (Eintrag des Betreibers). Gebaut: ein Block „Schrift“ oben in der Karte eines gewählten Textes – die Worte, die Schriftart, die Schrifthöhe; Ausrichtung und Abstände eingeklappt darunter – und vier Einlinien-Schriften, je Text zu wählen: Standard (die eigene), Einfach und Schreibschrift (Hershey Sans und Script 1-stroke) und Modern (Relief SingleLine). Die Hershey-Schriften leihen ß × „ ° € Ø ø und die Akzente bei der Standardschrift und schreiben Gedankenstriche als Bindestrich; Æ æ Œ œ Ł ł Ð ð Þ þ, § © ® ™ µ ¿ ¡ ´, Griechisch und Kyrillisch schreibt keine der vier Schriften (im Test festgehalten). Der Hinweis zu fehlenden Zeichen entsteht aus den getippten Worten und der gewählten Schrift, nennt die Schriften, die sie haben, und steht auch bei einem Text aus lauter fehlenden Zeichen. Die Hinweise und Lizenztexte der drei fremden Schriften stehen in der App (Einstellungen → Maschine → Schriften und Lizenzen). Gemessen: im Browser-Test (Chromium, Desktop, Tablet und iPad-Größe), nicht an der Maschine und nicht mit einem echten Auswahlfeld des iPad. Konturschriften (TTF/OTF) bleiben cam-draw5.',
    'klein',
    { want: true, done: true },
  ],
]);

add('cam', 'Zeichnen & Formen', [
  [
    'cam-font1',
    'Schrift: ein Muster je Schriftart statt nur der Namen',
    'Das Auswahlfeld „Schriftart“ zeigt nur die Namen (Standard, Einfach, Schreibschrift, Modern); die Tafel ist die Vorschau. Besser: je Schrift ein gerendertes „Aa“ in der Auswahl oder als Kacheln, damit man vor dem Wählen sieht, wie sie aussieht. Nicht gebaut: ein natives Auswahlfeld zeigt keine Zeichnung, Kacheln brauchen eigene Höhen, die keine Zeile der Liste verschieben dürfen.',
    'klein',
    { want: true },
  ],
  [
    'cam-font2',
    'Fette Schrift durch doppelte Spur',
    'Eine Schrift „Fett“ wäre doppelt gespurt und keine Einlinienschrift mehr. Aus der Untersuchung der Daten: Hershey Sans medium hat im Mittel 4,4 Teilzüge je Buchstabe, die einfache 2,15 (H 6 gegen 3, I 2 gegen 1); die Serifen- und Gotisch-Schriften der Sammlung haben 5 bis 13 und sind Umrisse. Nicht gebaut; der Fräser fährt dann jeden Strich zweimal, die Strichbreite käme vom Abstand der Spuren.',
    'klein',
  ],
  [
    'cam-font3',
    'Schrift: eine ältere App zeigt einen Text mit Schriftart in der Standardschrift',
    'Die Projektdatei blieb Version 1, als die Schriften kamen (wie bei „hidden“ und „tabSpec“; so entschieden). Eine App von vor den Schriften las eine Datei mit „font“ ohne Meldung, warf den Schlüssel weg, zeigte den Text in der Standardschrift und fräste die gespeicherten Konturen – bis dieser Text bearbeitet wurde: dann wurde die Bahn still zur Standardschrift. **Seit der Korrektur der Fräsrichtung (3.12.2026, cam-dir1) war jede Datei Version 3, seit der Taschenstrategie (4.12.2026, cam-path4) ist sie Version 4, und jede ältere App lehnt sie mit „newer-version“ ab:** die stille Fehllesung gibt es nicht mehr, und die zwei Vorschläge von damals – die Version erst anheben, wenn eine Datei eine Schrift braucht, oder eine Warnung beim Speichern – erübrigen sich. Siehe auch cam-io7.',
    'klein',
  ],
  [
    'cam-font4',
    'Text direkt auf dem Tisch bearbeiten',
    'Worte tippt man im Feld der Karte; auf dem Tisch lässt sich ein Text nur greifen, verschieben, drehen und in der Höhe ziehen. Denkbar: ein Doppeltipp auf den Text öffnet ein Eingabefeld an Ort und Stelle, das Bild ist die Vorschau. Nicht gebaut.',
    'gross',
  ],
  [
    'cam-font5',
    'Hershey-Schriften: Kurven sind sichtbar eckig',
    'Hershey Sans und Script liegen auf ganzen Koordinaten bei 21 Einheiten Großbuchstabenhöhe; bei 20 mm Höhe sind die Streckenstücke rechnerisch etwa 1 mm lang (Rechnung aus der Untersuchung, kein gefrästes Muster gesehen). „Modern“ (Relief SingleLine) hat echte Kurven und ist glatter, „Standard“ ebenfalls. Denkbar: die Punkte der Hershey-Kurven durch eine Spline glätten; nicht gebaut.',
    'klein',
  ],
  [
    'cam-font6',
    'Fehlende Zeichen: das Hinweisfeld nennt zerlegte Zeichen',
    'Ein Zeichen mit Akzent, das die Schrift nicht kennt, wird in der Liste der fehlenden Zeichen als Grundbuchstabe plus loses Zeichen genannt: ein kyrillisches „й“ erscheint als „и“ und ein einzelner Breve (im Test festgestellt, packages/cam gibt die zerlegten Teile zurück). Der Hinweis stimmt dann dem Sinn nach, liest sich aber schlecht. Besser: die Bibliothek nennt das Zeichen, wie es getippt wurde. Nicht geändert, weil die Bibliothek in dieser Stufe nicht angefasst wurde.',
    'klein',
  ],
  [
    'cam-font7',
    'Lizenztexte der Oberflächenschriften und der gebündelten Pakete',
    'Die Karte „Schriften und Lizenzen“ zeigt Hinweis und Lizenztext der drei fremden Schriften der Zeichnung. Inter und JetBrains Mono (SIL OFL 1.1; ihre Daten stecken in der einen HTML-Datei) und die gebündelten Pakete (React, three.js, lucide-react, die Bausteine von coss ui …) haben ihre Lizenzen in THIRD-PARTY.md genannt, ihre Texte stehen aber in der App nirgends. Die OFL verlangt Copyright-Zeile und Lizenztext bei jeder Kopie der Schrift; ob die @fontsource-Pakete beides in ihren Dateien mitbringen, wurde nicht nachgesehen. Nicht gebaut; dieselbe Karte wäre der Ort.',
    'aufgabe',
  ],
  [
    'cam-font8',
    'Kommentar in der Bibliothek nennt das fehlende Lizenzfenster noch',
    'Der Kommentar zu FONT_CREDITS in packages/cam/src/font.ts sagt noch, die App habe kein Lizenzfenster („an open item of the wiring of the faces“). Seit „Schriften und Lizenzen“ stimmt das nicht mehr. Nur ein Kommentar, in dieser Stufe nicht angefasst, weil die Bibliothek nicht geändert werden sollte.',
    'aufgabe',
  ],
  [
    'cam-font9',
    'Schrift: ein Text, den man in der Liste antippt, zeigt seinen Block nicht',
    'Die Karte der Auswahl mit dem Block „Schrift“ liegt unter den Kacheln und „Projekt öffnen“. Gemessen im Browser-Test (Chromium; Tablet 1138 × 712, Desktop 1280 × 720, Sheet 800 × 600), ohne Hand-Scroll: nach dem Tipp auf „Text“ lagen auf Tablet und Desktop Schriftart und Höhe außer Reichweite (auf dem Desktop die Worte 17 px unter dem Panel), im Sheet 800 × 600 standen Worte, Schriftart und Höhe in Reichweite; der Hinweis zu fehlenden Zeichen, der beim Tippen kommt, lag in allen dreien darunter. Gebaut: nach „Text“ holt die App Worte, Schriftart und Höhe ins Bild und den Hinweis, wenn er kommt oder seine Art wechselt – nur wo sie außerhalb liegen. Nicht gebaut: ein Tipp auf die Zeile eines Textes in der Liste. Die Zeile bleibt dort, wo der Finger sie hingesetzt hat (die Regel der Zeilen), die Karte wächst darüber, und die Worte lagen im Test rund 630 px über dem oberen Rand des Panels (Tablet-Größe, vor dem Umbau des Panels; in Stufe 4 noch einmal gemessen – Tablet 1138 × 712, zwei Platten und ein Text, die Liste bis zur Zeile des Textes gescrollt, ohne Scroll-Verankerung, eine einmalige Probe, nicht im Test – rund 1340 px, die Zeilen sind 240–300 px hoch; Schriftart und Höhe darunter, ebenfalls außer Sicht); die Maßfelder einer Form liegen in derselben Karte (aus dem Aufbau gelesen, nicht gemessen). Ein Tipp auf den Text auf dem Tisch holt die Karte seit dem Umbau des Panels (Stufe 1, siehe cam-ux11) ins Bild: die Worte, Schriftart und Höhe liegen danach in Reichweite (e2e/camreveal.spec.ts, Tablet und Desktop, ohne Scroll-Verankerung). Die Karte vor die Kacheln zu stellen verschöbe die Kacheln unter dem Finger beim Hinzufügen. Denkbar: nur beim Tipp auf den Namen einer Zeile nachträglich zum Block scrollen – das nähme die Zeile unter dem Finger weg.',
    'klein',
  ],
]);

add('scan', 'Position der Aufnahmen (Timing)', [
  [
    'tim-i',
    'Unsichere Bilder beim Scan mit Halt nicht auflegen',
    'Ein Bild, das bei der längsten Wartezeit noch im Wandel war, liegt auf der Karte und wird nur einmal je Scan gemeldet. Besser wäre, es nicht aufzulegen und einmal neu aufzunehmen. Offen, weil es beim Scan mit Halt keinen Weg gibt, eine Lücke nachzufüllen (beim Scan in Fahrt tut das die Nachholrunde).',
    'klein',
  ],
  [
    'tim-j',
    'Frühere Fahrt als Beleg erkennen',
    'Zeigt das Bild bei der festen Zeit die Fahrt nicht (eine blanke Stelle des Tisches, oder eine Kamera, die um mehr als Fahrt plus feste Zeit zu spät ist), nimmt die App es bei der festen Zeit, auch wenn frühere Punkte die Fahrt gezeigt haben; beides sieht für sie gleich aus. Eine Kamera, die mehrere Sekunden zu spät ist, zeigt dazu ältere Halte: im Simulator (5 s Verzögerung, vorher bei 0,15 s gelernt) lagen 2 von 8 Bildern 52 mm daneben, früh genommen, weil ein älterer Halt als Beleg galt – nicht schlechter als die feste Zeit, die dort ebenso daneben läge, aber ohne den Beleg, den die Regel verspricht, und er geht in das Gelernte ein. Denkbar: die Änderung im Bild an diese Fahrt binden (das Bild muss sich so lange bewegen, wie die Maschine gefahren ist); nicht gebaut, die Schwellen sind an einer echten Kamera zu messen.',
    'forschung',
  ],
  [
    'tim-k',
    'Adaptives Warten an der echten Kamera prüfen',
    'Einen Scan mit Halt an der Maschine fahren und die Pausen je Punkt ansehen (ScanStats.rest.points): Rauscht die Kamera von Bild zu Bild neu? Für wie viele Punkte kommt der Beleg zustande? Meldet die App unsichere Bilder? Liegt ein Bild neben seinem Platz (Karte mit dem Scan bei fester Zeit vergleichen)?',
    'aufgabe',
  ],
]);
add('scan', 'Bewegungsunschärfe', [
  [
    'blur-g',
    'Belichtung und Bild an der echten Kamera prüfen',
    'Am Pi die Ausgabe von v4l2-ctl -d /dev/video0 --list-ctrls-menus mit der Karte in den Kameraeinstellungen vergleichen; die Belichtung setzen, während ustreamer läuft, und im Bild nachsehen, ob sie wirkt; ustreamer neu starten und prüfen, ob der Companion die Werte zurückschreibt; „Aus der Kamera übernehmen“ im Scan-Panel gegen den Wert halten, den v4l2-ctl zeigt. Offene Fragen stehen in docs/offene-fragen.md (12).',
    'aufgabe',
  ],
]);

// Reste der Arbeit an den Farbgruppen (cam-ux4): nicht gebaut, mit Grund
add('cam', 'Komfort', [
  [
    'cam-col1',
    'Reihenfolge je Farbe',
    'Eine Farbe soll auch sagen, in welcher Reihenfolge ihre Teile gefräst werden. Nicht gebaut, weil offen ist, wie das zu „Früher/Später“ je Teil (CamItem.seq) passt und zur Marke „Nr. n (Wunsch m)“, die den wahren Platz aus dem Programm liest. Eine Lesart aus dem Entwurf: eine Zahl je Farbe, die Arbeitsgänge gleicher Art ordnet (Bohrungen, Taschen, Gravuren, Innenkonturen, Außenkonturen bleiben in ihrer Reihenfolge, innen vor außen auch) – sie müsste gegen die Zahl des Teils festgelegt werden (Farbe zuerst, Teil danach?). Farbblöcke nacheinander über alle Arten ginge nicht ohne Änderung der Bibliothek und widerspräche „was innen liegt, vor dem Außenschnitt“. Die Karte sagt heute ausdrücklich, dass die Reihenfolge keine Sache der Farbe ist.',
    'klein',
  ],
  [
    'cam-col2',
    'Farben aus den Ebenen einer DXF-Datei',
    'Die Ebenen einer DXF-Datei bleiben beim Lesen an den Konturen erhalten (Contour.layer, auch in der Projektdatei); im Code nachgesehen: sie werden nur gesetzt und weitergereicht, nichts wertet sie aus. „Ebenen als Farben übernehmen“ könnte bis zu vier Ebenen auf A–D legen. Nicht gebaut: Es gibt keine Regel für mehr als vier Ebenen, und SVG-Strichfarben liest die Bibliothek nicht (im Entwurf nachgesehen: kein Treffer in svg.ts). Heute vergibt man Farben von Hand.',
    'klein',
  ],
  [
    'cam-col3',
    'Ein neues Teil erbt die Farbe der Auswahl',
    'Ein Teil, das neu gezeichnet wird, hat keine Farbe – auch wenn das gewählte Teil eine hat. Ob ein neues Teil die Farbe der Auswahl bekommen soll, ist eine Frage des Bedieners (es würde still Tiefe und Werkzeug ändern); heute: kein Erbe, die Farbe wird dem Teil gegeben.',
    'klein',
  ],
  [
    'cam-col4',
    'Mehr als vier Farben',
    'Vier Farben A–D, weil mehr unter den reservierten Farben der Oberfläche nicht auseinanderzuhalten sind (Entwurf: eine fünfte und sechste – Gelb, Sand – liegen unter Farbfehlsichtigkeit bei ΔE 5–9 zu Limette und 3–7 zu Orange und nahe am „Aktuell“-Bernstein). Mit dem Buchstaben als einzigem Träger gingen mehr; dann müssten Tisch, Liste und Karte noch gelesen werden können (nicht geprüft). Zu den vier: Orange und Rosa können rötlich wirken, und DESIGN.md §7 behält Rot für Störungen. Gerechnet aus theme.css (CIE76, nicht auf einem Bildschirm der Werkstatt gesehen): im hellen Thema liegt Orange A (#c2410c) bei ΔE 13,8 vom Bernstein „Aktuell“ und der Warnfarbe (#b45309) und bei 16,4 vom Störungsrot (#b91c1c); im dunklen Thema liegt A (#fb923c) bei 18,1 vom Bernstein (#f59e0b). Der Test in theme.test.ts prüft nur, dass keine Gruppenfarbe dieselbe Farbe (gleicher Hex-Wert) wie eine Farbe mit Bedeutung ist – keinen Abstand; der Buchstabe ist der Träger.',
    'klein',
  ],
  [
    'cam-col5',
    'Eine Farbe, die die Art der Bearbeitung trägt („Auf Teile anwenden“)',
    'In Estlcam bestimmt die Farbe auch die Bearbeitung. Hier tragen Farben nur Werte, die an einem Teil schon „ungesetzt“ sein können; Art, Stege an/aus und Ecken freistellen sind je Teil immer feste Werte. Ein „Erbe“ dafür würde CamItem und das Dateiformat ändern. Möglich wäre eine Handlung „Auf Teile dieser Farbe anwenden“, die diese Werte in die Teile schreibt (ein Schritt von „Rückgängig“) – danach eigene Werte des Teils, keine Vererbung. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-col6',
    'Farben im 3D-Bild',
    'Die Farben gibt es nur in der Zeichnung auf dem Tisch. Im 3D-Bild und im Lauf bedeuten die Farben der Oberfläche „im Material“, „fertig“, „aktuell“; Gruppenfarben kämen dort dazu. Nicht gebaut: „Farbe nur mit Bedeutung“ (Projektbeschreibung).',
    'klein',
  ],
]);

// Umbau des CAM-Panels, Stufe 0: wie tief ein Teil gefräst wird, eindeutig benannt (und was dabei offen blieb)
add('cam', 'Komfort', [
  [
    'cam-ux9',
    'Tiefe eines Teils eindeutig benannt',
    'Welches Feld die Bearbeitungstiefe festlegt, war nicht zu sehen: ein Feld ohne Beschriftung in der Zeile des Teils, und in der Karte der ganzen Zeichnung „Tiefe (mm)“, unter „Erweitert“ „Gravurtiefe“ und „Zustellung“ – alles „Tiefe“. Gebaut: Das Feld heißt nach der Bearbeitung Frästiefe (außen, innen, Tasche), Bohrtiefe oder Gravurtiefe – sichtbar über dem Feld und im Namen („Frästiefe Kontur 3 (mm)“). Darunter steht in Worten, woher die Zahl kommt, gelesen aus effective() und nicht ein zweites Mal gerechnet: „Wie die Zeichnung: 6 mm“, „Wie Farbe A: 8 mm“ oder, bei einem eigenen Wert, „Eigener Wert · die Zeichnung hat 6 mm“ (bzw. „Farbe A hat …“). „Zurücksetzen“ ist immer da, ausgegraut mit dem Grund, solange das Teil keinen eigenen Wert hat; ein Teil mit „Nicht fräsen“ behält den Platz seines Feldes, kein Zustand ändert die Höhe der Zeile (gemessen in e2e/depth.spec.ts, ohne Scroll-Verankerung, am Tablet, am Desktop und im 800 × 600-Blatt). Die Werte der ganzen Zeichnung heißen „Standard-Frästiefe“ und „Standard-Gravurtiefe“ (nebeneinander, nicht mehr unter „Erweitert“), die Zustellung „Zustellung je Durchgang“, die Stegfelder „Anzahl Stege“, „Stegbreite“, „Steghöhe“ (mit dem Satz, dass die Steghöhe das Material am Steg ist und keine Frästiefe) und die Farbfelder „Frästiefe (mm) von Farbe A“. Das Suchwort „Bearbeitungstiefe“ führt zu den Feldern. Das Feld zeigt die geltende Zahl weiter nur als blassen Platzhalter, nicht als Text: der Zahlenblock der App hängte damals an den Text an, eine 8 über einer gezeigten 6 hätte 68 gegeben (seit cam-ux15 ersetzt die erste Taste den Text; das Feld bleibt trotzdem beim Platzhalter, das ist nicht neu entschieden). Gemessen am Bau (Tablet-Panel, vier Teile): jede Zeile der Liste ist 104 px höher geworden (300/244/186/128 → 404/348/290/232 px), die Liste war länger, bis Art und Tiefe aus den Zeilen in eine feste Leiste zogen (gebaut: cam-ux13; die Zeilen sind seitdem wieder kürzer, in Stufe 4 gemessen 298 / 298 / 242 px bei drei Teilen). Nicht an einem echten iPad geprüft.',
    'klein',
    { done: true },
  ],
  [
    'cam-ux10',
    'Zurücksetzen der Tiefe als eigener Schritt',
    'Wird eine eigene Tiefe getippt und gleich darauf „Zurücksetzen“ gedrückt (oder das Feld geleert), ist das für „Rückgängig“ ein Schritt mit dem Tippen davor: Änderungen eines Feldes hintereinander werden zusammengefasst (festgehalten in test/camDepthPanel.test.tsx). Rückgängig bringt dann den Stand vor dem Tippen zurück, nicht die getippte Zahl. Ob das Zurücksetzen ein eigener Schritt sein soll, ist offen und nicht gebaut.',
    'klein',
  ],
  [
    'cam-ux11',
    'Karte der Auswahl nach dem Tipp auf den Tisch im Bild',
    'Wer ein Teil auf dem Tisch antippte, musste im Panel scrollen, bis die Felder zum Bearbeiten wieder zu sehen waren. Gebaut: Hat eine Geste auf dem Tisch eine andere, nicht leere Auswahl hinterlassen (ein Tipp in eine Form, ein Umschalt-/Strg-Tipp, ein Teil an der Linie gegriffen, ein aufgezogener Rahmen – beim Loslassen des Fingers; im Browser-Test geprüft sind der Tipp in eine Form, der Umschalt-Tipp, der Rahmen, der Text und das Greifen eines Teils an seiner Linie – dort mit der Maus, nicht mit dem Finger), scrollt das Panel genau einmal so, dass der Name der Karte 8 px unter dem angehefteten Kopf liegt – nur wo das nötig ist (Name unter dem Kopf oder unter dem Rand, oder die erste Zeile der Felder nicht ganz zu sehen). Nie, solange ein Finger auf dem Panel liegt, etwas gehalten wird, ein zweiter Finger irgendwo unten ist oder die Geste auf dem Tisch noch läuft; nie aus dem Panel heraus (Name, Haken, Auge, Kachel, Schalter, Falte, Feld, Knopf), nie von Tasten (Strg+A …), von Rückgängig oder „Alles auswählen“, nie beim Loslassen der Auswahl, und nie im eingeklappten Sheet; das Sheet wird nie verstellt. Die Regel ist eine reine Funktion (lib/camReveal.ts, R1–R7 als Tabelle in test/camReveal.test.ts), die Zeit-/Finger-Bedingungen liest lib/pointers.ts (zählt Zeiger nach ihrer Nummer; ein Finger, der das Panel scrollt, endet in pointercancel, weil das Panel touch-action: pan-y hat – aus dem Stylesheet gelesen). Gemessen im Browser-Test (Chromium, Scroll-Verankerung am Panel aus, weil Safari keine hat): Tablet 1138 × 712, Panel ans Ende gescrollt, Tipp auf Teil A: der Name liegt 8 px unter dem Kopf (Toleranz 2 px), die erste Zeile der Felder ist ganz im Bild; ebenso bei einem Panel, das oben steht – dort bewegt sich das Panel dafür, weil mit der Leiste im Kopf (cam-ux13) die Karte unter den Kacheln und dem Kopf nicht mehr ganz im Bild liegt (in Stufe 1, mit dem damals 52 px hohen Kopf, lag sie bei oben stehendem Panel schon im Bild und nichts bewegte sich; die Zahlen dieser Messung gelten nicht mehr). Im Sheet 800 × 600 bei „halb“: der Name der Karte kommt ins Bild (die Zeile der Felder wird dort nicht geprüft: unter dem Kopf bleiben etwa 70 px). Zwei Finger (einer ruht auf dem Panel, einer tippt auf den Tisch) in e2e/ipad.spec.ts: das Panel bleibt stehen. Dazu: die Karte der Auswahl ist verdichtet – Name, Maße, Duplizieren/Löschen, Alles auswählen/Auswahl umkehren, die drei Betriebsarten als Schalter in einer Reihe („Mehrfach“, „Rahmen“, „Messen“, der Name für Screenreader bleibt der volle), dann „Fangen und Abstände“ – und was oben in der Karte seine Höhe ändert, nimmt die Knöpfe darunter nicht unter dem Finger weg (der Knopf bleibt, das Panel folgt, wie bei den Zeilen). Die Höhe des angehefteten Kopfes steht als --cam-pinned am Panel und gilt für alles, was ins Bild geholt wird (Schnellsuche, Fokus, Zahlenblock-Scroll, Stege-Panel) – 0, wo der Kopf nicht angeheftet ist (cam-ux14). Die Wörter der drei Schalter passen in ihre Fläche: am Tablet bleiben einem Schalter rund 111 px, die erste Fassung schnitt „Mehrfach“ um 3 px ab (gemessen, mit weniger Rand und Abstand jetzt vollständig; geprüft bei Tablet-, Desktop- und 1024-px-Breite, nicht auf Englisch). Nicht an einem echten iPad geprüft. Stand seit Stufe 2 „Gesten“ des CAM-Umbaus: die Reihe hat nur noch den Schalter „Messen“ (die Schalter „Mehrfach“ und „Rahmen“ sind entfallen), darunter steht immer ein Satz zum Rahmen; ein Teil an der Linie zu greifen wählt es nicht mehr – die Karte kommt nach einem Tipp oder einem Rahmen. Stand 2.12.2026 (Stufe 3.2): ersetzt. Das Panel, die Aufdeck-Regeln R1–R7 (lib/camReveal.ts, components/useCamReveal.ts, components/tableReveal.ts) und lib/pointers.ts sind gelöscht; die feste obere Leiste zeigt Art und Tiefe immer, die Maße stehen im Fenster „Eigenschaften“ (Tür: das „…“ der Leiste). Der Text oben beschreibt den Stand der Stufe 1.',
    'klein',
    { done: true },
  ],
  [
    'cam-ux12',
    'Karte nach dem Tipp auf den Tisch: was offen bleibt',
    'Ein Doppeltipp in eine Form: Der erste Tipp wählt das Teil und holt die Karte ins Bild, der zweite nimmt die Auswahl zurück und zoomt – das Panel ist dann schon gescrollt und die Karte weg (nicht eigens geprüft; eine Wartezeit vor dem Scrollen wurde nicht gebaut: sie hielte das Panel um etwa 0,3 s zurück). Im Sheet 800 × 600 deckt „voll“ den Tisch zu (aus dem Stylesheet gelesen, nicht per Tipp geprüft), ein Tipp auf den Tisch ist dort nicht möglich; bei „halb“ bleiben unter dem Kopf etwa 70 px: der Name der Karte passt, die erste Zeile der Felder nicht. Die Knöpfe unter den Maßen bleiben unter dem Finger, soweit das Panel dem folgen kann: steht es ganz oben und schrumpft, was über dem Knopf liegt, kann es nicht weiter nach oben scrollen – dort bewegt sich der Knopf (nicht gemessen). Ein Tipp auf den Namen einer Zeile in der Liste zeigt die Karte weiter nicht (die Zeile bleibt unter dem Finger): die Maße liegen dann oberhalb – nur ein Tipp auf den Tisch holt sie. Der Zahlenblock hebt ein Feld, das er verdeckt, nicht über sich (scrollt nur „nearest“). Stand 2.12.2026 (Stufe 3.2): hinfällig – die Karte, das Aufdecken und das Blatt 800 × 600 gibt es nicht mehr (Entscheidung 11).',
    'klein',
  ],
  [
    'cam-ux13',
    'Auswahlleiste: Art und Tiefe immer im Bild',
    'Wer ein Teil auswählte, musste im Panel scrollen, bis Art und Tiefe zu sehen waren – sie standen in der Zeile des Teils, und eine Zeile war 190–300 px hoch. Gebaut: Art („Bearbeitung“) und Tiefe stehen in einer Leiste im angehefteten Kopf des Panels und gelten für das gewählte Teil oder für alle gewählten Teile auf einmal (store setItems: ein Schritt für Rückgängig, ein Programm; Passlöcher ausgenommen; ein Teil mit „Nicht fräsen“ bekommt keine Tiefe; eine Gravur neben Fräsungen hat eine nur lesbare Tiefe „verschieden“, weil eine Zahl für beides mehrdeutig wäre – das Zurücksetzen geht weiter). Die Leiste hat in jedem Zustand dieselbe Höhe, weil es eine Klasse und ein Token dafür gibt (nichts gezeichnet, nichts gewählt, ein Teil, mehrere, nur Passlöcher, „Nicht fräsen“, Gravur neben Fräsung – was davon im Browser gemessen ist, steht weiter unten): am Tablet 96 px, der Kopf mit ihr 150 px = 26 % der 572 px des Panels; im Blatt ab 700 px Breite (800 × 600, iPad hochkant) liegt sie in der einen Zeile des Kopfes – Zurück-Pfeil, Leiste, Rückgängig, Wiederholen, 60 px –, so dass Art und Tiefe schon bei „halb“ zu bedienen sind (Körper 130 px). Das Tiefenfeld trägt das Vokabular der Stufe 0 (Frästiefe/Bohrtiefe/Gravurtiefe, woher die Zahl kommt, Zurücksetzen) und seinen Namen im Zahlenblock („Frästiefe Kontur 1 (mm)“). Die Zeilen der Liste sagen nur noch in Worten „Außen · 6 mm tief“ (der Platz dafür ist in jedem Zustand gleich hoch; eine Zeile kann mit der Art trotzdem Haltestege, Laufrichtung und Ecken gewinnen oder verlieren – aus dem Code gelesen, die Höhen nicht gemessen); Haltestege, Laufrichtung, Werkzeug, Ecken, Seite, × und das Auge bleiben in der Zeile. In den beiden geschlossenen Zuständen der Tiefe steht ein kurzes Wort neben dem Feld („nicht gefräst“ – kein Teil wird gefräst –, „nur lesbar“ – Gravur neben Fräsungen), im breiten Blatt ohne Antippen; der Grund erscheint beim Antippen (cam-ux18). Haben alle gewählten Teile dieselbe eigene Tiefe über verschiedenen Standards (eine Farbe an einem Teil), sagt der Satz „Eigener Wert bei allen Teilen: n mm“, nicht „verschieden“. Eine eigene Tiefe wird auf 0,01 … 500 mm gehalten (der Bereich, den eine Projektdatei liest; im Store, und das Feld hat max 500; nur in jsdom geprüft, auf dem Bildschirm nicht gesehen): eine tiefere würde die Datei, die die App selbst schreibt, beim Öffnen verlieren. Der Kopf der Zeichnung trägt die Klasse .cam-workspace-head; der Kopf des Serien-Ablaufs, der das Panel mit ihr teilt, bleibt eine Zeile mit seinem Titel auf dem Bildschirm (e2e/series.spec.ts, 800 × 600). Gemessen (Chromium, ohne Scroll-Verankerung; e2e/bar.spec.ts, e2e/depth.spec.ts, e2e/toolpath-options.spec.ts, e2e/series.spec.ts, Fingerfälle in e2e/ipad.spec.ts): die Leiste und ihre drei Bedienelemente haben mit nichts Gewähltem, mit einem Teil auf jedem Weg zur Auswahl (Name, Haken, Kachel, „Alles auswählen“, Tipp auf den Tisch), mit mehreren, bei jeder Art, bei „Nicht fräsen“ und bei einer Gravur neben Fräsungen denselben Kasten (Tablet, Desktop, Blatt 800 × 600 bei „halb“ und „voll“); nichts gezeichnet ist nur in den beiden Standardgrößen und nur mit einem Teil und mit nichts Gewähltem verglichen, „nur Passlöcher gewählt“ im Browser gar nicht (seine Höhe ist die der einen Klasse, test/theme.test.ts, und sein Satz ist in jsdom gelesen); sie bleibt in Reichweite, wenn das Panel ans Ende gescrollt ist; ein Tipp ins Feld scrollt nichts; der Zahlenblock deckt das Feld, das er füllt, nicht (1180 × 820 und 800 × 600). Nicht an einem echten iPad geprüft (Safari: sticky im Panel mit dem Container am Arbeitsbereich, der Zahlenblock über dem Kopf, die Auswahlliste des Systems), nicht am Maschinen-Bildschirm, nicht auf Englisch in diesen Breiten. Stand 2.12.2026 (Stufe 3.2): die Leiste ist nicht mehr der angeheftete Kopf eines Panels, sondern die feste obere Leiste des Layouts M: eine Zeile, 44 px, in jedem Zustand gleich hoch, mit Größe, Fräser, Kopie, Löschen und dem „…“ zum Eigenschaftenfenster dazu; der zweizeilige Kopf, das Blatt und die Regeln für 700 px und 800 × 600 sind weg. Die Zahlen oben sind die des Panels.',
    'klein',
    { done: true },
  ],
  [
    'cam-ux14',
    'Auswahlleiste: was offen bleibt',
    'Im breiten Blatt (ab 700 px) stehen „Teil 3“ und der Satz „Wie die Zeichnung: 6 mm“ nicht auf dem Bildschirm, nur das kurze Wort daneben („Standard“, „Farbe A“, „eigener Wert“, „verschieden“, in den geschlossenen Zuständen „nicht gefräst“ und „nur lesbar“) – der Satz ist Titel und Beschreibung des Feldes; der Zurück-Pfeil ist dort ein Symbol (sein Name bleibt Beschriftung und Tooltip), weil die Zeile sonst nicht für Art, Tiefe, Zurücksetzen, Rückgängig und Wiederholen reicht (die Zeile hat bei 742 px Breite 24 px Luft, aus dem Aufbau gelesen). Ein Blatt unter 700 px Breite hat den Kopf zweizeilig (150 px; gemessen bei 640 × 600: der Körper ist bei „halb“ 130 px, ein angehefteter Kopf nähme jeden Tipp): dort scrollt der Kopf bei „halb“ auf kurzen Bildschirmen mit (wie die Ansichten-Leiste), bei „voll“ ist er angeheftet. --cam-pinned zählt den Kopf nur, wo er angeheftet ist (gelesen wird position: sticky): bei „halb“ im schmalen Blatt ist es 0px, und ein Aufdecken oder ein Scroll-Rand hält dort oben in der Liste an – gemessen bei 640 × 600: der Kopf ist dort static, der Wert 0, die Karte nach einem Tipp auf den Tisch in Reichweite, und der Wert folgt dem Rest des Blattes und der Fensterhöhe (e2e/bar.spec.ts, e2e/camreveal.spec.ts). Die Datei eines Imports ist eine Gruppe: die Leiste ändert alle ihre Konturen; einzelne Konturen erst nach „Gruppierung aufheben“ (das × der Zeile bleibt). Ein Satz der Leiste lässt sich bei mehreren Teilen nicht kürzen (er sagt dann „Die Teile haben verschiedene Werte“). Abgeschnitten wird ein langer Satz mit Auslassung (der ganze steht im Titel). Stand 2.12.2026 (Stufe 3.2): größtenteils hinfällig (Blatt, angehefteter Kopf und --cam-pinned am Kopf sind gelöscht); was an der Breite der Wörter und Felder hängt, steht in cam-ux29.',
    'klein',
  ],
]);

// Umbau des CAM-Panels, Stufe 3: der Zahlenblock ersetzt den Text mit der ersten Taste
add('cam', 'Komfort', [
  [
    'cam-ux15',
    'Zahlenblock: die erste Taste ersetzt den Text',
    'Der Zahlenblock der App hängte an den Text des Feldes an: eine neue Tiefe über einer eigenen 8 ergab 85, nicht 5. Gemessen vor der Änderung (iPad-Projekt, Chromium mit Touch-Emulation): im Genauigkeits-Check „Tiefe (mm)“ mit 0.5 und die Taste 7 → 0.57; in der Auswahlleiste eine eigene Frästiefe 8, das Feld erneut angetippt, Taste 5 → 85, und das Programm fräst bis Z −85. Gebaut: Öffnet der Zahlenblock auf einem Feld, in dem Text steht, ist der Text ausgewählt – die Anzeige des Zahlenblocks zeigt ihn als gefüllten Block (eine Füllung in der Farbe der Auswahl; der Zahlenblock selbst und seine Tasten bleiben, wo sie sind); die erste Ziffer oder das Komma ersetzt ihn (das Komma gibt „0,“), ± und Löschen bearbeiten ihn, wie er steht, C leert das Feld (ein eigener Wert geht dabei zurück auf den Standard, wie bisher), und alles, was ins Feld geschrieben wird – eine Taste des Zahlenblocks oder eine Tastatur –, beendet die Auswahl; danach hängt alles wie bisher am Ende an. Ein leeres Feld hat nichts zu ersetzen: das Feld der Leiste, das die geltende Zahl nur als blassen Platzhalter zeigt, ist leer, solange das Teil keinen eigenen Wert hat. Es gilt für jedes Zahlenfeld, das der Zahlenblock bedient (auch die ganzzahligen, dort gibt es kein Komma). Das Feld selbst wird nicht markiert. Gemessen nach der Änderung (Browser-Test, Chromium): der Zahlenblock und jede seiner Tasten stehen vor und nach der ersten Taste an derselben Stelle und in derselben Größe; eine eigene 5 über der 8 gibt ein Programm bis Z −5, nach C wieder bis −6 (die Tiefe der Zeichnung). Tests: test/numpadLayer.test.tsx (die Ebene mit Berührungsereignissen in jsdom; sieben der zehn Fälle und einer der drei neuen in test/steps.test.ts schlugen ohne die Änderung fehl; jede der drei Stellen der Ebene – die Auswahl beim Öffnen, ihr Ende beim Schreiben, die Weitergabe an pressKey – einzeln gelöscht ließ Tests fehlschlagen), zwei Fälle in e2e/ipad.spec.ts (beide schlugen ohne die Änderung fehl); später dazu: der Zahlenblock wechselt zu einem zweiten Feld, und seine Anzeige folgt dem Feld (neue Fälle in test/numpadLayer.test.tsx und zwei in e2e/ipad.spec.ts; der Fall mit dem zweiten Feld schlug mit auskommentierter Zeile der Korrektur fehl – einmal von Hand geprüft, nicht in der Datei). Nicht an einem echten iPad geprüft.',
    'klein',
    { done: true },
  ],
  [
    'cam-ux16',
    'Zahlenblock: was offen bleibt',
    'Gelesen, nicht gebaut: (1) Löschen nimmt bei ausgewähltem Text nur das letzte Zeichen weg („± und Löschen bearbeiten ihn“), nicht die ganze Auswahl; ± und danach eine Ziffer hängt an („8“, ±, „5“ gibt „-85“), weil ± die Auswahl beendet. (2) Ein zweiter Tipp in dasselbe Feld, solange der Zahlenblock offen ist, markiert nicht neu: mit „Übernehmen“ schließen und wieder tippen. Ein Tipp auf ein ANDERES Zahlenfeld holt den Zahlenblock dorthin (der Text des neuen Feldes ist ausgewählt, das alte behält, was getippt war, und bekommt seine eigene Eingabeart zurück; ohne „Übernehmen“). (3) Eine Zahl nachträglich zu verlängern heißt sie neu tippen (früher: eine Ziffer anhängen); dafür ergibt eine Taste, die aus Versehen auf einem geöffneten Zahlenblock fällt, eine glaubhafte Zahl (25 → 5) statt einer offensichtlich falschen (255). (4) Das Feld selbst wird nicht markiert, weil ein markiertes Feld auf dem iPad die Auswahlgriffe zeigen könnte (nicht geprüft) und der Tipp ins Feld die Markierung wieder aufhöbe. (5) Eine Taste der Tastatur hängt auch dann an, wenn die Anzeige des Zahlenblocks den Text noch als ausgewählt zeigt: das Feld selbst ist nicht markiert, erst das Schreiben beendet die Auswahl. (6) Felder, die ihren Text beim Schreiben selbst bereinigen oder neu setzen („Ab Zeile“ nimmt nur Ziffern, das Intervall der Zeitraffer-Aufnahme nie unter 1): im Code gelesen, dass die erste Ziffer dort wie sonst ankommt; im Browser-Test durchgespielt, dass die erste Taste ersetzt, sind das Feld des Genauigkeits-Checks, das Tiefenfeld der Auswahlleiste und die Breite der Karte der Auswahl (letzter Fall von e2e/ipad.spec.ts, Stufe 4); die Felder der Kamera und der Farbgruppe laufen in ihren Fällen wie vorher durch (sie leeren das Feld oder sind leer, bevor getippt wird), die übrigen Felder sind nur gelesen. Die Anzeige des Zahlenblocks folgt dem Feld seit der Korrektur auch nach C, Löschen, ± und einer vom Feld oder der Karte bereinigten Zahl (Zacken eines Sterns, Zähne eines Zahnrads): sie liest das Feld am Ende der Taste und über sein value-Attribut; das ist nur in Chromium und in jsdom gesehen. Das Intervall der Zeitraffer-Aufnahme: C, dann eine Ziffer ergibt weiter „15“ – das ist das „oder 1“ des Feldes selbst, auch mit einer Tastatur. Nicht an einem echten iPad geprüft.',
    'klein',
  ],
]);

// Umbau des CAM-Panels, Stufe 4: der Ablauf, gemessen
add('cam', 'Komfort', [
  [
    'cam-ux17',
    'Teil antippen und bearbeiten ohne Scrollen: der Ablauf, gemessen',
    'Die beiden Sätze des Betreibers – „wenn ich im CAM ein gezeichnetes Element anklicke, muss ich rechts im Menü so lange scrollen, bis das Feld zur Bearbeitung wieder zu sehen ist“ und „es ist nicht eindeutig klar, welche Parametereingabe die Bearbeitungstiefe definiert“ – sind mit den Stufen 0 bis 3 beantwortet (cam-ux9, cam-ux11, cam-ux13, cam-ux15). Stufe 4 misst den ersten als Ablauf (e2e/camflow.spec.ts, Chromium, Scroll-Verankerung am Panel aus, weil Safari keine hat). Das Messwerkzeug tippt nur auf die Mitte eines Bedienelements, das es unmittelbar vorher als erreichbar gemessen hat (im Scrollkasten des Panels, von nichts verdeckt, ein Tipp in die Mitte trifft es) und lässt den Test scheitern, wenn eines außer Reichweite liegt – die Befehle des Browser-Tests, die von selbst dorthin scrollen, würden genau das verdecken; das Programm wird mit einem gesendeten, nicht gemachten Klick gelesen; das Panel muss am Ende dort stehen, wo es nach dem Tipp zur Ruhe kam; ein Zuhörer auf der Seite zählt Wheel-Drehungen und Finger-Züge (ein eigener Test zeigt, dass eine Drehung als 1 gezählt wird) – er liest für diese Hand von vornherein 0, denn Klick, Taste und Auswahl erzeugen keines der beiden Ereignisse, und der Touch-Fall sendet nur Berühren und Loslassen: die Null sagt, dass der Ablauf keine Geste braucht, weil nichts darin scrollt und jedes Ziel vorher in Reichweite war, nicht dass ein Zähler eine Geste sah und keine fand. Was den Test scheitern lässt, wenn die Beschwerde zurückkäme, ist die Prüfung der Reichweite vor jedem Tipp und – in den Fällen mit einem Tipp auf den Tisch, „Nicht fräsen“, im Blatt und im Touch-Fall – der Stand des Panels am Ende; der Listen-Fall hält die Zeile unter dem Finger, „verschieden“ und die Gravur verlassen sich allein auf die Reichweite. Getippte Ziffern zählt die Hand nicht als Tasten („1 Taste“ ist Strg+A). Gemessen, Tablet 1138 × 712 und Desktop 1280 × 720, Panel am Fuß oder oben: ein Tipp auf Platte A auf dem Tisch – Art und Tiefe in der Leiste (je mindestens 47,5 px hoch), der Name der Karte, Breite und Höhe in Reichweite; eine 9 in die Tiefe getippt: die Zeile sagt „Außen · 9 mm tief“, das Programm geht bis Z −9 (vorher −6, die anderen Teile bleiben bei −6); 55 über die 40 der Breite getippt: das Teil ist 55 breit – 3 Tipps, 1 Taste (Strg+A im Feld; die getippten Ziffern nicht mitgezählt), 0 Scroll-Gesten (von vornherein null, s. o.). Blatt 800 × 600: bei „halb“ stehen Art und Tiefe in der Zeile des Kopfes in Reichweite und der Name der Karte im Bild, 9 getippt (−9); „Größer“ deckt den Tisch zu, danach sind der Name der Karte und die Breite in Reichweite, 55 getippt – 4 Tipps, 1 Taste, 0 Scroll-Gesten (ebenso gezählt). iPad-Projekt 1180 × 820 (Chromium mit Touch-Emulation, echte Touches über CDP, letzter Fall von e2e/ipad.spec.ts): ein Finger auf Platte A, Art, Tiefe und Karte in Reichweite, die Tiefe auf dem Zahlenblock (8; eine zweite Berührung ersetzt sie durch 5, nicht 85), die Breite 40 → 55 – keine Wheel-Drehung, kein Zug, das Panel bleibt stehen. Der Weg über den Namen einer Zeile (Zeilen 3, 2, 1, die Liste vorher zur Zeile gescrollt – eine Zeile ist 240–300 px hoch): die Leiste nennt das Teil sofort, Art und Zahl der Tiefe stimmen mit dem Satz der Zeile, die Zeile bleibt unter 0,5 px unter dem Finger, nach dem Tipp wird nichts gescrollt. Zustände mit der Leiste in Reichweite: mehrere Teile, die sich unterscheiden („verschieden“, eine Zahl gilt für alle, ein Schritt „Rückgängig“), eine Gravur neben Fräsungen (Tiefe nur zu lesen, der Grund erscheint beim Antippen des gesperrten Feldes – der Hinweis der App, der nur während des Zeigens in der Seite steht –, das Zurücksetzen geht), „Nicht fräsen“ (keine Tiefe, der Grund ebenso, das Programm hat nichts mehr von Teil A und wieder, wenn die Art zurückgenommen wird). Die Messung selbst wurde von Hand geprüft (nicht in der Datei): ohne Aufdecken der Karte (revealDecision deckt für den Tisch nie auf) scheiterten die fünf Fälle, die mit einem Tipp auf den Tisch beginnen; mit dem Kopf auf position: static die sieben Ablauf-Fälle und der Touch-Fall (sechs davon, weil die Art in der Leiste außer Reichweite lag, der Listen-Fall schon beim Auffinden der Zeile 3); mit setItems ohne Tiefe sieben von acht; mit dem Zahlenblock ohne Auswahl der Touch-Fall bei 85 statt 5. Nicht geprüft: ein echtes iPad (Safari: sticky im Panel, die Auswahlliste des Systems, der Zahlenblock über dem Kopf), der Maschinen-Bildschirm, englische Texte in diesen Breiten, was ein Bediener an der Werkbank daraus macht. Stand 2.12.2026 (Stufe 3.2): der Ablauf ist neu gemessen (e2e/camflow.spec.ts): über das Eigenschaftenfenster 4 Tipps (das Teil, die Tiefe, „…“, die Breite) und 1 Taste, die Breite allein über das Breitenfeld der oberen Leiste 2 Tipps und 1 Taste, ohne Scroll-Geste; die Fälle im Blatt 800 × 600 entfielen. Die Zahlen oben sind die des Panels.',
    'klein',
    { done: true },
  ],
  [
    'cam-ux18',
    'Ablauf im CAM: was bleibt',
    'Aus der Messung (cam-ux17): (1) Nach einem Tipp auf den Namen oder den Haken einer Zeile liegt die Karte oberhalb außer Reichweite: Art und Tiefe stehen in der Leiste, die Maße und die Lage erst nach einem Tipp auf den Tisch oder einem Scroll (die Zeile muss unter dem Finger bleiben). (2) Eine Zeile der Liste ist am Tablet 240–300 px hoch (gemessen 298 / 298 / 242 px bei drei Teilen); eine Liste mit vielen Teilen ist lang, und eine Zeile zu finden heißt scrollen. Kürzer würden die Zeilen mit cam-ux19. (3) Im iPad-Projekt (1180 × 820), nach einem Tipp auf Platte A bei dem Stand des Panels nach dem Zeichnen, liegt die erste Zeile der Karte bei y 691–739 und der Zahlenblock beim Tippen in die Breite bei x 880–1168, y 464–804: der Mittelpunkt der Breite (x 802–911) bleibt frei, die Höhe daneben (x 921–1030) liegt darunter (eine einmalige Probe, nicht im Test; siehe cam-ux23). (4) und (5) – behoben. Vorher: In e2e/bar.spec.ts prüfte toBeVisible() den Grund eines gesperrten Feldes und konnte nicht scheitern (der Satz stand für Hilfstechnik immer im Dokument, Klasse sr-only), e2e/camflow.spec.ts las die Klasse, und mit der Maus öffnete sich der Grund schon beim Hinkommen des Zeigers; mit dem Finger öffnete er sich in einer einmaligen Probe nicht (iPad-Projekt 1180 × 820, Chromium mit Touch-Emulation, auf der Tiefe eines Teils mit „Nicht fräsen“); die Prüfung fand dazu in der echten App per Touch, dass ein gesperrter Knopf ohne Umschlag seinen Grund nie zeigte – der Halteknopf „Referenzfahrt“ auf Start ohne Verbindung sowie Rückgängig und Wiederholen im CAM-Kopf bei leerer Zeichnung –, weil der Browser ihn beim Treffertest übergeht (pointer-events: none). Gebaut: Der Grund eines gesperrten Feldes erscheint beim Antippen als Hinweis der App (ReasonLayer; das Feld trägt data-reason an einem Umschlag, NumberField); ein gesperrter Knopf wird über seinen Kasten gefunden (disabledAt in lib/reason.ts – nur wo das Antippen an einen Vorfahren ging, unter keinem darübergelegten Geschwister und innerhalb jedes beschneidenden Vorfahren); der Hinweis liegt unter der Statusleiste und deckt PAUSE und NOT-HALT nicht. Die Specs fragen den Hinweis selbst, der nur während des Zeigens in der Seite steht (reasonHint, expectReadableHint in e2e/helpers.ts). Gemessen: mit der Maus in e2e/bar.spec.ts und e2e/camflow.spec.ts, und per Touch in e2e/ipad.spec.ts („a closed button or field says why on a finger“, 1180 × 820 und im 800 × 600-Blatt, echte Touches über CDP): Rückgängig bei leerer Zeichnung, das Zurücksetzen der Leiste, die gesperrte Tiefe bei „Nicht fräsen“ und die lange Begründung bei Gravur neben Fräsungen – der Hinweis steht ganz im Fenster, ungeschnitten, nicht über PAUSE oder NOT-HALT, und der Zahlenblock öffnet auf einem gesperrten Feld nicht. Nicht gemessen: ein HoldButton (kein Fall tippt einen – gerade der Fall, an dem die Prüfung den Fehler sah, ist der, den nach der Korrektur kein Test antippt; er trägt data-reason und läuft über denselben Weg – gelesen, nicht ausgeführt), Safari und ein echtes iPad. Nicht rot gesehen: es wurde keine veränderte App gebaut; als Beleg gibt es eine einmalige Probe – ohne data-reason im Dokument erzeugen dieselben Tipps keinen Hinweis, und der Treffertest übergeht den gesperrten Knopf –, das alte Verhalten (Berührung öffnet nichts) steht auf der Probe der Stufe 4 und der Prüfung und wurde auf dem alten Stand nicht neu gefahren. (6) Die eigene Tiefe eines Teils ist auf 0,01 … 500 mm gehalten, die Standardwerte der Zeichnung nicht (cam-ux30). Stand 2.12.2026 (Stufe 3.2): Punkt (1) und (2) sind hinfällig – die Karte liegt nicht mehr über der Liste, und die Zeilen sind schlank (cam-ux19); (3) betraf das Panel und den Zahlenblock über ihm und ist am iPad neu zu messen (cam-lm10).',
    'klein',
  ],
]);

// Umbau des CAM-Panels: nicht gebaut, mit Grund
add('cam', 'Umbau des CAM-Panels: nicht gebaut', [
  [
    'cam-ux19',
    'Mehr zum Fräsen: Haltestege, Laufrichtung, Werkzeug, Ecken und Seite aus der Zeile in eine Falte',
    'Der Entwurf „Auswahl zuerst“ sah eine zugeklappte Falte „Mehr zum Fräsen“ in der Karte der Auswahl vor, die Haltestege, Laufrichtung, Werkzeug, Ecken, Seite, Farbe, Eintauchen/Bohren in Stufen und Reihenfolge aus der Zeile nähme; die Zeile hätte nur noch Haken, Name, Auge, Marke und den Satz „Außen · 6 mm tief“ (im Entwurf auf etwa 70 px geschätzt, nicht gebaut und nicht gemessen; heute 298 / 298 / 242 px bei drei Teilen). Nicht gebaut: Es verschöbe Bedienelemente, die jeder Außen- und Innenschnitt braucht (DESIGN.md §2: was jedes Mal gebraucht wird, steht offen), und schriebe viele Tests um – die Gutachten zählten etwa 28 Browser-Tests in 11 Dateien (tabs, toolpath-options, tools, colors, flip, find …) und fünf Unit-Test-Dateien, die diese Bedienelemente in der Zeile suchen (per grep gezählt, hier nicht neu gezählt). Dazu gehörte eine Zusammenfassung im Kopf der Falte („Stege an · Gleichlauf · T2“), damit man nicht aus den Augen verliert, welches Teil Stege oder ein anderes Werkzeug hat. Ein neues Layout braucht nach DESIGN.md §11.3 zuerst die Freigabe des Bedieners. Gebaut in Stufe 3.2 in anderer Form (2.12.2026): Seite, Haltestege, Richtung, Ecken und Werkzeug stehen nicht mehr in der Zeile, sondern als Optionen im Eigenschaftenfenster (Reiter „Teil“, PartOptions), zunächst nur bei einer gewählten Gruppe – seit Stufe 3.3 bei einem Teil als Block, bei zwei oder mehr Teilen als Karte „Auswahl“ (cam-grp1); die Zeile hat Haken, Name, Auge, den Satz „Außen · 6 mm tief“, die Marke der Reihenfolge und die Farbmarke. Eine Zusammenfassung im Kopf einer Falte („Stege an · Gleichlauf · T2“) gibt es nicht. Die Höhe der Zeilen ist nicht gemessen.',
    'gross',
    { done: true },
  ],
  [
    'cam-ux20',
    'Tiefe „durch das Material“ und ein Hinweis am Feld, wenn die Tiefe das Rohteil übersteigt',
    'Aus dem Code gelesen: knownThickness() (store/cam.ts) kennt die Höhe des eingegebenen Rohteils (Job → Vorbereiten) oder das Brett des Simulators; nur die Karte „Von beiden Seiten fräsen“ nutzt sie. Die Startklar-Liste warnt in Fräsen → Prüfen, wenn das geladene Programm tiefer fräst als das Rohteil dick ist (Punkt „depth“: „Z-Tiefe: n mm tief, das Rohteil ist m mm dick – k mm in die Opferplatte“, ab 1 mm darüber, THROUGH_TOLERANCE). Im CAM, am Tiefenfeld, steht davon nichts. Möglich: ein Knopf „durch das Material“, der die Dicke einsetzt, und ein Satz unter dem Feld, wenn der Wert sie übersteigt. Nicht gebaut. Offen, und Sache des Bedieners: ob „durch“ die Dicke plus eine Zugabe in die Opferplatte sein soll.',
    'klein',
  ],
  [
    'cam-ux21',
    'Kurzer Satz zur Bearbeitung am gewählten Teil auf dem Tisch',
    'Wie der Buchstabe der Farbgruppe (cam-ux4) könnte am gewählten Teil auf dem Tisch eine kleine Marke „Außen · 6 mm“ stehen – dort, wo der Finger ist. Nach den Gutachten hielten alle drei Entwürfe die Antwort in einem Panel oder einer Leiste neben dem Bild; die Auswahlleiste (cam-ux13) tut das jetzt. Nicht gebaut: Eine weitere Beschriftung auf dem Bild müsste neben dem Maß beim Ziehen, den Hinweisen und dem Farbbuchstaben lesbar bleiben (nicht geprüft).',
    'klein',
  ],
  [
    'cam-ux22',
    'Tiefe für alle Teile einer Art in einem Zug',
    'Die Auswahlleiste setzt Art und Tiefe für alle gewählten Teile (setItems: ein Schritt von „Rückgängig“); „Alles auswählen“ (Strg+A) und eine Zahl sind also zwei Schritte. Nicht gebaut: ein Knopf „auf alle Teile dieser Art anwenden“ – er schriebe eigene Werte in die Teile, anders als die Standard-Frästiefe der Zeichnung, die nur gilt, wo ein Teil keinen eigenen Wert hat. Eine Gravur neben Fräsungen nimmt keine Zahl (die Leiste zeigt „verschieden“ nur zum Lesen).',
    'klein',
  ],
  [
    'cam-ux23',
    'Zahlenblock hebt ein Feld, das er verdeckt, nicht über sich',
    'NumpadLayer bringt ein Feld nur „nearest“ in Sicht (scrollIntoView, im Code gelesen; unter dem angehefteten Kopf mit dem Rand von --cam-pinned). Gemessen in einer einmaligen Probe (iPad-Projekt 1180 × 820, Touch-Emulation, nach dem Tipp auf Platte A bei dem Stand des Panels nach dem Zeichnen): der Zahlenblock liegt bei x 880–1168, y 464–804; beim Tippen in die Breite (x 802–911, y 691–739) ist deren Mittelpunkt frei, die Höhe daneben (x 921–1030) liegt darunter. Das Tiefenfeld der Leiste ist frei (im Test gemessen, 1180 × 820 und 800 × 600). Felder weiter unten in der Karte und am Maschinen-Bildschirm bei „voll“ (ein Gutachten maß dort den ganzen Körper rechts, x 500–788) hat diese Stufe nicht gemessen. Nicht gebaut: ein Polster am Panel in der Höhe des Zahlenblocks oder ein Scroll, der das Feld über ihn hebt.',
    'klein',
  ],
  [
    'cam-ux24',
    'Einzelne Konturen einer Importdatei bearbeiten, ohne die Gruppe aufzuheben',
    'Die Datei eines Imports ist eine Gruppe; die Auswahlleiste ändert alle ihre Konturen, einzelne erst nach „Gruppierung aufheben“ (cam-ux14). Denkbar wäre ein Ziel innerhalb der Gruppe (ein Tipp auf den Namen einer Zeile; die Leiste sagt „Teil 2 von 4“ und bietet „alle 4 Konturen“) – ein Entwurf nannte das, ein anderer ein Aufklappen der Gruppe. Nicht gebaut: Es ist eine zweite Art von Auswahl neben der Gruppe, die Zeilen, Karte und Tests als Einheit lesen; wie viele Stellen das betrifft, ist nicht gezählt, deshalb als größeres Projekt eingetragen. Keiner der Entwürfe wurde an einer echten DXF- oder SVG-Datei durchgespielt.',
    'gross',
  ],
  [
    'cam-ux25',
    'Die Kacheln beim Auswählen zuklappen',
    'Der Entwurf kannte als letzte, wahlfreie Stufe: die Karte „Form hinzufügen“ zuklappen, sobald ein Teil von Tisch oder Liste gewählt wird (nie von einer Kachel aus, damit eine zweimal angetippte Kachel nicht unter dem Finger wegzieht), von Hand wieder auf. Nicht gebaut: Seit dem Aufdecken der Karte nach einem Tipp auf den Tisch (cam-ux11) scrollen die Kacheln nach oben aus dem Bild, ein Zuklappen brächte wenig und ist ein versteckter Zustand; und jeder drawShape im Browser-Test nach einer Auswahl (nach der Zählung des Entwurfs etwa 80 Aufrufe in 15 Dateien) bräuchte einen Schritt zum Aufklappen. Stand 2.12.2026 (Stufe 3.2): hinfällig – die Kacheln sind die Werkzeugspalte und liegen immer im Bild; nichts klappt zu.',
    'klein',
  ],
  [
    'cam-ux26',
    'CAM-Panel am echten iPad und am Maschinen-Bildschirm durchspielen',
    'Alles zur Bedienung des Panels (cam-ux9 bis cam-ux18) ist in Chromium gemessen, mit abgeschalteter Scroll-Verankerung für Safari und Touch-Emulation für den Finger. Am iPad (Safari) und am Maschinen-Bildschirm (800 × 600, Ziele 56 px) prüfen: bleibt der angeheftete Kopf mit der Leiste stehen (position: sticky im Panel, der Container am Arbeitsbereich); hält die Zeile unter dem Finger, wenn die Karte darüber wächst (Safari hat keine Scroll-Verankerung); öffnet die Auswahlliste des Systems für „Bearbeitung“ und deckt der Zahlenblock die Leiste nicht; trägt das Aufdecken nach einem Tipp auf den Tisch; sind die Wörter in den Breiten lesbar, auch auf Englisch; öffnet der Hinweis eines gesperrten Knopfs und eines gesperrten Feldes auf dem Finger (bisher nur in Chromiums Touch-Emulation geprüft, ein HoldButton gar nicht, cam-ux18); und: beantwortet das die beiden Sätze des Betreibers (Ablauf wie in e2e/camflow.spec.ts: drei Teile zeichnen, im Panel zur Liste scrollen, ein Teil auf dem Tisch antippen, Art, Tiefe und Breite ändern). Dazu die Freigabe des Layouts: DESIGN.md §11.3 verlangt vor jedem Screen ein ASCII-Layout mit Elementliste und die Freigabe des Betreibers; dem Betreiber wurde das Layout des umgebauten Panels (die Leiste im angehefteten Kopf, die Zeilen mit dem Satz „Außen · 6 mm tief“, die Karte oberhalb der Liste) nicht so vorgelegt – es entstand aus seinen beiden Sätzen nach drei Entwürfen und drei Gutachten und ist noch nicht von ihm beurteilt; sein erster Blick am iPad ist diese Freigabe. Stand 2.12.2026 (Stufe 3.2): den Maschinen-Bildschirm gibt es nicht (Entscheidung 11), und das Panel gibt es im CAM nicht mehr. Die Prüfung am echten iPad gilt jetzt dem Layout M: cam-lm10.',
    'aufgabe',
  ],
  [
    'cam-ux27',
    'Ein Name für ein Teil: „Teil n“ oder „Kontur n“',
    'Die sichtbare Überschrift der Auswahlleiste sagt „Bearbeitung · Teil 3“, die Namen ihrer Bedienelemente sagen „Bearbeitung Kontur 3“ und „Frästiefe Kontur 3 (mm)“ (der Zahlenblock trägt den zweiten als Titel), und das Kästchen der Zeile „Kontur 1 zur Auswahl“; Auge („Teil 2 ausblenden“), Stege („Stege von Teil 2 einstellen“), Laufrichtung und Werkzeug der Zeile sagen „Teil“. Das war gemischt, bevor das Panel umgebaut wurde („Kontur“ in cam.operation, cam.pick, cam.remove, cam.relief und flip.sideOf, „Teil“ in hide.hideOf, hide.showOf, den Stegtexten, cam.direction und cam.partTool); die neuen Texte der Stufen folgen bis auf die Überschrift der Seite „Kontur“. Nicht gebaut: Nur die Überschrift auf „Kontur“ zu stellen glich sie den Namen der Leiste an, nicht den Bedienelementen der Zeile daneben; eine echte Vereinheitlichung betrifft nach der Schätzung der Prüfung etwa 25 Texte in de.ts und en.ts (nicht gezählt) und viele Auswahlen der Browser-Tests (selectPart in e2e/helpers.ts erwartet „Bearbeitung Kontur n“, e2e/hide.spec.ts und e2e/colors.spec.ts „Teil 2 …“). Welches Wort der Bediener sagt, ist offen.',
    'klein',
  ],
  [
    'cam-ux28',
    'Platzhalter der Eingabefelder: 72 % der gedämpften Farbe',
    'Der Platzhalter jedes Eingabefeldes der App (ui/input.tsx, die Vorgabe von coss) ist die gedämpfte Farbe zu 72 %: 3,65:1 im hellen, 3,88:1 im dunklen Theme (aus den Token gerechnet, nicht am Bildschirm gemessen); DESIGN.md §7 verlangt 4,5:1 für Bedienelemente. Die Tiefe in der Auswahlleiste hat eine eigene Regel (volle Stärke der gedämpften Farbe, 4,5:1, test/theme.test.ts), weil dort der Platzhalter im breiten Blatt die geltende Zahl allein nennt. Weitere Felder, in denen der Platzhalter die geltende Zahl trägt – die Stegfelder, die Farbgruppen, Eintauchen und Bohren, die Seiten, „Ab Zeile“ (Liste der Prüfung, aus dem Code gelesen) – haben weiter die 72 %. Nicht gebaut: Die gemeinsame Eingabe zu ändern berührt jedes Feld der App; ob der Platzhalter dort mehr Kontrast braucht oder die Zahl als Text stehen soll, ist offen (cam-ux9: die geltende Zahl bleibt Platzhalter).',
    'klein',
  ],
  [
    'cam-ux29',
    'Wörter der Auswahlleiste, die an der Breite abgeschnitten werden',
    'Gefunden von der Prüfung der Stufen und der Korrektur danach, hier nicht neu gemessen und von keinem Test gehalten: (1) Der Platzhalter „verschieden“ im 72-px-Feld der Tiefe (48 px Inhalt; das Wort ist in Inter 16 px 92,9 px breit – in einem Nachbau des echten CSS in Chromium stand „versch“) – erreichbar, wenn mehrere gewählte Teile verschiedene Tiefen haben und im nur lesbaren Feld bei Gravur neben Fräsungen; was das Feld sagen will, steht dann im Satz (Seitenspalte) oder im kurzen Wort daneben (breites Blatt: „verschieden“ bzw. „nur lesbar“), es geht keine Aussage verloren. (2) „Linie gravieren“ im Feld der Art an der Untergrenze der breiten Zeile (ein Blatt von etwa 742 px Breite): dort wird es nach der Meldung der Korrektur abgeschnitten, schon vor ihr so – ohne eigene Zahlen, nicht neu gemessen. Behoben ist: die Einheit „(mm)“ der Überschrift wird nie abgeschnitten, das Wort davor schon (mit Auslassung, ganz im Titel). Nicht gebaut: breiteres Feld oder kürzere Wörter. Stand nach der unabhängigen Prüfung der Stufe 3.2 (2.12.2026): „Linie gravieren“ wird in der breiten Stufe der oberen Leiste weiter abgeschnitten – gemessen von der Prüfung bei 1280, 1366 und 1920 (Feld 166 px, Platz für den Text 96 px, das Wort 111,4 px in Inter 16 px) und von der Lane F1 (111 px Text in 96 px); jeder neue Text trägt diese Art, die Prüfung nannte es als Kleinigkeit. Die Lane F1 hat es nicht angefasst; sie verschmälerte in den engen Stufen das Feld der Art (8 rem, ab 723 px 7,5 rem) und das Feld der Tiefe (4 rem), damit das Wort „Tiefe“ passt – dort wird das englische „Outside“ (58 px) um etwa 2 px in 56 px abgeschnitten (Bericht der Lane F1, nicht in einem Test).',
    'klein',
  ],
  [
    'cam-ux30',
    'Standardwerte der Zeichnung ohne Grenze eingegeben',
    'Eine eigene Tiefe eines Teils wird seit der Korrektur auf 0,01 … 500 mm gehalten (store/cam.ts withPatch, das Feld der Leiste hat max 500). Die Standard-Frästiefe, die Standard-Gravurtiefe und die Zustellung der Zeichnung gehen über setSettings (store/cam.ts) ohne Klammer in die Zeichnung; eine Projektdatei mit einem Wert außerhalb ihres Bereichs liest der Leser nicht ein, sondern lässt ihn aus und sagt es (SETTING_RANGES) – es gehen also keine Daten verloren (aus dem Code gelesen, nicht ausprobiert). Nicht gebaut; nötig nur, wenn der Betreiber die Eingabe schon im Feld begrenzt haben will.',
    'klein',
  ],
]);

add('scan', 'Maßstab der Fläche', [
  [
    'scale-a',
    'Maßstab der gescannten Fläche messen, bevor ein Scan mit Halt plant',
    'Gebaut (lib/scaleMeasure, scanScale, scaleProbe; store/photomap: scale, cameraNow): Ein Scan mit Halt – genau oder nicht, nicht in Fahrt, nicht mit der Kamera des Geräts – fährt vor dem ersten Bild zu zwei oder drei Halten in der Mitte des Scanbereichs, nimmt an jedem zwei Bilder (dasselbe Bild auf 0,35 px, sonst bis zu zwei weitere), misst den Versatz des Inhalts aus den gemeldeten Positionen in X und Y und plant und legt mit Faktor × Pixel je Millimeter, wenn der Wert klar außerhalb eines Totbands liegt (3 % / je Achse 2 % bei zwei Achsen, 5 % bei einer). Die Karte besitzt den Faktor je Soll-Z, nie die Einstellungen; eine Karte in anderem Maßstab oder anderer Höhe wird erst unmittelbar vor dem ersten Bild geleert – ein Scan, der kein Bild legt, ändert nichts. Die Strecken sind die längsten, deren Paar jeden Maßstab bis 1,5 und zwei grobe Schritte darüber beantwortet (30,3 / 16,4 mm auf der Kamera des Betreibers). Gemessen: auf den fünf echten Bildern des Betreibers 0,6860 / 0,6807 / 0,6805 bei den Scan-Schritten (die ganze Probe darauf ein-achsig in test/scaleProbeReal), alle 72 Fehlbehauptungen darauf abgelehnt; im Simulator mit 50-facher Geschwindigkeit (Rohlinge der Serie, Kamera mit unbekanntem Maßstab, ein Lauf) Faktor 0,6801 bei 0,68, 1,1101 bei 1,11, genau 1 bei 1 (gemessen 1,0015 / 0,9986), die bei 0,68 entstandene Karte gegen die bei 1 entstandene Zelle für Zelle 0,9997 (mit abgewandelter Pixelablage 0,6305), kein Wert und keine Warnung auf leerem Tisch und auf der Kalibriertafel. Nicht gemessen: die Genauigkeit der kurzen Strecken an einer echten Kamera, die Ruheschwellen gegen echtes Sensorrauschen, Pause und NOT-HALT während der Probefahrt, ein iPad, der Tisch des Betreibers – ob die Geisterbilder weg sind, zeigt nur ein neuer Scan mit Aufzeichnung (docs/scan.md).',
    'klein',
    { done: true },
  ],
  [
    'scale-b',
    'Die Maßstab-Probe an der echten Maschine prüfen',
    'Einen Scan mit Halt mit Aufzeichnung auf dem Tisch des Betreibers fahren und mit dem Auswerter lesen: Was meldet stats.scale (erwartet etwa 0,68 wie in der Aufzeichnung), sind die Geisterbilder auf der Karte weg, wie viele Bilder je Halt braucht die echte Kamera (probeLooks), was kostet die Probefahrt an Zeit? Dabei Pause und NOT-HALT während der Probefahrt drücken (nur ein Abbruch und ein Verbindungsabriss sind im Simulator geprüft) und die Ruheschwellen (0,35 px, Korrelation 0,5) gegen das echte Sensorrauschen ansehen.',
    'aufgabe',
  ],
  [
    'scale-c',
    'Verzeichnung des Objektivs korrigieren',
    'Die Kamera hat ein sehr weites Objektiv (dunkler, gekrümmter Rand, starke Randabdunkelung). Der Maßstab ist nur der beste einzelne für das mittlere 0,7-Fenster; ein Maßstab, der sich nur im Ring jenseits davon ändert, wird nicht gesehen (als Grenze im Test festgehalten). Auf den echten Paaren unterscheiden sich die Hälften um 1,1–2,6 %; 2,5 % sind bei 57 mm etwa 1,4 mm (gerechnet, als Doppelbild nicht gemessen). Eine Entzerrung wäre ein eigenes Modell. Nicht gebaut.',
    'forschung',
  ],
  [
    'scale-d',
    'Parallaxe der Kamera bei nicht senkrechter Achse',
    'Steht die Kameraachse nicht senkrecht, verschiebt sich ihr Bild mit der Höhe der Fläche nicht nur im Maßstab. Nicht gemessen, nicht gebaut.',
    'forschung',
  ],
  [
    'scale-e',
    'Ein Maßstab je Höhe für einen Tisch mit mehreren Ebenen',
    'Die Karte hat einen Wert, gemessen an einer Stelle. Ein Tisch mit Rohlingen verschiedener Dicke oder ein schiefer Tisch bräuchte ein Modell (ein Wert je Höhe oder Neigung). Nicht gebaut.',
    'gross',
  ],
  [
    'scale-f',
    'Anbieten, auf der gescannten Fläche neu zu kalibrieren',
    'Weicht der Maßstab um mehr als 10 % ab, rät die Warnung, die Kamera auf der Fläche zu kalibrieren; ein Knopf, der das Kalibrierfenster dort öffnet, fehlt.',
    'klein',
  ],
  [
    'scale-g',
    'Scans in Fahrt mit gemessenem Maßstab',
    'Streifen messen nicht: sie nehmen den Faktor der Karte, wo sie einen für diese Höhe hat; auf einer Fläche, die um mehr als 0,5 % abweicht, geben sie weiter auf, und die Nachholrunde legt im Faktor der Karte. Eine Probefahrt für Streifen fehlt.',
    'klein',
  ],
  [
    'scale-h',
    'Zweiter Probeplatz oder die Diagonale A–C für mehr Ausbeute',
    'Die Probe misst an einer Stelle (Mitte des Scanbereichs). Von vier echten Paaren wurde eines als zu blass abgelehnt: ein blasser oder periodischer Platz gibt keinen Wert. Ein zweiter Platz oder das Paar A–C könnte mehr Tische beantworten.',
    'klein',
  ],
  [
    'scale-i',
    'Nahtprüfung nach dem Scan',
    'Nach dem Scan das erste Nachbarpaar in X und Y beim vorhergesagten Versatz einpassen und den Rest aufzeichnen: so wäre an jedem Scan zu sehen, ob die Karte stimmt, auch wo die Probe nichts messen konnte.',
    'klein',
  ],
  [
    'scale-j',
    'Die Werkzeuge auf dem Live-Bild im Maßstab der Fläche',
    'Hinfahren, Messen, Rohlinge, Marker und die Umrisse auf dem Tisch rechnen auf dem Live-Bild weiter mit der Kalibrierung und liegen auf einer Fläche mit anderem Maßstab um denselben Anteil daneben; die Warnung sagt es. Gebaut ist nur die Karte.',
    'klein',
  ],
  [
    'scale-k',
    'Kameras des Geräts (<video>) prüfen',
    'Das Bild der eigenen Kamera des Browsers wird nicht geprobt (es wartet auf sein nächstes Bild statt auf eine Zeit; e2e/control.spec zählt die gesendeten Fahrten). Eine Probe dort bräuchte einen anderen Weg, die Ruhe des Bildes zu erkennen.',
    'klein',
  ],
  [
    'scale-l',
    'Totband: was im Band liegt, wird weder korrigiert noch gewarnt',
    'Zwei Achsen unter 3 % Abweichung (Mittel) und eine Achse unter 5 % ändern nichts: bei dem Schritt von 57 mm sind das bis zu etwa 1,7 mm (zwei Achsen) oder 2,9 mm (eine Achse) Doppelbild ohne Warnung (gerechnet). Ein engeres Band oder eine stille Zeile mit der Zahl wäre nur mit Messungen an der echten Kamera zu begründen. Nicht gebaut.',
    'klein',
  ],
  [
    'scale-m',
    'Die Aufbereitung der Probe-Bilder in kleinere Blöcke teilen',
    'Zwei Bilder aufbereiten und die Ruheprüfung laufen je Halt am Stück (40–42 ms auf dem Entwicklungsrechner, ein Bild 17–21 ms); die App gibt nach jedem Bild und nach der Prüfung ab. Kleinere Scheiben bräuchten ein Auftrennen von Hochpass und Weichzeichnen; nur sinnvoll, wenn sich auf dem iPad zeigt, dass Pause oder NOT-HALT in diesen Blöcken spürbar warten.',
    'klein',
  ],
]);

// ───────────────────────── CAD-Katalog: was die CAM noch aufnehmen könnte (Stand 30.11.2026)
// Quelle: Recherche zu Fusion, Onshape, SolidWorks, Illustrator und Hobby-CAM-Programmen; die 13 Kern-Einträge sind gegen den Code geprüft (gelesen, nichts gelaufen).
add('cad', '1 · Kern, in dieser Reihenfolge', [
  [
    'cad-pointsnap',
    'Punktfang beim Verschieben: Ecken, Mitten, Kreismitten',
    'Rang 1 von 13. Beim Ziehen eines Teils rasten dessen Ecken und Kreismitten auf Ecken, Kantenmitten und Kreismitten anderer Teile und des Rohteils ein, der Punkt wird markiert; heute fängt nur eine Kastenlinie an die gleiche Kastenlinie. Die Fangpunkte rechnet camMeasure.ts für das Messen schon (strikt: kein klarer Punkt, kein Fang), sie müssen auch am gezogenen Teil gesucht und mit dem Linienfang geordnet werden. Geprüft am Code (gelesen, nichts gelaufen): machbar, M, keine Bibliothek. Festlegen: ein Punkt im Radius gewinnt beide Achsen, sonst gilt die alte Linienlogik. Ecke an Ecke kann zwei Teile ohne Abstand aneinanderlegen (Nachbar: cam-snap5), die erlaubten Paare müssen begrenzt werden. (Bereich: Fangen und Hilfen; Größe M, Wert 5 von 5, beides Schätzung)',
    'klein',
    { want: true },
  ],
  [
    'cad-autosave',
    'Zeichnung übersteht Neuladen und App-Kill',
    'Rang 2 von 13. Die App legt nach Änderungen (gebremst) einen Entwurf der Zeichnung im Gerätespeicher ab und bietet ihn beim nächsten Start zum Öffnen an, nie von selbst. Heute liegt die Zeichnung nur im Arbeitsspeicher der Seite und ist erst mit dem Download von „Projekt speichern“ gesichert; der strenge Projektleser dafür ist da. Geprüft: M, mit Einschränkung. Ein Lochraster 20×20 gibt etwa 1,1 MB, 50×50 etwa 6,9 MB (gerechnet, nicht in der App gemessen); der Browser-Speicher hat etwa 5 MB (Erinnerung) und die App schluckt Schreibfehler still. Entweder harte Obergrenze mit sichtbarer Meldung oder IndexedDB (dann L). Wo das Angebot steht, hängt am Layout. (Bereich: Datei und Austausch; Größe M, Wert 5 von 5, beides Schätzung)',
    'klein',
    { want: true },
  ],
  [
    'cad-moveby',
    'Verschieben um ΔX/ΔY oder von Punkt zu Punkt, auch kopiert',
    'Rang 3 von 13. Zwei Wege ohne Ziehen: ΔX und ΔY eintippen (wahlweise als Kopie), oder einen Punkt des gewählten Teils und dann einen Zielpunkt antippen (Ecke, Mitte, Kreismitte); dazu ein Schiebekreuz mit Schritt 0,1 / 1 / 10 mm für das iPad ohne Pfeiltasten. Heute gibt es nur die absolute Lage, die Pfeiltasten und das Ziehen. Geprüft: machbar, aber L statt M, besser in zwei Schritten: erst ΔX/ΔY mit Kopie, dann von Punkt zu Punkt. Die Eingabefelder müssen ungebunden sein und eine eigene Anwenden-Taste haben, sonst verschiebt eine „12“ erst um 1, dann um 12. (Bereich: Ändern; Größe L, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-refpoint',
    'Bezugspunkt für Lage, Drehen und Skalieren wählen',
    'Rang 4 von 13. Ein Neun-Punkt-Wähler an den Lagefeldern sagt, welcher Punkt der Auswahl X/Y meint; derselbe Punkt oder ein Fangpunkt ist Drehpunkt und Fixpunkt beim Skalieren. Heute: X/Y ist die linke untere Ecke (Kreis, Langloch, Ellipse: die Mitte), gedreht wird um die Kastenmitte, skaliert um die linke untere Ecke; rotation(deg, about) und scalingAbout gibt es in der Bibliothek. Geprüft: M, keine Bibliothek. Ein 3×3-Wähler passt nicht in die Auswahlleiste mit fester Höhe; billiger ist eine Auswahlliste mit neun Einträgen. Ein Fangpunkt als Drehpunkt braucht das Antippen eines Punktes auf dem Tisch. Name: „Bezugspunkt der Zeichnung“ ist seit Stufe 4 des CAM-Umbaus die Anzeige unter „Anzeigen“ (zeigt, wo die Teile ab dem Nullpunkt liegen) und „Nullpunkt“ gehört dem einen Nullpunkt – für den Punkt eines Teils ein anderes Wort wählen oder „Bezugspunkt des Teils“ schreiben (cam-zero6). (Bereich: Ändern; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-stock',
    'Rohteil im CAM eingeben und auf dem Tisch sehen',
    'Rang 5 von 13. Platte (Breite, Höhe, Dicke) im CAM selbst eingeben und einpassen, in dieselbe Eingabe wie im Job-Zimmer (setup.stock) – ein Speicher, keine zweite Kopie. Heute wird das Rohteil nur im Job-Zimmer gesetzt; das CAM liest es als Fangziel, Ziel des Verschachtelns und Dickenquelle des Wendens. Geprüft: M. Heute erzeugt eine Rohteil-Änderung das Programm nicht neu (die Signatur kennt weder Rohteil noch Dicke), das braucht ein Abonnement mit remake(). „Einpassen“ nimmt das Rohteil nicht mit. Neue Oberfläche im CAM, braucht Layoutfreigabe. (Bereich: Werkstück und Material; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
    { want: true },
  ],
  [
    'cad-stockalign',
    'Am Rohteil ausrichten: mittig, bündig, Randabstand',
    'Rang 6 von 13. Ein Knopf setzt die Auswahl mittig auf das Rohteil oder bündig an eine Kante mit Randabstand; Ecken und Kantenmitten des Rohteils werden zusätzlich Fang- und Messpunkte. Heute richtet Ausrichten nur Teile aneinander aus, das Rohteil ist nur ein Fangziel beim Ziehen. Geprüft: M statt S. Es gibt nur ein Ausrichten am Kasten der Auswahl; gebraucht wird ein Ausrichten an einem Ziel-Kasten und als Ganzes (mehrere Teile je einzeln mittig würden aufeinander landen), ein Randabstandsfeld und Knöpfe auch bei einer Einheit. (Bereich: Werkstück und Material; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-mirror-copy',
    'Spiegeln als Kopie an einer Kante oder freien Achse',
    'Rang 7 von 13. Vier Knöpfe legen eine gespiegelte Kopie links, rechts, oben oder unten an die Kante der Auswahl, dazu eine freie Achse durch zwei Fangpunkte. Gedacht für symmetrische Schilder: Hälfte zeichnen, spiegeln, mit Vereinigen zu einem Umriss. Heute wird das Original an der Mittelachse gespiegelt, eine Kopie gibt es nicht. Geprüft: M, mit Einschränkung. Ohne Abstand liegt die Kopie genau an der Kante (Vereinigen danach ist sinnvoll, hängt von cad-boolean ab); bis dahin wie beim Duplizieren mit 10 mm Abstand oder mit Hinweis. Die freie Achse braucht eine Zwei-Punkte-Wahl auf dem Tisch. (Bereich: Ändern; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-offset',
    'Versatzkontur nach innen oder außen als neues Teil',
    'Rang 8 von 13. Kopiert die Kontur eines Teils (mit Löchern) um ein Maß nach innen oder außen als eigenes Teil, zum Beispiel für Rand, Rille oder Rahmen im Abstand; ein Kreis bleibt ein Kreis mit r ± d. Die Bibliothek rechnet den Versatz schon für die Fräsbahnen, offen sind die Bedienung und die Umwandlung zurück in Teile. Geprüft: L, mit Einschränkung. Die Bibliothek kann Versatz (Clipper), aber nur mit runden Außenecken; scharfe Ecken brauchen einen neuen Parameter und Tests in der 100-%-Bibliothek. Löcher müssen über die Verschachtelung bestimmt werden, offene Konturen werden abgelehnt. (Bereich: Ändern; Größe L, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-join',
    'Konturen schließen und verbinden (Lücke einstellbar)',
    'Rang 9 von 13. Offene Konturen, deren Enden sich bis zu einer eingestellten Lücke treffen, werden zu einer Kontur verbunden, und eine einzelne offene Kontur lässt sich schließen. Außen, innen und Tasche schneiden offene Konturen heute gar nicht (open-contour), und die Toleranz beim Import ist fest 0,02 mm. Geprüft: L, mit Einschränkung. Das vorhandene Verbinden nimmt das erste passende Stück statt des nächsten und überbrückt keine Lücke; für eine einstellbare Lücke braucht es eine neue Bibliotheksfunktion mit 100 % Abdeckung, der Import muss byte-gleich bleiben. (Bereich: Ändern; Größe L, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-boolean',
    'Vereinigen, Abziehen und Schneiden von Teilen',
    'Rang 10 von 13. Aus zwei oder mehr gewählten geschlossenen Teilen wird ein neues Teil: Vereinigen (zwei Kreise zur Acht, Text auf Platte zu einem Umriss), Abziehen (Loch, Ausschnitt), Schneiden. Heute werden sich überlappende Umrisse als getrennte Außenschnitte durcheinander gefräst; intersect, subtract und unite liegen in der Bibliothek und laufen nur beim Wenden, Ausschließen (XOR) ist nicht verdrahtet. Geprüft: L, mit Einschränkung. Ein Text besteht aus Strichen und hat keine Fläche, „Text auf Platte zu einem Umriss“ geht nicht. Der Windungssinn der Teile muss vereinheitlicht werden, sonst stanzt „spiegeln, dann vereinigen“ ein Loch. Offene Konturen werden abgelehnt. (Bereich: Ändern; Größe L, Wert 5 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-polyline',
    'Linienzug und Vieleck Punkt für Punkt zeichnen',
    'Rang 11 von 13. Zeichenwerkzeug: jeder Tipp setzt einen Punkt (mit Fang auf vorhandene Ecken), Tipp auf den ersten Punkt schließt, „Fertig“ lässt die Linie offen; Länge und Winkel des letzten Stücks lassen sich tippen, das Werkzeug bleibt bis Fertig oder Esc gehalten. Das Ergebnis ist ein Teil ohne Skizze wie ein Import: offen wird es graviert, geschlossen außen mit Stegen geschnitten. Geprüft: XL, mit Einschränkung. Setzt das neue Gestenmodell und die schwebende Leiste voraus; das Zeichnen muss auf leerem Tisch laufen. Esc gehört unter einem laufenden Job dem Abbruchdialog, darum ein Knopf „Fertig“; Rückschritt, Entf und Strg+Z kollidieren mit den Zeichentasten. (Bereich: Zeichnen; Größe XL, Wert 5 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-unsketch',
    'Form oder Text in freie Konturen umwandeln',
    'Rang 12 von 13. Löst ein gezeichnetes Teil von seiner Skizze, es bleibt als Punktliste wie ein Import; bei Text werden die Buchstaben zu Konturen. Das macht Knoten und Verrunden an Formen möglich, die die App selbst gezeichnet hat; Maßfelder und Wörter entfallen, Rückgängig holt sie zurück. Geprüft: S nur für „Schlüssel sketch weglassen“. Das liefert keine einzelnen Buchstaben als Konturen, ein Text oder Raster bleibt ein Teil mit vielen Konturen. Einzelne Konturen als eigene Teile wären M, Buchstaben einzeln hieße die Bibliothek ändern. (Bereich: Ändern; Größe S, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-nodes',
    'Knoten verschieben, einfügen und löschen',
    'Rang 13 von 13. Ein Linienzug oder entskizziertes Teil zeigt seine Eckknoten (Knick ab 30°) als Griffe: ziehen, auf einer Kante einen Knoten einfügen, Knoten oder Segment löschen. Kurven aus Sehnen haben hunderte Punkte und werden nicht einzeln angefasst. Geprüft: XL, nicht „ohne Bibliothek“. Ein gezogener Knoten kann die eigene Kontur schneiden und es gibt keine Prüfung auf Selbstschnitt, der Fräser fräst so eine Kontur unvorhersehbar. Entweder wird die Prüfung gebaut (Bibliothek) oder der Zug zeigt rot. Haltestege wandern bei jedem Knoten still. (Bereich: Ändern; Größe XL, Wert 4 von 5, beides Schätzung)',
    'gross',
  ],
]);
add('cad', '2 · Danach', [
  [
    'cad-removal',
    'Abtragsvorschau im CAM ohne Übergabe',
    'Im CAM ein zweiter Blick auf das Teil in 3D mit dem Abtrag des Programms, vor „G-Code erzeugen“. Das Höhenfeld mit Abtrag gibt es im 3D-Bild von Einrichten und Fräsen (Stage3D, HeightField), im CAM gibt es keinen Umschalter. Einordnung: Gewünschter Prüfblick, bricht aber die Regel „im CAM nur CAM und Statusleiste“ (shellParts) – erst Layoutvarianten zeigen, kein Bau ohne Freigabe. (Bereich: Prüfen und Simulieren; Größe L, Wert 4 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-select-by',
    'Auswählen nach Eigenschaft: gleiche Art, Farbe, Werkzeug',
    'Ein Befehl wählt mit einem Tipp, was zusammengehört (alle Bohrungen, alle dieser Farbe, gleiche Größe, gleiches Werkzeug); mit der Auswahlleiste dann Tiefe oder Werkzeug für alle in einem Zug. Das Ergebnis ist eine gewöhnliche Auswahl, keine neue Betriebsart. Einordnung: App-only und baut auf setItems und den Farbgruppen auf, die es schon gibt. (Bereich: Organisieren; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-dragshape',
    'Formen durch Aufziehen setzen (Ecke–Ecke, Mitte–Radius)',
    'Im Werkzeugmodus des Linienzugs lassen sich auch Rechteck, Kreis, Ellipse und Langloch mit zwei Punkten aufziehen, mit Fang und Zahl. Heute setzt jede Kachel die Form in Standardgröße (camStart.ts) und die Größe wird danach per Griff oder Feld geändert. Einordnung: Fast gratis, sobald der Werkzeugmodus von Rang 11 steht; erst Layoutvarianten, weil Kacheln und Werkzeuge nebeneinander auf der Leiste liegen. (Bereich: Zeichnen; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-frame',
    'Platte um die Auswahl legen',
    'Aus einer Auswahl, etwa einem Text, entsteht mit einem Tipp eine Platte darum: Rechteck, Langloch oder Oval mit Randabstand und Eckenradius, mittig und außen mit Stegen geschnitten. Heute zeichnet man ein Rechteck und tippt Maße und Lage von Hand, bis es passt. Einordnung: Ein typischer Griff im Schilderbau (Vermutung), aus dem Kasten der Auswahl gerechnet und ohne Bibliotheksänderung. (Bereich: Zeichnen; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-arrays',
    'Reihe und Kreisanordnung: Gesamtstrecke, Mitte–Mitte, Winkel',
    'Die Reihe nimmt heute Spalten, Reihen und einen Abstand für beide Achsen; dazu Abstand Mitte zu Mitte, X und Y getrennt, „n Stück auf eine Strecke“ und eine Kreisanordnung um einen Punkt mit Anzahl, Gesamtwinkel und Mitdrehen. Löcher bleiben exakte Kreise, weil eine Drehung die Kreiseigenschaft hält. Einordnung: App-only: die lineare Hälfte ist S (gridOffsets kann getrennte Abstände, transform.ts:122), die Kreishälfte braucht den Drehpunkt von Rang 4; die Vorschau der Reihe ist schon beschlossen und hier nicht Gegenstand. (Bereich: Organisieren; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-stockchecks',
    'Rohteil prüfen: „durch das Material“ und Überstand',
    'Neben dem Tiefenfeld ein Knopf, der die Tiefe auf Rohteildicke plus Zugabe setzt, mit Hinweis, wenn die Tiefe das Rohteil übersteigt; dazu eine Warnung mit Maß für jedes Teil, dessen Umriss oder Fräserbahn über das Rohteil hinausgeht. Heute warnt die Startklar-Liste erst in Fräsen, eine Prüfung der Bahn gegen die Fläche des Rohteils ist nicht gefunden. Einordnung: Braucht ein Rohteil mit Dicke im CAM (Rang 5); beides sind Prüfungen am selben Rohteil. (Bereich: Werkstück und Material; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-listcompact',
    'Teileliste kompakt: eine Zeile je Teil',
    'Eine Zeile der Liste ist am Tablet 240–300 px hoch, bei zwölf Teilen rund 3000 px Scrollen. Eine Zeile mit Haken, Auge, Farbmarke, Name und dem Satz „Außen · 6 mm“, der Rest (Stege, Richtung, Werkzeug, Ecken) in der Karte der Auswahl, macht die Liste zum Inhaltsverzeichnis. Einordnung: Eine Layoutfrage, kein Funktionsumfang: DESIGN.md §11 Punkt 3 verlangt vor jedem Screen ASCII-Layout und Elementliste mit Freigabe – erst zwei Layoutvarianten zeigen, nicht bauen. (Bereich: Organisieren; Größe XL, Wert 4 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-textpath',
    'Text auf Kreis oder Kontur',
    'Schrift im Bogen über einem Kreis oder Wappen: zuerst nur auf einem Kreisbogen (Radius, Startwinkel, innen oder außen), später auf einer beliebigen Kontur. Heute steht Text gerade in Zeilen; die Zeichen kommen als Konturen aus textContours (font.ts:554). Einordnung: Kernfall im Schilderbau (Vermutung, nicht aus der Werkstatt belegt; Illustrator: Type on a Path, Suchauszug), braucht Bibliothekscode und steht darum nach dem Kern. (Bereich: Zeichnen; Größe L, Wert 4 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-overlap',
    'Überlappende und doppelte Umrisse melden',
    'Zwei geschlossene Umrisse, die sich überdecken oder deckungsgleich liegen, werden vor dem Fräsen auf dem Tisch markiert und in der Karte genannt; heute werden sie als getrennte Außenschnitte durcheinander gefräst, ohne dass es jemand sagt. Messen lässt sich das mit intersectPolygons und der Fläche, ohne Segment-Schnittrechnung; Selbstüberschneidung und Kreuzungen offener Linien erfasst es nicht. Einordnung: Spiegelkopie, Boolesche Operationen und Reihen erzeugen leichter Überlappungen als bisher; die billige Clipper-Fassung (offset.ts:64) fängt den häufigen Fall. (Bereich: Prüfen und Simulieren; Größe M, Wert 4 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-zoomsel',
    'Auf Auswahl zoomen',
    '„Einpassen“ zeigt die ganze Zeichnung; ein Knopf „Auswahl zeigen“ fährt auf das gewählte Teil, etwa ein kleines Loch auf einer großen Platte, im sichtbaren Teil über dem Sheet oder neben dem Panel. Einordnung: Ansichtsaktion ohne Datenänderung; hilft vermutlich beim Fangen kleiner Teile am kleinen Schirm. (Bereich: Fangen und Hilfen; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-fillet',
    'Ecken verrunden und anfasen an beliebigen Konturen',
    'Alle oder gewählte Ecken einer freien Kontur oder eines Imports bekommen einen Radius oder eine Fase mit Maßfeld; Stufe 1: alle Ecken mit einer Zahl, Stufe 2: einzelne Ecken per Tipp. Die Ecken sind vorhandene Punkte (Knick ab 30°, camMeasure.ts:41), es braucht also keine Schnittrechnung; heute hat nur das Rechteck Radien. Einordnung: Erst nach Rang 12 und 13: Formen müssen frei sein, damit es etwas zu verrunden gibt; L wegen der Randfälle, nicht wegen einer Schnittrechnung. (Bereich: Ändern; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-import-units',
    'Import: Einheit wählen, wenn die Datei keine nennt',
    'Eine SVG ohne echte Einheit wird mit 96 px je Zoll gelesen, eine DXF ohne Einheit als Millimeter; beides nennt die Karte nur als Hinweis. Eine Rückfrage beim Import (mm, Zoll, px bei 72 oder 96 dpi) und „Auf Breite … mm bringen“ verhindert Teile, die um den Faktor 25,4 oder 0,75 falsch groß auf dem Tisch landen. Einordnung: Schützt vor einem Maßfehler, der erst am Werkstück auffällt; gelesen: svg.ts:22 (96 px je Zoll) und dxf.ts:18 (ohne INSUNITS gilt mm). (Bereich: Datei und Austausch; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-stroke',
    'Linien und Einlinienschrift zu Flächen verbreitern',
    'Gewählte offene Linien oder Text werden mit einer Strichbreite zu geschlossenen Konturen (runde Enden, Überlappungen vereinigt, Löcher bleiben) und lassen sich als Tasche oder Außenkontur fräsen; so entsteht fette oder gefüllte Schrift ohne Umrissschrift. Die Bibliothek baut diese Fläche schon für die Prüfung beim Wenden (cutFootprint, flip.ts:205). Einordnung: Einzige billige Route zu gefüllter Schrift aus den vorhandenen Schriften, solange V-Carving und Umrissschriften fehlen; baut auf der Hülle von Rang 8. (Bereich: Ändern; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-area',
    'Länge, Umfang und Fläche einer Kontur anzeigen',
    'Eine Zeile in der Karte der Auswahl nennt Umfang und Fläche des gewählten Teils (Fläche mit Abzug der Löcher) und die Länge einer offenen Kontur; nur lesen, nichts ändern. Die Rechenhelfer signedArea und pathLength liegen in der Bibliothek (geometry.ts:25, :104), eine Bedienung dafür fehlt. Einordnung: Kleine Anzeige für Materialbedarf und Angebot; in den Entwürfen der drei Blickwinkel fehlte sie, aus der Lückenprüfung gegen das Inventar ergänzt. (Bereich: Maße und Zwangsbedingungen; Größe S, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-grid',
    'Raster einstellbar: Schritt, anzeigen, daran fangen',
    'Schritt 0,1 / 0,5 / 1 / 5 / 10 mm oder „automatisch“, Raster zeigen oder nicht, Fang aufs Raster getrennt vom Fang an Teilen. Heute hängt der Schritt vom Zoom ab (Anzeige eine Zehnerpotenz, Rundung beim Ziehen 1 / 0,5 / 0,1 mm, render/draw.ts:331) und ist nicht einstellbar. Einordnung: S, ein Schalter mehr unter „Fangen und Abstände“; mit Rang 1 braucht es die Rangfolge Punkt vor Linie vor Raster. (Bereich: Fangen und Hilfen; Größe S, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-calc',
    'Rechnen im Zahlenfeld (120/3, 50+12,5), auch mit Einheit',
    'Zahlenfelder nehmen einfache Ausdrücke mit Komma oder Punkt und speichern nur die Zahl; wahlweise eine Einheit hinter der Zahl (2,5cm, 3/4in). Der eigene Zahlenblock braucht dafür Operatortasten oder eine zweite Ebene. Einordnung: Klein, berührt aber den Zahlenblock (DESIGN.md §8) – erst Layoutvarianten für die Operatortasten; laut Entwurf liest parseNumber heute nur Zahlen (lib/format.ts:79-89, nicht selbst gelesen). (Bereich: Maße und Zwangsbedingungen; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-polygon',
    'Regelmäßiges Vieleck (3 bis 64 Ecken)',
    'Neue Kachel: Eckenzahl und Maß als Zahlenfelder, wahlweise Umkreis (Ecke zu Ecke) oder Schlüsselweite (Kante zu Kante), etwa für Sechskantaussparungen, Platten und Untersetzer. Heute geht nur der Umweg über den Stern mit gleichen Radien, und der liefert nur gerade Eckenzahlen von 6 bis 64. Einordnung: Ein neuer Skizzentyp kostet immer den ganzen Vertrag (Union in sketch.ts, validate, tidy, Projektleser, Felder, 100 % Abdeckung), darum nur, wenn der Bediener Vielecke wirklich zeichnet – dann zusammen mit anderen Formen. (Bereich: Zeichnen; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-nestmargin',
    'Verschachteln: Randabstand zum Rohteil',
    'Ein Feld „Rand“ neben „Abstand der Teile“, damit der Fräser an Teilen am Plattenrand nicht über das Rohteil hinausläuft. Heute gibt die App nur Abstand und Drehen an die Bibliothek weiter, obwohl der Packer einen Rand kennt (nest.ts:42); der Rand ist 0. Einordnung: Eine Zeile, app-only, behebt eine bekannte Grenze des Verschachtelns. (Bereich: Organisieren; Größe S, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-export',
    'Zeichnung als SVG ausgeben (DXF nur auf Wunsch)',
    'SVG in Millimetern: Kreise als Kreise, andere Konturen als Pfade, Farbgruppen als Gruppen, damit Inkscape, Laser oder Schildersoftware sie lesen; DXF nur, wenn ein Zielprogramm es braucht (Version offen). Heute gehen nur .lowrider.json und .nc hinaus; readSvg und readDxf gibt es, einen Schreiber nicht. Einordnung: Der Rundlauf gegen den eigenen Leser ist prüfbar (svg.ts:373, dxf.ts:260); SVG zuerst, DXF erst wenn ein Zielprogramm benannt ist. (Bereich: Datei und Austausch; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
]);
add('cad', '3 · Nur auf Wunsch', [
  [
    'cad-anfahren',
    'Anfahrbögen und Startpunkt der Kontur',
    'Der Fräser fährt im Bogen auf die Kontur und wieder weg, statt auf der Linie einzutauchen; dazu den Startpunkt der Runde wählen (Bruchteil der Konturlänge wie bei Stegen). Heute beginnt jede Runde am zuletzt nächsten Eckpunkt, ohne Bogen. Einordnung: Fräsbahn-Verfeinerung für sichtbare Kanten, kein CAD-Gefühl; nur wenn Eintauchmarken stören. (Bereich: Fräsbahnen; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-imagetrace',
    'Bild als Vorlage und Nachzeichnen',
    'PNG oder JPG als Unterlage auf Maß ziehen (nur Ansicht, nie gefräst) zum Nachzeichnen mit dem Linienzug, oder automatisch in Konturen umwandeln (Schwelle, Glättung) wie einen SVG-Import. Heute nimmt die Dateiwahl nur .dxf und .svg (CamAdd.tsx:227); die gescannte Tischkarte liegt nur hinter dem Tisch. Einordnung: Illustrator-Kernstück (Image Trace, Suchauszug), aber der Bediener hat Inkscape; erst wenn Logos tatsächlich als Bitmap kommen. (Bereich: Datei und Austausch; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-layers-import',
    'Ebenen und Farben aus DXF/SVG als Farbgruppen',
    'DXF-Ebenen (Contour.layer wird gelesen und nur durchgereicht) und SVG-Linienfarben werden den vier Farbgruppen A–D zugeordnet, damit Schnitt, Gravur und Bohrung aus der Datei kommen; heute wertet svg.ts weder Farbe noch Ebene aus. Einordnung: Nur wenn Kunden Dateien mit Ebenen liefern (unbekannt); in den Entwürfen fehlte der Punkt, aus der Lückenprüfung ergänzt. (Bereich: Datei und Austausch; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-time',
    'Fräszeit je Teil und Gesamtzeit im CAM',
    'Neben „G-Code erzeugen“ stehen die geschätzte Zeit für alles und je Teil und die Zahl der Werkzeugwechsel; je Teil braucht es benannte Schnitte im Programm (ein Kommentar vor jedem Schnitt, ändert alle Golden-Dateien) oder die Plätze der Schnitte. Einordnung: Nützlich für Angebote, aber die Gesamtzeit gibt es für das geladene Programm schon; je Teil kostet eine Änderung des Programmtexts. (Bereich: Prüfen und Simulieren; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-isolate',
    'Gruppe betreten: eine Kontur einer Datei allein',
    'Eine Importdatei ist eine Gruppe, die Leiste ändert alle ihre Konturen; einzelne gehen erst nach „Gruppierung aufheben“. Mit „Gruppe betreten“ wird der Rest gedämpft und gesperrt, eine Kontur ist allein wählbar, ein Weg zurück steht im Kopf. Einordnung: Heute geht Aufheben und wieder Gruppieren; „betreten“ ist eine Bequemlichkeit mit eigenem Einstieg, die nur bei Kundendateien mit vielen Konturen zählt. (Bereich: Organisieren; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-guides',
    'Hilfslinien und Lineale, nicht gefräst, fangbar',
    'Hilfslinien bleiben stehen, fangen Teile ein (etwa „Mitte der Platte“) und werden mitgespeichert, angelegt per Zahl „X = 200“ oder aus einem Lineal; alternativ Hilfsgeometrie als Teil mit „Nicht fräsen“ (gestrichelt), das auch eine ältere App nur nicht fräst. Lineale tragen Zahlen am Bildrand. Einordnung: Punktfang (Rang 1) und einstellbares Raster decken das meiste; Hilfslinien erst, wenn der Bediener danach fragt. (Bereich: Fangen und Hilfen; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-contextmenu',
    'Kontextmenü: Langtipp oder Rechtsklick auf ein Teil',
    'Ein Menü am Finger mit den Befehlen, die es schon gibt (Duplizieren, Kopieren, Löschen, Gruppieren, Ausrichten, gleiche Art wählen), spart den Weg in die Karte. Am Tisch sind weder der rechte Mausknopf noch das lange Tippen belegt; es braucht eine Langtipp-Erkennung in der Gestenschicht. Einordnung: Bedienentscheidung statt Funktion: kollidiert mit Ziehen, Rahmen und zwei Fingern – erst Layoutvarianten zeigen, auch die Platzierung am 800×600-Schirm. (Bereich: Bedienung; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-spline',
    'Kurve durch Punkte zeichnen (Spline mit Fit-Punkten)',
    'Tippen setzt Punkte, die Kurve läuft glatt durch sie hindurch (offen oder geschlossen); die Punkte bleiben als Zahlen im Teil und sind verschiebbar. Die Kurve wird beim Anlegen in Sehnen bis 0,01 mm zerlegt, was auf dem Tisch steht ist, was geschnitten wird. Einordnung: Freie Schildumrisse kommen oft als SVG aus Inkscape (Vermutung); erst wenn Linienzug und Knoten im Gebrauch zeigen, dass Kurven fehlen. (Bereich: Zeichnen; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-dimchips',
    'Maße am Teil: Zahl antippen, Abstand zweier Punkte setzen',
    'Marken für Breite und Höhe am gewählten Teil, die ein Tipp in den Zahlenblock bringt; dazu ein Messergebnis (Abstand, ΔX, ΔY), dessen Zahl überschrieben werden kann, sodass das gewählte Teil rückt, bis das Maß stimmt – eine einmalige Aktion, nichts bleibt als Beziehung stehen. Einordnung: Bedienvariante zur beschlossenen festen Leiste – erst Layoutvarianten zeigen; Rang 3 deckt „genau 12,5 mm“ schon ab. (Bereich: Maße und Zwangsbedingungen; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-trim',
    'Schnittpunkte: Trimmen, Verlängern, Brechen',
    'Tipp auf ein Linienstück schneidet es bis zur nächsten Kreuzung ab, Ziehen am Ende verlängert bis zur nächsten Linie, „Brechen“ teilt eine Kontur an einem Punkt; dieselbe Schnittrechnung meldet Selbstüberschneidung und könnte später Schnittpunkt-, Lot- und Tangentenfang beim Zeichnen tragen. In packages/cam gibt es keine Strecke-Strecke-Schnittrechnung (gelesen: nur die Polygon-Clipper in offset.ts). Einordnung: Die teuerste Geometrie des Katalogs, und Boolesche Operationen, Versatz und Knoten decken wohl das meiste ab, was ein Bediener mit Trimmen täte (Vermutung); erst bauen, wenn Linienarbeit es zeigt. (Bereich: Ändern; Größe XL, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-lock',
    'Teile sperren, auch die ganze Zeichnung',
    'Ein Schloss je Zeile hält ein Teil, das nicht mehr verschoben, gedreht oder gelöscht werden soll (Platte, Bezugsrahmen, fertiges Bohrbild); „Alles sperren“ schützt vor versehentlicher Berührung am Maschinen-Schirm. Gesperrt heißt weiter gefräst und zum Ansehen antippbar. Einordnung: Weil nur ein gewähltes Teil bewegt wird (beschlossen), ist die Gefahr kleiner geworden; Schloss erst, wenn Verschieben am Maschinen-Schirm stört. (Bereich: Organisieren; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-names',
    'Teile und Zeichnung benennen, mit Notiz',
    'Jedes Teil bekommt einen eigenen Namen (heute aus der Form: „Rechteck 100 × 60 mm“, „Kontur n“), die Zeichnung einen Namen mit einer Notiz zu Kunde oder Material; der Name geht in Programmkopf und Dateiname. Einordnung: Der Wert wächst mit der Zahl der Teile und mit einer Liste der Zeichnungen; die Notiz wäre ein neuer optionaler Schlüssel (Version bliebe 1, Vorbild hidden). (Bereich: Organisieren; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-textedit',
    'Text direkt auf dem Tisch bearbeiten',
    'Doppeltipp auf einen Text öffnet ein Eingabefeld an Ort und Stelle; Greifen, Drehen und Höhe ziehen auf dem Tisch. Heute stehen Worte, Schrift und Höhe nur im Feld der Karte. Einordnung: Bedienvariante des Textfelds – erst Layoutvarianten zeigen; die Karte reicht bis dahin. (Bereich: Zeichnen; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-outlinefont',
    'Umrissschriften (TTF/OTF) als Flächen',
    'TTF/OTF-Dateien als Schrift: die Buchstaben als Flächen, die als Tasche oder Außenkontur gefräst werden, auch für Kundenschriften. Heute kennt die Bibliothek nur vier Einlinienschriften (font.ts:216, :240). Einordnung: Nur wenn der Bediener Kundenschriften braucht; bis dahin gibt cad-stroke gefüllte Schrift aus den vorhandenen Schriften. (Bereich: Zeichnen; Größe XL, Wert 3 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-vbit',
    'V-Fräser: Fase und V-Carving',
    'Fase an der Oberkante mit V-Fräser (Breite eingeben, Tiefe gerechnet) und V-Carving für Schrift und Flächen, bei dem die Tiefe der Breite der Form folgt. Die Bibliothek kennt jeden Fräser nur als Zylinder seines Durchmessers (toolpath.ts:63-64), die 3D-Vorschau rechnet Kegel. Einordnung: Im Schilderbau üblich (Erinnerung), aber Strategie statt Zeichenbedienung und ohne Probe am Material nicht zu schätzen; erst Probe, dann Bauplan. (Bereich: Fräsbahnen; Größe XL, Wert 3 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-templates',
    'Vorlagen aus Teilen: Schild, Lochplatte',
    'Ein Tipp legt ein Schild an (Platte mit Eckenradius, Text mittig, Aufhängelöcher) oder eine Lochplatte nach Randabstand und Anzahl; zusammengesetzt aus vorhandenen Teilen und Ausrichten, ohne Vorlagen-Bibliothek; Maße und Wörter danach in den Feldern. Einordnung: Billig, sobald „Platte um die Auswahl“ steht; wiederkehrende Teile als Vorlage statt als Bibliothek. (Bereich: Zeichnen; Größe M, Wert 3 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-library',
    'Zeichnungen verwalten: Liste, Neu aus Kopie, Einfügen, Pi',
    'Zuletzt bearbeitete Zeichnungen stehen mit Name und Vorschau in einer Liste, „Als Kopie“ beginnt eine neue daraus; Teile aus einer Projektdatei oder über die System-Zwischenablage lassen sich einfügen, später auch über den Pi zum anderen Gerät. Heute liegt genau ein Projekt im Speicher (store/cam.ts:325). Einordnung: Baut auf dem Entwurf von Rang 2 auf und fängt „mehrere Zeichnungen“ ohne Reiter ab; erst wenn Wiederholaufträge das verlangen. (Bereich: Datei und Austausch; Größe L, Wert 3 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-print',
    'Ausdruck: Rüstblatt und Schablone 1:1',
    'Ein Rüstblatt mit Name, Rohteil, Werkzeugen in Programmreihenfolge, Zeit und dem Bild von oben; und die Zeichnung maßstäblich auf Papier, bei großen Teilen als A4-Kacheln mit Passkreuzen. Gedruckt wird heute nur das Markerblatt (TagSheet.tsx:122, print.css in Millimetern). Einordnung: Erst messen, ob ein Druck am iPad maßhaltig ist; das Rüstblatt allein wäre klein. (Bereich: Datei und Austausch; Größe L, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-params',
    'Benannte Maße (Variablen) mit Formeln',
    'Eine Tabelle „Breite = 400, Rand = 15, Materialstärke = 12“; Maßfelder nehmen die Namen in Ausdrücken, eine Änderung zeichnet alle betroffenen Teile neu. Heute sind Maße Zahlen je Skizzentyp (sketch.ts:17-60). Einordnung: Erst Rechnen im Feld (cad-calc) bauen und sehen, ob Namen fehlen; Verbindungen und Vorlagen mit Fragen hingen daran. (Bereich: Maße und Zwangsbedingungen; Größe XL, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-drillhelp',
    'Bohrungen: Fräser vorschlagen, ankörnen, vorbohren',
    'Wo ein Loch kleiner als der Fräser ist, nennt die Karte das passende Werkzeug der Liste und setzt es mit einem Tipp für das Teil; dazu ein Ankörnen oder Vorbohren vor dem Bohren oder am Einstieg einer Tasche. Heute steht dort ein roter Satz ohne Weg. Einordnung: Der Vorschlag ist die billige Hälfte, das Vorbohren die teure; beides ohne CAD-Gefühl. (Bereich: Fräsbahnen; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-stretch',
    'Dehnen und Neigen: Seitenverhältnis sperren, Neigen',
    'Ein Schloss neben Breite und Höhe: zu ändert ein Feld das andere, offen lassen sich auch Importe und Text getrennt dehnen; dazu Neigen für kursive Schrift. Heute skaliert nur eine einzelne eigene Skizze getrennt, alles andere nur gleichmäßig; die Matrix kann Scherung (transform.ts:7), ein Kreis verliert dabei aber die Kreiseigenschaft. Einordnung: Bedarf unbelegt; Griffe und Drehen setzen laut Inventar Drehung plus gleiche Skalierung voraus. (Bereich: Ändern; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-touchmodes',
    'Stiftbetrieb (Apple Pencil)',
    'Der Pencil zeichnet, Finger bewegen nur die Ansicht. Erst auf dem Gerät prüfen; der Stift kollidiert mit „Tipp wählt aus“. Einordnung: Forschung: ohne Gerät keine Pencil-Regel. (Bereich: Bedienung; Größe L, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-tidy',
    'Konturen aufräumen: vereinfachen, Kreise erkennen',
    'Punkte ausdünnen unter einer Abweichung (Vorschlag unter 0,02 mm) mit Punktzahl vorher und nachher; geschlossene Punktlisten, die auf einem Kreis liegen (SVG-Pfad aus Bögen, DXF-Polylinie mit Bulge), bekommen die Kreiseigenschaft und werden bohrbar; Laufrichtung umkehren. Einordnung: Nutzen unbelegt: ob viele kurze G1-Sehnen (toolpath.ts:646, :725) den Jackpot bremsen, ist nicht gemessen; erst messen, dann bauen. (Bereich: Ändern; Größe M, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-pockets',
    'Taschen: Zickzack, Boden, Restmaterial, Planfräsen',
    'Taschen und Flächen in parallelen Bahnen mit Überlappung (auch zum Planen der Opferplatte), der Boden mit eigener Zugabe zuletzt geglättet, Restmaterial mit kleinerem Fräser nachgefahren. Heute läuft jede Tasche in Ringen von der Wand nach innen, auf Wunsch (Wahl „Ausräumen“) als Spirale – gebaut in der Taschenstrategie, cam-path4 und cam-pocket4. Einordnung: Reine Fräsbahn-Strategie ohne CAD-Gefühl; erst wenn Taschen mit Ringen sichtbar schlecht aussehen. (Bereich: Fräsbahnen; Größe L, Wert 2 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-accel',
    'Tasten, „Nochmal“ und Eigenschaften übertragen',
    'Strg+G gruppiert, Strg+Umschalt+G löst auf, dazu Tasten fürs Spiegeln und Drehen um 90°; ein Knopf „Nochmal“ wendet den letzten Befehl auf die Auswahl an; „Eigenschaften übertragen“ nimmt Art, eigene Tiefe, Werkzeug, Farbe und Stege mit, nie Lage oder Maße. Einordnung: Wert 2, Bedarf nicht belegt; Farbgruppen und die Auswahlleiste decken „Eigenschaften übertragen“ weitgehend, am iPad ohne Tastatur ändern Tasten nichts. (Bereich: Bedienung; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-moreshapes',
    'Weitere Formen: Lochkreis, Bogen, Bogenlangloch',
    'Neue Skizzentypen mit Zahlenfeldern: Lochkreis (n Bohrungen auf einem Teilkreis, bleiben exakte Kreise), Bogen und Kreisausschnitt (Radius, Start- und Öffnungswinkel, offen wird er graviert), Bogenlangloch (gekrümmte Nut fester Breite). Importierte Bögen verlieren heute Mittelpunkt und Radius (Sehnen bis 0,01 mm). Einordnung: Wer die Kreisanordnung hat, braucht den Lochkreis kaum (Vermutung); ein Bündel statt drei Einzelbauten, wenn der Bediener Bögen verlangt. (Bereich: Zeichnen; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
]);
add('cad', '4 · Bewusst nein', [
  [
    'cad-relations',
    'Beziehungen halten: Zwänge, stehende Maße, Instanzen',
    'Ein Beziehungsmodell: Zwangsbedingungen (mittig, gleich, gehaltener Abstand), Maße, die als Objekte stehen bleiben, und Komponenten, deren Änderung auf alle Kopien wirkt. Heute haben Teile nur id, group und placement, Kopien sind unabhängig und Ausrichten ist einmalig. Einordnung: Nein: ein Löser mit 100 % Abdeckung ist ein eigenes Projekt (Shapr3D lizenziert dafür D-Cubed, Suchauszug), und ein Maß ohne Bindung zeigt nach der nächsten Änderung eine falsche Zahl; Formen mit Maßfeldern und Rang 3 und 4 decken den Bedarf. (Bereich: Maße und Zwangsbedingungen; Größe XL, Wert 3 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-cost',
    'Angebotszeile: Maschinenzeit mal Satz plus Material',
    'Aus Zeit, Stundensatz und Plattenanteil entsteht eine Zeile für das Angebot. Einordnung: Nein: Preise gehören in eine Tabelle und nicht in die Fräs-App, und eine ungemessene Zeitschätzung wird als Zusage gelesen. (Bereich: Prüfen und Simulieren; Größe S, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-arcmodel',
    'Bögen als echte Segmente (Modellwechsel der Kontur)',
    'Echte Bogen-Segmente brächten exakte Rundungen beim Verrunden und Versatz und G2/G3 statt vieler G1-Zeilen, kosten aber die ganze Bibliothek (Fräsbahn, Stege, Clipper nimmt nur Polygone). Einordnung: Nein: Contour ist eine Punktliste (geometry.ts:8-15), jede Funktion der Bibliothek nimmt Punktlisten, Sehnen bis 0,01 mm genügen bisher und ein Nutzen von G2/G3 ist nicht gemessen – wieder aufnehmen, wenn Dateigröße oder Fräsoberfläche leiden. (Bereich: Zeichnen; Größe XL, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-fits',
    'Einlegearbeit und Verbindungen (Zinken, Nut und Feder)',
    'Aus einer Form entstehen eine Tasche im Grundbrett und ein Einsatz mit Spiel; aus Materialdicke, Fräserdurchmesser und Zahl der Zinken beide Teile einer Verbindung passend zueinander. Einordnung: Nein: die Passung hängt von der Steifigkeit dieser Maschine und dem Fräser ab und ist nicht gemessen; zu knapp macht den Einsatz unbrauchbar – als Vorlage später mit Probe, nicht als Funktion. (Bereich: Zeichnen; Größe XL, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-park',
    'Programmende: Parkposition anfahren',
    'Am Programmende fährt der Fräser hoch und zur gespeicherten Parkposition, damit Teil und Spannmittel frei sind. Heute endet jedes CAM-Programm auf einem Z-Hub, M5 und M30; die Parkposition gibt es nur als Schnellaktion im Fahrenfeld. Einordnung: Nein: eine Fahrt in Maschinenkoordinaten (G53) berührt die Spannmittelprüfung, und es ist keine Zeichenfunktion; die Parkposition steht als Schnellaktion bereit. (Bereich: Fräsbahnen; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-commands-run',
    'Schnellsuche führt Zeichenbefehle aus',
    'Ein Treffer „Duplizieren“ oder „Alles auswählen“ wird gleich ausgeführt, wie die Befehlssuche in CAD. Heute führt die Suche nur hin und zeigt, sie klickt nie für den Bediener. Einordnung: Nein: hebt die Regel „die Suche klickt nie für den Bediener“ auf (CLAUDE.md), und ein Treffer neben „Löschen“ ist schnell ausgelöst – nur mit ausdrücklicher Zustimmung des Bedieners. (Bereich: Bedienung; Größe M, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-camhints',
    'Startklar-Hinweise schon im CAM nennen',
    'Was die Startklar-Liste später meldet (Spannmittel im Weg, Tiefe über dem Rohteil, Fahrweg außerhalb des Tisches) steht als kurze Zeile in der Karte „Ansehen und übergeben“. Einordnung: Nein: das CAM zeigt nach Beschluss nur sich selbst und die Statusleiste, und die Startklar-Liste in Fräsen → Prüfen soll der eine Ort bleiben; die Rohteilprüfungen von cad-stockchecks stehen schon am Tiefenfeld. (Bereich: Prüfen und Simulieren; Größe S, Wert 2 von 5, beides Schätzung)',
    'klein',
  ],
  [
    'cad-trochoid',
    'Trochoidales Schruppen',
    'Kreisende Bahn mit kleiner Eingriffsbreite statt Vollnut, für Hartholz, Kunststoff und Aluminium. Einordnung: Nein: ob es auf einer leichten Riemenmaschine gegenüber Ringen mit kleiner Zustellung etwas bringt, ist nicht gemessen, und das Programm würde aus G1-Sehnen groß; erst Messung an der Maschine. (Bereich: Fräsbahnen; Größe XL, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-tracephoto',
    'Umriss eines Reststücks aus dem Tischfoto',
    'Ein Reststück, eine Schablone oder eine Skizze auf dem Tisch wird im Foto erkannt und als Teil der Zeichnung übernommen. Einordnung: Nein: die Fotokarte ist im Maßstab nur bis auf eine Totzone von etwa 3 % korrigiert (bei 200 mm bis 6 mm); ein Reststück misst man mit Messen, statt es abzufotografieren. (Bereich: Datei und Austausch; Größe M, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-history',
    'Verlauf als Liste mit Namen und „Stand merken“',
    'Eine Liste („Gruppiert · 3 Teile“, „Verschachtelt“) mit Sprung zu einem Stand und „Stand merken“ für eine benannte Variante, die nicht aus den 100 Ständen herausfällt. Heute gibt es Rückgängig und Wiederholen mit 100 unbenannten Ständen (store/cam.ts:747). Einordnung: Nein: Rückgängig mit 100 Ständen und „Projekt speichern“ decken den Bedarf, und rund 30 Aufrufstellen von remember() müssten Namen in Deutsch und Englisch bekommen (laut Entwurf, nicht nachgezählt). (Bereich: Bedienung; Größe L, Wert 2 von 5, beides Schätzung)',
    'gross',
  ],
  [
    'cad-nestmore',
    'Verschachteln nach Umriss und auf mehrere Platten',
    'Teile nach ihrem Umriss ineinander schieben statt nach ihrem Kasten, und was nicht passt auf eine zweite Platte oder ein Reststück mit eigenem Programm legen. Heute packt die Bibliothek nur Rechtecke, höchstens mit 90°-Drehung. Einordnung: Nein: Umriss-Packung braucht einen Abstand, der die Fräserbahn mit Stegen einschließt, und mehrere Platten widersprechen dem Ein-Programm-Modell (Sperre, ahead, Wenden, Serie). (Bereich: Organisieren; Größe XL, Wert 2 von 5, beides Schätzung)',
    'forschung',
  ],
  [
    'cad-zbottom',
    'Z-Nullpunkt wahlweise an der Unterseite',
    'Z=0 liegt wahlweise auf der Unterseite des Rohteils statt auf der Oberfläche, damit schwankende Plattendicke die Tiefe von unten nicht ändert. Einordnung: Nein: Z0 gleich Oberfläche steckt in Antasten, Tiefenprüfung, Kamerahöhe und Serie, und ein Vorzeichenfehler fräst in den Tisch. (Bereich: Werkstück und Material; Größe L, Wert 1 von 5, beides Schätzung)',
    'forschung',
  ],
]);

// ───────────────────────── Stufe 1 des Umbaus: flüssig, 10 Hz, Raster (2026-12-01)
add('cam', 'Tempo und Flüssigkeit', [
  [
    'perf-run',
    'Fräsen mit laufendem Job bleibt flüssig',
    'Die Prüfung des Fahrwegs wird einmal je Programm, Nullpunkt und Fahrweg vorbereitet und von allen Stellen geteilt; ein Statusbericht rechnet nur noch die ersten Bewegungen neu. Gemessen (Chromium ohne GPU, 200 Teile, Job läuft): Tisch 3,0 → 59,6 Bilder/s; 3D allein 2,5 → 42–44, im fertigen Stand 31,6 gegen 60 im Leerlauf – dort ist es nicht auf dem Leerlauf-Wert (perf-3d). Auf einem echten iPad nicht gemessen.',
    'klein',
    { done: true },
  ],
  [
    'perf-cam',
    'CAM bei 200 Teilen: Eingaben bleiben flüssig',
    'Das Programm einer großen Zeichnung wird nach der Eingabe gebaut (jede Stelle, die es braucht, holt es vorher), Zeilen der Liste werden nicht neu gezeichnet, die Treffersuche merkt sich die Rahmen, Zahlenformate werden zwischengespeichert. Gemessen (ohne GPU): Schwenken 60 Bilder/s bei 200 und 400 Teilen (vorher 37 und 19), Antippen eines Teils 47 ms bis zum zweiten Bild, Ziehen 4 ms, Antippen einer Zeile 39 ms. Offen: das Programm selbst blockiert danach 0,5–0,7 s bei 200 Teilen (perf-prog).',
    'gross',
    { done: true },
  ],
  [
    'perf-draw',
    'Tisch zeichnen: feste Ebenen statt alles je Bild',
    'Umrisse, Stege und Fahrwege des Jobs liegen als Bild-Ebenen und werden nicht je Bild neu gezeichnet; die Pixel sind die der direkten Zeichnung (Tests vergleichen beide). Kostet Speicher (perf-mem).',
    'klein',
    { done: true },
  ],
  [
    'perf-prog',
    'Das Programm unter 100 ms bauen oder aus dem Eingabeweg nehmen',
    'Heute wird das Programm nur aus dem Eingabeereignis geschoben, nicht billiger gemacht: 0,5–0,7 s blockierter Hauptthread nach jeder Pause im Tippen bei 200 Teilen (`generate()` etwa 0,83 s bei 400 Teilen, davon `analyzeProgram` 0,59 s; ohne GPU gemessen, mit Verbindung mehr). Denkbar: in Scheiben oder in einem Worker, eine träge Zeitleiste, den ersten Fahrweg-Aufbau aufschieben. Auch das Anwenden eines großen Rasters hängt daran (200 Teile 1,2 s, 600 Teile 4,1 s bis zur letzten Zeile, ohne GPU).',
    'gross',
  ],
  [
    'perf-3d',
    '3D-Ansicht bei bewegter Maschine mit 10 Berichten je Sekunde',
    'Die 3D-Ansicht rechnet je Statusbericht; ohne GPU verarbeitet sie bei 200 Teilen 5 von 10 Berichten je Sekunde. Auf einer echten GPU nicht gemessen. Offen: ein billigerer Weg für das bewegte Werkzeug und der Upload der Fertig-Farbe (2,7 MB je Änderung bei 200 Teilen, gelesen, nicht gemessen).',
    'forschung',
  ],
  [
    'perf-jobtrack',
    'Job-Verfolgung: Ebene an der Blockgrenze und Suche der Position',
    'Die Job-Ebene braucht an jeder Blockgrenze etwa 190 ms zum Neuzeichnen bei 200 Teilen, und `JobTracker.locate` kostet 1,5 % (200 Teile) bis 2,8 % (400 Teile) der Zeit im Lauf. Denkbar: ein Raster-Index für die Suche, die Ebene in Stücken fortschreiben.',
    'klein',
  ],
  [
    'perf-mem',
    'Speicher der Zeichenflächen bei schwerer Zeichnung und schwerem Job',
    'Drei Randbilder (Formen, Stege, Job) kommen zur Hauptfläche und zur Live-Ebene hinzu: bei großer Zeichnung und großem Job etwa viermal so viele Pixel wie vorher (gelesen aus dem Code, geschätzt). Ob das auf dem iPad reicht, ist nicht gemessen.',
    'forschung',
  ],
  [
    'perf-glide',
    'Gleiten des Kreuzes: Kosten auf iPad und GPU messen',
    'Ohne GPU gemessen, ruhige CAM-Ansicht, Maschine fährt: Hauptthread +10 Punkte bei DPR 2,25 (12,5 → 23,2 %), +3 bei DPR 1 – überwiegend Zeichenfläche leeren und zusammensetzen, nicht Script (0,1 ms je Bild). Hebel, nicht gebaut: auf 30 Hz begrenzen, eine kleinere Live-Ebene, Bewegung unter einem Pixel überspringen.',
    'forschung',
  ],
]);
add('cam', 'Auswählen & Anordnen', [
  [
    'cam-arr10',
    'Raster: eine Funktion für jedes Grundelement, Vorschau beim Tippen',
    'Statt der Kachel „Lochraster“: Spalten × Reihen mit Abstand oder Rastermaß für jede Auswahl, die Kopien erscheinen beim Tippen als gestrichelte Schatten im Bild, „Anwenden“ ist ein Schritt Rückgängig, danach ist nichts ausgewählt. Höchstens 600 Teile (das Original zählt), höchstens 20 m in X oder Y; eine Anfrage darüber wird mit den Zahlen abgelehnt, ausgeblendete Teile allein sind nichts zum Kopieren. Gemessen (ohne GPU): je Tipp 29 ms Hauptthread bei 600 Kopien eines Teils mit 60 Ecken (56 ms bei DPR 2); Anwenden 200 Teile 1,2 s, 600 Teile 4,1 s (perf-prog). Alte Zeichnungen mit der Lochraster-Form werden weiter gelesen.',
    'gross',
    { done: true },
  ],
  [
    'cam-arr11',
    'Raster: Abstand in X und Y getrennt, Zählung nach Konturen, Raster im Projekt',
    'Der Abstand ist heute eine Zahl für beide Achsen; denkbar sind getrennte Werte, die Grenze von 600 nach Konturen statt Teilen zu zählen (eine Gruppe aus 5 Konturen stößt zuerst an die 2000 der Projektdatei), die Vorschau als Bild statt als Linien und das Raster als Objekt in der Projektdatei, das sich später ändern lässt.',
    'klein',
  ],
]);
add('bed', 'Abläufe', [
  [
    'bed-pos10',
    'Ist-Position: zehn Berichte je Sekunde, das Kreuz gleitet',
    'Die Steuerung wird 10 mal je Sekunde gefragt (eine benannte Konstante, alles Abgeleitete – Wartezeiten, Streifenabfrage, Schätzungen – folgt ihr); das Kreuz liegt auf einer eigenen Ebene und gleitet in einem Berichtsabstand (100 ms) linear auf den neuesten Bericht zu: nie darüber hinaus, nie vorausgerechnet, Verzögerung höchstens ein Abstand (bei 100 mm/s 10 mm). Folgen, Stillstand, Alarm, reduzierte Bewegung und Sprünge über 66,7 mm zeigen sofort. Gemessen im Simulator (50 mm/s): 6 Zwischenpositionen je Bericht, nie vor dem Bericht. Auf der echten Maschine nicht erprobt.',
    'klein',
    { done: true },
  ],
  [
    'bed-ovr',
    'Override 10–200 % wie die Steuerung',
    'Die App nimmt den Bereich der Steuerung (vorher 50–150 %): Knöpfe ±10 enden am Rand mit Begründung, 100 % bleibt ein Tipp. Mit echter FluidNC bei 10 und 200 % nicht erprobt; ob der Spindel-Override bis 200 % wirkt, hängt am Kappen durch FluidNC (nicht geprüft).',
    'klein',
    { done: true },
  ],
  [
    'bed-ovr2',
    'Override mit dem Finger auf ein Prozent genau',
    'Der Schieber hat im Seitenstreifen etwa 1,5 % je Pixel und mit dem Finger keinen Weg zu einem einzelnen Prozent; ±10 und 100 % gehen. Denkbar: Feinschritte ±1 hinter einer Falte oder ein Zahlenfeld.',
    'klein',
  ],
]);
add('pi', 'Pi und Betrieb', [
  [
    'pi-relay-rate',
    'Relay: Statusabfragen mehrerer Geräte bündeln',
    'Jedes Gerät fragt mit `?` zehnmal je Sekunde; das Relay reicht jede Abfrage nach oben und jeden Bericht an alle Geräte weiter, ohne zu bündeln: drei Geräte wären 30 Abfragen je Sekunde zur Jackpot und 30 Berichte je Sekunde an jedes Gerät. Gelesen, nicht gemessen; mit einem Gerät getestet (`statusRate`). Denkbar: höchstens eine Abfrage nach oben je 50 ms.',
    'klein',
  ],
]);

// ───────────────────────── Stufe 2 „Gesten“ des CAM-Umbaus
add('cam', 'Auswählen & Anordnen', [
  [
    'cam-sel16',
    'Auf dem Tisch ein einzelnes Teil mit dem Finger zur Auswahl hinzufügen',
    'Seit der Schalter „Mehrfachauswahl“ weg ist (Stufe 2 „Gesten“ des CAM-Umbaus), gibt es am Finger keinen Tipp, der ein Teil zur Auswahl hinzunimmt: ein Tipp wählt das Teil allein, ein Rahmen ersetzt die Auswahl. Zum Hinzufügen bleiben am Touchscreen die Häkchen der Liste, „Alles auswählen“ und „Auswahl umkehren“ (gelesen im Code, nichts Neues gebaut; Umschalt/Strg bleibt dem Rechner). Mit dem Betreiber zu klären, ob ein Weg auf dem Tisch gewollt ist; keiner ist entworfen oder erprobt.',
    'klein',
  ],
  [
    'cam-sel17',
    'Rahmen: Umriss der Treffer sofort nur bis 8000 Punkte',
    'Zahl und Gruppen der Treffer folgen dem Rahmen immer sofort; der Umriss der Treffer wird nur bis 8000 Umrisspunkte (etwa 150 Slots zu 52 Punkten) sofort gezeichnet, darüber erst, wenn der Rahmen 80 ms ruht. Die 8000 stammen aus einem Lauf ohne GPU (Chromium, 1138 × 712, DPR 2,25): die erste Fassung, alle Umrisse sofort und ohne Zwischenspeicher, kostete bei 600 Teilen 33 Bilder/s (Zeichnen 8 → 40 ms, etwa 5,3 ms je 100 Slots). Die Ruhe-Regel begrenzt nur das erste Erscheinen des Umrisses: ist er da, bleibt er, solange die Menge gleich bleibt, und jede weitere Bewegung des Rahmens malt ihn ganz neu (eine Prüfung auf dem Stand vor der Korrekturrunde, ein Lauf ohne GPU, 40 Ein-Pixel-Schritte nach der Ruhe: bei 600 Treffern Zeichnen im Median 35,4 ms statt 5,1 vor der Ruhe, 25 Bilder/s; bei 200 Treffern 16,4 ms statt 5,4, 48 Bilder/s). Denkbar: den Umriss beim nächsten Schritt wegwerfen oder als Bild zwischenspeichern; nicht gebaut. Eine GPU oder ein iPad könnten mehr oder weniger vertragen; dort nicht gemessen, DPR 1 auch nicht, und der Zeiger über einem Teil bei 600 gewählten Teilen wurde nicht gestoppt.',
    'forschung',
  ],
  [
    'cam-sel18',
    'Rahmen über eine Gruppe aus ausgeblendeten und sichtbaren Teilen zeigt die ganze Gruppe',
    'Trifft ein Rahmen ein sichtbares Teil einer Gruppe, die auch ausgeblendete Teile hat, zeichnet der Tisch den Umriss der ganzen Gruppe, die ausgeblendeten Teile eingeschlossen – wie die Auswahl selbst, die die Gruppe als Einheit nimmt. Der Umriss zeigt dann Teile, die der Bediener nicht sieht. Im Code so gebaut (hitsOutline über die Gruppe), am Bildschirm nicht angesehen; ob der Umriss nur die sichtbaren Teile zeigen soll, ist nicht entschieden.',
    'klein',
  ],
]);
add('cam', 'Komfort', [
  [
    'cam-view1',
    'Ansichtsknöpfe über dem Tisch: Hand, Vergrößern, Verkleinern, Einpassen',
    'Vier Symbolknöpfe über dem Tisch im CAM, ohne sichtbares Wort (der Name als Beschriftung und als Hinweis): Hand – ein Finger oder die Maus schiebt die Ansicht, ein Tipp wählt weiter aus –, Vergrößern und Verkleinern (je × 1,5 um die Mitte des Bildes, gleitend) und Einpassen (der Knopf aus dem Kopf der Bühne, der dort im CAM entfällt). Spalte rechts oben, Reihe rechts unten, wo das Bild höchstens 264 px hoch ist. Gemessen in Chromium ohne GPU auf einem privaten Build: Maschinenbildschirm bei „halb“ 774 × 185 px = Reihe, Tablet, Desktop und iPad hochkant = Spalte, jeder Knopf mindestens so groß wie --target; zwei Drücke auf + ergeben × 2,25. Nicht an einem echten iPad oder Maschinenbildschirm geprüft; die Ausnahme von „Icons immer mit Label“ hat der Betreiber nicht bestätigt (DESIGN.md §7). Der Name als Hinweis war in Stufe 2 ein title: sichtbar nur beim Hovern am Rechner, ein langes Drücken zeigte nichts, am Touchscreen nannte nichts die Knöpfe sichtbar – das verletzte auch DESIGN.md §8 „Keine Information nur per Hover“ (cam-view4; seit der Nachbesserung der Stufe 3.2 am Ende dieses Eintrags nicht mehr). Die Schnellsuche kennt Hand und Vergrößern (camHand, camZoom; Verkleinern hat keinen eigenen Eintrag, Einpassen ist `fit`): im Test der Tabelle geprüft, im Browser nicht nachgesehen. Stand 2.12.2026 (Stufe 3.2): die Knöpfe sind 44 px (das CAM-Chrom); die Reihe unten rechts gilt dort für Bilder bis 264 px Höhe – einen Maschinenbildschirm gibt es nicht mehr (Entscheidung 11), e2e/viewcluster.spec.ts hat dafür einen Fall bei 1138 × 500. Nach der unabhängigen Prüfung der Stufe 3.2 (2.12.2026, Nachbesserung durch die Lane F1): die vier Knöpfe sind `SymbolButton`s – ein langes Drücken (500 ms) zeigt ihren Namen neben dem Knopf und löst nichts aus (Zoom, Einpassen und die Hand bleiben, wie sie waren); gehalten von test/camLongPress.test.tsx (jsdom, alle vier) und, im Browser, von e2e/camchrome.spec.ts mit der Maus am Knopf „Einpassen“ (der Maßstab bleibt); mit dem Finger ist im Browser nur die obere Leiste und der Streifen geprüft, kein Ansichtsknopf. Der title bleibt daneben; kein echtes iPad (cam-lm10).',
    'klein',
    { done: true },
  ],
  [
    'cam-view2',
    'Einpassen lässt Platz für die Ansichtsknöpfe',
    'Einpassen hält 32 px Rand an den Seiten, oben den Platz der Legende (64 px bei einer und zwei Zeilen, 88 bei drei; seit Stufe 3.1, vorher fest 64) und 32 px unten und kennt die Knöpfe nicht: der Streifen der Spalte ist 56 px breit (am Maschinenbildschirm 64 px), der der Reihe 64 px hoch. Eine Zeichnung, die an der Breite hängt, kann also mit den rechten 24–32 px unter der Spalte liegen, und am Maschinenbildschirm liegen die unteren 32 px des Randes unter der Reihe. Gemessen nur für eine Zeichnung von 130 × 110 mm: an vier Fenstergrößen deckt nichts etwas zu (sie endet 126–337 px vom rechten Rand). Denkbar: Einsätze für das Einpassen und den Kasten im Bild (tableBox), nur im CAM – die Entscheidungen nennen sie bei der festen Auswahlleiste. Stand 2.12.2026 (Stufe 3.2): Spalte, obere Leiste und Streifen sind angedockt (Zeilen eines Rasters) und verdecken das Bild nicht; offen ist allein die Spalte der Ansichtsknöpfe, die über dem Bild liegt und die Einpassen nicht kennt.',
    'klein',
  ],
  [
    'cam-view3',
    'Zoomknöpfe: Wiederholen beim Halten, geschlossen an der Grenze der Ansicht',
    'Plus und Minus zoomen mit einem Druck um × 1,5; beim Halten wiederholt sich nichts, und an der Grenze der Ansicht tut ein Druck nichts Sichtbares – der Knopf bleibt offen, weil das Steuerobjekt (viewControl) keine Grenzen meldet. Gemessen: 14 weitere Drücke bleiben bei 400 px/mm stehen, 30 Minus-Drücke bei 0,589 (die Hälfte des Maßstabs, der den Inhalt ohne Rand einpasst – nicht die Hälfte des Maßstabs von „Einpassen“, das 32/64/32 px Rand lässt). Denkbar: Wiederholen beim Halten und ein geschlossener Knopf mit Grund an der Grenze.',
    'klein',
  ],
  [
    'cam-view4',
    'Hand: Hinweiszeile, solange sie an ist',
    'Die Hand zeigt sich am Knopf (Rahmen und gefülltes Symbol, aria-pressed), am Zeiger der Maus (offene Hand, beim Ziehen geschlossen) und im title des Knopfes, der sagt, was sie tut. Am Touchscreen gibt es keinen Zeiger, und der title ist dort nicht zu sehen (nicht an einem iPad geprüft; zur Zeit der Stufe 2 zeigte ein langes Drücken ihn nicht, und DESIGN.md §8 verbietet Information nur per Hover): Rahmen und gefülltes Symbol waren das einzige Zeichen, dass ein Finger jetzt die Ansicht schiebt. Nicht gebaut: eine Zeile im Bild oder in der Karte, die es sagt, solange die Hand an ist (passt zur Hinweiszeile der Stufe 3). Gebaut in Stufe 3.2 (2.12.2026), soweit die Hinweiszeile es trägt: solange die Hand an ist und nichts Vorrangiges in der Zeile steht (Messen, Hinweise zu einer Datei, der Satz zum Programm auf dem Tisch, die zuletzt gebrauchte Funktion für 4 s), sagt die Zeile, was die Hand tut (stage.view.handHint). Die Namen der vier Ansichtsknöpfe zeigt seit der Nachbesserung nach der unabhängigen Prüfung der Stufe 3.2 ein langes Drücken (cam-view1, cam-lm9); der Satz der Hand, `stage.view.handHint`, steht weiter nur in der Hinweiszeile und im title des Knopfs.',
    'klein',
    { done: true },
  ],
]);
add('cam', 'Prüfen & Simulieren', [
  [
    'cam-sim5',
    'Ergebnislinie: die Kontur des fertigen Teils mit den Radien des Fräsers',
    'Gebaut in Stufe 3.1 des CAM-Umbaus (Betreiber, 1.12.2026): der Tisch zeigt im CAM zusätzlich zur gezeichneten Kontur (Sollmaß) eine eigene dünne Linie dessen, was der Fräser stehen lässt – nur dort, wo sie von der gezeichneten abweicht (beim Außenschnitt die Zahnfüße eines Zahnrads und jede Kerbe, in die der Fräser nicht passt; bei Bohrung und Tasche die Ecken; bei der Tasche die Inseln mit ihren Kerben), sonst läge sie doppelt auf der Linie. Phantomlinie (langer Strich, zwei Punkte, 1,5 px) in der Farbe der gezeichneten Linie, keine neue Farbe; das Wort in der Legende lautet „Fertige Kontur (Fräser Ø n mm)“, bei mehreren Fräsern „Fertige Kontur (Radius je Fräser)“, und es steht nur, wo eine solche Linie auf dem Bild ist (ein einfaches Rechteck außen hat keine). Gerechnet in `packages/cam/src/result.ts` aus denselben Schleifen, die `toolpaths` fährt (`sideLoops`, `pocketWall`, `islandsIn`, `spursOn`; `cut()` ruft sie mit auf, die Programme der Goldendateien blieben unverändert): außen schließen, innen und Tasche öffnen, mit den Spornen der Wahl „Ecken“ (Hundeknochen, T-Knochen), dem Fräser je Teil und bei zweiseitigen Teilen der Rückseite aus der gespiegelten Kontur, zurückgespiegelt auf den Tisch. Eine Abweichung unter 0,05 mm von der gezeichneten Linie gilt als „auf der Linie“ (das Rauschen der Offsets war höchstens 0,0307 mm gemessen, nachzulesen im Kommentar von `RESULT_ON_LINE` in `result.ts`; `resultNoise.test.ts` hält 0,025 und 0,04); eine Füllung wird darum erst ab etwa 0,06 mm Tiefe gezeigt. Die Linie kann über die gezeichnete Kontur hinausreichen (Hundeknochen 0,29 r, T-Knochen r); Fangen, Messen, Abstände, Rahmen und Einpassen bleiben am Sollmaß (`resultGuard.test.ts` liest die Quellen). Während ein Finger die Auswahl hält, wird nichts gerechnet; viele oder große Teile bekommen ihre Linie in Zeitscheiben nach der Änderung. Nicht modelliert und nicht gebaut: Haltestege (cam-sim9), die Breite einer Gravur (cam-sim7), V-, Kugel- und Fasenfräser, die keinen Strich und kein Wort bekommen (cam-sim8), der genaue Kreis einer Bohrung; auch kein Schalter (cam-sim6). Auf dem Foto eines Brettes liegt im dunklen Thema ein Rand in der Farbe des Tisches unter den hellen Linien (cam-ux40). Zahlen und was ungemessen ist: CLAUDE.md, „The line of the result“. Nicht an einem iPad, in Safari oder mit GPU gesehen; die Linie hat noch kein Bediener gelesen.',
    'gross',
    { want: true, done: true },
  ],
  [
    'cam-sim6',
    'Schalter „Ergebnislinie zeigen“',
    'Die Ergebnislinie (cam-sim5) ist an, sobald ein Teil eine hat; einen Schalter gibt es nicht (Entscheidung der Stufe 3.1: keiner, solange die Leiste „Anzeigen“ des Layouts M fehlt). Wer sie nicht sehen will, kann sie nicht abschalten; ihr Legendeneintrag folgt der Linie und ginge mit ihr. Denkbar: ein Schalter unter „Anzeigen“ in der Leiste unten (Layout M, Stufe 3 des CAM-Umbaus), je Gerät gemerkt wie die Hilfen beim Ziehen (`useUi.aids`). Nicht gebaut. Stand 2.12.2026 (Stufe 3.2): das Menü „Anzeigen“ im Streifen gibt es jetzt; es hat „Abstände zeigen“ und „Beschriftungen zeigen“, den Schalter für die Ergebnislinie nicht. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-sim7',
    'Ergebnislinie für eine Gravur: die Rille als Band',
    'Eine Gravur (Art „auf der Linie“) hat keine Ergebnislinie: die Bibliothek rechnet sie nur für geschlossene Konturen der Arten außen, innen und Tasche (`finishKey`). Die Rille ist so breit wie der Fräser (bei Ø 1 mm je 0,5 mm beiderseits der gezeichneten Linie); davon zeigt der Tisch nichts, und die Legende nennt dazu nichts. Denkbar: das Band als zwei Linien beiderseits der gezeichneten oder als Fläche, die Rundung am Ende einer offenen Linie eingeschlossen. Nicht gebaut, nichts davon gemessen.',
    'klein',
  ],
  [
    'cam-sim8',
    'Ergebnislinie für V-, Kugel- und Fasenfräser',
    'Für einen V-, Kugel- oder Fasenfräser (und einen Messtaster als Fräser eines Teils) zeigt der Tisch keine Ergebnislinie und die Legende kein Wort dafür: die Bibliothek kennt jeden Fräser als Zylinder seines Durchmessers (`flatCutter` in `lib/camResult.ts`, im Code gelesen und in `camResult.test.ts` gehalten). Was ein V-Fräser an einer Ecke stehen lässt, hängt von der Tiefe ab – eine Linie müsste mit der Tiefe wandern; wie sie aussehen soll, ist nicht entschieden (V-Schnitzen: cam-path7). Nicht gebaut, nichts davon gemessen.',
    'forschung',
  ],
  [
    'cam-sim9',
    'Haltestege in der Ergebnislinie',
    'Die Ergebnislinie zeigt das Teil so, wie es ist, wenn die Stege abgetrennt sind: an einem Steg bleibt Material über die Breite des Steges, und der Fräser hebt über Breite plus Durchmesser ab; die Linie sagt dort nichts, nur der Balken zeigt den Steg. (Das Aufmaß der Schlichtbahn gehört nicht dazu: die letzte Bahn läuft auf dem Radius, das fertige Teil kennt es nicht.) Die ältere Fassung von cam-sim5 verlangte, dass die Linie die Haltestege beachtet: nicht gebaut. Denkbar: die Linie am Steg unterbrechen oder den Steg im Wort der Karte nennen.',
    'klein',
  ],
  [
    'cam-sim10',
    'Ergebnislinie für ein Programm, das als Datei geöffnet wurde',
    'Die Ergebnislinie wird aus der Zeichnung gerechnet – aus denselben Fräsern, Arten und Ecken, die `generate()` liest –, nicht aus dem Programm, das auf dem Tisch liegt. Ein G-Code, der als Datei geöffnet wurde, hat daher keine Ergebnislinie (es gibt keine Zeichnung dazu), und solange die Zeichnung dem Programm voraus ist (`ahead`, etwa unter einem laufenden Auftrag), zeigt die Linie die Zeichnung (im Code gelesen, nicht ausprobiert). Denkbar: sie aus den Bewegungen des Programms nachrechnen, wie es eine Abtragssimulation täte (cam-sim1). Nicht gebaut.',
    'gross',
  ],
  [
    'cam-sim11',
    'Ergebnislinie: Zwischenspeicher im Rahmen der Quelle',
    'Die Linien werden je Kontur zwischengespeichert (`ResultCache`, an der Kontur des Teils in einer WeakMap); ein Teil, das verschoben, gedreht oder skaliert wird, hat neue Konturen, seine Linie wird neu gerechnet – während der Finger es hält gar nicht, erst beim Loslassen. Verschieben, Drehen und Spiegeln erhalten Längen, die Linie des bewegten Teils ist also die bewegte Linie des alten; ein Zwischenspeicher im Rahmen der Quelle (die Kontur vor der Platzierung und der Radius des Fräsers) könnte sie wiederfinden, ohne zu rechnen, und beim gleichmäßigen Skalieren mit dem Radius durch den Faktor; beim ungleichmäßigen Skalieren gilt das nicht. Gedacht (aus der Geometrie, nicht an der App geprüft), nicht gebaut und nicht gemessen.',
    'forschung',
  ],
  [
    'cam-sim12',
    'Ergebnislinie: eine Kontur von 5000 Punkten mit Spitzen blockiert Sekunden',
    'Eine einzelne Kontur rechnet die Bibliothek in einem Stück, ohne Unterbrechung: bei kurzen Kanten (ein Kreis aus Strecken, ein nachgezeichnetes Bild) mit 5000 Punkten 0,24–0,4 s, bei einem Stern aus 5000 Punkten mit 2500 dünnen Spitzen 3,4 s mit einem Fräser von 3 mm und 6,1 s mit 8 mm (Node, eine Maschine, nur Rechnen; der Prüfer fand 3,1 und 6,2 s). Davon ist der Offset der Schleifen, den das Programm genauso macht, 2,8 und 5,7 s: die Linie ist nie der langsame Teil einer solchen Änderung, aber der Hauptthread ist im Zeitgeber so blockiert wie im Programm. Die Zeitscheibe von 8 ms kann ein Stück nicht abbrechen; `RESULT_INLINE_POINTS` (150) hält große Teile nur aus dem Zeichnen der Änderung heraus, nicht vom Hauptthread. Die Grenze `RESULT_MAX_POINTS` zählt Punkte, nicht Arbeit; die Grenzen für große Fräser (`RESULT_MAX_WORK`, `RESULT_MAX_WALKED`) sind in Node gemessen, nicht im Browser. Denkbar: die Rechnung in einen Worker oder in Scheiben des Offsets. Nicht gebaut.',
    'forschung',
  ],
  [
    'cam-sim13',
    'Ergebnislinie: die Auswahl bei 600 schweren Teilen',
    'Bei 600 Zahnrädern, außen geschnitten, kostet ein Tipp auf eine Zeile der Liste mit der Ergebnislinie mehr als ohne sie, und die beiden Messungen widersprechen sich im längsten Block. Umsetzer (Desktop, im Demo, Chromium ohne GPU, 5 Tipps × 2 Läufe, längster Block / Gesamtzeit): mit Linie 123 / 223 ms, ganz ohne 133 / 153 ms – danach trug die Linie nichts zum längsten Block bei. Unabhängiger Nachlauf (Desktop, 5 Tipps × 2 Läufe abwechselnd), ohne Foto: mit Linie 183 ms und 288–297 ms, ohne 115 ms und 187–200 ms, also etwa +65 ms längster Block und +95 ms insgesamt; mit dem Foto des Demos (Rand an) 153–173 / 257–311 ms gegen 101–144 / 159–208 ms. Der Rand auf dem Foto (dunkles Thema) kostete im Lauf des Umsetzers zusätzlich etwa +35 ms längster Block und +66 ms insgesamt (158 / 289 ms). Ein Wechsel der Auswahl zeichnet beide Bitmaps des Restes neu, die Linie ist rund 65 000 Punkte davon. Nicht weiter gesenkt; eine GPU und ein iPad nicht gemessen.',
    'forschung',
  ],
]);
add('cam', 'Komfort', [
  [
    'cam-ux32',
    'Legende des Tisches in der CAM: Zeichnung und Auswahl',
    'Gebaut in Stufe 3.1 (Betreiber, 1.12.2026, nach dem Zahnrad mit dem Fräser T1): die Legende am Tisch (`StageLegend`, was sie nennt: `lib/legend.ts`) nennt im CAM, sobald ein Teil zu sehen ist, die gezeichnete Linie („Zeichnung“) und die Auswahl („ausgewählt“, violett), auch ohne Programm; dazu nur, wo es sie gibt: ausgeblendete Teile (gepunktet), die Rückseite (gestrichelt, in der Farbe der Gruppe, wenn alle Rückteile dieselbe haben), die Farbgruppen (ein Eintrag, je Farbe Muster und Buchstabe) und die Fertige Kontur (cam-sim5). „ausgewählt“ steht, sobald ein Teil zu sehen ist, nicht erst bei einer Auswahl: ein Tipp ändert keinen Eintrag, damit der Doppeltipp vor und nach dem ersten Tipp dasselbe einpasst (gewollt). Mit einem Programm folgen Eilgang, über Z0 und im Material; „gefahren“ und „aktuell“ im CAM nur, solange der Fortschritt eines Auftrags auf dem Bild ist (sonst malt nichts diese Farben). Job, Einrichten und Fräsen behalten ihre Legende: auf einer privaten Fassung gleiche Einträge, Texte und Zeilen wie vor der Stufe, nur die Schrift ist 14 statt 13 px (DESIGN.md §7; Breite am Desktop 540 → 567 px, am Tablet 480 → 480). Das Muster ist die Linienart der Zeichnung, nie nur die Farbe; Muster dünner Linien sind 2 px hoch, Auswahl und Fräsbahn 3 px; die Farben von Zeichnung, Auswahl, ausgeblendet und der vier Farbgruppen haben ≥ 4,5:1 auf Karte und Tischgrund (`theme.test.ts`; die fünf Farben der Fräsbahn hält der Test nicht, `--stage-rapid` ist mit Absicht ein helles Grau). Das Kästchen nimmt keinen Zeiger: ein Satz im `title` war für niemanden zu erreichen und ist weg, das Wort sagt alles. Der Platz oben, den das Einpassen für den Kasten frei hält: 64 px bei einer und bei zwei Zeilen wie immer, bei drei der Kasten selbst (88 px); eine Ansicht, die der Bediener nicht bewegt hat, wird nach einer Änderung neu eingepasst, wenn ein Teil unter den Kasten reicht (cam-ux39). Gemessen auf einer privaten Fassung (Chromium ohne GPU), Kasten Breite × Höhe und Anteil am Bild: Tablet 1138 (Bild 716 × 504) – ein Teil mit Programm 1 Zeile 601 × 29 (4,8 %), ein Zahnrad mit Fertiger Kontur 2 Zeilen 636 × 52 (9,2 %), alles zugleich 3 Zeilen 636 × 75 (13,2 %); Desktop 1280 (822 × 505) – 4,2 % / 9,3 % / 9,3 % (alles zugleich: 2 Zeilen 742 × 52); iPad hochkant mit Zahnrad und allem zugleich 2 Zeilen, 706 × 52 (Projekt tablet) und 714 × 52 (Projekt desktop), der Alltagszustand dort nicht gemessen. Vor der Stufe waren es am Tablet 532 × 28 (4,1 %, aus einem Bericht, nicht nachgemessen). Nicht gebaut: die übrigen Linien des Tisches (cam-ux33), die Legende in „Anzeigen“ (die Komponente kann schon als Liste ohne Kasten, aber es gibt keinen Ort dafür), die drei Zeilen am Tablet (cam-ux36). Stand 2.12.2026 (Stufe 3.2): das Menü „Anzeigen“ gibt es jetzt; die Legende steht nicht darin (cam-lm4), und ein offenes Fenster kann sie verdecken (cam-lm6).',
    'klein',
    { want: true, done: true },
  ],
  [
    'cam-ux33',
    'Legende: die übrigen Linien des Tisches benennen',
    'Die Legende der Stufe 3.1 benennt die Linie der Zeichnung, die Auswahl, ausgeblendete Teile, die Rückseite, die Farbgruppen und die Fertige Kontur. Unbenannt bleibt, was `drawTable` sonst strichelt oder zieht (im Code gelesen, nicht am Bildschirm abgezählt, und nicht alles davon steht an jedem Ort): die Haltestege, die Wendelinie, die Passmarken einer Zweiseitenarbeit, das Rohteil, der Arbeitsbereich, die Abschnitte, die Geister eines Rasters, die Fanglinien, die Abstandsmaße, die Messlinie, der Rahmen und die Griffe des gewählten Teils. Zwei sehen aus wie benannte: die Haltestege sind im dunklen Thema genau #9aa0a6, die Farbe des Legendenmusters „über Z0“ (`--stage-air`), im hellen `--stage-muted`; die Wendelinie ist ein weißer Strich-Punkt in der Textfarbe, aus der Familie der Phantomlinie der Fertigen Kontur (am Pixel gemessen vom Prüfer). Vorschlag: Einträge „Haltesteg“, „Wendelinie“ und „Passmarke“ mit eigenen Mustern, oder den Stegen eine Farbe, die kein Fräsbahn-Muster trägt. Nicht gebaut. Stufe 4 (2.12.2026): die Nullpunkt-Marke (zwei graue Pfeile mit den Buchstaben X und Y, ein Wort daneben) steht ebenfalls nicht in der Legende – sie nennt sich selbst am Bild, ein Eintrag wäre doppelt (`e2e/zeromark.spec.ts` hält, dass die Legende das Wort „Nullpunkt“ nicht trägt – von Lane A geschrieben und laut dem Kopfkommentar der Spec danach von der e2e-Lane der Nachbesserung auf tablet und desktop gelaufen; von der Doku-Lane nicht gelaufen, im Browser nicht gesehen). Sie löst diesen Eintrag nicht.',
    'klein',
  ],
  [
    'cam-ux34',
    'Die Griffe des gewählten Teils decken Ecken der Ergebnislinie',
    'Die Griffe des gewählten Teils (10 px mit 2 px Rand) liegen mit Absicht über allem (`drawHandles` zuletzt) und decken die Mitte der Eckbögen der Ergebnislinie, wo ein Bogen klein auf dem Bild ist. Gemessen vom Prüfer auf einer privaten Fassung (Desktop, Chromium, Fräser 6 mm, Innenschnitt eines Rechtecks): 40 × 30 mm bei 12,5 px/mm 0 % verdeckt; 120 × 80 mm bei 4,7 px/mm 22 % je Bogen beim Einpassen, 0 % nach einem Druck auf +; 300 × 200 mm bei 1,88 px/mm 100 % beim Einpassen (62 % nach einem Schritt, 29 % nach zweien, 3 % nach dreien). Wer ein Teil in einer großen Zeichnung wählt, um seine Radien zu sehen, sieht sie erst nach dem Hineinzoomen. Nicht gebaut; denkbar: die Linie über die Griffe zeichnen oder Griffe auf einem Stück der Linie ausblenden.',
    'klein',
  ],
  [
    'cam-ux35',
    'Kurze Stücke der Ergebnislinie verlieren das Muster',
    'Jedes Stück der Ergebnislinie fängt sein Muster neu an (ein `moveTo` je Stück; Phantomlinie: 10 px Strich, dann Punkte): ein Stück unter etwa 14,5 px ist ein einziger Strich. Beim Zahnrad mit dem Fräser 3 mm sind es 32 Stücke von je 1,93–1,97 mm (62,2 mm zusammen), am Tablet beim Einpassen bei etwa 5,5 px/mm also etwa 11 px: ein ungebrochener Splitter am Zahnfuß, kein Strich-Punkt-Bogen; bei 8 px/mm zeigen sich Strich und erster Punkt, bei 12 px/mm das ganze Muster; mit einem Fräser von 6 mm (3,76 mm je Stück) Strich und ein bis zwei Punkte. Das Muster der Legende passt dort zu nichts auf dem Bild. Gemessen vom Prüfer an den echten Stücken der Bibliothek, gezeichnet in einem eigenen Canvas mit derselben Strichelung, nicht in der gebauten App; die Aufnahmen der App (dunkles Thema) zeigen weiße Splitter. Nicht gebaut; denkbar: das Muster mit dem Stück skalieren oder Stücke unter etwa 12 px als durchgezogene Linie von 2 px.',
    'klein',
  ],
  [
    'cam-ux36',
    'Legende am Tablet: drei Zeilen, das Rastermaß allein in einer Zeile',
    'Am Tablet (Bild 716 px breit) hat die Legende mit allem zugleich an – ein Zahnrad mit Fertiger Kontur, Farbgruppen, ein ausgeblendetes Teil, die Rückseite – drei Zeilen: Kasten 636 × 75 px = 13,2 % des Bildes (private Fassung, Chromium ohne GPU); am Desktop und am hochkanten iPad sind es zwei Zeilen (9,3 %). Das Rastermaß steht am Desktop allein in der zweiten Zeile. Das Rastermaß unten im Bild zu zeigen hieße, seine Zeile aus dem Kasten zu nehmen, in dem der Tisch sie beschreibt (`gridRef`; die Zeile bleibt in jedem Zustand dieselbe). Denkbar: das Rastermaß unten, oder die Legende in „Anzeigen“ (cam-ux32). Nicht gebaut. Stand 2.12.2026 (Stufe 3.2): das Bild ist am Tablet 1060 px breit statt 716; die Legende hat dort bei einem gewählten Rechteck eine Zeile (601 × 29 px, gemessen), bei einem Zahnrad mit Fertiger Kontur und einer Platte eine Zeile (38 px nach dem Kommentar von e2e/legend.spec.ts), mit Zahnrad, drei Platten und vier Farbgruppen am Desktop eine, am Tablet und hochkant zwei und drei Zeilen erst hochkant mit allem zugleich (Kommentare und Annotationen von e2e/legend.spec.ts, nicht von mir neu gemessen).',
    'klein',
  ],
  [
    'cam-ux37',
    'Die Achsenbeschriftung „100“ liegt halb unter dem Kasten der Legende',
    'Die Beschriftung der 100-mm-Linie des Rasters (`drawScale` in `render/draw.ts`) liegt bei einem eingepassten Zahnrad (4,07 px/mm) bei etwa y = 57–59 px, also halb unter dem Kasten der zweizeiligen Legende (er reicht bis 60 px): in allen vier Aufnahmen des Zahnrads sieht man nur noch „1“; vor der Stufe lag sie frei (Bildschirmfotos privater Fassungen von Umsetzer und Prüfer, am Pixel nicht ausgemessen). Denkbar: `drawScale` lässt eine Beschriftung aus oder verschiebt sie, deren Kasten den der Legende trifft. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-ux38',
    'Die Muster der Legende sind den Linien nur nahe',
    'Das Bild zeichnet die gezeichnete Linie 1 px und die Fertige Kontur 1,5 px; das Muster in der Legende ist 2 px hoch (gemessen: Zeichnung 2, ausgewählt 3, Fertige Kontur 2, Fräsbahn 3). Das Muster der Phantomlinie hat dieselbe Folge Strich-Punkt-Punkt, aber in etwa zwei Dritteln der Größe, damit eine Periode in die 16 px passt. Ein Muster von 1 px wäre auf 16 px Breite am Rand des Lesbaren; nicht ausprobiert. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-ux39',
    'Einpassen nach einer Änderung: die Ansicht weicht dem Kasten der Legende',
    'Seit Stufe 3.1 bleibt eine Ansicht, die der Bediener nicht bewegt hat, nach einer Änderung nur dann, wenn kein Teil des Auftrags unter dem Kasten der Legende liegt (`inView` mit dem Kasten, `lib/viewFit.ts`); sonst wird neu eingepasst, wo der Stand vor der Stufe (`25e5f4e`) die Ansicht ließ. Eine Ansicht, die der Bediener bewegt hat (Hand, Zoom, Rad), bleibt, auch unter dem Kasten. Gemessen auf einer privaten Fassung: ein Zug von 50 px, der die Fräsbahn eines Teils unter den einzeiligen Kasten legt, passt beim Loslassen neu ein (Maßstab am Tablet 3,449 → 3,131, −9 %: Umsetzer und Prüfer; Oberkante des Teils von 36,4 auf 76,5 px: der Umsetzer; vorher blieb die Ansicht); am iPad (1180 × 820) nach dem Zeichnen von drei Platten 4,0116 → 4,3644 (= Einpassen): der Prüfer. Grund: nach oben gezeichnete Teile endeten am Tablet 10,6 und 54 px unter der Oberkante, unter dem zweizeiligen Kasten, der bis 60 px reicht (mit der Regel 71,2 und 70,3 px). Das ist ein sichtbarer Sprung gegenüber vorher und eine Entscheidung des Betreibers, die aussteht; zurückzunehmen mit einer Zeile (`legendClear()` in der Bedingung `steady` von `TableView` durch `null` ersetzen). Nicht getestet: eine Legende, die eine dritte Zeile bekommt, ohne dass das Programm neu gemacht wird (die erste Farbgruppe am Tablet) – bis zur nächsten Änderung nicht neu eingepasst; der Prüfer konnte es in einem Versuch (Zahnrad und Platte) nicht herstellen.',
    'klein',
  ],
  [
    'cam-ux40',
    'Ergebnislinie und Foto: im hellen Thema kein Rand',
    'Auf dem Foto eines Brettes bekommen die hellen Linien des dunklen Themas einen Rand in der Farbe des Tisches (`RIM`, 1,5 px, nur mit Foto), damit sie über dem Holz lesbar sind: die Linie gegen das Holz 1,03–1,05 : 1 vorher, danach (Umsetzer, Bildpunkte des Demo-Fotos, DPR 1) der Rand gegen helles Holz 8,9 : 1 und die Linie gegen den Rand 13,7 : 1, bei dunklerem Holz 6,4 : 1 und 4,7 : 1; der Prüfer am Tablet (DPR 2,25) 11,6 : 1 und 14,6 : 1. Das helle Thema hat keinen Rand, mit Absicht: ein heller Rand dünnte die dunkle Linie von 1 px bei einem Gerätepixel je px gegen mittleres Holz von 3,2 auf 2,2 : 1 aus. Dort bleibt die dunkle Linie über dem dunklen Loch des Brettes (Leuchtdichte 0,01) schwach. Nicht gemessen: DPR 2 für die endgültige Fassung mit 1,5 px und Fasen, Zoomen und Schieben bei sehr vielen Teilen mit Foto, das Foto eines anderen Brettes. Nicht gebaut.',
    'klein',
  ],
]);
add('cam', 'Umbau des CAM-Panels: nicht gebaut', [
  [
    'cam-ux31',
    'Der Schalter „Messen“ steht allein in einem Raster aus drei Spalten',
    'Seit die Schalter „Mehrfach“ und „Rahmen“ weg sind (Stufe 2 „Gesten“ des CAM-Umbaus), bleibt „Messen“ allein in .cam-modes, einem Raster aus drei Spalten: der Schalter hat ein Drittel der Zeile und seine alte Breite (gemessen 111–243 px je nach Breite des Panels). Nichts ist gebrochen, nur Platz verschenkt; die Zeile gehört zum Umbau des Layouts (Stufe 3) und ist dort neu zu denken. Erledigt mit Stufe 3.2 (2.12.2026): das Raster .cam-modes gibt es nicht mehr; „Messen“ ist ein Knopf der Werkzeugspalte.',
    'klein',
    { done: true },
  ],
]);
add('test', 'An der Maschine', [
  [
    'o12',
    'Mittlere Maustaste an einem Windows-Rechner erproben',
    'Die mittlere Maustaste schiebt auf dem Tisch die Ansicht (die Kamera benutzt dieselbe Gestenschicht, dort nicht erprobt); die App verhindert das Auto-Scrollen des Browsers mit preventDefault auf pointerdown und, für Engines, die es vom mousedown aus starten, auf mousedown (Chromium schickt nach einem abgebrochenen pointerdown kein mousedown mehr: dort ist die zweite Sicherung nur im Code und im jsdom-Test zu sehen). Geprüft ist nur, dass pointerdown es trägt (Chromium ohne Bildschirm unter Linux zeigt kein Auto-Scrollen – gesehen oder nicht gesehen ist es nirgends): an einem Windows-Rechner mit Chrome (Zeiger mit Auto-Scroll-Symbol), mit Firefox und mit Safari ist es nicht gesehen. Zum Prüfen: mittlere Taste auf dem Tisch drücken und ziehen – die Ansicht folgt, kein Rundum-Pfeil erscheint; ein Klick mit der mittleren Taste wählt nichts.',
    'aufgabe',
  ],
]);

// ───────────────────────── Stufe 3.2 des CAM-Umbaus: Layout M (2.12.2026) – was nicht gebaut ist oder offen blieb
add('cam', 'Layout M (Stufe 3.2): nicht gebaut oder offen', [
  [
    'cam-lm1',
    'Werkzeug „Auswählen“ in der Werkzeugspalte',
    'Der Entwurf des Layouts M zeigte in der Spalte ein Werkzeug „Auswählen“ (blau markiert). Nicht gebaut, mit Absicht (Stufe 3.2): ein Tipp wählt im CAM immer (Entscheidung 1), ein Werkzeug dafür wäre ein Modus ohne Wirkung; die Spalte hat sieben Knöpfe (Rechteck, Kreis, Langloch, Text, Datei, Weitere Formen, Messen). Offen für den Betreiber: will er einen Modus, in dem ein Zug auf dem Tisch nie einen Rahmen zieht? Das leisten heute die Hand bei den Ansichtsknöpfen und die Geräte-Einstellung „Ansicht schieben“. Nicht entworfen, nicht erprobt.',
    'klein',
  ],
  [
    'cam-lm2',
    'Nullpunkt-Chip im Streifen (Stufe 4)',
    'Der Entwurf zeigte im Streifen unten einen Chip „Nullpunkt (G54)“. Stufe 4 des CAM-Umbaus (2.12.2026) hat ihn nicht gebaut und das als Annahme (32) festgehalten, nicht als Beschluss des Bedieners: der Nullpunkt steht als beschriftete Marke auf dem Tisch, in der Positionsanzeige der Statusleiste („Position (Nullpunkt) G54“) und, wo es um die Teile geht, unter „Anzeigen“ → „Bezugspunkt der Zeichnung“. Offen bleibt, ob der Bediener den Chip trotzdem will – was er zeigen oder tun soll, steht in keinem Dokument; Kosten und Bedingungen in cam-zero3.',
    'gross',
  ],
  [
    'cam-lm3',
    'Formen durch Ziehen setzen: die Werkzeuge der Spalte',
    'Der Entwurf sagte zu den Formwerkzeugen „Fläche antippen oder ziehen“. Gebaut ist, wie die Kachel es tat: ein Tipp auf das Werkzeug legt die Form sofort, gewählt, in üblicher Größe auf den Tisch (addSketch); Größe und Lage folgen an den Griffen und in den Feldern, und die Hinweiszeile sagt „sofort auf dem Tisch“. Ein Zeichnen durch Ziehen wäre ein neuer Modus mit einem eigenen Platz in der Reihenfolge von pressTakes (lib/camPress.ts) und eigenen Regeln für Esc und für die Hand. Nicht gebaut, nicht entworfen; verwandt: cad-dragshape.',
    'klein',
  ],
  [
    'cam-lm4',
    'Die Legende als Liste im Menü „Anzeigen“',
    'Das Menü „Anzeigen“ im Streifen hat „Abstände zeigen“ und „Beschriftungen zeigen“. Die Legende des Tisches steht weiter auf dem Bild (Stufe 3.1); StageLegend kann als Liste ohne Kasten (variant="list"), aber nichts hängt sie ein. Denkbar: die Legende als Liste im Menü, dazu ein Schalter für die Legende und einer für die Ergebnislinie (cam-sim6). Dann läge sie nicht unter den Fenstern (cam-lm6), wäre aber nur auf Wunsch zu sehen, und die Rechnung des Einpassens für den Kasten (cam-ux39) wäre neu zu denken. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-lm5',
    'Mehrere DXF-Dateien auf einmal in ein Projekt, selbst angeordnet',
    'Der Knopf „Datei (DXF, SVG)“ nimmt eine Datei je Wahl (die Dateiwahl in CamTools liest files[0] und hat kein multiple); jede Datei kommt als eine Gruppe auf den Tisch, ohne Anordnung. Mehrere Dateien auf einmal in ein Projekt zu laden und sie nebeneinander zu legen, gibt es nicht. Verschachteln packt die Rechteckrahmen gewählter Teile auf ein eingegebenes Rohteil und ließe sich danach verwenden; der Job-Bereich nimmt mehrere G-Code-Dateien in die Liste „Zuletzt verwendet“, aber das sind Programme, keine Zeichnungen (verwandt: u7). Denkbar: die Dateiwahl mit multiple, jede Datei als Gruppe, danach Verschachteln. Nicht gebaut, nichts davon gemessen.',
    'gross',
  ],
  [
    'cam-lm6',
    'Ein offenes Fenster liegt über der Legende des Tisches',
    'Die Fenster Teile, Eigenschaften und Probleme sind undurchsichtig und liegen über Tisch und Legende (.cam-pic .float-window, Absicht der Umsetzung, vom Betreiber nicht entschieden). Gemessen auf einer privaten Fassung (Chromium ohne GPU, ein Rechteck gewählt, die Legende einzeilig, 601 px breit, von x = 73): am Tablet 1138 × 712 verdeckt das Eigenschaftenfenster (416 px, ab x = 641) 33 px ihres rechten Endes, Teile und Probleme (384 px, ab x = 673) 1 px; am Desktop 1280 × 720 nichts; hochkant 820 × 1180 (feiner Zeiger) liegen Teile und Probleme ab x = 355 und Eigenschaften ab x = 323 über der Legende, deren größter Teil dann verdeckt ist. Denkbar: die Fenster unter die Legende rücken, die Legende bei offenem Fenster auf die freie Seite setzen oder ins Menü „Anzeigen“ (cam-lm4). Nicht gebaut. Dass ein Fenster auch das Teil verdeckt, das gerade bearbeitet wird, steht in cam-lm13.',
    'klein',
  ],
  [
    'cam-lm7',
    'Die Werkzeugspalte scrollt nicht und läuft bei niedrigen Fenstern über',
    'Die Spalte ist 381 px hoch (sieben Knöpfe, gemessen) und scrollt nicht und faltet nichts weg: bei 1138 × 500 ist die Zelle des Rasters 358 px hoch, die Spalte ragt bis 510 gegen 487 (eine einmalige Messung beim Schreiben von e2e/camchrome.spec.ts, in keiner Spec; e2e/viewcluster.spec.ts fährt dieses Fenster nur für die Ansichtsknöpfe); unter etwa 520 px Fensterhöhe läuft sie über. Ohne den Maschinenbildschirm (Entscheidung 11) eine Grenze, kein Fehler. Denkbar: die Spalte scrollt, oder „Datei“ und „Messen“ rücken bei Enge in das Flyout. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-lm8',
    '„Beschriftungen zeigen“ wirkt nur an der Werkzeugspalte und den Reihen des Fensters – und kostet am Tablet unter 55 % Bild',
    'Der Schalter wirkt nur in der Werkzeugspalte und in den Reihen des Eigenschaftenfensters (useUi.labels setzt nur in CamTools und PropFields ein Wort; CamStripAids und CamLabelsCard lesen es nur für den Haken des Schalters); die vier Ansichtsknöpfe, die Symbole der oberen Leiste und das Symbol-Stadium des Streifens bleiben ohne Wort. Der Satz des Schalters („Setzt jedem Symbolknopf im Zeichnen sein Wort daneben …“, camChrome.tools.labelsHint) und der Kommentar von CamLabelsCard.tsx („… und die Ansichtsknöpfe“) sagten mehr, als der Code tut; nach der unabhängigen Prüfung der Stufe 3.2 sind beide berichtigt (der Satz nennt jetzt Spalte und Fenster, sagt, dass die übrigen Symbolknöpfe ihr Symbol behalten, und dass ein langes Drücken den Namen auch ohne den Schalter zeigt – de und en, apps/control/src/i18n). Mit dem Schalter an ist die Spalte 168 statt 52 px breit, das freie Bild am Tablet 54,3 % (1138 × 712) statt 61,0 % und am Desktop 55,0 % (1280 × 720) statt 60,9 % – das Tablet unterschreitet die 55 %, die e2e/camchrome.spec.ts verlangt; die Spec läuft nur mit dem Schalter aus. Die Hinweiszeile ist dann 296 px breit statt 412 (Tablet, ein gewähltes Rechteck; vor der Nachbesserung – der Platz für die Zahl am Knopf „Probleme“ nimmt ihr seither 34 px, cam-lm15). Gemessen auf einer privaten Fassung, ein Lauf. Zu klären: ob der Schalter auch die Knöpfe der Leiste und des Streifens erreichen soll (sie haben keine Breite dafür: die Stufen der Leiste und des Streifens sind ohne Wörter gemessen) oder das lange Drücken genügt (cam-lm9).',
    'klein',
  ],
  [
    'cam-lm9',
    'Der Name eines Symbolknopfs ohne Hover: erledigt bis auf das Auge, das × der Teileliste und „Großbild“',
    'Stand bei der unabhängigen Prüfung der Stufe 3.2 (Fassung 65b1947): der Name der Symbolknöpfe der oberen Leiste (Zurück, „…“, Kopie, Löschen, Rückgängig, Wiederholen, das Zurücksetzen der Tiefe), der vier Ansichtsknöpfe, des Streifens (Fangen, Anzeigen, Probleme, Teile) und des ✕ der Fenster war nur Beschriftung und title, am Touchscreen also nirgends sichtbar; das lange Drücken (SymbolButton) und „Beschriftungen zeigen“ deckten sie nicht, und DESIGN.md §8 „Keine Information nur per Hover“ war dort verletzt. Nachbesserung (Lane F1, Fassung 9c33dd2, 2.12.2026): alle diese Knöpfe sind jetzt `SymbolButton`s – ein langes Drücken (500 ms) zeigt ihren Namen neben dem Knopf und löst nichts aus; die Streifenknöpfe auch in ihrer Wortform. Gehalten von test/camLongPress.test.tsx (jsdom: die vier Knöpfe der oberen Leiste, Kopie und Zurücksetzen, die vier des Streifens, das ✕ eines Fensters, die vier Ansichtsknöpfe) und im Browser von e2e/camchrome.spec.ts (Maus: „…“, Einpassen, Teile, „Auswahl löschen“, das ✕ des Fensters Teile; Finger über CDP: „…“ und Teile). Offen, weiter nur Beschriftung (und title beim Auge und bei „Großbild“, nicht beim ×) und damit am Touchscreen unsichtbar: das Auge jeder Zeile im Fenster Teile (`cam-eye`, ein `Button` mit aria-label und title), das × jeder Zeile (sein Zeichen steht da, der Name „Kontur n entfernen“ nicht – er ist nur der aria-label, nicht einmal ein title; CamRows.tsx) und „Großbild“ im Serienablauf (`stage-wide`). Der Satz des Schalters „Beschriftungen zeigen“ und der Kommentar von CamLabelsCard.tsx sagen, ein langes Drücken nenne jeden Symbolknopf der Zeichnung; für diese drei stimmt das nicht (in de und en gelesen, nicht geändert: der Quelltext war eingefroren). Nicht gesehen: ein langes Drücken am echten iPad, das ✕ und die Ansichtsknöpfe mit dem Finger im Browser, englische Namen. Die Ausnahme in §7 hat der Betreiber nicht bestätigt. Denkbar für den Rest: `SymbolButton` auch am Auge, am × und an „Großbild“. Nicht gebaut. Verwandt: cam-view1, cam-view4, cam-lm8.',
    'klein',
  ],
  [
    'cam-lm10',
    'Layout M an einem echten iPad durchspielen',
    'Alles an Stufe 3.2 ist in Chromium ohne GPU gemessen (Maus, und Berührung als Touch-Emulation über CDP). Am iPad (Safari) zu prüfen: das lange Drücken (500 ms) auf jedem Symbolknopf der Zeichnung (Werkzeugspalte, Reihen des Fensters, obere Leiste, Streifen, Ansichtsknöpfe, ✕ der Fenster; im Browser mit dem Finger nur „…“, Teile und die Spalte gesehen) – erscheint der Name, ohne dass iOS ein Menü oder eine Lupe zeigt (-webkit-touch-callout und contextmenu sind im Code gelesen, nicht gesehen); reichen 44 px mit dem Finger (es sind weniger als die 48 und 56 der übrigen App; die Apple-Richtlinien nennen 44); die Fenster über dem Bild mit dem Finger (kein Rahmen vom Kopf, die Auswahlliste des Systems im Fenster, der Zahlenblock über dem Eigenschaftenfenster); die obere Leiste und der Streifen hochkant (820 × 1180 hat die Leiste mit dem kurzen Wort „Tiefe“ statt des Tiefenwortes mit Einheit und Marke und den Streifen als Symbole); die Alarmzeile zwischen Bild und Streifen (bei 820 × 1180 in einer Wegwerfprobe, im Fenster des Projekts in e2e/camchrome.spec.ts gemessen; bei 600 px und auf Englisch nicht); die Spalte mit Beschriftungen; englische Texte und das helle Thema in diesen Breiten (die englischen liefen in keinem e2e-Fall dieser Stufe, das helle Thema nur in e2e/colors.spec.ts, die Farbmarke, und e2e/result.spec.ts, die Fertige Kontur – beide messen nichts von Spalte, Leiste, Streifen und Fenstern). Ersetzt für das Layout M den Teil „Maschinen-Bildschirm“ von cam-ux26 (den Bildschirm gibt es nicht).',
    'aufgabe',
  ],
  [
    'cam-lm11',
    'Eigenschaften: Fenster zu, offen oder als feste Spalte',
    'Das Layout M startet mit allen Fenstern zu (Annahme der Stufe 3.2); die Alternative aus dem Entwurf, die Eigenschaften dauerhaft als Spalte rechts (im Entwurf gerechnet 43 % freie Bildfläche am Tablet, die obere Leiste verlöre Fräser und Kopie an sie), und eine Voreinstellung „Eigenschaften offen“ sind nicht gebaut. Das Fenster merkt sich nicht über das Neuladen hinaus, ob es offen war (camDrawer liegt nur im Speicher, aus dem Code gelesen). Mit dem Betreiber nach seinem ersten Blick zu klären.',
    'klein',
  ],
  [
    'cam-lm12',
    'Die Hinweiszeile nennt einen Knopf beim Hovern und Fokussieren',
    'Die Hinweiszeile sagt, was eine Funktion tut, erst nachdem sie gebraucht wurde („Rechteck hinzugefügt. Griffe ändern die Größe.“, 4 s), und was ein Modus tut; Name und Wirkung eines Knopfs nennt sie nicht, wenn die Maus darüber steht oder der Fokus darauf liegt. Der Entwurf sah das vor (Vorrang 1: Hover, Fokus, langes Drücken; ein Satz je Knopf, etwa „Legt eine Kopie rechts neben das Gewählte“ – heute der title von „Kopie anlegen“). Nicht gebaut: es braucht einen Store für den Knopf unter dem Zeiger und für jeden Knopf einen Satz in beiden Sprachen. Seit der Nachbesserung nach der unabhängigen Prüfung (2.12.2026) kann die Zeile bis zu zwei Textzeilen in ihren 44 px und nennt auch, was im Weg steht (Art `attention`: ein Teil, das nicht gefräst wird, eine Gruppe aus Gravur und Fräsen, noch kein Programm – lib/camHint.ts); das ist kein Satz zu einem Knopf unter dem Zeiger. Verwandt: cam-lm9.',
    'klein',
  ],
]);

// ───────────────────────── Nach der unabhängigen Prüfung der Stufe 3.2 (2.12.2026): was die Prüfer fanden und die Nachbesserung nicht gebaut hat
add('cam', 'Layout M (Stufe 3.2): nicht gebaut oder offen', [
  [
    'cam-lm13',
    'Ein Fenster verdeckt das bearbeitete Teil, die Ansicht macht keinen Platz',
    'Die Fenster Teile, Eigenschaften und Probleme liegen undurchsichtig über dem Bild, und weder das Einpassen noch die Ansicht kennen sie (der Kasten des Bildes bleibt, wie er ist: gewollt und in e2e/camchrome.spec.ts gehalten); ein Fenster lässt sich weder verschieben noch in der Größe ändern (ui/float.tsx hat keinen Code dafür, ein Zug am Kopf bewegte es in der Prüfung um 0 px). Was dabei unter dem Fenster liegt, ist nicht beschlossen: cam-lm6 nennt nur die Legende. Gemessen von den Skeptikern der unabhängigen Prüfung der Stufe 3.2 an der Fassung 65b1947 (Chromium ohne GPU, feiner Zeiger, ein Lauf je Fall); nach der Nachbesserung nicht neu gemessen, am Ort und an der Größe der Fenster änderte sie nichts. 1280 × 720: das Eigenschaftenfenster (416 px) beginnt bei x 783 und deckt von einem eingepassten Rechteck 100 × 60 mm (x 481 bis 851) 68 px, 18 %, mit den rechten Griffen; das Fenster Teile (384 px) deckt 36 px der Breite, aber nur die oberen 49 px der Höhe. 1138 × 712: 138,5 von 369 px, 37,5 %. 820 × 1180: das Fenster ist 56 % der Bildbreite (416 von 742 px), das Rechteck (678 px breit, bis x 775) liegt zu 452 px darunter, ein Kreis (x 368 bis 504) ganz; frei bleibt ein Streifen von 258 px. Der Text: ein Tipp auf „Text“ öffnet das Eigenschaftenfenster von selbst (CamTools.tsx, setCamDrawer mit props), damit die Wörter dort stehen; das Einpassen füllt das Bild mit dem Beispieltext (51,2 mm), und das Fenster deckt von ihm 38 % bei 1280 (356 von 947 px), 44 % bei 1138 (426 von 945 px), bei 820 121 von 347 px und 23 % bei 1920 × 1080; nach dem Tippen von „Werkstatt“ 37 % bei 1280 und 42 % bei 1138. „Einpassen“ ändert daran nichts (es passt das ganze Bild ein, nicht den freien Teil). Behelf: das ✕ (ein Tipp, dann 0 %; „…“ deckt es wieder), die mittlere Maustaste im freien Streifen (bei 1280 gemessen); bei 820 reicht das Mausrad nicht (nach vier Rasten bleiben 34 % unter dem Fenster, am Zoomlimit). Versucht und verworfen: ein einmaliges Schwenken der Ansicht beim Öffnen, der Vorschlag der Prüfung – die Gegenprüfung rechnete es an den Zahlen durch: es hilft nur dem Rechteck bei 1280 und 1138; bei 820 bleiben 258 px frei für ein 678 px breites Teil, beim Text bei 1280 718 für 947 px; es bewegt die Ansicht ohne Geste und käme beim Schließen nicht zurück, und wächst der getippte Text über das Bild, passt das Einpassen wieder alles ein. Nicht gebaut, nicht erprobt. Denkbar: (a) ein rechter Rand beim Einpassen, solange ein Fenster offen ist, wie der Platz der Legende (render/draw.ts fitViewport, legendClear in steady von TableView; berührt außerdem tableBox und inViewSpot; Vorbehalt: jedes Öffnen und Schließen passte neu ein, die Entscheidung, das Bild nicht zu bewegen, und die Fälle arrange.spec:393 und measure.spec:226, die schon an einem geänderten Platz der Legende rot wurden; rund 25 Specs öffnen ein Fenster und lesen danach die Ansicht – nach der Lesart der Gegenprüfung, nicht gezählt); bei 820 hilft auch das nicht; (b) ein Fenster, das neben dem Bild andockt und es verkleinert (die Alternative „dauerhaft als Spalte“ aus cam-lm11, im Entwurf 43 % freies Bild am Tablet); (c) ein Fenster, das sich auf der Seite öffnet, die von der Auswahl abgewandt ist; (d) ein verschiebbares Fenster (Zugriff am Kopf, Grenzen, Berührung; der Fall in e2e/camchrome.spec.ts, der verlangt, dass ein Zug vom Kopf keinen Rahmen zieht, kehrte sich um). Offen für den Betreiber: wie wichtig es ihm ist, das Teil zu sehen, an dem er Zahlen tippt. Verwandt: cam-lm6, cam-lm11.',
    'gross',
  ],
  [
    'cam-lm14',
    'Das Eigenschaftenfenster ist bei drei gewählten Teilen noch etwa 2,6 Bildschirme hoch',
    'Die unabhängige Prüfung fand das Fenster 3 bis 4 Bildschirme hoch (Fassung 65b1947, 1280 × 720, Körper 395 px: ein Rechteck 828 px Inhalt, drei gewählte Teile 1490 px). Die Gegenprüfung bestätigte es nur teilweise: die 1490 px (3,8 Bildschirme) gelten mit eingeschalteten „Beschriftungen zeigen“, ab Werk aus sind es 1230 px (3,1); beim Rechteck 2,1 Bildschirme; gegenüber dem Panel von vor dem Layout M (Karte der Auswahl 879 px beim Rechteck, 1735 px bei drei Teilen, Fassung 02fe266) ist das Fenster kürzer; die Sätze zu Ausrichten, Verteilen und Verschachteln standen schon dort. Die Nachbesserung (Lane F3) machte die langen Sätze von Ausrichten, Verteilen und Verschachteln zu einzeiligen Notizen (cam-align-short, cam-spread-short, cam-nest-short) und legte die vollen Sätze in die Falte „Hinweise“ (cam-align-notes, zu, bis sie einmal geöffnet wird; useUi.depth.camAlignNotes). Inhaltshöhe bei 1280 × 720, Körper 395 px, von 65b1947 bis 9c33dd2, Messung der Lane F3 (Chromium ohne GPU, ein Lauf): Rechteck 828 → 828 px (mit Beschriftungen 932 → 932); Rechteck und Kreis gewählt 1284 → 1076 (1544 → 1388); drei Teile 1230 → 1022 (1490 → 1334); bei drei Teilen mit geöffneter Falte 1370 (+348). Bei drei Teilen sind 1022 von 395 px etwa 2,6 Bildschirme. Unverändert: die Reihen von Symbolknöpfen (Duplizieren, Löschen, Alles auswählen, Umkehren, Drehen und Spiegeln) stehen unter den Wertzeilen, nach einem Scroll; Reihenfolge, Raster und Verschachteln darunter. Denkbar: die Reihen direkt unter den Namen der Auswahl, über die Wertzeilen, oder in einem angehefteten Streifen; das Fenster bis zur vollen Höhe des Bildes strecken (es ist bei 1280 × 720 450 von 466 px hoch). Nicht gebaut. Von der Lane F3 gemessen, nicht von einem Prüfer.',
    'klein',
  ],
  [
    'cam-lm15',
    'Der Knopf „Probleme“ ist dauerhaft 34 px breiter (Platz für die Zahl)',
    'Die unabhängige Prüfung maß, dass beim Erscheinen der Zahl am Knopf „Probleme“ die Knöpfe des Streifens um etwa 40 px nach links rückten (Fassung 65b1947, Bildschirmfoto, keine Spec hielt es). Die Nachbesserung (Lane F1) hält den Platz der Zahl dauerhaft frei, ob sie da ist oder nicht (.cam-strip-count-slot in styles/camchrome.css: min-width 1,875 rem und 0,25 rem Rand, zusammen 34 px; eine zweite Ziffer nimmt 4 px mehr). Folge, nach dem Bericht der Lane F1: der Knopf ist bei jeder Breite 34 px breiter (in der Symbolform bei 820 80 statt 44 px), die Hinweiszeile 34 px schmaler. e2e/camchrome.spec.ts hält, dass x und Breite der fünf Knöpfe des Streifens vor und nach dem Erscheinen eines Problems gleich sind (0,5 px); mit min-width 0 wurde der Fall rot (22 px Verschiebung, Handmutation der Lane). Denkbar: ein Abzeichen an der Ecke des Knopfs statt eines Platzes in der Zeile (absolut gesetzt, nimmt keine Breite, deckt aber ein Stück des Symbols). Nicht gebaut; ob der leere Platz dem Betreiber gefällt, ist nicht gefragt.',
    'klein',
  ],
  [
    'cam-lm16',
    'Serienablauf: leeres Kopfband im Bild',
    'Im Serienablauf ist die obere Leiste mit display none verborgen (data-series an cam-card), die Zeile oben im Raster bleibt aber und hält nur den Knopf „Großbild“; das Bild beginnt darunter. Die Prüfung nannte es ein leeres Band von etwa 80 px (Bildschirmfoto, Fassung 65b1947, nicht nachgemessen; die obere Zeile des Rasters ist sonst 52 px) und stufte es als Kleinigkeit ein (series-stage-head-empty). Die Lane F1 hat es nicht behoben: die Zeile hält „Großbild“, die Ecke oben rechts im Bild gehört den Ansichtsknöpfen und links oben liegt die Legende, das Versetzen ist keine Änderung einer Zeile. Denkbar: „Großbild“ zu den Ansichtsknöpfen, oder die Zeile im Serienablauf weglassen. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-lm17',
    'Der Zahlenblock gibt einem Fenster dauerhaft Platz am Fuß (im gemessenen Fall etwa 115 px)',
    'Öffnet der Zahlenblock auf einem Feld, das nicht über ihn gehoben werden kann – ein Feld nahe am Fuß eines Fensters, das nicht weiter scrollen kann, als sein Inhalt reicht –, gibt NumpadLayer dem Fenster den fehlenden Platz als Innenabstand unten (padding-bottom am Körper des Fensters, NumpadLayer.tsx: nur wenn das Feld sonst nicht über den Block käme, so viel, wie dieses Feld braucht, einmal; er bleibt, solange das Fenster lebt, denn ihn beim Schließen des Blocks zu nehmen, schöbe den Inhalt unter dem Finger weg). Anlass: das Feld „Abstand der Teile (mm)“, damals das letzte des Eigenschaftenfensters, lag unter dem Block (Kommentar im Code: 887 px vom Anfang des Fensters, Oberkante des Blocks bei 824, das Fenster endete 175 px unterhalb davon, also hebbar 169 von den nötigen 284 px). Folge: ein Fenster, das einmal einen Block hatte, behält in dem gemessenen Fall etwa 115 px leeren Platz am Fuß (Bericht der Lane F3; ein Fall, keine allgemeine Zahl). Nach der Verkürzung der Hinweise trifft kein Feld des heutigen Layouts mehr darauf (die Lane probierte jedes Dezimalfeld des Reiters „Zeichnung“ mit offenem „Erweitert“ bei 1138 × 712 und 820 × 1180: alle in Ordnung); die Korrektur hält ein Fall mit einem Stil nur für den Test, der alles unter dem Feld wegnimmt (e2e/camwindow.spec.ts: ohne die Korrektur Feld y 577 gegen Oberkante des Blocks 356 bei 1138 × 712, 1045 gegen 824 bei 820 × 1180), nicht ein Feld, das ein Bediener heute trifft. Nicht an einem echten iPad (Safari). Denkbar: den Platz beim Schließen des Fensters wieder nehmen. Nicht gebaut.',
    'klein',
  ],
]);

// ───────────────────────── Wunsch des Bedieners vom 2.12.2026: Gruppen und mehrere gewählte Teile (gebaut in Stufe 3.3; was offen blieb: cam-grp4 bis cam-grp11)
add('cam', 'Gruppen und mehrere gewählte Teile (Wunsch des Bedieners vom 2.12.2026)', [
  [
    'cam-grp1',
    'Eine Karte für jede Auswahl: Fräser, Richtung, Seite, Relief für alle gewählten Teile zugleich',
    'Wunsch des Bedieners vom 2.12.2026 (seine Worte): „Wenn ich mehrere Objekte in CAM ausgewählt habe, z. B. eine Lochreihe, werden mir die ganzen einzelnen Karten dafür angezeigt; wenn ich jetzt den Fräser wechseln möchte, muss ich das für alle einzeln tun. Ich möchte so etwas zusammenfassen können, z. B. Elemente gruppieren und für alle gruppierten Elemente nur noch eine Karte anzeigen mit Einstellungen wie Frästparameter und Fräser. Das macht dann auch das Schieben der Bearbeitungsreihenfolge einfacher.“ Vorher: das Fenster Eigenschaften zeigte die Optionen eines Teils nur für EINE gewählte Gruppe, dort einen Block je Kontur (eine Reihe aus 20 Löchern: 20 Blöcke), bei mehreren Gruppen oder „allem“ über mehrere Teile keinen; die obere Leiste setzte den Fräser für alle gewählten Teile, aber erst ab 1170 px Leistenbreite. Erledigt mit Stufe 3.3 (2.12.2026): die Karte „Auswahl“ (components/cam/SelectionOptions.tsx, die reinen Regeln in lib/camSelectionOptions.ts, eingehängt von PartOptions) im Fenster Eigenschaften, Reiter „Teil“, für zwei oder mehr gewählte Teile; ein Teil behält seinen Block. Je Wert eine Zeile – Seite, Haltestege, Laufrichtung, Ecken, Werkzeug –, jede nur, wo sie für mindestens ein gewähltes Teil etwas bedeutet; sie zeigt den gemeinsamen Wert oder „verschieden“ (eine geschlossene, gewählte Option; der Schalter der Haltestege hat einen dritten Zustand); eine Wahl ist ein setItems(ids, …) mit genau den Teilen, für die die Zeile gilt, also ein Schritt Rückgängig. Wo eine Zeile nur für n von m Teilen gilt, steht „2 von 3“ sichtbar hinter ihrem Namen (zuerst nur als title und Beschreibung, bis die unabhängige Prüfung das gegen DESIGN.md §8 hielt). Die Blöcke der einzelnen Konturen stehen für EINE Gruppe aus bis zu 24 Konturen in der Falte „Konturen einzeln“, sonst sagt – wo eine gewählte Gruppe mehrere Teile hat – ein Satz „Gruppierung aufheben“ (bei getrennten Teilen steht keiner). Die erste Wahl der Fräserliste nennt, was die leere Wahl ergibt; sie nannte nach dem Setzen eines Fräsers für alle den gesetzten – in der oberen Leiste seit 1232ec7, von der Karte übernommen –, behoben in toolOf. Unit-Tests: camSelectionOptions, camSelectionCard; e2e: e2e/selection.spec.ts. Noch offen: die Karte liegt bei 1138 × 712 und 1280 × 720 unter dem ersten Bildschirm des Fensters (cam-grp7), die obere Leiste hat den Fräser weiter erst ab 1170 px Leistenbreite. Nicht gesehen: die englischen Texte und das helle Thema an der Karte, ein iPad. Verwandt: cam-grp2, cam-grp3, cam-lm14.',
    'klein',
    { done: true },
  ],
  [
    'cam-grp2',
    'Eine Gruppe als eine Zeile in der Teile-Liste; ein Raster wird EINE Gruppe',
    'Wunsch des Bedieners vom 2.12.2026 (die Worte stehen bei cam-grp1); seine Entscheidung: „Ja, Raster starre Gruppe. Leg los.“ Vorher: das Fenster Teile hatte eine Zeile je TEIL; das Raster machte aus jeder Kopie eine Gruppe für sich (copies() in store/cam.ts: „one new group per copy and group“) – eine Reihe aus 20 Löchern waren 20 Gruppen und 20 Zeilen, „Gruppierung aufheben“ änderte an ihnen nichts. Erledigt mit Stufe 3.3 (2.12.2026): array() gibt dem Original und allen Kopien EINE neue Gruppennummer – das Raster ist starr: verschieben, drehen, skalieren, ausrichten, verschachteln und kopieren wirken auf das Ganze, ein einzelnes Loch gibt es erst nach „Gruppierung aufheben“; die Reihenfolge der Liste ist wie zuvor (Originale zuerst, Kopien angehängt), das Programm ändert sich nicht (test/camArray.test.ts vergleicht den Programmtext mit dem der alten Gruppierung von Hand; die Prüfung fand die sha-256 der Programme von vier Rasterszenen in den Fassungen 1232ec7 und 5c71b4d gleich); nach „Anwenden“ ist weiter nichts gewählt (Entscheidung 2 der Entscheidungsdatei); bei mehreren gewählten Gruppen enden alle Stücke in der einen Gruppe, Rückgängig bringt die alten zurück; duplicate, paste und die Serie behalten ihre eigene Zuordnung. Das Fenster Teile hat EINE Zeile je Gruppe (GroupRow in components/cam/GroupRow.tsx, lib/camGroupRows.ts): Häkchen, Aufklappknopf, Name mit den Nummern der Teile („1–4 · Gruppe aus 4 Konturen“), Farbmarke nur bei gleicher Farbe und Auge für die ganze Gruppe, darunter der Zustand des Auges (ein Wort) und wie die Gruppe gefräst wird, daneben das × für die ganze Gruppe; ab Werk zugeklappt, auch bei 600 Teilen, der Zustand wird beim Öffnen eines Projekts vergessen; ein Teil in der aufgeklappten Gruppe hat Häkchen, Name und Wort für die ganze Gruppe, nur Auge und × für sich. Gemessen von der Prüfung (Chromium ohne GPU, Software-Raster, 600 Kreise, Mediane von fünf Läufen, gegen 1232ec7): Fenster Teile öffnen 24 gegen 181 ms, „Alles auswählen“ 148 gegen 348 ms, Antippen einer Zeile 130 gegen 312 ms, Anwenden 2 030 gegen 2 061 ms; das Aufklappen der Gruppe aus 600 dauert 210 ms (die Zeilen werden eingehängt, kein Vergleich). Die 600 Stücke zählen weiter Stücke, nicht Konturen. Folgen, die der Betreiber nicht einzeln entschieden hat: ein Raster ist EIN Fang- und Abstandsziel (cam-grp8); die Gruppenzeile hat kein Abzeichen für den Platz in der Reihenfolge (cam-grp4) und kein langes Drücken an Aufklappknopf und Auge (cam-grp9). Unit-Tests: camGroupRows, camGroupRow, camArray; e2e: e2e/selection.spec.ts, arrange, raster, control, ipad.',
    'gross',
    { done: true },
  ],
  [
    'cam-grp3',
    'Bearbeitungsreihenfolge für Gruppen als Block',
    'Wunsch des Bedieners vom 2.12.2026 (die Worte stehen bei cam-grp1: „Das macht dann auch das Schieben der Bearbeitungsreihenfolge einfacher.“). Vorher: „Früher“, „Später“ und „Automatisch“ (moveInOrder) nummerierten den Rang EINES Teils; für eine Gruppe gab es nur einen Hinweis. Erledigt mit Stufe 3.3 (2.12.2026), innerhalb einer Art des Fräsens – die feste Rangfolge Bohrungen, Taschen, Gravuren, Innenkonturen, Außenkonturen und „was in einer Kontur liegt, vor ihr“ bleibt, die Bibliothek wurde nicht geändert: eine Gruppe aus mehreren Teilen ist in jedem Rang (Art und Seite), in dem sie gefräst wird, eine Einheit; moveGroupInOrder(group, by) tauscht sie mit der Nachbareinheit und nummeriert den ganzen Rang, damit die Teile jeder Einheit nebeneinander liegen, in allen Rängen der Gruppe in einem Schritt (ein Schritt Rückgängig); clearGroupOrder nimmt die Nummern der Gruppe. Das Fenster zeigt für eine gewählte Gruppe in der Falte „Reihenfolge“ je Art die Zeile „Schnitt a–b von m (Bohrungen)“ – aus dem gemachten Programm gelesen, nicht noch einmal gerechnet – und „Früher“, „Später“, „Automatisch“ für den Block; ob ein Knopf offen ist, fragt dieselbe Funktion, die schreibt (movedGroupSeqs). Nach der unabhängigen Prüfung: ausgeblendete Teile der Gruppen eines Rangs werden mit nummeriert (sonst zerriss ein eingeblendetes Teil den Block: 20 von 60 Fällen), und wo die Teile einer Gruppe in einer Art verschiedene Fräser haben, sagt das Fenster, dass sich die Gruppe dort nicht zusammenschieben lässt (cam-grp6). Offen: ein Blockzug nummeriert den ganzen Rang, „Fahrwege kürzen“ ordnet ihn danach nicht neu (cam-grp5); kein Abzeichen an der Gruppenzeile (cam-grp4). Unit-Tests: camOrder, camOrderStore, camPathPanel; e2e: der Fall „the order of the cuts as a block“ in e2e/selection.spec.ts. Die Prüfung maß in Chromium ohne GPU das Ziehen des ganzen Rasters aus 600 Kreisen (p95 der Bilddauer, Mediane von fünf Läufen): 133, 150 und 150 ms bei geschlossenen Fenstern, offenem Eigenschaftenfenster und dazu offener Falte „Reihenfolge“, gegen 150, 150 und 150 ms der Fassung davor, wo es diese Falte für „alles“ nicht gab; den Klick auf die Falte gleich nach einem Rückgängig mit 114–147 ms in einem Lauf und im ruhigen Zustand mit 14–19 ms (die Ursache nicht gefunden). Die Falte wird nur gebaut, solange sie offen ist (überlegt, nicht gemessen).',
    'gross',
    { done: true },
  ],
  [
    'cam-grp4',
    'Die Gruppenzeile hat kein Abzeichen für den Platz in der Reihenfolge',
    'Ein Teil mit eigener Nummer trägt in seiner Zeile das Abzeichen „Nr. n“ oder „Wunsch n“ (OrderBadge, aus cutOrder gelesen). Die Zeile einer Gruppe aus mehreren Teilen (GroupRow, Stufe 3.3) hat keins; die Teile in der aufgeklappten Gruppe behalten ihre eigenen. Wo die Gruppe gefräst wird, steht nur im Fenster Eigenschaften, in der Falte „Reihenfolge“ („Schnitt a–b von m (Bohrungen)“), und nur bei gewählter Gruppe. Die Lane C der Stufe 3.3 nannte es als Grenze (CamRows und PartsDrawer waren nicht ihre Dateien), die unabhängige Prüfung als offenen Punkt der Doku (invariants:R9, tests:F9). Denkbar: ein Abzeichen mit der Spanne an der Gruppenzeile, gelesen aus groupPlaces (lib/camOrder.ts). Nicht gebaut. Verwandt: cam-grp3, cam-grp9.',
    'klein',
  ],
  [
    'cam-grp5',
    '„Fahrwege kürzen“ ordnet einen Rang nach einem Blockzug nicht neu, bis „Automatisch“ gilt',
    'Ein Blockzug (moveGroupInOrder) nummeriert alle gefrästen Teile eines Rangs – gleiche Art, gleiche Seite – von 0 an nach ihrem Platz; eine Nummer ist ein Sortierschlüssel, den die Bibliothek vor der Strecke nimmt. Nach dem Bericht der Lane C ordnet „Fahrwege kürzen“ (settings.routeShort) diesen Rang danach nicht mehr neu, bis „Automatisch“ (clearGroupOrder) oder „Reihenfolge zurücksetzen“ die Nummern nimmt. Dieselbe Regel gilt seit Stufe 2 für ein einzelnes Teil (moveInOrder nummeriert den Rang); bei einem großen Raster bemerkt man sie eher. Aus dem Bericht und dem Code gelesen; an keinem Raster gemessen, die Fahrzeit mit und ohne Blockzug nicht verglichen; ob der Bediener es so erwartet, ist nicht gefragt. Nicht gebaut. Verwandt: cam-grp3.',
    'klein',
  ],
  [
    'cam-grp6',
    'Haben die Teile einer Gruppe in einer Art verschiedene Fräser, lässt sich die Gruppe dort nicht als Block fräsen',
    'Die Bibliothek ordnet einen Rang nach [Rang, der Fräser, der zuerst eingespannt ist, Nummer, Strecke] (packages/cam/src/toolpath.ts): ein Teil mit einem anderen Fräser kommt nach jedem Teil des Fräsers davor, was seine Nummer auch sagt. Eine Gruppe, deren Teile in einer Art (Bohrungen, Taschen, …) mit verschiedenen Fräsern gefräst werden – durch den Fräser eines Teils im Block seiner Kontur oder durch eine Farbgruppe –, kann deshalb nicht als Block laufen. Die Prüfung stellte es nach: Löcher A, G×3, B, C, ein G-Loch auf dem Fräser 2 mm – die Zeile der Gruppe „2–6/3“, nach „Früher“ „1–6/3“, noch zerrissen; liegt die Gruppe als letzte Einheit, schließt sie sich. Seit der Nachbesserung sagt das Fenster es (cam.order.groupCutters, splitRanks in lib/camOrder.ts: „Die Gruppe lässt sich dort nicht zusammenschieben“) statt einen Block zu versprechen; die Knöpfe bleiben offen, die Zeile „Schnitt a–b von m“ zeigt, was das Programm tut; die Karte „Auswahl“ setzt den Fräser für alle Teile der Auswahl, so tritt der Fall nur über die Blöcke einzelner Konturen oder über Farbgruppen ein. Die Regel ist die der Bibliothek, nicht gebaut ist eine Änderung an ihr. Verwandt: cam-grp3, cam-path8.',
    'klein',
  ],
  [
    'cam-grp7',
    'Die Karte „Auswahl“ liegt bei 1138 × 712 und 1280 × 720 unter dem ersten Bildschirm des Eigenschaftenfensters',
    'Gemessen von der unabhängigen Prüfung der Stufe 3.3 (Chromium ohne GPU, Software-Raster, private Fassung von 5c71b4d, eine Gruppe aus 12 Löchern gewählt): Körper des Fensters 394 px, davon 68 px die angehefteten Reiter; die Karte bei 342–580 px, die Zeile Haltestege 385–409, Richtung 429–473, Werkzeug 483–527, die Falte „Konturen einzeln“ 536–580, die Reihenfolge 692–736, der Inhalt 800 px hoch; der erste Bildschirm enthält Größe, Lage, Farbe und die Notiz „Breite und Höhe ändern sich gemeinsam“, von der Karte nur die Überschrift. Der Fräser eines Rasters braucht dort etwa 133 px Scrollen; die obere Leiste hat ihn bei 1280 px, bei 1138 nicht (die Stufen der Leiste: test/cambarCss.test.ts hält 1162 px Bedarf gegen 1044 px Raum bei 1138). Bei 820 × 1180 ist der Körper 793 px hoch und die Karte ganz zu sehen. Der Block eines einzelnen Rechtecks liegt bei 1138 × 712 noch tiefer (454–608 px). Die Stelle der Karte – nach den Wertzeilen – ist die des Blocks seit Stufe 3.2 und Vorgabe des Auftrags; die Prüfung verwarf: die Karte über Größe, Lage und Farbe zu setzen (das schöbe Lage und Farbe, die es nur im Fenster gibt, unter den Rand und machte die Reihenfolge des Fensters von der Zahl der Teile abhängig), den Fräser bei 1138 in die Leiste zu holen (neue Stufen der Leiste) und die Notiz „Breite und Höhe ändern sich gemeinsam“ bei Gruppen zu streichen (das spart 48 px von etwa 133). Denkbar: die Stufen der Leiste neu schneiden oder das Fenster höher machen (cam-lm14). Nicht gebaut. Verwandt: cam-lm14.',
    'klein',
  ],
  [
    'cam-grp8',
    'Ein Raster ist ein Fang- und Abstandsziel: Fangen an einzelnen Stücken einer Gruppe',
    'Seit das Raster EINE Gruppe ist (Stufe 3.3), liefert snapTargets (lib/camSnap.ts) einen Kasten je Gruppe der übrigen Teile – also einen für das ganze Raster; die Funktion blieb unverändert, die Regel „eine Gruppe ist die Einheit, die angeordnet wird“ gilt schon seit dem Fangen an Kanten und Mitten, vor Stufe 3.3. Folge, in test/camSnapStore.test.ts mit Zahlen festgehalten (ein Rechteck von 10 mm als Raster 4 × 1 mit Abstand 20, Stücke bei x 0–10, 30–40, 60–70, 90–100): ein Ziel von 0 bis 100, nach „Gruppierung aufheben“ vier; eine Platte, deren linke Kante auf 60,5 gezogen wird (Reichweite 3 mm), rastet am Gesamtkasten nicht ein und zeigt keine Hilfslinie, nach dem Aufheben rastet sie bei 60 ein mit Linien bei x 60, 65 und 70; zwischen zwei Stücken (x 45–55) bekommt sie keine Abstandszahlen, solange das Raster eine Gruppe ist, danach links 5 und rechts 5, gleich. Messen ist nicht betroffen (es liest Teile und Konturen, nie Gruppen). Folge der Entscheidung des Betreibers „Raster = starre Gruppe“, nicht eigens entschieden. Denkbar, eine Entscheidung des Betreibers: eine Wahl „an einzelnen Stücken einer Gruppe fangen“, die für nicht gewählte Gruppen aus mindestens zwei Teilen Kästen je Teil dazunimmt, solange der gezogene Kasten im Gesamtkasten liegt (die Prüfung verwarf es als Voreinstellung: es änderte DXF-Gruppen und Gruppen von Hand mit und brächte viele Linien bei einem großen Import). Weg dahin heute: „Gruppierung aufheben“ oder getippte Zahlen. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-grp9',
    'Aufklappknopf und Auge der Gruppenzeile haben kein langes Drücken (Abweichung von DESIGN.md §8)',
    'Der Aufklappknopf und das Auge der Gruppenzeile (GroupRow, Stufe 3.3) sind einfache Button mit aria-label und title, keine SymbolButton: ein langes Drücken zeigt ihren Namen nicht, am Touchscreen steht er nirgends sichtbar – wie beim Auge und beim × jeder Zeile eines einzelnen Teils (cam-lm9). DESIGN.md §8 („Keine Information nur per Hover“) ist dort verletzt; §7, §8 und §11 nennen es seit Stufe 3.3 in der Liste der Ausnahmen. Der Satz des Schalters „Beschriftungen zeigen“ (camChrome.tools.labelsHint) nennt Auge und × der Zeilen und „Großbild“, nicht den Aufklappknopf. In der Zeile stehen der Name der Gruppe und, wo etwas ausgeblendet ist, das Wort des Zustands; was die beiden Knöpfe tun, sagt nur ihr Name. Größe und Abstand der Knöpfe (44 px, 8 px) sind in e2e/selection.spec.ts gemessen, ein langes Drücken an einem Touchscreen nicht. Nicht gebaut: beide als SymbolButton, wie die übrigen Symbolknöpfe der Zeichnung. Verwandt: cam-lm9, cam-grp4.',
    'klein',
  ],
  [
    'cam-grp10',
    'Kleinigkeiten an Karte und Gruppenzeile, die nach der Prüfung blieben',
    'Die unabhängige Prüfung der Stufe 3.3 (eyes:F7 c bis e) fand und die Nachbesserung ließ stehen, weil die Änderung CSS, PropSection oder die Reihenfolge in CamArrange berührt und die Namen „Auswahl: …“ und „Konturen einzeln“ von e2e-Fällen festgehalten sind: (c) die Überschrift der Karte „Auswahl: Gruppe aus 12 Konturen“ ist eine kleine graue fette Beschriftung wie die Überschrift des Blocks einer Kontur in der Falte, die Zeilen darunter sehen gleich aus – auf einen Blick sind die Zeilen für alle 12 und die der einen Kontur nicht zu unterscheiden; der Schalter der Karte steht bei x 235, der des Blocks bei x 223, 12 px daneben; (d) die zugeklappte Falte „Konturen einzeln“ steht unmittelbar über dem Symbolraster (Kopie, Löschen, Alles auswählen, …) und liest sich wie dessen Überschrift – das Raster müsste darunter, die Falte darüber stehen; (e) das × einer Gruppenzeile entfernt 12 oder 600 Teile mit einem Tipp ohne Rückfrage (ein Schritt Rückgängig holt sie zurück). Gesehen auf Bildschirmfotos der Prüfung (Chromium ohne GPU), nicht von einem Bediener beurteilt. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-grp11',
    'Die Nummer eines ausgeblendeten Teils in einer ganz ausgeblendeten Gruppe kann beim Einblenden einen anderen Block zerreißen',
    'Ein Blockzug nummeriert die ausgeblendeten Teile der Gruppen eines Rangs mit, jedes als letztes seiner Gruppe hinter ihren gefrästen Teilen. Ein ausgeblendetes Teil, dessen Gruppe in dem Rang kein gefrästes Teil hat (eine ganz ausgeblendete Gruppe, ein einzelnes ausgeblendetes Teil), hat keine Einheit und behält, was es hat – eine alte Nummer oder keine; wird es eingeblendet, kann es zwischen anderen Teilen oder (ohne Nummer) hinter allen nummerierten gefräst werden und einen Block zerreißen, bis ein weiterer Blockzug ihn schließt. Das ist die Regel der Nummer eines einzelnen Teils seit Stufe 2; die Nachbesserung der Stufe 3.3 hat nur den Fall der Gruppe mit gefrästen Teilen behoben. Teile, die aus einem anderen Grund nicht gefräst werden (Fräser zu groß, offene Kontur), werden mit Absicht nicht nummeriert. Sichtbare Folge der Nachbesserung: nummerierte ausgeblendete Teile tragen in der aufgeklappten Gruppe das Abzeichen „Wunsch n“ und zählen bei „n Teile haben einen eigenen Platz“. Aus dem Bericht der Lane F2 gelesen; der Fall ohne gefrästes Teil in der Gruppe ist nicht eigens gemessen. Nicht gebaut.',
    'klein',
  ],
]);

// ───────────────────────── Nullpunkt-Modell (Stufe 4 des CAM-Umbaus)
add('cam', 'Nullpunkt-Modell (Stufe 4): nicht gebaut oder offen', [
  [
    'cam-zero1',
    'Hinweiszeile: Lage ab dem Maschinen-Nullpunkt',
    'Die Anzeige „Bezugspunkt der Zeichnung“ sagt, wo die Teile ab dem Nullpunkt liegen; die Zahlen der Zeichnung sind Koordinaten ab dem Nullpunkt, dazu braucht sie keinen Maschinenspeicher (`test/camOrigin.test.ts` liest den Quelltext darauf). Eine zweite Zahl „ab dem Maschinen-Nullpunkt“ bräuchte `wco` aus dem Statusbericht – der enthält das Nullpunkt-Register plus G92 plus Werkzeuglänge (im Code gelesen); wie oft die echte Steuerung ihn sendet, ist nicht geprüft. Nicht gebaut: Lesart 1 der Entscheidung 5 liest keinen Maschinenspeicher. Nicht entworfen, nicht erprobt.',
    'klein',
  ],
  [
    'cam-zero2',
    'Maßlinien vom Nullpunkt zur Auswahl auf dem Tisch',
    'Maßlinien vom Nullpunkt zum Kasten der Auswahl, auf der Zeichenfläche gezeichnet. Eine neue Linie braucht ein Muster, das keine andere hat (`test/drawResult.test.ts` sammelt jeden Strich), eine Farbe, die nichts anderes meint, und einen Eintrag in der Legende (DESIGN.md §7). Nicht gebaut: die Zeile unter „Anzeigen“ → „Bezugspunkt der Zeichnung“ ist die billige Form. Nicht entworfen.',
    'gross',
  ],
  [
    'cam-zero3',
    'Streifenknopf „Nullpunkt“: Kosten und Bedingung',
    'Entscheidung 7 nannte im Streifen einen Eintrag „Nullpunkt“; was er zeigen oder tun soll, steht in keinem Dokument. Stufe 4 (2.12.2026) hat ihn nicht gebaut (Annahme (32), nicht vom Bediener bestätigt). Kosten, aus den Zahlen des Repos gerechnet (nicht gemessen): ein Wortknopf wäre etwa so breit wie „Probleme“ (105–132 px) plus 8 px Abstand; beim Streifen von 946 px (1024 px Fensterbreite, Wortform) nähme er der Hinweiszeile von etwa 250 px auf etwa 120 px – unter die 140 px, die `test/camStripCss.test.ts` festhält –, die Schwelle von 52 rem müsste um etwa 140 px steigen, 946 px fiele in die Symbolform, und die Aussage der `camchrome.spec`, keine der fünf Streifenbreiten liege nahe der Schwelle, und die Summe im Test änderten sich. Das Gleiche zeigen heute die Marke auf dem Tisch, die Positionsanzeige und „Anzeigen“. Offen nur, falls der Bediener den Knopf vermisst. Verwandt: cam-lm2.',
    'klein',
  ],
  [
    'cam-zero4',
    'Säulenknopf für „Bezugspunkt der Zeichnung“',
    'Alternative zur Zeile im Menü „Anzeigen“: ein Knopf neben „Messen“ in der Werkzeugspalte mit derselben Anzeige. Vorteil: ein Tipp, und ein „Werkzeug“ in der Spalte, wie es die Worte der Entscheidung 5 lesen lassen. Nicht gebaut, mit Absicht (Annahme (32)): ein neuer Modus im Speicher mit Ausschlusscode in `setMeasure`, `setHand` und `setPlacing`, ein Zeichen, das es für „Ursprung“ nicht gibt, die Migration von `camchrome.spec` und vier Testdateien, und eine Spalte, die nach der Rechnung der Bestandsaufnahme (nicht gemessen) auf 433 px wüchse; dazu eine reine Anzeige. Die Anzeige, die Hinweisart `origin` und die Texte blieben gleich – nur der Schalter wäre ein anderer. Der Bediener entscheidet.',
    'klein',
  ],
  [
    'cam-zero5',
    'Lücken der Lage-Anzeige: ein Schalter, der gerade nichts sagt',
    'Ist „Bezugspunkt der Zeichnung“ an, steht die Lage in der Hinweiszeile – nach den Sätzen für Messen, Hand, Stege von Hand, eine frische Dateinotiz, ein fremdes Programm auf dem Tisch, die letzte Funktion und „was im Weg steht“. Dann sagt die Zeile die Lage nicht, solange einer von ihnen gilt; bei leerer Zeichnung und bei lauter ausgeblendeten Teilen sagt sie nichts. Und sie ersetzt, solange der Schalter an ist, den Satz der Gruppe („Gruppierung aufheben“) und den Standardsatz zum Rahmen – der Weg aus einer Gruppe steht dann nur im Eigenschaftenfenster. Gelesen im Code und von `camHint`/`camHintLine` gehalten, im Browser nicht gesehen. Denkbar: eine zweite Zeile in der Menüzeile selbst, die Zahlen am Kreuz, oder nichts. Nicht gebaut; offene Frage des Bedieners.',
    'klein',
  ],
  [
    'cam-zero6',
    'Das Wort „Bezugspunkt“ ist belegt',
    '„Bezugspunkt der Zeichnung“ ist seit Stufe 4 der Name der Anzeige unter „Anzeigen“, und „Nullpunkt“ gehört dem einen Nullpunkt. Der Eintrag cad-refpoint der Stufe 5 (der Punkt eines Teils für Lage, Drehen und Skalieren) darf nicht dasselbe Wort tragen: ein anderes Wort wählen oder „Bezugspunkt des Teils“ schreiben, bevor er gebaut wird. Aufgabe, keine Arbeit am Code.',
    'aufgabe',
  ],
  [
    'cam-zero7',
    'Lage-Anzeige beim Ziehen von 600 Teilen',
    'Mit dem Schalter an wird beim Ziehen eines Rasters aus 600 Teilen der Kasten bei jedem Schritt neu gerechnet: der Kasten je Kontur steht in einer WeakMap, die Antwort je `items`-Feld mit der Auswahl, und die Zeile bekommt einen einzigen Text als Wert, sie zeichnet also nur bei neuen Worten. Gebaut ist das Zwischenspeichern. Gemessen hat es die unabhängige Prüfung der Stufe (Chromium ohne GPU, Software-Raster, 1138 × 712 bei DPR 2,25, fünf Läufe, ein Raster aus 600 Teilen als eine Gruppe gezogen, 90 Schritte): ohne den Schalter war der Baum der Stufe gleich dem davor (etwa 78 ms je Schritt, das war schon vorher so), mit dem Schalter kamen etwa 231 ms über die 90 Schritte dazu – etwa 2,6 ms je Schritt, der Median je Schritt 81,5 gegen 77,9 ms (p95 90,4 gegen 83,6); die Prüfung las das nicht als Rückschritt. Nicht gemessen: auf einem Gerät, einem iPad, in Safari, mit „Folgen“ an.',
    'forschung',
  ],
  [
    'cam-zero8',
    'Das Menü „Anzeigen“ mit der dritten Zeile: Höhe und Breite gemessen, eine Grenze bei 600 px und mit Beschriftungen',
    'Das Menü wächst um eine 44-px-Zeile nach oben. Die Höhe hat die e2e-Lane der Stufe (E1, Chromium ohne GPU, ein Lauf) an der Fassung VOR der Nachbesserung nach der Prüfung und mit der alten Breite von 14rem = 224 px gemessen: bei 1138 × 712 (tablet, grober Zeiger, ohne die Tastenzeile) 224 × 166 px bei y 477–643 im Bild von y 182–647, 4 px über dem Streifen, drei Zeilen zu 44 px mit 8 px Abstand; bei 1280 × 720 (desktop, feiner Zeiger) 224 × 194 px – die 28 px mehr sind die Tastenzeile `p.cam-keys` (20 px und 8 px Abstand), die es nur mit feinem Zeiger gibt; die Rechnung aus dem CSS (etwa 190–200 px) stimmte also für den feinen Zeiger. Der Fall „the menu „Anzeigen“ has a third row …“ in `e2e/camchrome.spec.ts` lief damals auf beiden Projekten grün. Danach hat die Nachbesserung `.cam-display-menu { min-width }` von 14rem auf 17rem = 272 px gesetzt (`src/styles/camtools.css`), weil das dritte Wort „Bezugspunkt der Zeichnung“ in den 224 px in zwei Zeilen brach (E2s Bildschirmfoto; die Zeile blieb dabei 44 px hoch). **Die neue Breite hat E3 danach gemessen** (eine Sonde auf dem Projekt `desktop`, nicht aufbewahrt, Chromium ohne GPU, 3.12.2026: 1280 × 720, 1138 × 712, 1024 × 768, 820 × 1180, 700 × 900, 700 × 600 und 600 × 800, Beschriftungen aus und an): in allen 14 Fällen genau 272,0 × 194 px (feiner Zeiger, mit der Tastenzeile; die 166 px des Tablets sind bei 17rem nicht noch einmal gemessen), die drei Zeilen 44 px hoch, mindestens 8 px auseinander und per Berührung in ihrer Mitte erreicht, das dritte Wort auf einer Zeile und nicht abgeschnitten, das Menü über dem Streifen und frei von oberer Leiste und Ansichtsknöpfen, alle Streifenknöpfe bei offenem Menü erreicht; E4 sah es auf Bildschirmfotos ebenso (272 × 194 px, dritte Zeile auf einer Zeile, bei 1138, 1280, 820, 700 × 900, 700 × 600 und mit Beschriftungen bei 700). **Im Bild und frei von der Werkzeugspalte liegt es** bei den fünf Fenstern der `camchrome`-Spec ohne Beschriftungen und bei 700 × 600 – **nicht bei 600 × 800 und mit „Beschriftungen zeigen“ ab 700 px abwärts.** Ursache: `.flyout[data-side="top"]` hat `right: 0` (`src/styles/float.css`), die rechte Kante des Menüs ist die seines Knopfes, und das `min-width` wächst es nach links. Bei 600 × 800 ohne Beschriftungen liegt die rechte Kante des Knopfes bei x 262,5, die linke des Menüs bei x −9,5: Rand und Innenabstand außerhalb des Fensters, die Kästchen verlieren etwa 0,5 px, kein Wort ist abgeschnitten, und das Menü deckt „Messen“, den letzten Knopf der Spalte (x 13 bis 65). Mit Beschriftungen deckt es bei 700 × 900 nur den leeren Teil der Spaltenzelle, bei 700 × 600 die Spalte und bei 600 × 800 (x 20,9 bis 292,9) ebenso. Bei 700 × 900 ohne Beschriftungen bleiben 25,5 px (die „25 px“ des Kommentars in `camtools.css` stimmten). Mit den 224 px von vorher läge die linke Kante bei 600 px etwa bei x 38,5 (abgeleitet, nicht gemessen). **Als Grenze festgehalten, nicht gebaut:** Entscheidung 11 nennt bei 600 px kein Gerät, und die 55 %-Regel gilt dort ebenfalls nicht. Die kleinsten Änderungen, wenn es gewünscht wird (keine ausprobiert): das Menü unterhalb einer Streifenbreite wieder auf 14rem schmälern, etwa mit `@container camstrip (max-width: 34rem)` – das dritte Wort bricht dann wieder in zwei Zeilen –, oder die linke Kante in `ui/float.tsx` einklemmen. Der Fall „the menu „Anzeigen“ has a third row …“ in `e2e/camchrome.spec.ts` hält davon nur die obere und die rechte Kante und Größe und Erreichbarkeit der drei Zeilen beim Fenster des Projekts; die linke Kante bei fünf Fenstern steht nur in der Sonde. Die Schwelle von etwa 675 px, unter der das Menü die Spalte überdeckt, ist weiter gerechnet (die Sonde maß 700 und 600). Nicht gemessen: englisch, hell, die Höhe von 166 px des Tablets bei 17rem.',
    'forschung',
  ],
  [
    'cam-zero9',
    'Nullpunkt-Marke, Halten-Knöpfe und Hinweiszeile: nach der Nachbesserung nur zum Teil gesehen',
    'Gelaufen und angesehen ist die Stufe vor der Nachbesserung nach der unabhängigen Prüfung: die e2e-Lane (E1) lief die Specs der Stufe auf tablet und desktop (`zero` 6 von 6, `zeromark` 6 von 6 nach einer Reparatur des Pixelfalls in der Spec, die Nachbarn `rim`, `status`, `legend`, `result`, `raster`, `colors` grün, `drawlayers` nach einer Reparatur der Spec, `ipad` 49 von 49), eine zweite (E2) lief die Gruppe `cam` von `scripts/e2e-subset.sh` (254 auf tablet, 249 auf desktop, 5 durch ihre Projektbedingung übersprungen; E2s Ergebnisdatei nennt `zero` und `zeromark` in ihr, die Gruppe hatte sie nicht – die Prüfung hat es richtiggestellt, beide Specs liefen bei E1, und seither steht `zeromark` in `cam` und `zero` ist eine Gruppe für sich) und sah sich Bildschirmfotos in sechs Gruppen an (14 Funde V1 bis V14, dunkel und hell nur beim ersten Bild); die Prüfung bestätigte die wichtigsten. **Seit den Änderungen der Nachbesserung nach der Prüfung** – die Malreihenfolge der Marke, der Platz des Maschinen-Wortes, Schritt 2 der Karte, die Sätze des Werkzeugs im Bild, die Breite des Menüs – **liefen E3 und E4** (3.12.2026): E3 die Specs (die Gruppe `zero` – `zero`, `zeromark` mit Pixelfall und Chip, `rim`, `status`, `legend`, `result`, `raster`, `colors`, `drawlayers` – 146 grün auf tablet und desktop; `camchrome find snap` 98 grün, 2 übersprungen; `control steps jigs series flip` 190 grün nach der Reparatur zweier Fälle von `control.spec`, die noch die alte Zeile „Maschine: X …“ des Werkzeugs lasen; `ipad` 49), E4 die behobenen Zustände auf Bildschirmfotos (V1, V4 und V11 behoben, V12 für das Menü behoben und für die Lage-Zeile teilweise, V14/V10 teilweise – `cam-zero21`, `cam-zero29` –, neu N1 bis N4 – `cam-zero23`, `cam-zero24`, `cam-zero27`, `cam-zero28`). Die e2e-Änderungen der Nachbesserung (`zero.spec.ts`) sind damit gelaufen und grün. Seither ist der Checkpoint 4 (61da92b) – die Zeile des Werkzeugs mit der Wahl der Karte und die Lage-Zeile mit festen Leerzeichen – durch den ganzen Lauf des Gates gegangen (3.12.2026, 61da92b: 997 Fälle, 989 bestanden, 0 fehlgeschlagen; `camchrome.spec` liest die Lage-Zeile mit den festen Leerzeichen als einfache, `zero.spec` und `control.spec` finden `zero-in-card`), aber keine Spec liest die Worte von `zero-in-card`, keine prüft die einmalige Neulesung von `$G` und `$#` nach einer G5x-Zeile, und kein Auge hat die zwei Änderungen gesehen. Weiter nicht gesehen: die Marke mit Berührung und mit „Beschriftungen zeigen“, englisch nur ein Bild („Zero“, „Machine zero“) und die Karte, das Werkzeug und die Wahl (E4), im hellen Thema nur das erste Bild von E2 und die Bilder von E4; die Breite der Halten-Knöpfe in der zweispaltigen Reihe des Tastzyklus (E1 maß „Nullpunkt übernehmen“ 131 × 109,5 px auf tablet und 149 × 109,5 px auf desktop, das Wort läuft um 9 px über seine Fläche hinaus, im Bild ganz) und im Gitter von „X = 0 …“ (81,5 px hoch, 185 px breit auf tablet, 131,3 px auf desktop); die Zeile „Setzen in der Karte“ und der Knopf „Zur Karte „Nullpunkt setzen““ an einem echten iPad. Die Platzierung der Beschriftung (zuerst rechts neben dem Y-Pfeil, 34 px angehoben, um das Quadrat der Eckenrundung in `e2e/result.spec.ts` zu meiden) ist aus dem Code gedacht, die Läufe von `result` blieben grün; die Pixelspecs, die nach der Prüfung noch anders malen könnten – die Marke liegt jetzt über dem Rahmen des Arbeitsbereichs und der Kontur des Rohteils, das Wort des Maschinen-Nullpunkts kann an einem anderen Platz stehen –, sind `zeromark` (Pixelfall), `rim`, `status`, `legend`, `result`, `drawlayers`, `colors`, `raster`, `control` – sie liefen bei E3 grün (`control` im Satz mit `steps`, `jigs`, `series` und `flip`) und im ganzen Lauf des Gates noch einmal, und laufen gesammelt, ohne `control`, mit `scripts/e2e-subset.sh zero`; E4 sah an der Marke noch zwei Ränder: einen Strichstummel am Fuß des „M“ und in einem hellen Bild Striche des Rahmens an beiden Seiten des roten X, und auf dem Foto des Bretts einen schweren Rand des Wortes „Nullpunkt G54“ über dem weißen Blatt im dunklen Thema (Kleinigkeiten, nicht gebaut). Vor der ersten Fassung für den Bediener nachsehen.',
    'aufgabe',
  ],
  [
    'cam-zero10',
    'Das Einpassen kennt die Nullpunkt-Marke nicht',
    'Das Einpassen hält die Marke nicht im Bild (`fitViewport`, `legendRoom` und `inView` sind unverändert): ein Teil bei X 300 … 500 lässt den Nullpunkt außerhalb, dann steht am Rand ein Chip mit Pfeil und Beschriftung. Die Marke liegt über dem Rahmen des Arbeitsbereichs und der Kontur des Rohteils (ihre Ränder schneiden deren Striche) und unter allem von der Zeichnung wie das alte Kreuz: ein Teil mit seiner Ecke im Nullpunkt verdeckt die Mitte des Kreuzes, die Griffe liegen darüber. „Verkleinern“ hört bei der Hälfte des eingepassten Maßstabs auf. Denkbar: das Einpassen nimmt den Nullpunkt wahlweise mit. Nicht gebaut, nicht entworfen.',
    'klein',
  ],
  [
    'cam-zero11',
    'Das 3D-Bild hat kein Achsenkreuz',
    'DESIGN.md §7 sagte, die Achsfarben stünden auch im „3D-Achsenkreuz“; `Stage3D` zeichnet keines (im Code gelesen von der Bestandsaufnahme und von der Lane der Marke). Der Satz ist in Stufe 4 berichtigt. Die Marke gilt für jedes Tischbild (CAM, Job, Einrichten, Fräsen „Tisch“); das 3D-Bild, die Übersicht (`MiniMap`) und das Kamerabild (`CameraView`) blieben unverändert. Ein Kreuz im 3D-Bild wäre ein neues Stück in `Stage3D`. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-zero12',
    '„X = 0 …“ meldete „erledigt“, wenn die Steuerung G10 L20 ablehnt – behoben, gegated am 3.12.2026 auf 61da92b',
    '`zero(axes)` in `store/machine.ts` gab `Promise<void>` zurück, der Halten-Knopf zeigte deshalb „erledigt“, auch wenn die Steuerung G10 L20 ablehnte, während `setZeroAt`, das Übernehmen des Tastzyklus, das Wiederherstellen und der Stifte-Knopf des Wendens einen Wahrheitswert zurückgeben und „nicht möglich“ zeigen. Behoben in der Nachbesserung nach der unabhängigen Prüfung (Fund L1-4): `zero` gibt jetzt den Wahrheitswert von `command` zurück – nur ein angenommenes `G10 L20` schreibt „Nullpunkt gesetzt“ ins Protokoll und liest den Zustand neu –, `ZeroCard` gibt das Versprechen schon weiter, der Knopf zeigt bei `false` „nicht möglich“. Unit-Tests `zeroWrites` (fünf Achsfolgen, eine abgelehnte Zeile) und `zeroHolds` (der Knopf zeigt „nicht möglich“, nie „erledigt“); die Handmutation „immer true“ färbt beide rot. Behoben, gegated am 3.12.2026 auf 61da92b: beide Unit-Dateien liefen grün im `pnpm check` des Gates. Kein e2e-Fall lässt die Steuerung eine `G10 L20` ablehnen (`e2e/zero.spec.ts` hält nur, dass „X = 0 … XYZ = 0“ allein als Halten schreibt, mit angenommenen Zeilen) – die Ablehnung ist von den Unit-Tests gehalten und in keinem Browser gelaufen.',
    'klein',
    { done: true },
  ],
  [
    'cam-zero13',
    '„Längenkorrektur setzen“ bleibt ein Tipp (G43.1)',
    'Zwei Knöpfe setzen eine Werkzeuglänge mit G43.1 – im Tastzyklus (`ProbeWizard`) und in der Werkzeugliste des Jobs (`JobTools`). Das ist keine Nullpunkt-Zeile; Stufe 4 hat sie bei der Entscheidung 5 gelassen, wie sie sind. Ein falscher Bezug ist ein Crash-Risiko, deshalb ein Kandidat für ein Halten (Bestandsaufnahme der Schreiber, gelesen). Nicht geändert; der Bediener entscheidet, ob „Nullpunkt-Knöpfe“ die Werkzeuglänge einschließt.',
    'klein',
  ],
  [
    'cam-zero14',
    'Nullpunkt-Schreiber ohne Sperre: zwischen zwei Teilen und aus einer Bohrung',
    'Die direkten Schreiber (`setZeroAt`, `zero`, `restoreZero`) haben keine eigene Sperre; die Knöpfe prüfen nur „Leerlauf“. In der Phase `between` eines Mehrwerkzeug-Jobs steht die Maschine im Leerlauf, `jobUnderWay()` ist wahr und die Knöpfe sind frei – die X/Y-Schreiber könnten dort den Nullpunkt verschieben (die Z-Schreiber der Werkzeugwechsel-Karte tun es mit Absicht). `zeroOnHole` in `store/holes.ts` hat kein `programRefused()`, nur die Bereitschaft des Knopfes. Gelesen von der Bestandsaufnahme, nicht gelaufen; Stufe 4 hat daran nichts geändert (Annahme (31)). Offene Frage: sollen X/Y dort schreibbar sein?',
    'aufgabe',
  ],
  [
    'cam-zero15',
    'Gespeicherte Nullpunkte: gezeigt wird das gespeicherte System, geschrieben ins aktive',
    '`ZeroHistoryCard` zeigt das System, mit dem ein Job gefräst wurde, und „X/Y wiederherstellen“ schreibt in das gerade aktive (`G10 L2 P<aktive Nummer>`). Ob das gewollt ist oder ein Überbleibsel, ist nicht entschieden (Bestandsaufnahme, im Code gelesen). Der Knopf ist ein Halten. Im Modell mit einem Nullpunkt wäre zu klären, ob ein anderes System als das aktive überhaupt vorkommen soll – siehe cam-zero16.',
    'klein',
  ],
  [
    'cam-zero16',
    'Zwei Nullpunkte: G55–G59 und die Blindstellen von „Nullpunkt gesetzt“',
    'Das Modell kennt zwei Nullpunkte; die Wahl G54 … G59 (`WcsCard`, ein Tipp, schreibt keine Zahl) bleibt, wie sie war – ob der Bediener G55–G59 weiter will, ist offen; im Modell sind sie Expertensache. Die Marke nennt das aktive System (`parserState.wcs`) nur, solange ein Status da ist. Die Bereitschaft „Nullpunkt“ und die Startbestätigung lesen „alle drei Komponenten von `wco` null“ als „nicht gesetzt“ (im Code gelesen): ein Nullpunkt, der wirklich im Maschinen-Nullpunkt liegt, gilt als nicht gesetzt; nur X/Y gesetzt gilt als gesetzt, die Höhe prüft nichts; G92 oder Werkzeuglänge ≠ 0 bei Register 0 gilt als gesetzt; vor dem ersten WCO-Bericht füllt der Client Nullen; die Prüfung gilt nur für das aktive System. Die Marke sagt den Fall alles-null jetzt in Worten („Nullpunkt G54 = Maschinen-Nullpunkt“), die Bereitschaft blieb. Nicht geändert.',
    'klein',
  ],
  [
    'cam-zero17',
    'Die Marke sagt „G54“, auch wenn ein G92 wirkt',
    'Die Marke steht im Tischbild bei (0, 0) der Arbeitskoordinaten; das ist das Register des aktiven Systems plus G92 (und in Z die Werkzeuglänge), nicht „G54“ allein. Die Beschriftung nennt nur das aktive System (`parserState.wcs`). Wirkt ein G92, ist „G54“ ungenau; `parseOffsets` liefert `g92` und `tlo`, keine Fläche druckt sie (Bestandsaufnahme, gelesen). Nicht gebaut.',
    'klein',
  ],
  [
    'cam-zero18',
    '„Setzen in der Karte“ im Sheet-Layout bei „peek“ – behoben, gegated am 3.12.2026 auf 61da92b',
    'Der Satz „Setzen in der Karte „Nullpunkt setzen“.“ stand im Werkzeug „Nullpunkt“ auch dort, wo das Blatt (600–1023 px oder hochkant) auf seinen Griff „peek“ eingeklappt war: die Karte lag dann im Dokument, aber nicht auf dem Schirm, und es gab keinen Knopf dorthin (Lane B las es aus dem Code; die e2e-Lane (E1) maß es beim ersten Lauf der Stufe bei 820 × 1180: das Blatt ist bei „peek“ 57 px hoch). Behoben in der Nachbesserung der e2e-Lane: `HandOver` in `ZeroTool.tsx` fragt zusätzlich die Ruhelage des Blattes von Einrichten und `SHEET_QUERY` (jetzt `lib/media.ts`, mit `useMediaQuery`) und zeigt bei „peek“ den Knopf „Zur Karte „Nullpunkt setzen““, dessen Tipp ein eingeklapptes Blatt auf „half“ hebt; sieben neue Unit-Fälle in `zeroPanel.test.tsx` und ein sechster Fall in `e2e/zero.spec.ts`, der auf tablet und desktop grün lief (E1, vor den Änderungen der Nachbesserung nach der Prüfung, bei E3 danach noch einmal und im ganzen Lauf des Gates). Behoben, gegated am 3.12.2026 auf 61da92b: `zeroPanel` im grünen `pnpm check`, der Fall bei 820 × 1180 im ganzen Lauf.',
    'klein',
    { done: true },
  ],
  [
    'cam-zero19',
    'Der Verlauf der Nullpunkte lag nach dem Schreiben eines hinter dem Schreiben – für die Karte behoben, gegated am 3.12.2026 auf 61da92b',
    '`rememberZero()` las `status.wco` gleich nach dem Schreiben; WCO kommt erst mit einem späteren Statusbericht, so trug der Eintrag den Nullpunkt VOR dem Schreiben – eines hinter dem Schreiben. Die Prüfung maß es am Simulator im Node-Test mit dem echten Speicher: vier Schreibvorgänge (100, 200), (150, 210), (200, 220), (250, 230) gaben als jeweils neuesten Eintrag [0, 0], [100, 200], [150, 210], [200, 220]; `offsets.wcs.G54` hielt den geschriebenen Wert schon. Behoben in der Nachbesserung nach der Prüfung (Fund L1-2, Lane F2): `rememberZero(written?)` nimmt X und Y aus dem, was die Karte geschrieben hat (alle drei Wahlen: Fadenkreuz, Fräser, Ziel im Bild), Z und das System weiter aus dem letzten Bericht (ein X/Y-Schreiben bewegt Z nicht); der Start eines Jobs (`RunCard.tsx`, `store/run.ts`) übergibt nichts und liest den Bericht wie zuvor. Unit-Fall in `zeroWrites.test.ts` am echten Speicher über den Simulator (Schreiben auf {100, 200}: Eintrag 100/200 mit Z aus dem Bericht; ein zweites auf {150, 210} gibt [[150, 210], [100, 200]], also nicht eines hinter dem Schreiben und kein Doppel) und die Fälle der Karte in `setZeroCard.test.tsx` (`rememberZero` mit dem geschriebenen Punkt aufgerufen, bei einem Fehlschlag nicht); Lane F2 zeigte jeden Fall rot unter einer Handmutation. In `e2e/zero.spec.ts` prüft der Fall mit „Ziel im Bild“ den Eintrag „X 612.50 · Y 1207.00“ (der Statusbericht des Fake-FluidNC trägt dort noch X 600 / Y 1200) – bei E3 (3.12.2026, nach der Nachbesserung) auf tablet und desktop gelaufen und grün: der Eintrag „X 612.50 · Y 1207.00“ für das Ziel und „X 600.00 · Y 1200.00“ für den Fräser, und im ganzen Lauf des Gates grün. Behoben, gegated am 3.12.2026 auf 61da92b: `zeroWrites` und `setZeroCard` im grünen `pnpm check`, `e2e/zero.spec.ts` im ganzen Lauf.',
    'klein',
    { done: true },
  ],
  [
    'cam-zero20',
    'Das Wort „Werkstück“ im Hinweis der Punktzeile',
    '`status.work` („Werkstück“ / „Work“) ist ein reiner `title` an der Punktzeile (`toolParts.tsx`) und nennt Arbeitskoordinaten; es gehört nicht zu den acht Wörtern der Annahme (29). Kandidat für „Nullpunkt“ / „Zero“ – und, als reiner Hover, eine Abweichung von DESIGN.md §8 („keine Information nur per Hover“). Nicht geändert.',
    'klein',
  ],
  [
    'cam-zero21',
    'Die Wahl „Ziel im Bild“ bleibt stehen',
    'Die Wahl der Karte „Nullpunkt setzen“ bleibt nach dem Schreiben stehen (`useStageTools.zeroReference`): ein neues Ziel springt zurück auf „Ziel im Bild“, und „Fräser“ oder „Fadenkreuz“ von Hand gewählt bleibt ebenso. Gewollt (Lane B), aber niemand hat es bedient; ob es überrascht, ist offen. **E4 sah es auf Bildschirmfotos (3.12.2026):** gleich nach dem Tipp aufs Ziel steht die Vorwahl der Karte noch auf „Fadenkreuz“ – das Bild bietet das Ziel an und sagt „Setzen in der Karte“, der einzige Halten-Knopf heißt „Nullpunkt hier setzen (Fadenkreuz)“ und schreibt das Fadenkreuz; sein Wort und die Überschrift „Nullpunkt kommt auf“ sagen es, aber auf einen Blick widersprechen sich Bild und Knopf (E4: wichtig bei der Vorwahl Fadenkreuz, klein bei „Fräser“). Ein Tipp im Bild wählt „Ziel im Bild“ weiter nicht – verworfen, weil es die gewollte Vorwahl und die stehen bleibende Wahl umkehrte. **Der Checkpoint 4 (61da92b) sagt es nur in Worten:** wo die Karte auf dem Schirm steht und ihre Wahl nicht „Ziel im Bild“ ist, hängt die Zeile des Werkzeugs „ – dort „Ziel im Bild“ wählen.“ an (`stageTools.zeroInCardChoose`, `data-choose`); Vorwahl und Geschriebenes bleiben, wie sie waren. Von `zeroPanel` gehalten; im ganzen Lauf des Gates finden `zero.spec` und `control.spec` `zero-in-card`, lesen aber seine Worte nicht, und kein Auge hat die Zeile gesehen. Der Bediener entscheidet, ob ein Tipp im Bild die Wahl der Karte setzen soll.',
    'klein',
  ],
  [
    'cam-zero22',
    'Der Chip am Rand liegt über Bahn und erledigtem Grün',
    'Liegt der Nullpunkt außerhalb des Bildes, malt `drawZeroChip` einen Chip zuletzt – nach der Bitmap-Ebene der Bahn und nach `drawOverlay` –, als Wash der Tischfarbe mit 0,88 Deckkraft, 22 px hoch, mit dem Wort „Nullpunkt“ etwa 124 × 22 px, mit „Nullpunkt G54 = Maschinen-Nullpunkt“ etwa 280 × 22 px (gerechnet: 18 px für den Pfeil + Wortbreite + 2 · 6 px, wobei `zeroMark.test.ts` 94 px für das kurze Wort annimmt und die Schätzung für das lange etwa 250 px ist; E2 schätzte das lange Wort am Bildschirm auf etwa 450 css px – die Zahlen passen nicht zusammen und keine ist gemessen). Unter dem Kasten sind die Bahn, das erledigte Grün der Bitmap-Ebene und die Zahlen des Rasters verdeckt: `placeChip` hat nur 4 px Rand und kennt die Bänder des Rasters nicht (`placeZeroMark` kennt sie, `ZERO_BAND_X|Y`). Die Live-Ebene (Kreuz der Maschine, laufender Zug, Spitze des Fortschritts) liegt über dem Chip; Griffe bleiben angreifbar (ihr Treffer geht nach Geometrie), können aber unter ihm unsichtbar sein. Beim Einpassen bleibt der Chip meist aus, weil das Einpassen den Anfang des Programms im Bild hält (E2); er steht nach Zoomen und Schieben und bei einem Teil weit vom Nullpunkt (X 300 … 500). E1 maß in `e2e/drawlayers.spec.ts` (Fall „the green grows with the job“, desktop) 3566 gegen 3332 px erledigtes Grün (E1: 5 % des Grüns; die Prüfung rechnete 6,6 %), wenn der Zoom der Spec den Nullpunkt aus dem Bild schob; ohne den Chip und im Stand davor blieb das Grün, und der Zoom der Spec geht jetzt um die Stelle des Nullpunkts, damit er im Bild bleibt. Die Prüfung las die Zahl als die einer Spec, nicht als das, was der Bediener verliert (die Live-Ebene malt über dem Chip). Größe und Stelle des Chips halten `zeroMark.test.ts` (124 × 22 bei 94 px Wort, 4 px im Bild, acht Richtungen, an der Legende vorbei) und `drawZero.test.ts` (der Strich: Deckkraft, Fläche, Rechteck); dass der Chip nach `drawOverlay` kommt, hält kein Test (denkbar: ein Test, der die Quelle liest, wie `resultGuard.test.ts`). Denkbar am Chip selbst: kleiner, durchsichtiger, den Teilen und Bändern ausweichend, unter der Bahn gemalt (dann verlöre er sein Wort, wo Striche ihn kreuzen). Der Bediener entscheidet. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-zero23',
    'Das Wort der Marke wird von beweglichen Dingen überkreuzt',
    'Der Plan der Marke (`placeZeroMark`) kennt die Legende, den Ring des Maschinen-Nullpunkts und die Pfeile mit ihren Buchstaben – nicht die Marke der Maschine (Live-Ebene), nicht das Fadenkreuz des Ziels im Werkzeug „Nullpunkt“ und nicht die Scheibe des simulierten Werkzeugs (`cam-zero24`). Das Wort kann von ihnen überkreuzt werden. Gesehen auf Bildschirmfotos von E2 (V6, V7) und von der Prüfung (EYES-5): die Maschine nahe am Nullpunkt, wie gleich nach dem Setzen, lässt ihren blauen Ring über „Nullpunkt G54 = Maschinen-Nullpunkt“ laufen, und auf dem Foto des Bretts lag das orange Fadenkreuz des Ziels auf „Nullpunkt G54“ („Nul⌖nkt G54“). Die Prüfung las es als vorübergehend und kosmetisch: das Wort bleibt lesbar, die Marke der Maschine ist ein Ring ohne Füllung, das Ziel hat der Bediener selbst gesetzt, und dasselbe Überkreuzen gibt es für die Zahlen des Rasters, die Legende und die Griffe. Den Plan von diesen Dingen abhängig zu machen hieße nach der Prüfung, dass das Wort bei jedem Statusbericht oder Jog-Schritt zwischen den Plätzen springt (der Plan ist nach seiner Eingabe zwischengespeichert) – schlechter als ein kurzes Überkreuzen. Die billigste echte Verbesserung, die die Prüfung nannte: Wort und Buchstaben (nicht die Pfeile) in der Live-Ebene über der Scheibe malen, oder die Scheibe im CAM auslassen, wo der Job still am Anfang steht. E4 sah es nach der Nachbesserung wieder (3.12.2026, N3 und N4, Kleinigkeit): die Marke der Maschine, ein violettes Fadenkreuz, liegt am Nullpunkt neben dem Ring, und die „0“ des Rasters berührt ihn in einem Bild; in der CAM ohne Verbindung kreuzt das Wort „Nullpunkt“ die blaue Kontur der Bahn – lesbar bleibt es. Nicht gebaut. Der Bediener entscheidet.',
    'klein',
  ],
  [
    'cam-zero24',
    'Die Scheibe des simulierten Werkzeugs liegt auf dem Nullpunkt – in fast jeder CAM-Zeichnung',
    'In einer Zeichnung mit Programm liegt das simulierte Werkzeug am Anfang des Programms, bei den Programmen des CAM bei X0 Y0, also im Nullpunkt (die Prüfung las es im Code: `stateAtTime` bei simTime 0 gibt die Anfangsposition des Interpreters). Es ist `scene.tool` = `track.position` in `TableView`, gemalt von `drawOverlay` über `drawToolMark` auf dem Tisch-Canvas (Ring, Scheibe mit 0,18 Deckkraft und Kreuz) – nicht in der Live-Ebene, wie E2 annahm, und nicht in `drawTable`. `useTrack.position` ist null ohne Programm und im Live-Modus (verbunden, Status Run, Hold, Jog oder Door, oder schon gezählter Fortschritt; `store/track.ts`); in einer Zeichnung mit einem gezeichneten Teil und ohne laufende Maschine liegt die Scheibe also fast immer auf dem Nullpunkt. Sie verdeckt das Kreuz und die Füße der Pfeile der Marke; wie viel, hängt vom Maßstab ab, weil die Scheibe der Fräserradius mal Maßstab ist: die Prüfung maß bei einem Standardrechteck 100 × 60 im Profil 1138 × 712 etwa 15 css px Radius gegen 36 px Pfeillänge, also etwa 40 % jedes Pfeils; der Prüfer, der den Fund erhob, las 63 css px Durchmesser (Radius etwa 31 px) in einer kleinen, hineingezoomten Zeichnung. Köpfe und Buchstaben bleiben frei, die Fläche der Scheibe ist nur eine Tönung von 0,18. **Nicht von Stufe 4:** `drawToolMark` und `drawOverlay` hat die Stufe nicht angefasst; neu ist das Zusammentreffen, und die Marke ist besser zu sehen als das alte Kreuz von 14 px, das ganz in der Scheibe eines Fräsers von 8 mm lag (die Prüfung baute dazu den Stand davor und verglich Bildschirmfotos). Der Satz „no tool marks are drawn“ in `CLAUDE.md` (Abschnitt „Navigation“, `shellParts`) meint `scene.marks` – die Punkte eines Tippwerkzeugs, in der Zeichnung nicht gezeigt (`!drawingOpen` in `TableView`) –, nicht diese Scheibe. Denkbar: die Scheibe im CAM auslassen, wo der Job still am Anfang steht, oder Wort und Buchstaben der Marke darüber malen (`cam-zero23`). E4 sah es ebenso (3.12.2026, N4): in der CAM ohne Verbindung deckt die Scheibe den Fuß des Pfeils. Nicht gebaut. Der Bediener entscheidet.',
    'klein',
  ],
  [
    'cam-zero25',
    'Eine G55-Zeile im Programm lässt den Namen des Systems stehen',
    '`command()` liest nach einer angenommenen Zeile, die G54 … G59 wählt (Konsole, Makro, „Koordinatensystem“ der Karte), `$G` und `$#` neu – ein Mal, auch für `setWcs`, das keine eigene Neulesung mehr hat (`SELECTS_WCS`; kein `\\b`, damit `G59G90` zählt, und kein Look-behind wegen älterer Safari; ein Wort im Kommentar zählt auch: ein `$G` zu viel kostet nichts). Der Name in der Positionsanzeige, in der Karte und an der Marke („Nullpunkt G54“) stimmt danach. Eine G5x-Zeile INNERHALB eines Programms, das gestreamt oder von der SD-Karte gefahren wird, sieht `command()` nicht: der Name bleibt bis zum nächsten `$G` (Verbindung, „Neu lesen“, eine eigene Zeile) der alte; ein `G55` im Programm lässt die Marke bei „G54“. Im Code gelesen und von `zeroWrites` am echten Speicher über den Simulator für die Zeilen der Konsole gehalten; für die Zeile im Programm gibt es keinen Test. Denkbar: nach einem Job oder bei jedem Übergang Run → Idle `$G` neu lesen. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-zero26',
    '„Work zero“ als englisches Beiwort: ein Rest',
    'Die Nachbesserung nach der Prüfung hat drei englische Werte von „work zero“ auf „zero“ gebracht (`messages.groups.probe.effect`, `jog.reason.noZero`, `fixtures.fromWorkZero`; die Annahme (29) kennt für Englisch nur „zero“ und „machine zero“). Geblieben: `sections.refused.what.wcs` („several work zeros (G55–G59)“ – dort der Plural der Systeme G55–G59) und die Suchwörter in `find.words.*` („work zero“, „work origin“, „drive to the work zero“), die als Suchbegriffe bleiben und von `test/i18n.test.ts` als Rest ausgenommen sind. Ob „work zero“ im Satz zu G55–G59 und als Suchwort bleiben soll, ist nicht entschieden. Aufgabe, keine Arbeit am Code.',
    'aufgabe',
  ],
  [
    'cam-zero27',
    'Das Wort des Maschinen-Nullpunkts hat keine Leitlinie zum Ring',
    'Seit der Nachbesserung nach der Prüfung (Funde L1-3, F1 und EYES-2, Lane F1) wird sein Platz gesucht (`placeMachine`): die acht Plätze um den Ring (rechts, links, über, unter, dann die vier Diagonalen), dieselben acht 20, 40 und 70 px weiter draußen, dann Zeilen aufwärts und abwärts am rechten, linken und mittleren Rand des Rings, bis einer frei vom Wort des Nullpunkts, seinen Pfeilen mit Buchstaben, der Legende und dem Quadrat des Rings ist; ist nichts frei, nimmt es den Platz mit der kleinsten Überdeckung (das Quadrat des Rings vierfach gezählt), nie „den ersten“ – vorher hing der Rückfall am Ring und deckte die Marke zu. Es gibt keinen Strich vom Wort zum Ring, ein fernerer freier Platz ist also der Preis: `zeroMark.test.ts` hält in seinen Durchläufen höchstens 113 px (ohne Legende; die Grenze im Test ist 120 px), F1 las bis 169 px mit einer Legende von 84 px Höhe; wie der Kommentar der Funktion sagt, liegt bei einer Marke neben dem Ring der erste freie Platz meist in den ersten zwei Stufen (höchstens `ZERO_GAP` + 70 px entfernt) – eine Grenze, kein Versprechen. **Am Bildschirm gesehen hat es E4** (3.12.2026, Bildschirmfotos der Nachbesserung, dunkel und hell): höchstens etwa 55 bis 70 px zwischen Ring und Wort – in der Demo bei einem Nullpunkt der Maschine X 120 Y 80 etwa 55 px, der Ring zur Hälfte von der Ecke des Bildes abgeschnitten, das Wort unter der Marke des Nullpunkts; in der CAM etwa 70 px, das Ende des Wortes unter der Scheibe des Werkzeugs –; die 113 px und 169 px der Durchläufe sind am Bildschirm nicht aufgebaut worden. **Zwei Reste, klein:** das Wort liest sich dort wie das des Nullpunkts (N2, die Zuordnung ist schwach), und wo der Maschinen-Nullpunkt die Ecke des Rahmens des Arbeitsbereichs ist, liegt das Wort auf dessen gestrichelter Kante – der Schein des Wortes nimmt die meisten Striche, aber Stummel bleiben (der Bindestrich liest sich „Maschinen=Nullpunkt“, Punkte über „a“ und „p“; N1). Offen im Test: eine Handmutation von F1 (M11, die Zeilensuche ohne den mittleren Rand `m.x − w/2`) überlebt `zeroMark.test.ts` – kein Fall dort entscheidet darüber. Eine Leitlinie vom Wort zum Ring wäre ein neues Zeichen auf dem Tisch. Der Bediener entscheidet. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-zero28',
    'Kleinigkeiten, die E4 an den behobenen Zuständen fand: Schrittname, Dezimaltrennzeichen, steifes Englisch',
    'Eine Liste, gebaut ist nichts davon. E4 (Bildschirmfotos der Nachbesserung, 3.12.2026, dunkel und hell, deutsch, einmal englisch) fand an der Karte „Nullpunkt setzen“ und am Werkzeug, die sonst als behoben gelten: (1) der Schritt heißt bei „Ziel im Bild“ weiter „2 · Hinfahren“ (englisch „2 · Drive there“, darunter „Without driving“), obwohl nichts fährt – der Satz „Ohne Hinfahren: der Nullpunkt kommt auf das Ziel im Bild.“ steht darunter, wo der Knopf war; (2) die Karte mischt Dezimaltrennzeichen: deutsch steht das Ziel mit Punkt („Ziel liegt auf X 257.90“) gegen „+257,9“ mit Komma, englisch zeigen die Zielfelder „1288,34“ mit Komma und die Zeile darunter „1288.34“ mit Punkt (die Positionsanzeige benutzt Punkte – das war vorher so und ist nicht von Stufe 4); (3) dieselbe Tatsache steht auf der Karte als „wandert um“ und im Werkzeug als „würde um … wandern“; (4) das Englische ist an einigen Stellen steif – „Set it in the card "Set the zero".“, „Place the target finely: …“, „3 · Correct finely“ – und benutzt gerade Anführungszeichen, wo das Deutsche „…“ hat; abgeschnitten ist nichts. Nicht gebaut; Wortlaut und Zahlenformat sind Sache des Bedieners.',
    'klein',
  ],
  [
    'cam-zero29',
    'Was der Checkpoint 4 ändert und was nicht: die zwei Verschiebungen bei „Fräser“ und die Lage-Zeile bei 700 × 900',
    'Zwei Funde von E4 (3.12.2026, Bildschirmfotos), die nach dem Checkpoint 4 (61da92b) offen sind, und was der Checkpoint an ihnen tut. **(1) Die zwei Verschiebungen bei „Fräser“:** mit der Wahl „Fräser“ steht auf einem Schirm im Werkzeug „Ziel: Nullpunkt würde um X +257,9 · Y +93,9 mm wandern“ und in der Karte „Fräser steht auf X 15.86 · Y 59.41“, „Nullpunkt wandert um X +15,9 · Y +59,4“ und der Halten-Knopf „Nullpunkt hier setzen (Fräser)“ – beide beschriftet, aber zwei verschiedene Verschiebungen (E4: klein; mit der Vorwahl „Fadenkreuz“ gleich nach dem Tipp wichtiger, `cam-zero21`). Der Checkpoint 4 ändert nichts an den zwei Zeilen und nichts am Geschriebenen: er macht nur die Zeile des Werkzeugs („Setzen in der Karte „Nullpunkt setzen“ – dort „Ziel im Bild“ wählen.“, solange die Wahl der Karte nicht „Ziel im Bild“ ist; `stageTools.zeroInCardChoose`) zu einem Hinweis, welche Wahl das Ziel schreibt. Ob die Karte nach einem Tipp „Ziel im Bild“ vorwählen oder das Werkzeug bei „Fräser“ seine Verschiebung auslassen soll, entscheidet der Bediener. **(2) Die Lage-Zeile (Art `origin`) bei 700 × 900 mit „Beschriftungen zeigen“:** die Zeile zeigt nur „Auswahl ab…“, die Zahlen stehen im `title` (nur per Hover; E4: klein, unverändert; `CLAUDE.md`, „CAM, Layout M“, nennt für 700 px mit Beschriftungen eine Hinweiszeile von 78 px – eine Lesung von Lane I1 vor dem Platz für die Zahl von „Probleme“, nicht noch einmal gemessen). Der Checkpoint 4 bindet jeden Achsbereich mit seiner Einheit durch feste Leerzeichen („X 12 … 62“, „·“, „Y 5 … 35 mm“; `camChrome.hint.originSelection|originAll`), damit die Zeile nicht mehr vor „mm“ oder im Bereich umbricht, wie E4 es bei 820 × 1180 und bei 700 × 600 sah – seither von keinem Auge gesehen; die Unit-Tests `camHintLine` halten die drei Stücke, `camchrome.spec` liest die Zeile mit den festen Leerzeichen als einfache (im ganzen Lauf des Gates grün), die Zeile bleibt höchstens zwei Zeilen zu 14 px. Nicht gebaut: eine Lösung für die schmale Zeile mit Beschriftungen.',
    'klein',
  ],
]);

// ───────────────────────── Fräsrichtung: Gleichlauf und Gegenlauf (3.12.2026)
add('cam', 'Fräsrichtung (Gleichlauf/Gegenlauf): korrigiert und offen', [
  [
    'cam-dir1',
    'Fräsrichtung: Gleichlauf und Gegenlauf waren vertauscht – behoben am 3.12.2026',
    'Der Bediener meldete (seine Worte): „bei Gegenlauf wird eigentlich Gleichlauf gefräst, meine Fräser haben alle Rechtsdrall“ – es stimmte. Mit `M3` (im Uhrzeigersinn von oben gesehen; jedes Programm beginnt so) liegt beim Gleichlauf das Material, das stehen bleibt, rechts von der Fahrtrichtung; die Bibliothek legte es in jedem Zweig nach links: `climb: true` fräste im Gegenlauf, `false` im Gleichlauf, bei jeder Art von Schnitt. Behoben an den vier Stellen von `packages/cam/src/toolpath.ts`, die das Merkmal lesen (der Bogen von `hole()`, der Bogen von `helixWalk`, `turned` der Außen- und Innenkonturen, `turned` der Taschenringe): bei Gleichlauf die Außenkontur im Uhrzeigersinn, Innenkontur, Loch und Langloch gegen den Uhrzeigersinn, die Taschenringe gegen den Uhrzeigersinn, der Ring um eine Insel im Uhrzeigersinn, gebohrtes Loch und Schraubeneinstieg G3. **Kein bestehendes Programm ändert sich:** Voreinstellung `climb: false` (Gegenlauf – was jedes Programm mit Voreinstellungen immer war), die Projektdatei ist Version 3 für jede Datei (seit der Taschenstrategie Version 4 – cam-path4), Dateien der Version 1 und 2 werden mit allen genannten Richtungen umgekehrt gelesen (ihr Programm bleibt, die Wörter drehen sich zur Wahrheit) und sagen es einmal im Protokoll; die Beschriftungen der Oberfläche blieben. Belegt: die drei Goldenen (`schild.nc`, `optionen.nc`, `tools.nc`) ohne Änderung – ihre Testeingaben tragen `climb: false` statt `true`, nie `-u` –; ein unabhängiger Prüfer `packages/cam/test/climbOracle.test.ts` (38 Tests; er liest nur den ausgegebenen G-Code und benutzt nichts von `ccw`, `cw` und `signedArea` der Bibliothek; auf dem alten Stand 28 rot und die 10 Anker grün, jede der vier Stellen allein zurückgedreht färbt ihre Fälle rot); `apps/control/test/camDirection.test.ts` (28 Tests) und vier neue Fixtures `oldDirections*` von der alten App (nie neu erzeugen); Vergleiche des alten Standes e59e2ca mit dem neuen (1 800, 800 und mehr als 300 zufällige Zeichnungen für die Bahnen, 1 716 Projektdateien im alten Format für das Öffnen: kein Unterschied; die alte App lehnt eine Datei der Version 3 mit „newer-version“ ab). Entscheidungen (35) bis (38): CLAUDE.md, „The milling direction“, und docs/cam-umbau-entscheidungen.md; der Bediener hat sie nicht entschieden. Gate am 3.12.2026 (Stand 30d82b3): `pnpm check` grün, voller e2e-Lauf 997 Tests, 989 bestanden, 0 fehlgeschlagen, 8 übersprungen (CLAUDE.md, Zeile „Gate of the milling-direction correction“). Nicht geprüft: die Drehrichtung des Fräsmotors hinter `M3` (cam-dir2), ein echter Schnitt an der Maschine, die Serie (aus dem Code gelesen).',
    'klein',
    { done: true },
  ],
  [
    'cam-dir2',
    'Fräsmotor: dreht er bei `M3` wirklich im Uhrzeigersinn von oben?',
    'Die Korrektur der Fräsrichtung (cam-dir1) beruht auf einer Annahme, die kein Test zeigen kann: `M3` dreht den Fräser im Uhrzeigersinn von oben gesehen, der Fräsmotor „rechts“, die Fräser haben Rechtsdrall. Die Config der Jackpot hat keine Spindel-Sektion (docs/offene-fragen.md, Punkt 14), der Drehsinn steht nirgends in den Daten. Zu prüfen: einmal sehen, dass er bei `M3` im Uhrzeigersinn von oben läuft; läuft er andersherum, heißt jeder Gleichlauf der App in Wahrheit Gegenlauf und umgekehrt. Kommt später eine Spindel-Sektion (eine Frequenzumrichter-Spindel), muss `M3` dort im Uhrzeigersinn von oben bedeuten, sonst dreht sich alles wieder um. Linkslaufende Fräser und `M4` unterstützt die App nicht (`toGcode` schreibt immer `M3`). Offen.',
    'hardware',
  ],
  [
    'cam-dir3',
    'Außenschnitt einer fast geschlossenen Kontur: die innere Schleife läuft in der anderen Richtung',
    'Gefunden von der Prüfung der Physik (3.12.2026), vorher schon da. Beim Außenschnitt einer Kontur, die sich fast schließt (ein Spalt schmaler als der Fräser, etwa ein C-förmiger Rahmen 60 × 60 mm mit einer Leere von 40 × 40 mm, einem Schlitz von 4 mm und einem Fräser von 6 mm), liefert der Versatz neben der äußeren Schleife eine zweite, im Uhrzeigersinn laufende „Leerschleife“, und `turned` zwingt jede Schleife in dieselbe Richtung; die Leerschleife läuft dadurch in der anderen Richtung, bezogen auf das Material, das stehen bleibt (bei `climb: true`: 55 Messpunkte im Gleichlauf auf der äußeren Schleife, 15 im Gegenlauf auf der Leerschleife; ein Innenschnitt ist einheitlich). Der alte Stand hatte denselben Fehler umgekehrt, das Programm war für solche Formen nie einheitlich. Eine Zeile behebt es (`turned` behält Clippers eigene Richtung für Außenschnitte: `op.kind === "outside" ? (climb ? reverse(g) : g) : climb ? g : reverse(g)`; in einer Arbeitskopie versucht, nicht eingebaut: die Goldenen, der Prüfer und alle 527 Tests der Bibliothek blieben grün). **Nicht gebaut, weil es „kein bestehendes Programm ändert sich“ für solche Formen bräche** (neu mit `climb` = c ist sonst genau alt mit `climb` = nicht c); es braucht einen eigenen Fall im Prüfer und hängt an Clippers Richtung von Außenring und Loch. Entscheidung des Bedieners, falls solche Rahmen vorkommen.',
    'klein',
  ],
  [
    'cam-dir4',
    'Der Prüfer der Fräsrichtung beurteilt Schruppringe einer Tasche und den ersten Ring nach der Schraube nicht',
    'Gefunden von der Prüfung der Physik (3.12.2026), eine Lücke des Prüfers, kein Fehler der Bahnen. `packages/cam/test/climbOracle.test.ts` beurteilt nur Bahnen innerhalb von Radius + Schlichtzugabe + 0,05 mm einer gezeichneten Wand; die Schruppringe einer Tasche und der erste Ring nach einer Schraube bleiben ohne Urteil der Physik. Zwei Handmutanten (nur die Schruppringe umgedreht; nur der erste Ring nach der Schraube nicht gedreht) bleiben im Prüfer grün und werden von `goldenOptions`, `entry` und `toolsOwn` gefärbt – die halten sie aber nur gegen das alte Programm. Die Fuzz-Läufe der Prüfung beurteilten die Schruppringe gegen die nächste Grenze: 6,48 Millionen Messpunkte, 593 auf der anderen Seite (0,009 %, an Mittelachsen). Billige Abhilfe: dieselbe Beurteilung als Fälle in den Prüfer. Nicht gebaut.',
    'klein',
  ],
  [
    'cam-dir5',
    'Entscheidung des Bedieners: Voreinstellung Gleichlauf? Und der erste Gleichlauf-Schnitt auf Abfall',
    'Die Voreinstellung ist Gegenlauf (`settings.climb` ist `false`, `initialSettings` in `store/cam.ts`) – physisch, was jedes Programm mit Voreinstellungen immer war; so ändert sich kein bestehendes Programm, und der Haken „Gleichlauf (sonst Gegenlauf)“ im Reiter Zeichnung steht nach dem Start aus. Gleichlauf zur Voreinstellung zu machen wäre eine Zeile (`true`), aber jedes Programm mit Voreinstellungen änderte sich, und es wäre das erste echte Gleichlauf-Fräsen auf diesem Portal mit Riemenantrieb: ein biegsames LowRider-Portal kann bei Gleichlauf in den Schnitt gezogen werden, greifen, rattern oder um das Spiel der Riemen nach vorn springen. Empfohlen: Gegenlauf als Voreinstellung, solange der Bediener Gleichlauf auf diesem Portal nicht erprobt hat; den ersten Gleichlauf-Schnitt auf Abfall mit geringer Tiefe; im G-Code-Betrachter prüfen, dass bei Gleichlauf die Außenkontur einer Platte im Uhrzeigersinn läuft (von oben, Y nach hinten) und Löcher und Ausschnitte gegen den Uhrzeigersinn (README, „Fräsrichtung“). Zu entscheiden: ob die Voreinstellung Gleichlauf werden soll; ob ältere Dateien weiter still umgekehrt gelesen werden (so gebaut, mit einer Zeile im Protokoll) oder gar nicht (ihr Programm änderte sich); ob die Zeile im Protokoll eine sichtbare Meldung sein soll.',
    'aufgabe',
  ],
]);

// ───────────────────────── Taschenstrategie: automatisches Helix-Eintauchen, Spirale, Eintauchwinkel je Werkzeug (4.12.2026; gebaut: cam-path4)
add('cam', 'Taschenstrategie (Eintauchen und Ausräumen): offen', [
  [
    'cam-ramp1',
    'Entscheidung des Bedieners: nimmt der Fräser der Zeichnung den Eintauchwinkel seines Werkzeugs gleich?',
    'Der Wunsch des Bedieners (seine Worte): „ich möchte den Eintauchwinkel/Winkel der Helix für jedes Werkzeug in der Werkzeugverwaltung selber einstellen können“. Gebaut: der Winkel steht je Werkzeug in der Werkzeugliste (Feld „Eintauchwinkel (°)“, eine Zahl für Rampe und Helix – `Tool.cutting.rampAngle`, eine Zahl über 0 bis 90, `toolOwnValues` rundet und hält sie auf 0,1 … 90). `cutterOf` (`lib/camTools.ts`) legt ihn wie Vorschub und Zustellung nur über Fräser, die nicht der Fräser der Zeichnung sind: ein Teil, das mit einem anderen Werkzeug gefräst wird, nimmt den Winkel dieses Werkzeugs. **Der Fräser der Zeichnung nimmt den Winkel der Zeichnung** (Feld „Rampe (°, 90 = senkrecht)“ unter „Erweitert“, am Anfang 5°) **und den seines Werkzeugs erst nach „Werte aus Werkzeug und Material vorschlagen“** (`suggest()` kopiert ihn in den Winkel der Zeichnung; das Material schlägt keinen vor). Warum so: nähme der Fräser der Zeichnung den Winkel seines Werkzeugs ohne diesen Schritt gleich, sagte das Feld „Rampe“ der Zeichnung nicht mehr, was gilt, wo beide verschieden sind. Die Falte „Eintauchen und Ausräumen“ nennt die Quelle des Winkels in einer Zeile (`Winkel: 8° (vom Werkzeug)` oder `Winkel: 5° (Zeichnung, unter „Erweitert“)`). Ändert sich nur der Winkel eines Werkzeugs, entsteht das Programm neu. **Zu entscheiden:** soll der Fräser der Zeichnung den Winkel seines Werkzeugs auch ohne diesen Schritt nehmen? Dann gälte das Feld „Rampe“ der Zeichnung nur noch dort, wo das Werkzeug keinen Winkel hat, und müsste das sagen. Nicht gebaut (docs/offene-fragen.md, Punkt 15).',
    'aufgabe',
  ],
  [
    'cam-pocket1',
    'Rampe in kleinen Taschen: steiler als eingestellt',
    'Die Rampe fährt längstens eine Runde des ersten Rings: `rampLength` in `packages/cam/src/toolpath.ts` ist min(Umfang, Tiefe / tan(Winkel)). In einer kleinen Tasche fällt sie deshalb steiler ab, als eingestellt ist – gemessen 25° bis 74° bei eingestellten 5° in Taschen von Ø 8 bis Ø 20 mm mit einem 6-mm-Fräser; in einer kleinen Tasche sind die Programme für 1°, 2° und 3° dasselbe (ein Test hält das). Das gilt für die ausdrückliche Rampe und für den Rückfall von „Automatisch“ (wo keine Helix passt: ein Fräser unter 3 mm oder eine zu kleine Tasche), und der Schlichtgang fährt eine Rampenrunde bis zur vollen Tiefe, ebenfalls steiler als der eingestellte Winkel. Gefunden von der Prüfung der Taschenstrategie (4.12.2026; alle drei Prüfer, der einzige wichtige Fund), schon vorher so; geändert wurde nur der Wortlaut: die Sätze zu „Rampe“ und „Automatisch“ sagen „längstens eine Runde – in kleinen Taschen steiler als eingestellt“. **Nicht gebaut**, weil jede Änderung der Rampe das Programm bestehender Zeichnungen mit ausdrücklicher Rampe ändert. Denkbar: (a) ein Hinweis „Gefräst, aber anders als gewünscht“ (`cut-differently`, die Art kennt die Bibliothek) für die Tasche, deren Rampe steiler wird; (b) die Rampe über mehrere Runden führen – flacher, wie eingestellt, ein anderes Programm als heute und mehr Weg; (c) lassen, wie sie ist. Der Bediener entscheidet (docs/offene-fragen.md, Punkt 17).',
    'klein',
  ],
  [
    'cam-pocket2',
    'Die Voreinstellung „Automatisch“ macht generate() bei vielen Taschen langsamer',
    'Die Voreinstellung „Automatisch“ (cam-path4) macht `generate()` bei vielen Taschen ohne Angabe langsamer. Gemessen in Node und Vitest, nicht im Browser und nicht auf einem Tablet: 300 rechteckige Taschen 30 × 20 mm, Fräser 6 mm, Tiefe 6, Zustellung 2 – mit Rampe 92–105 ms, mit Automatisch 320–360 ms (etwa 3,2 ×; 1,8 × mit tieferen Varianten bei 300 Teilen); die Zeitachse wächst von 24 001 auf 237 752 Blöcke (× 9,9), der Heap-Zuwachs von 13 auf 67 MB, die Zeilen des Programms nur um 5,6 %. Die Kosten stecken in `estimateTime` über den Bogensehnen, nicht im Lesen des Programms. Rechteckige Taschen liegen bei etwa 23 ms je 1000 Gewicht der Eichung von `DEFER_WEIGHT` (22–26 ms), die Schwelle der verzögerten Berechnung großer Zeichnungen (`DEFER_WEIGHT`) bleibt also ehrlich. Gefunden von der Prüfung (4.12.2026). Nicht gemessen: die Wirkung der längeren Zeitachse auf das Malen des Tisches und die Verfolgung des Jobs, ein Tablet, viele Taschen anderer Formen, hunderte Teile mit Spirale. Nicht gebaut. Denkbar, nicht versucht: `estimateTime` über Bogensehnen billiger machen (dort sitzen die Kosten); die Schwelle der Verzögerung für Taschen mit Helix senken; die Voreinstellung einer Tasche ohne Angabe wieder zur Rampe machen (das widerspräche dem Wunsch des Bedieners, das Helix-Eintauchen automatisch zu machen).',
    'klein',
  ],
  [
    'cam-pocket3',
    'Eintauchen und Ausräumen für mehrere gewählte Teile zugleich (Karte „Auswahl“)',
    'Eintauchen und Ausräumen lassen sich nur für EIN gewähltes Teil einstellen (Falte „Eintauchen und Ausräumen“ im Block des Teils im Eigenschaftenfenster): die Karte „Auswahl“ (`components/cam/SelectionOptions.tsx`) hat keine Zeile dafür – im Code nachgesehen, weder `entry` noch `strategy` kommt darin vor. Beim Eintauchen war das schon vor der Taschenstrategie so; die Spirale kam in derselben Form dazu. Ein Raster aus Taschen braucht deshalb „Gruppierung aufheben“ und dann Teil für Teil, oder – bis zu 24 Konturen einer Gruppe – die Falte „Konturen einzeln“; darüber und bei mehreren Gruppen gibt es keine Falte. Da „Automatisch“ die Voreinstellung ist, trifft es vor allem den, der für viele Taschen „Rampe“, „Helix“, „Gerade“ oder die Spirale will. Denkbar, nicht gebaut: zwei Zeilen „Eintauchen der Auswahl“ und „Ausräumen der Auswahl“ in der Karte, wie ihre anderen Zeilen – nur wo sie für mindestens eine gewählte Tasche gelten, „verschieden“, wo die Taschen sich unterscheiden, eine Wahl nur für die Teile, für die sie gilt, ein Schritt für „Rückgängig“. Der Bediener entscheidet (docs/offene-fragen.md, Punkt 18).',
    'klein',
  ],
  [
    'cam-pocket4',
    'Spirale: mehr Zeilen, im Zeitmodell nicht immer schneller – Voreinstellung? Inseln, Engstellen, Bahnabstand über 50 %',
    'Die Spirale (Wahl „Ausräumen“, die Voreinstellung bleiben die Ringe; gebaut in der Taschenstrategie, cam-path4) fräst jeden Ring einer Tiefenstufe von innen nach außen, ohne dazwischen abzuheben: ein weicher Übergang, sonst ein geprüftes gerades Stück, sonst Abheben mit Rampe. **Gemessen oder gerechnet von den Lanes** (Simulator, Node, ein Zeitmodell mit gleichbleibendem Vorschub – nicht an der Maschine): bei Vielecken mit wenigen Ecken schreibt sie drei- bis fünfeinhalbmal so viele Zeilen wie die Ringe (der Übergang wird alle 0,5 mm abgetastet); im Zeitmodell der Lane ist sie auf einem Kreis Ø 35 bei 10- und 12-mm-Fräsern langsamer als Ringe mit Rampe (63,0 gegen 59,0 s und 53,4 gegen 46,1 s), hat aber weniger Eilgänge – an der gebauten App bei einem Kreis Ø 35 mit 6-mm-Fräser 1 Einstieg und 1 Abheber statt 7 und 7 bei den Ringen und 30 mm Eilweg gegen 134 mm (Spirale gegen Ringe, nach der Probe der Lane) – und bleibt in der Tiefe, wie der Bediener es wollte. Darum gilt sie nur auf Wunsch. **Wo die App sie nicht anbietet** (es gibt das Ringprogramm und genau EINE Meldung „Die Spirale geht hier nicht“ – `spiral-not-possible`, unter „Gefräst, aber anders als gewünscht“ und vom Zähler „Probleme“ nicht gezählt): eine Tasche mit Insel, ein Ring aus mehreren Schleifen (eine Engstelle) und ein Bahnabstand über 50 % des Fräserdurchmessers (`SPIRAL_MAX_STEPOVER` = 0,5: darüber lassen die Ringe in der Mitte einen Grat, den die Rückfahrt der Spirale als vollen Schlitz schnitte; ein Bahnabstand von genau 50 % geht, bei 60 % kommen Ringe mit Hinweis); eine Tasche, die keinen Ring zum Spiralisieren hat (nur der Schlichtgang), sagt nichts. Der weiche Übergang ist auf 4096 Punkte begrenzt, damit keine Eingabe die Seite hängen lässt. **Offen:** soll die Spirale für Taschen die Voreinstellung werden (docs/offene-fragen.md, Punkt 16)? Soll sie Inseln und Engstellen können (nicht gebaut)? Soll die Grenze von 50 % anders liegen? Das Zeitmodell ist das der Lane, kein Lauf an der Maschine: ob eine Spirale mit weniger Eilgängen dort schneller ist, ist offen; sehr große, sehr kleine und hunderte Taschen mit Spirale sind weder auf Zeit noch auf die Größe des Programms gemessen. Der Bediener entscheidet.',
    'forschung',
  ],
  [
    'cam-pocket5',
    'Ein gebohrtes Loch nimmt den rohen Eintauchwinkel, Taschen halten ihn auf 0,5° (Kleinigkeit)',
    'Die Bibliothek hält den Winkel von Rampe und Helix einer Tasche auf 0,5° bis 89,9° (ab 90° ist es bei der Rampe ein senkrechtes Eintauchen). Das Loch, das größer ist als der Fräser und in einer Helix gefräst wird (`hole()` in `packages/cam/src/toolpath.ts`, cam-path5), liest den Winkel der Einstellung roh: die Steigung ist min(Zustellung, 2π · r · tan(Winkel)); der Winkel hat dort keine Untergrenze, die Steigung wird für die Zahl der Windungen auf mindestens 0,05 mm gehalten – schon vor der Taschenstrategie so; ein Winkel von 0,1° gibt dort mehr Windungen als 0,5° (in der Messung der Lane dreimal so viele, das Verhältnis hängt vom Lochradius ab). Der Hinweis der Werkzeugliste für den Eintauchwinkel sagt deshalb „bei Taschen wirksam ab 0,5°“, und die Falte der Tasche zeigt einen Wert unter 0,5° als 0,5°. Nicht geändert: eine Untergrenze auch für das Loch änderte das Programm eines Loches bei einem Winkel unter 0,5°. Gefunden von der Prüfung (4.12.2026), eine Kleinigkeit.',
    'klein',
  ],
  [
    'cam-pocket6',
    'Der erste Schnitt mit Spirale und Helix an der Maschine',
    'Das automatische Helix-Eintauchen und die Spirale sind am Höhenfeld des Simulators, mit einem blinden Prüfer (`packages/cam/test/spiralOracle.test.ts`, `autoEntry.test.ts`), in Eigenschafts- und Fuzz-Tests und in den Läufen der Lanes belegt – nicht an einem echten Schnitt: ein Programm mit Spirale oder Helix ist an der Maschine nicht gefahren worden. Zu tun und zu berichten: das erste Programm auf Abfall, mit geringer Tiefe, im Gegenlauf (Voreinstellung; ein Gleichlauf-Schnitt kann auf einem biegsamen Portal ziehen, cam-dir5) – etwa eine Tasche für ein 35-mm-Loch mit dem 6-mm-Fräser, das Prüfstück des Bedieners. Zu sehen: greift oder rattert das Portal, wie läuft der Einstieg in der Helix, stimmt das Ergebnis mit der Linie „Fertige Kontur“ auf dem Tisch überein? Was der Bediener sieht, hilft bei der Frage, ob die Spirale die Voreinstellung werden soll (cam-pocket4). Die Drehrichtung des Fräsmotors hinter `M3` ist offen (cam-dir2); davon hängt ab, was „Gegenlauf“ an der Maschine wirklich ist. **Ebenso nicht belegt:** Serie, Abschnitte und Wenden mit Spiral-Taschen (aus dem Code und an einer Problemzeile gelesen, nicht Ende zu Ende gefahren), sehr große, sehr kleine und hunderte Taschen (Zeit und Größe des Programms nicht gemessen), Berührung über die Fälle des `ipad`-Projekts hinaus, Englisch und das helle Theme der Falte über die Bilder der Prüfung hinaus, ein echtes iPad, Safari, eine GPU, Windows. Offen (docs/offene-fragen.md, Punkt 19).',
    'aufgabe',
  ],
]);

export const ITEMS = A.map((it, i) => ({ ...it, order: i }));
export const KINDS = {
  vorhanden: 'vorhanden',
  klein: 'kleiner Schritt',
  gross: 'größeres Projekt',
  forschung: 'Forschung',
  hardware: 'Hardware',
  aufgabe: 'Aufgabe',
};
