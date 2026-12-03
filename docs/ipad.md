# LowRider Control als App auf dem iPad

Die Steuerung ist eine Web-App. Auf dem iPad wird sie zur **Home-Bildschirm-App**: eigenes Symbol,
Vollbild ohne Safari-Leisten, bedient mit den Fingern. Dafür braucht es keinen Mac, kein
Apple-Entwicklerkonto und kein Internet – nur den Raspberry Pi an der Maschine, der die App
ausliefert (siehe [companion.md](companion.md)).

## Einrichten (einmal)

1. Pi wie gewohnt aktualisieren: am PC `pnpm bundle`, den Ordner `release/pi` auf den Pi kopieren,
   dort `bash ~/pi/setup.sh --fluidnc …`. Neu im Ordner ist `app/` mit Symbol, Startbildern und
   `manifest.webmanifest`; das Skript legt sie neben die Seite.
2. Am iPad **Safari** öffnen (nicht Chrome): `http://192.168.0.198:8080`.
3. Oben erscheint einmal die Zeile _Als App aufs iPad …_. **Teilen** antippen (Quadrat mit Pfeil
   nach oben), dann **Zum Home-Bildschirm** → _Hinzufügen_. Falls ein Schalter _Als Web-App öffnen_
   angeboten wird: eingeschaltet lassen.
4. Ab jetzt über das Symbol **LowRider** starten. Die App füllt den ganzen Bildschirm; oben bleibt
   nur die Statusleiste des iPad (Uhr, WLAN, Akku).

Die Home-Bildschirm-App hat ihren **eigenen Speicher**: Einstellungen, die vorher in Safari gemacht
wurden, sind dort nicht automatisch vorhanden. Mit dem Pi ist das kein Problem – Werkzeuge,
Materialien und Nullpunkte kommen über _Einstellungen → Verbindung → Companion → Bibliotheken
abgleichen_; das Maschinenprofil über _Profil teilen_.

## Bedienen mit den Fingern

| Wo                         | Geste                                                                            |
| -------------------------- | -------------------------------------------------------------------------------- |
| Tisch (außer Zeichnen/CAM) | ein Finger schiebt, zwei Finger zoomen und schieben, Doppeltipp passt ein        |
|                            | (aus der eingepassten Ansicht: Doppeltipp zoomt auf die Stelle)                  |
| Kamera                     | zwei Finger zoomen ins Bild, Doppeltipp zoomt auf die Stelle und zurück          |
| 3D                         | ein Finger dreht, zwei Finger schieben und zoomen, Doppeltipp zeigt alles        |
| Zeichnung (Reiter CAM)     | Tipp wählt ein Teil aus, Tipp daneben lässt los                                  |
|                            | ein Finger auf leerer Fläche, in einer Fläche oder auf der Linie eines nicht     |
|                            | gewählten Teils zieht einen Rahmen: gewählt wird, was er berührt                 |
|                            | ein gewähltes Teil an seiner Linie fassen und schieben (Text: irgendwo im        |
|                            | Schriftzug); alles Gewählte wandert mit. Griffe: Ecke/Seite = Größe, Punkt dreht |
|                            | zwei Finger zoomen und schieben die Ansicht; ein zweiter Finger lässt            |
|                            | Rahmen oder Griff los; Doppeltipp passt ein; die vier Knöpfe rechts am           |
|                            | Bild: Hand (ein Finger schiebt die Ansicht), Vergrößern, Verkleinern,            |
|                            | Einpassen                                                                        |
| Bedienfeld rechts / unten  | hoch/runter rollt, seitlich wischen wechselt die Ansicht im Schritt              |
| _Großbild_ (über dem Bild) | Bühne über die ganze Breite; ein Reiter in der Leiste holt das Bedienfeld zurück |
| _Suchen_ (oben, Lupe)      | Schnellsuche: ein Wort tippen, eine Zeile antippen – die App geht zur Stelle     |

Im Zeichnen/CAM gibt es kein Bedienfeld neben dem Bild (nur im Serienablauf) und „Großbild“ nur dort; dort stehen Spalte, Leiste, Streifen und Fenster (s. u.).

