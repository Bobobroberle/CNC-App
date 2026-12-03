# DESIGN.md – UX-/HMI-Guide LR4-Steuerung (CNC-Steuerung + CAM)

> Verbindliche Gestaltungs- und Bedienregeln für dieses Projekt. Gilt für jede neue oder geänderte Oberfläche.
> Widerspricht eine Anforderung diesem Guide: **erst nachfragen, nicht eigenmächtig abweichen.**
>
> **Stand:** Der Betreiber hat entschieden, die fünf festen Schritte durch **sechs Bereiche** zu ersetzen (§3.2). Dieser
> Guide beschreibt das Zielbild; der Umbau läuft in Stufen (`docs/umbau-guide.md`, Abschnitt „Umbau 2“). **Stufen 1 und 2 sind
> im Code** (sechs Reiter, das CAM als eigener Bereich, keine Kette „Weiter“, keine Taste dafür; im CAM seit Stufe 3.2 eigene Leisten auf dem Bild statt
> Aktionsleiste und Panel, §4); **Stufe 3 (angedockte Hauptaktion) ist gebaut** – das Dock sitzt an den Karten, die eine Hauptaktion haben (siehe
> `docs/umbau-guide.md`).
>
> Das CAM wird in Stufen zu einer CAD-artigen Bedienung umgebaut (`docs/cam-umbau-entscheidungen.md`). **Stufe 2 „Gesten“ des CAM-Umbaus ist gebaut:** §4, §5, §7 und §8 sagen, was sich
> am Tisch des CAM ändert (Rahmen statt der Schalter „Mehrfach“ und „Rahmen“, vier feste Ansichtsknöpfe).
> **Stufe 3.1 des CAM-Umbaus (die Legende des Tisches und die Ergebnislinie „Fertige Kontur“) ist gebaut:** §5 und §7 („Linien auf dem Tisch“) sagen es.
> **Stufe 3.2 des CAM-Umbaus („Layout M“: Werkzeugspalte, obere Leiste, Streifen, Fenster, Zielgröße 44 px im CAM) ist gebaut:** §0, §3.2, §4, §5, §7, §8, §10 und §11 beschreiben es, wie es gebaut ist.
> Die Gates dieser Stufe: `pnpm check` grün (Typprüfung, Bau, Abdeckung aller Pakete; Unit-Suite von `control` 233 Dateien / 3182 Tests); der ganze e2e-Lauf (`pnpm e2e --trace off`, Chromium ohne GPU, zwei Worker) auf dem Baum der letzten Nachbesserung: **939 Fälle, 930 bestanden, 1 fehlgeschlagen, 8 durch ihre Projektbedingung übersprungen, 1,2 h** (tablet 443 / 0 / 2, desktop 438 / 1 / 6, `ipad` 49 / 0 / 0). Der eine Fehler, `e2e/strips.spec.ts:415` auf desktop (Zeitrauschen der Pi-Uhr 11,5 ms gegen eine Grenze von 8,5), lief einzeln auf einer privaten Fassung dreimal grün (Pi 1,6–1,7 ms) – gelesen als Last von zwei Workern auf 4 CPUs, nicht als Mangel, im vollen Lauf nicht wiederholt. Einzelheiten und der Weg dorthin: `CLAUDE.md`, „Commands“. Zur Freigabe nach §11.3: Layout M ist die Wahl des Betreibers (Entscheidung 7 der Entscheidungsdatei, aus den Entwürfen A, B und C gemischt). **Nicht von ihm
> bestätigt, Annahmen des Baus** (`docs/cam-umbau-entscheidungen.md`, „Stufe 3.2 – gebaut“): das Panel im CAM zu und Teile, Eigenschaften und Probleme als Fenster auf Wunsch, die Ausnahme „Symbole ohne Wort“ in §7
> mit ihren Wegen zum Namen, 44 px nur im CAM. Lehnt er eine davon ab, ist sie hier und dort zuerst zu ändern.
>
> **Stufe 3.3 des CAM-Umbaus (eine Karte „Auswahl“ für jede Auswahl aus mehreren Teilen, das Raster als eine starre Gruppe, eine Zeile je Gruppe in der Teile-Liste, die Reihenfolge der Schnitte als Block) ist gebaut:** §4, §5, §7, §8 und §11 sagen, was sich dadurch ändert.
> **Stufe 3.3:** `pnpm check` grün (Unit-Suite von `control` 238 Dateien / 3337 Tests); der ganze e2e-Lauf auf dem endgültigen Baum 971 Fälle, 963 bestanden, 0 fehlgeschlagen, 8 durch ihre Projektbedingung übersprungen, 1,2 h (tablet 459 / 0 / 2, desktop 455 / 0 / 6, `ipad` 49 / 0 / 0) – Einzelheiten und Grenzen: `CLAUDE.md`, „Commands“. **Die starre Gruppe für ein Raster hat der Betreiber am 2.12.2026 entschieden** („Ja, Raster starre Gruppe. Leg los“); alles andere an dieser Stufe sind
> **Annahmen des Baus, nicht von ihm bestätigt** (`docs/cam-umbau-entscheidungen.md`, „Stufe 3.3 – gebaut“) – lehnt er eine ab, ist sie hier und dort zuerst zu ändern.
>
> **Stufe 4 des CAM-Umbaus (das Nullpunkt-Modell: die beschriftete Nullpunkt-Marke auf dem Tisch, ein Ablauf mit einer Schreibstelle, Halten statt Tippen, „Bezugspunkt der Zeichnung“ im Menü „Anzeigen“) ist gebaut (2.12.2026) und am 3.12.2026 auf dem Baum 61da92b gegated:** §4, §5, §6.4, §7, §9 und §11 sagen, was sich dadurch ändert. (Nicht zu verwechseln mit der älteren „Stufe 4“ des Umbaus des CAM-Panels in `docs/umbau-guide.md`.)
> **Stufe 4:** `pnpm check` grün auf 61da92b (Unit-Suite von `control` 245 Dateien / 3567 Tests; die vier Bibliotheken unangetastet bei 100 %); der ganze e2e-Lauf (`pnpm e2e --trace off`, Chromium ohne GPU, zwei Worker) auf demselben Baum am 3.12.2026: **997 Fälle, 989 bestanden, 0 fehlgeschlagen, 0 unbeständig, 8 durch ihre Projektbedingung übersprungen, 1,2 h** (tablet 472 / 0 / 2, desktop 468 / 0 / 6, `ipad` 49 / 0 / 0) – Einzelheiten und Grenzen: `CLAUDE.md`, „Commands“, Zeile „Gate of Stage 4“. Die Commits der Stufe (0e0cad6, 2c38c92, 4fcbeb8, 61da92b und der Docs-Checkpoint 3f9dd5b, der nach dem gegateten Baum liegt) heißen in ihren Nachrichten „WIP“ (alle außer 2c38c92 mit dem Zusatz „NOT gated“) und bleiben, was sie waren; das Gate lief auf 61da92b. Vor dem Gate liefen die Specs der Stufe in privaten Läufen der e2e-Lanen (tablet, desktop, `ipad`): E1 und E2 vor, E3 nach den Änderungen der Nachbesserung nach der unabhängigen Prüfung (Malreihenfolge der Marke, Platz des Maschinen-Wortes, die Karte „Nullpunkt setzen“ mit ihren Beschriftungen, die Breite des Menüs „Anzeigen“). Bei E1 war alles grün nach Reparaturen von drei Specs, und ein Lauf bei 820 × 1180 fand einen Fehler im Werkzeug „Nullpunkt“, der behoben wurde (Merkliste `cam-zero18`); bei E3 waren 146 grün in der Gruppe `zero` (die sechs Fälle von `zero.spec` und von `zeromark.spec` mit dem Pixelfall und die Pixelspecs, die den Tisch abtasten), 98 grün und 2 durch ihre Projektbedingung übersprungen in `camchrome find snap`, 190 grün in `control steps jigs series flip` (nachdem zwei Fälle von `control.spec` repariert waren, die noch die alte Zeile des Werkzeugs lasen) und 49 im Projekt `ipad`. E4 hat die behobenen Zustände auf Bildschirmfotos angesehen (dunkel und hell, deutsch, einmal englisch). **Der ganze Lauf ließ dann die ganze Suite laufen – auch die Specs, die seit der Nachbesserung keine Lane hatte laufen lassen (E3 ließ sie nicht laufen) – und führte den Checkpoint 4 (61da92b) durch die Specs, die ihn lesen:** `camchrome.spec` liest die Zeile der Lage mit den festen Leerzeichen als einfache, `zero.spec` und `control.spec` finden `zero-in-card`. **Nicht beantwortet hat er:** keine Spec prüft die einmalige Neulesung von `$G` und `$#` nach einer G5x-Zeile, keine Spec liest die Worte von `zero-in-card`, und kein Auge hat die zwei Änderungen des Checkpoints 4 gesehen (die Zeile des Werkzeugs, die die Wahl der Karte nennt, und die Zeile der Lage mit festen Leerzeichen); weiter nicht gelaufen: ein echtes iPad, Safari, eine GPU, Windows, Berührung über das Projekt `ipad` hinaus, englische Texte und das helle Thema über das hinaus, was E4 angesehen hat. Was die Läufe ergaben, steht in `CLAUDE.md`, „Gate of Stage 4“. **Entschieden hat der Betreiber nur die Entscheidung 5 der Entscheidungsdatei** (zwei Nullpunkte, ein beschriftetes Achsenkreuz, Halten statt Tippen, das CAM-Werkzeug „Bezugspunkt der Zeichnung“ zeigt nur); alles andere an dieser Stufe sind
> **Annahmen des Baus, nicht von ihm bestätigt** (`docs/cam-umbau-entscheidungen.md`, „Stufe 4 – gebaut“, (29) bis (34)) – lehnt er eine ab, ist sie hier und dort zuerst zu ändern.

---

## 0. Kontext

- **Maschine:** V1E LowRider v4, Jackpot-Controller mit FluidNC, optional 4. Achse (Drehachse, A).
- **Companion-Rechner:** Raspberry Pi 4 mit Kamera zur Werkstückerfassung.
- **Bedienorte:** (1) Windows-Rechner mit Maus und Tastatur: Jobvorbereitung, Zeichnen und Bedienen; (2) vielleicht später ein iPad (Finger statt Maus); (3) Smartphone nur zur Überwachung. **Einen Touchscreen an der Maschine gibt es nicht** (Betreiber, 1.12.2026): die Angabe von früher (800 × 600, mit Handschuhen) war eine Annahme dieses Guides, nicht seine. Werkstatt: Licht und Spiegelungen, Blick aus 1–2 m (ebenfalls eine Annahme des Guides, vom Betreiber nicht bestätigt).
- **Nutzer:** vom Einsteiger bis zum Profi – **eine** Software mit kontextabhängiger Tiefe, keine getrennten Versionen.

---

## 1. Leitbild und Prinzipien

**Einfacher Einstieg. Professionelle Tiefe.**
Die Maschine darf technisch komplex sein – die Bedienung spiegelt die Einfachheit der Aufgabe, nicht die Komplexität der Technik. Vorbilder: die geführte, visuelle Einfachheit von **DATRON next** und die Pragmatik von **Estlcam** (siehe §12).

1. **Aufgabe statt Funktion.** Navigation folgt den Arbeitsschritten des Nutzers, nicht der Software- oder Maschinenstruktur.
2. **Ein Ziel pro Screen, eine Primäraktion.** Jeder Screen beantwortet eine Frage; genau eine primäre Schaltfläche, immer unten rechts.
3. **Zeigen statt eintippen.** Visuelle Auswahl (Kamerabild, 3D-Ansicht, Werkstück antippen) zuerst; Zahlenfelder nur zur Feinkorrektur.
4. **Wichtiges zuerst, Details bei Bedarf.** Bedientiefe wächst mit der Aufgabe (§2).
5. **Konsistenz.** Gleiche Komponenten, Farben und Interaktionsregeln überall (§10).
6. **Fehler verhindern statt melden.** Ungültige Eingaben gar nicht erst zulassen, Folgen vorher zeigen, Korrekturen immer ermöglichen.
7. **Sicherheit sichtbar.** Maschinenzustand jederzeit erkennbar, keine Bewegung ohne explizite Aktion, Pause immer erreichbar (§6).
8. **Lernen durch Benutzen.** Die Bedienung erschließt sich ohne Handbuch; Hilfe ist kontextbezogen („?“), nicht vorgeschaltet.

---

## 2. Bedientiefe: Einfach · Erweitert · Experte