**Zeichnung: ein Finger zieht einen Rahmen** (Stufe 2 „Gesten“ des CAM-Umbaus, `cam-umbau-entscheidungen.md` Punkt 1 und 10). Die Schalter „Mehrfach“ und „Rahmen“ gibt es
nicht mehr. Ein Finger auf leerer Fläche, in einer Fläche oder auf der Linie eines Teils, das nicht gewählt ist, zeichnet einen gestrichelten Rahmen; beim Ziehen
zeigt der Tisch den Umriss der Teile, die der Rahmen beim Loslassen nähme, und über dem Rahmen ihre Zahl („Kein Teil“, „1 Teil“, „3 Teile“). Beim Loslassen
ersetzt das die Auswahl; ein Rahmen, der nichts berührt, lässt sie los. Ein zweiter Finger, bevor der Rahmen sich bewegt hat, macht daraus ein Zoomen mit zwei
Fingern; danach wirft er den Rahmen nur weg – gewählt wird nichts, ebenso bei einer verlorenen Berührung. **Ein Druck wählt nichts**: erst tippen, dann ziehen; auch ein Druck, der 500 ms oder länger auf der Stelle liegt, ist kein Tipp (er wählt nicht und lässt nichts los).
Nur ein gewähltes Teil (an der Linie, ein Text im Schriftzug, ein kleines Teil überall in seinem Rahmen) oder ein Griff lässt sich fassen; ein gewähltes Teil
nimmt alles Gewählte mit. Die Ansicht bewegen zwei Finger und die vier Knöpfe am rechten Rand des Bildes (wo das Bild höchstens 264 px hoch ist, ein sehr niedriges Fenster, als Reihe unten
rechts): **Hand** – dann schiebt ein Finger die Ansicht, ein Tipp wählt weiter aus –, **Vergrößern**, **Verkleinern**, **Einpassen**. Der Doppeltipp passt ein
und gilt jetzt auf dem ganzen Tisch, auch auf der Linie eines Teils und auf einem Griff (nur nicht auf einem Steg beim Setzen von Stegen von Hand). **Am iPad gibt es keinen Tipp, der ein einzelnes Teil zur Auswahl
hinzufügt**: dafür die Häkchen der Liste, „Alles auswählen“, „Auswahl umkehren“ und ein Rahmen, der ersetzt (Umschalt/Strg bleibt dem Rechner).
**Einstellung je Gerät** – _Einstellungen → Maschine → Ein Finger auf leerer Fläche_: _Rahmen ziehen_ (so ist es überall voreingestellt) oder _Ansicht schieben_. Mit
_Ansicht schieben_ schiebt ein Finger auf leerer Fläche wieder die Ansicht und nur Umschalt/Strg + Ziehen am Rechner zeichnet noch einen Rahmen; zwei Finger,
Mausrad, mittlere Maustaste und die vier Knöpfe zoomen und schieben immer. Die Einstellung gilt nur für dieses Gerät und geht nicht an die anderen Geräte. Beim
_Messen_ und beim Setzen von Haltestegen von Hand zieht ein Finger keinen Rahmen, sondern schiebt die Ansicht (einen Messpunkt oder einen Steg fasst er trotzdem). Am Rechner schiebt
die mittlere Maustaste die Ansicht, das Mausrad zoomt; die Leertaste ist PAUSE und schiebt nichts.
**Geprüft** ist das als Chromium mit Touch-Emulation (echte Berührungen über CDP) und mit der Maus, nicht in Safari auf einem iPad. Beim Auto-Scrollen der mittleren Maustaste ist nur geprüft, dass `pointerdown` `defaultPrevented` trägt (Chromium ohne Bildschirm unter Linux zeigt keins, und schickt nach einem abgebrochenen `pointerdown` auch kein `mousedown` mehr); an einem Windows-Rechner ist es weder gesehen noch nicht gesehen.

**Zeichnung mit dem Finger: Spalte, Leiste, Streifen und Fenster** (Layout M, Stufe 3.2 des CAM-Umbaus; wie es angeordnet ist: DESIGN.md §4 und §5). Im Reiter CAM gibt es kein Bedienfeld neben dem Bild:

- **Die Werkzeugspalte links** (Rechteck, Kreis, Langloch, Text, Datei, Weitere Formen, Messen): **ein Tipp legt die Form sofort, gewählt, auf den Tisch** – kein Ziehen zum Zeichnen. Ein Tipp auf _Weitere Formen_ öffnet ein kleines Menü neben dem Knopf (Ellipse, Stern, Zahnrad, Spirale), ein Tipp daneben schließt es; _Messen_ ist ein Schalter. Die Knöpfe haben kein Wort: **ein langes Drücken (500 ms) zeigt den Namen neben dem Knopf und löst nichts aus** (auch der Tipp beim Loslassen nicht); rutscht der Finger ab, setzt ein zweiter auf oder nimmt iPadOS die Berührung, verschwindet der Name ohne Wirkung. Dasselbe gilt für die Reihen von Symbolknöpfen im Eigenschaftenfenster, für _Auswahl aufheben_, die beiden Symbolknöpfe der Hinweiszeile und – seit der Nachbesserung nach der unabhängigen Prüfung – für die Symbole der oberen Leiste, die vier Knöpfe des Streifens (am iPad hochkant als Symbole), die vier Ansichtsknöpfe und das ✕ der Fenster. **Nicht** für das Auge und das × am Ende jeder Zeile im Fenster _Teile_ und für _Großbild_ im Serienablauf: ihr Name ist nur Beschriftung für Vorleser und – außer beim × – `title`, am Finger nicht zu sehen (DESIGN.md §7, §8; Merkliste `cam-lm9`). Wer die Wörter will, schaltet je Gerät _Einstellungen → Maschine → Beschriftungen zeigen_ ein (auch im Menü _Anzeigen_ des Streifens): dann steht das Wort neben den Knöpfen der Spalte und der Reihen des Fensters; die Spalte wird 168 statt 52 px breit.
- **Die obere Leiste** (eine Zeile): Zurück, Art und Tiefe des Gewählten, Größe, Fräser, Kopie, Löschen, „…“, Rückgängig, Wiederholen. Was bei einem schmalen Fenster nicht passt (am iPad hochkant bei 820 px: Fräser, Kopie, Löschen; das Wort der Tiefe mit Einheit und Marke weicht dem kurzen Wort „Tiefe“ vor dem Feld), lässt die Leiste weg; es steht im Eigenschaftenfenster, das das „…“ öffnet (der Fräser mehrerer Teile zugleich nicht: die Optionen dort gibt es nur bei einer gewählten Gruppe).
- **Der Streifen** unten: die Hinweiszeile (bis zu zwei Zeilen in 44 px; sie nennt eine Funktion nach dem Gebrauch, was ein Modus tut, was im Weg steht – ein Teil, das nicht gefräst wird, eine Gruppe aus Gravur und Fräsen – und sonst, was ein Tipp und ein Zug auf dem Tisch tun), _Fangen_, _Anzeigen_, _Probleme_, _Teile_ und rechts _G-Code erzeugen_ (ein Tipp). Am iPad hochkant (820 px) zeigen _Fangen_, _Anzeigen_, _Probleme_ und _Teile_ nur ihr Symbol.
- **Die Fenster** _Teile_, _Eigenschaften_ und _Probleme_ liegen oben rechts über dem Bild, eins zugleich, mit ✕ zu; sie sind kein Dialog (PAUSE und NOT-HALT bleiben frei, Esc fragt wie überall nach dem Abbruch). Was auf das Fenster trifft, gehört ihm: von seinem Kopf aus zieht kein Rahmen, ein Mausrad darüber zoomt den Tisch nicht (mit Maus und Rad gemessen, und mit Berührung als Touch-Emulation in Chromium in `e2e/ipad.spec.ts`, „the windows by finger“; **an einem echten iPad nicht**). Bei 820 × 1180 verdecken sie den größten Teil der Legende (gemessen mit feinem Zeiger, ein Rechteck gewählt; Merkliste `cam-lm6`) – und das Eigenschaftenfenster, das dort 56 % der Bildbreite ist (416 von 742 px), das Teil, das bearbeitet wird: ein Rechteck von 678 px zu 452 px, einen Kreis ganz (Gegenprüfung an der Fassung vor der Nachbesserung, feiner Zeiger; die Ansicht macht keinen Platz, das Fenster lässt sich nicht verschieben, ein Tipp auf das ✕ schließt es; Merkliste `cam-lm13`).
- **Ein Alarm** liegt als Zeile zwischen Bild und Streifen und deckt weder die Knöpfe des Streifens noch den Fuß eines Fensters; PAUSE, NOT-HALT und der Halten-Knopf „Entsperren“ bleiben erreichbar – bei 820 × 1180 in einer Wegwerfprobe der Lane F1 geprüft (`elementFromPoint`; ihr Zeigerprofil ist nicht festgehalten), nicht an einem echten iPad.
- **Ziele:** 44 px in Spalte, Leiste, Streifen und Fenstern (statt der 56 px, die der Rest der App mit dem Finger unter 1024 px hat); PAUSE und NOT-HALT bleiben 56 px.

**Geprüft** ist das in Chromium: das lange Drücken per Berührung über CDP (an der Spalte erscheint der Name, nichts wird hinzugefügt, ein Tipp fügt hinzu, ein zweiter Finger oder ein Abrutschen nimmt den Namen weg; am „…“ der Leiste und an „Teile“ des Streifens erscheint er und nichts öffnet sich: `e2e/camchrome.spec.ts`, Projekt `tablet`) und mit der Maus (auch am Einpassen-Knopf und am ✕ eines Fensters); die übrigen Knöpfe nur in einem jsdom-Test mit einem Zeigerablauf (`test/camLongPress.test.tsx`). **Nicht geprüft:** ein echtes iPad und Safari – ob iPadOS beim langen Drücken ein Menü oder eine Lupe zeigt (`-webkit-touch-callout` steht in `theme.css`, `contextmenu` wird auf der Spalte verhindert: gelesen, nicht gesehen), ob 44 px mit dem Finger reichen, die Fenster mit dem Finger am echten Gerät, die Auswahlliste des Systems und der Zahlenblock im Fenster (Merkliste `cam-lm10`).

Ein kurzer Tipp gibt dem gewählten Werkzeug (_Hinfahren_, _Nullpunkt_, _Messen_, _Spannmittel_)
einen Punkt – nie das Ende eines Schiebens oder Zoomens. **Das Werkzeug _Nullpunkt_ legt nur das
Ziel fest** (seit Stufe 4 des CAM-Umbaus): geschrieben wird der Nullpunkt in der Karte „Nullpunkt
setzen“ mit einem Halten (_Nullpunkt aufs Ziel setzen_, ohne Hinfahren), nicht vom Werkzeug im Bild;
wo die Karte nicht auf dem Schirm ist, führt ein Tipp auf „Zur Karte „Nullpunkt setzen““ dorthin und
schreibt nichts. Was schon auf dem Bild liegt, lässt sich mit dem Finger nehmen: ein Messpunkt, das
Ziel des Nullpunkt-Werkzeugs, eine Spannmittel-Markierung (Fläche verschiebt, Ecke ändert die
Größe). Daneben schiebt derselbe Finger wie immer die Ansicht. In der Lupe des Nullpunkt-Werkzeugs
verschiebt Ziehen das Ziel fein (12-fach untersetzt). Gesehen am Gerät ist das nicht: die Fälle
dieser Stufe (`e2e/zero.spec.ts`, der Touch-Fall „the zero by fingertip …“ in `e2e/ipad.spec.ts`) liefen in
Chromium (Touch über CDP; das Projekt `ipad` 49 von 49) vor der Nachbesserung nach der unabhängigen
Prüfung und noch einmal danach (E3: `zero.spec.ts` 6 von 6 auf tablet und desktop, `ipad` 49 von 49,
auf dem Baum vor Checkpoint 4 (61da92b), der die Zeile des Werkzeugs „Setzen in der Karte …“ um die Wahl
der Karte erweitert hat); der ganze e2e-Lauf auf dem Baum mit Checkpoint 4 (3.12.2026, 61da92b) ließ `zero.spec.ts`
auf tablet und desktop und das Projekt `ipad` (49 von 49 Fällen) noch einmal laufen, alle grün
(Zahlen: `CLAUDE.md`, „Commands“, Zeile „Gate of Stage 4“); ein echtes iPad steht aus.