Keine globalen Benutzerstufen und kein Login-Rollensystem. Tiefe wird **pro Bereich** aufgeklappt; die Software merkt sich den zuletzt gewählten Zustand je Bereich.

| Ebene | Was sichtbar ist | Umsetzung |
|---|---|---|
| **Einfach** (Standard) | Geführte Schritte, empfohlene Werte, reduzierte Auswahl, Grafik | Default-Ansicht jedes Panels |
| **Erweitert** | Wichtige Prozessparameter (Drehzahl, Vorschub, Zustellung …) | Abschnitt „Mehr Optionen“ im Panel |
| **Experte** | Alle Parameter, Spezialoptionen, direkte Konfiguration, G-Code/MDI | „Alle Parameter“ bzw. Konsole |

**Beispiel Werkzeug:** Einfach = Werkzeug grafisch wählen, Empfehlung sehen, „Übernehmen“ · Erweitert = Drehzahl, Vorschub, Zustellung · Experte = alle Werte inkl. Spezialoptionen.

Regeln: Empfohlene Werte sind immer vorbelegt und als „empfohlen“ markiert. Abweichungen von Empfehlungen werden sichtbar (z. B. Punkt am Feld), nicht verhindert. Assistenten lassen sich überspringen, wenn es fachlich und sicherheitstechnisch zulässig ist.

---

## 3. Informationsarchitektur

### 3.1 Start (Dashboard)

Einstiegsscreen und Arbeitsoberfläche, keine Funktionssammlung. Beantwortet drei Fragen:
**Wie ist der Maschinenzustand? Was ist als Nächstes zu tun? Wie erreiche ich meine wichtigste Aufgabe?**
Er reagiert kontextabhängig (z. B. nach Unterbrechung: „Job fortsetzen“; bei Alarm: Lösungsweg zuerst). Inhalt in §5.

### 3.2 Bereiche (Reiter)

```
Start │ Job │ Zeichnen/CAM │ Einrichten & Fahren │ Fräsen │ Service │ Einstellungen
```

Im Reiter stehen kurze Namen: **Job · CAM · Einrichten · Fräsen · Service · Einstellungen**. Bis 1100 px behält nur der aktuelle Reiter sein Wort, die anderen sind ihr Zeichen (mit Namen für Screenreader).

Keine vorgegebenen Schritte: jeder Bereich wird je nach Absicht angewählt. Im Bereich sieht man nur das, was dort gebraucht wird.

| Bereich | Leitfrage | Enthält |
|---|---|---|
| **Job** | Was mache ich? | Datei/Programm wählen, Zuletzt verwendet, SD-Karte, Werkstück |
| **Zeichnen/CAM** | Was zeichne ich? | Das CAM mit Werkzeugspalte, oberer Leiste und Streifen auf dem Bild; Teile, Eigenschaften und Probleme als Fenster auf Wunsch (Statusleiste mit PAUSE und NOT-HALT bleibt) |
| **Einrichten & Fahren** | Wo liegt das Werkstück? | Kamerabild, Nullpunkt, Antasten, Ausrichten, Jog |
| **Fräsen** | Passt es und läuft es gut? | Ansicht *Prüfen* (Startklar-Liste, Simulation, Werkzeuge des Jobs) und Ansicht *Fräsen* (Fortschritt, Overrides, Pause/Abbruch) |
| **Service** | Was sagt die Maschine? | Diagnose, Meldungen, Historie, Kalibrieren |
| **Einstellungen** | Wie ist alles eingerichtet? | Verbindung, Maschine, Kamera, Experte |

- Jeder Bereich zeigt seinen Zustand (✓ erledigt · ⚠ Warnung · ✕ blockiert · ○ offen), wo es einen gibt – gelesen aus der einen Startklar-Liste: ein Punkt gehört zu dem Bereich, in dem man ihn behebt.
- Bereiche sind frei anwählbar. Der **Start** in „Fräsen“ bleibt gesperrt, solange etwas **blockiert** (z. B. Verfahrweg verletzt, solange `soft_limits` in der Steuerung aus sind); Warnungen werden einmal bestätigt.
- Es gibt **keine Kette „Weiter: …“** und keine Taste dafür: kein Bereich schlägt den nächsten vor. Der Startbildschirm bleibt als Übersicht und behält seine Empfehlung „Als Nächstes“. In der Ansicht *Prüfen* steht unten rechts nichts, solange kein Job läuft oder wartet; zum Fräsen wechselt der Unterreiter.
- Die Werkzeugliste und die Konsole (nur Experten) liegen im Hauptmenü.

### 3.3 Nebenbereiche (außerhalb der Reiter)

| Bereich | Zugang | Zweck |
|---|---|---|
| **Jog / Manuell** | Einblendbares Panel aus jedem Bereich außer Zeichnen/CAM | Achsen fahren, Schnellaktionen |
| **Werkzeugliste** | Hauptmenü | Werkzeuge anlegen/pflegen (Schnittwerte je Werkzeug) |
| **Konsole** | Hauptmenü, nur Experten | G-Code/MDI, Rohlog |

Service und Einstellungen sind Bereiche (§3.2), keine Nebenbereiche mehr.

Die klassischen Rollen (Bediener, Einrichter, Service, Admin) sind hier **Aufgabenbereiche**, keine Berechtigungen: Bedienen = Fräsen · Einrichten = Job, Zeichnen/CAM, Einrichten & Fahren · Service = Service · Konfiguration = Einstellungen.

### 3.4 Regeln

- Maximal **2 Navigationsebenen**; Häufiges in höchstens 2 Taps erreichbar.
- Standort immer erkennbar (Reiter-Markierung bzw. Bereichstitel).
- Keine Hamburger-Menüs für Kernfunktionen; höchstens **ein** Dialog gleichzeitig.
- Fachbegriffe nur, wo sie für die Aufgabe nötig sind.

---