Die **Schnellsuche** liegt unter der Kopfzeile, nicht darüber: NOT-HALT bleibt sichtbar und ein
Tipp. Mit der Bildschirmtastatur schrumpft sie auf den freien Teil, die Treffer bleiben über der
Tastatur. Hochkant zeigt die Kopfzeile nur die Lupe. Tastenkürzel zeigt die App erst, wenn eine
Tastatur da ist (Maus oder erster Tastendruck einer angesteckten Tastatur) – dann gelten `Cmd+K`,
`1`/`2`/`3`, `T`/`K`/`D`, `E` und `?` wie am Laptop.

**Keine Geste bewegt die Maschine.** Bewegung gibt es nur über die Jog-Tasten, den Joystick und
Halten-Tasten. Alles, was gehalten wird, lässt los, sobald der Finger abrutscht, ein zweiter Finger
aufsetzt, iPadOS die Berührung übernimmt (z. B. Wischen vom Rand) oder die App in den Hintergrund
geht. NOT-HALT reagiert beim Aufsetzen des Fingers und bleibt auch mit Bildschirmtastatur sichtbar.

## Bildschirm anlassen

Browser bieten das offizielle „Bildschirm anlassen“ nur auf https-Seiten an; die App kommt vom Pi
aber über http. Deshalb spielt sie, solange die Maschine verbunden ist, ein **stilles, unsichtbares
Video** ab – das hält das iPad wach. Es startet mit der ersten Berührung nach dem Verbinden.
_Reiter Einstellungen → Verbindung_ zeigt, was gerade gilt.

- Läuft Musik oder ein Hörbuch auf dem iPad, kann das stille Video sie unterbrechen.
- Sicher und ohne Trick: am iPad _Einstellungen → Anzeige & Helligkeit → Automatische Sperre → Nie_
  (für die Werkstattzeit).
- Abschalten: _Reiter Einstellungen → Maschine → Werkstatt → Bildschirm anlassen, solange verbunden_.

## Was die App ohne https nicht kann – und was https kosten würde

Ohne https gibt es zwei Dinge nicht: das offizielle „Bildschirm anlassen“ (ersetzt durch das Video)
und den **Start ohne Netz** (ein „Service Worker“ dürfte die App auf dem iPad zwischenspeichern).
Ohne Pi und WLAN lässt sich die Maschine aber ohnehin nicht bedienen; ein eingebauter Service
Worker, der nie laufen darf, wäre nur toter Code. Deshalb gibt es ihn nicht.

https auf dem Pi wäre ein eigener, späterer Schritt:

1. Eigene Zertifizierungsstelle anlegen (z. B. mit [mkcert](https://github.com/FiloSottile/mkcert)
   am PC) und damit ein Zertifikat für `lowrider.local` **und** die IP-Adresse des Pi ausstellen
   (gültig höchstens 825 Tage, dann erneuern).
2. Das Stammzertifikat aufs iPad bringen (AirDrop oder Download), unter _Einstellungen → Profil
   geladen_ installieren und unter _Allgemein → Info → Zertifikatsvertrauenseinstellungen_
   einschalten.
3. Der Companion müsste https/wss sprechen – und **alles** durchreichen, was heute direkt per http
   läuft: den Kamera-Stream (Port 8081), das Hochladen auf die SD-Karte des Jackpot und die
   direkte Verbindung zum Jackpot. Von einer https-Seite aus blockiert der Browser jede
   http/ws-Verbindung ins Werkstattnetz; „direkt mit dem Jackpot verbinden“ ginge dann nicht mehr.

Gewinn: garantiertes Wachbleiben, Start der Oberfläche ohne Netz, die iPad-Kamera als Bildquelle.
**Empfehlung: vorerst nicht.** Der Aufwand (Zertifikate pflegen, Durchreichen bauen) und das
Risiko, sich bei abgelaufenem Zertifikat an der Maschine auszusperren, stehen in keinem Verhältnis
zum Gewinn. Wer das garantierte Wachbleiben braucht, bekommt es einfacher über die iPad-Einstellung
oder später über die native Hülle ([apps/ios](../apps/ios/README.md)).

## Technik in Kürze

- Symbol: `apps/control/icons/icon.svg`; `pnpm icons` erzeugt daraus die PNGs und Startbilder in
  `apps/control/public/` (eingecheckt). Safari holt Symbol und Manifest als **Dateien neben der
  Seite** – sie stecken nicht in der einen HTML-Datei. Aus `file://` geöffnet funktioniert die App
  wie bisher, nur ohne Symbol.
- Gesten: `apps/control/src/lib/gesture.ts` (eine Schicht für Tisch und Kamera, getestet in
  `test/gesture.test.ts`), Halten-Register `lib/holds.ts`, Tastatur/Standalone `lib/platform.ts`.
  Was ein Druck auf dem Tisch der Zeichnung nimmt: `lib/camPress.ts` (`pressTakes`, getestet in `test/camPress.test.ts`); die Ansichtsknöpfe: `components/ViewCluster.tsx`,
  `lib/viewControl.ts`; die Geräte-Einstellung: `components/OneFingerCard.tsx`.
  Das lange Drücken auf einem Symbolknopf: `lib/longPress.ts` (rein, getestet) und `ui/name-hint.tsx` (`SymbolButton`); das Layout im CAM: `components/cam/*`, `styles/camchrome.css`.
- Schnellsuche: Tabelle `lib/commands.ts`, Vergleich `lib/search.ts`, Tasten `lib/shortcuts.ts`,
  Oberfläche `components/Find.tsx` (eine Zelle im Raster der App, deshalb folgt sie der Tastatur).
- Touch-Tests: `apps/control/e2e/ipad.spec.ts` (Playwright-Projekt `ipad`, Chromium mit echter
  Mehrfinger-Eingabe; **die Fälle, die das Panel des CAM antippten** – die Zeichnung „mit dem Finger“, Schriftart, Farben, Raster, Zahlenblock im Panel –, **sind für das Layout M umgeschrieben** (nach dem Bericht der Lane W2c: 49 Fälle im Projekt `ipad`, grün auf einer privaten Fassung, Chromium mit Touch-Emulation; hier nicht erneut gelaufen); Gates der Stufe 3.2: im vollen e2e-Lauf auf dem endgültigen Baum bestand das Projekt `ipad` mit 49 von 49 Fällen; das ganze Gate steht in `CLAUDE.md`, „Commands“). Safari selbst wird dort nicht getestet. Die Fälle, die die alten Schalter
  „Mehrfach“ und „Rahmen“ antippten oder ein Teil durch Drücken wählten und zugleich schoben, sind für die neuen Gesten umgeschrieben; die ganze Datei lief mit 50 von 50 Fällen im Projekt `ipad`
  auf einem privaten Build der Fassung vor der Korrekturrunde der Stufe 2 (Chromium mit Touch-Emulation), danach lief der ganze e2e-Lauf auf dem endgültigen Baum (878 bestanden, 0 Fehler, 8 projektgebunden übersprungen; Chromium mit Touch-Emulation, kein echtes iPad). Die Fälle
  decken: ein Tipp wählt ein Teil allein (kein Tipp fügt hinzu), die Haken der Liste, „Alles auswählen“ und „Auswahl umkehren“ fügen hinzu, ein Finger auf einem gewählten Teil schiebt alles Gewählte,
  ein Finger auf Leerem oder auf der Linie eines nicht gewählten Teils zieht den Rahmen (die Treffer stehen beim Ziehen in `data-drawing-marquee-hits`, beim Loslassen ersetzt der Rahmen die Auswahl, ein Rahmen
  über nichts lässt sie los; ein zweiter Finger vor und nach der Bewegung, eine verlorene Berührung) und die Einstellung „Ansicht schieben“. Die Zahl am Rahmen („Kein Teil“, „n Teile“) ist nur auf
  das Bild gemalt und dort nicht geprüft. Die Hand per Berührung hat keinen Fall im Projekt `ipad`, sondern einen in `e2e/viewcluster.spec.ts` (Projekt `tablet`);
  die Ansichtsknöpfe und die Einstellung haben außerdem `e2e/viewcluster.spec.ts` und `e2e/onefinger.spec.ts`, bisher nur auf privaten Builds gelaufen.