## 4. App-Shell und Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ STATUSLEISTE: Zustand │ X Y Z A │ Spindel │ Vorschub │ Verbindung  │
│                                         Meldungen ⚑   [ PAUSE ]  │
├──────────────────────────────────────────────────────────────────┤
│ REITER (Bereiche), der aktive markiert                           │
├────────────────────────────────────────────┬─────────────────────┤
│ HAUPTFLÄCHE (≥ 60 % Breite)                │ KONTEXT-PANEL       │
│ 3D-/2D-Ansicht, Kamerabild, Listen         │ Eigenschaften,      │
│                                            │ Hinweise, Tiefe §2  │
├────────────────────────────────────────────┴─────────────────────┤
│ AKTIONSLEISTE: [Jog ▸] sekundäre Aktionen …        [ PRIMÄR → ]  │
└──────────────────────────────────────────────────────────────────┘
```

- **Statusleiste** auf jedem Screen identisch. **PAUSE** (Vorschub halten) oben rechts, nie verdeckt, nie deaktiviert, solange sich etwas bewegt.
- **Kontext-Panel** einklappbar; die Visualisierung hat Vorrang.
- **Aktionsleiste:** links sekundär (Jog), rechts die Primäraktion des Bereichs, **wo es eine gibt** („G-Code öffnen“ in Job, „Fräsen starten“/„Fortsetzen“ in Fräsen); Einrichten, Service und Einstellungen haben keine. Im **Zeichnen/CAM** gibt es keine Aktionsleiste, keinen Jog-Knopf und **kein Kontext-Panel neben dem Bild** (nur der Serienablauf hat dort noch eins, mit „Großbild“, das es nur dort gibt). Die Bühne zeigt dort nur den Tisch mit der Zeichnung; keine Bühnenwerkzeuge, keine Kamera-Einblendung, keine Laufleiste. Statt der Aktionsleiste und des Panels liegen **angedockt um das Bild** – Zeilen und Spalte eines Rasters; Spalte, Leiste und Streifen liegen nicht über dem Bild, kein Griff und kein Einpassen braucht für sie einen Rand – (siehe das zweite Bild unten):
  - die **Werkzeugspalte** links (Zeichenwerkzeuge als Symbole, §5),
  - die **obere Leiste**, eine Zeile in jedem Zustand gleich hoch (Zurück · Art und Tiefe des Gewählten · Größe · Fräser · Kopie · Löschen · „…“ · Rückgängig · Wiederholen),
  - der **Streifen** unten (Hinweiszeile · Fangen · Anzeigen · Probleme · Teile, rechts am Ende die Primäraktion des Bereichs, „G-Code erzeugen“; §1 Prinzip 2 gilt damit auch dort),
  - die **vier Ansichtsknöpfe** über dem Bild am rechten Rand (§5).

  **Teile, Eigenschaften und Probleme sind Fenster** über dem Bild, oben rechts, klar von den Ansichtsknöpfen: höchstens eins zugleich, mit ✕ zu, kein Dialog (kein Fokusfang, keine Taste gehört ihnen – Esc fragt weiter nach dem Abbruch –, PAUSE und NOT-HALT bleiben frei). Ein Fenster nimmt, was auf es trifft: von seinem Kopf aus zieht kein Rahmen, ein Mausrad darüber zoomt den Tisch nicht. Es liegt über dem Bild **und über der Legende** (`.cam-pic .float-window`, Absicht der Umsetzung); wie viel der Legende es verdeckt, steht unter „Bekannt und nicht geprüft“ am Ende dieses Abschnitts. PAUSE und NOT-HALT und die kritische Meldung bleiben. **Der Alarm** liegt als eigene Zeile des Rasters zwischen Bild und Streifen: das Bild gibt ihm den Platz (die Fenster, ein Anteil der Bildhöhe, schrumpfen mit), und er deckt weder die Knöpfe des Streifens noch den Fuß eines Fensters – als Banner über der Bühne tat er beides, gemessen von der unabhängigen Prüfung; die Meldungen (Toasts) rücken solange an den oberen Rand des Bildes, damit sie seine Worte nicht decken. Sein Halten-Knopf „Entsperren“ behält den Token der App (`--target` 3 rem, mit dem Finger unter 1024 px 3,5 rem), nicht die 44 px des CAM; `e2e/camchrome.spec.ts` verlangt dafür `SAFETY_MIN`, die Wegwerfprobe bei 820 × 1180 maß 64 px.

Im **Zeichnen/CAM** sieht die Shell so aus (Skizze; Spalte: Rechteck, Kreis, Langloch, Text, Datei, Weitere Formen, Messen – die vier Knöpfe rechts: Hand, Vergrößern, Verkleinern, Einpassen):

```
┌──────────────────────────────────────────────────────────────────┐
│ STATUSLEISTE (wie oben)                                          │
├──────────────────────────────────────────────────────────────────┤
│ REITER, „CAM“ markiert                                           │
├─────┬────────────────────────────────────────────────────────────┤
│ [ ] │ ‹ │ Art · Tiefe │ Größe │ Fräser │ Kopie │ Löschen │ … │↶ ↷│
│ ( ) ├────────────────────────────────────────────────────────────┤
│ (_) │ Legende                            ┌ Fenster ─ x ┐     [H] │
│ T   │                                    │ Teile oder  │     [+] │
│ ^   │ BILD (der Tisch)                   │ Eigenschaf- │     [-] │
│ ... │                                    │ ten oder    │     [E] │
│ ──  │                                    │ Probleme    │         │
│ <-> │                                    └─────────────┘         │
│     ├────────────────────────────────────────────────────────────┤
│     │ Hinweiszeile   Fangen Anzeigen Probleme Teile [G-Code erz.]│
└─────┴────────────────────────────────────────────────────────────┘
```

| Breite | Verhalten |
|---|---|
| ≥ 1280 px | Volle Shell |
| 1024–1279 px | Kontext-Panel schmaler, einklappbar |
| 600–1023 px (iPad hochkant, schmale Fenster) | Panel als Bottom Sheet, Reiter als Icons + Name des aktuellen |
| < 600 px (Smartphone) | Nur Überwachung: Status, Fortschritt, Kamerabild, Pause, Abbruch |

**Im Zeichnen/CAM gilt von 600 px an ein Layout** (Spalte, obere Leiste, Streifen, Fenster über dem Bild); ein Bottom Sheet gibt es dort nicht; die Zeilen oben („Panel“, „Kontext-Panel“, Bottom Sheet) gelten dort nur für den Serienablauf, dessen Panel unter 1024 px oder hochkant ein Sheet ist. Wo es eng wird, lassen obere Leiste und Streifen Teile weg, nie quetschen sie (eigene Container-Abfragen, nicht die Bildschirmbreite; gemessen, Beschriftungen aus):

| Fensterbreite (Beispiele) | obere Leiste (Breite der Leiste = Fenster − 94 px) | Streifen (Breite seines Inhalts = Fenster − 94 px; sein Kasten mit den 16 px Rand ist Fenster − 78 px breit) |
|---|---|---|
| 1280 | alles, auch der Fräser (über 1170 px) | Wörter (über 832 px) |
| 1138 | ohne Fräser (er steht im Fenster Eigenschaften: bei einem Teil in dessen Block, bei mehreren in der Karte „Auswahl“) | Wörter |
| 1024 | ohne Fräser, Kopie und Löschen (≤ 952 px; beide stehen im Fenster) | Wörter |
| 820 | dazu steht statt des Wortes der Tiefe mit Einheit und Marke das kurze Wort „Tiefe“ (≤ 848 px; der Name des Feldes bleibt ganz) | nur Symbole (Fangen, Anzeigen, Probleme, Teile); „G-Code erzeugen“ behält sein Wort; „Probleme“ ist 34 px breiter als sein Symbol (Platz für die Zahl) |
| 700 | dazu ohne Größe (≤ 723 px; sie steht im Fenster) | nur Symbole |

Quelle: `e2e/camchrome.spec.ts` (fünf Breiten, fünf verschiedene Stufen der Leiste; Wörter oder Symbole des Streifens – die Spec vergleicht dort den Kasten des Streifens mit 832 px, 16 px mehr als der Inhalt, den die Abfrage `@container camstrip` liest; bei den fünf Breiten entscheidet das nichts) und die Kommentare von `styles/cambar.css` und `styles/camchrome.css`. Mit „Beschriftungen zeigen“ ist die Spalte 116 px breiter (168 statt 52 px), die Stufen greifen rechnerisch entsprechend früher. Die Stufen der Leiste liegen bei 1170 / 952 / 848 / 723 px; was die Zeile in der jeweiligen Stufe braucht, ist gemessen (Breite des Inhalts, Chromium ohne GPU, Rechteck, Ellipse und Langloch gewählt, `test/cambarCss.test.ts`, 8 px Reserve je Schwelle): 1162 px mit allem, 944 ohne Fräser, 840 ohne Kopie und Löschen, 715 mit dem kurzen Wort „Tiefe“ (englisch 721), 495 ohne Größe (englisch 501) – die Leiste hat bei 820 px Fenster 726 px Platz, bei 600 px 506. Die Marke („Standard“, „eigener Wert“ …) steht nur über 848 px; für sie ist darunter kein Platz.

**Gemessen** (Chromium ohne GPU auf einer privaten Fassung des Arbeitsbaums, ein Rechteck gewählt, alle Fenster zu; 820 × 1180 mit dem Profil „Desktop Chrome“, also feinem Zeiger – nicht mit Berührung; ein Lauf):

| Fenster | Bild | Anteil des Fensters | Spalte | obere Zeile · Streifen |
|---|---|---|---|---|
| 1138 × 712 (Tablet) | 1060 × 466 px | 61 % | 52 px breit | je 52 px hoch |
| 1280 × 720 | 1202 × 467 px | 61 % | 52 px | je 52 px |
| 820 × 1180 (iPad hochkant) | 742 × 865 px | 66 % | 52 px | je 52 px |

Mit „Beschriftungen zeigen“ (Spalte 168 px) bleiben 54,3 % (1138), 55,0 % (1280) und 56 % (820 hochkant) – **am Tablet unter den 55 %, die `e2e/camchrome.spec.ts` verlangt**; der Fall läuft dort nur mit Beschriftungen aus. Das Bild ändert weder Größe noch Lage, wenn etwas gewählt oder ein Fenster geöffnet wird (dort gemessen).

**Die 55 % gelten nicht in jedem Fenster** (Gegenprüfung durch einen Skeptiker der unabhängigen Prüfung an der Fassung 65b1947; Chromium ohne GPU, feiner Zeiger, nichts gewählt, alle Fenster zu, ein Lauf je Größe – die Tabelle oben ist die Messung der Umsetzung mit einem gewählten Rechteck): 60,8 % bei 1138 × 712, 60,8 % bei 1280 × 720, 62,7 % bei 1024 × 768, 63,1 % bei 1366 × 768, 72,8 % bei 1920 × 1080, 66,2 % bei 820 × 1180, 58,5 % bei 700 × 900, **53,6 % bei 600 × 800** (mit Berührung 57,0 % bei 700 × 900 und 51,9 % bei 600 × 800) und in niedrigen Fenstern 54,3 % bei 1280 × 600 und 54,5 % bei 1024 × 600. Das Bild hängt an Höhe und Breite (bei 600 × 800 gehen von den 800 px 124 auf die Statusleiste, die unter 1024 px zwei Zeilen hat, 48 auf die Reiterzeile, je 52 auf die obere Zeile und den Streifen und rund 31 auf Abstände, und 78 px der Breite auf Spalte und Ränder – Aufschlüsselung des Skeptikers); eine Regel „ab n px Breite“ gibt es nicht. `e2e/camchrome.spec.ts` hält die 55 % nur im Fenster des Projekts und bei 820 × 1180. Bei 600 × 800 ist nichts verdeckt, das Bild ist 522 × 493 px; der Betreiber hat die Schwelle für diese Fenster nicht entschieden.

**Bekannt und nicht geprüft (Layout M, §4):**

- **Ein offenes Fenster verdeckt einen Teil der Legende** (gemessen mit einem gewählten Rechteck, die Legende einzeilig, 601 px breit, von x = 73 an): Eigenschaften (416 px breit) am Tablet 33 px des rechten Endes, Teile und Probleme (384 px) 1 px; am Desktop (1280) nichts; hochkant (820) liegen Teile und Probleme ab x = 355 und Eigenschaften ab x = 323 über der Legende, deren größter Teil dann verdeckt ist. Die Umsetzung hat das so gewollt (das Fenster ist undurchsichtig und liegt über Tisch und Legende); der Betreiber hat es nicht entschieden (Merkliste `cam-lm6`).
- **Ein offenes Fenster verdeckt auch das Teil, das gerade bearbeitet wird, und die Ansicht macht keinen Platz** (Gegenprüfung an der Fassung 65b1947, Chromium ohne GPU, feiner Zeiger; nach der Nachbesserung nicht neu gemessen, am Ort der Fenster änderte sie nichts): bei 1280 × 720 beginnt das Fenster Eigenschaften bei x = 783 und deckt von einem eingepassten Rechteck 100 × 60 mm 68 px (18 %) samt den rechten Griffen, bei 1138 × 712 sind es 37,5 %; bei 820 × 1180 ist das Fenster 56 % der Bildbreite (416 von 742 px) und deckt ein Rechteck von 678 px zu 452 px und einen Kreis ganz. Ein Tipp auf „Text“ öffnet das Fenster von selbst über dem Text: es deckt dort 38 % des Beispieltextes (51 mm) bei 1280 × 720, 44 % bei 1138 × 712, 23 % bei 1920 × 1080. Das Fenster lässt sich nicht verschieben; das ✕ schließt es, die mittlere Maustaste im freien Streifen schiebt das Teil heraus (bei 1280 gemessen). Ein Schwenken beim Öffnen reicht nach den Zahlen nicht überall (bei 820 bleiben 258 px frei für ein 678 px breites Teil) und ist nicht gebaut (Merkliste `cam-lm13`).
- **Das Eigenschaftenfenster ist bei drei gewählten Teilen noch etwa 2,6 Bildschirme hoch** (1022 px Inhalt in einem Körper von 395 px bei 1280 × 720, ohne Beschriftungen; Messung der Lane F3, nicht eines Prüfers; Merkliste `cam-lm14`). Der Knopf „Probleme“ ist dauerhaft 34 px breiter (`cam-lm15`), im Serienablauf bleibt ein leeres Kopfband im Bild (`cam-lm16`), „Linie gravieren“ wird im Feld der Art in der breiten Stufe der Leiste abgeschnitten (`cam-ux29`), und ein Fenster, das einen Zahlenblock hatte, behält in dem gemessenen Fall etwa 115 px leeren Platz am Fuß (`cam-lm17`). Die Alarmzeile ist bei 820 × 1180 (Wegwerfprobe der Lane F1) und im Fenster des Projekts (`e2e/camchrome.spec.ts`) gemessen, nicht bei 600 px und nicht auf Englisch.
- **Die Werkzeugspalte scrollt nicht:** unter etwa 520 px Fensterhöhe läuft sie über den Rand des Rasters (eine einmalige Messung beim Schreiben von `e2e/camchrome.spec.ts`, in keiner Spec: bei 1138 × 500 ist sie 381 px hoch in einer Zelle von 358 px; `e2e/viewcluster.spec.ts` fährt dieses Fenster nur für die Ansichtsknöpfe). Ohne den Maschinenbildschirm (Entscheidung 11) ist das eine Grenze, kein Fehler (Merkliste `cam-lm7`).
- **Stufe 4:** das Menü „Anzeigen“ hat eine dritte Zeile. Seine Höhe hat die e2e-Lane einmal gemessen (mit der ersten Breite von 14rem = 224 px, vor der Nachbesserung nach der Prüfung): 166 px bei 1138 × 712 (grober Zeiger), 194 px bei 1280 × 720 (feiner Zeiger: die Tastenzeile fügt 28 px hinzu), im Bild, die Zeilen 44 px hoch und 8 px auseinander; der Fall in `e2e/camchrome.spec.ts` lief damals auf beiden Projekten grün. **Die Breite ist seither 17rem = 272 px** (224 px brachen „Bezugspunkt der Zeichnung“ in zwei Zeilen) und **gemessen**: E3 hat sie mit einer Sonde auf dem Projekt `desktop` genommen (nicht aufbewahrt; 1280 × 720, 1138 × 712, 1024 × 768, 820 × 1180, 700 × 900, 700 × 600 und 600 × 800, Beschriftungen aus und an). Das Menü ist in allen 14 Fällen genau 272,0 × 194 px (feiner Zeiger, mit der Tastenzeile; die 166 px des Tablets sind bei 17rem nicht noch einmal gemessen), die drei Zeilen sind 44 px hoch, mindestens 8 px auseinander und per Berührung in ihrer Mitte erreicht, das dritte Wort steht auf einer Zeile und ist nicht abgeschnitten, und das Menü liegt über dem Streifen, frei von oberer Leiste und Ansichtsknöpfen. **Im Bild und frei von der Werkzeugspalte liegt es bei den fünf Fenstern der `camchrome`-Spec ohne Beschriftungen und bei 700 × 600 – bei 600 × 800 und mit „Beschriftungen zeigen“ ab 700 px abwärts nicht:** bei 600 × 800 ohne Beschriftungen liegt seine linke Kante bei x −9,5 (Rand und Innenabstand außerhalb des Fensters, kein Wort abgeschnitten) und es deckt „Messen“, den letzten Knopf der Spalte; mit Beschriftungen deckt es bei 700 × 900 nur den leeren Teil der Spaltenzelle, bei 700 × 600 und bei 600 × 800 die Spalte; bei 700 × 900 ohne Beschriftungen bleiben 25,5 px. **Als Grenze festgehalten, nicht gebaut** (Entscheidung 11 nennt bei 600 px kein Gerät, und die 55 %-Regel gilt dort ebenfalls nicht; Merkliste `cam-zero8`): `e2e/camchrome.spec.ts` hält davon nur die obere und die rechte Kante und Größe und Erreichbarkeit der Zeilen beim Fenster des Projekts, die linke Kante steht nur in der Sonde; die Schwelle von etwa 675 px, unter der das Menü die Spalte überdeckt, ist weiter gerechnet. Gate: grün (3.12.2026, 61da92b; `CLAUDE.md`, Zeile „Gate of Stage 4“).
- **Gelaufen ist nur Chromium** ohne GPU, mit der Maus und mit Touch-Emulation über CDP; kein iPad, kein Safari, kein Windows-Rechner; die englischen Texte liefen in keinem e2e-Fall dieser Stufe mit (einzelne Bildschirmfotos ausgenommen), das helle Thema nur in zwei CAM-Fällen, die nichts von Spalte, Leiste, Streifen und Fenstern messen (die Farbmarke in `e2e/colors.spec.ts`, die Fertige Kontur auf dem Tisch in `e2e/result.spec.ts`) (Merkliste `cam-lm10`).

---

## 5. Screens

> Die Beschreibungen ①–⑤ gelten als **Inhalte der Bereiche** nach §3.2: ① Job → *Job* und *Zeichnen/CAM*, ② Werkzeuge → in *Fräsen* (Ansicht Prüfen), ③ Einrichten → *Einrichten & Fahren*, ④ Prüfen und ⑤ Fräsen → *Fräsen* (zwei Ansichten). Karten und Reihenfolge innerhalb eines Bereichs ändern sich dadurch nicht.

**Start** – Maschinenzustand groß; „Als Nächstes“-Karte mit genau einer Handlungsempfehlung (z. B. „Referenzfahrt nötig“, „Job ‚Schild‘ bei 62 % unterbrochen – fortsetzen“); aktueller/letzter Job mit Fortschritt; Werkzeug- und Materialstatus; letzte Meldung mit Handlungsbedarf; Schnellzugriffe: Neuer Job, Zuletzt verwendet, Jog, Referenzfahrt.

**① Job** – Karten mit Bahnvorschau, Name, Werkstückmaßen, geschätzter Laufzeit. „Zuletzt verwendet“ oben, inklusive gemerktem Nullpunkt. Drag & Drop überall, mehrere Dateien gleichzeitig; leerer Zustand = Drop-Zone mit einem Satz Erklärung. Werkstück (Maße, Material) wird hier festgelegt und liefert die Grundlage für empfohlene Schnittwerte.

**Zeichnen/CAM – der Tisch** – Ein Tipp wählt aus. Ein Zug von etwas, das kein gewähltes Teil und kein Griff ist (leere Fläche, das Innere einer Form, die Linie eines nicht gewählten Teils), zieht einen **Rahmen**: beim Ziehen zeigt der Tisch, welche Teile er beim Loslassen nähme, und ihre Zahl; beim Loslassen ersetzt er die Auswahl (Umschalt/Strg am Rechner: er fügt hinzu). Ein Druck wählt nichts – erst tippen, dann ziehen: nur ein gewähltes Teil oder ein Griff lässt sich fassen, und alles Gewählte wandert zusammen. **Eine Gruppe ist starr** (Stufe 3.3: ein Raster ist eine Gruppe, ebenso die Konturen einer Datei und was von Hand gruppiert wurde): ein Tipp auf ein Loch eines Rasters wählt das ganze Raster, und ein Zug bewegt es ganz – ein einzelnes Teil davon gibt es erst nach „Gruppierung aufheben“; die Hinweiszeile sagt das, solange genau eine Gruppe aus mehreren Teilen gewählt ist. Die Ansicht bewegen zwei Finger, das Mausrad, die mittlere Maustaste und **vier feste Knöpfe über dem Bild: Hand** (ein Finger schiebt die Ansicht, ein Tipp wählt weiter aus), **Vergrößern, Verkleinern, Einpassen**; ein Doppeltipp passt ein. Die Leertaste ist PAUSE und schiebt nichts. Wer den Rahmen am Finger nicht will, stellt je Gerät um: Einstellungen → Maschine → „Ein Finger auf leerer Fläche“ (Rahmen ziehen | Ansicht schieben). Am Touchscreen gibt es keinen Tipp, der ein einzelnes Teil zur Auswahl hinzufügt – dafür die Häkchen der Liste (im Fenster „Teile“), „Alles auswählen“ und „Auswahl umkehren“ (im Fenster „Eigenschaften“). Messen und „Stege setzen“ haben ihre eigenen Regeln (dort zieht ein Finger keinen Rahmen, sondern schiebt die Ansicht).

**Zeichnen/CAM – die Linien des Tisches** – Die Legende links oben auf dem Bild nennt, was dort eine Linie ist und ein Wort braucht (Muster, Dicke und Farbe: §7, „Linien auf dem Tisch“): die gezeichnete Linie, die Auswahl, ausgeblendete Teile, die Rückseite, die Farbgruppen, die Fertige Kontur – und mit einem Programm die Farben der Fräsbahn. Die **Fertige Kontur** ist das Teil, wie der Fräser es stehen lässt (an Innenecken mit dem Radius des Fräsers); sie liegt als eigene dünne Linie **zusätzlich** zur gezeichneten und nur dort, wo sie von ihr abweicht – ein einfaches Rechteck außen hat keine, und dann steht auch kein Wort dafür in der Legende. Fangen, Messen, Abstände, Rahmen und Einpassen bleiben am gezeichneten Maß; die Fertige Kontur kennt keine Stege, keine Gravurbreite und keinen V-, Kugel- oder Fasenfräser. Die Legende nimmt keinen Zeiger: was ein Eintrag sagt, steht in seinem Wort. Eine Ansicht, die der Bediener nicht bewegt hat, wird nach einer Änderung neu eingepasst, wenn ein Teil unter den Kasten der Legende reicht (der Betreiber hat das nicht entschieden: es ist eine sichtbare Änderung gegenüber vorher).

**Zeichnen/CAM – die Leisten und Fenster** (Layout M, Stufe 3.2; die Anordnung steht in §4, die Wege zum Namen eines Symbols in §7):

- **Werkzeugspalte** links, ein Knopf je Werkzeug, 44 px hoch und breit, 8 px Abstand: Rechteck · Kreis · Langloch · Text · Datei (DXF, SVG) · Weitere Formen (ein Flyout neben dem Knopf: Ellipse, Stern, Zahnrad, Spirale) · Messen. **Ein Tipp auf ein Zeichenwerkzeug legt die Form sofort, gewählt und in üblicher Größe, auf den Tisch** – kein Ziehen zum Zeichnen, kein Formular; Größe und Lage folgen an den Griffen und in den Feldern. Ein Tipp auf „Text“ öffnet dazu das Fenster Eigenschaften, in dem die Wörter stehen. „Messen“ ist ein Schalter (Rahmen und gefülltes Symbol, nie nur Farbe). Es gibt **kein Werkzeug „Auswählen“** (ein Tipp wählt immer; ein Modus ohne Wirkung widerspräche Entscheidung 1) und **keinen Nullpunkt-Knopf**: der Nullpunkt steht seit Stufe 4 als beschriftete Marke auf dem Tisch (§7), und was „Bezugspunkt der Zeichnung“ sagt, ist ein Schalter im Menü „Anzeigen“ des Streifens (ein Knopf in der Spalte wäre ein weiterer Modus – Merkliste `cam-zero4`, der Betreiber entscheidet); die Hand ist bei den Ansichtsknöpfen.
- **Obere Leiste**, eine Zeile in jedem Zustand gleich hoch: Zurück zum Job (Symbol) · Art der Bearbeitung und Tiefe des Gewählten (mit dem kurzen Wort daneben: „Standard“, „Farbe A“, „eigener Wert“, „verschieden“, „nicht gefräst“, „nur lesbar“, bei einer Gruppe aus Gravur und Fräsen „Gruppe aufheben“; „Zurücksetzen“; bei 848 px Leistenbreite und darunter steht statt des Wortes der Tiefe mit Einheit und dieser Marke das kurze Wort „Tiefe“ vor dem Feld, der Zustand nur noch im Titel des Feldes und im Grund beim Antippen) · Größe (B und H; bei Kreis Ø, bei Langloch L und B, bei Ellipse Rx und Ry) · Fräser · Kopie anlegen · Auswahl löschen · „…“ (öffnet das Fenster Eigenschaften, mit Auswahl auf dem Reiter „Teil“, ohne auf „Zeichnung“; ein zweiter Tipp schließt es) · Rückgängig · Wiederholen. Was nicht passt, lässt die Leiste weg, es steht im Fenster Eigenschaften (§4) – auch der Fräser mehrerer Teile zugleich: er steht in der Karte „Auswahl“ des Fensters (bei jeder Breite, wo die Werkzeugliste eine Wahl hat; unter 1170 px Leistenbreite nur dort; seit Stufe 3.3; vorher gab es die Optionen des Fensters nur bei einer gewählten Gruppe, und der Fräser mehrerer Teile war dort nur Teil für Teil zu setzen). Was ein Wort braucht (Art, Tiefe, Fräser, Farbe), bleibt ein Feld mit Wort.
- **Streifen** unten: Hinweiszeile · Fangen (Schalter) · Anzeigen (ein Menü: Abstände zeigen, Beschriftungen zeigen, Bezugspunkt der Zeichnung) · Probleme (mit der Zahl, wo es welche gibt – als Ziffer in einer Marke, nie nur Farbe; der Platz der Zahl bleibt frei, der Knopf ist darum immer 34 px breiter, damit die Knöpfe des Streifens nicht rücken, wenn ein Problem kommt) · Teile · rechts „G-Code erzeugen“. **„G-Code erzeugen“ ist ein Tipp**, wie der Knopf der Karte es war, kein Halten, und gesperrt mit Grund (nichts zu fräsen, ein Job läuft, kein Programm machbar, die beiden Seiten stehen im Weg – jedes mit seinem eigenen Satz); wird dabei ein Teil nicht gefräst, sagt das eine Warnung in den Meldungen, und der Tipp geht durch wie zuvor; seine Sicherung ist der Platz am rechten Ende, weit von Leiste und Spalte, und die Hinweiszeile, die – solange ein anderes Programm als das der Zeichnung auf dem Tisch liegt oder die Zeichnung weiter ist als ihr Programm dort – das sagt und den Weg dahin zeigt, den Knopf „Zeichnung auf den Tisch legen“ (kurz auf der Zeile, der ganze Satz mit dem Dateinamen im `title`). Die Hinweiszeile ist **ein Kasten fester Höhe (44 px) mit bis zu zwei Zeilen Text** (14 px; ein Satz, der auch dann nicht passt, wird mit einem Auslassungszeichen gekürzt und steht ganz im `title`; eine Messzahl und ihr Wort brechen nicht um) und sagt, in dieser Rangfolge: die Messzahlen beim Messen, sonst den Satz zum Messen; die Hinweise zur zuletzt gelesenen Datei (8 s); dass ein anderes Programm auf dem Tisch liegt oder die Zeichnung weiter ist, mit dem Knopf „Zeichnung auf den Tisch legen“ (ein Zustand, er bleibt); die **zuletzt gebrauchte Funktion** (4 s, etwa „Rechteck hinzugefügt. Griffe ändern die Größe.“, „Fangen an: Teile rasten beim Ziehen an Kanten und Mitten ein.“); was ein Modus tut (Hand, Stege setzen); **was im Weg steht** (eine Gruppe aus Gravur und Fräsen, deren Tiefe nicht zu tippen ist, mit dem Weg „Gruppierung aufheben“; ein Teil, das nicht gefräst wird; noch kein Programm – die beiden letzten mit dem Hinweis, Probleme zu öffnen); **wo die Teile ab dem Nullpunkt liegen** (Stufe 4, eine eigene Art der Zeile, nie „im Weg“, und nur, solange der Schalter „Bezugspunkt der Zeichnung“ im Menü „Anzeigen“ an ist – ab Werk aus, je Gerät: „Auswahl ab Nullpunkt: X 12 … 62 · Y 5 … 35 mm“, ohne Auswahl „Alle Teile ab Nullpunkt: …“; jeder Achsbereich und die Einheit sind seit Checkpoint 4 (61da92b) mit festen Leerzeichen gebunden, damit die Zeile nicht mitten in einem Bereich oder vor „mm“ umbricht – E4 sah „mm“ allein auf der zweiten Zeile bei 820 × 1180 –, seither von keinem Auge gesehen (`e2e/camchrome.spec.ts` liest die Zeile mit den festen Leerzeichen als einfache und lief im ganzen Lauf des Gates grün); bei 700 × 900 mit Beschriftungen zeigt die Zeile nur „Auswahl ab…“, die Zahlen stehen im `title`, Merkliste `cam-zero29`; der **gezeichnete** Kasten der Teile in Sicht, in den Koordinaten des Nullpunkts, ohne einen Maschinenspeicher zu lesen und ohne etwas zu schreiben; sie steht nach „was im Weg steht“ und vor „dass eine Gruppe gewählt ist“ und **ersetzt, solange der Schalter an ist, den Satz der Gruppe und den Standardsatz zum Rahmen** – der Weg aus einer Gruppe steht dann nur im Fenster Eigenschaften, Merkliste `cam-zero5`); **dass eine Gruppe gewählt ist** (Stufe 3.3, eine eigene Art der Zeile, nie „im Weg“: genau eine Gruppe aus mehreren Teilen – ein Raster, die Konturen einer Datei –, die sich zusammen bewegt, und der Weg zu einer einzelnen Kontur, „Gruppierung aufheben“; ein kurzer Satz, weil ein Satz in der Zeile am Ende gekürzt wird und der Weg dort steht; ob er bei 700–1024 px schon abgeschnitten wird, wurde aus seiner Länge geschlossen; eine Spec hält Art, Höhe und Zeilenzahl der Zeile, ihr Ergebnis trägt die Gate-Zeile in `CLAUDE.md`); sonst den Satz, was ein Tipp und ein Zug auf dem Tisch tun (mit nichts gezeichnet: „Links eine Form antippen. Sie liegt sofort auf dem Tisch.“; sonst der Satz zum Rahmen, in den Worten der Geräte-Einstellung „Ein Finger auf leerer Fläche“). **Sie nennt eine Funktion erst nach dem Gebrauch**, nicht beim Hovern oder Fokussieren eines Knopfs, den man nur ansieht.
- **Fenster** (öffnen und schließen die Knöpfe „Teile“ und „Probleme“ des Streifens und das „…“ der Leiste; ein zweiter Tipp schließt): **Teile** – die Liste mit Häkchen, Name, Auge, dem Wort „Außen · 6 mm tief“, der Marke der Reihenfolge und der Farbmarke, dazu „Zeichnung leeren“ und „Alle einblenden“; **eine Zeile je Gruppe** (Stufe 3.3): ein Teil allein in seiner Gruppe hat die Zeile wie zuvor, eine Gruppe aus mehreren Teilen – ein Raster aus 600 Löchern – eine einzige Zeile mit Häkchen, Aufklappknopf, Name („1–4 · Gruppe aus 4 Konturen“: die Nummern vorn, sie unterscheiden die Gruppen) und Auge für die ganze Gruppe; eine Zeile darunter nennt, wo etwas ausgeblendet ist („ausgeblendet“, „teils ausgeblendet“ – ein Wort, nie nur der gestrichelte Rand), und wie die Gruppe gefräst wird (die Wörter, die alle Teile gemeinsam haben, sonst „verschieden“), und rechts daneben steht das × für die ganze Gruppe; aufgeklappt (ab Werk zu, auch bei 600 Teilen) stehen die Teile darunter als Zeilen – ihr Häkchen, ihr Name und ihr Wort wirken auf die ganze Gruppe, nur ihr Auge und ihr × sind die des Teils; die Zeilen sind nur eingehängt, solange das Fenster offen ist (die Teile einer Gruppe nur, solange sie aufgeklappt ist). **Eigenschaften** mit zwei Reitern: *Teil* – die Maße als Zeilen (Name links, Wert rechts, ohne farbiges Wertfeld: Farbe bleibt bedeutungstragend), die Optionen des Teils (Seite, Haltestege, Richtung, Ecken, Werkzeug – bei **einem** gewählten Teil in dessen Block; **bei zwei oder mehr Teilen** – einer Gruppe aus vielen Konturen, einem Raster, mehreren Gruppen, „allem“ – **eine Karte „Auswahl“** (Stufe 3.3): je Wert eine Zeile, die den gemeinsamen Wert zeigt oder „verschieden“, eine Wahl gilt in einem Schritt für alle Teile, für die die Zeile etwas bedeutet, und ein Schritt Rückgängig nimmt sie zurück; wo eine Zeile nur für n von m gewählten Teilen gilt, steht das **sichtbar** hinter dem Namen der Zeile („2 von 3“), nicht nur im `title`; für eine Gruppe aus bis zu 24 Konturen hat die Karte die Falte „Konturen einzeln“ mit dem Block jeder Kontur, sonst – wo eine gewählte Gruppe mehrere Teile hat – der Satz „Gruppierung aufheben“, bei getrennten Teilen keiner), darunter Reihen von Symbolknöpfen (Duplizieren, Löschen, Alles auswählen, Auswahl umkehren, Gruppieren, Drehen und Spiegeln, Ausrichten, Verteilen; zu Ausrichten, Verteilen und Verschachteln je eine einzeilige Notiz, die vollen Sätze in der Falte „Hinweise“, zu, bis sie einmal geöffnet wird), die Reihenfolge und das Raster; *Zeichnung* – Werkzeug, Standardtiefen, Erweitert, Farbgruppen, Serie, Projekt, „Als .nc speichern“. **Probleme** – was nicht oder anders gefräst wird, die Hinweise zu den Werkzeugen und zur Datei. Die Reiter des Eigenschaftenfensters bleiben beim Scrollen oben stehen; ein Reiter, der hochkommt, beginnt oben. Die Schnellsuche öffnet das Fenster oder Menü, in dem das Gesuchte liegt, wie sie eine Falte aufklappt – ein Layout-Reveal ohne Klick und ohne Fokus; Ankernamen blieben, die Elemente zogen um.

**② Werkzeuge** – Job-Werkzeuge in Reihenfolge: Typ-Icon, Ø, Schneidenlänge, Status ✓/⚠/✕. Bei Abweichung Alternativvorschlag mit einem Tap übernehmen. „Länge messen“ direkt in der Zeile. Ein als Messtaster markiertes Werkzeug **sperrt den Spindelstart** sichtbar.

**③ Einrichten** – Live-Kamerabild mit maßstäblich überlagerter Bahnkontur und Fadenkreuz. Nullpunkt – **ein Ablauf, eine Schreibstelle** (Stufe 4): Punkt im Bild antippen → Ziel wird angezeigt (Lupe, Pfeile und Zahlen verfeinern es) → in der Karte „Nullpunkt setzen“ entweder „Hinfahren“ → Feinkorrektur per Jog oder Numpad → Halten zum Setzen, **oder** – „Nullpunkt kommt auf: Ziel im Bild“ – ohne Hinfahren gleich „Nullpunkt aufs Ziel setzen“ (Halten; schreibt nur X und Y). **Das Bild wählt und verfeinert das Ziel, die Karte schreibt:** das Werkzeug „Nullpunkt“ im Bild hat keinen eigenen Halten-Knopf mehr (vorher standen nach dem Antippen zwei Halten-Knöpfe für denselben Punkt auf dem Schirm, die an verschiedene Stellen schrieben); wo die Karte auf dem Schirm ist, sagt das Werkzeug „Setzen in der Karte „Nullpunkt setzen“ – dort „Ziel im Bild“ wählen.“, solange die Wahl der Karte nicht „Ziel im Bild“ ist (nach einem Tipp im Bild ist sie es nicht: die Karte folgt dem Tipp nicht, Merkliste `cam-zero21`), und sonst nur „Setzen in der Karte „Nullpunkt setzen““ (Checkpoint 4, 61da92b, von einem Unit-Test gehalten; im ganzen Lauf des Gates finden `zero.spec.ts` und `control.spec.ts` `zero-in-card`, lesen aber seine Worte nicht, und kein Auge hat die Zeile gesehen); wo die Karte nicht auf dem Schirm ist, führt der Tipp „Zur Karte „Nullpunkt setzen““ dorthin und schreibt nichts. Die Zeilen des Werkzeugs im Bild (wie weit der Nullpunkt wandert, von → nach) beginnen mit „Ziel:“ – sie sprechen für das Ziel, die Karte für das, was ihr Halten schreibt – beides beschriftet, aber bei „Fräser“ stehen auf einem Schirm weiter zwei verschiedene Verschiebungen (die des Ziels im Bild, die des Fräsers in der Karte), und nach einem Tipp ist die Vorwahl der Karte noch das Fadenkreuz, sodass das Bild das Ziel anbietet und der einzige Halten-Knopf das Fadenkreuz schreibt (E4; die Zeile des Werkzeugs nennt seit Checkpoint 4 die Wahl, Merkliste `cam-zero29`); bei „Ziel im Bild“ steht zwischen Ziel und Halten kein zweiter, geschlossener Halten-Knopf, nur der Satz „Ohne Hinfahren …“, und die Wahl trägt die sichtbare Überschrift „Nullpunkt kommt auf“. Auf dem Tisch steht der Nullpunkt als beschriftete Marke (§7). Antast-Assistenten als Kacheln (Ecke XY, Mitte Bohrung, Z-Oberfläche, Winkel ausrichten, Drehachse Mitte); jeder zeigt Skizze und Bewegungsrichtung, dann Ergebnis mit Abweichung → übernehmen (Halten) oder verwerfen (Tipp). Nullpunkte werden je Job gespeichert (Historie der letzten 5).

**④ Prüfen** – 3D-Simulation mit echten Werkzeugdaten auf Rohteil und Nullpunkt; Zeitleiste mit Scrubber und Operationsmarken; bei Drehachse zusätzlich abgewickelte Mantelansicht. Checkliste: Verfahrweg ✓, Z-Tiefe plausibel ✓, Werkzeuge ✓, Nullpunkt ✓, Drehzahl/Vorschub in Grenzen ✓. Sekundär: Probelauf in der Luft (Z-Offset).

**⑤ Fräsen** – Aus 2 m lesbar: Fortschritt %, Restzeit, aktuelle Operation. 3D-Ansicht mit Werkzeugposition, Kamerabild als Bild-in-Bild umschaltbar. Overrides für Vorschub und Spindel (10–200 %, der Bereich von FluidNC; Schieber mit −10/+10 und „100 %“-Reset als ein Tipp von jedem Wert aus – die Knöpfe gehen nur bis an den Rand, aus 195 % wird 200 %, und sagen dort auf Antippen, warum sie zu sind). Aktionen: Pause, „Nach Operation pausieren“, Job abbrechen. Am Ende: Zusammenfassung und „Nächstes Teil gleicher Job“.

**Jog-Panel** – XY-Kreuz, Z-Tasten, A falls aktiv; Schrittweite 0,01 · 0,1 · 1 · 10 mm · Dauerlauf; Schnellaktionen: Gehe zu Null, Parkposition, Referenzfahrt.

**Service & Diagnose** – Live-Status von Endschaltern und Eingängen, Achstest, Meldungshistorie mit Filter nach Stufe, Betriebsstunden der Spindel, Verbindungsinfos FluidNC.

---

## 6. Zustände, Rückmeldung, Meldungen, Sicherheit

### 6.1 Maschinenzustand (Badge in der Statusleiste)

| Zustand | Farbe | Text |
|---|---|---|
| Getrennt | Grau | Nicht verbunden |
| Bereit | Neutral | Bereit |
| Läuft (Run/Jog) | Blau | Läuft |
| Pausiert | Amber | Pausiert |
| Antasten | Violett | Antasten |
| Alarm / nicht referenziert | Rot | Alarm – <Klartext> |

### 6.2 Rückmeldung auf jede Aktion

Jede Aktion zeigt sofort einen von vier Zuständen: **erfolgreich · in Bearbeitung · nicht möglich · Voraussetzung fehlt** (mit Angabe, welche). Jede Berührung erhält sichtbares Feedback (Pressed-State ≤ 100 ms). Deaktivierte Schaltflächen erklären per Tipp, warum sie deaktiviert sind.

### 6.3 Meldungen

| Stufe | Darstellung | Verhalten |
|---|---|---|
| Information | Neutral, Icon ⓘ | Toast, verschwindet selbst |
| Hinweis | Neutral, Icon 💡 | Bleibt im Meldungszentrum |
| Warnung | Amber | Muss bestätigt werden, blockiert nicht |
| Störung | Rot | Blockiert betroffene Funktion, Lösungsweg angeboten |
| Kritisch | Rot, pulsierend, vollflächig | Stoppt/blockiert alles bis zur Quittierung |

Jede Meldung enthält **Bezeichnung · Ursache · Auswirkung · nächste Maßnahme**. Der FluidNC-/GRBL-Code steht klein dahinter (z. B. „ALARM:2“) und ersetzt nie den Klartext.

### 6.4 Sicherheit

- **Pause** (Vorschub halten): ein Tap, ohne Rückfrage, Taste Leertaste.
- **Job abbrechen:** mit Bestätigung.
- **Not-Halt ist Hardware.** Die Software ersetzt keinen physischen Not-Aus; sicherheitskritische Funktionen werden unabhängig von der UI normgerecht ausgelegt.
- Keine Bewegung als Nebeneffekt: Antippen im Kamerabild zeigt nur das Ziel, gefahren wird erst mit „Hinfahren“. Auch „Ziel im Bild“ fährt nichts: es schreibt nur den Nullpunkt.
- Bestätigung nötig bei: Z unter Sicherheitshöhe, Start ohne gesetzten Nullpunkt, Spindelstart mit Messtaster (Stufe 4 ändert nichts daran).
- **Was einen Nullpunkt schreibt, ist ein Halten – bis auf wenige Tipps, die aus Gründen bleiben** (Stufe 4; wo der Betreiber nichts entschieden hat: Annahme (31), `docs/cam-umbau-entscheidungen.md`): Halten sind „Nullpunkt hier setzen“ und „Nullpunkt aufs Ziel setzen“ der Karte „Nullpunkt setzen“, die fünf Knöpfe „X = 0 … XYZ = 0“, „Nullpunkt übernehmen“ des Tastzyklus und der Stifte-Knopf des Wendens („Teil sitzt auf den Stiften und ist fest“, schreibt den Nullpunkt der Vorderseite zurück). **Tipps bleiben:** „Verwerfen“ des Tastens (ein Rückgängig), die Wahl G54 … G59 (wählt ein System, schreibt keine Zahl), „Speichern“ der gespeicherten Nullpunkte (schreibt den Speicher der Werkstatt, nicht die Maschine), „Job danach ausrichten“ (dreht das Programm, schreibt keinen Versatz) und die beiden „Längenkorrektur setzen“ (eine Werkzeuglänge, kein Nullpunkt – ob sie auch ein Halten werden, entscheidet der Betreiber, Merkliste `cam-zero13`). Alle anderen Knöpfe, die einen Nullpunkt oder eine Z-Höhe schreiben („X/Y wiederherstellen“, „Übernehmen“ der gespeicherten Nullpunkte, die Tastzyklen, Bohrung und „Zwei Bohrungen“, die Passlöcher des Wendens, „Einmessen“ der Vorrichtung, „Passmarken finden“), waren schon Halten; nur die Konsole für Fachleute sendet freien Text. **Eine Stelle schreibt einen angetippten Punkt:** die Karte „Nullpunkt setzen“. Offen und dem Betreiber vorgelegt (Merkliste `cam-zero14`): die X/Y-Schreiber prüfen nur „Leerlauf“ und sind darum zwischen zwei Teilen eines Mehrwerkzeug-Jobs frei.
- Plausibilitätsprüfung aller Eingaben (Wertebereich, Einheit, Verfahrweg); ungültige Werte lassen sich nicht übernehmen.
- Verbindungsverlust während eines Jobs = kritische Meldung; keine stille Wiederverbindung mit Bewegung.
- Optional Sprachausgabe für Schlüsselereignisse (Nullpunkt gesetzt, Werkzeugwechsel, Job fertig).

---

## 7. Visuelle Sprache

**Anmutung:** ruhig, technisch, hochwertig, reduziert – modernes Industriegerät, kein Gaming- oder Admin-Dashboard-Look. Keine Dekoration zulasten der Funktion.

**Themes:** Dark (Standard) und Light (für helle Werkstatt/Reflexion), beide mit hohem Kontrast (Text ≥ 7:1, Bedienelemente ≥ 4,5:1).

### Tokens (Dark)

```css
--bg:          #0F1115;  --surface: #171A21;  --surface-2: #20242D;  --border: #2C313C;
--text:        #E8EAED;  --text-muted: #9AA0A6;
--accent:      #3B82F6;  /* Primäraktion, Auswahl, „Läuft“ */
--success:     #22C55E;  /* ✓ erledigt */
--warning:     #F59E0B;  /* Warnung, Pause */
--danger:      #EF4444;  /* Störung, Alarm, kritisch – sonst nirgends (einzige Ausnahme: der Buchstabe X, s. u.) */
--probe:       #A855F7;  /* Antasten */
--axis-x: #EF4444;  --axis-y: #22C55E;  --axis-z: #3B82F6;  --axis-a: #F59E0B;
```

- **Rot ausschließlich für Störung, Alarm und Kritisch.** Destruktive, aber ungefährliche Aktionen (Datei löschen) sind neutral mit Bestätigung.
- Achsfarben überall gleich (DRO, Jog und, seit Stufe 4, die Buchstaben X und Y der Nullpunkt-Marke auf dem Tisch, unten). Ein Achsenkreuz im 3D-Bild gibt es nicht – der Satz sagte es bis Stufe 4 zu Unrecht (`Stage3D` hat keines; Merkliste `cam-zero11`).
- **Das X ist rot, und das ist die eine Ausnahme von der Farbe, nicht von der Bedeutung:** `--axis-x` hat den Wert von `--danger`. Wo er auf dem Tisch erscheint, ist es der **Buchstabe**, der „X“ sagt; die Farbe stimmt nur zu – ein Zustand nie nur durch Farbe –, und das Token `--stage-axis-x` ist in beiden Themen derselbe Wert wie `--destructive` (`test/theme.test.ts` hält es). Kein anderes Token der Bühne ist so.
- Status nie nur über Farbe: immer Icon und/oder Text dazu.

### Typografie

- **Inter** für UI, **JetBrains Mono** für G-Code/Konsole.
- Zahlen: `tabular-nums`, feste Nachkommastellen, Einheit immer dabei, rechtsbündig, ohne Layoutsprung.
- Größen: Text 14 px (Desktop) / 16 px (Finger, iPad) · Überschriften 20–24 px · DRO 28–40 px · Run-Kennzahlen 48–72 px.

### Linien auf dem Tisch (Zeichnen/CAM)

Das Bild des CAM hat eine eigene Sprache aus **Muster, Dicke und Farbe – nie Farbe allein**. Eine Linie, die ein Wort braucht, steht in der Legende (Schrift 14 px wie jeder Text, Muster in der Linienart der Zeichnung; die Farben von Zeichnung, Auswahl, ausgeblendet und der vier Farbgruppen ≥ 4,5:1 auf Karte und Tischgrund, die fünf Farben der Fräsbahn hält der Test nicht); eine neue Linie bekommt ein Muster, das keine andere hat (`test/drawResult.test.ts` prüft das für die Fertige Kontur gegen alle Muster, die der Tisch zeichnet). Die Farben sind die Tokens `--stage-*`; Rot bleibt Störung, Blau der Schnitt, Violett die Auswahl.

| Linie | Muster | Dicke | Farbe | Legende |
|---|---|---|---|---|
| Zeichnung (Sollmaß) | durchgezogen | 1 px | Text (`--stage-text`) | „Zeichnung“ |
| ausgewählt | durchgezogen, über den gezeichneten Linien | 2,5 px | Violett (`--stage-select`) | „ausgewählt“ |
| ausgeblendet (nicht gefräst) | kurz gestrichelt 2/4 | 1 px | gedämpft (`--stage-muted`) | „ausgeblendet“ |
| Rückseite eines Wendeteils | gestrichelt 5/4 | 1 px | Text, bei einer Farbgruppe deren Farbe | „Rückseite“ |
| Farbgruppe A–D | durchgezogen auf einem Rand in der Farbe des Tisches, dazu der Buchstabe | 2 px | Orange, Limette, Cyan, Rosa | „Farbgruppen“, je Farbe Muster und Buchstabe |
| Fertige Kontur – nur wo sie von der gezeichneten abweicht | Phantomlinie: langer Strich, zwei Punkte (10/3/1,5/3/1,5/3 px) | 1,5 px | Text, keine eigene Farbe | „Fertige Kontur (Fräser Ø n mm)“, bei mehreren Fräsern „Fertige Kontur (Radius je Fräser)“ |
| Nullpunkt-Marke (Stufe 4) | zwei Pfeile mit gefülltem Kopf (36 px) entlang +X und +Y, von der Seite +X und +Z, an den Spitzen der Buchstabe der Achse, daneben ein Wort; wo der Maschinen-Nullpunkt ein eigener Punkt ist, ein Ring (Radius 5 px) mit Wort | 2 px auf einem Rand von 4 px in der Farbe des Tisches | Pfeile und Ring grau (`--stage-muted`), die Buchstaben in den Achsfarben (`--stage-axis-x`, `-y`, `-z`), das Wort in der Textfarbe | keiner – das Wort steht an der Marke |

Mit einem Programm kommen die Farben der Fräsbahn dazu (Eilgang gestrichelt, über Z0, im Material, gefahren, aktuell – je ein Eintrag; „gefahren“ und „aktuell“ im CAM nur, solange der Fortschritt eines Auftrags auf dem Bild ist). Außerhalb des CAM nennt die Legende nur diese Farben und das Raster.

- **Die Legende hängt an dem, was auf dem Bild ist, nicht an der Auswahl:** ein Tipp ändert keinen Eintrag. Sie nennt „ausgewählt“, sobald ein Teil zu sehen ist, auch bei leerer Auswahl – sonst änderte der erste Tipp eines Doppeltipps den Kasten und damit den Platz, den das Einpassen frei hält. Das Wort der Fertigen Kontur steht nur, wo eine solche Linie auf dem Bild ist.
- **Die Fertige Kontur ist eine Aussage über den Fräser, nicht über das Maß:** Fangen, Messen, Abstände, Rahmen und Einpassen gehen am gezeichneten Maß (sie kann über die Zeichnung hinausreichen). Nicht gezeigt wird, was sie nicht kennt: Haltestege, die Breite einer Gravur, die Form eines V-, Kugel- oder Fasenfräsers; für diese Fräser gibt es keine Linie und kein Wort.
- **Auf dem Foto eines Brettes** (dunkles Thema) bekommen die hellen Linien einen Rand in der Farbe des Tisches (1,5 px je Seite), damit sie über dem Holz zu lesen sind; im hellen Thema gibt es keinen, weil ein heller Rand die dunkle 1-px-Linie dünner machte (gemessen). Dort bleibt die dunkle Linie über sehr dunklem Holz schwach.
- **Die Nullpunkt-Marke nennt den Nullpunkt mit seinem Namen** (Stufe 4, Entscheidung 5 des Betreibers; die Gestalt ist die Annahme (30)): wo ein unbeschriftetes Kreuz von 14 px stand, stehen zwei graue Pfeile mit den Buchstaben X und Y in den Achsfarben und ein Wort daneben. **Das Wort sagt, was bekannt ist:** „Nullpunkt“ ohne Statusbericht (das zuletzt gelesene System könnte nach einem Verbindungsabbruch alt sein, darum nennt die Marke es dann nicht), „Nullpunkt G54“ mit dem aktiven System, „Nullpunkt G54 = Maschinen-Nullpunkt“ (ohne System „Nullpunkt = Maschinen-Nullpunkt“), wo der Versatz in jeder Achse null ist – ein Wort für einen Punkt. **Der Maschinen-Nullpunkt** ist ein Ring mit dem Wort „Maschinen-Nullpunkt“, nur wenn die Maschine verbunden und referenziert ist, der Versatz bekannt und nicht ganz null ist und der Punkt in diesem Bild ein eigener ist (ein reiner Z-Versatz in der Ansicht von oben ist derselbe Punkt: dann steht kein Ring da, und unter 8 px Abstand auch nicht). Das Wort des Maschinen-Nullpunkts steht dort, wo es frei ist – gesucht um den Ring, dann weiter draußen, dann in Zeilen, nie auf der Marke des Nullpunkts; eine Leitlinie zum Ring gibt es nicht (Merkliste `cam-zero27`): E4 sah den Abstand auf Bildschirmfotos bei etwa 55 bis 70 px (die 113 px und 169 px der Durchläufe sind am Bildschirm nicht gebaut worden); das Wort liest sich dort wie das des Nullpunkts, und wo der Maschinen-Nullpunkt die Ecke des Rahmens ist, liegt es auf dessen gestrichelter Kante – der Schein nimmt die meisten Striche weg, Stummel bleiben. Liegt der Nullpunkt außerhalb des Bildes, steht am Rand ein Chip mit Pfeil und Wort, der zuletzt gemalt wird und deshalb Bahn und erledigtes Grün unter seinem Kasten verdeckt (etwa 124 × 22 px, mit dem langen Wort etwa 280 × 22 px, gerechnet; die Live-Ebene mit dem Kreuz der Maschine liegt darüber; Merkliste `cam-zero22`); die abgewickelte Ansicht der Drehachse behält das alte Kreuz ohne Beschriftung. Das **Wort** steht in der Textfarbe der Bühne (7 : 1), die Buchstaben tragen die Achsfarben mit 4,5 : 1 gegen Bühne und Karte (gerechnet, nicht am Bildschirm gemessen). Die Marke liegt **unter** der Zeichnung (Auswahl und Griffe darüber), aber **über** dem gestrichelten Rahmen des Arbeitsbereichs und der Kontur des Rohteils (ihr Rand und der Schein ihrer Wörter schneiden deren Striche), hat **keinen Eintrag in der Legende** – das Wort steht an ihr, wie das Wort einer Zahl an der Zahl – und das Einpassen kennt sie nicht (ein Nullpunkt unter der Legende oder am Rand bleibt möglich; Merkliste `cam-zero10`). **Gesehen und nicht gesehen:** Bildschirmfotos der e2e-Lane und der Prüfung zeigten die Marke im dunklen Thema (das erste Bild auch im hellen) vor den Änderungen der Nachbesserung nach der Prüfung; E4 hat sie danach angesehen, dunkel und hell, deutsch: das Wort des Maschinen-Nullpunkts liegt nicht mehr über der Marke des Nullpunkts, und der Rand der Marke schneidet den gestrichelten Rahmen (Randfälle: ein Strichstummel am Fuß des „M“, in einem hellen Bild Striche an beiden Seiten des roten X); englisch nur ein Bild der Marke („Zero“, „Machine zero“); nicht gesehen: mit Berührung, mit „Beschriftungen zeigen“. **Das Wort kann von dem überkreuzt werden, was der Plan der Marke nicht kennt:** dem Ring der Maschine, dem Fadenkreuz des Ziels und der Scheibe des simulierten Werkzeugs, die in jeder CAM-Zeichnung auf dem Nullpunkt liegt (Merkliste `cam-zero23`, `cam-zero24`); E4 sah es: die Marke der Maschine neben dem Ring (die „0“ des Rasters berührt ihn in einem Bild), in der CAM ohne Verbindung das Wort über der blauen Kontur der Bahn und die Scheibe über dem Fuß des Pfeils – lesbar bleibt es. Das Quadrat der Eckenrundung, dem sie ausweicht (34 px Abzug), ist aus `e2e/result.spec.ts` gedacht, nicht gemessen; ihre Spec `e2e/zeromark.spec.ts` lief in der e2e-Lane auf tablet und desktop (6 Fälle je Projekt, grün nach einer Reparatur des Pixelfalls) vor den Änderungen der Nachbesserung und bei E3 danach noch einmal grün, Pixelfall und Chip eingeschlossen, und ein drittes Mal im ganzen Lauf des Gates (3.12.2026, 61da92b), in dem auch die Pixelspecs, die den Tisch abtasten, mitliefen; das Gate ist grün (`CLAUDE.md`, Zeile „Gate of Stage 4“).
- **Bekannte Lücke – diese Linien sind gezeichnet und nicht benannt** (aus dem Code gelesen, am Bildschirm nicht vollständig abgezählt, und nicht jede steht an jedem Ort): die Haltestege, die Wendelinie, die Passmarken einer Zweiseitenarbeit, das Rohteil, der Arbeitsbereich, die Abschnitte, die Geister eines Rasters, die Fanglinien, die Abstandsmaße, die Messlinie, der Rahmen und die Griffe des gewählten Teils. Zwei sehen aus wie benannte: die Haltestege sind im dunklen Thema genau die Farbe des Eintrags „über Z0“, die Wendelinie ist wie die Phantomlinie ein weißer Strich-Punkt. Merkliste `cam-ux33`. Ob die Liste vollständig ist, prüft kein Test.
- **Bekannte Schwächen der Fertigen Kontur** (Merkliste): ein Stück unter etwa 14,5 px (ein Fräser von 3 mm am Zahnfuß, beim Einpassen am Tablet) ist ein einziger Strich ohne Muster, `cam-ux35`; die Griffe des gewählten Teils decken die Mitte kleiner Eckbögen, `cam-ux34`; die Legende hat mit allem zugleich bis zu drei Zeilen – am Tablet in der Stufe 3.1 (Bild 716 px breit); im Layout M (1060 px) sind es dort nach dem Kommentar von `e2e/legend.spec.ts` zwei und drei erst hochkant (742 px), von der Spec nur als „höchstens drei“ gehalten, `cam-ux36`.

### Layout, Formen, Icons, Bewegung

- 8-px-Raster; großzügige Abstände, klare Gruppierung, wenige Varianten.
- Radius 8 px (Controls) / 12 px (Karten, Panels); Tiefe über Flächenhelligkeit statt Schatten.
- Icons: **Lucide**, 24 px, **immer mit Label** – Ausnahmen: Jog-Pfeile, Play/Pause und, **nur im Zeichnen/CAM**, die Symbolknöpfe („Symbole statt Text“ für die Zeichenelemente, Entscheidung 8 des Betreibers): die Werkzeugspalte, die Reihen von Symbolknöpfen im Fenster Eigenschaften, Zurück, „…“, Kopie, Löschen, Rückgängig und Wiederholen der oberen Leiste (und, wo die Leiste höchstens 1170 px breit ist, das Zurücksetzen der Tiefe), die vier Ansichtsknöpfe über dem Bild und, wo der Streifen schmal ist (Inhalt ≤ 832 px, §4), Fangen, Anzeigen, Probleme und Teile. Was ein Wort braucht (Art der Bearbeitung, Tiefe, Fräser, Farbe, „G-Code erzeugen“, Befehle wie „Anwenden“), bleibt ein Feld oder Knopf mit Wort. **Jeder dieser Knöpfe hat seinen Namen als Beschriftung für Hilfetechnik (das Wort, das auch im Beschriftungsmodus daneben steht) und als `title`** – am Rechner beim Hovern. Darüber hinaus nennt sich ein Symbolknopf auf zwei weiteren Wegen, **aber nicht jeder auf jedem**:
  1. **Langes Drücken** (500 ms, Finger und Maus gleich; dieselbe Zeit wie die Grenze eines Tipps): zeigt den Namen neben dem Knopf (bis 1,5 s nach dem Loslassen) und löst nichts aus – auch der Klick danach nicht. Rutscht der Finger über die Toleranz ab, setzt ein zweiter auf, bricht der Browser die Berührung ab oder verlässt man die App, verschwindet der Name ohne Wirkung. **Es gilt für** alle Symbolknöpfe der Zeichnung bis auf drei Arten: die Werkzeugspalte, die Reihen im Fenster Eigenschaften, „Auswahl aufheben“, die beiden Symbolknöpfe der Hinweiszeile („Messung löschen“, „Zeichnung auf den Tisch legen“), die Symbole der oberen Leiste (Zurück, „…“, Rückgängig, Wiederholen, Zurücksetzen, Kopie, Löschen), die vier Knöpfe des Streifens (Fangen, Anzeigen, Probleme, Teile – auch mit ihren Wörtern), die vier Ansichtsknöpfe und das ✕ jedes Fensters (die letzten vier Gruppen erst seit der Nachbesserung nach der unabhängigen Prüfung). **Nicht für** das Auge und das × am Ende jeder Zeile im Fenster Teile und „Großbild“ im Serienablauf: ihr Name ist Beschriftung für Vorleser und – beim Auge und bei „Großbild“ – `title`; das × hat nur die Beschriftung (`aria-label`), kein `title`.
  2. **„Beschriftungen zeigen“** (Einstellungen → Maschine, und im Menü „Anzeigen“ des Streifens; je Gerät, nie synchronisiert, **ab Werk aus**): setzt das Wort neben das Symbol – **nur in der Werkzeugspalte und in den Reihen des Fensters Eigenschaften**. Die Spalte wird 168 statt 52 px breit; das freie Bild fällt am Tablet von 61 auf 54,3 % (§4).
  Die **Hinweiszeile** (§5) ist kein dritter Weg zum Namen eines Knopfs: sie nennt eine Funktion erst nach dem Gebrauch („Rechteck hinzugefügt …“) und was ein Modus tut, nicht den Knopf, den man ansieht. Ein gesperrter Symbolknopf sagt auf Antippen, warum er gesperrt ist (§6.2). „Gedrückt“ zeigt sich nie nur an der Farbe (Rahmen und gefülltes Symbol).
  - **Stand: nicht bestätigt, und nicht überall erfüllt.** Der Betreiber hat die Ausnahme nicht bestätigt; sie ist die Annahme des Baus (Stufe 2 „Gesten“ nutzte sie zuerst, Stufe 3.2 hat sie ausgeweitet). **Für das Auge und das × jeder Zeile im Fenster Teile, den Aufklappknopf und das Auge einer Gruppenzeile (Stufe 3.3) und für „Großbild“ im Serienablauf ist der Name nur Beschriftung und – außer beim × – `title`: sichtbar nur beim Hovern am Rechner (beim × auch dort nicht); am Touchscreen nennt dort nichts den Knopf sichtbar, und das verletzt §8 „Keine Information nur per Hover“** (Merkliste `cam-lm9`, für die Gruppenzeile `cam-grp9`; sie stehen in der Liste der Ausnahme oben nicht). Das lange Drücken ist im Browser mit der Maus (Leiste, Streifen, Einpassen, ✕ des Fensters Teile) und mit dem Finger über CDP (Spalte, „…“, Teile) gesehen, an einem echten iPad nicht. Lehnt der Betreiber die Ausnahme ab, ist „Beschriftungen zeigen“ ab Werk an (das Bild wird schmaler, §4) – und der Schalter müsste zuerst bis zu den Ansichtsknöpfen, der Leiste und dem Streifen reichen, was er heute nicht tut (Merkliste `cam-lm8`).
- Animation 150–200 ms, ease-out, rein funktional; `prefers-reduced-motion` respektieren.

---

## 8. Touch und Eingabegeräte

- Touch-Ziele ≥ **44 px** in Spalte, Leiste, Streifen, Fenstern und Ansichtsknöpfen des **Zeichnen/CAM** (Maus und Finger; die Größe setzt `.cam-chrome` mit `--cam-target`, und gilt nur dort), ≥ **48 px** im Übrigen der App (mit dem Finger unter 1024 px, etwa am iPad hochkant, 56 px); ≥ 8 px Abstand, kritische Aktionen ≥ 24 px voneinander getrennt. **Was die Maschine bewegt, hält oder nicht rückholbar ist, wird nicht verkleinert:** PAUSE und NOT-HALT bleiben 56 px hoch (`min-height: 3.5rem` in `controls.css`, in dieser Stufe bei den drei Fenstern gemessen; `e2e/camchrome.spec.ts` hält sie bei offener Spalte, Leiste, Streifen und jedem Fenster auf unverändertem Kasten und über `SAFETY_MIN`, nicht auf genau 56), die Halten-Knöpfe und die Jog-Tasten behalten ihre Größe (`e2e/control.spec.ts` hält sie an der Schwelle `SAFETY_MIN` = 47,5 px, getrennt von der Schwelle `TARGET_MIN` = 43,5 px der Leisten). 44 px entspricht der Mindestgröße der Apple-Richtlinien; auf einem echten iPad ist es nicht erprobt.
- Gesten sind nie die einzige Bedienmöglichkeit – jede Geste hat eine Schaltfläche als Alternative. Am Tisch des CAM haben Zoomen, Schieben und Einpassen die vier Ansichtsknöpfe; der Rahmen hat die Häkchen der Liste, „Alles auswählen“ und „Auswahl umkehren“; das Verschieben eines Teils hat die Lagefelder des Fensters Eigenschaften.
- Zahleneingabe per eigenem Numpad (±, Komma, Einheit), nie Systemtastatur. Schieber immer mit Wertanzeige und ± Tasten.
- Keine Information nur per Hover. Im Zeichnen/CAM erfüllen das alle Symbolknöpfe bis auf drei Arten durch das lange Drücken (die Werkzeugspalte und die Reihen des Fensters Eigenschaften zusätzlich durch „Beschriftungen zeigen“, §7) – **nicht** das Auge und das × jeder Zeile im Fenster Teile, der Aufklappknopf und das Auge einer Gruppenzeile und „Großbild“ im Serienablauf: deren Name steht nur als Beschriftung und – außer beim × – `title`, am Touchscreen also nirgends sichtbar (§7, Merkliste `cam-lm9`, `cam-grp9`). **Was die Karte „Auswahl“ betrifft, steht nicht nur im `title`:** wo eine Zeile nur für n von m gewählten Teilen gilt, zeigt sie es sichtbar („2 von 3“; der Satz „gilt für n von m Teilen“ ist zusätzlich ihre Beschreibung für die Vorlesehilfe) – die erste Fassung hatte dafür nur den `title`, und die unabhängige Prüfung der Stufe 3.3 hielt das gegen diese Regel. Der Grund eines gesperrten Knopfs erscheint auf Antippen (§6.2).
- Tastatur, Maus, Gamepad und USB-Handrad laufen über **eine gemeinsame Aktionsschicht** und sind gleichwertig.

| Aktion | Taste |
|---|---|
| Pause | Leertaste |
| Job abbrechen | Esc (mit Bestätigung) |
| Jog XY / Z | Pfeiltasten / Bild↑ Bild↓ |
| Schrittweite | 1–5 |
| Feinjog zuletzt bewegte Achse | Mausrad |
| Kürzelübersicht | ? |

**Tisch im Zeichnen/CAM** (Stufe 2 „Gesten“; die Reihenfolge, in der die App entscheidet, steht in `docs/cam-umbau-entscheidungen.md` und CLAUDE.md, „What a press takes“):

| Eingabe | Wirkung |
|---|---|
| Tipp | wählt das Teil unter dem Finger; ein Tipp daneben lässt die Auswahl los; Umschalt/Strg + Tipp (Rechner) nimmt ein Teil hinzu oder heraus |
| Ziehen auf leerer Fläche, in einer Form oder auf einem nicht gewählten Teil | Rahmen (Voreinstellung, je Gerät umstellbar auf „Ansicht schieben“); beim Loslassen ersetzt er die Auswahl, mit Umschalt/Strg fügt er hinzu |
| Ziehen eines gewählten Teils an seiner Linie | verschiebt alles Gewählte (Fangen, Hilfslinien, Abstände); ein Griff ändert die Größe oder dreht |
| Zwei Finger | zoomen und schieben die Ansicht; ein zweiter Finger lässt einen Rahmen los (war er noch nicht gezogen, zoomen beide Finger) |
| Mausrad, Trackpad-Pinch | zoomt um den Zeiger |
| Mittlere Maustaste ziehen | schiebt die Ansicht |
| Doppeltipp | passt ein (aus der eingepassten Ansicht: zoomt auf die Stelle), auch auf der Linie eines Teils und auf einem Griff |
| Knöpfe Hand · + · − · Einpassen | die Ansicht (Hand: ein Finger schiebt, ein Tipp wählt weiter aus) |
| Langes Drücken (500 ms) auf einen Symbolknopf der Zeichnung (Werkzeugspalte, Reihen im Fenster Eigenschaften, Hinweiszeile, obere Leiste, Streifen, Ansichtsknöpfe, ✕ der Fenster) | zeigt seinen Namen, löst nichts aus (auch der Klick danach nicht); Abrutschen, ein zweiter Finger, ein Abbruch durch den Browser oder das Verlassen der App nehmen den Namen weg. Nicht auf dem Auge und dem × der Zeilen im Fenster Teile und auf „Großbild“ im Serienablauf (§7) |
| Leertaste | PAUSE – schiebt nie die Ansicht |

---

## 9. Texte

- Deutsch, Werkstattbegriffe: Nullpunkt, Antasten, Vorschub, Spindel, Werkzeuglänge.
- **Ein Wort für jedes Ding** (Stufe 4, Annahme (29)): **Nullpunkt** (X, Y und Z zusammen, der eine Arbeits-Nullpunkt – „Werkstück“ ist kein zweiter Name dafür), **Maschinen-Nullpunkt** (mit Bindestrich), **Z-Nullpunkt** (nie „Z-Null“), „Z0“ nur für die **Höhe** („über Z0“), **Referenzfahrt** für das Referenzieren, **Bezugspunkt der Zeichnung** für die Anzeige im Menü „Anzeigen“ (der Name einer Anzeige, kein dritter Punkt). Englisch: zero, machine zero, Z zero, homing, Drawing reference point. Die Positionsanzeige heißt „Position (Nullpunkt) G54“ und „Position (Maschine)“. Der Knopf „Gehe zu Null“ behält seinen Namen; der `title` der Punktzeile sagt noch „Werkstück“ (Merkliste `cam-zero20`).
- Buttons = Verb + Objekt („Nullpunkt setzen“) – nie nur „OK“/„Ja“.
- Kurz; Erklärungen hinter „?“. Leerzustände: ein Satz plus eine Aktion.
- Einheiten immer: mm, mm/min, U/min, °.

---

## 10. Designsystem

- **Tokens zentral** (CSS-Variablen/Theme-Datei) für Farben, Typografie, Abstände, Größen, Radien. Keine hartkodierten Werte in Komponenten.
- **Komponenten**, je einmal gebaut und überall genutzt: Button (primär/sekundär/Icon), Input + Numpad, Dropdown, Segment-Control, Schieber, Dialog, Tabelle, Karte/Kachel, Stepper, Tabs, Statusbadge, DRO-Anzeige, Meldung/Toast, Tooltip, Fortschritt, Bottom Sheet; für das Zeichnen/CAM dazu der **Symbolknopf mit Namen** (`SymbolButton`: Beschriftung, `title`, langes Drücken), die **Hinweiszeile**, das **Fenster** und das **Flyout** über dem Bild (`FloatWindow`, `Flyout`: kein Dialog) und die **Zeile Name/Wert** mit der **Reihe von Symbolknöpfen** des Eigenschaftenfensters (`PropRow`, `SymbolGrid`).
- **Interaktionszustände** jeder Komponente: normal, gedrückt, Fokus, ausgewählt, deaktiviert (mit Grund), lädt, Fehler, bestätigt.
- **UX-Patterns** einheitlich: Workflow-Schritt, Parameter bearbeiten (inkl. §2-Tiefe), Meldung, Bestätigen, Abbrechen/Rückgängig, Feedback.

---

## 11. Vorgehen mit Claude Code

1. **Prototyp vor Logik:** UI zuerst gegen eine **simulierte Maschine** (Mock-FluidNC mit Zuständen, Positionen, Alarmen, Verbindungsabbruch). Hardware erst anbinden, wenn die Bedienung stimmt.
2. **Reihenfolge:** Designsystem-Grundlagen (Tokens + Kernkomponenten) → App-Shell + Statusleiste → Start → ⑤ Fräsen → ③ Einrichten → ① Job → ② Werkzeuge → ④ Prüfen → Jog → Service & Diagnose → Einstellungen.
3. **Vor jedem Screen:** ASCII-Layout und Elementliste vorlegen, Freigabe abwarten.
4. **Nach jeder UI-Änderung selbst prüfen:** Screenshots bei 1280 px, 1138 px (Tablet) und 820 px hochkant (iPad; z. B. Playwright, die Fenster 1280 × 720, 1138 × 712 und 820 × 1180), gegen diesen Guide abgleichen, Abweichungen beheben, dann melden. Einen Bildschirm von 800 × 600 gibt es nicht (Entscheidung 11).
5. **Bei Unklarheit fragen**, statt eine generische Standardlösung zu wählen.

### Abnahme je Screen

- [ ] Eine Primäraktion unten rechts; Statusleiste und Pause sichtbar
- [ ] Zustände leer · lädt · Fehler · Warnung · Erfolg umgesetzt
- [ ] Rückmeldung nach §6.2, Meldungen nach §6.3
- [ ] Nur Tokens und vorhandene Komponenten
- [ ] Touch-Ziele und Typografie nach §7/§8; geprüft bei 1280, 1138 und 820 px hochkant
- [ ] Zeichnen/CAM (Layout M): jedes Bedienelement der Spalte, Leiste, des Streifens und der Fenster ≥ 44 px und ≥ 8 px vom nächsten (ausgenommen die 2 px zwischen den Segmenten eines Segment-Schalters, etwa den zwei Reitern des Eigenschaftenfensters; in `camchrome.spec` sind Größe und Abstand für Spalte, Leiste, Streifen und Ansichtsknöpfe gemessen, für die Fenster nur die Größe der Schließknöpfe und der Reiter; dazu halten `arrange.spec` Größe und 8 px Abstand von Häkchen, Name und Auge einer Zeile des Fensters Teile, `tabs.spec` den Abstand von Häkchen und Knopf in der Zeile „Haltestege“ und `camwindow.spec` die Gitter mit Beschriftungen (44 px, 8 px, zwei gleiche Spalten); der übrige Inhalt der Fenster ist einmalig gemessen, ohne Spec), bei 1138 × 712, 1280 × 720 und 820 × 1180; PAUSE und NOT-HALT unverändert und mit jedem offenen Teil frei
- [ ] Zeichnen/CAM: keine Leiste verdeckt etwas vom Bild (angedockt), das Bild ändert Größe und Lage nicht, wenn etwas gewählt oder ein Fenster geöffnet wird, mit Beschriftungen aus mindestens 55 % des Fensters frei – gehalten bei 1138 × 712, 1280 × 720 und 820 × 1180 (`camchrome.spec`); bei 600 × 800 sind es 53,6 %, in niedrigen Fenstern unter 55 % (§4)
- [ ] Zeichnen/CAM: ein Alarm deckt weder den Streifen noch den Fuß eines Fensters, PAUSE, NOT-HALT und „Entsperren“ bleiben erreichbar (`camchrome.spec`, im Fenster des Projekts)
- [ ] Zeichnen/CAM: höchstens ein Fenster, kein Dialog, die Suche öffnet es ohne Klick und ohne Fokus; die Hinweiszeile ist ein Kasten fester Höhe mit höchstens zwei Zeilen und sagt nichts, was nur dort steht
- [ ] Zeichnen/CAM: „G-Code erzeugen“ am rechten Ende des Streifens, gesperrt mit Grund
- [ ] Nullpunkt (Stufe 4): er trägt seinen Namen auf dem Tisch (§7); höchstens eine Karte schreibt einen angetippten Punkt, und jeder Knopf, der einen Nullpunkt schreibt, ist ein Halten bis auf die Tipps des §6.4 (die Konsole für Fachleute ausgenommen); der Schalter „Bezugspunkt der Zeichnung“ liest nichts von der Maschine. Die Specs `e2e/zero.spec.ts` und `e2e/zeromark.spec.ts` sind geschrieben und liefen in der e2e-Lane vor (E1) und nach (E3, je 6 von 6 auf tablet und desktop) der Nachbesserung nach der Prüfung und sind im ganzen Lauf des Gates (3.12.2026, 61da92b) auf tablet und desktop grün (`CLAUDE.md`, Zeile „Gate of Stage 4“)
- [ ] Tastenkürzel für die Hauptaktion
- [ ] Keine Bewegung ohne explizite Bestätigung

### Usability-Ziele (Kernaufgaben am Prototyp messen)

| Kriterium | Ziel |
|---|---|
| Effizienz | Bekannter Job von Start bis „Fräsen starten“ ≤ 8 Interaktionen; Pause = 1 Interaktion. **Einzelstück** (G-Code laden, Nullpunkt X/Y, Z antasten, Start; frischer Zustand, nicht referenziert): gemessen 10 Tipps/Halten + 1 Dateiauswahl + 2 Scrolls – darf nicht schlechter werden (**unverändert, nicht neu gemessen:** Stufe 4 hat den Ablauf des Nullpunkts verändert – eine Schreibstelle, die neue Wahl „Ziel im Bild“ ohne Hinfahren –, nachgezählt wurde er nicht) |
| Verständlichkeit | Jeder Schritt ohne Erklärung beim ersten Versuch lösbar |
| Orientierung | Auf jedem Screen klar: Wo bin ich, was fehlt, was kommt als Nächstes |
| Fehlertoleranz | Ungültige Eingaben nicht übernehmbar; jede Einrichtung korrigierbar ohne Neustart des Ablaufs |
| Ergonomie | Bedienbar mit Maus und mit dem Finger (Ziele ≥ 44 px im CAM, ≥ 48 px sonst), lesbar aus 2 m (⑤) bzw. 1 m (übrige Screens) |
| Namen ohne Hover | Der Name eines Symbolknopfs ist ohne Hover mit höchstens einer Interaktion zu lesen (langes Drücken, „Beschriftungen zeigen“). **Erfüllt für alle Symbolknöpfe der Zeichnung bis auf das Auge und das × jeder Zeile im Fenster Teile, den Aufklappknopf und das Auge einer Gruppenzeile und „Großbild“ im Serienablauf** (§7; im Browser an einzelnen Knöpfen mit Maus und mit dem Finger über CDP gesehen, nicht an einem echten iPad) |

---

## 12. Referenzen

| Referenz | Übernommen wird |
|---|---|
| **DATRON next** | Geführter Ablauf, Kacheln mit Icons, Nullpunkt im Live-Kamerabild, Simulation mit echten Werkzeugdaten, automatischer Werkzeugabgleich, Fernüberwachung |
| **Estlcam** | Bedienung per Tastatur/Maus/Gamepad/Handrad, Mausrad-Feinjog, Nullpunkt-Historie und Wiederaufnahme, Drag & Drop, Luftfräsen, Messtaster sperrt Spindel |
| **TRUMPF Touchpoint** | Konsequentes Designsystem: gleiche Navigation und Komponenten überall |
| **ROVEMA HMI** | Schritt-für-Schritt-Einrichtung mit Kontext |
| **Krones / Weber** | Start-Dashboard: Priorisierung, Zustände, Kennzahlen, Schnellzugriffe |
| **SIG CRUISER** | Visuelle Qualität: klare Hierarchie, reduzierte, hochwertige Gestaltung |
