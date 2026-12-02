# LowRider Control – Notes for Claude Code

Browser UI for a V1E LowRider v4 CNC on a Jackpot board (FluidNC). Project brief (German):
`docs/projektbeschreibung.md`. **Binding UX/HMI guide (German): `DESIGN.md`** – it applies to every new or
changed screen and wins where an older rule here says otherwise. Open hardware questions: `docs/offene-fragen.md`. Ideas backlog: `docs/ideen.md`.

## Commands

- `pnpm install` – workspace install (pnpm 10)
- `pnpm check` – typecheck + build + coverage for all packages; run before every commit (the build comes before the tests on purpose: the
  companion's `bundle.test.ts` runs `scripts/bundle.mjs`, which reads `apps/control/dist` and refuses a build that lacks the licence texts – a stale `dist`
  from before a change would fail it for nothing)
- `pnpm --filter @lowrider/gcode-core test -u` – accept intended golden-file changes (the same for
  `@lowrider/cam`: `test/golden/schild.nc` is a whole program; read the diff before accepting it)
- `pnpm e2e` – Playwright UI tests (builds and previews `apps/control`); projects `tablet` (1138 × 712), `desktop` (1280 × 720) and `ipad` (touch tests in `e2e/ipad.spec.ts`, real
  multi-touch through CDP). A private run of a few specs is `scripts/e2e-subset.sh` (its header says how: one worker, its own build and port – never `apps/control/dist`). **The specs by what
  they hold** (a spec reaches the drawing workspace through `e2e/cam.ts`, "How a spec reaches the drawing workspace" below):
  - *The chrome of the drawing workspace (Layout M, "CAM, Layout M" below):* `e2e/camchrome.spec.ts` – PAUSE and NOT-HALT identical, reached and 24 px apart with the column, bar, strip and
    every window open; every control of the chrome 44 px (`TARGET_MIN`) and 8 px from the next; the free picture at least 55 % of the window with every window closed and unmoved by a
    selection or an open window (asserted at the project's viewport and at 820 × 1180 only – "CAM, Layout M" says what narrower and shorter windows leave); the view's buttons clear of column, bar,
    strip, legend and an open window; a press that lands on a window draws no frame and a wheel over it zooms nothing;
    the series flow takes the chrome away and gives it back with the table the same node; an alarm is a row of the grid (ONE banner, static, between the picture and the strip; the five strip
    buttons, the foot of a window, PAUSE, NOT-HALT and the banner's hold reached; the toasts clear of its words – run at the project's viewport); the strip's words and its symbol form, and that no strip
    button moves or changes its width when the count of "Probleme" comes, a part that is not cut said by the hint line (`data-kind="attention"`) and once more by the hand-over's message; the top bar's tiers
    (no overlap, no overflow, one height) at the strip's five widths and at 600 px, in every kind of state; the column, its flyout, the labels switch, the long press by mouse and by finger (the column;
    by mouse also the top bar's "…", the bar's "Auswahl löschen", the view's "Einpassen", a strip button and a window's close button; by finger "…" and "Teile"); one window at a time; the tab of the properties window starts at its top; the quick
    search landing in a window and clicking and focusing nothing (the case that holds the tab's top is the one that was red for the defect fixed in `PropsWindow`'s layout effect; the lanes' `camchrome` runs reported no failure, "What ran after the fix pass" below). `e2e/bar.spec.ts` – the bar of the selection as tall, the same boxes, the picture unmoved in every state and from every origin; in reach with any window open and
    scrolled; the typed depth is what is cut (one part, several, one step of undo for a set); the kind for every selected part; the closed depth with its reason on a tap; an imported
    group with an engraving beside cuts says the way out ("Gruppe aufheben" as the bar's tag, "Gruppierung aufheben" in the hint line) and the way out works (lane F1 ran it on desktop only and before the rule was made per group, which `test/camBar.test.ts` holds); the closed reset
    and undo say why; the words of the depth; the search landing on depth and kind. `e2e/depth.spec.ts` – the depth by the kind of cut, where its number comes from, the reset, nothing moves
    with it. `e2e/camflow.spec.ts` – the operator's complaint as one flow (a tap on a part, then its kind, depth and size in reach with no scroll gesture – "The two complaints as one
    measured flow" below). `e2e/viewcluster.spec.ts` – zoom, Einpassen, the Hand, the one Einpassen, the cluster's place (a column; a row where the picture is under 264 px – measured with a
    window 500 px high) and by finger. `e2e/legend.spec.ts` – the legend of the table and the room the fit keeps for it. `e2e/camwindow.spec.ts` (Stage 3.2's fix pass) – the two guarantees of the properties window that
    Layout M moved and no spec kept: the number pad leaves the field it fills uncovered (real touches on the `tablet` project at 1138 × 712 and 820 × 1180: a single field, the second field of a pair, the
    nest gap – and the nest gap with everything below it taken away by a style of the test, because after the shorter hints no field of the layout is covered without the pad's room at the window's foot),
    and a button of the window stays within 0.5 px under the click while the fields above it change (`useKeepPlace`: "Auswahl umkehren", "Alles auswählen", twice each, scroll anchoring off; the spec asserts the
    content above moved by more than 20 px each way – 160 px in lane F3's run); and, third, with "Beschriftungen zeigen" on the symbol grids are fixed grids of two equal-width cells a target high, 8 px apart, no arrow
    glyph, a cut word whole in its title. `e2e/areas.spec.ts` – the jog panel, the bottom sheet of the OTHER
    places at 800 × 600, Service & Diagnose, the message centre, the phone, the tab row at 640–1400 px. `e2e/series.spec.ts` / `e2e/jigs.spec.ts` – series and jigs (the series flow's own
    head and "Großbild"). `e2e/steps.spec.ts` – the areas of the work: the start, its confirmations, the overrides, a lost connection; outside the series flow the CAM has no stage head and
    no `stage-wide`. `e2e/usability.spec.ts` – the measured usability goal of DESIGN.md §11 (a known job from Start to the start, and the pause; no CAM content).
  - *Selecting, gestures, the view:* `e2e/select.spec.ts` (Shift/Ctrl taps, the frame – it replaces, Shift/Ctrl add –, a press on a selected part carrying the whole selection, the device
    setting "Ansicht schieben", the empty drawing, the route by the parts window's boxes), `e2e/frame.spec.ts` (what a press takes while the finger is down – an unselected line draws a
    frame, the frame's live hits and count, the middle button, the Hand, the double click, the pointer's shape), `e2e/snap.spec.ts` / `e2e/measure.spec.ts` (snapping, the gaps while dragging
    – a part is tapped first, then dragged; two selected parts snap as one box –, measuring in the drawing; they also hold that Messen ends Hand and "Stege setzen" and is ended by them),
    `e2e/onefinger.spec.ts` (the device setting "Ein Finger auf leerer Fläche" and the sentence of the frame in the hint line; the key sheet's pointer rows cap by cap are in `select.spec`),
    `e2e/hide.spec.ts` (the eye of a part), `e2e/arrange.spec.ts` (ticking rows, aligning, distributing, grouping – three plates grouped are ONE folded group row, taken apart three rows again), `e2e/selection.spec.ts` (**Stage 3.3**, tablet and desktop, also in the `cam` and `panel` groups of `scripts/e2e-subset.sh`; the cutting values are read from the program the workspace saves, never from the store: **the card "Auswahl"** – a raster of three holes selected gets ONE card and no block per contour, a cutter chosen once is every part's and one undo gives the exact program back, the names are unique ("Werkzeug für die Auswahl" beside the bar's "Werkzeug der Auswahl"); the fold "Konturen einzeln", a contour's own way round and "verschieden", one part selected is today's block with no card; a plate beside an engraved circle – "gilt für 1 von 2 Teilen", no "Stege einstellen", the way round written to the plate only, the tri-state switch; 24 contours have the fold, 25 the sentence and no fold –; **a 44 px / 8 px audit** of the card, its fold, the contours' blocks and the order block at the project's viewport and upright; **the raster as ONE group** – one row named for it, nothing selected after "Anwenden", a tap on a part's name takes the whole group, the nested parts are rows of their own –; **the group row's controls** in every state of the row (44 px, 8 px apart, as tall as a part's row; the eye hides ALL in one step, the × removes the group in one step); "Gruppierung aufheben" (three rows, all selected, one undo brings the group back); **the order as a block** (holes A, G×3, B: "Gruppe später" → A, B, G with "Schnitt 3–5 von 5", the ends closed with `data-reason`, one undo gives the identical program, "Früher", "Automatisch", "Reihenfolge zurücksetzen"); and the cases added after the independent review – the empty choice of a cutter after a pick, the visible "n von m" in the label column at three viewports, the hint line's kind `group`, the group row's name (at least 120 px wide folded, partly hidden and hidden in the 384 px window, at 1138 × 712 and 820 × 1180), a tap and a drag on a piece ON THE TABLE and the hidden member numbered into a block; their results are the line "Gate of Stage 3.3"), `e2e/ipad.spec.ts` (49 cases in the `ipad` project since the migration to Layout M – 50 at
    Stage 3.1; among them a part following the finger, the frame by finger, several parts by finger, the setting by finger, "the drawing by finger", "the raster by finger").
  - *What a part gets:* `e2e/tabs.spec.ts` (the tab panel on demand; the row "Haltestege" – the box, then "Stege einstellen" 8 px beyond it, no tap between that ticks the switch), `e2e/toolpath-options.spec.ts`, `e2e/tools.spec.ts` (several tools in one program), `e2e/colors.spec.ts` (the colour
    groups), `e2e/shapes.spec.ts` (the further shapes), `e2e/fonts.spec.ts` (the faces of a text and the licences – it greps the built `dist/index.html`; also in `e2e/ipad.spec.ts`),
    `e2e/nest.spec.ts` (it opens the fold "Hinweise" for the hint of the boxes), `e2e/raster.spec.ts` (the raster with its ghosts, the fixed place of its buttons, its refusals and its view rule – and since Stage 3.3 that it is ONE group row: `listedGroup(page, n)`, and a spec that needs one piece takes the group apart first), `e2e/find.spec.ts` (the quick search, among it the
    entry for several parts, `cam-frame`), `e2e/camperf.spec.ts` (the program of a large drawing made after the edit and what flushes it – a spiral of 40 turns is a large drawing with one
    part; the spec waits on `data-program-pending` of `cam-card`), `e2e/drawlayers.spec.ts` (the table painted from bitmaps against the table painted straight), `e2e/result.spec.ts` (the
    line of the result – the part as the cutter leaves it; the spec waits on `data-result-pending` of `table-view`) and `e2e/rim.spec.ts` (its rim over a photo of the board).
  - *The machine and the other places:* `e2e/flip.spec.ts` (the two-sided flow on the simulator), `e2e/sections.spec.ts` (parts cut in sections on the simulator's long board),
    `e2e/status.spec.ts` (the machine's marker as a layer of its own and the table picture resting under status reports, the cross gliding to each report – and not under reduced motion or
    "Folgen"), `e2e/connection.spec.ts` (connecting through the Pi, why it fails, coming back by itself), `e2e/limits.spec.ts` (FluidNC's limits on the simulator), `e2e/feedback.spec.ts`
    (press and result feedback).
  - **Void with Layout M and deleted, never ported:** every case at 800 × 600 or 640 × 600 in the drawing workspace (decision 11: no machine screen), the bottom sheet's rests in the CAM, the
    card that came into view after a tap on the table (`data-reveal`, `--cam-pinned`, the pinned head – `e2e/camreveal.spec.ts` is deleted), the panel at its foot or top as the place a hand
    starts from.
  - **Gate of Stage 3.2 (`pnpm check`, the full `pnpm e2e`):** `pnpm check` green (typecheck, build, coverage of all packages; control unit suite 233 files / 3182 tests). The full `pnpm e2e --trace off` on the tree of the last fix pass (HEAD a44249c plus the migrated `e2e/features.spec.ts`; Chromium on a software raster, two workers): **939 tests, 930 passed, 1 failed, 8 skipped by their own project conditions, 1.2 h** (tablet 443 passed / 0 failed / 2 skipped, desktop 438 / 1 / 6, `ipad` 49 / 0 / 0). The one failure, `e2e/strips.spec.ts:415` on desktop (the Pi clock's timing noise 11.5 ms against a limit of 8.5, 0.4 × the browser clock's 21.3 ms), passed alone three times on a private build (Pi 1.6–1.7 ms against the browser clock's 23.7, 35.9 and 28.2 ms) – read as the load of two workers on 4 CPUs, not a defect, and not repeated in a full run. **How the run came about:** two earlier full runs were cut off at 448 and 179 tests by a restart of the container (nothing in the tree changed); the first of them showed `features.spec.ts:24` red – the spec had not been migrated to the properties window (the series entry lies in its tab Zeichnung and is visible only with the window open) – fixed, 4 of 4 cases green on tablet and desktop before the run above. **After the run** the text of `camChrome.tools.labelsHint` (de and en) and a comment of `CamLabelsCard.tsx` were corrected (the long press names the symbol buttons but not the eye and the × of the parts rows and the series flow's "Großbild"); the unit tests of i18n, `camTools`, `camLongPress`, `nameHint` and `commands` ran green again (87 tests), no e2e spec reads that text, and `pnpm check` is run once more before the release bundle. Not run on a real iPad, Safari, a GPU or Windows.
  - **Gate of Stage 3.3 (`pnpm check`, the full `pnpm e2e`):** `pnpm check` green on the final tree (typecheck, build, coverage of all packages; control unit suite 238 files / 3337 tests; the four libraries untouched at 100 %). The full `pnpm e2e --trace off` on that tree (HEAD 1735d5b, Chromium on a software raster, two workers): **971 tests, 963 passed, 0 failed, 8 skipped by their own project conditions, 1.2 h** (tablet 459 passed / 0 failed / 2 skipped, desktop 455 / 0 / 6, `ipad` 49 / 0 / 0). The same tree's private runs before it (the e2e lane's second pass, one worker): the whole `cam` group on tablet and desktop 501 passed, 5 skipped, 0 failed; `ipad` 49; the CAM cases of `control` 16 results. **How the stage was checked:** an independent three-lens review (invariants and correctness, tests and regressions, operator's eyes plus performance) with skeptics for every finding found no important defect in the store logic and one real defect in the card (its cutter select named the wrong cutter in its first option) – fixed with the small ones in a fix pass ("Open and not changed" and the Merkliste entries cam-grp4…11 carry what was left); the e2e lane showed each of its new cases red against a deliberate one-line break of `src`, except the checks its result names. Not run: a real iPad, Safari, a GPU, Windows; English strings and the light theme for the card, the group row and the block; touch for the new cases beyond the `ipad` project's own; windows between 700 and 1024 px for the new cases.
  - `e2e/control.spec.ts` "finds the companion" expects the page on `localhost`: a build served on `127.0.0.1` for a private run fails that case (three partial runs met it; none saw another
    failure from the address). A test holds a button with `hold`/`pressAndHold` (`e2e/helpers.ts`): they keep it down until its bar is full, never for a fixed time only; `goTo` unfolds the
    deeper levels of a step's panel.
  **How a spec reaches the drawing workspace** (`e2e/cam.ts`, re-exported by `e2e/helpers.ts` – the ONE file that knows where a piece lies; a spec asks for a thing there and never writes
  down where it lies): `camRoot` is `main.main` (the grid `cam-card` holds the chrome but not the series flow's panel), `camCard` the one element that exists exactly while the workspace
  shows, `camDom` the named pieces (`bar`, `tools`, `strip`, `hint`, `propsDrawer`, `partsDrawer`, `cluster`, `canvas`); `openProperties(page, tab?)`, `openParts` and `closeDrawers` open and
  close the windows idempotently, the way an operator does (the top bar's "…", the strip's "Teile"); `field`/`setField` find a labelled field in the bar, then in the properties window
  (opening the tab that holds it), then in the root; `drawShape` uses the column (and the flyout for Ellipse, Stern, Zahnrad, Spirale); `selectPart` finds the part's row through `partRow` and taps its name; **since Stage 3.3 the parts window has ONE row per GROUP of several parts** (below) –
  `groupRows(page)` (the `cam-group-row`s of the window), `unfoldGroups(page)` (idempotent: taps every folded chevron), `partRow(page, n)` (the row of part n, found by its own box "Kontur n zur Auswahl", a group unfolded for it only where needed; never index
  the rows by `listitem`: a group row is an `li` that holds `li`s), `openContoursSingly(page)` (the fold "Konturen einzeln" of the card "Auswahl", opened, idempotent) and `openParts(page, { unfold: true })` – and `pickRow`, `tickedRows`, `rowBox`, `setEye` go through them; `selectAllParts`, `selectNoParts`, `drawnProgram` (the .nc text through the tab Zeichnung; the properties window is closed again if it was not open and its scroll offset is put back – but the tab stays Zeichnung, `programAsFound` brings the windows and the tab back as they were), `tool`,
  `stripButton`, `camScroller`, `reach` and `inReach` (a control's box lies inside the box it is measured against – `reach` takes the window's body that scrolls it, else the workspace for a control of the fixed bar; `inReach` takes any container, `camflow.spec` hands it the top row – and a touch at its middle reaches it;
  `toBeVisible` cannot see clipping). `drawShape`, `selectPart`, `partKind`, `partDepth` and `drawThreePlates` stay in `helpers.ts` and ask `cam.ts`. Two constants: `TARGET_MIN` (43.5: the chrome's 44 px) for everything inside the chrome and `SAFETY_MIN` (47.5) for PAUSE, NOT-HALT, hold buttons, jog
  keys and the global audits – it never follows the smaller token. **What a spec must know:** a window over the table takes the taps that land on it, so `closeDrawers` before a gesture on
  the table; the rows of the parts window and `cam-contours` are mounted only while it is open (a `toHaveCount(0)` on a list that is not mounted passes for nothing – open the window and read
  its text); a symbol button has no text (`getByText('Duplizieren')` finds nothing – ask for the role and the name; with "Beschriftungen zeigen" the word stands beside it); a checkbox is a
  `role="checkbox"` span plus a hidden input with the same label, so `getByLabel` finds two – `field()` skips the `aria-hidden` one; the options of a part (side, tabs, direction, relief,
  cutter) are in its own block with ONE part selected ("Richtung Kontur 3") and in the card "Auswahl" (`cam-selection-options`: "Seite", "Haltestege", "Laufrichtung", "Ecken der Auswahl", "Werkzeug für die Auswahl") with two or more; **the blocks of a group's contours are mounted only inside the closed fold
  "Konturen einzeln"** – a spec that reaches "Ecken Kontur 2" opens the fold (`field()` does where the name is nowhere else), and one that asserts such a control is NOT there opens it first too (a closed fold has no block mounted, "not there" passes for nothing); **a tap, a frame or a tick on a part of a group takes the WHOLE group** (the raster is one
  group): a spec that needs one piece of a raster takes the group apart first with "Gruppierung aufheben" (`raster.spec`'s loop over the pieces does), and a group row's own name is `:scope > .cam-head > .cam-name` (once unfolded, `.cam-name` matches the parts' names too); the size fields are in the top bar (`Breite Kontur n (mm)` …), the rest of a part's numbers in the properties window; the hint line's `data-kind` is `attention`, not `frame` or `empty`, while a part is not cut, no program can be
  made or a mixed group is selected, and `group` while exactly ONE group of several parts is selected (a raster, an import, parts grouped by hand) – `frameSentence` waits for `data-kind="frame"`, so a spec that waits for the standing sentence must not make one of these true or leave such a group selected (the specs that wait on it draw single parts); the row "Haltestege" is a `.prop-row` whose word is a `<label htmlFor>` – the checkbox has no `label` ancestor, find the row by `.prop-row` and tap the checkbox; the hints of
  align, distribute and nest are `hidden` until the fold "Hinweise" is opened (`toBeHidden()` first, then a click on the trigger of that name); the alarm banner is in the grid (`camCard(page).locator('.alarm')`) and the only `.alarm` of the page.
  **A spec on the drawing's table follows "What a press takes":** tap first, then press a SELECTED part clear of its handles (corners, the middles of its sides – only where a side is at
  least 56 px long on the screen – and the turn dot, of the selection's frame, the union box where several parts differ in placement, reach 24 px, less inside a small frame; a part under 96
  px on the screen is taken anywhere in its frame, so press the middle of the frame, never the middle of a side); keep about 400 ms between two taps at one place (a faster second tap is a
  double tap that takes the first back); a left-button drag on empty CAM table draws a frame and leaves the view, so a pan uses the middle button, the Hand or the cluster and is compared by
  what the view followed (the drag minus at most the 4 px slop and one step, never a fixed ±8) – a drag with only a comparison or a "stays" behind it can pass without panning; the pointer's
  shape is recomputed only on a move with no button down and on a lift, so nudge the mouse after a change of state; a second finger of a touch case stays off the cluster's corner, and
  `Touch.end(…ids)` sends the fingers that REMAIN (`lift` takes one away). The preview server serves `dist` as it is: after a change run `pnpm build` (or `pnpm check`) before a single spec,
  and never build while a run is going
- `pnpm icons` – rasterise `apps/control/icons/icon.svg` into `apps/control/public/` (checked in)

## Conventions

- Code, identifiers and comments in English; all UI text in German via `apps/control/src/i18n/de.ts`
  (no literal UI strings in components).
- `gcode-core`, `fluidnc-client`, `workshop` and `cam` must stay at 100 % coverage (enforced by vitest
  thresholds): parser errors and wrong toolpaths are crash risks at the machine.
- Libraries are consumed as TypeScript source (`exports` → `src/index.ts`); there is no library build.
- `lib/format.ts`: `formatNumber`, `formatField` and `formatPlain` keep one `Intl.NumberFormat` per language and set of options (`toLocaleString` made one per
  call: 27 % of the CAM list's render at 200 slots); same text as `toLocaleString` (`format.test.ts` compares both languages).
- Diagnostics use stable `DiagnosticCode`s; the UI translates them. New codes need a German text
  (checked by `apps/control/test/i18n.test.ts`).
- **`DESIGN.md` is binding and newer than the brief**: where it and an older rule disagree, the
  guide wins (it replaced "one stage + exactly three rooms" and "dark only"). What this file says
  about safety, holds, gestures, strict snapping, the offline single-file release, i18n, the 100 %
  coverage of the four libraries, the quick-search registry and `settled()` stays in force. The
  rebuild ran in three stages (11–13, done); `docs/umbau-guide.md` says where every old card lives
  now, where the app deviates from the guide and why, the acceptance per screen (§11) and what is left.
- **"Umbau 2" (`docs/umbau-guide.md`): six areas instead of the five steps – stages 1, 2 and 3 are in the code.**
  Tabs: Job · CAM (`cam`) · Einrichten (`setup`) · Fräsen (`run`, with the views Prüfen and Fräsen; the job's tools
  and the readiness list live in Prüfen) · Service · Einstellungen. Tool list and console stay in the menu. `tools` and
  `check` are no places any more (a stored one falls back to `run`). There is **no "Weiter: …" chain and no
  Ctrl+→**; the start screen stays and keeps its "Als Nächstes" recommendation (`lib/next.ts`). The primary action sits
  only where an area has one: Job without a program ("G-Code öffnen"), Fräsen (the start, pause, going on; "Prüfen"
  while the start is blocked; **nothing in the Prüfen view** while no job runs or waits; a job that _waits_ – a tool change, a single
  step, between two parts – forces the cutting view for everything that depends on the view (panel, action bar, the
  picture's timeline: one selector, `useRunView` in `store/runView.ts`; while a job waits the stored view of Fräsen is held at `cut` by one subscription – a tap, the search or a link
  inside a card cannot store the check then; a waiting job's tool-change card, the streamed one and the one between
  parts (`BetweenParts`, whose start is locked and confirmed like the bar's), stays under the picture with
  "Großbild"), while
  a job that merely runs can be looked at from Prüfen, where the action bar still offers the pause); Einrichten, CAM, Service, Einstellungen and the lists have
  none. The start lock stays: the readiness list and its "dealt with here" mapping stay. **In the CAM only the CAM and
  the status bar are shown** (no action bar and so no jog button, no run bar, no program card, no camera inset, no
  mode switch or stage tools; the stage's own head is not rendered there – the drawing workspace has the chrome of its own, "CAM, Layout M" below: **Einpassen is the fourth button of the view cluster over the picture** and Großbild exists only in the series flow's top row – "The view cluster" below): `shellParts(place)` in `store/ui.ts` is the one predicate
  the shell asks (`App`, `Stage`, `setJogOpen` – which from the CAM opens the jog panel over Einrichten –,
  the search's `goTo`; `TableView` reads `place === 'cam'` itself: no tap tool and no clamp reaches the finger there, no tool marks are drawn; the predicate's part `chrome` (true for the CAM only) is what makes `App` mount `CamStage` instead of `Stage`; **the view cluster is the one piece that does not ask it** – `CamStage` mounts it, the phone's monitor never shows it, and `test/shell.test.ts` deep-equals the object). The
  PAUSE and NOT-HALT, the alarm banner (in the CAM a row of the workspace's own grid – "CAM, Layout M" below), the tool-change card and the critical message stay everywhere. **Stage 3 – the
  docked main action** (`ui/dock.tsx`, `.dock` in `rooms.css`): the card that has a main action puts it in a `Dock`, a
  sticky footer of the card at the bottom of the panel that scrolls – the one button stays in its card (never a second
  copy: `hold(page, /name/)` and screen readers find one). It is in `SetZeroCard` ("Nullpunkt hier setzen"),
  `ProbeCard`/`ProbeWizard` (the probing start) and `ToolChangePanel` (going on and giving up – so they stay in reach in
  the strip under the picture with "Großbild", where `SingleStepPanel` also lies). Sticky stops silently if any ancestor
  between the button and `.panel-body` clips (`overflow`); `e2e/dock.spec.ts` and the geometry checks in
  `control.spec.ts` measure (`inReach` in `e2e/helpers.ts`: the control's box lies inside the scroll box _and_ a touch at
  its middle reaches it – `toBeVisible` cannot see clipping). A `.panel-body` that holds a dock has `scroll-padding-bottom` (`:has(.dock)` – a padding elsewhere would scroll things that are in view, which `e2e/areas.spec.ts` caught in the jog panel) so a control
  brought into view stops above the dock (`.stage-prompt:has(.dock)` too). **What a docked action leaves behind** (a result, a
  warning) lies in the card's flow below the stuck dock: put it in `<Result>` (`ui/dock.tsx`), which brings it into view once when it
  shows. Two actions side by side are `<Dock className="dock-row">` (24 px apart, as low as one button's – the tool change).
  **Deliberately not docked:** the CAM hand-over (one tap that replaces a program that is not the drawing's own – next to content that is being edited it would invite a slip; it is the strip's "G-Code erzeugen" now, at the right end of a strip, far from the bar and the column – "CAM, Layout M" below), and anything
  in the action bar. In the sheet at its "half" rest of a short window a card is too short for a dock beside the row above it (measured at 800 × 600: ~100 px of body – a size the operator says no machine screen has, decision 11 of `docs/cam-umbau-entscheidungen.md`, but the sheet stays for the places other than the CAM): the sheet's "Größer" is the way (the spec measures at that rest).
- **CAM, Layout M (Stage 3.2) – how the drawing workspace is built** (decisions 8 and 11 of `docs/cam-umbau-entscheidungen.md`: symbols instead of text for the drawing elements, the
  properties in a narrow window after Estlcam; no machine screen – the targets are the Windows desktop with a mouse and, maybe later, an iPad; no gloves. This bullet is the one place that
  says WHERE a piece lies; the CAM paragraphs below say what a piece does and carry a short location tag only). **Stage 3.3 (2.12.2026) changed three places inside this layout and nothing of its grid, bars or windows: the parts window (one row per group), the options block of the properties window's tab Teil (the card "Auswahl") and the hint line (the kind `group`) – each marked "Stage 3.3" below.** **A grid around the picture, no panel beside it.** `App` mounts `CamStage`
  (`components/cam/CamStage.tsx`) for `shellParts(place).chrome` – true for the CAM only – and `Stage` everywhere else, so entering or leaving the CAM mounts the table anew and nothing
  inside the CAM does. `CamStage` is `section.cam-stage` (`cam-stage`) around `CamCard`'s grid `div.cam-card.cam-grid.cam-chrome` (`data-testid="cam-card"`: the one element that exists
  exactly while the workspace shows, with `data-program-pending` and `data-series`), areas `tools top / tools pic / tools alarm / tools strip`, rows `auto minmax(0, 1fr) auto auto` (`styles/camchrome.css`): **the top row** `cam-top` (the top
  bar `cam-topbar`: way back, bar of the selection, "…", undo, redo), **the tool column** `cam-add` in `.cam-toolcell`, **the picture** `.stage-canvas.cam-pic` (the table, the view cluster,
  the windows), **the alarm row** (below) and **the strip** `cam-strip`. The bars are DOCKED rows, not floating over the picture: the picture is what is left, so `fitViewport`, `tableBox` and the spots that look at
  the free area needed no inset (they were not changed) and no bar hides a handle.
  **The alarm banner is a row of this grid, between the picture and the strip** (`CamCard` mounts `AlarmBanner` in the area `alarm`; `App` leaves the stage's own out where `shellParts(place).chrome`, so there is exactly one
  `.alarm` in the page; the row takes no room unless the machine is in an alarm). It lay `position: absolute` at the foot of the stage (`stage.css`) and covered the whole strip – Fangen, Anzeigen, Probleme,
  Teile and "G-Code erzeugen" could not be tapped (a review probe at 1280 × 720: all five covered, the top bar clear) – and the foot of an open window; as a row it takes its room from the picture and lies over nothing (a
  window is a share of the picture's height and shrinks with it). `.cam-grid > .alarm` is static and keeps the app's token (`--target` 3 rem, 3.5 rem on a coarse pointer under 1024 px: inside `.cam-chrome` the banner's hold
  "Entsperren" would fall to 44 px). `.app` carries `data-alarm` while the machine is in an alarm, and `.app[data-place='cam'][data-alarm]` puts the toasts at the top of the picture, right of the column and under the top bar –
  at the foot they covered the banner's words; for a moment they now cover the legend instead (that one rule in `camchrome.css` is the thing to delete to go back). Lane F1 read the banner 156 px high at 820 × 1180 (the 108 px
  at 1280 is the review's reading of the old banner, not taken again as a row) and all five strip buttons, PAUSE, NOT-HALT and the hold (64 px) reached by `elementFromPoint` at 820 × 1180 – a throwaway probe, not kept;
  `camchrome.spec` holds the case at the project's viewport. Not measured: 600 px, English.
  `CamStage` also owns what `Stage` did here: `useCamKeys()` (`components/cam/useCamKeys.ts`, mounted once,
  resting while the series flow is open), `useSimClock()` (`components/useSimClock.ts`, shared with `Stage`), the table whatever view was chosen last with "Folgen" never following into it,
  and it leaves for the Job when the drawing is gone (it then renders nothing). Where the grid leaves the picture room: the picture and the strip are 1060 px wide at 1138 (lane W1a's
  re-measure for `legend.spec` and `camchrome.spec`); the free picture (`.cam-pic`, every window closed) was measured – mouse, headless Chromium, private builds of the reviewed tree 65b1947 (the review's skeptics, finding `free-share-600` and `labels-on-ragged-grid`; the grid has not changed since but for the alarm row, which is empty without an alarm – not measured again) – at about 61 % of the window at
  1138 × 712 and 1280 × 720 (60.8 and 60.8 % in one run, 61.0 and 60.9 % in another), 62.7 % at 1024 × 768, 63.1 % at 1366 × 768, 72.8 % at 1920 × 1080 and 66.2 % (66.3) at 820 × 1180; `camchrome.spec` holds 55 % at the project's viewport and at
  820 × 1180 and nowhere else. **Below that the 55 % is NOT held** (same skeptic): 700 × 900 58.5 % (touch profile 57.0 %), **600 × 800 53.6 % (touch 51.9 %)**, and short windows – 1280 × 600 54.3 %, 1024 × 600 54.5 %: the chrome is a fixed
  ≈ 250 × 78 px and the status bar wraps to a second row below 1024 px (an old rule, unchanged by Layout M), so the share depends on the height too and "from 700 px up" would be wrong as well; nothing is hidden or overlapped there and the
  picture stays a usable box (522 × 493 px at 600 × 800). **With "Beschriftungen zeigen" on** the widened column takes it below 55 % at the tablet's viewport (54.3 % at 1138 × 712) and down to the line at the desktop's (55.0 % at 1280 × 720; 56.0 % at 820 × 1180)
  (labels off 61.0 / 60.9 / 66.3 % in that run; the spec runs with the labels off). No decision waives the 55 % for 600–700 px; decision 11 names no device there.
  **One layout from 600 px up** – the desktop, a tablet lying or upright, an iPad: there is no bottom `Sheet` in the CAM – except the series flow's own panel, which is the `Sheet` of every other place below 1024 px or upright (`App`'s `SHEET` query) – and no layout for a machine screen (under 600 px the phone's
  `Monitor` is unchanged; the `Sheet` and its 56 px token stay for the other places and are what an iPad upright needs there).
  **The series flow keeps a panel and hides the chrome.** While `useSeries.open` the series panel (`cam/CamSeriesPanel.tsx`: `SeriesCard`, untouched) lies beside the picture as every panel
  does (`App`: `hasPanel = !chrome || seriesOpen`; the place's content for `cam` is that panel and nothing else) and `data-series` on `cam-card` takes the chrome away: the top bar is
  `display: none`, `--cam-tools-w` is 0, the column, the strip and the windows are NOT mounted (so no press or key reaches them), and "Großbild" (`stage-wide`, `data-find="wide"`) is a
  button of the top row – it exists only there. The picture's box stays at ONE place in the tree whatever the flow does, so the table is not mounted again and a view the operator moved is
  not lost (measured in phase 1: the scale was the same through open and close). `useCamKeys` rests while the flow is open.
  **Targets.** `.cam-chrome { --cam-target: 2.75rem; --target: var(--cam-target) }` (`camchrome.css`): **44 px for everything inside `cam-card`** – the bar, the column, the strip, the view's
  buttons, the windows with their rows and fields – and the room the legend keeps from the view's buttons (`--target` + 1.5rem, 68 px). The token is set on that one element, so every utility
  (`min-h-target`, `size-target`) and every `var(--target)` rule inside reads it and nothing outside does. **What keeps its size:** PAUSE and NOT-HALT (PAUSE measured 56 px), every
  `HoldButton`, the jog keys and the global audits keep 48 (56 on a coarse pointer under 1024 px) – `SAFETY_MIN` in the specs never follows the chrome's token; the number pad and the bubble
  of a long press are portals outside the chrome and keep the app's token (read from the structure, not measured); the handle's reach (`HANDLE_PX` 24, a 48 px target) is a constant of the
  table picture, not a token. `control.spec` measures PAUSE, NOT-HALT, the hold buttons and the jog keys at their size on Start, in the Job with the jog panel and in the CAM with a part
  drawn (raising `SAFETY_MIN` by hand to 56.5 made it fail); `camchrome.spec` every control of the chrome at 44.
  **The top bar** (`CamTopBar` with `CamBar`, `styles/cambar.css`): ONE row, `height: var(--target)`, in every state of the bar; the top row is 52 px and the picture below it does not move
  with a selection (the bar's fields and selects are a target plus the two borders of their shell – 46 px – and overflow the row by a pixel each side inside the padding;
  `test/camStripCss.test.ts` holds `height: var(--target)` on `.cam-topbar-row`). Left to right: the way back (an icon; its name "Zurück zum Job" is the label and the title, the drawing's
  title `h2` is cut to 1 px and stays in the page), **`cam-bar`** (kind with its glyph – five kinds of cut, a neutral one each for "nicht fräsen" and "verschieden" – and the depth: word,
  short word, field, reset – "The bar of the selection" below),
  **`cam-bar-extras`** (a sibling of the bar, not inside it, only with parts selected: the size fields `cam-bar-size-w|h|d|l|rx|ry`, the part's cutter `cam-bar-tool`, "Kopie anlegen"
  `cam-bar-duplicate`, "Auswahl löschen" `cam-bar-delete`), **"…"** `cam-top-props` ("Eigenschaften öffnen": opens the properties window on the tab Teil with a selection, else Zeichnung, and
  closes it with the next tap; it is not `cam-more`, which is the column's flyout), undo (`data-find="cam-undo"`) and redo at the right end (closed with their own reasons on a tap: `cam.undoNothing` "Es gibt noch nichts rückgängig zu machen.", `cam.redoNothing`). **Tiers:** where the row is too narrow the style
  sheet drops what is least needed and never squeezes it – `@container cambar` on `.cam-topbar` (the bar's own container, not the screen) at 1170 / 952 / 848 / 723 px of the bar's width: the
  cutter goes and the reset is its icon; copy and delete go; the stack of the depth's word and its source gives way to the short word "Tiefe" (en "Depth") before the field – a word, no longer the letter "T", which read as the tool of the
  bar's own "T3" – and the kind select is narrower (8 rem); the size goes and the kind select is narrower still (7.5 rem, less padding) with the depth's field at 4 rem. The way back, the kind, the depth's field, "…", undo and redo stay at every width. The bar's room is the viewport less 94 px (measured), so the five widths 1280 / 1138 /
  1024 / 820 / 700 walk five distinct tiers and 600 px (506 px of room) holds the narrowest (`camchrome.spec`, no overlap, no overflow, one height, in every kind of state; lane F1's throwaway probe at 13 widths for a rectangle, an ellipse, a slot, a star and
  a gear found no overlap and a gap of at least 8 px down to 600 px); `test/cambarCss.test.ts` holds the thresholds against the measured needs (1162 / 944 / 840 / 715 / 495 px, 8 px of slack; the word "Tiefe" is 35 px wide in German and 41 in English,
  whose needs are 721 and 501 px; the room at 820 is 726 px, so the tier holds with 11 px to spare). **What the bar drops, the window keeps**: "Duplizieren" and "Löschen" and the size fields are in the properties window at
  every width, and so is the part's cutter select – for ONE part in its own block, for two parts or more in the card "Auswahl" (Stage 3.3, "The properties window as rows" below: one cutter select for all of them – the bar's select works on all of them too and is gone below 1170 px of bar; where the card lies in the window's height is an open point – "Open and not changed by Stage 3.3").
  **The column** (`cam-add`, `CamTools`, `styles/camtools.css`; `role="toolbar"`, vertical, "Zeichnen", `data-find="cam-draw"`): seven symbol buttons – Rechteck, Kreis, Langloch, Text,
  "Datei (DXF, SVG)", "Weitere Formen", and after a rule Messen. **A tap puts the thing on the table at once, selected, where the eye is** (`addSketch`, no form, no mode, no drag-to-draw);
  the tap on Text also opens the properties window on the tab Teil in the same commit, where the words are typed and the field takes the keyboard as it shows (`focusNewText`). "Weitere
  Formen" is a `Flyout` beside its button (`cam-more` opens `cam-shapes-more`, `data-side="right"`): Ellipse, Stern, Zahnrad, Spirale – named buttons inside `cam-add` with symbol and word; a
  choice adds the shape and closes it, a tap elsewhere closes it, the quick search opens it. Messen is a switch (`cam-measure`, `aria-pressed`, a thicker rim and a filled ruler – not a
  checkbox any more). The two hidden file inputs `cam-file` (.dxf/.svg) and `cam-project-file` (.json) are mounted by the column. There is no tool "Auswählen" – a tap on a part selects it.
  The column's cell is as wide as what is in it (`--cam-tools-w`: one target and a margin, `max-content` with the labels on).
  **The hint line** (`CamHint`, `data-testid="cam-frame-hint"`, `data-find="cam-frame"`, `data-kind`; pure decision `hintOf` in `lib/camHint.ts`): a line of one target's height in every
  state – up to TWO lines of text inside it (`line-clamp: 2`, 14 px; a measured number and its word never part, `.cam-hint-pair`) – the rest cut with an ellipsis and whole in its `title`, `aria-live="off"`. Lane F1's probes (not kept) found no cut at 1024 (256 of 256 px),
  at 700 (185 of 185) and while measuring at 1138 (318 of 318 px); no kept assertion pins "no ellipsis", and it is still cut where the line is under about 100 px (a 600 px window). It says, the first that applies: with Messen on and a point set the numbers
  (`cam-measure-distance|dx|dy|angle`, the angle counter-clockwise, y up) and an icon button "Messung löschen" (`cam-measure-clear`); with Messen on and nothing set what a tap does; the
  notes of the last file while they are fresh (`IMPORT_NOTICE_MS` 8 s: empty file, skipped elements, notes – `useCamImport`); **the sentence about the program on the table** – another
  program lies there, or the drawing's own is behind the drawing – with the symbol button `cam-show-drawing` ("Zeichnung auf den Tisch legen", closed with its reason while a job runs or no
  program can be made), which stays as long as the state does and is hidden only by a measurement or a fresh file note; the function used last ("Rechteck hinzugefügt", `USED_MS` 4 s,
  `useCamHint`); the Hand, putting tabs by hand; **what stands in the way** (`data-kind="attention"`, since the fix pass: a fault must not wait for the operator to open a window, and the strip's "Probleme" shows a number only) – the
  selection is ONE group whose depth cannot be typed (an imported file with an engraving beside cuts: "Gruppierung aufheben" in the properties window is the way out, which the bar has no control for), then a part that is not cut ("1 Teil wird
  nicht gefräst – Probleme öffnen"), then no program can be made; **then, since Stage 3.3, that a group is selected** (`data-kind="group"`: the selection is exactly ONE group of two or more parts – a raster, a file's
  contours, parts grouped by hand – where a tap on one hole took the whole group and a drag moves all of it, and nothing else said so or said how to get to one contour: "Gruppe aus n Konturen: zusammen bewegt.
  Einzeln: Gruppierung aufheben.", `camChrome.hint.group`, `HintState.group` = the count, 0 otherwise; **its own kind, never `attention`** – that one is "what stands in the way", which `bar.spec`, `camchrome.spec` and the strip's
  "Probleme" tell apart, and a group is neither a fault nor in the way; it comes after the `attention` branches, so a group whose depth cannot be typed still says that; short on purpose – the line is two lines of 14 px in a box of 185 and 256 px at 700 and 1024 wide (Stage 3.2's readings), and what a cut takes is the end, "Gruppierung aufheben", whole in the `title`; **whether this
  sentence is cut at those widths was reasoned from its length at the fix pass; `e2e/selection.spec.ts` has a case on the line's kind, height, number of lines and tooltip that records whether the end is cut – its result is the line "Gate of Stage 3.3"**; the sentence has no button: the way out is the symbol in the properties window); and otherwise the standing sentence – the way to several parts, a frame, its words following `useUi.oneFinger` (never claiming a drag draws a
  frame where the setting moves the view), with nothing drawn what the tools in the column do. It is where the card's `FrameHint` and the measure's result were; the entry `camFrame` and the
  last stop of every chain of the selection's functions (`cam-frame`) point at it.
  **The strip** (`CamStrip`, `cam-strip`, `role="group"`): the hint line (`flex: 1 1 0`), "Fangen" (`cam-snap`, `SnapButton`: a switch, `aria-pressed`, a rim and a filled magnet), "Anzeigen"
  (`cam-display-button`, a `Flyout` upward, `cam-display`: "Abstände zeigen" `cam-gaps`, "Beschriftungen zeigen" `cam-labels` and the key sheet's pointer line), "Probleme"
  (`cam-problems-toggle`, a count in a tinted mark only above 0 – `aria-hidden`, the count is the button's `aria-description`, the name stays "Probleme"; **its room is kept whether a count shows or not** (`.cam-strip-count-slot`: 1.875 rem and a 0.25 rem margin, 34 px, the mark of one digit – so no strip
  button moves under a finger when a problem comes; Probleme is 34 px wider at every width, 80 px in the symbol form at 820 × 1180 instead of 44 – lane F1's reading – and the hint line 34 px narrower; `camchrome.spec` asserts x and width of the five buttons
  before and after a problem, 0.5 px); `splitProblems` in `lib/camProblems.ts` is the one function for the number and the window's lists), "Teile" (`cam-parts-toggle`) and at the right end "G-Code erzeugen" (`cam-hand-over`,
  `data-find="cam-hand-over"`). The two window buttons carry `aria-expanded` and `data-open` (a rim, a tint and a bolder word – never colour alone), a second tap closes the window.
  **One tier:** `@container camstrip (max-width: 52rem)` – above, the four word buttons (Fangen, Anzeigen, Probleme, Teile) show their words; at or below, their symbol alone, 44 px wide (Probleme keeps the slot of its count), the
  word clipped and never `display: none` (the accessible name is the word at every width, `title` too); the count stays; "G-Code erzeugen" keeps its words. `camchrome.spec` runs the five viewports and asserts words above 832 px of strip and the symbol alone below (the container query reads the strip's content box, so the strip itself is 848 px there – 16 px of padding; the spec compares the whole strip, and none of its five widths lies near the threshold); the strip widths 1202 / 1060 / 946 / 742 / 622 for the viewports 1280 / 1138 / 1024 / 820 / 700 are lane W1a's readings (its contract; the spec does not pin them – `legend.spec` names 1202, 1060 and 742); `test/camStripCss.test.ts` holds the threshold against the widths it was
  measured from (119 + 132 + 105 + 68 + 169 px of words – 105 is Probleme without the slot –, 8 px gaps, a count of two digits 42, the hint at least 140 px; the slot's 34 px and its margin are held there too). One row of `--cam-row`, so the picture above never changes its size
  with a sentence. **"G-Code erzeugen" keeps the one tap and the disabled/reason logic of the old card's button** (`remake({ take: true })`, then the Job's Vorbereiten and out of the CAM;
  closed while nothing is drawn (`camChrome.strip.nothingToCut`), every part is hidden (`cam.hide.allHidden`), the tool list lets no program be made (`cam.tools.noProgram`, which now points to "Probleme" and no longer to the
  deleted card "Ansehen und übergeben"), the two sides stand in the way (`camChrome.strip.flipBlocked`) or a job is under way (`cam.jobRuns`) – each with its own sentence on a tap, no longer the generic "Dafür fehlt noch eine Voraussetzung – sie steht in dieser Karte"): it is deliberately no hold
  and not docked – its place at the right end, far from the bar and the column, and the hint line naming what it replaces are the guard. **A part that is not cut is said once more where the operator lands:** after a successful `remake({ take: true })` the
  button reads the store again (the state it captured is the one from before the program was made) and, where `splitProblems(…).notCut` lists a part, adds a warning to the log (an `error` line, `cam.generatedNotCutOne|cam.generatedNotCut` with the
  texts of the problems – `problemText` in `lib/camProblems.ts` is the one text of a problem –, the message group `camNotCut`, new because `file` says "nothing was loaded"): the Job view does not show the drawing's problems and the tap handed the
  program over all the same; `camchrome.spec` holds it.
  **The windows** (`ui/float.tsx`: `FloatWindow`, `Flyout`; `styles/float.css`; `CamDrawers`; state `useUi.camDrawer` = `parts` | `props` | `problems` | null): at most ONE is open; each lies
  in the picture's box at its top right (`.cam-pic .float-window`: 0.5 rem from the top, 4.25 rem from the right – clear of the view's buttons –, 26 rem wide, 24 rem for the parts and the
  problems: 416 and 384 px measured, `max-height: calc(100% - 1rem)`), opaque, over the table and the legend, with a header (its name and a close button `<id>-close`, a `SymbolButton`) and a body
  `.panel-body.float-window-body.cam-win-body` that scrolls – **`.panel-body` stays the scroller contract**, so `CamTabs`, `CamText` and the number pad (which lifts a field out from under
  the pad, `scrollAbovePad` in `lib/numpad.ts`) work in it as they did in the panel – **and the pad gives the window the room it lacks**: a field near the foot of a window cannot be scrolled above the pad, the window ending where its content does (the nest gap, the last field of the properties
  window, lay under the pad at 1138 × 712 and at 820 × 1180 until the fix pass – `e2e/camwindow.spec.ts`), so `NumpadLayer` adds the shortfall as inline `padding-bottom` of `.float-window-body`, once, and never takes it away while the window lives (taking it
  away when the pad closes would move the content under the finger that closed it); **the price: a window that has had a pad keeps that empty room at its foot** (about 115 px in the case lane F3 measured). A window is no dialog: it traps no focus, never takes Esc (the abort dialog owns it) and PAUSE and
  NOT-HALT are never covered (they are in the status bar). It carries `data-no-gesture` for the gesture layer – the root of every `FloatWindow`, open or closed, and the host of every `Flyout` – and since the fix pass `test/floatWindow.test.tsx` pins it as a property of the markup (lane F3's mutation, the attribute
  taken from `FloatWindow`, failed 2 of its 3 cases); the browser case that a press on a window draws no frame holds without it, the window lying over the canvas, which is why lane W1a's hand mutation M3 of the same had been the one of nine that stayed green. **Mounted and
  `hidden` while closed, registered through `registerFold`:** a closed window (and the closed flyouts) is opened for the quick search before it scrolls to and outlines an element – a layout
  reveal like unfolding a `Fold`, never a click for the operator, never a focus. **`useUi.go` closes a window – going out of the CAM and going in – and keeps it for `go('cam')` from the CAM** (the
  search going to something of the workspace, the tab "CAM" tapped again – closing first would unmount the parts' rows and put the search on the window instead of the row); `leaveCam()`, the jog panel's way to Einrichten and `openSetup` do not touch the flag, so the next `go('cam')` – the one way in, `openCam()` – is what closes it.
  - **Teile** (`cam-parts-drawer`, `data-find="cam-how"`, `PartsDrawer`): the list of lean rows `li.cam-row` – **ONE row per GROUP since Stage 3.3: a part alone in its group is the row described here, a group of two or more
    parts is a `GroupRow` (below)** – the box `cam-pick` ("Kontur n zur Auswahl"), the name `.cam-name`, colour pill,
    order badge `cam-order-badge`, the eye `cam-eye` (`data-find="cam-hide"`) – the controls of a row's head 8 px apart (`.cam-head { gap: 0.5rem }`; they were 4 px; the name is one cut line and gives the room; `e2e/arrange.spec.ts` asserts box → name and name → eye of at least 8 px in every state of a row, a hidden part's word and the order badge included) –, how it is cut in words `cam-summary` (a button that selects as the name does) – and below the list, never above
    it: the note of hidden parts with `cam-show-all`, the relief hint, the back-text hint and "Zeichnung leeren" (`cam-clear`). **The rows are mounted only while the window is open**
    (`cam-contours` with them): the docblock of `PartsDrawer` gives, measured with 200 parts made with the raster (headless Chromium, software raster), 25–40 ms more for the frame after
    every change of the selection when the rows are mounted hidden, 70–140 ms more for applying the raster, and 35–45 ms saved on opening; the price is that the quick search cannot land on a
    row's eye in a closed window – it ends at the window (`cam-how`) and opens it. `ItemRow` is `memo`'d with `sameRow` (`cam/CamRows.tsx`, re-exported from `CamCard.tsx`) as before.
    **One row per group – `GroupRow`** (Stage 3.3; `components/cam/GroupRow.tsx`, pure `groupRows(parts)` in `lib/camGroupRows.ts`; the operator's wish: a raster of holes is no wall of rows; decisions in `docs/cam-umbau-entscheidungen.md`, "Stufe 3.3"):
    `groupRows` puts every part into the row of its group, **a group's row standing at the place of its FIRST part** – a raster's copies are appended after the originals and a group made by hand of parts 1 and 3 has the part between them as a row of
    its own after it. A group of ONE part is exactly today's `ItemRow` (same DOM, names and test ids, numbered by its place among ALL parts, in a group or out of it); a group of two or more is `li.cam-row.cam-group-row`
    (`data-testid="cam-group-row"`, `data-group`, `data-count`; `memo`'d with `sameGroupRow`: same group, same numbers, and every part the same object or the same under `sameRow`, so moving, turning or mirroring a drawn raster draws no row). **The head**
    (`.cam-head`, 8 px between its controls, one set of children in every state): the box `cam-group-pick` ("Gruppe aus m Konturen (span) zur Auswahl" – takes the whole group in or out, `toggleSelect(group)`), the disclosure button `cam-group-toggle` (`aria-expanded`, "Konturen der Gruppe (span)
    zeigen" / "… verbergen", a plain `Button`), the name `.cam-name` (a button: "{span} · Gruppe aus {m} Konturen", one cut line, whole in its `title` and `aria-pressed`; it selects the group, and a tap on the one selected group lets go of it, from "everything" or several
    it picks this group alone), the colour pill only where ALL parts have the same colour, and the eye of the whole group `cam-group-eye` (`data-testid` only, no `data-find`; "Gruppe aus m Konturen (span) ausblenden" / "… einblenden"). **The name leads with `numberSpan(numbers)`** – where the parts stand in the list,
    what tells one group from another, so it comes first as a part's number does: a run of consecutive numbers is "1–4" (byte-identical to the range the first version printed), a single part "5", runs are joined by ", " – parts 1, 3 and 4 are "1, 3–4", 1, 2 and 5 "1–2, 5", so a range never claims a part that
    stands between two others – and beyond `SPAN_RUNS` = 4 runs the first three and the last number ("1, 3, 5, … 599", so a scattered group of hundreds makes no name of any length and the first number still keeps two groups' names apart). **The line under the head** (`.cam-group-line`, one target high): the state of the eye in a word where any part
    is hidden – "ausgeblendet" where ALL are (`cam-group-state`; the row is then set apart, `hidden-part`: dashed, never faded), "teils ausgeblendet" where some are (the row is not set apart; the word and the eye's own state say it) – in front of the summary `cam-group-summary` (a button that selects as the name does:
    the words every part's own summary has in common – `rowSummary` – else "verschieden"); beside it, in the second column of the row's grid, the cross `cam-group-remove` ("… entfernen"). **The state word is in the line and not in the head** because in the head it took the name's room (the review at the 384 px window: the name's box 184 px with nothing hidden, 86 px
    with "ausgeblendet", 55.3 px with "teils ausgeblendet" – "Grup…", and two rasters of one size read alike); with the move the head is the same in all three states. **That the name's box is now at least 120 px wide in all three states was reasoned from the CSS when the fix pass was made** (184 px less the colour pill and its gap, about 148 px; the review's readings were of the states before the move) **– `e2e/selection.spec.ts` has a case that asserts it folded, partly hidden and hidden at 1138 × 712 and at 820 × 1180; its result is the line "Gate of Stage 3.3"**. `store/cam.ts`: **`setGroupHidden(group, hidden)`** – ONE `remember()` and one `update()`: the row asks for hidden where any part is in sight and for shown where none is; a registration hole is never touched; nothing is remembered
    where every part is as asked – and **`removeGroup(group)`**, one step too, the selection pruned as `removeItem` prunes it, a registration hole never taken with the group's parts and nothing remembered for a group the drawing does not have; both go through `update`, so the job lock and `ahead` hold as for a part's eye and ×.
    **Unfolded** (`useUi.groupsOpen`, a set of group numbers, `toggleGroupOpen`; not persisted, closed by default – also for a raster of 600): the parts of the group stand below as today's `ItemRow`s (`ul.cam-list.cam-group-parts`, `cam-group-parts`), mounted only while the group is unfolded AND the window is open, each numbered by its place among all parts
    (a thin border sets each apart, the row's own look where selected or hidden, no opacity). **What is unfolded is a group NUMBER and the numbers of one drawing mean nothing in another** (every page starts counting at 1, so a file from another session holds the same raster number): `foldGroups()` in `store/cam.ts` empties the set in `openProject`'s success path (after the
    try/catch – a refused file leaves the drawing and what is unfolded as they were), in `close()` and in `clear()`; the review reproduced the stale fold with a 600-part raster (600 `ItemRow`s mounted unasked, 925 ms in jsdom – not a browser figure). **A nested row's box, name and summary act on the whole group – only its eye and its × are the part's own** (the box is named for ONE contour,
    "Kontur 4 zur Auswahl", and ticks the whole group, as it did for an imported group and a group made by hand before; the review's nit eyes:F6; the name is not changed because the e2e helpers find a part's row by it – `partRow`). One part of a group is selected only after "Gruppierung aufheben" (or a frame that touches only it after the
    group is taken apart). **The notes below the list** (hidden parts, relief hint, back text, "Zeichnung leeren") **count PARTS as before.** **No order badge on the group row** (a part inside an unfolded group keeps its own; catalog `cam-grp4`); the group row's disclosure button and eye are plain `Button`s,
    not `SymbolButton`s: **no long press names them** (a `title` and an `aria-label`, the deviation from DESIGN.md §8 that the eye and × of the single rows already have – catalog `cam-lm9`, `cam-grp9`). **Measured by the review's eyes lens** (headless Chromium, software raster, 1138 × 712 at DPR 2.25, a raster of circles Ø 12 mm made through the UI, 5 runs, medians, the tree HEAD 5c71b4d before the fix pass | the
    baseline 1232ec7 where every copy was a group of its own, so a part's row each): at 600 pieces opening the parts window 24 | 181 ms (blocking 0 | 162), "Alles auswählen" with the window open 148 | 348 ms (blocking 226 | 413), a tap on a row 130 | 312, applying the raster 2 030 | 2 061; **unfolding the group of 600 – 210 ms, blocking 209 –** is the mount of 600 rows and has no baseline;
    at 200 pieces open 30 | 78, select all 64 | 129, pick 58 | 122, apply 784 | 744, unfold 65. Not comparable and so not quoted as a gain: the group's eye against one part's (54 | 1 472 ms at 600 – a different action). Not measured: a real GPU, an iPad, Safari, DPR 1.
  - **Eigenschaften** (`cam-props-window`, `data-find="cam-props"`, `PropsWindow`): a `SubNav` of two tabs "Teil" | "Zeichnung" (`useUi.propsTab`) pinned at the top of the body, over two
    panels that are both always mounted, the other `hidden` (`cam-props-part`, `cam-props-drawing`, each registered through `registerFold` so the search switches the tab). **A tab that comes
    up starts at the top of the one scroller** (`TabPanel`'s layout effect; the quick search scrolls on from there). The pinned height of the window is its `.subnav` (68 px): `pinnedHeight`
    counts the sticky `.workspace-head` of the series panel or the `.subnav` and `scroll-margin-top` there is a target + 2 rem, so what is brought into view stops below the tabs. The tab
    Teil is `CamArrange` – "The properties window as rows"; the tab Zeichnung is `DrawingProps`: the drawing's cutter `cam-tool`, the default depths, `cam-advanced`, `cam-avoid-default`,
    `cam-route`, the colour fold `cam-colors`, `cam-sides`, the series entry `series-entry`, "Projekt öffnen …" and "Projekt speichern" (`cam-project-save`), "Als .nc speichern".
  - **Probleme** (`cam-problems-window`, `data-find="cam-done"`, `ProblemsWindow`): `cam-problems-none` (only when nothing else is listed), `cam-other-job` (a sentence only – the one button
    that puts the drawing on the table is the hint line's), the cutters the program uses, `cam-tool-notes`, `cam-problems` (not cut), `cam-differences` ("Gefräst, aber anders als
    gewünscht"), `cam-flip-notes`, `ImportNotes` (`cam-notes`).
  **The properties window as rows** (decision 8; `ui/prop-row.tsx` – `PropRow`, `PropPair`, `PropSection`, `SymbolGrid`, `splitLabel` –, `components/cam/PropFields.tsx` – `NumberRow`,
  `NumberPair`, `SelectRow`, `CheckRow`, `ChoiceRow`, `GridButton` –, `styles/camprops.css`): name on the left, value on the right, ONE row per value (46 px; a segmented choice 48, a text's
  words 68, each kind the same in every state), the unit a quiet suffix inside the field (`.prop-unit`), below them grids of 44 px symbol buttons; no background, opacity or tint on any row
  or field (`test/propRow.test.tsx`). Two values that belong together share a row with each field keeping its own whole name: Größe (B/H), Lage (X/Y; Mitte for round things), Radien (the
  ellipse's, a star's outer/inner, a gear's outer/root, a spiral's start/end), a slot's L/B, the corners Oben/Unten, the tab's Steg (B/H, also in the colour card and the drawing's default).
  A `Deviation` dot of a pair stands after the row's word.
  **The accessible-name rule:** every control keeps the name it had; the visible word of a row is NEVER a second name – rows are plain `div`s (a wrapping `<label>` would add the word as a
  second name, and `getByLabel('Werkzeug', { exact: true })` would find two selects); only a switch row is a `<label>` (Ecken meiden, Drehen erlaubt (nur 90°), Gleichlauf (sonst
  Gegenlauf), Standard: Stege meiden Ecken, Fahrwege kürzen, Von beiden Seiten fräsen) – the price is that a tap on a row's word focuses nothing. **The one exception is the row "Haltestege"**, which has the button "Stege einstellen" beside the box:
  one label around both made the whole row a hit area of the switch that reached the button with nothing between (the review: label 796–972 px, button 972–1186; a tap just left of the button switched the tabs off instead of opening their
  panel). Since the fix pass that row is a plain `div.prop-row` (`CheckRow` with `extra`, `.prop-check-split`): the word is the box's own `<label htmlFor>`, the box keeps its `aria-label`, its hit area is a target high by a pseudo box above and below and no
  wider, and the button stands 8 px beyond it with nothing between that takes a tap (`e2e/tabs.spec.ts` hit-tests along the row; the one label put back made it fail).
  **What became a symbol** (name = accessible name = `title` = what a long press shows, the old words; the `textContent` is EMPTY): Duplizieren, Löschen, Alles auswählen, Auswahl umkehren,
  Gruppieren, Gruppierung aufheben, the four turn and mirror buttons, the six align and four distribute buttons, "Auswahl aufheben" (a dashed box with a slash, `deselect`, 44 px – not the cross of the window's own close).
  **Their glyphs were redrawn in the fix pass** (24 px, looked at 3× in both themes; `components/Icon.tsx`): Alles auswählen is a dashed box with a tick, Auswahl umkehren a solid and a dashed box with two swap arrows, the four distribute buttons three
  boxes with brackets over the gaps ("Abstände") or ticks at the centres ("Mitten"), horizontal and vertical (the four Lucide entries had to leave the `LUCIDE` map, which overrode the app's own paths); the column's "Datei (DXF, SVG)" is Lucide's `FileDown`
  (`file`, which is also the icon of the Job's "open" entry in the quick search – not looked at there). Names and titles are unchanged; the words of the labelled mode lost their arrow glyphs (↺ ↻ ↔ ↕): "90° links", "Links/rechts spiegeln", "Mitte waagerecht",
  "Abstände in X", "Mitten in X" and so on. **What stayed a word** (a commit or a
  state): Stege einstellen/setzen, Gleichmäßig verteilen, Schließen, Früher/Später/Automatisch, Reihenfolge zurücksetzen, Anwenden/Abbrechen, Verschachteln, the suggestions, Serie öffnen,
  Projekt öffnen/speichern, Als .nc speichern. **Order inside `cam-arrange`:** the head (`cam-selected` and the deselect button), a text's block, the value rows and "Farbe", the fold "Ecken
  einzeln" (two pair rows), the notes, **`PartOptions` – INSIDE `cam-arrange`** (`cam-part-options`, one `cam-part-options-of` per contour: side, the tabs' switch with "Stege einstellen"
  `cam-tabs-open` in the same row, the panel `cam-tabs`, direction, relief, the part's cutter –
  **for ONE part selected** (alone, or the only part of "everything"; Stage 3.3: **for two parts or more it is the card "Auswahl" instead**, "The card Auswahl" below – `optionParts` is deleted), the edit grid (`cam-edit-actions`), the turn/mirror
  grid, the align fold (`cam-align`, with distribute and Verschachteln inside), `cam-path`, `cam-order`, `cam-raster`. **The align section says what its buttons do in one line each** (`cam-align-short`, `cam-spread-short`, `cam-nest-short`) **and keeps the long sentences in the fold "Hinweise"** (`cam-align-notes`, `useUi.depth.camAlignNotes`, closed until opened
  once, no `data-find`; inside it, in this order: `cam-align-hint` with its count, `cam-spread-hint`, `cam-nest-hint`, the two-sided note) – they stood permanently and made the window taller; a test that reads them opens the fold first (`test/alignNotes.ts`:
  `openAlignNotes` opens it and asserts the three hints are no longer `hidden`; `e2e/nest.spec.ts` asserts the nest hint hidden, then opens the fold). Measured by lane B3b against a build of the tree before it (headless
  Chromium, 13 scenes): the content height went down (a rectangle 927 → 828 px, two parts 1597 → 1284, a text 949 → 828; the drawing tab with everything unfolded barely, 2205 → 2177 px); the
  role-and-name sets of all controls were identical in 14 scenes (new group names were added: "Teil bearbeiten", "Drehen und spiegeln", "Ausrichten", "Verteilen" and the pairs); the
  quick-search walk landed on the same anchors in 5 states; no control under 44 px, no gap under 8 px apart from the 2 px between the segments of one segmented control, no horizontal
  overflow at 1138, 1280, 820 and in English. **Lane F3's content heights after the fix pass** (1280 × 720, window body 395 px, from the reviewed tree to now; labels off): a rectangle 828 → 828 px, a rectangle and a circle selected 1284 → 1076, three parts 1230 → 1022
  (labels on: 932 → 932, 1544 → 1388, 1490 → 1334); with "Hinweise" open three parts are 1370 px (+348). **The window is still about 2.6 screens tall with three parts selected (1022 px in a 395 px body) – not changed.**
  **The card "Auswahl" – one card for any selection of several parts** (Stage 3.3, step 1; the operator's wish of 2.12.2026: "Wenn ich mehrere Objekte in CAM ausgewählt habe, z. B. eine Lochreihe, werden mir die ganzen einzelnen Karten dafür angezeigt; wenn ich jetzt den Fräser wechseln möchte,
  muss ich das für alle einzeln tun" – a row of holes showed one block per contour, several groups none; `components/cam/PartOptions.tsx` decides, `components/cam/SelectionOptions.tsx` is the card, pure rules in `lib/camSelectionOptions.ts`, `lib/camOptions.ts` has `PER_PART_MAX`, `oneGroup`, `isSimilarity`):
  the selection's parts are `selectedParts` (registration holes are none). **0 parts: nothing. Exactly ONE part: today's block** (`cam-part-options` > `cam-part-options-of`, every name, test id and behaviour as before: "Richtung Kontur 3", `CamTabs`, tabs by hand). **TWO OR MORE parts – one group of many
  contours, a raster, several groups, "everything": ONE card**, `section[data-testid="cam-selection-options"]` with `data-count` = the number of parts, headed and named "Auswahl: {what}" (`selectionWords`: "Gruppe aus n Konturen", "n Teile", "n Teile, m Konturen", the words of the window's own head). **One row each, and each only where it applies to at least one selected part**
  (`selectionControls`, `toolControl`): Seite ("Seite der Auswahl", `cam-selection-side` – a two-sided drawing, parts that are cut), Haltestege ("Haltestege der Auswahl", `cam-selection-tabs`, `data-find="cam-tabs-open"` – parts with a cut through the material, `through(kind)`), Richtung ("Laufrichtung der Auswahl", `cam-selection-direction` – `hasDirection`), Ecken
  ("Ecken der Auswahl", `cam-selection-relief` – `hasCorners`, where the cutter cannot reach a corner) and Werkzeug ("Werkzeug für die Auswahl", `cam-selection-tool`, `data-find="cam-part-tool"` – parts that are cut, and only where the tool list has a choice – more than one tool that is no probe – or a part already names a cutter, as the single block has it;
  its options are the bar's (`toolOf`): a cutter is open only if it fits every part it would be set on or is the one they all have, a probe is not offered). The cutter's name is deliberately not "Werkzeug der Auswahl" – that is the top bar's `cam-bar-tool` – so each control is found once in the workspace. **A control shows the value the parts have in common, or "verschieden"**: a select
  has a closed, selected option "verschieden" while the parts differ, the switch is a `Checkbox` with `indeterminate` (`aria-checked="mixed"`; a tap on the mixed state switches every part it applies to on, the next tap off); what is compared is what a part OWNS – its `climb` unset is "wie der Job" – never the value in force. **A choice is ONE `setItems(ids, patch)`** with `ids` =
  ONLY the parts the control applies to (the way round of an engraving is not touched, a relief goes only where there are corners, tabs only to a cut through the material): one `remember()` and one `update()`, so one step of undo whatever the number of parts, and two picks of one control in a row are one step (`setItems`' contract: same ids and key). **Where a row applies to fewer parts than are selected it says so on the screen**:
  a quiet visible suffix after the row's word in the `mark` slot – "2 von 3" (en "2 of 3"; `span.prop-sub.whitespace-nowrap[data-testid="cam-selection-some"]`, `aria-hidden`, the space before it outside the nowrap span) – and "gilt für n von m Teilen" as the control's `title` and `aria-description`; no suffix where it applies to all. **The spec had asked only for the title and the description; the review found that
  DESIGN.md §8 ("keine Information nur per Hover") wins over it, and the suffix was built in the fix pass.** The label column is 8.5 rem (136 px): "Haltestege 2 von 3" fits one line, "Haltestege 12 von 13" and a three-digit count wrap to two lines inside the row's 46 px (`.prop-label` breaks words) – **reasoned from the widths of the words when it was built; `e2e/selection.spec.ts` has a case that asserts it in the label column (no word cut, one row height, 8 px from the next) at 1138 × 712, 1280 × 720 and 820 × 1180 in German – its result is the line "Gate of Stage 3.3"; English is not measured**.
  There is no "Stege einstellen" in the card (tabs by hand are one part's): the switch, ticked on, opens no panel, and a `prop-note` under it while the tabs are on or mixed (`cam-selection-tabs-note`) says where they are set – three wordings: "unten „Konturen einzeln“ öffnen" (where the fold is), "erst „Gruppierung aufheben“, dann ein Teil wählen" (a group of several
  without the fold), "ein Teil wählen" (separate parts) – it must not say "ein Teil wählen" for a group, which cannot be done (the review, tests:F8). **The first option of the cutter select, and of the way round, says what the EMPTY choice gives** – what the parts are cut with once their own cutter is taken away: `toolOf().like` and `likeDirection` read each part
  WITHOUT its own `toolId` / `climb` (`effective({ ...part, toolId: undefined })`), so "Wie Farbe A (T… )" where all of them inherit the same colour's cutter, "Wie die Zeichnung (T… )" where they inherit the drawing's, and – where they would inherit different things – "Zeichnung oder Farbe" (`camChrome.bar.toolLikeEach`) and "Laufrichtung wie Job oder Farbe" (`selectionDirectionEach`; the review proposed
  "verschieden", but that is already the word of the closed mixed option and would stand twice in one select). **The review's one important finding (eyes:F1, confirmed twice):** `like` had been read from `effective(part)` (part > colour > drawing), so once the whole raster was given a cutter the first option said "Wie die Zeichnung (T3 …)" and picking it applied the drawing's T1 – a lying label on a CNC UI; it was
  a Stage 3.2 bug of the top bar's select too (byte-identical to 1232ec7), which the card had copied. Fixed once in `toolOf`, so `cam-bar-tool` is right too; `like.letter` is null where the cutter comes from the drawing; the single block's direction and cutter labels and the card's way-round label read the part without its own value likewise.
  **What a single contour has of its own stays reachable** (`singlyMode`): for ONE group of 2…`PER_PART_MAX` = 24 contours – decided by the distinct groups among the selected parts, not by the form of the selection, so "everything" of a drawing that is one group has it – the card is followed by the fold "Konturen einzeln" (`cam-parts-singly`, `Fold`, `useUi.depth.camPartsSingly`, closed until opened once,
  its children mounted ONLY while it is open) that holds today's block of each contour unchanged (its names, the tabs panel, manual tabs); it cannot be closed while the panel of one of its contours' tabs or "Stege setzen" is open (`tabsOpen`, `placing`: it is open = kept OR busy, so a closed fold never leaves tabs by hand with no "Schließen"). Beyond 24 contours, or for several groups, there is no fold – where a selected group holds
  several parts (`holdsGroupOfSeveral(parts)`: `parts.length` above the number of distinct groups, **the same predicate as the enabled state of the symbol "Gruppierung aufheben"** – `CamArrange` keeps its own copy, `apart`, and the card test pins that sentence and button agree) one sentence says the way, "Für einzelne Konturen: Gruppierung aufheben." (`cam-selection-apart`); several SEPARATE parts have
  none (the review, invariants:R1: the first version said it for separate parts too, and right after the operator had ungrouped, when the button is closed). **The card renders nothing when no row applies** (a group of engravings with a one-cutter tool list) – and then there is no fold either. **`hasCorners`** – asked for every part of a selection, a raster of 600 gears is 600 asks on every step of a drag – is kept in a `WeakMap`, per `source` where the placement is a
  similarity (`isSimilarity`: move, turn, mirror, even scale – so a drag hits the cache) and per laid contours otherwise; same answers as before (the review compared 7 200 cases without a difference; the non-similarity branch is pinned by a hand-built test of two items sharing ONE `source`, a stretch placement `{ a: 5, … }` and a 13-gon cut as pocket and inside – **a state no UI path reaches today**, all placement writers compose similarities).
  **Not looked at in a browser: the spacing of the note under the switch, the indeterminate glyph in both themes, English text widths, labels on.** Measured by the review (headless Chromium, software raster, 1280 × 720 at DPR 2.25, a raster of 600 circles made through the UI, 5 runs, medians, HEAD 5c71b4d | baseline 1232ec7 – the card against the bar's select): changing the cutter of all 600 takes 171 | 168 ms to paint
  (blocking 1 799 | 1 829 ms – the cause was not profiled); a jsdom drag with everything selected and the window mounted (20 steps, 2 runs per tree) 23.8 and 25.0 ms median against 24.9 and 20.9 – no cost of the card that showed. Tests: `camSelectionOptions` (pure: common values, applicability, the cutter control, `likeDirection`, `holdsGroupOfSeveral`, `singlyMode` at 24 / 25 / two groups, `hasCorners` after move, turn, scale, mirror and the stretch case), `camSelectionCard` (the real store: a group of
  3 holes → one card, no block per contour, fold closed; a cutter picked → all three, one undo; "verschieden" and a pick that unifies; an engraving beside cuts – applies to 2 of 3; the tri-state switch; the visible "n von m"; the first option after a pick; unique accessible names; the anchors; the fold open and closed, forced open by `openTabs`/`setPlacing`; 24 and 25 contours; several groups), `camBarFields` (the first option names what the empty choice gives), `camBarPanel`, `camPartOptions` (migrated: a group's blocks are in the fold).
  **Labels and the long press.** `useUi.labels` ("Beschriftungen zeigen", `lowrider-control.camLabels`, a JSON boolean, **this device's choice, never synced, no key of the settings
  document**, off by default; switches: the strip's "Anzeigen" menu and a card in Einstellungen → Maschine, `CamLabelsCard` `cam-labels`, entry `camLabels`): with it on the word stands
  beside the symbol – in the column (its cell then `max-content`, 168 px with the longest word, which costs the strip 116 px: the hint line 198 px at 820 wide, 78 at 700, 0 at 600, all
  measured without a count – lane I1's readings from its contract, taken before the slot of Probleme made the hint 34 px narrower at every width (not measured again); `camchrome.spec` holds only that the column stays within 200 px and grows by more than 60; the strip's symbol form until about 1024 px) and on the symbol buttons of the properties window (`GridButton`: **each grid is then a fixed one of two equal columns** – `data-labelled` on the button, `.symbol-grid:has(> .grid-button[data-labelled])` in `camprops.css` – the symbol left in its cell,
  the word after it, a word that does not fit cut with an ellipsis (`.prop-word`) and whole in the button's `title`; before the fix pass the buttons were chips of their own widths, 89 to 206 px, that wrapped into an orphan row; lane F3 measured German only –
  "Gruppierung aufheben" is cut to "Gruppierung aufh…" in its 191 px cell –, English not). **It reaches only the column and the grids of the properties window** – `camChrome.tools.labelsHint`, the text of the switch's card, said otherwise until the fix pass and says
  exactly this now – **and not the top bar's icon buttons, the strip's symbol form, the view cluster's four buttons or the windows' close buttons (✕)**: they carry `aria-label` and `title`, and a long press names them. **The long press** (`lib/longPress.ts`, pure state machine; `ui/name-hint.tsx`:
  `useNameHint`, `SymbolButton`; `LONG_PRESS_MS` = `TAP_MS` = 500 ms, finger and mouse alike, `NAME_LINGER_MS` 1.5 s): a press that long shows the button's NAME in a bubble beside it
  (`.name-hint`, a portal into the page, `position: fixed`, `aria-hidden`, no pointer, below the status bar – `namePlace`, as `ReasonLayer`) and **triggers nothing**: the click after the
  lift is swallowed, a slide beyond the slop, a second finger, `pointercancel` and a lost focus take the name away, `contextmenu` is prevented, and it registers nothing in `lib/holds.ts` (it
  is no "hold": it moves and confirms nothing). It is on the `SymbolButton`s only – and since the fix pass every symbol-only button of the workspace is one but the eye and the × of the parts window's rows – **since Stage 3.3 also the disclosure button and the eye of a group's row** – and the series flow's "Großbild" (an `aria-label` and a `title`, nothing
  more; the words of `camChrome.tools.labelsHint` name all of them: the eye and the × of the rows, the disclosure button and the eye of a group row, and "Großbild"): the column, the hint line's two buttons, the symbol grids of the properties window and its deselect, **the top bar's way back, "…", undo and redo, the bar's reset, copy and delete, the strip's Fangen, Anzeigen, Probleme and Teile (also in their word
  form), the view cluster's four buttons and every window's close button** – the review found those with a `title` only, which a finger never sees. Accessible names, test ids, titles and aria state are unchanged ("…" keeps its long `moreHint` as its `title`, the Hand its
  `handHint`). `test/longPress.test.ts` (the machine), `test/nameHint.test.tsx` (the driver), `test/camLongPress.test.tsx` (one button of each of the new groups pressed for `LONG_PRESS_MS` with real pointer events: the name shows, the lift triggers nothing, a short tap still
  works; lane F1's mutations – the back button and the view's "Einpassen" as plain `Button`s – turned it and the e2e red), `e2e/camchrome.spec.ts` (the column by mouse and by finger; the top bar's "…", the bar's "Auswahl löschen", the view's "Einpassen", "Teile" and a window's
  close button by mouse; "…" and "Teile" by finger). Not verified: a real long press on touch hardware (CDP touch only).
  **Quick search.** The anchor NAMES stay, the elements moved: `cam-draw` is the column (so a chain of the selection's functions ends `[…, 'cam-frame', 'cam-draw']`; with an empty drawing
  the first present is `cam-frame`, the hint line), `cam-how` the parts window, `cam-props` the properties window, `cam-done` the problems window, `cam-hand-over` the strip's button (the
  entry `camDone` is titled "G-Code erzeugen"), `cam-more` the flyout's button (entry `camMoreShapes`), `cam-labels` the card. New entries: `camProps`, `camProblems`, `camMoreShapes`,
  `camLabels`; `camHow` is titled "Teile" and carries the words of the draft entry `camParts`. Chains that now end in `cam-props`: `camDepth` (`cam-depth` > `cam-default-depth` >
  `cam-props`), `tabs`, `tabsPlace`, `tabsSpread`, `tabsAvoid`, `camPartTool`, `camRoute`, `camColors`; `camKind`, `camHide` and `camShowAll` end in `cam-how`.
  **The `wide` view action** ("Großbild") from the CAM without the series flow goes to Einrichten and toggles there (`store/find.ts`); in the series flow it stays and toggles.
  `cam-select-all` is on the page as soon as parts exist. `e2e/camchrome.spec.ts` asserts, for five queries ('Teile', 'Probleme', 'Eigenschaften', 'Farbgruppen', 'Standard-Frästiefe'), that
  the window opened, the target is outlined and in view and no control inside a window holds the focus; lane I1's walk of 57 entries was a probe and is not kept.
  **Deleted in Stage 3.2** (`git diff --stat 02fe266..65b1947`, the code as it stood when the review looked at it: 148 files, +15 069 −7 537; the fix pass that followed changed `src`, tests and specs again and was not counted): the panel beside the picture and the bottom sheet in the CAM; the reveal machinery R1–R7 –
  `lib/camReveal.ts` (`revealDecision`, `selectionMoved`), `components/tableReveal.ts`, `components/useCamReveal.ts`, `lib/pointers.ts` and `watchPointers`,
  `useCam.requestReveal`/`revealTick`, `data-reveal` – with `test/camReveal`, `camRevealPanel`, `revealGuard`, `tableReveal`, `pointers` and `e2e/camreveal.spec.ts`; the sticky
  `.cam-workspace-head` and the `@container cam-workspace` rules of the bar; the card "Zeichnen" (`CamAdd.tsx`, the tile grid), `ModeChips`/`.cam-modes`/`.cam-chip`, `FrameHint` in the card,
  the card "Ansehen und übergeben" (its three buttons went to the strip, the drawing tab and the hint line), the folds `depth.camAids` and `depth.camShapes`, `ItemRow`'s `hold()` with its
  layout effect (nothing above the list changes with a tap any more – the selection's numbers are in another window), the strip's "Eigenschaften" door (`cam-props-toggle`, `.cam-strip-door`:
  a stopgap of phase 2 that the top bar's "…" replaced). **Kept:** `components/usePinned.ts` (`usePinnedHead` for the series panel's head, `pinnedHeight` for `CamTabs` and `CamText`;
  `--cam-pinned` exists only there), `useKeepPlace` in `CamArrange` (the content above a button of the properties window still changes with the selection; `e2e/camwindow.spec.ts` shows it alive – without its `scrollTop` step "Auswahl umkehren" moved 160 px),
  `test/stickyHead.ts`.
  **Not built, and why:** the tool "Auswählen" (a tap on a part selects: decision 1), the "Nullpunkt" chip (Stage 4), drag-to-draw for the shape tools (a tap adds the shape at once, as
  before), the one-row head for the machine screen (decision 11: there is none), a legend inside "Anzeigen" (the legend stays on the picture, Stage 3.1).
  **Defaults taken while the operator was away – each can be changed, none was asked** (a shortened list, numbered here for itself; the full one – 21 points – is "Annahmen und Auslassungen" in `docs/cam-umbau-entscheidungen.md`, numbered differently): (1) docked bars, not floating; (2) 44 px inside the chrome only; (3) one layout from 600 px, no bottom
  sheet in the CAM, the series flow keeps its panel; (4) the properties window was first MOVED as it was and COMPACTED into rows afterwards; (5) "G-Code erzeugen" one tap at the strip's
  right end, no hold; (6) the Text tool opens the properties window; (7) `PartOptions` for ONE group only (**replaced in Stage 3.3**: (20), (21)); (8) Großbild only in the series flow, and the `wide` entry leaves the CAM; (9) the
  parts' rows mounted only while their window is open; (10) "…" as the one door to the properties; (11) pairs beyond B/H and X/Y (slot, ellipse, star, gear, spiral, corners, tab) so that
  tabs, gear and drawing did not get taller than before, and the segments of a tab strip 2 px apart (the shared `SubNav` pattern; `camchrome.spec` asserts their size, not an 8 px gap); (12)
  **symbol-only buttons:** decision 8 covers the drawing elements – the column and the properties window's actions – and the same exception to DESIGN.md §7 "icons always with a label" is
  used by the top bar's back, undo, redo, "…", copy, delete, the strip's symbol form, the view cluster and the windows' close buttons (✕); the operator has not confirmed it for those. Since the fix pass a long press names each of them (`SymbolButton`), so the name is no longer a hover title only; what still has only a `title` or an `aria-label` – the eye and the ×
  of the parts window's rows, the series flow's "Großbild", the Hand's longer sentence `stage.view.handHint` – deviates from DESIGN.md §8 "no information only by hover" (catalog `cam-view4`). **Taken by the fix pass, the same way:** (13) while an alarm shows in the CAM the toasts lie
  at the top of the picture instead of above the alarm row (one rule in `camchrome.css`; they cover the legend for a moment); (14) the Probleme button reserves a slot of 34 px for its count whether one shows or not, so no strip button shifts under a finger – the hint line is 34 px narrower at every width
  (the alternative, a badge at the button's corner, is not built); (15) the long hints of align, distribute and nest stand in the fold "Hinweise", closed until opened once, one line each in the section.
  **Stage 3.3 – decided and taken** (the numbering goes on; **(16) is the operator's decision of 2.12.2026, the rest are defaults taken while he was away – none was asked; each will be**; the German list, numbered differently – the card and the fold are its 6 and 10 – is "Stufe 3.3 – gebaut" in `docs/cam-umbau-entscheidungen.md`): (16) **a raster is ONE rigid group** – "Ja, Raster starre Gruppe. Leg los"; (17) the parts window
  has ONE row per group, folded by default – also for a raster of 600 – and what is unfolded is not remembered (it is forgotten when another drawing is opened); (18) the parts of an unfolded group are rows whose box, name and summary act on the WHOLE group – only their eye and × are the part's own (the box is named for one contour); (19) the eye of a group hides every part where any is in sight and shows every part where none is, and its × removes the whole group
  at once, with no question (one undo step brings it back); (20) ONE card "Auswahl" for two parts or more (one part keeps its own block): a row only where it applies, "verschieden" where the parts differ, a choice written only to the parts it applies to, one step of undo; (21) the contours' own blocks only in the closed fold "Konturen einzeln", for ONE group of up to 24 contours (`PER_PART_MAX`, a number of the spec's, not measured) – beyond that, or for
  several groups, a sentence "Gruppierung aufheben" where a selected group holds several parts; (22) "gilt für n von m Teilen" is also on the screen, a suffix "2 von 3" after the row's word (the spec had asked for the title only); (23) the first option of the cutter select and of the way round names what the EMPTY choice gives, and says "Zeichnung oder Farbe" / "Laufrichtung wie Job oder Farbe" where parts would inherit different things; (24) the hint line has its own kind
  `group`, after `attention`, one short sentence, no button; (25) the order of the cuts: a group is one block, moved in every kind of cut it has parts in, its lines "Schnitt a–b von m" per kind – the block is made only while the fold is open; **a block move numbers the whole rank, so "Fahrwege kürzen" no longer re-sorts it until "Automatisch" or "Reihenfolge zurücksetzen"**, and it numbers the hidden members of the rank's groups too; where a kind of cut has more than one cutter
  the panel says so instead of promising a block; (26) no order badge on the group row; (27) a group – and so a raster – is ONE snap and gap target; (28) the group row's name is the number span first and the state word stands in the line under the head, not in the head.
  **Tests:** unit – `camChrome` (strip, windows, options, lean row: what is mounted and what `hidden` says), `camWindows` (what each window holds and when, one at a time, tabs, what stays
  while closed), `camPartOptions`, `camOptions`, `camProblems`, `camHint` (pure) and `camHintLine`, `camImportNotes`, `camStripAids`, `camStripCss`, `cambarCss`, `camBarFields`,
  `camBar`/`camBarPanel`/`camBarStore`, `camTools`, `propRow`, `camGrids` (every symbol button keeps its name and its action), `camMeasureRows`, `longPress`, `nameHint`, `camLongPress` (the long press on every group of symbol buttons of the chrome), `floatWindow` (`data-no-gesture` on windows and flyouts), `numpadAbovePad`,
  `usePinned`, `commands` (the table against the app: every anchor exists, new folders of chrome components are scanned), `theme` (the bar's rules in `cambar.css`, the placeholder exception,
  the colours; no `data-reveal` and no `--cam-pinned` in `camchrome.css`), `shell` (the `chrome` part), `stageCluster` (`CamStage` and the place switch), the harness `test/camHarness.tsx`
  (`renderCam(which)` opens a window first, `showDrawer`, `inWindow`/`windowOf` – only role queries skip `hidden`, so every positive lookup goes through them –, `resetCam`, `resetChrome`) and the helper `test/alignNotes.ts` (`openAlignNotes`: opens the fold "Hinweise" for a test that reads the hints of align, distribute and nest);
  e2e – `camchrome`, `bar`, `depth`, `camflow`, `viewcluster`, `legend`, `areas`, `control` (the CAM cases), `series`, `steps` (migrated by lane W1a), `camwindow` (new in the fix pass), the other specs of the Commands list are migrated by later lanes of the stage, which this note does not cover.
  **Stage 3.3 added** (unit): `camSelectionOptions` (pure), `camSelectionCard` (the real store), `camGroupRows` (pure: `groupRows`, `numberSpan`, `hidingOf`, `sharedColor`, `sharedSummary`), `camGroupRow` (the row, `groupsOpen` cleared by `openProject`, `close()` and `clear()` and kept for a refused file), `camOrder` and the new `camOrderStore` (the block), `camPathPanel` (the block's lines, buttons, the cutters note), `camArray` (the raster is ONE group: ids, ungroup,
  undo, the program equal to the one the old grouping gives), `camSnapStore` (a raster is one snap and gap target), `camHint` and `camHintLine` (the kind `group`), `camBarFields`, `camBarPanel` and `camPartOptions` (the first option names what the empty choice gives), and the helper `test/camPartsSingly.ts` (`openPartsSingly`: opens the fold "Konturen einzeln" for a test that reads a contour's own block); `camPartOptions`, `camTabsPanel`, `camChrome`, `camOptions` and `camArrangeStore` were migrated
  (a group's blocks are in the fold; "several groups" gives the card). e2e: `selection` (new), the group-row helpers of `e2e/cam.ts`, and `arrange`, `raster`, `control`, `ipad`, `find` migrated.
  **What ran after the fix pass** – the fix lanes' own runs on private builds, one worker, not the gate (that is the line "Gate of Stage 3.2" in "Commands"): lane F1 – `camchrome` + `bar` + `viewcluster` + `legend` 121 passed, 3 skipped on tablet and desktop, then its new
  cases one by one (alarm: desktop; import group: desktop, before the last refinement of the rule; will not be cut and long press: tablet and desktop, the finger case tablet), the `ipad` project 49 passed, desktop `select`, `onefinger`, `measure`, `camflow`, `find`, `series` 48 passed; lane F3 –
  tablet 144 passed (`bar`, `depth`, `camflow`, `camchrome`, `arrange`, `tabs`, `hide`, `colors`, `toolpath-options`, `tools`, `raster`, `shapes`, `fonts`, `nest`, `find`, `camwindow`), desktop `arrange`, `hide`, `tabs`, `colors`, `nest`, `raster`, `shapes` 58 passed, `camwindow` 6 passed and 2 skipped, the
  `ipad` project 49 passed; unit 233 files / 3182 tests (F3's last full run). **Not run:** `control`, `steps`, `status`, `areas`, `usability` and the other specs; `camchrome` and `bar` as whole files after F1's final build; on desktop `depth`, `toolpath-options`, `tools`, `fonts`; on tablet `select`, `onefinger`, `measure`, `series`.
  **Not verified:** a real iPad, Safari, a GPU, Windows (Chromium on a software raster, touch as CDP emulation); English in the top bar's tiers (lane F1's throwaway probe of a rectangle and a slot found no overlap; the English "Outside" (58 px) is cut by about 2 px at the narrowest tier), the strip,
  the hint line and the windows' widths (the properties window was looked at in English before the fix pass, its labelled grids in German only); the light theme in the chrome (the new rules are held by `theme.test.ts`, the pictures were not looked at); the tool column
  does not scroll – in a window under about 520 px high it is taller than its card (381 px in a 358 px card at 1138 × 500 – lane W1a's reading, no spec holds it; the cluster's row case uses that height) – a limit with decision
  11, not a defect; the alarm row at 600 px and in English (it was read at 820 × 1180 and the project's viewport); the strip and the hint line by finger (the pad on a field of the properties window by finger is `camwindow.spec`; `camchrome.spec` has two touch cases, the long press on the column and on "…" and "Teile");
  whether the strip's symbols and the long press are enough for an operator at the bench (nobody has used it). **Open and not changed by the fix pass – the review's findings, said so:** (1) **a window covers the part being edited** – the fit does not know the windows, and the Text tool opens the properties
  window by itself over the new text: at 1280 × 720 the properties window (416 px) starts at x 783 and hides 38 % of a 51 mm text and 18 % of a fitted 100 × 60 rectangle, and at 820 wide it is 56 % of the picture (the review's skeptics, measured); a pan on opening was judged not to work on those numbers and is recorded, not built;
  (2) the free picture is under 55 % below the project's viewports and with the labels on ("CAM, Layout M" above); (3) the kind select cuts "Linie gravieren" at the wide tier (catalog `cam-ux29`); (4) the series flow keeps an empty header band in the picture's top row (the 52 px row holds "Großbild" and the picture's top-right corner is the
  view cluster's, so removing it is no one-line change); (5) the properties window is still about 2.6 screens tall with three parts selected; (6) the operator has confirmed neither the exception to "icons with a label" nor the hover-only names of what has no long press ("Defaults" (12)).
  **Open and not changed by Stage 3.3 – what the independent review found and the fix pass left, said so:** (1) **the card "Auswahl" lies below the first screen of the properties window at 1138 × 712 and 1280 × 720** (the review's reading on private builds of HEAD 5c71b4d: window body 394 px, 68 px of it the pinned tabs, the card at 342–580 px, the cutter row at 483–527, so the cutter of a raster needs about 133 px of scroll; the bar's
  cutter is visible at 1280 and not at 1138; at 820 × 1180 the body is 793 px and the card is whole; a single rectangle's block lies lower still, 454–608 at 1138; the card's place – after the value rows – is Stage 3.2's and the spec's; moving it above Größe, Lage and Farbe was rejected – it pushes the window's own rows under the fold and makes the window's order depend on the count –, and dropping the note "Breite und Höhe ändern sich gemeinsam" for groups
  would save 48 px of the 133; none built; catalog `cam-grp7`); (2) the group row's disclosure button and eye are plain `Button`s: no long press names them (`cam-grp9`, with `cam-lm9`); (3) no order badge on the group row (`cam-grp4`); (4) "Fahrwege kürzen" does not re-sort a rank after a block move until "Automatisch" or "Reihenfolge zurücksetzen" (`cam-grp5`); (5) parts of a group that are cut with different cutters in one kind of cut cannot be cut as a block –
  the library's rule; the panel says so (`cam-grp6`); (6) a raster is ONE snap and gap target (`cam-grp8`); (7) the review's nits eyes:F7 c–e, not changed (lane F1: they need CSS or `PropSection`, and "Auswahl: …" and "Konturen einzeln" are pinned by e2e): the card's heading is a small grey bold label like the heading of a contour's block in the fold, and its switch stands 12 px beside the block's (x 235 against 223); the closed fold
  "Konturen einzeln" stands directly above the symbol grid and reads as that grid's heading; the cross of a group's row removes 12 or 600 parts in one tap with no question (one undo step brings them back) (`cam-grp10`); (8) a hidden part whose group has no cut member in the rank keeps its old number and can land inside another block when it is shown (`cam-grp11`).
  **Not verified in Stage 3.3:** a real iPad, Safari, a GPU, Windows; the English strings of the card, the group row and the order block at the windows' widths (read, not rendered); the light theme there; the "n von m" in the label column by measurement when this was written (reasoned; `e2e/selection.spec.ts` now has a case for it – see the gate line); the 600-piece figures in a browser are the review's – **equal or faster than the baseline in
  every comparable interaction (the review read applying the raster and undo as "equal": 784 | 744 ms and 438 | 462 ms at 200, undo 1 360 | 1 322 ms at 600), except two that have no baseline or no attribution: unfolding the group of 600 (210 ms, 209 ms of it blocking – it is the mount of 600 rows) and the click on the fold "Reihenfolge" right after an undo (114–147 ms of long tasks in 5 of 5 runs of one script, 14–19 ms with no blocking in 4 of 4 settled runs of another; the cause was not found)**; sizes between 24 and 600 pieces, project files with several groups,
  touch beyond lane D's `ipad` additions (a touch on the group's box selects all 180 of a raster, a touch on its chevron unfolds to 181 list items), keyboard use of the group row, series flow, sections and flip with a raster group selected; a raster of a multi-contour group and then "Gruppierung aufheben" gives contours, not pieces (read as a consequence of the decision).
- **Merkliste** (the living checklist of what is deferred or wished for: the artifact "LowRider Ideenliste",
  <https://claude.ai/artifact/EC2LME1AYPN14P4B6ZXNmi>, a page with the `db` capability; the operator ticks it too): the page is data-driven –
  collections `cats` (`title`, `note`, `order`) and `items`, one document per entry (`cat`, `grp`, `title`, `text`, `kind` =
  vorhanden | klein | gross | forschung | hardware | aufgabe, `done`, `want` = the ★ "will ich haben", `building` = "in Arbeit", `src`
  = claude | migriert | user, `added`, `doneAt`, `order`). **Content goes through the `ArtifactData` tool (set / update / batch), never by
  republishing the page.** The catalog and a markdown copy live in the project: `docs/merkliste.katalog.mjs` (source),
  `docs/merkliste.md` (generated: `node scripts/merkliste.mjs md`; `seed <dir>` writes one JSON file per document for a new database).
  Rules: **a recommendation that is not built now becomes an entry** (catalog + db, `src: 'claude'`, honest `kind`); when something lands,
  set `done` and clear `building` (never leave `building` on what did not land); **at the start of a session that plans work or touches
  the list, read the db (`ArtifactData list items`) – the operator's ★ and ✓ are decisions** – fold changes back into the catalog flags
  and regenerate the md; an entry says only what was measured or read (no promised accuracy); `u…`/`k…`/`p…`/`h…`/`o…` ids are the
  older Ideenliste, `src: 'user'` entries are the operator's own.
- Navigation (`store/ui.ts`): a `Place` is `start`, one of the three areas of the work `job`, `setup`, `run`
  (Job, Einrichten, Fräsen), the drawing workspace `cam`, or an area `toollist`, `service`, `settings`, `console`
  (the console only with the expert switch). **The one way into the CAM is `openCam()`** (`store/camPlace.ts`: an
  empty drawing where there is none, the table from above – it never unloads a loaded program or a running job;
  tab, "Zeichnen" button, quick search and the series flow all use it); `leaveCam()` goes back to the Job. The tab
  row (`NavRow`) holds Job · CAM · Einrichten · Fräsen · Service · Einstellungen with the short names `nav.tabs`;
  below 1100 px only the current tab keeps its name, the others keep theirs in the markup, clipped, so they stay
  named for assistive technology; with an area of the menu open the menu button is wider and the quick search and the
  names give way sooner. `e2e/areas.spec.ts` measures the row at 640–1400 px (no overlap, tappable, named). Fräsen has
  the views Prüfen (`check`) and Fräsen (`cut`); `go('run')` without a view opens `cut`. At most two levels:
  a place may have views (`VIEWS`; `SubNav` – Service: Diagnose · Meldungen · Historie ·
  Kalibrieren; Einstellungen: Verbindung · Maschine · Kamera · Experte). The jog panel is no place:
  `jogOpen` lays it over the context panel of any place (the CAM has none: from there it opens over Einrichten). **A side area that is a list has no
  picture** (`placeHasStage`): its cards lie in a grid across the main area (`.area-panel`; a grid,
  not CSS columns – a card that unfolds must not make its neighbours jump); only calibrating and
  the camera's settings keep the stage, and the jog panel brings it back over any list. Whatever
  must show everywhere (the alarm banner) is therefore not a child of the stage alone. Areas can be jumped to freely;
  Job, Einrichten and Fräsen show ✓ ⚠ ✕ ○ read from the one readiness list (`lib/readiness.ts` → `lib/steps.ts`: a
  point belongs to the area it is dealt with in – the check points, the tools and `busy` belong to `run`); CAM and
  the side areas show no state. The start in Fräsen is possible only when nothing blocks. The place contents are plain
  compositions of the cards: `components/places/Steps.tsx` (`JobStep`, `SetupStep`, `RunStep`; the CAM has no card – its place is `cam/CamStage.tsx`, and `cam/CamSeriesPanel.tsx` is the series flow's panel),
  `places/Areas.tsx`, `JogPanel.tsx`.
- The areas of the work (DESIGN.md §5; `docs/umbau-guide.md` says what each shows and where it deviates):
  each answers one question and brings its stage view (`STEP_STAGE` in `store/ui.ts`: Job and CAM table,
  Einrichten the live picture where a calibrated camera runs, Fräsen 3D; a view chosen by hand stays that
  area's, `stageViews` – except the CAM, which always opens on the table). **Depth per area** (§2) is `components/Depth.tsx`: what is needed every
  time stands open, the rest goes under "Mehr Optionen" / "Alle Parameter" (`useUi.depth`,
  remembered); a recommended value carries `Recommended`, one that differs `Deviation`.
  - **Fräsen, view Fräsen** (`RunScreen.tsx`): **the start is the action bar's primary action and a hold**
    (`ActionBar` → `requestStart`); everything it hangs on is `useStart()` (`store/start.ts`), so
    bar, panel and confirmation never disagree. What must be confirmed before a start (§6.4: no
    zero, tool below the safe height while the program travels first, a probe as the tool, **a part
    that follows a tool change** – `toolChange`: "Werkzeug gewechselt – Länge neu gemessen?") is
    pure in `lib/startChecks.ts`; the hold then opens `StartConfirm` instead of starting, and the
    start is a second hold in there (zero and Z once per job, a probe and a tool change every time:
    `pendingWarnings`; `useStart` sets `toolChanged` where the part before this one had another tool, and for
    the FIRST part where the tool that was last STARTED in this job – `useRun.lastTool` `{ key, tool }`, set by
    `startPart` the moment a part starts to run, kept by `nextPiece` and `reset` (a job given up between two parts
    leaves its tool in the spindle), compared only with a part of the same job key – is another: the first part of
    the next piece ("Nächstes Teil: gleicher Job") and the first part of a job started over ask, the first start of a
    job (no `lastTool`), a job with one tool and a program loaded since (another key) do not; "Nächstes Teil" says
    in its hint to mount the first tool again and measure it. **What is asked and what is not** (read in the code; the
    first case probed in `startHook.test.ts`): the confirmations of §6.4 – zero, Z, probe, tool change – belong to the
    start in the action bar and the start in the tool-change card (`requestStart`/`useStart`). The expert routes
    under "Mehr Optionen"/"Alle Parameter" – the SD list (`SdCard`: it looks at errors in the part and at the travel,
    not at the readiness list), "Programm starten" (`RunCard`, the streamed route) and "Ab Zeile fortsetzen"
    (`ResumeCard`) – ask none of them and are locked only while a job waits between two parts (decision 32); a part
    started from the SD list is not remembered in `lastTool`; `lastTool` lives in the page's memory and is compared only within one job, so after a reload of the page, when another job was started in between, or when the drawing's program was made anew with another number of lines in between (the key is the file name and the number of lines), the first part of the next piece asks nothing. The streamed route holds at every `M6` of the program
    (`breakAt`, the streamed tool-change card) but the card's "Job fortsetzen" is no start and asks nothing about the
    length. **The sections flow is not covered:** every section is a program of its own under its own file name
    (`sectionFileName`), so for `lastTool` it is another job and its first part asks nothing though the last tool of
    the section before is in the spindle (pinned in `startHook.test.ts`). See the Merkliste entry cam-path23). While a job
    runs: figures in 48–72 px, `Override` (10–200 %: `OVERRIDE_RANGE` is built from the client library's `OVERRIDE_MIN`/`OVERRIDE_MAX`,
    so what the app asks for is never changed by `overrideBytes`; `clampOverride`; − and + move by `OVERRIDE_STEP` = 10 and stop at the ends – a value just
    inside an end goes to the end with single-percent bytes, 195 → 200 – and, closed, carry the reason with the number (`overrides.atLowest|atHighest`);
    "100 %" is one tap from any value and closed only at 100 % (`overrides.atHundred`); the slider has step 1 – the keys give single percents, a finger
    about 1.5 % per pixel in the 125 px of the side column (read from the box at tablet size, 0.38 % in the 800 × 600 sheet) – and sends on release;
    a slider never without ± and "100 %"; there is no touch route to a single percent in the side column; tests `override.test.tsx`, `run.test.ts`
    – every percent reachable through the byte planner on the simulator –, `e2e/steps.spec.ts`; **not verified:** the controller's behaviour at 10 % and
    200 % – the spindle override above its configured maximum – on a real FluidNC, only the simulator and the library's byte planner; the remark "stopped
    at 190 %" stays unexplained, nothing in the code names such a limit), pause as the primary action, going on as a hold, abort through `AbortDialog`.
    At the end `useRun.summary` and "Nächstes Teil: gleicher Job" (`nextPiece` – it starts
    nothing). A connection lost during a job sets `useMachine.lostInJob` → `CriticalLayer`
    (acknowledged by the operator; **after a connection lost during a job the app never reconnects by
    itself** – not until the operator has connected by hand; outside a job it may, see Connecting).
  - **Einrichten**: `SetZeroCard` is the one way to the zero (tap shows the target → hold to
    drive → fine steps → hold to set); `ZeroHistoryCard` restores X/Y of the zeros a job was cut
    with; `ProbeTiles` are the probing assistants (a sketch with the direction each) – a cycle
    only measures, the result shows the deviation and is applied or discarded.
  - **Job**: `JobDashboard` (loaded job as a card, `lib/preview.ts` for its picture, the drop
    zone as the empty state), `store/recent.ts` ("Zuletzt verwendet", `openJobFiles` for one or
    several files, the zeros a job was started with), `WorkpieceCard` (material, stock).
  - **Fräsen, view Prüfen – the job's tools**: `JobTools.tsx` over `useJobTools` (`store/jobTools.ts`) and the pure
    `lib/jobTools.ts` (state, issues, alternatives). `Tool.probe` marks a probe. **Its rows are in the order the program
    uses its tools (`analysis.toolOrder`), not by number, so row 0 is the tool the job starts with – the one the pictures
    draw – and "the first tool" is `firstTool(analysis)` (`lib/setup.ts`: `toolOrder[0]`) for the collision check
    (`store/readiness.ts`), the clamp check (`store/clamps.ts`) and the cards of the program (a program that uses T2 before T1 starts
    with T2; `tools` is sorted by number and its first entry is not that). Both checks still use that ONE tool's size for the whole program
    (a per-tool check is the Merkliste entry cam-path24). A program with several tools is held against the diameter its
    header names for each T number (`(T2 D=3 …)`), not the first header diameter for all.**
  - **Fräsen, view Prüfen – the check**: `Timeline.tsx` under the 3D picture (in the panel while the stage shows
    something else), operations from `lib/operations.ts` – only what the program itself names,
    nothing guessed; the checklist is the readiness list (`depth`, `tools`, `limits` are its
    its checks).
  - **The travel check is prepared once, not once per caller** (`travelViolations` in `lib/workspace.ts`, asked by `useReadiness`, `SdCard`,
    `WorkspaceCheck` and the sections flow; signature and answer are what one whole pass over the program from `mpos` with the work offset in every
    coordinate system gives). It is prepared once per (program text, work offset, rotary axis, travel) – a changed one of them prepares anew, a moved
    machine never does: the program is run once from an unknown start (NaN); the lines up to the last move that the start decides (`head`, usually the
    approach) are kept, everything after it is checked once (`tail`); for every start only the head runs again, from the real position, and its
    violations are joined with the tail's in the order a whole pass would give. **A head that runs differently from the real start** (an arc the start
    makes impossible – found by comparing the number of segments and the diagnostics) **or a start that decides more than half of the lines** (G91 from the
    start, an axis never set) **gives the whole pass for that start** (once per distinct whole-mm start, shared by the callers). At most 48 plans and
    16 million characters of program text are kept, the returned array is shared and read only; `useReadiness` takes its text from one
    `checkedText(lines)` (`store/readiness.ts`; it calls `repairedText`, below) so that every caller finds the same prepared program by identity. The
    module-level singletons (`checkedLines`, the plans) keep the text of a closed job alive until the next program replaces it – bounded, not a leak.
    **The equivalence with the old whole pass is argued from reading the interpreter and held by tests, not proved:** `test/travelPlan.test.ts` compares
    with a copy of the old pass (14 fixed programs × rotary × offsets × travels × starts, 600 random programs, the mutations of the plan key, the join
    and the head all killed), `test/readinessTravel.test.tsx` counts parse and interpret calls for five callers, and two reviews fuzzed 72 000 and 135 000
    comparisons against the old code without a mismatch (G28/G30, probe cycles with real contact and macros are outside what was fuzzed). **Measured**
    (headless Chromium, software raster, no GPU, the simulator running a 200-slot job; a throwaway harness that is not in the repo, so the absolute
    numbers do not transfer): Tisch 3.0 → 59.6 fps (idle 60), Prüfen 2.7 → 59.4, at 400 slots 1.4 → 59.9 – **the idle rate is met for Tisch; for the 3D
    picture it is not**: an isolated build at 5 Hz reached 43.8 fps (idle 49.9), the combined tree at 10 Hz 31.6 and 38.3 against 60 idle, with 80 long
    tasks in 8 s – app JS was about 7 % of that window (the cost is native software GL; Stage3D renders and rewrites its surface per report, below).
    Before, every whole-mm move parsed and interpreted the program once per caller (72.7 % of main-thread time in one profile). **The first prepare
    of a program still costs about 240–390 ms at 200 slots (node)**; a CAM regenerate while connected pays it once, before it paid it once per caller.
    Not covered: a program that never sets an axis or moves by G91 from the start runs the whole check per distinct whole-mm start (no slower than
    before); `JobTracker.locate` (`lib/tracking.ts`) searches all segments at every report while the tool is more than 2 mm off the path (7–14 ms per
    report at 400 slots in node).
  - **`preparedFor` and `repairedText`** (`lib/prepare.ts`): `preparedFor(fileName, lines, kinematics)` is answered from the job store's analysis where
    that proves the answer (`rememberAnalysis`/`analysedHere` in `store/job.ts` `load` and `reanalyseProgram`, kept per `lines` array in a WeakMap): no
    diagnostics at all (so no G43 and no refused line), no rotary axis, the same kinematics object, `ensureModalPreamble(text).added` false, no `\r` in
    the text, and one part by `toolChangeStarts(analysis.events)` (`packages/gcode-core/src/repair.ts`: where a part of a job starts – a mid-job change to
    another tool; a change before the first move is the mounted tool; `splitAtToolChanges` uses it too) – the one part is the program itself, its time
    `analysis.timeline.total`, no errors. Anything else – a repair, a preamble, several tools, a rotary machine, a profile changed in place by
    `limits.ts`, lines put there without an analysis – is `prepareJob` as before. `repairedText(lines)` is the same shortcut for the travel check's
    `removeToolLengthTable`. `ensureModalPreamble` reads lines one at a time up to the first move (the same answer as the whole parse, tested against it);
    `analyzeProgram` parses once and takes `lineCount` from the parsed lines. Cost at 200 slots before: `prepareJob` 629 ms per edit in node. Tests:
    `prepareFast` (deep-equal with `prepareJob` over the edge cases, the library's work counted; a review compared 4 000 random programs through the
    real `useJob.load` without a mismatch), the new cases of `header` and `repair` in `packages/gcode-core`.
- Shell (`App.tsx`, DESIGN.md §4): `StatusBar` (the same on every screen: state badge with icon and
  word, X Y Z (A), spindle, feed, connection, messages flag, PAUSE, NOT-HALT) · `NavRow` (Start,
  the six tabs, quick search, the menu with the tool list and the console – its button carries the open area's name) ·
  main area with the stage and the context panel (the CAM has none – the chrome of Layout M lies around its picture and only the series flow brings a panel back; "Großbild" puts the panel away; 600–1023 px or
  upright: the panel is a `Sheet` along the bottom with three rests – `peek` (its handle), `half`
  (where it starts: below the picture, never over it) and `full` – moved by labelled buttons in the
  handle only, remembered per place (`useUi.sheet`), and refused while anything is held
  (`holdCount()`); < 600 px: `Monitor`, watching only: progress, state, position, the picture,
  abort through `AbortDialog`) ·
  `ActionBar` (left: Jog; right: the primary action where the area has one, never more than one – on Start
  the "Als Nächstes" recommendation of `lib/next.ts` with its action, in Fräsen the start itself; no "Weiter" and no
  key for a next step). The status bar must fit at
  every width without squeezing PAUSE or NOT-HALT: the numbers give way first.
- **PAUSE and NOT-HALT** sit top right in the status bar, ≥ 24 px apart. PAUSE (`PauseButton`) is
  feed hold: one tap, no question, never disabled, never covered; like NOT-HALT it acts on
  `pointerdown` and carries `aria-live="off"`. It only holds – going on is a deliberate step in ⑤.
- Principles kept from the brief: jobs start from the SD card by default (`store/run.ts`),
  streaming is the second way; ≥ 48 px targets (56 px on a coarse pointer under 1024 px – the touch screen the guide first assumed at the machine, which does not exist: decision 11 –;
  **44 px inside the CAM's chrome only**, "CAM, Layout M" above; PAUSE, NOT-HALT, the hold buttons and the jog keys are never smaller than 48), dangerous actions via `HoldButton`, colour only with meaning.
- Look: **coss ui** (<https://coss.com/ui>, copy-and-own components on Base UI, styled with
  Tailwind CSS v4) stays the technical base; **the look is DESIGN.md §7**: its tokens in
  `apps/control/src/styles/theme.css` (the guide's names map onto the coss names there – note that
  coss's `--accent` is the hover surface, the guide's blue accent is `--primary`), radius 8 px for
  controls and 12 px for cards, depth from the lightness of a surface (no shadows), Inter for the
  interface and JetBrains Mono for G-code/console, tabular figures. **Two themes**: dark (default,
  `class="dark"` on `<html>`) and light, chosen under Einstellungen → Maschine → Darstellung and
  remembered (`useUi.theme`, `applyTheme`); the app re-mounts on a change so the stage pictures
  read their colours anew. `test/theme.test.ts` holds both themes to the guide's contrasts.
  Colour keeps its meaning: `primary` (blue) = the one primary action, selection, "runs";
  `success` = done; `warning` = attention, paused; `probe` (violet) = probing; **`destructive`
  (red) = fault, alarm, critical and NOT-HALT – nowhere else** (a toolpath in the material is the
  accent, a hold for something that cannot be taken back is neutral). A state never shows by
  colour alone: icon and/or word. The stage pictures (canvas 2D, three.js) cannot parse
  `color-mix`/`oklch`, so they read the plain `--stage-*` colours defined per theme beside the
  tokens. Icons of the shell are Lucide (`lucide-react`), always with a label – except the symbol buttons of the drawing workspace ("CAM, Layout M": the name is the accessible name, the title and what a long press shows).
- Components (`apps/control/src/ui/`, owned source, licence note in `THIRD-PARTY.md`): Button, Card,
  Alert, Badge, Field/Label/Input/Textarea, Checkbox, SegmentedControl, Tabs, Collapsible
  (through `components/Fold.tsx`: `Section` and every folded part; it unfolds at once, so a control inside never moves under the finger), Dialog, ScrollArea, Progress,
  Kbd – plus our own: `NativeSelect` (a native `<select>` in the Input's look: the iPad's own picker
  is the better list; it fades only where the `<select>` itself is disabled – `has-[select:disabled]`, not the registry's `has-disabled`, which a closed `<option>`
  triggers: the cutter field of a part has closed choices, and the whole field fell to 64 % opacity until `e2e/hide.spec.ts` measured it) and the guide's components `Stepper`, `StatusBadge`, `Dro`, `Toast`,
  `Reason` (`tooltip.tsx`: why a control is disabled, on tap – never hover alone), `FloatWindow` and `Flyout` (`float.tsx`: the windows and popups over the CAM's picture), `PropRow`/`PropPair`/`SymbolGrid` (`prop-row.tsx`: the rows of the properties window), `SymbolButton` (`name-hint.tsx`: a symbol that names itself on a long press), `Sheet` (bottom
  sheet with three rests and labelled buttons in its handle) and `Numpad`. **To add one:** fetch `https://coss.com/ui/r/<name>.json`, put its file into
  `src/ui/` with relative imports, format it with prettier, and give it the app's touch size there
  – never per use. **Touch first:** every control is ≥ 48 px (`--target`, utilities `min-h-target`,
  `size-target`; 56 px on a coarse pointer under 1024 px; **44 px inside `.cam-chrome` – the drawing workspace –, where `--target` is redefined as `--cam-target`: every utility and every `var(--target)` rule inside reads it, nothing outside does**); the dense `sm:` desktop sizes of coss are removed in the owned files, text in
  fields is ≥ 16 px. **Offline:** the release is one HTML file for a network without internet – no
  CDN, no font or script fetched at run time; Inter and JetBrains Mono (latin) are bundled from
  `@fontsource-variable/*`. Use the components instead of new classes; the old vocabulary
  (`btn`, `card`, `notice`, `field`, `row`, `muted` …) is gone – layout is Tailwind utilities.
- What stays hand-written lives in small named files under `src/styles/` (unlayered, so they can
  size a coss component in its context): `shell.css` (app grid, status bar, row of the steps,
  action bar, Start, sheet, phone),
  `stage.css` (stage head, tool panels, insets, gauges, camera), `controls.css` (NOT-HALT, PAUSE,
  hold, jog pad, joystick, wheel – controls with their own event handling, never library buttons),
  `rooms.css` (rows and lists inside cards), `camchrome.css` (the CAM's grid, its 44 px token, the strip, the windows' place), `cambar.css` (the top bar's row and tiers), `camtools.css` (the column, the hint line, the name bubble), `camprops.css` (the properties window's rows), `float.css` (`FloatWindow`, `Flyout`), `find.css`, `print.css` (the tag page: black on white,
  millimetres).
- NOT-HALT, PAUSE and dialogs: a dialog never covers them and never makes them inert.
  `ui/dialog.tsx` forces `modal="trap-focus"` and portals every dialog into the `DialogLayer`, a
  cell of the app's grid below the status bar; `EStopButton` and `PauseButton` carry
  `aria-live="off"` because Base UI hides everything outside an open dialog from assistive
  technology except live regions. At most one dialog at a time. `HoldButton`, the jog buttons,
  PAUSE and NOT-HALT are native `<button>`s with their own pointer handling that only take the
  look (`buttonVariants`). A folded part unfolds for the quick search through `registerFold`
  (`lib/reveal.ts`), never through a click or an event sent for the operator; a window or flyout of the CAM (`ui/float.tsx`) registers the same way.
- Motion (Apple fluid-interface rules): springs from `apps/control/src/lib/spring.ts`, starting from
  the on-screen value so every motion can be grabbed; press feedback instant, release eased; honour
  `prefers-reduced-motion` / `-transparency` / `-contrast`. Never animate NOT-HALT or alarms, never
  delay a machine command for an animation, momentum only for the view, never for machine motion. The one motion the app adds to the machine's own is the
  glide of the cross on the table (`lib/glide.ts`, "What the table picture paints"): display only, linear over one report interval, never beyond the newest report.
- Touch (iPad home-screen app, `docs/ipad.md`): the stage views share one gesture layer
  (`lib/gesture.ts` + `components/usePanZoom.ts`: pan, pinch, double tap, momentum, soft limits) –
  gestures move views, never the machine. **The middle mouse button pans every picture that uses the layer** (the table; the camera picture uses the
  same hook – not run there; the 3D view is not part of it – not looked at), mouse only – touch and pen have no buttons: `usePanZoom` starts `pz.down` with `preventDefault` on `pointerdown`
  (so the browser starts no auto-scroll) and again on the compatibility `mousedown` – a second guard for an engine that starts auto-scroll from that event; Chromium sends no `mousedown` once `pointerdown` is cancelled (the review's one probe on the private build: a middle press logged `pointerdown` with `defaultPrevented`, then `auxclick`, no `mousedown`), so that guard is seen only in the code and in the jsdom test, which dispatches the event by hand –, takes no grab – whatever else a press there would mean –, and a middle press that never
  left the tap slop is `pz.cancel`led, so it is no tap (it selects nothing and hands no stage tool a point); a control lying on the view (`button, a, input, [data-no-gesture]`) keeps its press. **`ViewGrab.tap(time?)`** gets the lift's event timestamp (`e.timeStamp`) and is called only for a press that was lifted on the spot AND held less than `TAP_MS` (500 ms) – the press time is kept in the drag record, and a missing time counts as a tap – as `PanZoom.up` asks of the layer's own tap: a long unmoved press on empty table no longer lets go of the selection and one on a part's line no longer selects it (`test/viewGrab.test.tsx`). **A double tap goes through grabs too:** a grab never reaches
  `PanZoom.tapped`, and in the drawing workspace the frame's grab takes almost every press, so `TableView.tapOf` carries the double tap for the tap of every grab but the tab grab (frame, a selected
  part, a handle, a measured point; the tap of a tab while tabs are put by hand removes it with `cam.removeTab` and is no double tap) – `grabTapRef`, the old `measureTapRef` made general; the window is the layer's own `DOUBLE_TAP_MS`/`DOUBLE_TAP_SLOP`, and a grab's tap is read by its
  event timestamp because the page may be busy drawing after the first tap (it drew the panel then) (a `performance.now()` window failed in the private harness) – while `host.tap`, the tap the layer makes itself, asks
  `firstOfDouble` directly and stamps its own tap with `performance.now()` (the two are meant to be one clock, both counted from the page's time origin; not compared in a test): the second tap takes the first
  back and the view answers (`fitOrZoom`: the whole picture – or, from the fitted view, × 2.5 about the spot, `DOUBLE_TAP_ZOOM`; `e2e/frame.spec.ts` pins the ×2.5 within 0.03, the spot under the pointer within 0.5 mm and the refit within 0.1 % of the scale and 1 px of the origin) – also when the second lands on a handle or on the part the first tap selected (a double tap on a selected part's
  line now zooms or fits; before it did nothing). **`PanZoom.gliding`** says where a running glide ends, so two quick presses of a zoom button add up. Tests: `viewGrab` (the middle button
  pans, takes no grab, `preventDefault` on both events – the `mousedown` one is dispatched by hand there –, an unmoved press is no tap, a press held for `TAP_MS` is none either, moved and back is no tap, the right button and controls untouched, touch has no middle button; the
  tap's time – an unmoved press taken as a tap and a missing `preventDefault` were each killed by hand mutation), `gesture` (`gliding`). **Not verified:** the browser's auto-scroll
  on Windows/Chrome – headless Linux Chromium shows none, so only `defaultPrevented` on `pointerdown` is asserted in a browser (`mousedown` only in jsdom; catalog `o12`) –, the middle button in Firefox and
  Safari (not tried), a double tap on a slow device (event timestamps, not tested there). Anything held to move or confirm registers in
  `lib/holds.ts` and must let go on slide-off, `pointercancel`, a second finger (HoldButton) and
  when the app is left. NOT-HALT acts on `pointerdown`. Numbers are typed into text fields with
  `inputMode="decimal"` and read with `parseNumber` (`lib/format.ts`, comma or point); touched
  with a finger or pen such a field gets the app's own number pad instead of the system keyboard
  (`components/NumpadLayer.tsx`, `lib/numpad.ts`: ±, decimal sign, unit from the label) – the
  field keeps the focus, so a hardware keyboard still types into it; **the pad opens on a field that holds text with that
  text selected** (its display shows the value as a filled block, `data-selected`; `pressKey(…, selected)`): the first digit or
  decimal key replaces it – a 5 over an own depth of 8 is 5, not 85 (measured before: "85" and a program cut to Z −85) –,
  ± and delete edit it as it stands, C clears it (an own value then goes back to the default), and anything typed – a key
  of the pad or a keyboard – ends the selection (`typed` in the layer; a keyboard key appends even while the pad's display still
  shows the text as selected – the field itself is not; a second tap into the SAME field while the pad is
  open does not select again – close it with "Übernehmen" first; **a finger on ANOTHER number field while the pad is open moves the pad to it**: the new field's text is selected, the old field keeps what was typed and gets its own input mode back, no "Übernehmen" needed). **The display shows what the field kept, not what was asked of it:** a field may make something else of a text (keep its range, drop what is no digit, hand back a number it tidied) and React sets that after the key – so the layer reads the field again at the end of the press (a microtask), after every typed `input` event too (a listener in the bubbling phase, after React's own, then a microtask: a hardware keyboard typing beyond a field's range leaves 32 on the pad as in the field – a field that answers with the text it had changes no attribute) and follows the field's `value` attribute with a MutationObserver (`NumpadLayer.tsx`; a 99 over a field of 32 shows 32 on the pad, C on an interval field that cannot be empty shows its own 1, ± on a field of digits only leaves what the field made; the `value`-attribute mirroring is seen in Chromium and jsdom only). The real field is not selected (a `select()` might show
  the iPad's selection handles – not tried – and the tap's own caret undoes it). `test/numpadLayer.test.tsx` (also: the pad moved to a second field, the display following the field), `test/steps.test.ts`, two cases in `e2e/ipad.spec.ts` plus two for the second field and the display following the field (and the flow case "the drawing by finger": a second touch of the bar's depth replaces the number, a touch of the width does too – see "The two complaints as one measured flow"); a new number
  field needs nothing but `inputMode`. Layout keeps
  clear of the safe-area insets and of the on-screen keyboard (`lib/platform.ts`); typed text is
  ≥ 16 px. Icons and manifest are files beside `index.html`, shipped by `scripts/bundle.mjs` and
  `scripts/pi/setup.sh`.
- Stage tools (`components/StageTools.tsx`, state in `store/tools.ts`): a tap on Tisch or Kamera
  arrives as a machine XY point; a thing already on the picture (a tapped point, a clamp) is taken
  through the view's `grab` (`usePanZoom`) and then follows the finger instead of the view. A tool
  with choices shows them before the first tap (`always`), small and tap-through. Clamps are
  `setup.fixtures`: X/Y in machine coordinates (they stay on the table when the work zero moves),
  Z as height above the work zero; everything that checks or draws them goes through
  `lib/clamps.ts` / `store/clamps.ts`. Snapping on the live picture (`lib/markers.ts` holes,
  `lib/corner.ts` workpiece corner/edge) must stay strict: no clear feature, no snap.
- **What the table picture paints, and what a status report costs** (`components/TableView.tsx`, `render/`, `store/track.ts`; stage 1 of the CAM rebuild,
  `docs/cam-umbau-entscheidungen.md`; the rate of the reports is under "Connecting"): **The live layer** – the machine's marker, the camera's frame and how far the job has come – is a second canvas over the table picture (`<canvas
  class="live-layer" data-testid="stage-live">`, `pointer-events: none`, never `stage-canvas`): `render/live.ts` (pure painters and `LiveLayer`, which clears
  only the rectangle it painted last) and `components/useLiveLayer.ts`. A report that moves the machine or the job's progress (`useTrack` `live` is a new
  object only then; `done`/`index`/`t` are numbers) asks for ONE animation frame, a burst asks for the same one (the glide, below, keeps asking while the cross is short of its report); no React render, no repaint of the table
  picture. **The table picture's own frames call `paintLive()` at their END – every paint path of `TableView.paint()` must, also any cached or early-return
  one –** because the view moves under the layer; with "Folgen" on a report schedules the whole picture (the view moves with it). `TableView` feeds the scene
  `done` quantised to whole chunks (`CHUNK_SIZE`) and `current`, `live`, `footprint` as null – the layer paints the rest. `drawProgress` is stroke for
  stroke what `drawOverlay` painted (`test/live.test.ts` pins it; `drawOverlay`'s own progress code stays for the tests and is no longer used by the table: an
  intended change to the overlay's progress or tool painting changes those parity tests with it); the marker is `drawToolMark` (`draw.ts`), shared with the
  simulated tool. The layer lies above the selection handles and the gap numbers (it lay under them: at most 1 level of difference in 155 antialiased
  pixels, measured) and the done-colour partial stroke of the current chunk above the clamp-warning strokes (before: below; the 4–7 px rim still shows).
  `wco` is selected by its numbers (`useShallow`: the simulator brings a new array with every report).
  **The glide of the cross** (`lib/glide.ts`, pure: `glidePoint`, `snapReason`, `Glider`; driven only by `components/useLiveLayer.ts` – `test/glide.test.ts` holds
  that nothing else imports it; display only). While the machine is in Run, Jog or Home (`GLIDE_STATES`) the live layer draws the cross not at the newest report but
  on the straight line from where it was drawn when that report arrived to the report, reaching it exactly one report interval (`STATUS_INTERVAL_MS`, 100 ms) after
  the report came – linear, not eased (an ease would pulse the speed ten times a second). **It is never extrapolated:** the drawn point lies on the segment old drawn
  point → newest report (clamped per axis between the two), so it never passes the newest report and never shows a place the machine has not reported; a late
  report finds it waiting at the previous one; a report before the glide is over continues from where the cross is drawn (no jump). **The price is a lag of one report
  interval behind the newest report at a steady speed** (100 mm/s → 10 mm; 50 ms more on average than the stepping cross had – derived from the interval; the e2e
  at 50 mm/s measured a worst lag of 4.8–5.1 mm, one 5 mm step); at a stop the cross may jump forward by the remaining lag (at most one interval of travel). **No glide
  – the report is shown at once:** the first report, or the first after the position was lost; every state but Run, Jog and Home (Idle, Hold, Door, Alarm, Check,
  unknown); reduced motion; "Folgen" (the view is centred on the reported position – passed as `follow: () => followRef.current` – follow stays stepped); a clock that
  went back; and a step above `maxJumpMm` = two intervals at the highest rate the limits card allows (`LIMIT_RANGE.maxRate.max` 20 000 mm/min → 66.7 mm at 10 Hz: a
  zero that moved, a homing that set the position or a broken link is no motion to hide). One `requestAnimationFrame` loop of the layer's own runs only while the
  cross is short of its report (a report starts it, the paint at the report ends it; a burst of reports only moves the target; one frame per burst) and never
  repaints the table picture; the A axis steps (prepared only). **What keeps the REPORTED position:** the DRO, the tap tools, `DeviationRecorder`, the settle and rest
  logic, the job's progress tip (the green tip leads the cross by up to one interval of travel, about 1–2 mm at cutting feed) and the 3D marker; the danger colour
  reads the reported height (a glide never delays the warning); the camera's frame is shifted by (drawn − reported), so frame and cross never part. The live canvas
  carries `data-reported` and `data-drawn` ("x,y,z" mm, work coordinates, 3 decimals), written in the same paint and removed when the machine goes. **Measured**
  (headless Chrome, software raster, no GPU, 1138 × 712, a 200-slot program, the simulator moving at 100 mm/s in Run): live-layer JS 0.1 ms median per paint (p95
  0.2–0.3 ms), 59.4–59.9 paints a second against 9.6–9.7 at 10 Hz, no long task – **but the main thread on the quiet CAM table view was busier by about 10 points
  at DPR 2.25 (12.5 → 23.2 %) and by 3 at DPR 1**: the extra is the canvas flush and composite of every extra frame (about 1.7 ms of main thread each), not JS; on a
  GPU or an iPad it is not measured; levers if it matters, none built: cap the glide at 30 Hz, a smaller live canvas, skip sub-pixel paints. **Not verified:** the
  Home state (included, never exercised); real WLAN jitter (the glide lasts the fixed 100 ms, not the measured spacing: a late report shows as a brief stall at the
  report, an early one as a faster slide; the simulator has almost none); a GPU, an iPad or Safari, 120 Hz; the ipad project and the strips and restwait specs
  against the glide build (that run was stopped). Tests: `glide`, `liveLayer`, `live` (13 hand mutations of `glide.ts`, `useLiveLayer.ts` and `live.ts`, all
  killed), `e2e/status.spec.ts` (tablet and desktop: the cross glides to each report – never leads, never goes back, about 6 distinct drawn places between two
  reports, worst lead ≤ 0.0006 mm –, a reduced-motion control – drawn equals reported –, and follow – not glided, the cross exactly mid-view).
  **A view the operator moved stays when the drawing makes its program anew:** loading a program counts a fit request too, so every regenerate used to refit the
  view unless the whole job was still in view (`steady` in `TableView`; **since Stage 3.1 "in view" also asks that no part of the job lies under the legend's box**, `inView(vp, extent, legendClear())` in
  `lib/viewFit.ts` – it refits only a view the operator did NOT move: `userMoved || steady`, so a view he moved stays even where a part lies under the box; "The legend of the table" below) – a view zoomed in on a detail jumped back to the fitted picture after every edit (150–300 ms
  later once the program was deferred; it was in the edit before). Now the first effect of the fit (`TableView`, above `lastFit`) keeps `userMoved` when only `paths`
  changed while the drawing or the series flow is open; "Einpassen" on the same program (`paths` unchanged), a first picture and any place without the drawing still
  refit. `e2e/camperf.spec.ts` ("a view zoomed in on a detail stays where it is …", tablet and desktop; red on the old rule: the scale went back from 7.15 to 3.45).
  Not tested: the series flow's own regenerates by a finger, a real iPad.
  **`store/track.ts` publishes through `publish()`:** it notifies only if a field differs and keeps the SAME `live`/`position` object for the same numbers –
  readers compare by identity (Stage3D, the live layer, `ZGauge`). Before, every report and every log line made a `setState` and rendered the table, the 3D
  picture, `LiveTiles` and the gauge with nothing moved. A reader that counted notifications is changed with it: the job history's `DeviationRecorder`
  (`store/recorder.ts`) samples at every status report, so a dwell still counts as often as the reports it lasts and mean, p95 and trend stay comparable with
  older records (`samples` doubles with the rate; shown nowhere) – it relies on `startTrackingEngine()` running before `startRecorder()`, as in `main.tsx`
  (`test/recorderSamples.test.ts`); `test/trackStore.test.ts` holds "still there" notifies nobody (5 of 6 cases fail with the guard off). **`Stage3D.update()`**
  asks for a WebGL frame only if the tool's position object or `done` differs from what it set last (`tracked`; null forces a re-set – after a rebuilt
  scene, a changed tool): a report that says "still there" costs nothing (GL draws a second at rest 40 → 0 at 200 slots, software GL). **Not fixed:** a tool that
  moves still renders the whole frame – in software GL the main thread is saturated while a job runs (99.9 % busy, 5 of 10 reports a second processed at
  200 slots, n = 1) – and the per-report JS of the 3D view (`stepRemoval` rewrites the height-field surface, the `pathColors` subscription runs once per
  report, about 140 ms of JS a second by one reviewer's estimate, now at twice the rate); whether a real GPU follows a moving tool at 10 Hz is unmeasured.
  **`MiniMap`** refreshes every `STATUS_INTERVAL_MS` and skips the redraw when nothing it draws from changed: `drawnFrom` is a string of the machine position
  and work offset, the photo map's `version`, the analysis, the profile and the camera settings (by object identity, `idOf`), the camera picture's WIDTH, the
  canvas size and the device pixel ratio – **no test covers it**: an input added to `draw()` and left out of that key would freeze the overview without a
  message, and a picture whose height alone changes does not redraw either. **Measured** at 200 slots (headless Chromium, software raster, DPR 2.25; not a
  GPU, not an iPad): a machine standing 5 → 0 table paints a second, main thread busy 15–17 % → 3–4 % at twice the report rate (the old code at 10 Hz:
  26–33 %); one marker paint 0.10 ms median; with a program loaded and the machine moving, 8 full table paints a second before (the marker moved
  `index`/`t`/`done`) → about 0.2. Scan timing at the new rate: the Pi clock's timing noise in `e2e/strips.spec.ts` 1.3 ms (1.4 ms at 5 Hz, one isolated rerun each), the pause
  estimate in the photo map section; the other lag, noise and placement figures there were measured at the old rhythm and were not repeated – a Pi-clock run has the same
  15 reports a second, a browser-clock run has 10 where it had 5. **Not verified:** a real Pi, Jackpot
  or FluidNC at 10 Hz, more than one device on the relay, Safari and an iPad, a GPU.
  **The table's bitmaps** (`render/layer.ts` `LayerCache`, `render/shapes.ts`; DRAW-PERF): **`LayerCache`** makes its bitmap `margin` (a share of the view)
  larger on every side, in whole device pixels, so a pan shows no bare strip until it has gone past the margin; `strict` redraws at once when the view leaves
  it; a strict layer that gets no margin because the view is too big (`MAX_LAYER_PIXELS` = 14 M; it first gets the margin that fits, none below
  `MIN_MARGIN` 0.05) behaves like the job's layer. A bitmap moved without a change of scale is copied at whole device pixels (2 ms against 12 ms at a
  fractional offset, 2560 × 1602 canvas). **A layer with a margin is not redrawn when the view rests after a pan inside the margin, so it can differ from a
  straight drawing by up to half a device pixel** (the implementer's choice; the exact alternative – redraw the cheap drawing bitmaps, about 20 ms at 200
  slots, when a pan ends – costs a small hitch; `e2e/drawlayers.spec.ts` compares with a tolerance after a pan and per pixel at rest after a zoom); a layer
  without a margin is redrawn at rest. Zoom: the stale bitmap is scaled and redrawn when the view rests; smoothing goes off for the rest of a zoom when the
  middle of the last 6 frames of the page (`ZoomFrames`, a `requestAnimationFrame` probe that runs only while pictures are scaled) is over 22 ms – a wheel's
  notches, being slower than frames, do not count. `release()` gives the memory back when the table unmounts or no drawing is shown. **The job's layer:**
  its key is the paths plus the rapids switch (`cachedDoneCount` is no longer in it); the chunks that are done are `appended` to the bitmap
  (`drawDoneChunks`), not drawn all again at every 256 moves – a smaller count (the job started over) redraws all; a job of at least `HEAVY_JOB_CHUNKS` = 20
  chunks (about 5 000 moves) has a margin of 0.25; `drawJobLayer` (the loupe) is `drawJobBase` plus all done chunks. **A big drawing:** the `drawing` memo of
  `TableView` splits the drawing into the parts that are selected and the rest. The selection's own shapes (`shapesOf(chosen)`: plain outline, hidden, colour
  groups, back) and tab bars are built anew with every change and drawn straight every frame. The rest is kept by `StaticShapes` (`render/shapes.ts`, one per
  table view) as the same objects with a number for as long as the unselected item objects are the same – `drag().move` keeps them – and the tab marks are
  the same (`itemTabMarks` keeps those per part), so a finger moving one part neither builds those paths nor draws their bitmaps again (`test/shapes.test.ts`
  drags with the real store). A rest of at least `HEAVY_AT` = 400 parts plus tabs plus stretches of the result line (`DrawingStatic.heavy`; a tab and a
  stretch count like a part: `stretchesIn`, "The line of the result" below) is painted from two
  bitmaps, `LayerCache({ margin: 0.25, scale: [0.5, 2], strict: true })` – one for the rest's outline, hidden, colour groups, back and result line, one for its tabs; a
  lighter drawing is drawn straight (`HEAVY_AT` rests on two points, N = 50 straight at 60 fps and N = 200 straight at 34–45; N = 100 was not measured – **the stretches were added
  in Stage 3.1 because of 380 gear pockets**: one part each, no tabs, so 380 – under the line – and 7 600 stretches, which panned at 32 frames a second with 13 and 17 long tasks of 54–60 ms when only parts and tabs counted and at 60 with none when the stretches
  count too; desktop project, headless Chromium, software raster, two runs each, the fixing lane; the independent check, same setup, with a build that does not count them: 30.2 and 31.5 fps, 21 and 15 long tasks of up to 64 ms, and 60 fps with none on the tree.
  Zoom at that size was 22–25 fps in every variant, the line is not what limits it; pan and zoom at heavy size with a photo under the table were not measured).
  The z-order is the straight table's: rest shapes (the rest's result line is the last of them), the selection's own shapes, flip line, ghosts of a raster, the rim of the selected parts' result line (only over a photo), selection, the selected parts' result line,
  the rest's tabs, the selection's tabs and grips, guides, marquee, letters; the job's layer over all of it, and the overlay (the handles, the gap numbers, the measure) over that – so the handles lie over the result line
  and hide the middle of a small corner arc under them (catalog `cam-ux34`). It differs from the old table only where outlines overlap pixelwise: all rims of a kind before all tab
  lines (tabs are four strokes for all tabs of a kind, two paths: bars and ticks), and the selected parts' own shapes after the unselected ones' (before:
  plain, hidden, colours by kind). **`globalThis.lowriderDirectDraw = true` is a test switch like `window.lowriderSimulator`** (read once per frame in
  `TableView.paint()`; `e2e/drawlayers.spec.ts` sets it with `addInitScript` for the second page it compares with): the drawing is painted straight AND the
  job's layer gets no margin. Memory is computed, not measured on a device: three bitmaps of up to 14 M device pixels each; a review read about 74 MB of
  canvases for a heavy drawing and a heavy job at 1280 × 720, DPR 2.25 (about 17 MB before); iPad Safari's canvas ceiling is untested. **Measured** (Galaxy Tab S4
  profile 1138 × 712 at DPR 2.25, software raster, project files of N slots with four tabs each; before → now, fps): pan N = 200 29 → 58.6, N = 400 21 → 60;
  wheel zoom 49 → 58.5 and 36 → 57.9; pinch 41.6 → 49.5 (target 55 missed at N = 200) and 31 → 48; dragging one unselected part with the panel off – the old press that selected and moved in one go – 22.5 → 59.3
  and 12.3 → 60 (not measured again with the gestures of stage 2, where the part is tapped first, which makes both bitmaps again, and then dragged; `e2e/drawlayers.spec.ts` does it as two gestures); N = 50 is 59–60 in every build. Still one block on the main thread: the sharp redraw at the end of a zoom and a pan beyond the margin (120–180 ms
  at 200 slots, 330–370 ms at 400); a change of selection costs the next frame 20–30 ms more at 200 slots (both bitmaps are redrawn). Tests: `layerCache`,
  `shapes`, `drawLayers`, `e2e/drawlayers.spec.ts`. **Not verified:** Safari, an iPad, any GPU canvas.
  **The legend of the table** (`components/StageLegend.tsx` – props only, reads no store –, pure `lib/legend.ts`, `components/useLegendEntries.ts`, `.legend*` in `stage.css`; Stage 3.1 of the CAM rebuild, catalog `cam-ux32`, decisions
  of 1.12.2026 in `docs/cam-umbau-entscheidungen.md`): it names the lines of the picture that need a word. **Outside the drawing workspace nothing changed** (`legendStateOf` hands back the old state): the five colours of the toolpath with a program, and the grid line.
  **In the drawing workspace** (`drawingOpen && top`; `legendEntries(state)`, in this order): "Zeichnung" (the drawn line: solid, `--stage-text`) and "ausgewählt" (the selection, `--stage-select`, violet) as soon as a part is in sight – with or
  without a program; **a fact of the drawing, never of the selection: a tap changes no entry, no box and no room, so what a double tap fits is the same before and after its first tap – "ausgewählt" is therefore listed while nothing is selected, on purpose** –;
  "ausgeblendet" (dotted, muted) only where a part is hidden; "Rückseite" (dashed; its swatch takes the group colour where every part cut from the back has the same one – the picture draws the back in it –, else the text colour) only where a part is cut from the back; "Farbgruppen"
  (ONE entry, each colour a swatch and its letter, `role="img"` named "Farbe A, Orange"; plain inline content, a flex box made the row 4 px taller and set the letters below the baseline); the finished contour ("The line of the result" below); then, with a program, the toolpath: rapid, above Z0, in the material –
  **"gefahren" and "aktuell" only while a job's progress is on the picture** (`useJobUnderWay() || done > 0`; nothing else paints them in the drawing workspace). The grid line, `<li ref={gridRef}>`, is the table's own: written once a frame and only when it changes (`shownStep`), mounted in
  every state and both variants; `paint()` also writes it where its text is empty (a legend mounted anew). **Words and swatches:** 14 px (`.875rem`, DESIGN.md §7; the style sheet had 13 px – none of the documents said so), a swatch is the line it stands for (`data-line` solid | dash | dotted | phantom, its colour by `data-color` →
  the token, never an opacity – `theme.test.ts` holds the seven colours the legend adds – text, selection, muted, groups A–D – at ≥ 4.5:1 on `--card` and on `--stage-bg`, and the rules of `stage.css`; the toolpath's five colours are not held, `--stage-rapid` is a light grey by design); thin lines (drawn, finished contour, a colour group) 2 px, the selection and the toolpath 3 px. **No `title`:** the box takes no pointer (`pointer-events: none`), so a sentence in a title was reachable by nobody – the entry's word is the whole explanation (`stageLegend.test` asserts no `[title]`).
  `variant="list"` is the same list without box and glass, for another place (a popover of "Anzeigen"); nothing mounts it. **Where it lies:** top left, its right edge `--legend-right` from the picture's – 164 px by default (the 172 px of old less the 8 px it starts at), `--target` + 1.5rem in the drawing workspace (`data-cluster`: clear of the column of the view cluster; 68 px with the chrome's 44 px token);
  `--legend-left` is there for a tool column and unused (the column of Layout M is a column of the grid, outside the picture). **The room the fit keeps for it** (`legendRoomFor(bottom)`, `TableView.legendRoom()` → `fitViewport`'s `top`): 64 px (`LEGEND_ROOM`) where the box ends within it – one or two rows, box bottoms at 37 and 60 px (Stage 3.1 geometry), so everything fitted before is fitted as before – and the box and 4 px, in steps of 4, beyond
  (three rows ended at 83: 88). The box is measured with the widest grid label ("Raster 1000 mm"), so the room does not hang on the zoom, and a box that is not laid out (hidden at a short half rest) keeps 64. **The view rule:** `inView(vp, extent, legendClear())` (`lib/viewFit.ts`: an extent that reaches under the box is not in view; touching its edge is clear) – see "A view the operator moved stays" above:
  only a view the operator did NOT move is fitted anew when the drawing grew under the box. **That is a visible change against `25e5f4e` and the operator has not decided it** (catalog `cam-ux39`): measured on private builds, a drag of 50 px that puts a part's toolpath under the one-row box fits anew on release (tablet scale 3.449 → 3.131, −9 % – the fixing lane and the independent check –, the part's top 36.4 → 76.5 px – the fixing lane;
  at `25e5f4e` the view stayed), and at 1180 × 820 after three plates the scale is 4.0116 → 4.3644 (= Einpassen; the check) – one line takes it back (`legendClear()` → `null` in `steady`). Why it was made: plates drawn up the page ended 10.6 and 54 px below the top at tablet width – under the two-row box, which ends at 60 px –, with the rule at 71.2 and 70.3 px (the fixing lane); and the first version, a fixed room of 96 px, broke
  `arrange.spec:393` and `measure.spec:226` at tablet size (a double tap fitted instead of zooming, as the view after an edit was no longer the fitted one) – they are green again on the final tree. **Measured on the layout of Stage 3.1, the panel beside the picture, so the pictures were far narrower than now** (the fixing lane, private build, headless Chromium without GPU; box width × height, share of the picture): tablet 1138 (picture 716 × 504) – a part with its program 1 row, 601 × 29 (4.8 %), a gear with its finished contour
  2 rows, 636 × 52 (9.2 %), everything at once 3 rows, 636 × 75 (13.2 %); desktop 1280 (822 × 505) – 4.2 % / 9.3 % / 9.3 % (everything at once is 2 rows, 742 × 52); iPad upright, gear and everything at once: 2 rows, 706 × 52 in the `tablet` project and 714 × 52 in `desktop` – the everyday state there was not measured. Before the stage: 532 × 28 at tablet (4.1 %, a report, not measured again). The independent
  check compared the legend in Job, Einrichten, Prüfen and Fräsen with `25e5f4e` (demo program, table view): the same entries, texts and rows and the same swatch geometry and colours; only the 14 px – width 480 → 480 at tablet and 540 → 567 at desktop, height 49 → 52 and 28 → 29. **Not named, and drawn:** tab bars (grey `#9aa0a6` in the dark theme – exactly the swatch of "über Z0", `--stage-air`; `--stage-muted` in the light one), the flip line (a white dash-dot,
  the phantom's family), registration marks, stock, working area, sections, ghosts of a raster, snap guides, gap numbers, the measure, the frame and the handles (read from `drawTable`, not counted on a screen; catalog `cam-ux33`). **Open, said so:** three rows at tablet width with everything on (`cam-ux36`; the grid label stands alone in the second row at desktop); the axis label "100" lies half under a two-row box at a fitted gear (4.07 px/mm: y 57–59 against a box to 60 – seen in four screenshots, not measured on pixels; `cam-ux37`);
  the swatches are close to the lines, not equal (`cam-ux38`); a legend that gains a third row without the program being made anew is not refitted until the next edit (the fixing lane's reading, not tested; the check did not reproduce it); the iPad upright everyday state, English at these widths and a legend in the light theme at reduced transparency were not measured (the fixing lane looked at screenshots at tablet and desktop in both themes). **Layout M, re-measured by `e2e/legend.spec.ts`** (lane W1a; the numbers above are not carried over): what the box lists and how wide the picture is decide the rows: a gear alone is one row at both projects now (38 px), a gear with plates and four colour groups is one row at desktop 1280 × 720 and two (61 px) at tablet 1138 × 712 and upright 820 × 1180, three rows (84 px) are the fullest state, upright – so the three rows named above as open at tablet width are upright now –, and the fit's room is 64 px except in that three-row state (88). The heights 38, 61 and 84 px are lane W1a's readings of the box's bottom edge from the picture's top (its contract), printed by the spec's `measured` annotations – the spec asserts the rows (one for a part with its program, at most two, at most three) and the fit's room, not these heights, and names only the 38 (and a 61 for the old layout) in comments; whether the pixel more than the 37, 60 and 83 of Stage 3.1 is a real change or another reading of the same box was not checked.
  Tests: `legendEntries` (a table of states → entries, the order, the keys in de and en, the room function), `stageLegend` (render, the grid node's identity across rerenders, swatches, no title), `viewFit` (9 cases), `draw` (`fitViewport`'s `top`), `theme` (swatch contrasts and the rules), `e2e/legend.spec.ts` (tablet and desktop; entries by state, the box inside the picture in 14 px clear of the
  buttons within the room – at the project's viewport and at 820 × 1180 –, a tap moves nothing, no blink while a finger holds the only part that has a line, the room does not hang on the zoom – asserted as the room at least the rows' rule and the box never lower than it across the zoom steps, with a height-limited tall part –, the view after three plates and after a part grew up into the box by its fields and by a drag – the last two red with the rule switched off; **the case "by its fields" was redesigned for Layout M, where a one-row box lets a view that stays show no part under it: it lifts the plate until its toolpath lies 20 px from the top and asserts that the scale shrank, the toolpath lies below the box and the view equals Einpassen – red with `legendClear()` → `null`, lane W1a's hand mutation M8** –, the violet swatch against the canvas pixel, the group swatches), `ipad` (one case adapted: a press of "Verkleinern" first).
- CAM (`packages/cam`; the workspace is the chrome of "CAM, Layout M" above – `components/CamCard.tsx` is its grid, `cam/CamTools.tsx` the column, `CamArrange` the properties window's tab Teil –, state in
  `store/cam.ts`): the workspace is a direct drawing tool in one short sequence – a tap on a symbol of the column adds a shape, a text or a file and puts it on the table (the bar of the selection and the properties window have its numbers and actions) → how it is cut (kind, depth, cutter: the bar) → "G-Code erzeugen" (the strip) – and a new option goes in the properties window only where it
  applies (the corner choice shows only for contours that have such corners). No form before
  adding: `addSketch` puts the thing on the table at once, selected, where it is seen
  (`lib/tableBox.ts`); the table picture is the preview. A drawing is a list of items
  (`lib/camItems.ts`); each keeps its `source` contours and a `placement` matrix, and arranging
  composes matrices, never rewrites points. A drawn item also keeps its `sketch` (its own measures,
  `packages/cam/src/sketch.ts`): `source` is made anew from it around the sketch's own origin, so a
  measure changes the shape, not the placement's scale; contours from a file have none and scale
  evenly. The selected item's frame, its handles (corners and sides for the size, a dot to turn)
  and what a pulled handle means are pure in `lib/camEdit.ts`; handles are taken through the
  view's `grab` before anything else (48 px target, drawn small), and a grab of the drawing `yields`: a
  second finger lets go of it (clamps and tapped points keep ignoring further fingers). Every change of the drawing goes through `remember` in the store (undo/redo;
  changes of one field in a row are one step; a step carries the selection that stood when it began, so undoing a part's drag selects that part again) – so nothing asks for confirmation. The keys
  (`lib/camKeys.ts`, hook `useCamKeys` in `cam/useCamKeys.ts`, mounted by `CamStage`) act only while the workspace shows and the series flow is not open and no field has the
  focus, and never reach the machine. All geometry lives in
  the library with hand-checked numbers: `textContours` (single-line faces: our own font, glyph data in
  `font.ts`, and three more from open data in `fonts/` – see "The face of a text" below), `readSvg`/`readDxf` (what they skip comes back as stable codes, German texts under
  `cam.notes`), `reliefCorners`, and `toolpaths`, which orders the cuts itself (holes, pockets,
  engraving, cut-outs, outlines last; what lies inside a contour before it) and puts tabs at fixed
  places of the drawn contour (`tabPoints`), so roughing and finishing lift at the same spots. On
  the table a tap selects, a finger takes a SELECTED part by its line (a text by its box, a small selected part anywhere in
  its frame) and moves it, and everything else draws a frame ("What a press takes" below). The toolpath is made anew
  when the finger lets go, not while it moves; a drawing with nothing to cut takes its job off the
  stage (`useJob.unload`). **`itemAt` (`lib/camItems.ts`)** keeps per contour, in WeakMaps, the box around its points and the size of its area (a contour is never changed,
  a moved part has new ones) and skips a contour whose box is further off than the best distance so far, and a polygon whose box does not hold the point – same answers, ties
  included (`test/camItemAt`: 3 600 comparisons with a copy of the old function); 287 → 8 µs a call at 200 slots, 764 → 15 µs at 400 (node).
  **The drawing never changes the program under a job that is under way** (`jobUnderWay()` in
  `store/underway.ts`, pure `underwayOf`: a part running from the SD card, a stream, an upload, a multi-tool job
  waiting between its parts, a job the link was lost under until the operator has seen it, **or the controller itself
  reporting an SD file running** (`status.sd` with Run/Hold/Door – a page reloaded under a job, a link made again by
  hand; a move of the app's own is `Run` too, but has no SD file and is no job) – the series flow uses the same answer):
  `generate()` and `offStage()` leave the table alone and set `useCam.ahead` (only if the program would differ); the
  drawing can be worked on meanwhile, and `TableView` draws and edits it whatever program lies on the table. **What
  is "its own" program** is `ownsTable()` (the file the drawing last put there – `useCam.table`, which survives the
  rename its first import gives it – or its names now); **a program that is not its own** (a file opened since, the
  aligned back) is replaced only by `generate({ take: true })` / `remake({ take: true })` – the tap on "Zeichnung auf
  den Tisch legen" (the hint line's button), the hand-over ("G-Code erzeugen" in the strip), the series closing over its own program – never by an edit. When a job ends, a
  drawing that is `ahead` goes on the table by itself only where nothing is loaded and the end was seen while
  connected; the program of a finished job stays – with its summary, also when the drawing is emptied (`offStage`) –
  until that tap, **as long as the drawing was ahead of it**; a drawing that did not change during the job follows
  the edits as always.
  **Large drawings make their program after the input event** (`lib/camDefer.ts`, `setProgramScheduler` in `store/cam.ts`, `lib/programScheduler.ts` installed by
  `main.tsx`; without a scheduler – the default, and in every test that reads the program right after an edit – and for every small drawing the program is
  made in the edit, as ever). A drawing is large when the weight of the contours that are cut – each contour its points plus `CONTOUR_COST` 40 – is above
  `DEFER_WEIGHT` 2000 (about 45 ms of `generate()` on the development machine; slots, circles and rectangles of any number measured 22–26 ms per thousand –
  a tablet is slower, so it waits from fewer parts; a spiral of 40 turns counts as large though its program is short). `update()` puts the drawing into the
  store and its step into `past` at once (the bar, the rows and the table's outlines answer in the event); only `generate` waits: `later()` schedules
  `flushProgram()` – after the next painted frame for a discrete edit, `TYPING_MS` (250) after the last one for an edit of a field (`remember(…, field)`;
  `remake({ typing: true })` for the cutting values), never beyond `MAX_WAIT_MS` (1000) since the first. One run makes the program of the drawing as it is
  then. **It waits only where making it now equals making it then:** scheduler installed, place `cam`, no job under way, the drawing not `ahead`, the table
  empty or the drawing's own – otherwise the edit makes its program at once, so that `mayLoad` decides in the order of the edits. Never for `take` (the
  hand-over) and never for `openProject` (`update(items, null, false, true)`: it relies on `generate` throwing to put everything back). **What makes the
  waiting program first (flush, never cancel):** `generate()` itself (hand-over, `remake`, the series' `close`), `flushProgram()`, any change of place (a
  subscription on `useUi`), `close()`, `openProject`, `moveInOrder` and `moveGroupInOrder` (they read `cutOrder`), the series' `begin()`, the workspace's "Als .nc speichern", and
  `setProgramScheduler` (replaced or removed). `useCam.programPending` is `data-program-pending` on `cam-card`; the e2e waits on it. **Stale until the run:**
  the toolpath on the table, `problems`, `cutOrder` and the notes (one frame, or 250 ms plus the run while a number is typed). **The run itself is moved, not
  gone:** it is still O(program), about 450–650 ms of main thread at 200 slots, about 1 s at 400 (a review: 444–534 ms, 677 ms connected to the simulator,
  where `useReadiness` prepares the new program for the travel check); typing no longer queues behind it (6 digits 100 ms apart: handler 6–16 ms each, timers
  late by 0–3 ms, then one run). The handlers meet their goals at 200 slots (array click 183–257 ms, typed digit 9–14 ms, tap on a slot 13–19 ms, drag move
  5–6 ms; before 1.7–2.4 s, 1.3–2.2 s, 88–100 ms, 81–100 ms), **except** dragging with everything selected (19–20 ms a step, goal 16; 41 ms at 400 slots; only
  sketch and text parts gain – imported contours still redraw every row) and applying a big raster (below). Not done: sliced `interpret`/`estimateTime` or a
  Worker (the next step), a lazy `analysis.timeline` (`useJobProgress` reads it in a selector at every store update), a virtualised list of rows (mounting
  200 rows costs about 120 ms; the parts window mounts its rows only while it is open – "CAM, Layout M"). Measured in headless Chromium with software raster on a loaded machine, a throwaway harness, never on a device. Tests:
  `camDeferred` (equivalence with in-order runs through a manual scheduler – program, problems, `cutOrder` by row, flip and tool notes, `ahead`, table,
  steps of undo, the two-sided plan – every flush point and every case that stays synchronous; mutations checked by hand), `e2e/camperf.spec.ts`.
  **Not verified:** whether 250 ms before the toolpath follows a typed number is right for the operator; a series or flip flow with a program waiting beyond
  the unit cases (series `begin` flushes; flip actions are reached through a place change); two windows; a real job under way during a pending run (unit-tested
  with a fake `fileJob`).
  **Project files** (`lib/camProject.ts`, `saveProject`/`openProject` in `store/cam.ts`, buttons "Projekt
  speichern" and "Projekt öffnen …", both in the tab Zeichnung of the properties window): the drawing (sketches, contours as `source` +
  `placement` – never the derived `contours` –, how each part is cut, the two-sided state, the cutting settings) as
  `*.lowrider.json`, format `lowrider-cam-project` version 1 (version 2 where a part names a cutter or a colour group is in use – "Several tools" and "Colour groups" below). Reading is strict and refuses with stable codes (`too-large`,
  `invalid-json`, `wrong-format`, `newer-version`, `invalid-project`; non-finite numbers, duplicate ids, 2000 items / 400 000
  points; a name with control characters or over 120 characters – it goes into the program header and the file name –, ids that
  are no safe integers, a circle that is not where its polygon is, a back side without the two-sided state, a part deeper than
  500 mm (`MAX_DEPTH`); the 100 mm are the cutters' diameters in the file); the cutting settings are held to fixed ranges (`SETTING_RANGES`: stepdown ≥ 0.01, tabs ≤ 50 …)
  and **one outside is left out, not refused** (what is set now stays; so is a stepdown that would make more than 2000 passes, and **the peck of a hole that
  would – its depth (its own, else its colour's, else the drawing's) over its peck – make more than `MAX_PASSES` = 2000 passes: the hole is drilled in one go, as one with no peck is, and the
  file says which hole, `dropped` `peck.<n>` with n the hole's number in the list; the count uses the depths the FILE states (its own, its colour's, the file's `settings.depth`) – a file that states none is counted against 0 and the session's depth then decides, which can be up to 500 mm over a peck of 0.05 mm, a program of 10 000 passes made in a fraction of a second –; the store itself can also set such a peck live, which is how such a file gets saved**; a registration hole's peck is never read and is left as it is); a sketch or text style that cannot be trusted is dropped (the item keeps its
  contours); a cutter the workshop lacks stays the chosen one and is said, and so is one of the same id with another
  diameter (`toolDiameter` is in the file). Opening is **whole or not at all** (it catches what `generate` throws and puts
  everything back), replaces the drawing in one step of undo that carries the **name and the settings** too (`Snapshot.name`/
  `settings`, `alongWith` for the way forward), raises the id counter above the file's,
  and **never loads a program itself** – it goes through the drawing's own `update`, so the job lock and the "not its own
  program" rule hold. A part may have its own direction (`CamItem.climb` → `Operation.climb`, falling back to the job's).
  **Holding tabs** (`Tabs` with optional `at`, `tabSites`/`nearestOnContour`/`contourSpan` in `packages/cam/src/toolpath.ts`; app side
  `lib/camTabs.ts`, `CamItem.tabSpec`, `components/CamTabs.tsx`): **one function gives the sites – `operationTabSites(contour, op, s)` (the
  library's `tabSites` with the operation's tabs, the cutter's diameter and the kind of cut) – and both the toolpath (`cut` → `loopWalk`) and
  the table's drawing ask it, so what is drawn is what is cut** (the places of "Ecken meiden" depend on the cutter and on the kind, so a call of
  `tabSites` with a `Tabs` alone is wrong: `makeMarks`, `manualTabs` and the cut all go through `operationTabSites`, `itemTabMarks` takes the
  diameter and its cache key holds it with the kind and the flag; `useCamCutters()` (`store/camTools.ts`) makes the picture follow a change of cutter – each part's own, see "Several tools" below – **and a change of the tool
  list that the program depends on (diameter, number, own values …) makes the program anew** –
  `afterToolEdit`, a subscription on the workshop store that compares the signature of what `generate()` last made the program from (`planSignature`, `cutWith`) and calls `remake()`, so the job lock holds
  and a job under way keeps its program with the drawing `ahead`; without it the picture showed the places of the new diameter while the program on the table still lifted at
  the old ones; `test/camAvoidCorners.test.ts`). A site is a fraction `0 ≤ u < 1` of the
  *drawn* contour's length from its first point (in the order of its points – so it names the same spot of the part after a move, turn,
  mirror and on the back of a two-sided part, which `flipContours` cuts anew with the point order kept; **other measures of a drawn shape
  change the length, so `carryTabs` (`lib/camTabs.ts`, called from `reshaped` and the magnify path of `resized`) takes each place to the same
  share of its contour's own box in the sketch's coordinates – a grid hole by its cell (column, row) when the grid gets other columns or rows –
  and drops places that find no contour; never "the same fraction"**); without `at` they are `count` places
  evenly, `((k + 0.5) · length) / count` exactly as before (the schild golden is untouched; **with `avoidCorners` a place that would lift the cutter
  over a corner moves to the nearest clear place – see "Toolpath options" below**), `at: []` is no tab, an open contour has none.
  `width` is **the material that stays on the part** – the cutter lifts over `width + toolDiameter`, and the table's marker is the bar of the
  true width. `CamItem.tabs` stays the switch; `tabSpec` (`mode` auto | manual, own `count`/`width`/`height`, `at: {c, u}[]` with `c` the
  contour of the item) overrides the defaults of the drawing (`settings.tabs`, "Standard-…" under Erweitert) **or of its colour ("Colour groups" below)** value by value;
  `itemTabs(item, c, defaults)` is the one way to the effective `Tabs` of a contour (the defaults are `effective(item, colors, settings).tabDefaults`, never `settings.tabs` read by hand) (`itemOperation(item, settings, c)`, the two-sided
  `loose` note through `itemHasTabs`: **a part is held only where every closed contour of it has a tab – by hand a place on each (a grid of
  holes needs one per hole), spread a count above 0; `looseContours` names the ones that have none and the panel says how many**),
  `tidySpec` drops a spec that says nothing. The cutter walks beside the drawn line, so the toolpath lifts at the nearest place of the loop
  (a slot narrower than the cutter puts the tab a little away: **a limit, not drawn**); a hole whose cut falls into several loops
  (`tabsPerLoop`, only for places told by hand) gives each place to the loop it is nearest to and a loop with none the nearest one – never a
  loop cut free; a tab across the start of a loop is lifted over its whole width (the walk's marks start at the lap before).
  Store: `setTabs` (clamps
  to `TAB_LIMITS` – the project file's ranges: count 0–50, width 0.1–100, height 0.1–500, 50 places), `spreadTabs`, `manualTabs` (seeded with
  the current even sites; refused above 50 places), `addTab`, `moveTab`, `removeTab`, `dragTab` (the picture follows, the toolpath is made
  when the finger lets go, one step of undo), `placing` (the mode "Stege setzen": ends by itself when the part is no longer the selected
  one, no longer by hand, or gone) – all through `remember` + `update`, so the job lock holds; `update` prunes places on contours a part no
  longer has (a grid made smaller) and places that stand on another's (`pruneTabs`) so the store never holds what the file reader refuses,
  `moveTab`/`dragTab` put a tab dropped on another back. **The panel of a part's tabs opens on demand only, so that selecting changes nothing under the finger** (it used to open under the first ticked part of the list and push every row below it away by ~380 px): the row of the tabs in the part options (`PartOptions` in the properties window's tab Teil, for a part selected alone) has the switch "Haltestege" and, in the same row, the outline button "Stege einstellen" (`cam-tabs-open`, 44 px, `data-find="cam-tabs-open"`, named "Stege von Teil n einstellen") –
  **there whether or not the tabs are on, for a part cut as an outside or inside cut**; the panel (`CamTabs`, `cam-tabs`) opens when that button is tapped, when the switch is ticked on, or while "Stege setzen" is on, and has its own
  "Schließen" (`cam-tabs-close`, which ends `placing` too). **One place says which panel is open:** `useCam.tabsOpen` (an item id) with
  `openTabs(id)` – selects the part's group alone *and* opens, in one `set` (the subscription below must not see the two apart; it ends
  `placing` on another part) –, `closeTabs()` and `setPlacing(id)` (which opens the panel of that part as well). A subscription ends `tabsOpen` like it ends
  `placing`: the part is no longer the one selected alone, its tabs are off, it is hidden or it is gone (undo does not bring a panel back);
  `close()` resets it. **The button that opened the panel is gone with the tap, so a panel opened low in the window is brought into view**: `CamTabs` (a passive
  effect on mount) calls `scrollIntoView({ block: 'nearest' })` on the panel **only where its head (name and "Schließen")
  lies outside the visible part of the window's body or under the tabs pinned at its top** (`pinnedHeight` counts the window's `.subnav`); where the head is in view nothing moves, so the tap on the switch is not
  taken from under the finger (the panel's `data-find` brings `scroll-margin-top`, which stops it below the tabs). `test/camTabsPanel.test.tsx`
  holds the rule with measured boxes; `e2e/tabs.spec.ts` holds the panel on demand and measures `inReach` of "Schließen" for a part low in the window (its cases at 800 × 600 are void since decision 11). The old "one row of a group holds it / the first with tabs on" rule and its "Stege einstellen" move button are gone:
  each contour of a file's group has its own block in the part options – **since Stage 3.3 inside the fold "Konturen einzeln" of the card "Auswahl", for ONE group of up to 24 contours** (the card itself has the switch "Haltestege" but no "Stege einstellen": tabs by hand are one part's, and its note says where they are set).
  Gesture (only while `placing`; otherwise the
  table behaves as ever): a tap within 24 px of the part's line sets a tab at the nearest place (and returns its undo, being a tap), a tab is
  taken through the view's `grab` (`yields`), dragged along the line, and **`ViewGrab.tap` – called after `end`, only for a finger that went
  down and up on the spot – removes it**; the part's handles and its own dragging step aside meanwhile. The table shows `data-drawing-tabs`
  (JSON per part: sites `{c,u,x,y,w,index}`), `data-drawing-placing`. A series takes manual places along (`seriesMotif`: one part per
  contour). **Project file:** optional `tabSpec` per item, read strictly like `climb` (wrong type or range → `invalid-project`, `c` below the
  item's contour count, `u` finite in [0, 1), `avoidCorners` a boolean), written only when present; format and version unchanged.
  **Toolpath options – tabs off the corners, the way a pocket is entered, peck drilling, the shorter route, the order by hand** (library
  `packages/cam`: `Tabs.avoidCorners`, `Operation.entry`/`helixDiameter`/`peck`/`peckRetract`/`seq`, `ToolpathOptions.route`, `PROBLEM_EFFECT`; app
  `lib/camPath.ts`, `lib/camOrder.ts`, `components/CamPath.tsx` (`PathPanel`, `OrderPanel`), the tab panel, `Erweitert`; **every one is an explicit
  choice and off in the library by default, so an option that is not set gives byte-identical programs**).
  - **"Ecken meiden"** (`TabSpec.avoidCorners`, `settings.tabs.avoidCorners`): a box in the part's tab panel – **there in both modes, closed with a
    `Reason` by hand (places put by hand are never moved) so the way between the modes adds no block below the fields** – and the drawing's default
    under "Erweitert" (`cam-avoid-default`, "Standard: Stege meiden Ecken"). **A fresh session starts with it on – and the settings stay as the last file left them for the next drawing of the session, as every other setting does (`close()` does not reset them); anything stored reads as off**
    (`tabValues`: `spec?.avoidCorners ?? defaults.avoidCorners === true`; `openProject` takes the file's `tabs.avoidCorners` or leaves it off – never
    what the session had), so a stored drawing keeps its program (`test/camAvoidCorners.test.ts`: the programs `test/fixtures/old*.nc` were made by
    the code before this change from the files beside them – the old app opening them gives them byte for byte, checked again when this was written –
    and with the new defaults the same drawing is cut differently, so the test is no empty one). `setTabs(id, {avoidCorners})` keeps a value in the
    spec only where it differs from the drawing's default (a part follows the default again), `Deviation` marks it only then. Limits, told in the hint:
    small parts without a long enough straight stretch and curves keep their even places; only the even spread is moved.
  - **Eintauchen / Bohren in Stufen** (`CamItem.entry` helix | plunge – absent is the ramp, no key –, `helixDiameter`, `peck`, `peckRetract`; `PathPanel`
    in the properties window's tab Teil, one fold `cam-path` (`useUi.depth.camPath`) with the anchor of the kind – `cam-path-entry` for a pocket,
    `cam-path-peck` for a hole –, for the one part selected alone): `setPath` brings a number into `PATH_LIMITS`, drops what means nothing without
    another (the hole of a helix without the helix, the retract without a peck) and what the new kind does not take (`setItem` on a kind change).
    **A project file reads the fields at their outer bounds** (`PATH_LIMITS`: helix hole 0.5…200, peck and retract 0.05…500 mm – the cutter and the
    depth of a part are not known to a file, and both change after it is opened); the library holds the value to its cutter (helix tool + 0.5 … 2 × tool,
    peck `MIN_PECK` …) and the hint under the field says the real range for the cutter now (`helixRange`, held to the arcs of a program by a test).
    **What the library could not do as asked is a note, not a fault:** `PROBLEM_EFFECT` says `not-cut` (`tool-too-large`, `open-contour`, `hole-too-small`:
    the red list `cam-problems` of the Problems window) or `cut-differently` (`helix-too-big` – entered by ramp –, `peck-not-possible` – drilled in one go –, `order-overridden`:
    "Gefräst, aber anders als gewünscht", `cam-differences` in the same window, the warning edge, never the destructive red). "Gerade" carries a risk hint (the whole
    width of the cutter goes into uncut material). **Not built:** pre-drilling at a point (`cam-path16`) and centring before drilling (`cam-path17`).
  - **Fahrwege kürzen** (`settings.routeShort` → `toolpaths(…, { route: 'short' })` in `generate()` for the drawing's own program, front and back): the
    order within a kind is made shorter by a bounded 2-opt and used only where the program's rapid travel is really shorter – never longer than
    nearest-first. **A fresh session starts with it on (the settings of a session carry over from the last file opened, like the rest); a project file that does not say reads as off** (`parseProject` sets `routeShort ??= false`:
    absent means false, not the default). **The other call sites pass no option, on purpose:** `store/series.ts` (one `toolpaths` per blank, a few
    parts, each blank finished before the next; its motif does carry entry, peck and `seq` along through `itemOperation`, but its program keeps only
    the moves – a helix that falls back to the ramp is not said there; `test/camToolpathOptions.test.ts` holds only that they come along), `store/demo.ts` and `AccuracyCheck.tsx` (fixed test patterns), and the registration holes of a
    two-sided job (two holes). Measured in vitest on this machine (no browser, no iPad): `generate()` for 300 holes 37 ms, for 300 outlines with tabs
    256 ms, numbered 18 and 295 ms (`test/camToolpathOptions.test.ts`).
  - **Reihenfolge von Hand** (`CamItem.seq`, whole 0…`MAX_SEQ` = 9999, `OrderPanel` – the fold `cam-order`, `useUi.depth.camOrder`): "Früher" /
    "Später" / "Automatisch" for the one part selected, "Reihenfolge zurücksetzen" for all, `Schnitt n von m (Bohrungen|Taschen|Gravuren|Innenkonturen|Außenkonturen)`
    – **read from the program that was made** (`useCam.cutOrder` from `Toolpath.cuts`, `lib/camOrder.ts` `cutPlaces`; each side of a two-sided drawing is
    counted among itself), never worked out a second time. `moveInOrder` numbers the whole rank (parts of one kind and side that are cut) by place in one
    `remember()` + one `update()`, so what is seen is what is asked of the library – **and nothing at all where the numbers it would write are the ones already there**
    (`false`, no step of undo, no program made anew: a wish the library overrides writes the same numbers on every further tap). A part with a number carries a small badge in
    the head of its row (`OrderBadge`) that says **where the program really cuts it** – "Nr. 2", read from `cutOrder` – and, where that is not the place that was asked for (a
    wish the library overrides, a number several parts share), both in words: "Nr. 2 (Wunsch 1)"; a part that is not cut (hidden, a cutter too large) says only "Wunsch 1": the number
    of a wish is never shown as a place the program does not have. **The wish is not `seq + 1`**: a number is only a key to sort by (gaps are normal – "Automatisch" on one part
    leaves the others' numbers), so `wishedPlace` (`lib/camOrder.ts`) says the place it asks for among the numbered parts of the rank that are cut (one more than those with a lower number). **The rank order and "what lies inside a contour before it" never change** (the hint says so; where a number would break the second the part comes
    later and `order-overridden` says so). A number means something in its kind and on its side only: a change of kind or side drops it (and a peck or entry the new kind
    does not take), and **a copy has none** (`copies()`: `duplicate`, `array` and `paste` – a copy that shared its original's wish would be cut ahead of every part without a number). **No row changes its height with any of it**: the rows of the parts window are lean – the name is one line (`.cam-name` is cut short, whole in its title), the kind is no control of a row (it is in the bar of the selection) – and the count and the way back of the order panel are always there (closed with a reason while no part has a number).
    **A GROUP of two or more parts is one BLOCK of the order** (Stage 3.3, step 3; the operator's wish: "Das macht dann auch das Schieben der Bearbeitungsreihenfolge einfacher" – a raster moves as one thing, not twenty times; pure in `lib/camOrder.ts`, the panel is `GroupBlock` in `components/CamPath.tsx`). **The units of a rank** (`unitsOfRank`: a part alone is a unit, the parts of a group that are cut in that
    rank – kind and side – are one; a unit stands where its FIRST member is cut and its members keep their order). **`movedUnitSeqs(rank, group, by, hidden = [])`**: the block swaps with the unit beside it and the WHOLE rank is numbered 0, 1, 2 … (capped at `MAX_SEQ`) so that the members of every unit lie side by side – a unit whose members lay apart is closed up where it stands –; null where the block cannot move (the first unit cannot go
    earlier, the last not later, the group has no part in the rank). **`movedGroupSeqs(items, places, group, by)`** does it in EVERY rank (`ranksOfGroup`: each kind and side the group has cut parts in; the ranks share no part, so the numbers never clash), only where it can move, null where it can move in none – **the one function the store writes with and the panel asks whether a button may be open, so a button and its action cannot disagree.**
    Store: **`moveGroupInOrder(group, by): boolean`** – `flushProgram()` first, like `moveInOrder` (the places read are those of the program that was made; a deferred large drawing's second move read the first's – `camOrderStore` goes red without the flush, lane C's hand mutation), ONE `remember()` and one `update()` (job lock, `ahead`), false and nothing remembered where the numbers would not change (a wish the library overrides writes
    the same numbers on a second tap); **`clearGroupOrder(group)`** takes `seq` from every part of the group, one step, nothing where none has one. `moveInOrder` of ONE part is unchanged: next to a block it still goes past one part of it, and the block's next move closes the group up again – where the group is cut apart (`last − first + 1 ≠ count` in a line) the panel says so below the buttons (`cam-order-group-apart`: "… mit dem nächsten „Früher“
    oder „Später“ rückt sie als Block zusammen"). **The panel:** for a selection that is exactly ONE group of two or more parts (`CamArrange` hands `OrderPanel` the group's number, else null) the fold `cam-order` holds one line per kind of cut and side the group has parts in – "Schnitt a–b von m (Bohrungen)", "Schnitt n von m" where one part is cut there, the side word only where the same kind is cut on both sides (`cam-order-group-place`, `groupPlaces`: the first and last place of its
    members **read from `cutOrder`, never worked out a second time**) – and the buttons "Früher" / "Später" / "Automatisch" (`cam-order-group-earlier|later|auto`, names "Gruppe früher fräsen" / "Gruppe später fräsen" / "Gruppe automatisch einordnen", distinct from the single part's; closed with their reasons at the ends, with nothing cut and without a number; "Reihenfolge zurücksetzen" stays for all). `GroupBlock` is mounted ONLY while
    the fold is open (the places and ranks it reads are worked out from every part, and a raster of 600 that is dragged would do that for every frame behind a closed fold – a reasoning, nothing was timed; the review measured the click on the fold at 13.8–19 ms settled and saw 114–147 ms of blocking right after an undo that it could not attribute). The old hint `cam.order.group` ("einzelnes Teil auswählen – bei einer Gruppe erst die Gruppierung aufheben")
    is gone: it was wrong for the one-group case. **The rank order of the kinds and "what lies inside a contour before it" never change** – the library overrides, `order-overridden` says so per contour, and the block may then not be contiguous. **Hidden members** (review, invariants:R5, confirmed): a hidden part has no place; left alone it kept an old number – or none, and a part without a number is cut after
    every numbered one – so shown again it tore a block (the skeptic found 20 torn blocks in 60 combinations, 0 in 20 control runs with nothing hidden; one more block move healed each). So a block move numbers the hidden parts of the same kind and side too, **each as the last of its own group's unit, right behind that unit's cut members, for every group of the rank and not only the moved one** (`hiddenOf`, the fourth argument of `movedUnitSeqs`;
    hand-checked: visible A, G(a, b hidden, c), B – earlier – gives a 0, c 1, b 2, A 3, B 4; the three-argument call is byte-identical to before, `moveInOrder` and `movedSeqs` untouched). A hidden part whose group has no cut member in the rank has no unit and keeps what it has (it can still land inside another block when shown – the single part's rule from Stage 2; one more block move closes it), and a part that is not cut
    for another reason (a cutter too large, an open contour) is deliberately not numbered. **Visible side effects:** hidden members that got a number show the badge "Wunsch n" in their unfolded rows and count in `cam-order-counted`; places, ranks and `cutOrder` are unchanged. **Where a group's parts in one rank are cut with more than one cutter** (review, invariants:R4, confirmed): the library orders a rank by [rank, the cutter that is mounted,
    `seq`, nearest], so a part with another cutter comes after every part of the cutter before it whatever its number and no move closes the block up (the review: holes A, G×3, B, C with one G hole on the 2 mm cutter – the group's line "2–6/3", after "Früher" "1–6/3", still torn; a group that happens to be the last unit does close up). The panel says so (`splitRanks(parts, places, cutterOf)` with `useCamCutters().of`; `cam.order.groupCutters`,
    `cam-order-group-cutters`: "Bei {kind}: Die Teile der Gruppe haben verschiedene Werkzeuge. Was mit einem anderen Werkzeug gefräst wird, kommt erst nach dem Werkzeugwechsel – die Gruppe lässt sich dort nicht zusammenschieben.") instead of the promise of a block (`groupNote`: "Die Gruppe rückt als Block …") and offers no `groupApart` for those ranks; the buttons stay open, the moves still renumber, and the note also stands where the group
    happens to lie side by side. **A block move numbers the whole rank, so its parts keep their order from then on: "Fahrwege kürzen" no longer re-sorts that rank until "Automatisch" or "Reihenfolge zurücksetzen"** – the rule of one part's number ("a number is a key to sort by") – an operator will notice it on a large raster (lane C's note, catalog `cam-grp5`; not timed). **No badge on the group row** (catalog `cam-grp4`). Tests: `camOrder`
    (units, block up and down on the interleaved rank [S1, G1, X, G2, S2], the ends including a torn block that is the first unit, equal to `movedSeqs` for single-part units, the `MAX_SEQ` clamp, `ranksOfGroup`, `movedGroupSeqs`, `groupPlaces`, the hidden table above, `splitRanks`), `camOrderStore` (new: the order of the holes in the program after block moves and undo and redo, one step each; closing up a torn block; a group in two ranks in one step; hidden and not-cut members, hide–move–show
    with and without an earlier move; a real `generate()` with the 2 mm cutter on one hole – places 1, 2, 6, 3, 4, 5 and after "Früher" 3, 1, 6, 2, 4, 5; a job under way; the deferred large drawing), `camPathPanel`, and in the browser `e2e/selection.spec.ts` (holes A, G×3, B: "Gruppe später" → A, B, G, "Schnitt 3–5 von 5", the ends closed with `data-reason`, one undo gives the identical program, "Früher" → "Schnitt 1–3", "Automatisch", "Reihenfolge zurücksetzen").
    `e2e/toolpath-options.spec.ts` measures it with real clicks (its cases at 800 × 600 are void since decision 11). **Project file:** optional `entry`
    (`ramp` | `helix` | `plunge`, a ramp is not kept), `helixDiameter`, `peck`, `peckRetract` (only with their partner), `seq`, and in the settings
    `routeShort`, `tabs.avoidCorners` – read strictly, a value outside a field's range or of the wrong type refuses the file (`invalid-project`; a key
    that the part's kind of cut does not take – a peck on a pocket – is read and not kept), a wrong `routeShort` or `tabs` is left out and said. **Quick search:** `tabsAvoid`, `camRoute`, `camEntry`, `camHelix`, `camPeck`, `camOrder`,
    `camOrderReset`; the ones that live in a part's tab of the properties window end in `cam-frame` (the hint line) and `cam-draw` (the column), which are there with nothing drawn;
    `test/camPathPanel.test.tsx` and `e2e/find.spec.ts` follow the chains. Tests: `camAvoidCorners` (old files, strict reading, drawing = cut with a
    hand-checked plate and a sweep of shapes × kinds × counts), `camToolpathOptions`, `camOrder`, `camPath`, `camPathPanel`,
    `e2e/toolpath-options.spec.ts`.
  **Several tools in one program – "Werkzeug von Teil n"** (`CamItem.toolId`, `lib/camTools.ts`, `store/camTools.ts`, the select `cam-part-tool` in the part options and `cam-bar-tool` in the top bar,
  `toolpaths` with a list of `ToolSettings`, `toGcode` with `blocks`; Merkliste cam-path8): a part names a cutter of the tool list (`toolId`; absent =
  the drawing's `settings.toolId`, the key is left off, never `undefined`; `setItem`, `copies` – so duplicate, paste, array – and undo carry it).
  **`planCutters(items, settings, tools, spindle, colors?)` (pure) is the one place that says which cutter each part is cut with – the part's own, else its colour's ("Colour groups" below), else the drawing's – and everything asks it:**
  `generate` (the program), `manualTabs`, the table's tab marks (`itemTabMarks(…, diameterOfItem(plan, item))` through `useCamCutters`), the helix range
  (`CamPath`), the nesting gap (the widest cutter), `insert`'s hole decision (`defaultOperations` with a diameter per contour – only where a part has a
  cutter of its own; else the one number, as ever), the summary line (**it describes the program, not the plan: it counts only the cutters that cut something – a cutter whose
  parts are all uncut, a cutter too large or a hole too small, has no entry in `cutOrder` and is not counted; the plan itself stays whole for the tab marks and the helix range**),
  the series and the two-sided guards. A hidden part, a part that is "nicht
  fräsen" and a registration hole count for no cutter (the holes follow the drawing's). **With ONE cutter the code path is today's by construction**: plain `CutSettings`,
  no `Operation.tool`, no blocks, `toGcode` with that cutter's speed – the programs of every existing drawing are byte for byte as before (goldens, the
  `test/fixtures/old*` programs, `camToolsStore`: a drawing whose parts all name the drawing's own tool equals one that names none, and both equal
  the plain `toolpaths` + `toGcode` made by hand); the drawing's own cutter always cuts with the DRAWING's values (`Tool.cutting` is not laid over it), another
  cutter cuts with its own values (`toolOwnValues`: feed, plunge feed, stepdown, stepover, speed) over the drawing's, and says so in the summary where it has none
  (`cam-tools-values`). With two or more cutters the list of `ToolSettings` goes to `toolpaths` (each operation gets its `tool` place **in `generate`'s `side()`,
  never in `itemOperation` – the series passes plain `CutSettings`, where `tool: 1` throws**) and `path.blocks` to `toGcode` (header `(Tn D=… name)`, `Tn M6`, the speed
  of the block); a list that comes back as ONE block (the other cutter's only cut was `tool-too-large`) is the plain program with that block's speed and diameter
  (`blocks[0].rpm`, `job.toolDiameter`). **`blocks` go to `toGcode` only where no registration hole is drilled in front of them** (the library throws for
  blocks that do not tile the moves; a two-sided job is one cutter's, so it never has both). The rank order and "what lies inside a contour before it"
  hold across cutters; within a rank the library takes the cutter that is mounted first, so a V-bit engraving before the outline is one change. **A non-flat
  cutter (V-bit, ball, chamfer, drill) is chosen only for `on` and `drill`** (`fitsKind`; the library models every cutter as a flat cylinder of its diameter – a V-bit
  really cuts wider or narrower with depth: not modelled, V-carving is cam-path7): the field lists the others closed (`<option disabled>`) with "nur Gravur und Bohren" in their
  label, a change of kind drops a choice that no longer fits (as it drops `seq`), a probe is not offered, and what a project file carries anyway is cut with the drawing's
  cutter and said. **The drawing's own cutter** (`cam-tool` field) lists the tools that are no probe and the one chosen now: a probe that is the cutter already (a stored
  setting, a project file) stays in the field, closed and named "Messtaster", and **is still cut with, with no note – the refusal is not built (Merkliste cam-path26)**. **`generate()` never throws from an edit:** what the library would raise a `RangeError` for is checked first (`ToolNote`, `TOOL_NOTE_EFFECT`):
  `refused` – a T number twice **anywhere in the tool list** (the change card and every lookup name the FIRST tool with a number), a T number that is no whole number from 1, the drawing's own
  cutter gone from the list beside other cutters – makes NO program (the table is left as `offStage` leaves it: a job under way keeps its program and the drawing
  is `ahead`; `cam-tool-notes`, the hand-over and the download are closed with the reason), checked only where two or more cutters name their numbers (a drawing with one
  cutter whose tool has number 0 keeps its program); `cut-differently` – a part's cutter that is gone (`missing`, it stays chosen and is cut with it again once the tool is back), a probe,
  or a V-bit for a contour – is cut with the drawing's and listed under "Gefräst, aber anders als gewünscht". **The program is made anew when ANY of it changes in the
  tool list** (`afterToolEdit`, a subscription on the workshop store that compares `planSignature` – number, name, diameter, kind, probe, own values of the
  drawing's cutter and of those in use, the notes, the spindle's limits – with the one of the program made last; `cutWith`): never a stale T number or
  diameter, with the job lock holding as for every `remake`. **Flip and series are one cutter's – the drawing's:** a part with any other cutter than the drawing's
  (a second one, or one alone) in a two-sided drawing is the flip note `tools` (`blocksFlip`, no program, no plan, in either order of the edits; a project file that
  carries both opens whole and shows the note), and `seriesOwnToolRows()` closes the series (`begin`, `make`, the series entry's button with `series-own-tools`, in the tab Zeichnung); sections work on
  the program text and keep every `T`/`M6` line (tested). **Project file:** optional `toolId` per item (a safe id: ≤ 120 characters, no control characters;
  never on a registration hole), optional `toolDiameters` (tool id → mm, written for the tools the parts name – **only those the reader takes, 0.001 … 100 mm: it refuses the whole file for one outside, so a cutter above that is named by its id alone and the diameter is only the "differs here" hint**); **version 2 exactly where a part carries a `toolId` – or a colour is in use ("Colour groups" below)**
  (`projectVersion(project)` – the ONE helper that decides, which later additions extend – the colour groups did; `PROJECT_VERSION` is 1, the version a drawing is written as while it needs nothing newer,
  `PROJECT_VERSION_MAX` 2 what is read; an older build refuses 2 with `newer-version` instead of cutting everything with one cutter; a file with neither is written as version 1,
  key for key as before); `openProject` answers `partTools: { missing, differ }` (the ids this list lacks – the part stays on it – and the ones with another diameter here; said in the
  log like `toolMissing`/`toolDiffers`). **The part's start after a change asks first** (start warning `toolChange`, above – also the first part of the next piece, from `useRun.lastTool`; not the expert routes and not the next section). **The simulator** takes the width of each cutter at its `M6`
  from the program's header (`Simulator.toolDiameters`, set by `simulatedCutter` from `useJob.header`; a move carries the radius it was queued with); a program without such a header keeps
  its one radius. **Not built (Merkliste):** flip with several tools (cam-path21), series with several tools (cam-path22), measuring forced after a change, also for the streamed route
  (cam-path23), collision and clamp checks per tool (cam-path24), the identity of a one-cutter program (it names no tool: the cards take the library's first, cam-path25). Tests: `camToolsStore`,
  `camToolsProject`, `camToolsFlip` (flip, series, sections), `camToolsRunning`, `camToolsPanel`, `camToolsAnalysis`, `simulator`, `startHook`, `run`, `e2e/tools.spec.ts` (desktop and tablet: the field, the
  two blocks, the row measured before and after a choice, the clash of numbers, a CAM-made two-tool job on the simulator whose cuts are measured: the engraving 3 mm wide, the outline 8 mm, and
  the second part asks first), a touch case in `e2e/ipad.spec.ts`.
  **Colour groups – "Farbgruppen"** (`CamItem.color`, `CamProject.colors`, pure `lib/camGroups.ts`, `components/CamColors.tsx`; Merkliste cam-ux4): **four colours A–D**
  (`'a'|'b'|'c'|'d'`; more are not told apart under the colours the guide reserves – red for faults, blue for the cut and the primary action, violet for the selection, green for
  done, amber for the current; the survey measured it). A part has at most one; a registration hole never (the store refuses it, the file reader refuses it); a hidden part keeps
  its colour and counts as "ausgeblendet" in the card. **A colour carries ONLY what can already be unset on a part:** `depth` (cuts and drills), `engraveDepth` (`kind 'on'`), `climb`, `toolId`
  and the tab defaults `tabs.{count,width,height}` (`ColorValues`) – **not** the kind of cut, tabs on/off or the relief (always concrete on a part), **and not the order of the cuts** (how a
  colour's order would compose with `CamItem.seq` and the badge that reads the real place from `cutOrder` is open: Merkliste cam-col1). **`effective(item, colors, settings)` is the one
  function** (`{ depth, inherited, engraveDepth, climb, toolId, tabDefaults, from }`, part > colour > drawing per value, `from` says which; `tabDefaultsOf` is its tab part) and everything that
  computes such a value asks it: `itemOperation(item, settings, contour, colors)` (the library gets `undefined` depth and climb exactly where neither the part nor a colour sets one, so
  **a colour that sets nothing gives the program of a drawing without colours, byte for byte** – `camGroupsStore`, with an outline, pocket, holes and an engraving), `depthOf` and the
  `itemHasTabs` of `generate` (what `checkSides` checks is what is cut – `camGroupsFlip`), `manualTabs`, the table's tab marks (`drawnTabMarks` takes a function per item) and `CamTabs` (the
  placeholders of the part's own tab values are the colour's), `planCutters` (the part's cutter is `effective(...).toolId`; the notes `missing`/`probe`/`kind` are per part), `seriesMotif`
  (a series carries the colour's depth, direction and tabs; **its cutter is only the refusal** – `seriesOwnToolRows` and the two-sided note `tools` name parts whose colour has another cutter than
  the drawing's, like a part's own), the placeholders and the first choice of the direction and cutter fields in `ItemRow`, the file reader's bounds for the number of passes
  (`ownedDepth`). **Where the table lives: `CamProject.colors`**, not `CamSettings`: it is on every `Snapshot` (`snap`, `restore` replaces it – never overlays –, `alongWith` rides on `snap`), so
  assigning a colour and editing a value are both steps of undo (`setColor`: its own step like the eye; `setColorValue`: coalesced by value, `color:<id>:<keys>`); copies carry the colour (`copies`) **and, for copy and paste (module `clipboard`, which survives `close()` and `openProject`), what the colour set where it was copied** (`clipboardColors`: `pruneColors` of the table at `copy()`;
  `paste()` adds, in its one step of undo, only the table entries for the letters the pasted parts carry that the drawing has no entry for – `withColorsOf` – **the drawing's own definition of a letter wins, nothing is overlaid**),
  `group`/`ungroup` change nothing, a new part gets none, everything through `remember()` + `update()` so the job lock and `ahead` hold (`camGroupsRunning`). **The key is left off wherever it is empty**
  (`project.colors`, `item.color`, an entry that sets nothing): **`update()` takes the values of a colour that no part carries away** (`pruneColors`; undo brings them back with the part) – so the card, the
  file and the file's version always agree; `clear()` follows (an emptied drawing starts without colours). `setColorValue` clamps to the reader's ranges (`COLOR_LIMITS`, the same as the
  fields and `MAX_DEPTH`) and does nothing for a colour no part carries. **Project file:** `color` per item (one of `a`–`d`, else `invalid-project`; on a registration hole `invalid-project`), optional
  `colors` read like `SETTING_RANGES` – a value out of range, of the wrong type or for a colour there is not is **left out and said** (`dropped`: `colors.a.depth`, `colors.a.tabs.count`, `colors`;
  `droppedName` in `CamColors.tsx` makes the words), never a refusal –, written only where something is set; a cutter of a colour the workshop lacks stays chosen and is said like a part's (`partTools`;
  `saveProject` writes its diameter into `toolDiameters`); **version 2 where a part carries a colour or the table sets something** (`projectVersion`: an older build would drop colours and the
  depths they set silently, so it must refuse the file), version 1 byte for byte otherwise. **UI:** the choice "Farbe" is a `NativeSelect` row in the properties window's tab Teil (`ColorSelect`, `data-find="cam-color"`,
  for ALL selected parts in one step, "verschieden" where they differ; always the same height, so no row below it moves; none for a selection of registration holes alone); the row of a part shows a
  **small pill of a fixed size** (`ColorPill`, `.cam-color-pill`: the letter in `--foreground` on `--card`, the colour only as its frame – `test/theme.test.ts` reads the rule –, assistive name "Farbe A, Orange"), which changes no
  height (`e2e/colors.spec.ts` measures every row's top and height before and after, at tablet size). **The card "Farbgruppen" is a `Fold` of its own in the tab Zeichnung of the properties window – not in the list's window, so what the finger just tapped never moves away** (not nested in "Erweitert" – two folds deep would hide it from the list it belongs to; `data-find="cam-colors"`, `useUi.depth.camColors`, closed
  until opened once, `registerFold` for the search): only the colours some part carries, each with its parts ("Teile: n", "davon ausgeblendet: m"), the depth and engraving depth (placeholder = the drawing's, a
  `Deviation` dot where they differ – in its words "Weicht von der Zeichnung ab (6 mm)": what it is compared with is the drawing's setting, not a recommendation, so `Deviation` takes `from="drawing"` and the value
  with its unit, the number of tabs bare; every other use keeps "Weicht von der Empfehlung ab"), the direction, the cutter (all tools that are no probe, a gone one stays visible, a hint for a V-bit) and – under that colour's own "Mehr Optionen" (`camColorA`…) – the tab defaults, plus one
  sentence that a part's own value goes first and that the order of the cuts is not a colour's matter. Its fields carry their own names ("Frästiefe (mm) von Farbe A": the visible label first) – a Base UI `FieldLabel`
  would take the name over from the control, and four colours must not each have a field called "Frästiefe (mm)". **On the table** (`drawingColored`, `drawingLetters` in `render/draw.ts`, built in `TableView`): the
  outline of a coloured part that is cut is a path of its own per colour, 2 px in the colour on a rim of `--stage-bg` (readable on a photo), parts without a colour stay 1 px `--stage-text`, a hidden part stays grey and
  dashed, the back of a two-sided part keeps its dash in the colour, the selection (violet, drawn after) lies over it. **The LETTER is the carrier** (a label at the upper left of each coloured part's box, `--stage-text` on
  a wash of `--stage-bg`, left out at the selected part and for boxes under `LETTER_MIN_PX` = 20 px), the colour the second – a state never by colour alone. Tokens `--stage-group-a`…`d` (plain hex in both themes, read through
  `readColors().groups`; dark `#fb923c #a3e635 #22d3ee #f472b6`, light `#c2410c #4d7c0f #0e7490 #be185d`), held by `test/theme.test.ts` to ≥ 4.5:1 on `--stage-bg` and `--card` and to differ from the colours that mean
  something. Colours exist **only in the CAM place** (not in the 3D picture or the run view: "colour only with meaning"). Quick search: `camColors` (`['cam-colors','cam-props']`) and `camColor`
  (`['cam-color','cam-frame','cam-draw']`), words in both languages. **Not built (Merkliste):** the order per colour (cam-col1), colours from the layers of a DXF file (cam-col2), a new part inheriting the selection's colour (cam-col3),
  more than four colours (cam-col4), a colour that carries the kind of cut – "Auf Teile anwenden" (cam-col5), colours in the 3D picture (cam-col6). **Not verified:** how the colours look on a screen in the workshop (the
  contrasts are computed from the values; orange and pink may read reddish – DESIGN.md §7 keeps red for faults). Tests: `camGroups` (pure, hand-checked precedence), `camGroupsStore`, `camGroupsProject`, `camGroupsRunning`,
  `camGroupsFlip` (two-sided check, series), `camGroupsPanel`, `drawColors`, `theme`, `commands`, `e2e/colors.spec.ts` (desktop and tablet: depth in the program with a part keeping its own, a second cutter, the card, the rows
  measured, the table's pixels, undo, the project file, the light theme), `e2e/find.spec.ts`, a touch case in `e2e/ipad.spec.ts`.
  **How deep a part is cut – the words** (`lib/camDepth.ts`, pure; shown in the bar of the selection, see "The bar of the selection" below – stage 0 of the rebuild of the CAM panel built it in the row, stage 2 moved it into the bar and kept the words):
  the one stored value is still `CamItem.depth`; **the field is named by the kind of cut** – visible caption and accessible name "Frästiefe" (outside, inside, pocket), "Bohrtiefe" (drill), "Gravurtiefe" (on the line): "Frästiefe Kontur 3 (mm)",
  keys `cam.depthOf`/`depthDrillOf`/`depthEngraveOf`, `depthWord` – and under it **one line in words that says where the number comes from**, read from `effective()` and never worked out a second time (`depthInfo`: "Wie die Zeichnung: 6 mm",
  "Wie Farbe A: 8 mm", and for an own value what it goes over – "Eigener Wert · die Zeichnung hat 6 mm" / "… Farbe A hat 8 mm", the colour named only where it sets a depth for that kind of cut), the field `aria-describedby` that line (in the one-row top bar that sentence is `display: none` and stays the field's description, and the short word beside the field says it above the bar's tier of 848 px – "The bar of the selection" below). **The reset ("Zurücksetzen") is always in the block** (its word, or its icon where the bar is 1170 px wide or less – the name stays)
  and closed with its reason (`Button reason`, shown on a tap by the app's `ReasonLayer`) while the part has no depth of its own, so no state changes a height; **a part that is not cut keeps the block** (its sentence stands where the field would, the field is closed with that reason). **The block is one row of a fixed height in the top bar** (`cambar.css` – "The bar of the selection" below; the words in `--foreground`, never the muted colour – the one exception is the placeholder rule), so every kind and every state of the depth is as tall: `e2e/depth.spec.ts` and `e2e/bar.spec.ts` measure the bar and its controls.
  **The placeholder semantics of `NumberField` are kept on purpose**: an own depth is the value of the field; with none, `item.depth` stays `undefined` and the number in force is only the grey placeholder (written with up to two decimals, like the sentence – a quarter of a millimetre is "0,25") –
  focusing or leaving the field writes nothing, only typing does; when this was decided the number pad appended to the text of the field, so showing the inherited number as real text would have made typing 8 over a shown 6 give "68" – the pad now replaces on the first key (see "Touch" above), and the placeholder was kept all the same (not decided again). The reset and an emptied field are changes of one field in a row: one step of undo with the typing before them. **A part's own depth is held to 0.01 … 500 mm** (`bounded`/`clampDepth` in `withPatch`, the field's `max`: see "The bar of the selection" below).
  **The other things that are called a depth were renamed so that none is mistaken for it:** "Standard-Frästiefe (mm)" (the drawing's `depth`) and "Standard-Gravurtiefe (mm)" beside it – out of "Erweitert" –, "Zustellung je Durchgang (mm)" (the depth of one pass), the tab fields "Anzahl Stege", "Stegbreite (mm)", "Steghöhe (mm)" with the sentence that the tab height is the material that stays at the tab and no cutting depth,
  and the colour's fields "Frästiefe (mm) von Farbe A" / "Gravurtiefe (mm) von Farbe A". Quick search: `camDepth` (anchor `cam-depth`, on the box of the depth field in the bar – while a part is selected; chain `cam-depth` → `cam-default-depth` → `cam-props`: with nothing selected the search lands on the drawing's own depth in the tab Zeichnung, and at the end on the properties window) and `camDefaultDepth` (`cam-default-depth`), and the operator's own word "Bearbeitungstiefe" on those two, `camHow` and `camColors` in both languages
  (`test/commands.test.ts`). The e2e specs reach a part's kind and depth through `selectPart`/`partKind`/`partDepth` in `e2e/helpers.ts` (async; `selectPart` opens the parts window and taps the name of the part's row unless the bar already says "Bearbeitung Kontur n" – i.e. unless that part is the one selected alone – and expects that name then: **a part of an imported file is one group, the bar then names "der Auswahl" and the helper fails: such a test ungroups first**). Stage 0 measured every row 104 px taller (300/244/186/128 → 404/348/290/232 at tablet size) while the depth stood in the rows; stage 2 took the block out again.
  Tests: `camDepth` (pure, hand-checked sources), `camDepthPanel` (the bar's depth, the defaults, the colour card, the tabs' note), `theme` (the words are `--foreground`), `commands`, `e2e/depth.spec.ts`.

  **The bar of the selection – "Auswahlleiste"** (`components/CamBar.tsx`, pure `lib/camBar.ts` and `lib/camBarFields.ts`, store `setItems`, `styles/cambar.css`; stage 2 of the rebuild of
  the CAM panel, Merkliste cam-ux13; since Stage 3.2 the left part of the top bar – "CAM, Layout M" above): the two values that define how a part is cut – "Bearbeitung" (the kind select) and
  the depth (field, its word, the reset, where the number comes from) – of the part, or of ALL the parts, that are selected, with the part's size, cutter, a copy and the deletion beside them
  (`cam-bar-extras`). **It is on the picture, in the top row, in every state – no panel is scrolled to it, so the complaint "I scroll until the field to edit is in view again" has no scroll
  in it** (it was pinned in the panel's sticky head until Stage 3.2, as the second line of it or inside its one row by the panel's width; both forms and the sheet that belonged to them are
  gone). **ONE row of one target in every state** (`.cam-bar { height: var(--cam-bar-h) }` with `--cam-bar-h: var(--target)` – 44 px in the chrome – set in `cambar.css` and nowhere else:
  `test/theme.test.ts` reads the file for it, for "no other rule sets the bar's height", no opacity and no muted colour); the items have fixed widths, text is cut with an ellipsis and stands
  whole in its `title`. **One exception to "no muted colour", the number in force:** `.cam-bar-field [data-slot='input']::placeholder` and the size fields' take `--muted-foreground` at its
  full strength (4.5:1, held in `theme.test.ts`; the app-wide `Input` placeholder is that colour at 72 %: 3.65:1 light, 3.88:1 dark, computed, catalog `cam-ux28`) because in one row the
  sentence under the depth is `display: none` (`.cam-bar-who` and `.cam-bar-source` stay in the page: the field is `aria-describedby` them) and the placeholder is the place that says the
  number. What shows beside the field is the short word of where the number comes from (`.cam-bar-tag`: "Standard", "Farbe A", "eigener Wert", "verschieden", and in the two closed states
  "nicht gefräst" / "nur lesbar" – `tagOf`, `cam.bar.tag.*`) in the stack over the field, **above the bar's tier of 848 px; at or below it the stack gives way to the word "Tiefe" (en "Depth") before the
  field (the tiers above) and the state is said only by the field's title, its description and the reason on a tap; the tag stack stays hidden there, for want of room: with the word the row needs 715 of the 726 px at 820 (English 721), a stack of 120 px does not fit (lane F1)** (the tiers, "CAM, Layout M"). The word of the depth is cut short with an ellipsis where it
  is too long ("Fräs-/Gravurtiefe"), its unit "(mm)" never; the English single captions are "Cut depth", "Drill depth" and "Engrave depth" (the combined ones and the field names "Cutting depth …" are unchanged; "Cut depth" is no longer cut at 1280 and 1024); the placeholder "verschieden" in the 72 px field (64 px at the narrowest tier) is still cut to "versch" (catalog `cam-ux29`, not re-measured since the move).
  **Its width differs between its sentence states and its control states** (the room the row leaves it), so `e2e/bar.spec.ts` compares x, y and height of the bar across all states and the
  width among the control states only; the picture, the top row and the boxes of the controls are compared whole. Its states are `barState()` (`lib/camBar.ts`, `test/camBar.test.ts`):
  `empty` (nothing drawn: a sentence that says what the bar is for – "Noch nichts gezeichnet – hier steht, wie ein Teil gefräst wird.", `cam.bar.empty`; where the tools are is the strip's hint line, which the bar no longer repeats), `none` (nothing selected: "Standard der Zeichnung: Frästiefe 6 mm · Gravurtiefe 1 mm · T3 …",
  no controls), `holes` (only registration holes selected: they have no operation of their own – their depth is the flip settings' – a sentence, no controls), `parts` (the controls;
  `data-state`, `data-count`, `data-numbers`). The sentences are `.cam-bar-message` (`aria-live="polite"`). For `parts`: the kind – the common one, or "verschieden" (a closed option) –, with
  the glyph of the kind in front; the depth by `depthOf()`: `none` (every part is "Nicht fräsen": the field is closed with the reason, the reset too), `mixed` (**an engraving beside cuts:
  read-only "verschieden" with the reason – one number would mean two things; the reset still works**; where the engraving and the cuts are in ONE group – an imported file – the reason says the way out (`cam.bar.depthMixedGroup`: "Gruppierung aufheben", … → Eigenschaften → Teil,
  then the contours singly), the tag says "Gruppe aufheben" (`cam.bar.tag.mixedGroup`) instead of "nur lesbar" and the hint line says it too (`attention`): `grouped` on the `mixed` depth and `depthLockedByGroup` in `lib/camBar.ts`, decided per group – a group of cuts selected beside an
  engraving of its own is mixed all the same, but ungrouping would change nothing there, so it keeps the plain reason), `edit` (one word – "Frästiefe", "Bohrtiefe", "Gravurtiefe", for cuts and drills
  together "Fräs-/Bohrtiefe" – and the same number from the same place for all of them → the sentence of the S0 vocabulary; else "verschieden", sources "Die Teile haben verschiedene Werte" –
  except where all of them have the same depth of their OWN over different defaults (a colour on one part): then the field's text is that number, the sentence is "Eigener Wert bei allen
  Teilen: n mm" (`cam.bar.sourceOwnSame`) and the short word "eigener Wert", not "verschieden"; the field's text is the own depth only where all have the same own one). Cuts and drills share
  the drawing's depth, so they stay editable together; **only `on` beside the others is the hazard** (`mixesEngraving`). The caption counts what is edited: "Teil 3", "Gruppe aus 3 Konturen"
  (an import is one group: the bar edits all its contours – per contour: "Gruppierung aufheben" first), "3 Teile", "5 Konturen". **The accessible names:** one part – "Bearbeitung Kontur 3"
  and "Frästiefe Kontur 3 (mm)" (the number pad's title is the field's `aria-label`: `labelOf` in `NumpadLayer`; the pad does not cover the field – measured on the iPad project at 1180 × 820
  before Stage 3.2, not re-measured), several – "Bearbeitung der Auswahl", "Frästiefe der Auswahl (mm)"; the group is "Auswahlleiste". **Size and cutter** (`lib/camBarFields.ts`: `sizeOf`,
  `sizeChange`, `toolOf`, `selectedParts`; they do what the properties window's fields of the same name do): `sizeOf` gives, for ONE part with a rectangle, circle, slot or ellipse sketch,
  the sketch's own measures (B/H, Ø, L/B, Rx/Ry, written with `withMeasure` and `setSketch(id, sketch, field)`), for everything else – a text, a star, a gear, a spiral, a hole grid, an
  import, a group, several parts – the box's B and H through `cam.scale(k)`, which is uniform, so typing either moves the other (the title says "evenly"); parts selected together with
  registration holes: closed, with a reason. Names: "Breite|Höhe|Durchmesser|Länge|Radius X|Radius Y Kontur n (mm)" or "… der Auswahl (mm)" with the visible captions B, H, Ø, L, Rx, Ry.
  `toolOf`: only parts that are cut count; a cutter is open only if it fits every one of them or is the one they all have already; a probe is not offered; the choice is `setItems(ids, {
  toolId })` ("Werkzeug Kontur n" / "Werkzeug der Auswahl"; **a substring `getByLabel('Werkzeug')` with a part selected finds this select – it stays in the page at every width, only its box is `display: none` below 1170 px –, the part's own "Werkzeug von Teil n" in the properties window (where the tool list has a choice for it) and the drawing's tool field: `field()` matches a name whole**).
  The two buttons are named "Kopie anlegen" and "Auswahl löschen" – deliberately not "Duplizieren" and "Löschen", the words of the properties window's symbols, so a spec finds one of each
  (`fonts.spec`, `tabs.spec`, `ipad.spec` and `camArrangePanel` stay unambiguous).
  **`setItems(ids, patch)`** (store; `withPatch` is the one body `setItem` shares, so a set is what the same calls one after the other would make – `test/camBarStore.test.ts` compares the
  programs; `{ toolId }` is pinned there too): ONE `remember()` and ONE `update()` (job lock, `ahead`), registration holes skipped, a depth – or its reset – is not written to a part that is
  not cut, a depth NUMBER is refused for a set that mixes an engraving with cuts (the bar shows it read-only; the reset is no number and goes through), **a depth number is held to 0.01 …
  `MAX_DEPTH` (500 mm)** – in `withPatch`, so `setItem` and `setItems` alike (`bounded` → `clampDepth` → `clampColor('depth')`, the colours' `COLOR_LIMITS.depth`, which is the range a
  project file reads: a part deeper than that is refused by the file the app itself wrote, the code's own comment adds that a depth in the thousands took seconds to make a program of at
  every digit, not re-measured here) – a value in range is passed on as the same object, so programs are as they were; NaN and ±Infinity count as the reset, a number below 0.01 is clamped to
  0.01; read from the code and held by jsdom tests (`camBarStore`), not seen on a screen –, nothing remembered and nothing made anew where nothing would change (the check compares the number
  as it will be stored: 9999 over a stored 500 is no change); the undo field is `item:<id>:depth` for one part (the same step and field as `setItem`: typing then reset is one step) and
  `items:<ids>:<keys>` for a set (the digits of one number are one step, also where the first digit changes only some of the parts – the key names every part the patch is for, not the
  changed ones). The depth field is keyed by the selection (what is typed and rejected for one part must not stay in the field of the next); an emptied field resets (the placeholder is a
  string, as ever); **it has `max` 500** (`NumberField` takes an optional `max`: a number typed above it is taken as the max and the text shows it at once – so a second one beyond it in a
  row cannot leave the typed text in the field, and the pad's display follows – `test/numpadLayer.test.tsx`; only jsdom-tested). **The rows of the parts window**: the kind select and the
  depth block are not in them; a read-only line says "Außen · 6 mm tief" / "Linie gravieren · 1 mm tief" / "Nicht fräsen" (`rowSummary`, `.cam-summary`, a button that selects the part as the
  name does – a slot as tall as a target, one line cut short, so the row never changes its height with the kind or the depth); the row has the box, the name, the colour pill, the word
  "ausgeblendet" where the eye has hidden it, the order badge, the eye, the summary and the × that removes the part – nothing else, and no hold of the row's place: nothing above the list
  changes with a tick, a name, an eye or the summary (row 3 of 5 stayed within 0.1 px through each, measured on a private build with scroll anchoring off, as the comment in `CamRows.tsx`
  says).
  **What a change of kind does:** the kind is changed under a finger that is on the bar, which never moves; the part options in the properties window (the panel of a pocket's entry or a
  hole's peck, the tabs, the direction, the relief – `PartOptions`, `PathPanel`) come and go with it, below. **A tap on a row's name selects the part and the bar shows its kind and depth at
  once** – it was the measure that mattered while the bar lay in a scrolled panel (cam-ux11); the bar is where it is now. Not verified: a real iPad (Safari: the pad over the bar, the native
  select picker), English strings in the bar's widths, how the colours and the weights read in the workshop. Known limits: the word over the depth and the sentence under it are not on the
  screen in the one row (the short word is, above the narrow tier); the way back is an icon; the placeholder "verschieden" is cut to "versch" in the 72 px field (not re-measured since the move), and "Linie gravieren" is cut in the kind select at the wide tier (111 px of text in a 96 px area – lane F1's reading, who left it; catalog `cam-ux29`) –
  neither held by a test; a set of parts is edited as one – per contour of an
  import only after "Gruppierung aufheben". Tests: `camBarStore`, `camBar`, `camBarFields` (the size and cutter rules, hand-checked), `camBarPanel`, `camDepthPanel`, `cambarCss` (the tiers),
  `theme` (the bar's rules in `cambar.css`, the placeholder exception), `commands`, `reason`/`reasonDisabledAt` (the reason of a closed control), `camTabsPanel`, `camFontsPanel` (the pinned
  height of the properties window's tabs; helper `test/stickyHead.ts` makes the head sticky or static in jsdom, which has no style sheet; `camBarPanel`/`camDepthPanel` use
  `test/rowControls.ts`, which finds the kind select or depth field a row must no longer have), `e2e/bar.spec.ts`, `e2e/depth.spec.ts`, `e2e/camchrome.spec.ts` (the tiers), touch cases in
  `e2e/ipad.spec.ts` (the closed button and field on a finger at 1180 × 820).
  **The two complaints as one measured flow** (stage 4 of the panel rebuild, re-measured for Layout M; catalog `cam-ux17`, what stays open `cam-ux18` and the entries of the Merkliste group
  "Umbau des CAM-Panels: nicht gebaut"): the operator wrote that tapping a drawn element meant scrolling the panel until the field to edit it was in view again, and that it was not clear
  which input defines the depth. What answers them now: the words of the depth (`lib/camDepth.ts`), **the bar of the selection and the size fields, which are always in the top row** – before
  Stage 3.2 the card that came into view after a tap on the table and then the bar pinned in the panel's head –, `setItems`, and the number pad that replaces (`pressKey(…, selected)`).
  `e2e/camflow.spec.ts` measures the first complaint as a flow, the way `e2e/usability.spec.ts` measures the known job – **what carries the weight is the reach check, not the counter of
  scroll gestures (which is zero by construction, see below)**: a `Hand` taps (a mouse click at a point – no scroll comes with it) only at the middle of a control it measured as in reach
  just before (`inReach`: inside the box that holds it – the top row, or the body of a window – _and_ a touch at its middle reaches it) and fails with the control's box otherwise –
  `locator.click()`, `fill()` and a bare `selectOption()` scroll for the test, which is exactly what would hide the complaint; the program is read with `drawnProgram`, which is no tap of the
  hand; the window's `scrollTop` is read once it has settled and must be the same at the end; a window-level listener counts wheel turns and finger drags (a test of its own shows that one
  wheel turn reads 1) – **it reads 0 for this `Hand` by construction**: a mouse click, a key press and a selection make neither event, and the touch case sends a touchstart and a touchend
  and nothing between, so "0 scroll gestures" says that the flow needs none because nothing in it scrolls and every target was in reach just before its tap, not that a counter watched a
  gesture and found none; **digits typed into a field are not counted as keys** (`page.keyboard.type`: "1 key" is the Ctrl+A; on the iPad's pad each digit is a tap).
  **What is asserted** (three parts: two plates and a circle; tablet and desktop, the same file): a tap on a plate ON THE TABLE, with no window open and with the parts window open beside it
  – the bar's kind and depth (full targets) and the size fields are in reach in the top row at once, "Bearbeitung · Teil 1", "Außen", "Wie die Zeichnung: 6 mm"; a tap in the depth and a 9
  typed (the source says "Eigener Wert · die Zeichnung hat 6 mm", the program's deepest Z is −9 where it was −6 and the other parts' −6 is still in it); "…" and the width in the properties
  window with 55 typed over the 40 (the part's box is 55 wide):
  **4 taps, 1 key, 0 scroll gestures**; and the same width typed in the bar's own field: **2 taps, 1 key, no window opened**. **A part picked from the list** (the parts window, rows 3, 2 and
  1 in turn): the bar names the part at once, the kind and the number of its depth are the ones the row says in words, the row stays within 0.5 px under the finger, and every row is in reach
  with no scroll of the list (the rows are lean – before Stage 3.2 a row was 240–300 px tall and the test had to walk the list);
  **the states that say "no"** with the bar in reach: several parts that differ ("verschieden" for kind and depth, one number typed is the depth of all, one step of undo), an engraving
  beside cuts (the depth read-only, the reason shown on a tap of the closed field, the reset still works), "Nicht fräsen" (no depth, the reason shown the same way, the program's smallest X
  goes from below 0 to above 40 – part A is gone – and back with the kind).
  **How the reason is shown, and how it is measured:** a closed field puts `data-reason` on a wrapper (`NumberField`; the input itself has `pointer-events: none`, and a sentence that already
  describes it is its description, not said twice), a closed button carries `data-reason`, and the app's `ReasonLayer` shows it as a hint of its own (`data-testid="reason-hint"`) on a tap –
  at a place below the status bar (`reasonPlace`, `page.top`: never over PAUSE or NOT-HALT). The hint is in the page ONLY while it is shown, so the specs ask `reasonHint(page)`
  (`toHaveCount(0)` before the tap; `expectReadableHint` after it: the words, not cut, wholly inside the window, covering neither PAUSE nor NOT-HALT; `e2e/helpers.ts`; `inReach` counts the
  wrapper of a closed field as the control's own place). A disabled `Button` or `HoldButton` outside a `Reason` has `pointer-events: none` and the hit test skips it, so `ReasonLayer` also
  looks at the disabled controls whose box holds the point (`disabledAt` in `lib/reason.ts` – only where the tap went to an ancestor of the control, under no sibling laid over it, inside
  every clipping ancestor; `test/reasonDisabledAt.test.ts` with laid boxes, jsdom has no layout). **Measured by touch** (`e2e/ipad.spec.ts`, "a closed button or field says why on a finger",
  1180 × 820; real touches through CDP): undo with nothing drawn, the bar's reset, the closed depth of "Nicht fräsen", the long reason of an engraving beside cuts – the hint shows, whole,
  not over PAUSE or NOT-HALT, and **no number pad opens on a closed field**.
  **Not measured:** a `HoldButton` (no case taps one – it has `data-reason` and shares the code path, read not run), Safari / a real iPad (Chromium touch emulation only; catalog `cam-ux18`).
  **The flow by touch** is the case "the drawing by finger" of `e2e/ipad.spec.ts` (1180 × 820, the app's own pad: a second touch of the depth replaces the number – 5, not 85 – and a touch of
  the width does too). Checked by hand on the builds of Stages 2 and 4 and not kept in a file: with `setItems` writing no depth seven of the eight flow cases that were run failed – all but
  "Nicht fräsen", which types no depth; with the pad's `pressKey` always called with `selected` false the touch case failed at "85" for "5". **Not measured, said so:** a real iPad (Safari's
  native picker, no scroll anchoring of its own), English strings in these widths, what an operator makes of it at the bench.
  **Selecting several, aligning, distributing, grouping** (`lib/camSelect.ts`, `lib/camArrange.ts`, `store/cam.ts`, `CamArrange.tsx`, the rows
  in `cam/CamRows.tsx`): `Selection` is `null` · a group number · `'all'` · `readonly number[]` (two or more groups, in the order of the list;
  `normalise`: none is null, one is the number – so every reader of a single group, `typeof selected === 'number'`, keeps its meaning).
  `isSelected` is the one test "is this thing selected"; `toggleGroup` (**a registration hole is never one of several: touching it selects it
  alone; `'all'` becomes the list of the part groups before one is taken out**), `invertGroups` (parts only), `unitsSelected` and `pruneSelection`
  (what `update` uses to drop groups that are gone – the one place) are pure. **Input needs no switch and no modifier key** (a computer may take one – "Shift/Ctrl + tap" below): the screen modes "Mehrfachauswahl" (`useCam.multi`, a chip) and
  "Rahmen aufziehen" (`useCam.marquee`, a chip) are **gone** – Stage 2 "Gesten" of the CAM rebuild, decisions 1 and 10 of `docs/cam-umbau-entscheidungen.md`; what a press does is
  "What a press takes" below – and with them `setMulti`, `setMarquee`, `frameOn` and the hint texts of both modes. A **tap** selects the part under it (also the shape it is inside of:
  `tapDrawing` → `pick`), a tap beside everything lets go; **a press selects nothing** (tap first, then drag). A row of the parts window has a checkbox
  (`cam-pick`, its label is a 44 px target; `toggleSelect` – of the part's GROUP); the row's name picks that group alone (`select(group)`; **a group of several parts has ONE row since Stage 3.3, `GroupRow`, whose box, name and summary do the same for the whole group**, and the parts inside it, once unfolded, act on the group too – "Teile" above);
  "Alles auswählen" (`selectAll`, Ctrl/Cmd+A) and "Auswahl umkehren" (`invertSelection`) are symbol buttons of the properties window's tab Teil. **On touch there is no tap-to-add any more:** besides a frame, the checkboxes
  of the parts window, "Alles auswählen" and "Auswahl umkehren" are the ways to a selection of several parts – and the only way to ADD a single part to one; nothing new was built for it
  (a way on the table by finger is the catalog's `cam-sel16`: ask the operator whether he wants one). **Not built, on purpose**
  (in `docs/merkliste.katalog.mjs` as `cam-sel10`…`cam-sel12`): keys for group and align, aligning to the stock or the table. (Shift/Ctrl + tap, the
  frame and the eye are built – the next paragraphs.) **The unit of arranging is a group, rigid**: `unitsOf(items)` (registration holes
  left out) gives group + the box of all its parts (`itemsBounds`: a circle by its true radius, a turned part by its turned outline).
  `alignDeltas(units, edge)` moves every unit to the box of the whole selection (left, centre, right, top, middle, bottom; y up, so top is the
  larger y; the unit furthest out stays; fewer than two units: nothing); `distributeDeltas(units, axis, mode)` needs three, orders by the
  middle of the boxes (a tie keeps the list's order), keeps the two outermost where they are and gives equal **gaps** (boxes that overlap
  more than they are wide get an equal negative gap) or equal **centre** distances; both return `Map<group, {dx, dy}>` in the order of the units
  given, a shift under `MOVES` (10⁻⁹ mm: float noise) moves nothing. Store actions, each **one `remember()` and one `update()`** (so the job lock, `ahead` and
  the holes follow): `arrangeBy(shifts)` – no field, so two aligns in a row are two steps, `update` not `moved` (holes are never touched by it:
  with `autoHoles` they are proposed anew for the moved parts, put by hand they stay) and nothing remembered when nothing moves –, `align`,
  `distribute`, `group` (two or more units: the parts of the selected groups get **one new id from `nextId++`**, the list keeps its order, so the
  program is the same one and `ahead` stays as it was), `ungroup` (every part of the selected groups gets a group of its own, all of them
  selected; nothing when no selected group has several parts – this is what makes the single contours of an import, and the single pieces of a raster, pickable). Copies:
  `duplicate` and `paste` select the groups of the copies (`'all'` stays); `array` – the raster, below – leaves NOTHING selected (decision 2 of `docs/cam-umbau-entscheidungen.md`: not the original,
  not the whole result; unchanged in Stage 3.3) and returns false, with no step of undo, where its plan is refused. **A raster is ONE rigid group** (Stage 3.3, **the operator's decision of 2.12.2026**: "Ja, Raster starre Gruppe. Leg los"): `array` gives the original parts and every copy ONE new group id (`nextId++`, in `array` – `copies(offsets, taken, oneGroup)`), where it gave each copy a group of its own
  ("one new group per copy and group"). It is moved, turned, scaled, aligned, nested and copied as one thing; it is one row in the parts window and one target for snapping and gaps; a tap, a frame or a tick on one piece takes the whole group; "Gruppierung aufheben" is the way to single pieces. **The list order is as before** (the originals where they were, the copies appended) and a group number is no part of what is cut,
  so the program is the one the per-copy groups gave (`camArray`: the program text equals the one made with the old grouping built by hand; the review's independent oracle – four raster scenes, the sha-256 of the programs equal in worktrees of 1232ec7 and HEAD); `ahead` stays as it was. Several groups selected → all pieces of all of them end in the one group, their old ids vanish and undo brings them back; hidden parts keep `hidden`; registration holes are
  neither copied nor regrouped; one step of undo. `duplicate`, `paste` and the series keep their own mapping (one new group per original group). In `CamArrange` (the properties window's tab Teil; the checkbox is the parts window's): all/invert, "Gruppieren"/"Gruppierung aufheben" as symbol buttons of the edit grid (**the two are there only where one of them can
  act** – two units or more, or a group of several contours; a single plain part has none – and a `Reason` says why the other is disabled) and the fold
  "Ausrichten und verteilen" (`data-find="cam-align"`, shown from two units; open until it is folded once and then as it was left, `useUi.depth.camAlign`)
  with six align buttons and four distribute buttons (disabled with a reason below three). **The header counts what the buttons count**: units, a group
  is one ("2 Teile"), and where a group holds several contours says so ("2 Teile, 3 Konturen", "Gruppe aus 3 Konturen") – never contours as "Teile";
  registration holes are no part: "everything" of a two-sided drawing counts its parts only, one part with its holes is named as that part, and nothing
  but holes counts them.
  **A row of the parts window is not held under the finger any more.** Until Stage 3.2 a tick, a name, the eye or "Stege einstellen" changed the cards above the list, and `ItemRow` read its place before the toggle and moved `.panel-body.scrollTop` by the difference after the commit (`hold()`, a layout effect; Safari has no scroll anchoring and Chrome's held it only by chance). The list is a window of its own now and nothing above it changes with a tap – the row's place was measured on a private build with scroll anchoring off, row 3 of 5 within 0.1 px through a tick, a name, an eye and the summary –, so the hold and its effect are deleted; `useKeepPlace` of the properties window stays (below). A name tapped in the list is measured in `e2e/camflow.spec.ts` (the row stays within 0.5 px under the finger, the bar names the part and says its kind and depth). **`ItemRow` is `memo`'d with `sameRow`** (`cam/CamRows.tsx`, re-exported from `CamCard.tsx`): a part that the row names by its sketch or its words and that is only moved, turned or mirrored
  does not draw its row again (every other key of the item is compared as it stands; a mirrored placement and a part named by its contours – an import – always draw again). The row subscribes to
  primitives only (`cutOrder[id]?.n`, not the place object, which is new with every program). Measured at 200 slots in headless Chromium (software raster): a tap on a row 96–109 → 14–17 ms,
  a drag with everything selected 96–116 → 19–20 ms a step; `test/camRow` and `test/camRowRender` (the rows drawn for every sketch type × kind × motion: equal markup wherever `sameRow` says "same",
  102 comparisons). **Quick search** entries `camFrame`, `camSelectAll`, `camInvert`, `camAlign`,
  `camDistribute`, `camGroup`, `camUngroup` each carry a chain ending in `cam-frame` and `cam-draw` – the hint line and the column, which are there with nothing drawn (`cam-select-all`
  and `cam-invert` are the buttons themselves; `test/camArrangePanel.test.tsx` and `e2e/find.spec.ts` follow the chain in an empty drawing,
  with one part and with several). **Project file: no change** – the group is a whole number per thing and `openProject` raises the counter above the file's
  (`test/camArrangeProject.test.ts`). Tests: `camSelect`, `camArrange` (hand-checked boxes), `camArrangeStore` (steps, two-sided holes),
  `camArrangeRunning` (a job under way), `camArrangePanel` (the buttons, the header, the folded panel, the search chains), `camGrids` (every symbol button keeps its name and its action), `e2e/arrange.spec.ts` (ticking rows of the parts window; the Shift/Ctrl taps; a plain tap on an already selected part – inside it and on its line – keeps the set), one touch case in `e2e/ipad.spec.ts`.
  **The card of the selection** (stage 1 of the panel rebuild, catalog `cam-ux11`/`cam-ux12`: compacted, and brought into view after a tap on the table by a reveal machinery with seven rules, R1–R7) **is the properties window's tab Teil since Stage 3.2** – `CamArrange` laid out as rows, "CAM, Layout M" above – **and the reveal machinery is deleted** (what went is listed in "CAM, Layout M" above): the bar of the selection is always on the picture and the window is opened with "…", so nothing scrolls a panel to a card after a gesture on the table.
  **What the finger does inside the window keeps its place:** `useKeepPlace` in `CamArrange` (the buttons "Duplizieren", "Alles auswählen", "Auswahl umkehren", "Gruppieren", "Gruppierung aufheben": what they do changes what stands above them – a text's block goes when everything is selected – so the button's place is read before and the window follows by the difference, assigned to `scrollTop` and never smooth; lane I1 kept it because it could not show it dead; `e2e/camwindow.spec.ts` measures it in the window since the fix pass: the button stays within 0.5 px under the click, and the case is no empty one – the content above it moves by more than 20 px each way).
  **Shift/Ctrl + tap** (`lib/gesture.ts`: `Modifiers { shift, ctrl }`, `additive(modifiers)`; `usePanZoom`): a computer takes a part in or out of the selection
  with Shift, or Ctrl/Cmd, held on a tap (and adds a frame with it). **The gesture layer passes the keys to the host – nothing changes where
  none is held:** `PanZoomHost.tap(p, kind, modifiers?)` (the keys as the finger *lifted*, `PanZoom.up(…, modifiers)`) and `StageViewHost.grab(p, kind,
  modifiers?)` (as it *came down*) get a third argument **only when Shift, Ctrl or Cmd is down** (a host or a test written without it is called with two
  arguments as ever; `test/gesture.test.ts`, `test/viewGrab.test.tsx` hold that); Ctrl on the mouse *wheel* (a trackpad pinch) stays what it was.
  **One code path:** `additive(modifiers)` is read in three places only – `tapDrawing` (the one place for what a tap does: tabs by hand, `cam.pick`, a tap beside lets go – kept by `more`), `pressTakes` (a frame that adds: `frame-add`) and the tap
  of a grab on a selected part (`toggleSelect`: Shift/Ctrl takes that group out) – and `pick(point, tolerance, inside, additive)` reads nothing else: there is no switch to combine with (the old `multi || additive` is gone; no
  key flips a mode, its hint would show). Shift + tap on an unselected part is a frame grab that never moved → `tapDrawing` → `pick(additive)`; Shift + tap on a selected part is the 'move' grab's tap → `toggleSelect` of
  that group (not `tapDrawing`: its nearest-line pick could take an overlapping unselected neighbour; only where just the frame of a small selected part was hit – `look.hit` is null – it falls back to `cam.pick(…, additive)`). A handle of the selected part is still taken first.
  The key sheet lists it (`lib/shortcuts.ts`: rows `camTapAdd`, `camBandAdd` with caps `tap`/`drag`, **`pointer: true` = no key event** – `keys: []`, so no clash
  with a key; `jogWheel` is such a row too – `test/shortcuts.test.ts` pins the seven pointer rows in order: viewMiddle, viewWheel, camFrame, camTapAdd, camBandAdd, camSnapOff, jogWheel).
  **What a press takes – `pressTakes`** (`lib/camPress.ts`, pure; Stage 2 "Gesten" of the CAM rebuild, decisions 1 and 10 of `docs/cam-umbau-entscheidungen.md`; the chips "Mehrfach" and "Rahmen" and `frameOn` are gone).
  **`TableView.grab` and the pointer's shape over the table ask this one function** (`lookAt` collects the facts – measuring, tabs by hand, the hand, a handle, a selected part, the device setting, the keys held – and
  `pressTakes` answers `point` · `tab` · `handle` · `move` · `frame` · `frame-add` · `view`; `pressCursor` turns the same answer into the shape of the mouse pointer), so what the pointer promises is what the press does.
  **In this order, on the table of the drawing workspace:** (1) "Messen": a point of the measurement, else the view (a tap sets a point) · (2) putting tabs by hand: a tab, else on the part's own line the view (a tap puts a
  tab) · (3) **"Hand"** (`useCam.hand`): the view, anywhere – handles and parts are not taken, a tap still selects · (4) a handle of the selected part (corners, sides, the dot for turning) · (5) **a SELECTED part**: its line
  within `GRAB_PX`, looked for among the selected parts ONLY (`selectedHit` – a nearer line of a part that is not selected does not turn a move into a frame), a text by its box, a small selected part anywhere in its frame:
  it takes hold and a drag moves ALL that is selected (`cam.drag()`; snapping, guides and gaps as before); lifted on the spot it is a tap – plain: the selection stays (also a plain tap inside a selected part's shape: `pick` leaves what is selected, so several selected stay several; a tap on an UNselected part selects it alone), Shift/Ctrl: that group is taken out · (6) **everything else** –
  empty table, inside a closed shape, the line of a part that is NOT selected: **a frame** – Shift/Ctrl held: it adds (`frame-add`); otherwise by the device setting `useUi.oneFinger` – `'frame'` (the default, every device) a frame
  that replaces the selection, `'view'` the view (Shift/Ctrl + drag still draws an adding frame). **A press selects nothing** – tap first, then drag: `grab` no longer calls `cam.pick`. **No frame** in the series flow (it takes the chrome away,
  where the selection's numbers are; a drag on empty table moves the view there – `e2e/series.spec.ts` holds it, by mouse –, and a Hand switch left on has no effect there: `lookAt` passes `hand: cam.hand && !seriesOpen`; the button "Serie: auf Rohlinge verteilen" lets go of the selection before it enters the flow, so it starts with nothing selected and handles and a selected part are taken as before), **with nothing drawn**,
  **while measuring** and **while putting tabs by hand**. "Messen" and the hand end each other (`setMeasure(true)` turns `hand` and `placing` off, `setHand(true)` and `setPlacing(id)` turn `measure` off); tabs by hand and the hand can both be on –
  a tab is taken, elsewhere the hand moves the view; **with the hand on, Shift/Ctrl does not draw a frame – the hand wins**. **The middle mouse button, two fingers, the wheel, a trackpad pinch, a double tap and "Einpassen" move
  the view as ever, before any of this** (the gesture layer, "Touch" above); Space is PAUSE and no pan key. **Pointer shapes (mouse only):** crosshair where a frame would start (also with Shift held), `move` only over a
  SELECTED part's line (an unselected part's line no longer says move), the handle's own cursor over a handle, `grab` with the hand on and `grabbing` while a hand drag or a middle-button drag is held, crosshair while measuring,
  the pointer's own shape where the finger draws no frame (series flow, setting 'view', tabs by hand). **What went with the old rule:** the press on a part's line that selected AND moved in one go, and one finger or the mouse
  panning on empty table or inside a shape (the hand, two fingers, the wheel, the middle button, the buttons of the view and the setting 'view' do). Tests: `camPress` (the table of precedence, `pressCursor`, `selectedHit` –
  selected wins over a nearer unselected line, hidden never, a text by its box –, `frameGrab` on the real store), `viewGrab`, `camPickAdditive`, `camSnapStore` (hand and measure end each other, hand off at close).
  **Not verified:** touch was run as Chromium's touch emulation through CDP (a frame by finger, a second finger before and after the frame moved, a move of a selected part, a tap, the setting 'view') and the
  mouse with real Playwright mouse events – never a real iPad, Safari, a GPU or Windows. **History of Stage 2, not the gate of the tree now:** the specs that drove the chips or pressed a part's line to select and move it in one go were rewritten for these gestures, and the full `pnpm e2e --trace off` of that tree ran 878 passed, 0 failed, 8 skipped by their own project conditions, 886 tests in 1.1 h – Chromium on a software raster, nothing of it on a real iPad, Safari or a GPU.
  `e2e/frame.spec.ts` was never run against the old gestures (flipping one expected value per case turned 8 cases red – the assertions are evaluated; what discriminates are the in-test controls: the same drag with the left button, the hand off, the part selected or Shift does the other thing) and covers neither the heavy outline (over 8000 points), nor any size but 1138 × 712 and 1280 × 720, nor the series flow; no touch case exists for the series flow, and the Hand by touch is one case of `e2e/viewcluster.spec.ts` (tablet project). Most new assertions of Stage 2 were each checked red on a throwaway copy of the spec by hand; read but not mutated: a plain tap on a selected part keeps the set, the pinch before a frame has moved, the pan bounds of the setting case, a frame over nothing letting go, the series assertions beyond the in-test control.
  **The frame** (the painter's `drawingMarquee`, the selection colour, plain `--stage-*` colours; `frameGrab` in `lib/camPress.ts`; no switch, no chip): a drag from empty table, from inside a shape or from the line of a part that is
  not selected draws a dashed frame and **on release** `selectRect(rect, add)` selects the groups of the visible parts whose *own* box the frame touches (`itemsInRect`/`groupsInRect` in `lib/camSelect.ts`, hand-checked: an edge
  counts, a circle by its true radius, a turned part by its turned outline, registration holes and hidden parts never, a group by a part of it the frame meets – not by its union box; mode `inside` is there for a frame that must
  hold a part whole, the app uses `touch`; the box of a part's contours is kept per contours list in a WeakMap). It **replaces** the selection or – Shift/Ctrl held as the frame is started – **adds** (`addGroups`: list order); a
  frame that touches nothing lets go of the selection, an added one changes nothing; a press that never moved and was held less than `TAP_MS` is a tap (`ViewGrab.tap` → `tapDrawing`: it selects the part under it or lets go). Gesture: the grab yields (a second
  finger lets go of it; if the frame had not moved yet the two fingers pinch the view, after it moved the frame is only dropped and nothing is selected), `ViewGrab.end(lifted?)` is told `true` only for a finger that was lifted – a
  second finger, a lost touch (`pointercancel`) and leaving the app end the frame without selecting – and `ViewGrab.move(p, finger?)` gets where the finger really is, so the corner of the frame is under the finger – mapped with the viewport as it is NOW (`viewportRef.current`), not the one captured at the press, so a wheel zoom while the frame is held keeps the corner under the pointer. Tests:
  `camHidden` (rectangles), `camHiddenStore` (`selectRect`), `camPress` (`frameGrab`: the corner under the finger, lifted selects, adds, touches nothing, dropped selects nothing, a tap when unmoved, hidden parts and registration
  holes never taken), `e2e/select.spec.ts` and `e2e/frame.spec.ts` (mouse) and `e2e/ipad.spec.ts` (real touch: one finger, a second finger before and after the frame moved, a lost touch, a pinch).
  **The frame shows its hits (catalog `cam-sel15`)**: while a frame is drawn the table shows what it would take. `rectSelection(selected, items, rect, add)` (`lib/camSelect.ts`) is the ONE function – the store's `selectRect` sets its
  `selection`, `frameGrab` shows its `found` – so the shown hits and the selection on release are the same set by construction (`camPress`: 4 selections × 2 modes × 169 frames with a hidden part among the parts; registration holes are NOT in the sweep – one frame of their own has them there, in the pure `rectSelection` test and in `e2e/frame.spec.ts` "a frame never shows a hidden part or a registration hole – and never selects one"; the sweep compares both the shown hits and the selection with `rectSelection`, the same function on both sides, so it pins the plumbing and is no independent oracle).
  Painter: `drawingMarqueeHits` – one `Path2D` from `render/hits.ts` `hitsOutline` (each part's outline made once per contours list, put together with `addPath`) stroked solid 2.5 px in the selection colour over the frame's wash in
  `drawTable`; the count ("Kein Teil", "1 Teil", "n Teile" – groups, like the card's header; `cam.live.hits*`) is a tag centred on the frame's upper side with its lower edge 7 px above it (`drawFrameCount`, `tag`: 22 px high, the text's width plus 12): clear of a finger on a corner only for a frame wider than the tag (about 62–88 px, computed from the 14 px mono face, not measured on a screen) – on a narrower frame, or where the picture's edge clamps it, it spans the upper corners; it is painted on the canvas only, so `e2e/frame.spec.ts` reads its words by spying on `fillText` and neither its place nor the pixels of the outline are measured. Attributes:
  `data-drawing-marquee` (the frame), `data-drawing-marquee-hits` (JSON of the group numbers the frame touches – with Shift the selection on release is those plus what was selected before –, `[]` while it touches nothing), `data-drawing-marquee-outline` (`'1'` once the outline is painted). **Count and groups are live always; the
  outline is painted live only up to `HITS_LIVE_POINTS` = 8000 points of the parts the frame touches (about 150 slots of 52 points), beyond that once the frame has rested `HITS_REST_MS` = 80 ms** (the hits are made anew only where the set of groups or the list of parts differs from the one before – the cache is keyed by the groups AND the identity of `project.items` – so an undo or a delete under a held frame makes outline and count anew at the next move of the frame – only `move` and `end` of the grab show it, so without a further move the old set stays shown until the lift, whose selection is made from the drawing as it is then; catalog `cam-sel17`). **The hit of a group is the outline of the WHOLE group, hidden members included**, like the selection's (a frame over a group of hidden and visible parts shows all of it –
  read in the code, not looked at on a screen; catalog `cam-sel18`). **Measured** (headless Chromium, software raster, no GPU, 1138 × 712 at DPR 2.25, files of slots with 52 points made with the store's `array`, a frame swept from
  the top left to the bottom right in 90 paced steps, one run per row; DPR 1 not measured), before = the stage-1 build with the "Rahmen" chip on and no hits: 200 parts – handler per move 0.2 → 0.3 ms median (p95 0.3 → 0.6), paint 7.0 → 7.6 ms
  (p95 7.8 → 13.0), 60.0 → 60.0 fps; 600 parts – handler 0.1 → 0.3 ms (p95 0.2 → 0.6), paint 7.2 → 7.9 ms (p95 8.4 → 11.1; one 41 ms paint when the outline of all 600 appears at rest), 60.0 → 60.0 fps – **but that sweep mostly had no outline live:** a review's probe on the private build from before the fix pass (one run, software raster, not re-measured since) counted per 90 steps 11 with the outline live at 600 parts (13–144 hits, paint median 8.4 ms, max 11.2) against 43 with hits and no outline (160–600 hits, median 5.4 ms) and 36 with no hit, and 58 live at 200 parts (2–153 hits, median 6.2, max 11.8) against 18 without; **once a heavy set's outline has appeared at rest it stays while the set is unchanged, and every further move of the frame strokes all of it again** – the rest rule only gates its first appearance (`now.path`, `showMarquee`): 40 one-pixel moves with the same set after the rest cost, at 600 hits, a paint median of 35.4 ms (max 39.8; 25.0 fps) against 5.1 before the rest, at 200 hits 16.4 ms (max 23.7; 48.4 fps) against 5.4; nothing drops the outline at the next move or caches it as a bitmap, and a GPU or an iPad was not measured. The first build – every outline live,
  no caches – cost at 600 parts a handler p95 of 15 ms and a paint rising from 8 to 40 ms (33 fps; about 5.3 ms of paint per 100 slots of outline stroked, a build with the box and path caches only: paint p95 41.6 ms, 38 fps): that is why the caches and
  the rest rule exist (the rest rule bounds the first appearance of the outline, not the cost after it). A pointer-up that selects every part costs 120–180 ms at 200 parts and 350–520 ms at 600 (the React work of selecting everything; 135 / 359 ms on the old build). **Not verified:** a real GPU or an iPad (the 8000 points
  are a number from that one software-raster run; a GPU may afford more or less), DPR 1, the pointer's shape over a part at 600 selected parts (not timed). Tests: `drawMarquee` (the frame, the hits stroked solid in the selection colour,
  the count tag above the frame and kept in the picture), `hitsOutline` (made once per contours list, a moved part anew), `camPress`.
  **The view cluster – "Ansichtsknöpfe"** (`components/ViewCluster.tsx`, `lib/viewControl.ts`, `.view-cluster*` in `stage.css`; Stage 2 "Gesten" of the CAM rebuild, catalog `cam-view1`): four icon-only buttons over the table in the
  drawing workspace – **Hand · Vergrößern · Verkleinern · Einpassen** (Lucide `Hand`/`Plus`/`Minus` and the app's `fit` icon; `role="group"` "Ansicht des Tisches", `data-no-gesture`, `Button size="icon"` = `--target`, never a literal;
  `aria-label` and `title` each, no visible word – the first built use of the exception to DESIGN.md §7 "icons always with a label", which the operator has **not confirmed**, said there; **the four are `SymbolButton`s since the fix pass: the name is the `aria-label`, the `title` and what a long press shows beside the button (the review found them with a hover title only, which an iPad never shows); the Hand's `title` is its longer sentence `stage.view.handHint`, which is hover only and still deviates from DESIGN.md §8 "Keine Information nur per Hover"; catalog `cam-view4`; no iPad was tried**). `CamStage` renders it after `TableView` inside
  `.stage-canvas` (the phone's monitor never shows it), **and the CAM has no stage head, so the cluster's "Einpassen" is the ONE button of that name there – the other places keep the head's own**; the cluster's carries `data-find="fit"`, so the search's view
  action `fit` (`VIEW.fit` = `setFollow(false)` + `useJob.requestFit`) and the key E work unchanged. + and − call `viewControl()?.zoomBy(ZOOM_STEP = 1.5)` / `zoomBy(1 / 1.5)`; Einpassen ends "Folgen" and calls `viewControl()?.fit()`;
  **Hand** is the switch `useCam.hand` (`aria-pressed`, `data-pressed`, a 2 px rim in `--primary` AND a filled hand icon – not colour alone; the 2 px border does not change the box). **`viewControl()` is a plain getter that `TableView` fills in an
  effect AFTER the cluster has mounted** (`provideViewControl({ zoomBy, fit })` while the drawing workspace is open – the CAM place, not only with parts drawn), so `lib/viewControl.ts` also has `subscribeViewControl` (provide and take-back notify)
  and the cluster reads it through `useSyncExternalStore` (a mutation that reads it without the subscription failed 2 of the 8 jsdom cases). Without a control +, − and Einpassen are closed with the reason `stage.view.noTable` (`Button reason`,
  shown by `ReasonLayer` on a tap – not the `Reason` wrapper, whose bubble `.stage-canvas { overflow: hidden }` would cut off); Hand is closed with `stage.view.handSeries` and shown unpressed while the series flow is open (one finger moves
  the view there anyway; a Hand switch left on has no effect there, `lookAt` passes `hand: cam.hand && !seriesOpen`), the other three are not closed in the series flow (`e2e/series.spec.ts` runs them there by mouse: + and − move the scale by × 1.5 and back, Einpassen fits the picture of the flow – on a wide screen not the view the flow opens on; the factor and the Einpassen checks were read, not mutated; by touch not tried). **`zoomBy(f)`** zooms about the middle of the view with the layer's glide, within `limits()`, from `PanZoom.gliding` when a glide runs (two quick presses = × 2.25, measured),
  marks `userMoved` and `previewTaken` like a gesture (a zoom by button stays when the program is made anew – measured with two presses and an arrow-key nudge); **`fit()`** is `useJob.requestFit()` and turns "Folgen" off (`onPan()` while
  following – seen in the code, the follow case was not run in a browser). **Where it lies:** `.view-cluster-host` is an absolute, `pointer-events: none` overlay of `.stage-canvas` that is its own size container (`container: view-cluster / size`; the cluster is a sibling of `.table-view`, so a touch on a button never reaches the gesture layer), `.view-cluster` is a column in the top right corner (clear of the legend, whose right edge stays `--target` + 1.5rem from the picture's – `.legend[data-cluster]`, "The legend of the table" below; it was 172 px before Stage 3.1) and **a row in the bottom
  right corner where the picture is 264 px high or less** (`@container view-cluster (max-height: 264px)`; 264 = 4 × 3.5rem + 3 × 0.5rem + 2 × 0.5rem – a container condition cannot read `var(--target)`, so the number is the column at the
  LARGEST token, and `test/viewClusterCss.test.ts` reads `theme.css` and fails when a `--target` grows past it; the layout rebuild's 44/48 px tokens only make it conservative). **Where it lies now** is pinned by `e2e/viewcluster.spec.ts` and `e2e/camchrome.spec.ts`: a column in the top right corner of the picture at 1280 × 720, 1138 × 712 and 820 × 1180, a row in the bottom right corner where the picture is 264 px high or less (measured with a window of 1138 × 500; the 800 × 600 sheet cases are void since decision 11), every button at least 44 px (`TARGET_MIN`), whole inside `.stage-canvas`, 8 px apart, clear of PAUSE, `inReach` at its middle – and clear of the column, the bar, the strip, the legend and an open window (`camchrome.spec`). **The numbers of the old layout – the picture 822 × 505 and 716 × 504, a column 48 and 56 px wide, the 800 × 600 sheet's row of 248 × 56 – are void:** the buttons are 44 px in the chrome whatever the pointer, and the picture is as wide as the grid leaves it. Zoom (tablet and desktop): the scale after one press of + within 0.03 of × 1.5, after
  two within 0.05 of × 2.25, back after one press of − within 0.03 of × 1.5, the work point under the picture's middle kept within 0.5 mm; the buttons stop at the view's limits (14 extra presses stop at 400 px/mm, 30 minus presses at 0.589 = fit/2); Hand: a
  mouse drag from a selected part's line pans the view by the drag (within 8 px) and the part's box is unchanged, with Hand off the same drag moves the part; **by touch a drag with Hand on pans less than the finger travelled (45 of 60 px in
  the first run – the tap slop), so the spec asserts at most the drag and at least drag − 20 px**. **Fit does not reserve room for the cluster:** `render/draw.ts` `fitViewport` keeps 32 px at the sides, above the room of the legend (`top`: 64 px for one or two rows, the box's own
  height beyond that – 88 for three; "The legend of the table" below – it was a fixed 64) and 32 px below, the
  column's strip is a target and a margin – 52 px with the chrome's 44 px token, computed, not measured –, the row's 52 high: a drawing limited by its width can lie with its right part under the column's strip, as before (the fit keeps 32 px at the sides). Measured before Layout M, for ONE drawing of 130 × 110 mm only: nothing covered at the four viewports of then (its fitted edge 178 / 126 / 193 / 337 px from the right and 46 / 46 / 45 / 35 px from the bottom at desktop / tablet / iPad upright / machine – on the old layout, not measured again; catalog `cam-view2`).
  Tests: `viewCluster` (four named icon buttons with a title and no text, the zoom factors, Einpassen fits and ends Folgen, Hand toggles `aria-pressed`/`data-pressed`/the filled icon and follows `useCam` – measuring takes it away –, closed
  with `data-reason` without a control and open once it is provided after the mount, the series flow closes Hand with its own reason), `stageCluster` (`CamStage` for the CAM and `Stage` for the other places, the pictures mocked: exactly one Einpassen in the CAM place, inside the
  cluster, none in the head, exactly one `[data-find=fit]`, the cluster a sibling after the table view; job, setup and run keep the head's own Einpassen and have no cluster; the phone's monitor keeps its head; one Einpassen while the place
  changes), `viewClusterCss` (the threshold against every `--target`, the 0.5rem margins, `pointer-events` of the host and the group, the container only on the host, the 2 px rim), `e2e/viewcluster.spec.ts` (written on a private build only: zoom, Einpassen,
  the search and the key E, Hand with the mouse, a drag that goes down on a button starts no gesture, the geometry at the viewports, and a touch case at 1180 × 820 through CDP that lives there because the `ipad` project only matches
  `ipad.spec.ts`). **Not verified:** a real iPad or Safari (container-query size containment, touch), English strings in the
  widths, a GPU, the press feedback of `lib/press.ts` and the `ReasonLayer` tap on a closed cluster button (not exercised in a browser), the threshold in a browser (the unit guard holds the number; no mutant was built), the zoom glide by
  frames (it was polled at rest), the cost of a cluster paint (four static buttons, no canvas, no per-report render – not measured). **Quick search:** `camHand` (anchor `view-hand`) and `camZoom` (anchor `view-zoom-in`, Vergrößern only – Verkleinern has no entry of its own and Einpassen is `fit`) are go entries that show the button and press nothing (the Hand keeps its state, the view is not zoomed), with keywords in German and English; they are held in `test/commands.test.ts` (the table against the app, the way in by `openCam()`, the first hit of their words); `e2e/find.spec.ts` has a case that the search lands on each of the two buttons (`view-hand`, `view-zoom-in`) – written with the entries, not necessarily run. Small follow-ups in the catalog: `cam-view2` (room), `cam-view3` (zoom buttons), `cam-view4` (the hand's hint).
  **The device setting "Ein Finger auf leerer Fläche"** (`components/OneFingerCard.tsx`, Einstellungen → Maschine directly after "Darstellung", `data-find="one-finger"`; state `useUi.oneFinger` `'frame' | 'view'`, `setOneFinger`): a
  `SegmentedControl` "Rahmen ziehen" (the default, every device) | "Ansicht schieben" with three muted lines under it – what each does, and that two fingers, the wheel, the middle mouse button and the buttons of the view move the view
  whatever is chosen. **This device's choice, never synced**: the browser's storage key `lowrider-control.oneFinger` (a JSON string, like `lowrider-control.dragAids`), an invalid stored value reads as `'frame'`; it is **no key of the settings
  document** – so it is not in `LOCAL_SETTINGS`, which lists device-local keys OF that document – and no slice of `store/stateSlices.ts` reads or notices it (`test/oneFingerCard.test.tsx` reads every slice and subscribes all of them). It is
  the way back the operator asked for (decision 10): with `'view'` one finger on empty table moves the view again and only Shift/Ctrl + drag draws a frame. Tests: `oneFingerCard` (the choices and what they say, the place in the settings –
  right after "appearance" and in no other view –, the change and the stored JSON, read again at the next start, de and en), `e2e/onefinger.spec.ts` (tablet and desktop, run on a private build only: the card's place and order, `aria-pressed`,
  both buttons ≥ 47.5 px, the stored value, a reload, the search landing on it). **Not verified:** a real iPad, the card in English at the panel's widths.
  **The sentence that replaced the chips' hints** now stands in the hint line (`CamHint`, "CAM, Layout M"): a lead in medium weight – "Mehrere Teile wählen / Rahmen." (the key of the search entry's title: a command's title is a label on screen) – then "Ziehen auf leerer Fläche zeichnet einen Rahmen." and, as a `kbd-hint` span (only where a keyboard is likely), "Umschalt/Strg fügt hinzu."; it reads `useUi.oneFinger` – with
  `'view'` it says "Ein Finger auf leerer Fläche schiebt die Ansicht (Einstellungen → Maschine)." and "Umschalt/Strg + Ziehen zeichnet einen Rahmen." and never claims that a drag draws a frame. It is the standing sentence of the line – a measurement, a fresh file note, the program on the table, the function used last, a mode and what stands in the way come before it – and the line is one target high whatever it says (a longer text is cut and stands whole in its title), so no hint comes and goes under a finger; `data-find="cam-frame"` is the stop that exists whenever the workspace shows.
  The card's `.cam-modes` grid, its sentence heights measured at four panel widths and the chip's place went with the card. **Not verified:** the English wording at the line's widths, the light theme and reduced transparency (no new colour: the muted text classes and the `kbd-hint` rule), a real iPad.
  **Quick search and key sheet for the new gestures:** `camMulti` and `camMarquee` are replaced by ONE entry `camFrame` (title key `cam.arrange.frameTitle` = "Mehrere Teile wählen / Rahmen", chain `['cam-frame', 'cam-draw']`, the keywords
  of both kept – "mehrfachauswahl", "rahmen aufziehen", "rahmen", "auswahl rahmen", "mehrere markieren", "umschalt tipp", "marquee", "rubber band", "select several", "shift klick" – so the old words still find it first, `test/commands.test.ts`) and a
  new settings entry `oneFinger` (go, Einstellungen → Maschine, anchor `one-finger`), and `camHand` and `camZoom` for the cluster's buttons ("The view cluster" above); **the anchor `cam-multi` no longer exists – the 18 chains of the selection's functions now run `['<own anchor>', 'cam-frame', 'cam-draw']`** (read
  `cam-frame` wherever DESIGN.md, `docs/umbau-guide.md` and older notes name `cam-multi` as the last-but-one anchor). **`ShortcutScope` has a fifth value `'table'`** for `pointer: true` rows that work on any table picture and not only the
  drawing (a pointer row cannot be `global` – `global` rows need `runs`, pointer rows forbid it – and `drawing` would say the row acts only in the drawing workspace: the scope names where a row acts, so a row that acts on any table picture needs a scope of its own; the key sheet's note "Solange die Zeichnung offen ist." is keyed by the GROUP, not the scope): `viewMiddle` (group view, caps "Mittlere Maustaste" + "Ziehen": the middle
  button moves the view), `viewWheel` (group view, cap "Mausrad": the wheel zooms) and, in the drawing, `camFrame` (cap "Ziehen": a drag on empty table draws a frame – **true only with `oneFinger` `'frame'`; with `'view'` only Shift/Ctrl + drag
  does**, the label leaves that to the setting's card); `camTapAdd` and `camBandAdd` keep their rows with new labels ("Teil in die Auswahl nehmen oder herausnehmen", "Rahmen aufziehen, der zur Auswahl hinzufügt"); `jogWheel` keeps its own cap
  `wheel` = "Mausrad (Taste gehalten)"; new caps `scroll` and `middle` (`CAP_WORDS` in `Find.tsx`). **No new key – there is no key for the hand; Space is PAUSE.** `test/keySheet.test.tsx` renders the real sheet in jsdom and holds every cap to a
  dictionary word (removing `scroll` from `CAP_WORDS` failed both of its cases). **Not checked:** the rows say the middle button and the wheel work "on every table" – the gesture layer serves the table and the camera picture, the 3D view has its
  own controls that were not looked at; the English words of the rows.
  **Hiding parts – the eye** (`CamItem.hidden?: true`, `setHidden(id, hidden)`, `showAll()`; the eye is in the head of every row of the parts window, `cam-eye`, 44 px, `data-find="cam-hide"`):
  a hidden part is **not cut** (`generate` skips it inside `side()` and the cuts of the two-sided check – the array is not filtered, `row` stays the list's
  number – so the program does not mention it at all, and shown again is the program of before **byte for byte**), is drawn on the table **faint and dashed**
  in the muted colour (`drawingHidden`, never red; `data-drawing-hidden` = the boxes), is **out of a finger's reach** (`itemAt` skips it: tap, grab and the
  hover cursor), has no tab marks (`itemTabMarks`), no "loose" warning (`looseContours`/`tabsMissing`), is out of the series motif and of its text lookup,
  proposes **no registration holes** (`withHoles` takes the box of the parts in sight – with every part hidden the box of all of them, so hand-placed holes are
  not thrown away and showing a part again brings them back), counts for no flip note (`backUsed`, `cuts`, `checkSides` read the parts in sight) and ends the tab
  panel and `placing`. Its "Stege einstellen" is closed with a reason (`cam.hide.noTabs`). It stays in the list: the row is **set apart, never faded** (a dashed outline and no fill, like the part on the table, a word, "ausgeblendet", and the eye-off icon; the name is cut
  short on one line there, so the row keeps its height). **No `opacity` anywhere in it** – at 0.7 the text fell to 4.5–7:1 and the controls (still operable) to 4.46:1 in the light theme's
  selected row, below DESIGN.md §7's 7:1 and 4.5:1 – and the word is `--foreground`, not `--muted-foreground` (3.6:1 on the selected fill; `--muted-foreground` is held only at 4.5:1 on the
  page, cards and popovers); `test/theme.test.ts` reads `rooms.css` for it and holds `--foreground` at 7:1 on `--muted` and `--input`, `e2e/hide.spec.ts` measures the opacity of what is in the row, can be ticked and selected, edited and shown again. **Selecting:** "Alles auswählen"/Ctrl+A, "Auswahl umkehren"
  and `selectAll` leave out a **wholly hidden group** – `everything(items)` (`lib/camSelect.ts`) is `'all'` while none is, else the list of the groups with a
  part in sight (and the registration holes with them; nothing in sight is nothing), and **the store never keeps `'all'` beside a wholly hidden group**
  (`pruneSelection`, which `update` calls, converts it – hiding while everything is selected takes the part out of it – and `select('all')` goes through it),
  or a move, a copy or a delete of "everything" would reach what the operator cannot see; a group ticked in the list is selected whatever it is.
  **Decision – a group is rigid, hidden parts and all:** aligning and spreading work on `unitsOf(inSight(chosen))` – a group is aligned by the box of its parts in
  sight, a group of hidden parts alone is no unit and **does not move with a selection that holds it** – but a group that holds hidden and visible parts moves
  as one: `arrangeBy` shifts every part of the group, the hidden ones keep their place in it and stay hidden, and so do move, turn, scale, copy, delete – **a raster is such a group since Stage 3.3, so all of this holds for it**. The align panel counts the
  units in sight. Nothing in sight: `generate` takes the job off the stage like an empty drawing (`offStage`, never under a running job – `ahead` is set
  instead, and **cleared again when the part is shown and the program is the one that lies there**) and the parts window says "Alle Teile sind ausgeblendet" with the strip's hand-over
  closed and its reason. **"Alle einblenden" and that note are below the list, never above it** (what the eye just tapped must not move away from the finger). Each switch
  is **its own step of undo** (`remember()` without a `field`: hide, show, hide are three steps; `showAll` is one). **Project file:** optional boolean `hidden`,
  written only when `true` (`withHidden` drops the key – the store never holds `hidden: false`), read strictly like `climb` – a non-boolean or a hidden registration hole
  is `invalid-project` –, `false` reads as no key, version 1 unchanged, an old file opens as it was. Tests: `camHidden` (pure), `camHiddenStore` (program, undo,
  selection, align, rigid group, two-sided holes and notes, project), `camHiddenRunning` (a job under way), `camHiddenPanel` (the row, the note, the quick-search
  chains), `camPickAdditive`, `e2e/hide.spec.ts`.
  **Snapping while a part is dragged – "Fangen"** (`lib/camSnap.ts`, `drag()` in `store/cam.ts`, `SnapButton` in `cam/CamStripAids.tsx`, `data-find="cam-snap"`): the moved thing – a part,
  or the whole selection as ONE box – **the box of what is in sight**: a hidden member of it moves along but is no line and no edge, neither for the snap nor the guides nor the gaps (a hidden part is drawn faint and left out of the program, of aligning and of what a part is snapped to – the lines drawn must be those of the parts that are cut); the
  **grid** keeps the box of all of it (`itemsBounds(chosen())`, what the position fields show, as it always was), which is why `snapMove` has a last argument `gridBox`; a selection with nothing of it in sight
  gets no snap and no hints – has three lines on each axis (left,
  right, centre; bottom, top, middle), and each snaps to **the same kind of line** of another group's box or of the entered stock (`enteredStock()`: none entered, none snapped to) when it
  comes within `SNAP_PX` = 8 **screen** px (`SNAP_PX / vp.scale` mm: the same at every zoom). Like for like on purpose (left to left, centre to centre, right to right):
  it never puts two parts edge to edge – a gap of 0 leaves the cutter no room; "Abstände zeigen" is how a part is put a distance from another. **There is one snap
  and it is the grid's: `snapMove(box, move, others, stock, threshold, grid, gridBox = box)` is the only place that decides** – x and y on their own (the nearest line within the threshold wins; a tie keeps
  the first of the targets: the other parts in list order, then the stock, edges before a middle), and where none is near the grid rounds the lower left corner
  **word for word as `drag()` always did** (`Math.round((corner + move) / step) * step − corner` on the *start* box and the finger's raw shift – so `snapMove` takes the start box and the raw
  move, never the moved box: rounding a box that was shifted already differs in the last float bit). No object near ⇒ byte-identical to before; `threshold` 0 ⇒ the grid alone; it starts from the raw
  shift every time, so a snap lets go as the finger moves on. `drag().move(dx, dy, step, assist?)`: `assist = {snap: mm, gaps}` is **opt-in** (a call without it is the old behaviour –
  the older store tests are that) and `move` answers `DragHints {guides, gaps}` (undefined without `assist`). **The candidates** (`snapTargets`) are one box per group of the *other* parts – the unit
  that is arranged – around what of it is in sight: never a registration hole, a hidden part or a member of the selection; **a raster is such a group since Stage 3.3, so it is ONE target** (`snapTargets` was not changed – it follows from "a raster is one rigid group", the review's finding tests:F3, pinned in `camSnapStore`, hand-checked: a 10 mm plate as a 4 × 1 raster with a gap of 20, pieces at x 0–10, 30–40, 60–70, 90–100, is one target 0–100 and four after `ungroup()`; a plate dragged
  to a left edge of 60.5 with a reach of 3 mm snaps to nothing and shows no guide against the one box, and to 60 with guides at x 60, 65 and 70 after `ungroup()`; a plate between two pieces gets no gap numbers while the raster is a group, and left 5 / right 5, equal, after it): **a part dragged beside a raster snaps only to the union box's three lines per axis and gets no gap numbers between its pieces**, "Gruppierung aufheben" or typed numbers are the way to single
  pieces, an option to snap to the pieces of a group is catalog `cam-grp8` (measuring is not affected: it looks at parts and contours, never at groups); **a registration hole dragged alone gets no snap and no hints** (a hole put on the
  line of a part cuts into it). One drag is still one step of undo; the toolpath is still made on `end`. **Alt (Option)** held as the finger comes down *or at any move* turns snapping
  off for that move (`Modifiers.alt`, only there where held – every `{shift, ctrl}` that was told before reads as it did; `ViewGrab.move(p, finger?, modifiers?)` gets the third argument only where Alt is held *at that move*; `additive()`
  ignores Alt; the key sheet has it as the `pointer` row `camSnapOff`); the gaps stay. **The switches** are `useUi.aids = {snap, gaps}` (`lowrider-control.dragAids`, both on, this device's choice, no step of undo, never synced): "Fangen" is a switch of the strip (`SnapButton`, `cam-snap`: `aria-pressed`, a rim and a filled magnet – the hint line says what it did when it is switched, and its tooltip carries what it does and the Alt sentence) and "Abstände zeigen" a box of the strip's menu "Anzeigen" (`cam-gaps`);
  the fold "Fangen und Abstände" of the old card (`useUi.depth.camAids`, closed until opened once – DESIGN.md §2: both are on from the start) went with the card, and "Messen" is the column's switch. **What the table shows, only while the finger is down**
  (`showHints` in `TableView`, like the frame: a ref read into the scene and data attributes; `done()` clears it however a drag ends – lifted, a second finger, a lost touch): thin dashed
  **guides** in the selection colour from the moved box to every box that has the line (`drawingGuides`; `data-drawing-snap` = JSON `{axis, at, from, to}`) – only where an object snapped, never for the grid.
  **Gaps – "Abstände zeigen"** (`lib/camGaps.ts`, `gapsAround(box, others)`): on each side (left, right, up, down) the nearest box that lies across from the moved one – it overlaps it in the other axis by
  more than float noise; two boxes that only meet at a corner are none – and the room to it (touching boxes: 0; a box that overlaps on both axes has no gap on any side, and does not hide the neighbour
  behind it). The moved box is the one **as it is shown** (after the snap), the others are `snapTargets` (**not the stock**: the margin to its edge is an entry of the Merkliste). A dimension line from the box to the
  neighbour in the middle of what they share, a tick at each end, the number ("12,3 mm": `mm()`, the **mono face** – the bundled webfont is asked for once with `document.fonts.load` and the picture drawn again
  when it is there, a canvas does not wait for it – at 14 px) **above** a line that runs across and to the **right** of one that runs up, never on the part's own edge where the finger is, on a wash of `--stage-bg`
  and kept inside the picture. **Two equal gaps on opposite sides** (`EQUAL_GAP` 0.05 mm, half of the last digit that is shown) have their lines in the selection colour *and* "= " in their words – the state is
  never colour alone; the words stay in the text colour (the selection colour holds 4.5:1 on the stage, words need 7:1: `test/theme.test.ts`). `data-drawing-gaps` = JSON `{side, gap, equal, text, from, to}`.
  **Decision – two switches:** the gaps have their own ("Abstände zeigen") and not "only while Fangen": someone who switches snapping off still wants the numbers, and Alt must not take them away.
  Tests: `camSnap` (hand-checked: both axes, several candidates, ties, the edge of the threshold, the stock, a selection box, an aligned box, the grid, negative coordinates, circles by their true
  radius), `camGaps`, `camSnapStore` (steps of undo, the stock, hidden parts, holes alone, a selection), `drawAids` (what the painter does), `e2e/snap.spec.ts` (a part is tapped, then dragged; a press on the line of an unselected part draws a frame and shows no guide or gap; two selected parts snap as ONE box against the unselected one), a touch case in `e2e/ipad.spec.ts`.
  **Measuring in the drawing – "Messen"** (`useCam.measure` and `measured {a, b}`, the column's switch `cam-measure` and its numbers in the hint line, `data-find="cam-measure"`, pure `lib/camMeasure.ts`; **not the stage tool "Messen" of Einrichten,
  which stays as it was**): a mode of the screen like `hand` – no step of undo, nothing selected, nothing changed (`camSnapStore` holds the identity of the parts and the number of steps), off at `close`,
  **in force only where its switch can be seen** (`measureOn` in `TableView`). **It ends the modes that give a tap or a drag another meaning, and they end it:** `setMeasure(true)` turns `hand` and
  `placing` off; `setHand(true)` and `setPlacing(id)` turn it off – and every end of the mode, switching it off included, **takes the points away** (they are places on the
  table, fastened to no part, and nothing would keep them in step with an edited drawing; "Messung löschen" takes them away and leaves the mode on). A tap (`tapDrawing`, first) sets A, the next B, a third starts again
  with A alone (`measurePoint`; taken back like every tap if it is the first of a double tap – `restoreMeasure`). **A double tap is a double tap, never two points**: a finger that comes down on a point is the grab's
  and the gesture layer never sees it, so `TableView` keeps the last tap (`grabTapRef`, once the measurement's own and now the one of every grab but the tab grab – "Touch" above –: where, when, how to take it back – set by the gesture layer's tap and by a grab's tap) and `firstOfDouble`
  asks it with the gesture layer's own `DOUBLE_TAP_MS`/`DOUBLE_TAP_SLOP`: the second tap, from the grab or from the gesture layer's tap, takes the first back and runs `fitOrZoom` (the view's double tap) – the points are
  as they were. **Only a finger on one of the two points is taken** (`grab`, within `GRAB_PX`; it follows the finger
  from where it lies, without a jump, and yields to a second finger; **a finger lifted on the spot on A while B is not there yet is B** – the finger takes A first, so this is the only way to a line shorter than
  a finger – and with both set such a tap changes nothing); everything else is the view's – it pans, a tap sets a point – and a part's line is no handle (the selection's handles are not drawn while measuring,
  the mouse pointer is a cross). The numbers on the table are drawn **over** the handles (a gap of 0 stands where a handle does), the names of A and B beyond their dots on the way out of the line. **Snapping is strict** (`contourFeatures`, `snapMeasure`, `MEASURE_SNAP_PX` = 12 screen px): the corners of a contour (the ends of an open one; a turn of at least `CORNER_DEGREES` = 30° –
  a polygon that stands for a curve has none), the middle of an edge (between two corners, or a straight piece between curves that is at least 4 times as long as their segments: a rounded rectangle has its four edge
  middles and no corners, a slot its two sides), the centre of a circle (`Contour.circle`, never the points of its polygon) – of every part that is not hidden, **registration holes and the back side of a two-sided
  part included** (they lie on the table); the nearest within the reach, a tie keeps the first; **nothing clear ⇒ the point stays where it was put**. **The corners and middles of the stock are not candidates** (a Merkliste entry).
  Alt held at the start or at a move leaves a dragged point free. `measurement(a, b)`: distance, ΔX and ΔY (B − A, y up) and the angle **counter-clockwise from the X axis, −180 < angle ≤ 180** (no −0). On the table: the line on
  a rim, a small dot with "A"/"B" at each point and the distance with "ΔX · ΔY · angle" beside the line (`drawingMeasure`; words in the text colour, dots in the selection colour); `data-drawing-measure` = JSON `{a, b, distance, dx, dy, angle}`
  (4 decimals). In the hint line: the same four numbers (2 decimals; ΔX/ΔY with a real minus or a plus; the angle with one) and the icon button "Messung löschen" (44 px, `cam-measure-clear`) – never a toast. **Quick search:** `camSnap`, `camGaps`, `camMeasure`, each
  with a chain `['cam-snap' | 'cam-gaps' | 'cam-measure', 'cam-frame', 'cam-draw']`. Tests: `camMeasure` (hand-checked corners, edge middles, centres, ties, the reach, distance and angle with y up), `camSnapStore`,
  `camHintLine`, `drawAids`, `e2e/measure.spec.ts` (a double click included), two touch cases in `e2e/ipad.spec.ts` (a double tap included). **Not built, on purpose:** snapping while resizing or turning by the handles, arrow-key nudges that snap, a switch for
  the measure's own snapping.
  **The line of the result – "Fertige Kontur"** (library `packages/cam/src/result.ts`; app `lib/camResult.ts`, `render/shapes.ts`, `drawResultLine`/`PHANTOM` in `render/draw.ts`, `TableView`; Stage 3.1 of the CAM rebuild, catalog `cam-sim5`; the operator's decisions of 1.12.2026 are in `docs/cam-umbau-entscheidungen.md`): the part as the cutter leaves it,
  drawn as its own thin line **in addition to** the drawn contour (the Sollmaß stays what snaps, measures and fits) and **only where it differs from the drawn line** – a plain rectangle cut outside has no line, and no word in the legend. **The definition:** `outside` – the outline CLOSED by the cutter's radius (offset out by r and back: every convex corner stays, every notch the cutter does not fit into is filled, with a fillet of r where its round end meets the walls);
  `inside` – OPENED (in by r and back out: every convex corner of the hole is rounded with r, reflex corners stay); `pocket` – the same on the region without its islands (the islands stay as they are, clockwise, with their notches filled). It is made as the loops' region with – inside, pocket – or less – outside – the band the cutter sweeps along the loops it walks (`strokeLine` of each loop and of each spur), not as two offsets of the region,
  so a whisker of no width (a spike exactly as wide as the cutter, which it walks out and back) is kept. **The same loops as the program:** `sideLoops`, `pocketWall`, `islandsIn` and `spursOn` were moved out of `toolpath.ts` into `result.ts` and `cut()` calls them, as `finishedLoops` does; the goldens (`schild`, `optionen`, `tools`) did not change. With `relief` the spurs of the program are in the band – exactly the corners whose `turn` has a loop vertex within 0.02 mm (`spursOn`, the program's own
  test) – added to a hole or pocket, taken from the fill of an outside cut. **Which parts have one** (`candidates()` in `lib/camResult.ts`, read from what `generate()` reads): a closed contour of a part that is not hidden, of the kind outside, inside or pocket, cut with a flat cutter (`flatCutter`: the drawing's own cutter too – `planCutters` turns a part's own V-bit away, the drawing's is not checked by `fitsKind` – and never a probe); none for a drill, an engraving
  ("auf der Linie"), "Nicht fräsen", an open contour, a registration hole, a plan that makes no program (`plan.refused`; a two-sided drawing with another cutter on a part, `plan.other`), a cutter that does not fit (`tool-too-large`: the loop has vanished), and a back part where the part is not turned over (two registration holes and a part cut from the back). **Islands** are the other closed contours of the same side that lie in the pocket (`islandsOf` over the very list
  `generate().side()` builds – whatever is cut on them: a hole or an engraving in a pocket is an island; a hidden part is none); **the back** is computed on the contour as the program cuts it (`flipContours`), its stretches mirrored back onto the table with `flipPoint`. **What is shown** (`stretchesOf`): a segment of a finished loop whose end or middle is more than `RESULT_ON_LINE` = 0.05 mm from every drawn segment, each run widened to its tangent
  point (the first vertex within 0.002 mm of the line, or where the distance stops falling); a loop that never comes back to the line is one closed stretch. 0.05 mm is five times Clipper's arc tolerance and clear of the noise measured when it was set (figures from the comment of `RESULT_ON_LINE` in `result.ts`: a convex outline cut outside comes back as itself within 0.0228 mm – 4 400 random convex polygons × 11 radii from 0.05 to 40 mm –, a corner sweep 0.0165, polygonised curves outside 0.0222, a
  polygonised circle cut inside with a cutter up to 0.999 of its radius 0.0307; the kept `resultNoise.test.ts` asserts 0.025 on 150 random convex polygons and 0.04 for the circle). **The price, a limit: a real fill is shown only from about 0.06 mm of depth** (a hole of 16 corners, rounded 0.059 deep at each, shows none; one of 14 corners, 0.077, shows all). **Not modelled, so not in the line:** tabs (the part as it is once they are cut off), the finishing allowance (the last pass is at the radius – no gap, the finished part does not know it), the width of an engraving, the exact circle of a drill, the shape of a V-bit,
  ball or chamfer cutter (a flat cylinder of that diameter), the stock a pocket's rings leave where they do not cover (a stepover above 0.5 of the diameter). **The line can lie past the drawn part** (the relief of a hole or pocket cuts beyond its walls: a dogbone 0.29 r, a T-bone r; a relief can cut a tip off an outside part, a loose piece of its own). Where two corners' `turn` lie less than 0.02 mm apart (a slot less than 0.02 mm wider than twice the radius)
  the program visits one of the two reaches and the line takes the order of the offset's own output (one width, 0.015 wider, was run both ways of walking with both reliefs: the same every time). **Bounds** (a part above one gives no line, silently): `RESULT_MAX_POINTS` 5 000 (contour and islands), `RESULT_MAX_COORDINATE` 1e9 mm (checked before Clipper: past about 4.5e12 mm Clipper reports a range error with a blocking `alert()` in a browser – read in `clipper.js`, never run in one), `RESULT_MAX_WALKED` 10 000 points of
  the loops the cutter walks and `RESULT_MAX_WORK` 200 000 (`tightWork`, a pure count of what the band along them costs, worked out before Clipper is asked: a loop that is a circle as wide as the cutter makes every vertex cross every other). **Measured, node, one machine, compute only (a tablet is slower):** a 50 × 50 rectangle cut outside with a cutter of 10 000 mm – the tool list takes any diameter above 0 – took 18.5 s in the review, 5 ms after the caps (the fixing lane) and 6.4 ms (the check);
  a zero-area contour at D 10 000 68.5 s, then 2.6 ms; the worst that is let through, a loop of about 450 points that is a circle as wide as the cutter, 0.3 s (lane) and 0.14 s (check, D 190); outlines with short edges 60 points 1 ms, 1 000 31 ms, 5 000 0.24–0.4 s, a gear of 140 points 10–25 ms with 3 mm; **a spiky star of 5 000 points 3.4 s (D 3) and 6.1 s (D 8)** (the check 3.1 and 6.2 s), of which the offset of the loops – which `toolpaths` makes too – is 2.8 and 5.7 s and the whole program 7.1 and 12.4 s:
  the line is never the slow part of such an edit, but one call cannot be cut short (catalog `cam-sim12`). **Cache:** `ResultCache` (`resultCache`, ONE for the page, not one per `TableView` – a theme change mounts the app anew and 600 gears need about 5 s in slices, 4.8 s cold in node) keeps per contour (`WeakMap`, a contour is never changed and a moved part has new ones) the last answer with its key: `finishKey` (kind | diameter | relief) plus, on the back, the flip (`axis@at`), plus for a pocket the ids of
  its islands (told by the drawn contour: the back's are made anew with every list); the same key gives the SAME object, which the table's bitmaps are keyed by (`StaticShapes` compares each result's identity). Depth, direction, tabs, colour and a part beside it are no part of the key (tested). Memory is one answer per live contour. **Held rule:** while a finger holds the selection nothing is worked out – the toolpath is made on release too –: what was made for a part nobody holds, with islands nobody holds, is shown as it was, the selected part has none
  until the finger lets go, and a pocket whose island is the held part has none either (`resultPlan` depends on `selected` only while held). **In slices:** `plan()` makes the first slice itself (`RESULT_SLICE_MS` 8 ms) – but only of parts of at most `RESULT_INLINE_POINTS` 150 points, because the clock cannot cut one contour short and a large part would wait in the render of the edit –, the rest is made by `fill()` from a `setTimeout(0)` effect of `TableView`, `resultTick` brings the picture.
  `data-result-pending` (an empty string) on `table-view` while any line waits, `data-drawing-result` a JSON `[{part, c, kind, d, stretches, length, first}]` of the contours that have a stretch (4 decimals). The legend's entry is asked of the lines ON the picture (`legendResultOf(resultPlan.results())`) and kept while a finger holds or lines are pending (`resultSettled`), so it does not blink; `resultLegend` in `camResult.ts` – what the plan says – is exported and used by nothing but tests (and its test says the opposite of
  what the table does: "named all the same"). **Look:** a phantom line (`PHANTOM` = [10, 3, 1.5, 3, 1.5, 3] px, 1.5 px) in the colour of the drawn line (`c.tool`, `--stage-text`) – no colour of its own: red, blue, violet, green, amber and A–D are taken –, last in the rest's bitmap and, for the selected parts, over their violet line (a cutter of 3 mm leaves it a pixel or two off the selection's 2.5 px); no other line of the table has that pattern (`drawResult.test.ts` collects every dash it
  draws with every feature on). **Every stretch is its own subpath, so the pattern starts again at each: a stretch under about 14.5 px is one solid dash** – the gear with the 3 mm cutter has 32 stretches of 1.93–1.97 mm, about 11 px at fit on a tablet: a solid sliver at the root, no dash-dot arc (reproduced by the check with the library's stretches in a standalone canvas, and seen on the app's screenshots; catalog `cam-ux35`, not built). **On a photo of the board in the dark theme**
  (`scene.photos` and `needsRim(c)`, the line lighter than the ground) the drawn line, the plain back and the result line have a rim of the table's ground, `RIM` = 1.5 px each side (bevel joins – round ones cost a tap at 600 gears 57 ms against 34 –, the rim's dash widened by 2·RIM; all rims of a set before its lines, the selected parts' rim under their violet line; the bitmap's key gets an `r`). Measured on the demo's wood at DPR 1 across a plate edge (the fixing lane): rim against light wood 8.9:1 (10th percentile),
  line against rim 13.7:1; mid-dark wood 6.4:1 and 4.7:1; a rim of 1 px gave 3.0:1 and 1.3:1, hence 1.5 – the check at tablet (DPR 2.25) 11.6:1 and 14.6:1, desktop 10.1:1 and 13.8:1; the line against the wood without a rim was 1.03–1.05:1 (check; 1.23:1 in the review). Without a photo the rim changes nothing: the canvas is bit-identical (sha-256 of `getImageData`) between a build without the rim and one with it, in both themes, at DPR 1 and 2, selected and not, in a scene with gear, pocket and inside-cut result lines (the fixing
  lane); the check found the dark canvas without a photo, at tablet and desktop, equal to `25e5f4e` by hash (a scene of its own). **The light theme has no rim, on purpose** (a light rim measurably thinned the 1 px dark line at one device pixel to the px: 3.2 → 2.2:1 against mid-tone wood), so the dark line over the board's dark hole (luminance 0.01) stays weak (`cam-ux40`). **Nothing that snaps, measures, selects, fits or finds a part by a finger may use the line** – its box can exceed the part's: `test/resultGuard.test.ts` reads the sources (the module's
  importers are `components/TableView.tsx` and `render/shapes.ts`, in any spelling of the import; the library's `finishedPart` & co. are called from `lib/camResult.ts` only; the snapping, measuring, gap, select, arrange, nest, reveal, gesture, hits and ghost modules never name it; the fit's and limits' code in `TableView` does not mention a result), and `e2e/result.spec.ts` measures that snapping, gaps and the measure still go by the drawn size beside dogbone holes
  whose lines lie past the walls. **Performance, measured** (headless Chromium, software raster, no GPU, desktop project unless said; the fixing lane, the independent check beside it): 380 gear pockets (7 600 stretches) panned at 60 fps with no long task with the stretches counted in `HEAVY_AT`, 30–32 fps with 13–21 long tasks of 54–64 ms without (above, "The table's bitmaps"); one outline of 1 500 points, 12 digits typed into its width, the handler until React has flushed, median
  77 ms outside and 106 ms inside with the inline cap against 138 and 203 without (the check, outside: about 68 against 129 ms); **600 gears cut outside, a tap on a list row, five taps × two runs, longest long task / all long tasks: the fixing lane, in the demo, 123 / 223 ms with the line against 133 / 153 ms with none; the check without a photo 183 / 288–297 ms against 115 / 187–200 ms – about +65 ms longest and +95 ms in all – and with the demo's photo (rim on) 153–173 / 257–311 against 101–144 / 159–208 ms;
  the two measurements disagree on the longest block and are not resolved** (a change of selection redraws both bitmaps of the rest, the line is about 65 000 points of that stroke; per-result paths joined with `addPath` took most of what the line added, the rim adds about +35 ms longest and +66 ms in all with photo, dark theme and 600 heavy parts: the lane); a drag works nothing out (the review: 45–60 fps with the line and without). **Not measured:** a real GPU, an iPad, Safari, DPR 2 for the final rim (the 1 px rim at DPR 2:
  6.5:1 at least), pan and zoom with a photo at heavy size, whether leaving the CAM for Fräsen unmounts the table view, the `alert()` in a browser, the light theme on other woods, English at these widths – and no operator has read the line yet. **Tests:** library `result` (hand-checked vertex distances and areas: a hole 40 × 30 with D 6 has four arcs of radius 3 about (3,3), (37,3), (37,27), (3,27), 18.850 long together, area 1 192.274; an L fills 1.931; a 60° notch 6.164; a slot of 4 mm fills 117.905; a pocket 40 × 40
  with an island 1 496.566; relief reach, the bounds, `finishKey`), `resultBound` (`tightWork` by hand, the caps, Clipper's range, `GridProbe.examined` and `.built` – a count, not a clock), `resultNoise` (the noise floor and properties on random polygons), `resultOracle` (the heightmap of the program's real moves, `simulate()` through `resultSupport.ts`, against the loops: gears, relief, neck, whisker, spurs equal to the program's, a part cut from the back, 90 random drawings with no cell
  disagreeing), app `camResult` (key, held rule, slices with an injectable budget – `ResultCache({ sliceMs, inlinePoints })`, every test without a clock –, islands, the back, one cache for the page), `shapes`, `drawResult`, `drawRim`, `resultGuard`, `e2e/result.spec.ts` (9 cases: arcs of radius 3 on the data and the canvas, a gear and another cutter, no line where there is none, the legend, a drag, a pocket whose island is carried, snapping and the measure by the drawn size, slices), `e2e/rim.spec.ts`. **Held by mutation, by hand,
  in mirror copies, not kept in the files** (the fixing lane and the check; each was killed): the one-cell grid and the width and height caps of the grid, the island key from the laid instead of the drawn contour, the closing segment of the length, the importer pattern (a `.ts` extension, a dynamic `import()`), the selection not handed over while held, `needsRim`, the `r` of the bitmap key, `RIM`, the dash offset, the rim of the selected result, a strict `>`. (A build that does not count the stretches in `heavy` was made for the frame-rate measurement above, not as a mutant a test killed.)
  **Gates on the final tree of Stage 3.1 (after the fix pass; history – the gate of Stage 3.2 is in the Commands list): `pnpm check` green (typecheck, build, coverage of all packages) and the full `pnpm e2e --trace off` 930 passed, 0 failed, 8 skipped by their own project conditions, 938 tests in 1.1 h – Chromium on a software raster; nothing of it on a real iPad, Safari or a GPU.** Before that, on private builds of the tree (the independent check, 22:02): control vitest 216 files / 2 930 tests and `tsc` clean for control and cam; cam 30 files / 489 tests at 100 % in all four columns; e2e at `tablet` and `desktop`: legend + result + rim 52 passed, arrange + measure 32 passed, twelve neighbours (camreveal, snap, select, frame, viewcluster, drawlayers, camperf, raster, tabs, colors, hide, shapes) 222 passed 2 skipped,
  nest, series, flip, find, onefinger, status, areas, depth and bar 145 passed 3 skipped; the `ipad` project 50 passed. **Not run:** every other spec, the full run, a build of the committed tree.
  **The further basic shapes ("Weitere Grundformen") and the radius of each corner** (library `packages/cam`: `ShapeSketch` = ellipse · star · gear · spiral,
  `AnySketch = Sketch | ShapeSketch`, `rectangle(…, radii)`, `SKETCH_LIMITS`, `validateSketch`; app `lib/camStart.ts` (`START`: the size a tap puts on the
  table), `lib/camScale.ts`, `cam/CamTools.tsx`, `CamArrange.tsx` `RadiiFold`): `CamItem.sketch` is an `AnySketch`; every function that makes contours, boxes, sizes
  or scales takes the wide type. **The four are a flyout of the column** (`cam-more` opens `cam-shapes-more` beside it – DESIGN.md §2: four more buttons in a column of seven would take its height; the quick search opens it for `shape-ellipse|star|gear|spiral`, which
  carry the prefix anchor `shape-`). **The column's buttons are Rechteck · Kreis · Langloch · Text · Datei · Weitere Formen · Messen (`SHAPES` = rect, circle, slot): the tile "Lochraster" is gone** – "Raster"
  (below) makes one of any shape; the sketch type `grid` stays for drawings and files that have one (`START.grid`, `validateSketch`, the project reader in `camProject.ts`, the fields of
  `measures('grid')`, the row label `cam.gridLabel`, the handle for the hole distance and the tab carry-over by cell all work as before; the old fixtures and `test/fixtures/old*` are untouched).
  One tap adds the thing selected at the usual size (`addSketch`, no form); a closed one is cut **outside with tabs like any outline**
  (`defaultOperations`, nothing special-cased), **the spiral is an open contour: engraved (`on`), no tabs, no relief**. Measures are the rows of the properties window
  (`measures()` and `measureRows()` in `lib/camMeasures.ts`: ellipse `rx`/`ry`; star `points`/`outer`/`inner`; gear `teeth`/`outer`/`root`; spiral `turns`/`start`/`end`) –
  **what is typed is stored as typed and drawn as `tidySketch` holds it** (a star of 99 tips is drawn with 32 – the label of the row and the file say 32,
  and the field takes the drawn value when it differs from the one before – so "5" on the way to "50" never shrinks a measure for good). **Known limit:** a
  number typed beyond the range a second time in a row leaves the typed text in the field (`NumberField` shows a value anew only when the value it is given
  changes; the corner fields and the older `r` do the same – **not a field that is given `max`**, which shows the max at once: the bar's depth) – the drawing, the label and the file are right, the field is not; an ellipse is placed by its middle like a circle, a star, gear and spiral by the lower
  left corner of their true box (`sketchBox` is not centred for them – the origin is the middle of their circles; `typedAnchor` keeps that origin where it is).
  **The library's gear is not an involute** (trapezoid teeth – a toothed wheel, sprocket or knob; two of them are no gear train: cam-draw12) and its curves are
  chords within 0.01 mm of the true curve. **A rectangle's radii:** `radii` (lower left, lower right, upper right, upper left) replaces `r`; four fields in two pair rows (Oben, Unten) under the fold
  "Ecken einzeln" (`cam-radii`, `useUi.depth.camRadii`; `RadiiFold`, each corner its own step of undo) – the field "Eckenradius" stays the one for all: **typing it
  drops `radii`** (`withMeasure`), and while the corners differ it is empty with the placeholder "verschieden". **Handles and typed sizes hold the proportions of the
  curved shapes at the ends of the range** (`lib/camScale.ts`: `magnifyRange` – radii 0.25…2500 mm – gives the factors a shape can take; `holdFactor` is applied
  **once for everything that is scaled together**, so nothing in a selection grows out of step, and `scaledShape` for a size handle; the library's `magnifySketch`
  clamps every measure on its own and would flatten a star to a polygon on one circle): the shape stops growing where a measure reaches its limit. Only these four
  types are held – the older five scale exactly as they did. **Project file** (`camProject.ts` `sketchOf`): `validateSketch` first (the shapes with their ranges,
  a rectangle with its `radii`: four numbers, else the whole sketch is dropped and the item keeps its contours, as for every sketch that cannot be trusted),
  then – **only for the five older types, only where `validateSketch` refused** – the older reading (any length above 0: a plate of 6 m keeps its sketch as it did,
  while the new shapes and a rectangle with radii are refused beyond 5 m / a radius of 2500); **the file is written with `tidySketch` for the new shapes and a
  rectangle with radii** (what is typed beyond a range is not what the reader accepts), the five older types exactly as stored; format and version unchanged.
  Tests: `camShapes` (hand-checked boxes of each shape, defaults, measures, undo, radii, the held scale through `scale()` and `edit()`), `camScale`,
  `camProjectShapes` (round trip byte for byte, damaged and unusual files, the two older fixtures read as before), `camShapesPanel`, `e2e/shapes.spec.ts`.
  **The face of a text – "Schrift"** (library `packages/cam`: `FontId` = `standard` · `simplex` · `script` · `modern`, `FONT_IDS` – the order of the select –, `DEFAULT_FONT`, `isFontId`, `FONT_CREDITS`, `fontCharacters(font?)`,
  `TextOptions.font?` and a text sketch's `font?`; faces generated into `packages/cam/src/fonts/*` by `scripts/fonts/convert.mjs`; app `components/CamText.tsx` (`TextBlock`), `lib/camText.ts`, `lib/fontLicences.ts`,
  `components/LicencesCard.tsx`): **per text one of four single-line faces – "Standard" (our own font, the default), "Einfach" and "Schreibschrift" (Hershey Sans / Script 1-stroke, M/L strokes: polygonal
  at large heights), "Modern" (Relief SingleLine, true curves)**; outline fonts (TTF/OTF) stay deferred (`cam-draw5`). `height` is the capital height in every face, the line pitch is `lineSpacing · cap`, a
  line is set by its ink (a face change does not shift a text sideways; `textBlockCentre` is the middle `textContours` centres on in every face – `test/camFonts.test.ts`). **One canonical form: the standard
  face is the absence of the key** – `canonicalFace` strips `font: 'standard'` (and an id that is none) at the store's boundary (`addSketch`, `setSketch`; `addText` takes `font` and writes no key for the standard
  face), so the JSON-twin check of `addSketch`, a saved file and `textStyle.options` of a text without a face are what they were before the faces; a kept face is the last key (`tidySketch`'s form too).
  `duplicate`, `paste`, `array` and the scale keep the sketch and so the face; the series spreads `textStyle.options` into every name (`withText`) – names are set in the text's face – and `series.missing` names it.
  **The editor is one block at the top of the tab Teil for a selected text, above its rows of values** (`TextBlock`, `data-testid="cam-text-block"`): the words (`cam-text`, 2 rows), "Schriftart" (a `NativeSelect`, names only –
  the table is the preview; `data-find="text-font"`, `cam-font`) and "Schrifthöhe (mm)", one row each (no longer in the generic grid: `measures('text')` is `[]`), the note, then the fold "Schrift: Ausrichtung und Abstände"
  (alignment, letter and line spacing – it moved into the block, it had no `data-find`). A pick is `setSketch(…, 'font')`: one step of undo (a second pick in a row coalesces, like every field), the job lock and
  `ahead` as for any change (`test/camFontsRunning.test.ts`). **What is typed and what is chosen live in the block while they cannot be engraved yet** (a state of the fields, no step of the drawing): the note
  under the fields – **below them, so none moves when it comes and goes** (`e2e/fonts.spec.ts` measures the fields in the window's content and the heights of the rows at tablet and desktop size; the touch case in `e2e/ipad.spec.ts` the distance between two fields) – is worked out
  from the TYPED words and the CHOSEN face with the library's own layout (`checkText`: strokes, missing characters, and the other faces that write every one of them – from `FONT_IDS`, never a list), not from the
  stored sketch. Some of the words missing: "Diese Zeichen gibt es in der Schrift „…“ nicht, sie bleiben frei: …" and "Eine andere Schrift wählen – vorhanden in: …" (or "Keine der Schriften hat sie alle");
  **nothing but missing characters** (`setSketch` refuses a text without a stroke, as it always did): the note says that nothing would be cut and which text stays engraved ("Gefräst wird weiter der bisherige Text in der
  Schrift „…“"); a face that cannot write the words is refused the same way – the select shows the pick, the note the reason, the drawing is unchanged. **A face picked takes the typed words with it** (`{ }` typed
  in Standard, then "Einfach": both go in, one step). The braces `{` `}` and the grave accent are in the three other faces, not in Standard; **no face writes** § © ® ™ µ ¿ ¡ ´ Æ æ Œ œ Ł ł Ð ð Þ þ, Greek or Cyrillic (pinned in
  `test/camFonts.test.ts`; a Cyrillic й shows in the note as the base letter and a stray combining mark – the library reports the decomposed pieces). The tool "Text" of the column adds a text in the standard face – no key.
  **Where the block lies, and what is brought into view:** the block is the top of the properties window's tab Teil for a selected text (`TextBlock` in `CamArrange`, above the rows of values), so after the tap on "Text" in the column the words, the face and the height are the first things of the window – the tap opens the window on that tab in the same commit that mounts the block, and the words are focused with `preventScroll` (`focusNewText`).
  **Two things are brought into view, only where they lie outside the visible part of the window and below its pinned tabs** (`bringIntoView` in `CamText.tsx`, the rule of `CamTabs`, `pinnedHeight`; nothing moves where they are in view; `.cam-text-fields` carries the scroll margin of the tabs): **the fields** after the tap on "Text" and **the note** when it comes or changes its kind while the words are typed (`kind` null · `some` · `nothing`, its own effect: the two notes share one place in the tree), never when the block first shows.
  A text taken up by a tap on its row in the parts window is not scrolled to. Before Stage 3.2 the block lay below the tiles in the panel and was brought into view by a reveal; measured then at tablet 1138 × 712, desktop 1280 × 720 and the 800 × 600 sheet: after the tile the face and the height were out of reach at tablet and desktop size, and a note that came while typing lay below the fold at all three – not measured again for the window.
  `test/camFontsPanel.test.tsx` holds the rule with measured boxes (the reveal of the fields, the reveal of the note, "never on the first render" and `preventScroll` were each deleted in turn and a test failed – a hand run, not kept in the file); `e2e/fonts.spec.ts` measures `inReach` of the words, the face, the height and the note at tablet and desktop size without a scroll by hand.
  **Project file: `font` is optional on the sketch and in `textStyle.options`, the version stays 1** (precedent `hidden`, `tabSpec`; decided): an app from before the faces reads the file, drops the key, shows the
  standard face and cuts the stored contours until that text is edited – then the geometry silently becomes the standard face (catalog `cam-font3`); the standard face is written as no key, so a drawing
  without a face is byte-for-byte the file it was (`test/fixtures/old*.json|nc` give their programs). **Both readers are strict**: `validateSketch` (a face that is no `FontId` – an unknown name of a newer app, a wrong
  case, `null`, a number, an array, `toString` – refuses the sketch) and `textStyleOf` (the same for `options.font`: the style is dropped); **`olderSketchOf` refuses a text that has a `font` key** – the older reading
  would drop the key and take an unknown face for the standard one; where a sketch and its style name **different faces both are dropped** (a series must never set a name in a face the drawing does not show) – **the sketch's face is read from the file's own text sketch, also where
  that sketch was refused for its face (an unknown name, `null`, a number, `''`: only an absent key is the standard face, never a value that is there but wrong), so a refused sketch face beside a style that names a
  known face drops the style too** (`itemOf`); the item
  keeps its words and its contours and stays cuttable (`test/camFontsProject.test.ts`; each guard was checked by deleting it – a hand run, not kept in the file: the older reading's `font` guard, both guards of `textStyleOf`, the rule for a sketch and a style that
  differ, and the two of `canonicalFace` each failed a test). **Licences – a release rule:** the three faces' data carries its notice (`FONT_CREDITS`, in the
  object that holds the glyphs, so it goes wherever they go) and the licence text must be readable in the app: **Einstellungen → Maschine → Schriften und Lizenzen** (`LicencesCard`, `data-find="licences"`, folded
  texts; the least invasive place – a new view would drag in `VIEWS`, the sub-navigation and every view test): for each `FONT_IDS` entry but the standard face its name, source, `FONT_CREDITS` notice and the licence
  text – the Hershey conditions from `licenses/Hershey-Fonts-notice.txt` (the quote of `THIRD-PARTY.md`, a test ties them) and the OFL from `licenses/Relief-SingleLine-OFL.txt` (sha-256 pinned: it must never be edited),
  both imported with `?raw` at build time (`lib/fontLicences.ts`, `FACE_LICENCE` is a `Record` over every face but the standard one – a fifth face fails the typecheck), shown in a `<pre>`, **never retyped and in no
  dictionary** (licence text is not translated). `test/fontLicences.test.tsx` walks `FONT_IDS` and holds the shown text byte-equal to the files; `scripts/bundle.mjs` throws when the built HTML lacks a line of them and
  copies `THIRD-PARTY.md` and `licenses/` beside the single file (not into `release/pi`: the Pi refuses unknown names); `e2e/fonts.spec.ts` greps the built `dist/index.html`. **A new face needs its entry in
  `FACE_LICENCE`, its `licences.sources.<id>` and `cam.text.fonts.<id>` in de AND en, and a licence file** – the notice's sentence (`licences.hint`, `{faces}` with `licences.quoted`/`licences.and`) names the faces from
  `LICENSED_FACES`, so it needs no edit, and the text of each licence is a labelled `role="group"`. Quick search: `textFont` (chain `['text-font', 'cam-draw']`) and `licences`. Tests: `camFonts`,
  `camFontsRunning`, `camFontsProject`, `camFontsPanel`, `fontLicences`, `e2e/fonts.spec.ts`, one touch case in `e2e/ipad.spec.ts`.
  **Verschachteln – packing the selected parts onto the stock** (`lib/camNest.ts` pure `planNest`, `useCam.nest`/`nested`, `NestPanel` in the fold "Ausrichten und
  verteilen", `data-find="cam-nest"`; library `nestParts`/`nestMatrix`; the section says it in one line, `cam.nest.short` – "Packt die Rahmen der Teile auf das Rohteil." –, and the long hint `cam.nest.hint` (`cam-nest-hint`), which the sentences below call "the hint", is in the fold "Hinweise" at the end of the align section, closed until opened once): **it packs the RECTANGULAR BOXES of the parts, not their outlines – shapes do not interlock**
  (an L or a ring takes its whole box), by MaxRects (a good layout, not the best; four orders tried, with turning eight, the most area placed wins). It needs the
  entered stock (`setup.stock`; without it the button is closed with the `Reason` "Rohteil eingeben"), a gap (field "Abstand der Teile", placeholder = cutter + 2 mm,
  `defaultNestGap`) and optionally "Drehen erlaubt (nur 90°)" – allowed, never worse than forbidden. **The margin to the rim of the stock is 0** (a cutter that runs
  outside a part at the rim goes beyond the stock by its radius – the hint says so; cam-arr6). **The unit is a group, rigid (a raster is one since Stage 3.3, so it is packed as ONE box – read from the unit rule, not run) – and a group whose box lies inside the
  box of a selected group goes with it (a "rider": a hole drawn in a plate is a group of its own, and packed alone it would land beside its plate and the program
  would drill the stock), selected or not, hidden or not**; riders are not counted, the fold says how many came along. What is neither selected nor inside a packed
  box stays – and may then lie under packed parts (cam-arr8: the packer knows no obstacles). **The fold says so** (`NestPlan.overlapped`, `NestReport.overlapped`,
  the warning `cam-nest-overlapped`, `data-nest-overlapped`; the hint says it before the tap, behind "Hinweise"): every part that stays – not selected, or without a place – whose box a
  packed carrier now overlaps (boxes that only touch do not count; a hidden part, a rider and a registration hole are never named) is **named, with "beide würden ineinander gefräst"**;
  a packed part and a staying part are cut through each other until one is moved, and the clamp check of the readiness list does not see part on part. **The hole in that
  warning, pinned as a limit (`camNest`: "LIMIT, pinned …"):** a staying part whose box lies *wholly inside* the box of a packed part is a rider – boxes cannot tell a plate
  lying on a plate from a hole in a plate – so it goes along, is not named, and a plate that was covered *that way* is not warned of (the fold says "Mitgenommen" instead; the
  plates still lie on each other); a part that reaches out of the packed box is named, on the next tap too (`e2e/nest.spec.ts` repeats the tap). A rider of a part that found no
  place is never named on its own either – its carrier is (the box of the rider lies inside the carrier's, so wherever the rider is covered the carrier is too);
  registration holes and groups hidden altogether are no carriers. **Where the rule stops (pinned in
  `camNestStore`, said in the hint):** a feature whose box only reaches into a plate's box (a notch across its edge, a slot through the outline) is a part of its
  own under "Alles auswählen" and is packed apart – group it with the plate first, which makes one unit; **holes selected without their plate** (a frame drawn
  inside the plate selects exactly that) are the parts packed and are pulled out of it, the plate stays. `nest()` is **one `remember()` and one
  `update()`** (`nestMatrix` composed onto the placement of every part of the carrier and its riders – never points rewritten; a part that already stands there, to
  `MOVES`, is left untouched, a turned one always moves; **nothing is remembered where nothing moves**), so the job lock, `ahead` and the registration holes of a
  two-sided drawing (re-proposed while `autoHoles`, kept where a finger put them) follow as for aligning; two-sided: front and back of one part belong in one
  group first (the hint says so). A part without a place stays where it was and is **named in the fold** (`cam-nest-unplaced`, by `describeGroup`; "2 Teile passen nicht
  auf das Rohteil und bleiben, wo sie waren: …"); the answer (`cam-nest-result`, `role="status"`, `data-nest-placed|moved|unplaced`) lives in the fold, not in a toast,
  **only while the drawing and the selection are the ones it was made for** (`NestReport.items` is the `project.items` array it describes, `selected` the
  selection – undo, another change or another selection hides it), and is brought into view once by the tap on the button (never by showing it again: that would
  take a ticked row from under the finger). The typed gap and the box for turning live in `CamArrange` (they stay while the selection changes). Quick search `camNest`,
  `camRadii`. Tests: `camNest` (the pure plan: carriers, riders, equal boxes, hidden, the share used), `camNestStore` (positions equal the library's, hand-checked
  small cases, unplaced, turned boxes, riders, two-sided holes, one step of undo, nothing remembered where nothing moves, a packed part on one that stays), `camNestRunning` (a job under way),
  `camShapesPanel`, `e2e/nest.spec.ts` (the boxes read from the table: inside the stock, at least the gap apart, undo).
  **The raster – "Raster"** (pure `lib/camCopies.ts` `arrayPlan`, draft `store/camArray.ts`, ghosts `render/ghosts.ts` `GhostMaker` + `drawGhosts` in `render/draw.ts`, hook
  `components/useArrayPreview.ts`, panel `components/CamRaster.tsx` as the last fold of the properties window's tab Teil; library `gridOffsets(columns, rows, pitchX, pitchY, limit?)`,
  old calls byte for byte): copies of the selection – any shape, text or group – in columns × rows, the original the first piece; **the whole raster is ONE rigid group since Stage 3.3** (the operator's decision of 2.12.2026, "Selecting several, aligning, distributing, grouping" above: the original parts and every copy share one group id, so "Anwenden" gives ONE row in the parts window, and one piece is selectable alone only after "Gruppierung aufheben"; the plan, the ghosts and the
  program are as before); **it replaced the fold "Mehrfach anordnen" and
  the tile "Lochraster"** (a grid of holes is a circle and a raster). **One plan feeds everything:** `arrayPlan({columns, rows, mode, value}, arraySource(items, chosen))` gives the
  offsets, the box of the result, an `overlap` flag or a refusal; the ghosts, the count line, the reason of the closed button and the store's `array(columns, rows, value, mode = 'gap')`
  all ask it (the store makes it anew from the numbers, never from offsets the UI built: `camArray.test` holds the applied placements equal to the ghosts' offsets). `value` is the
  room between the boxes (`gap`, default 10 mm, as ever) or the distance of the middles (`pitch`, default the larger side + 10 mm rounded up), ONE number for both directions
  (the old hole-grid sketch had `px` and `py`); the draft keeps a number per mode. Columns and rows are whole numbers ≥ 1, a field takes at most `MAX_FIELD` 9999; **columns ×
  rows is the count, `MAX_ELEMENTS` = 600 pieces, the original included** – counted before anything is listed (9999 × 9999 costs nothing), so a ragged last row (the old
  21 × 20 = 401) cannot happen. **Refused – the kinds of `ArrayPlan`, with the numbers it compared where it has any:** `'over'` ("21 × 30 = 630 Teile, höchstens 600"); `'large'` (pieces ×
  contours would exceed what a project file reads again, `MAX_ITEMS` 2000 / `MAX_POINTS` 400 000 – exported from `lib/camProject.ts`); `'far'` (**`MAX_EXTENT` = 20 000 mm**: the longer side of the
  result, in X or Y, is beyond it – gap and pitch both count, a negative gap by its absolute value, a single column or row has no reach in that direction; the text says the size – or "über
  1.000.000" above that, so a number of 20 or 300 digits never reaches the text – and the limit; no ghosts and no change of the view; `Infinity` as a gap or pitch is `far`, a NaN gap stays the
  default, a NaN pitch is the `'pitch'` refusal; a single row of 600 that used to be ready is refused beyond 20 m); `'pitch'` (a pitch ≤ 0); `'single'` (one piece); `'nothing'` (only registration
  holes selected); `'hidden'` (every selected part is hidden: an Alert with the reason, "Anwenden" closed with it, `array()` returns false, no ghosts). The panel says it in an Alert and the button
  is closed with the same words as its reason. **The 600 count pieces, not contours** (decision): 600 pieces of a group of 5 contours would reach the file's 2000 first, and `'large'` says so;
  whether the 600 should count contours is open (the operator's). A pitch smaller than the part is warned of (`overlap`), never refused. **What the gap is measured from** (`arraySource().box`): the
  box of the parts in sight – registration holes and hidden parts are no edge (where every part is hidden: the box of those); a mixed selection copies its hidden parts along and measures from the
  visible ones; hidden-only is refused like aligning leaves such a group out, although "Duplizieren" copies hidden parts (decision). `ArraySource.seen` counts the parts in sight.
  **Ghosts:** `useCamArray` is a state of the screen of its own (open, `session`, columns, rows, mode, gap, pitch; no step of undo; it closes with another selection – `same()` compares by value
  –, `close()`, the series flow and another place; the numbers stay); `GhostMaker.make` reads the drawing, the selection and the draft and returns the SAME object while nothing
  changed (the path of the outline is made once per list of parts); `useArrayPreview` subscribes to both stores and hands the ghosts to `TableView` (`previewRef`, `showPreview`,
  `data-drawing-preview` = JSON `{columns, rows, count, pitch, shape, first, last, offsets (≤ 100)}`) without a React render of the table, like the marquee and the snap guides; it
  never calls `generate()` and never touches the program (tests). `drawGhosts` (under `drawingSelected`): one `translate` + `stroke` of the one outline path per copy, culled against
  the view with a 3 px margin, dashed 5/4 px, 1.25 px, `--stage-select`; above `GHOST_VERTICES` (36 000 vertices in all copies, a circle counts 32) the copies are boxes in one path and
  the panel says so (`cam-raster-boxes`). `TableView` counts the raster's `extent` in the view limits (one can zoom out to it) and in `fitted()` ("Einpassen"), through `viewable()`
  (`render/draw.ts`: an extent that is not finite or lies beyond `MAX_VIEW_SPAN` = 1e6 mm from the origin is no place and stays out of `limits()` and `fitted()`). **The view:**
  `useCamArray.session` is a counter, +1 on every closed → open (written atomically in `setOpen`); `TableView` keeps the session number of the opening in which a grab happened
  (`previewTaken`, set in `host.grabbed`) and compares it: the view goes out to show ALL copies (one glide) on opening and on every typed plan (`cause: 'draft'`) that is out of
  view, until a finger or the wheel moved the view in THAT opening – then only where no copy at all is in view; a pan or zoom from before the opening no longer counts, and a reopen
  after a panel that closed with no ghosts is a new session. Typing never zooms in, a part that is moved or resized (`cause: 'drawing'`) never moves the view, and a refused number
  (no ghosts for a moment) does not give the view back. **`drawGrid` and `drawScale` are count-based** (`gridRun`, `MAX_GRID_LINES` = 512: where more lines would be drawn the step becomes a
  whole multiple of itself; a non-finite input or a multiple beyond 2^53 draws nothing) – their old loops added the step and never ended for a huge extent (the page frozen, PAUSE and
  NOT-HALT with it; a reviewer found it with a gap of twenty digits). **Panel:** rows of the properties window – columns, rows and the one number of the chosen measure, named by the mode ("Abstand (mm)" / "Rastermaß (mm)"), and a segmented "Maß" – instead of the card's field grid `1fr 1fr 1.4fr` (in which "Rastermaß (mm)" wrapped to two lines and moved the buttons 18 px on a switch of the mode), a one-line hint per mode, and **one place of a fixed size
  above "Anwenden" and "Abbrechen"** (`role=status`, `data-raster`; `min-h-[8.75rem]`, 140 px): the count line "n von höchstens 600 Teilen · c × r · Ergebnis w × h mm", then the refusal,
  else the overlap warning, else the plain notes (the boxes, and from `SLOW_FROM` = 50 added parts (`ready.made`) the muted line "Anwenden kann bei so vielen Teilen einen Moment
  dauern.") – priority refusal > overlap > notes, so an overlap warning hides the other two; the buttons stay where they are while a number is typed or the mode is switched
  (`e2e/raster.spec.ts` measures the offset of "Anwenden" over 11 states at tablet and desktop: 0 px difference; a state with more to say than the place has
  lines would move them, which that spec catches); "Anwenden" (one `remember()` + one `update()`, so the job lock, `ahead`, the holes and the flip follow as for every edit; nothing
  selected afterwards) and "Abbrechen"; the body renders only while the panel is open. **Quick search:** `camRaster` (`['cam-raster', 'cam-frame', 'cam-draw']`, icon `grid`) replaced `shapeGrid` (anchor `shape-grid`); its
  words in `find.words.camRaster` (de and en) carry the old ones (lochraster, lochreihe, bohrbild, mehrere löcher …) and "mehrfach anordnen", so the old words find the raster; the search
  unfolds the fold through `registerFold`, which opens the draft and shows the ghosts. **Measured** (headless Chromium, software canvas, 1138 × 712, copies of a part of 60 vertices, all
  in view): the script of a keystroke 0.6–0.9 ms and the script of a frame 0.3–0.5 ms; the whole main thread per typed change 29 ms at DPR 1 and 56 ms at DPR 2 for 600 copies (12 ms for 60,
  5 ms for 2) – **the 8 ms target holds for script time only**. Applying: 20 added parts 270 ms, 100 → 757 ms, 200 → 1 189 ms, 400 → 2 366 ms, 600 → 4 123 ms, the longest single task 135 / 431 /
  683 / 1 345 / 2 318 ms – the cost follows the parts added, not the copies; `array()` itself was not sped up: the time is the program (`generate()` ≈ 0.83 s at 400 parts: `analyzeProgram`
  0.59, `toolpaths` 0.16), the rows of the list (Base UI `Collapsible` calls `getComputedStyle` per row), `drawImage` and GC; the panel warns from `SLOW_FROM` = 50 added parts, a number from
  this one software-rendered run. The raster cost of the ghosts is unresolved: boxes cost the same as outlines in the same measure, so the box rule exists by
  specification, not by a measured saving; many copies lying over each other at a large scale (a tiny pitch) are warned of, their ghost cost is neither mitigated nor measured. **Not built:**
  separate pitches for the two directions, a raster as an object of the project file, arranging in a circle (cam-arr1), copying mirrored (rank 7), the preview as a bitmap layer. **Not
  verified:** a real iPad, Safari, a GPU, the English strings in the panel's widths, the ghosts' dashes on a camera photo, a project saved with 2000 items and opened again (only the planner's
  arithmetic against the reader's constants), whether 20 m and 50 parts fit real use; the view decision is covered by e2e only (the session counter is unit-tested). Tests: `camCopies`,
  `camArray`, `ghosts`, `drawGhosts`, `arrayPreview`, `camRaster`, `transform` (cam), `e2e/raster.spec.ts` (also: the freeze case – twenty digits are refused and the page and PAUSE answer –,
  the view before the opening – red on a mutant with the old rule –, hidden-only), the case "the raster by finger" in `e2e/ipad.spec.ts`, `e2e/find.spec.ts`.
  **Every other way to load, replace or take off the program goes through the central lock**
  in `store/job.ts` (`setProgramLock`, set by `store/underway.ts`): `load`, `loadDerived`, `unload` and
  `restoreOriginal` do nothing while a job is under way, say why (`job.locked`, its own message group `jobLocked`)
  and **return `false`** – a caller never reports "loaded" after that; a dropped file or a job of the recent list is
  turned away with one message before anything else happens. **A flow that does more than load** (the two-hole
  alignment, turning the board, the long example, the jigs, the sections) asks `programRefused()`
  (`store/underway.ts`) _before its first step_ – a zero moved or a plan changed must not outlive a refused load;
  `jigs.ts` and `sections.ts` use `jobUnderWay()` as their `running()`. Changing the machine profile re-analyses the
  loaded program directly (it is no other program) and so is not refused. **Between two parts** the next part starts
  only in the tool change card or the action bar (decision 32): the SD list, "Programm starten" and "Ab Zeile
  fortsetzen" are disabled with the reason `run5.waitingInPanel`.
- Two-sided parts ("Wenden"): the drawing shows both sides as seen from the front; the pure maths
  (flip line, mirrored back, registration holes, what the sides do to each other) is
  `packages/cam/src/flip.ts`, the plan and its hand-checked chain to the table `lib/flip.ts`, the
  flow `store/flip.ts` + `components/FlipCard.tsx`. The back is always the mirrored geometry cut
  anew (`flipContours` → `toolpaths`), never a mirrored toolpath – that keeps climb/conventional and
  tabs right. The flip line runs through the middle between the two registration holes. A derived
  program says how it lies against the job as loaded (`useJob().pose`, third argument of
  `loadDerived`); the back follows the front's pose. The readiness list carries the flow
  (`flip` item). After a move, wait for the status report to show it before centring the camera.
- The simulator (`sim/`) runs files from its own SD card, cuts as wide and deep as the job's cutter
  (at an `M6` the cutter of that T number, where `toolDiameters` – read from the program's header – knows it)
  and turns its board over (`flipBoard`); `window.lowriderSimulator` is there for the e2e tests,
  which check two-sided jobs against what was really cut (`e2e/flip.spec.ts`) and a CAM-made two-tool job (`e2e/tools.spec.ts`).
- Series on scattered blanks (`components/SeriesCard.tsx`, `store/series.ts`, `lib/series.ts`,
  finder `lib/blanks.ts`): blanks are things on the table – machine XY, like clamps; the program is
  written against the X/Y work zero as it is and made anew when that zero moves (`startSeries`,
  readiness item `series`). Angles are counter-clockwise with y up everywhere; a picture's y-down
  is turned over in one place (`blankOnTable`, through two mapped points). The finder stays strict
  like the others (cut off, touching, faint → refused with a reason the operator can act on). The
  flow takes the place of the chrome: its panel lies beside the picture – in the bottom sheet below 1024 px or upright, as in every place – while the column, the strip and the windows are away ("CAM, Layout M"; no new settings area) and keeps the program on the
  table up to date after every choice, so the picture is the preview.
- Jigs with printed markers (`components/JigCard.tsx` offer at the top of the Job room,
  `JigsCard.tsx` list/teach/print under Extras, `TagSheet.tsx` print page, `store/jigs.ts`,
  `lib/jigs.ts`): the printed codes are called **tags** in the code ("Marker" to the operator – the
  round dots of `lib/markers.ts` had that name first). Dictionary, SVG and pose from corners are
  `packages/workshop/src/tags.ts` (the dictionary is pinned by a test: printed tags must stay
  readable for ever); the jig's frame, what teaching keeps and zero + rotation from measured tags
  `packages/workshop/src/jigs.ts` (origin: first tag; x axis: towards the second tag, else the
  tag's own). The finder `lib/tagFinder.ts` is strict like the others and silent about dark things
  that are no tag at all (no dark frame with paper around it). A tag is measured at the crosshair
  (`measureTag`: drive over it, re-centre once) – only its middle and angle are used, so a wrong
  picture scale does not move the zero. Sightings (`seen`) come from the live picture while the
  machine rests and from the table picture after a scan; a jig's job is tracked by the program it
  was loaded from (`loaded`), what was measured by `placed`, and the readiness item `jig` blocks
  when zero, pose or place changed since. The simulator's jig scene (`SIM_JIG`, `moveJig`,
  `jigCuts`) lies differently every time; `e2e/jigs.spec.ts` checks the cuts on its coaster.
- Parts longer than the table ("In Abschnitten", `components/SectionsCard.tsx` under the steps of
  the Job room, `store/sections.ts`, `lib/sections.ts`, overlay `components/useSectionsOverlay.ts`):
  the readiness item `travel` offers it when a job leaves the travel along X or Y only
  (`sectionAxis`); the readiness item `sections` carries the flow. Dividing is pure
  `packages/gcode-core/src/sections.ts`: `planSections` (as few sections as the travel allows,
  equal slides, each seam where it divides least and never through a tab) and `splitSections` (one
  program per section). Cuts that touch are one feature and stay whole when a section's window
  holds them; only what is too long ends at the seam, and the later section starts `overlap` (1 mm)
  before it. A section program follows the original move for move while that stays its own;
  whatever it does itself goes up to the program's highest Z, across there and down at the
  program's slowest plunge feed – never at rapid below that height. Lines that do not move are in
  every section. Finding the part again is `packages/workshop/src/sections.ts`: register marks are
  printed tags kept in the part's (the program's) coordinates (`marksOnPart`), `locatePart` gives
  the part's pose from them (two marks: direction and place; `fence`: place only) and refuses a
  changed distance. The flow sets the X/Y work zero where the part's zero lies now and loads the
  section turned about it (`loadPart`); the part is always slid towards the low end of the axis.
  Tag measuring is shared with the jigs (`measureTag`, `liveTags`, `toCameraHeight` in
  `store/jigs.ts`). The simulator's long board (`SIM_LONG`, `stickTags`, `slideLong`, `longCuts`)
  is slid a little off and turned, differently each time; its example job is `DEMO_LONG`
  (`loadLongDemo`). The simulated machine travels 0.15 % too far in X: `e2e/sections.spec.ts`
  compares the cuts with the job as that machine makes it (`onBoard`), not as drawn.
- Quick search and keys ("Schnellsuche", `components/Find.tsx`: button in the row of the steps, palette,
  key sheet; state and what a chosen entry does `store/find.ts`): **a new function gets an entry
  in `lib/commands.ts`** – the label it has on screen (`title` is that label's message key, never
  a second wording), where it lives, the `data-find="…"` anchor of the element to show – **and
  keywords** under `find.words.<id>` in `de.ts` and `en.ts` (other names, wrong-but-plausible
  names, jargon; both lists are searched in either language). `test/commands.test.ts` holds the
  table against the app: every place, every view of a place and every stage tool has an entry,
  every card a place shows carries an anchor, every anchor exists and is used, every entry has
  keywords. The
  rule that keeps it harmless: an entry is `go` (lead to the place, unfold it, scroll to it,
  outline it for a moment – `lib/reveal.ts`; the operator then uses the control there) or `view`
  (one of `VIEW_ACTIONS`: stage view, Einpassen, Großbild, key sheet). The search never moves the
  machine, never starts, stops or changes a job, never clicks for the operator, and never puts
  the focus on a control; `store/find.ts` does not import the machine store (tested), and
  `e2e/find.spec.ts` checks that nothing reaches FluidNC. Matching is pure in `lib/search.ts`
  (umlauts folded, whole word > beginning > inside > typing mistake scaled to the word's length;
  title > keywords > place; every word of the query must match; equal hits keep the table's
  order), the quick access of the empty search `quickAccess` in `lib/commands.ts`. Palette and key
  sheet are coss dialogs in the dialog layer below the status bar: PAUSE and NOT-HALT stay above them, and the
  layer shrinks with the on-screen keyboard. The list keeps our own matcher and rows (not the
  Autocomplete of coss's Command).
- Keys (DESIGN.md §8): all of them are listed in `lib/shortcuts.ts`, by scope – `global` keys
  (search, stage views, Einpassen, `?` – there is no key for a next step) only run a command of the search;
  the two `machine` keys reach the machine and only to make it safer (`store/keys.ts`, kept apart
  from the search): **Space** = feed hold while something moves (whatever has the focus, dialog or
  not; at rest it keeps its meaning for the focused control), **Esc** = asks whether to abort the
  running job (`AbortDialog`; never by itself); the drawing's keys (`lib/camKeys.ts`) and the jog
  panel's keys (`JogCard`: arrows/Page keys while the panel is open, **1–5** = step width) keep
  their handlers and are listed for the overview (the mouse wheel, the middle button and the drags of the table are `pointer` rows without a key; one with the scope `table` works on any table picture, not only the drawing – "Quick search and key sheet for the new gestures" in the CAM section); a test holds the table against all of them and
  against clashes. Keys act only through `keysFree` (nothing is typed, no dialog open – the search
  and the key sheet are dialogs, so jog and drawing keys rest while they show). **No key for
  NOT-HALT, a start or homing.** Key caps are shown only where a keyboard is likely (`.kbd-hint`:
  fine pointer, or after the first key).
- Jog panel (DESIGN.md §5, `JogPanel.tsx`, `JogCard.tsx`): cross with Z (and A) in the axis
  colours of the tokens, step widths 0,01 · 0,1 · 1 · 10 mm · Dauer (`lib/jog.ts`; 100 mm, the
  handwheel, the joystick, single axes, unlocking, the park position and the macros are "Mehr
  Optionen"), quick actions as holds with their reasons (`quickReason`; "Werkzeugwechsel" is a fourth one
  that exists only while a tool change position is stored – `goToChange`, up to the safe height first, like the park
  place; the cards "Parkposition", "Werkzeugwechsel-Position" – the same `settings.toolChangePosition` as Einstellungen →
  Werkstatt – and **"Merkpunkte"** (`WaypointsCard`, `lib/spots.ts`: up to 12 named machine X/Y places in
  `settings.waypoints`, the same name moves the place, `goToWaypoint` lifts first) are "Mehr Optionen" of the jog panel). **Every way of jogging
  goes through the one action layer `store/jog.ts`** (`jogStep`, `jogHold`, `jogStop`, `jogFine`,
  `jogStick`…): buttons, keys, gamepad, handwheel, joystick and the mouse wheel never call the
  machine's jog functions themselves. The layer sends a jog only while the machine takes one,
  remembers the axis moved last and registers whatever is held in `lib/holds.ts`. The mouse wheel
  jogs fine (never coarser than 0.1 mm) only while the mouse button is held on its field
  (`WheelFine`) – a wheel that just turns moves nothing. **A step jog counts its absolute target from a report
  that is not older than the last move** (`store/machine.ts` `jog`): where the machine still moves, or a move or stop
  of the app's own went out after the last report (`reportOld`), the step waits for the next report at rest
  (`atRest`, 1.5 s, then the hint `drive.notAtRest`); `jogEpoch` makes "Jog stoppen", NOT-HALT, PAUSE, stopping the
  job, a goto, a reset and an alarm drop a step that waits.
- Messages (DESIGN.md §6.3; pure `lib/messages.ts`, `store/messages.ts`, `components/Messages.tsx`):
  five levels. An `error` line of the log is a **warning** (toast, acknowledged in the centre,
  blocks nothing); a few `info` lines are an **information** (a toast that goes) or a **hint**
  (stays in the centre, no toast); the machine's alarm state is a **fault** (it cannot be
  acknowledged, it goes when the alarm goes, and offers its way out); a connection lost during a
  job is the one **critical** message (`CriticalLayer`: red, over the whole work area, **not
  animated**, acknowledged where it shows). Every message has name · cause · effect · next step and
  the controller's code small behind it: `addLog(kind, text, key, code)` passes the message key,
  and the key's group (`groupOf`) gives cause, effect and step from `messages.groups.*` – **a new
  `addLog('error', t('x.y'))` passes `'x.y'` as its key** and gets a group if none fits. The centre
  opens from the status bar's flag as a dialog in the dialog layer (never over an open dialog:
  `openCentre`); the same list is the history under Service & Diagnose → Meldungen. A toast never
  takes a tap (`pointer-events: none`).
- **Diagnostic report and what is kept with a message** (Service → Meldungen, "Diagnosebericht speichern"; pure `lib/diagnostics.ts`,
  collectors `store/context.ts` and `store/diagnostics.ts`): one text file (`lowrider-diagnose-<date>-<time>.txt`, `REPORT_FORMAT`) with the
  device, the Pi's last health answer, the machine and the way to it, a **picked** list of settings (never the document), the messages
  of this session and – apart – the ones the history kept from before a reload, and the last 200 lines of the machine's log
  (`>` sent, `<` received). **It only reads the stores** – no command, no request to the Pi (it works during a job and without the Pi, and says
  what it does not know, e.g. the free space of the SD card). **It is always German** (a log file, not UI) and holds no credentials: `redact`
  takes the value out of `name=value`/`name: value` for password, psk, secret, token, credential, authorization, api key, user:password in
  front of a host (with or without a scheme) and every string the app holds itself (`heldSecrets()`: the login token of the Pi); the value of
  a **setting that holds a credential** (`$Sta/Password`, `$AP/Password`, `$Notification/T1|T2` …) is the rest of the line, because FluidNC
  takes a passphrase of several words as one value (also the other spellings: `[ESP101]…`, `$ESP106=…`, `$Notification/Setup=…`, `[ESP401]P=…
V=…`); the login of an address ends at its **last** `@`; a name counts as a word of its own (`Passmarken` and `compass` stay); **no look-behind**
  in these patterns (an iPad with a Safari before 16.4 could not parse the single script of the app; a test reads the source for it) and a log
  line is cut to 2000 characters before it is redacted (the patterns grow with a line that has no spaces) – an allow-list
  for what is collected, a deny-list as the last pass over the whole text, applied to a log line _before_ it is cut;
  `test/diagnostics*.test.ts` and `e2e/diagnose.spec.ts` put a token and a passphrase into the log and look for them.
  **What it still cannot know:** a credential that is typed in a form that names it nothing (`$Hostname=…` is no secret, a password sent as
  plain G-code text would be) – the report is read by a person before it is passed on. Each warning, fault and critical message keeps its **`context`** (`Message.context`: facts about the machine and
  the way to it, the last lines of the log before it, ≤ 8 + 6 lines of ≤ 120 characters; `validMessages` drops a broken one and loads old
  messages without it) – the log is gone after a reload, the message is not. "Letzter Bedienbefehl" is only what `command()` sent (screens,
  console): the app's own `$SD/List` and the status stand in the log lines, because routing them through `command()` would show them as the
  jog panel's result; the message made from an `error:n` line says nothing of how the command ended (the line that answers it is only now
  arriving – the lines before it show it). **A rejected command that is the controller's file system** (`error:60`–`70`, `82`, `83` =
  `isFileSystemError`; `errorClass` in `lib/messages.ts` says `card` for 60 – listing the card fails at mounting it – and `file` for the rest (62 is
  raised when a directory is made; the others happen to one file, also in the controller's flash through `$LocalFS/…`)) is not told as a bad line:
  the card has its own effect and next step (`messages.rejectedSd.*`: jobs from the SD card do not start, streaming goes on; FAT32, not exFAT /
  reseat / config.yaml `sdcard`), a file the neutral `messages.rejectedFile.*`. **A failed listing of the card is one warning, not two**:
  the warning made from `error:60` is about the card already, so `refreshSdFiles` adds `files.listFailed` only where
  `sdListNeedsWarning` says so (no answer at all, or an error that names no card – a file error, a rejected line). `FluidNCConnection`
  takes a **text** frame that starts with `error:` for a WebUI meta message and drops it – the controller's output comes in binary frames
  (the e2e fake and the scripted socket's `replies` in `test/link.test.ts` do the same); only the controller's answer or its silence counts – a
  refusal on this side (a device that only watches, a job that runs) sent nothing and says nothing of the card, and keeps the list that was read
  before, while a failed listing **forgets** it (`sdFiles` null: a stale list would show files that cannot start, and the upload check would
  trust it). A card-less Jackpot still warns **once per listing** – every time the SD card card shows (it lists on every mount: opening Job
  or Fräsen, "Aktualisieren", after an upload), not once per connect; messages are not deduplicated. The error table `ERROR_CODES` follows FluidNC's `Error.h`
  (read from its main branch on 2026-11-25: no 71, 81 is a setting string, 82/83 are file system). A move that was not carried out
  (`photomap.scanFailed`, `calibration.moveFailed`) is group `motion`, not `camera` (`calibration.noRoom` and `.outside` are the reasons themselves and
  stay with the measuring). The message about a failed link is made _after_ the link state is set, and the connection is set to `disconnected` in
  the same step as `lostInJob` – a message keeps the state as it is when it is made. A link lost after it was up names the
  Pi (`viaFor`: the series is cleared by a successful connection, the address typed is the fallback).
- Why a control is disabled (§6.2): the new parts wrap it in `Reason` (`ui/tooltip.tsx`); everywhere
  else a disabled `Button` carries `reason` (a text, or the two general ones `machine` / `missing`)
  and a disabled `HoldButton` says what the machine's state has against it by itself
  (`lib/reason.ts`). `ReasonLayer` shows the reason on a tap, without wrapping anything: a disabled button has
  `pointer-events: none`, so the hit test skips it and the layer finds it by its box among the disabled controls
  (`disabledAt`, under the conditions in its docblock) – measured by touch for undo, the bar's reset and the closed depth,
  **not for a `HoldButton`** (read, not run), nor in Safari. A closed number field is the exception that wraps: `NumberField`
  puts `data-reason` on a span around the input (no `Reason`: a disabled input hands its wrapper no click on touch, and
  the bubble opened above the field is cut off by the panel). `reasonPlace` keeps the hint below the status bar, so it
  never covers PAUSE or NOT-HALT.
- Hiding rare functions ("Funktionen", `components/FeaturesCard.tsx` under Einstellungen → Maschine; pure `lib/features.ts`,
  gate `components/Feature.tsx`, setting `settings.hiddenFeatures`): the series on blanks, jigs with printed tags and the macros
  can be hidden – **their entry points only** (the series card in the CAM, the jig offer and list in the Job, the macro buttons
  of the jog panel and the macro editor); the code, the stores and **the background services keep running** (the tag poll of
  `startJigs` included). Not on the list on purpose: flipping and sections (their readiness points can block the start) and the
  material (the source of the cutting values). **A hidden function is shown anyway while its flow is under way** – read from the
  one readiness list (`series`/`jig` points, `featureShown`) – so a locked start always has its card. In the quick search every
  entry that leads to such a function has `needs: '<id>'`: while it is hidden `goTo` lands on the switch (`NEED_FALLBACK`,
  anchor `features`) and the row says so (`find.needs.*`); `runCommand(id, features)` takes the shown set from the palette
  (`store/find.ts` stays free of the machine store). A new rare function: add it to `FEATURES` and `UNDER_WAY`, wrap its entry
  points in `<Feature id>`, give its search entries the need – `test/features.test.ts` holds the entries against their anchors.
- **State on the Pi** (settings, calibration, places, macros … – "Einstellungen und Messwerte auf dem Pi"): the app keeps
  what belongs to the machine in the browser as before **and**, while a companion answers, in one document per key on the Pi, so
  every device finds the same. Companion: `src/state.ts` + `/api/state` (GET all, `PUT /api/state/:key` with `{baseRev, data}`; the
  companion counts the revision – never the Pi's clock – and refuses a write from an old one with 409 and the current document;
  the document is bounded to 512 KB and the request to 1 MB _before_ it is parsed (`bodyLimit` of the route; the rest of the API
  takes uploads); `state: true` in `/api/health`; the daily backup covers it, it lives in the `documents` table). App: pure
  merge in `lib/stateSync.ts` (`merge3` by top-level key: what only one side changed goes to the other; both changed → the
  winner's, **but inside a document of fixed keys one level deeper** – the camera's calibration of one device is not lost to the
  other's switch; **a key the Pi's copy lacks is unchanged, not removed** – an older app wrote it; only a document of free keys,
  the learning, loses one), the engine `store/stateSync.ts` (`syncOnce`, `startStateSync`: a change goes out after 0.8 s, the Pi
  is asked every 30 s, when the page comes back and when the companion answers; offline everything goes on and is caught up) and
  the documents `store/stateSlices.ts` – a `Slice` each: `settings`, `clamps` (fixtures and their frame, not the job's setup),
  `toolReference`, `macros`, `learning`, `profile`. **The companion's `STATE_KEYS` and the slices are one list** (a test compares
  them). Rules that hold: **a slice has `keys`** – of a Pi document only these are looked at, **any other key (a newer app wrote
  it) is carried along untouched** (`split`; the base and the comparison use the same projection, or every round would write);
  **what the Pi has is compared by content, never by its revision number** (a Pi restored from a backup counts again – an older
  state is taken and said, `sync.rewound`); **what belongs to a device alone is not synced** (`LOCAL_SETTINGS`: address of the Pi,
  browser notifications, screen keeping, **language and expert functions** – a change of the language restarts the whole screen,
  not something to happen under another's finger; `LOCAL_CAMERA`: picture source and stream address; what one finger does on empty table, `useUi.oneFinger`, is no key of the settings document at all – it lives in the browser's storage like `aids`, so it needs no entry here); **first contact** (no common
  base) merges against the defaults – the Pi's value wins where both differ and is said (`sync.replacedLocal`), a state that is
  still the defaults is not written; **the Pi's values are taken only where nothing moves** (`safeToApply`: no job under way, no
  hold, no measuring run of the calibration, machine Idle or not connected – otherwise they wait, as long as the Pi's values are
  needed; this device's own changes go out when they need nothing of the Pi's), **and never over an edit made while the Pi was
  written** (the slice is read again before `apply`; the next round merges); a failed `apply` puts this device back and records
  nothing; **nothing from the Pi is trusted**: `accepts` runs before a document goes in or out – the settings must be of the
  right kind per part (`shaped`: no camera that is null), have a camera with its numbers (or the defaults would fill a gap and
  throw a calibration away), and `insane()` holds places, the safe height (upper half of the Z travel), spindle, camera, the
  measuring runs (points 2–8 = `POINTS_MAX`, the plate's pitch, dots and dot diameter …), the corner plate and the recording to the ranges the cards allow; the profile needs real
  kinematics and controller (`parseKinematics`/`parseController` – a `kinematics: {}` crashed every screen that reads
  `axes.x.maxRate`); the learning factor 0.5–1.5; **macros from the Pi run as text on the machine, so they are said**
  (`Slice.announce` → `sync.macrosFromPi`, a hint that stays in the centre). **A document that stays refused** is said once per
  revision (`sync.refused`), blocks no other document and not the log, and has a way out: in the connection card a hold writes this
  device's state over it (`overwritePi`) – only where the Pi's document is refused and this device's own is fine. **Per window**
  the note of what is known (`createMetaStore`: revision and what both had) is read from the browser once and then kept in memory
  and written through – two windows of one browser each follow the Pi instead of passing one note back and forth, and a browser
  that stores nothing still remembers until the page closes. **A simulator is no machine**: nothing is exchanged while it runs;
  the state from before is kept in the browser (`createKeep`) and put back when it ends **and at the next start if the page was
  closed in it** (`Slice.restore`: the profile goes back to the placeholder), taken only where a Pi is configured. **How a round
  ends** is the worst of its documents (refused › failed › deferred › ok); a Pi that answers with an error is `failed`, not
  `offline`; a log of measurements that did not come through is no `ok`. The **log of measurements**
  (`lib/measurements.ts`, `store/measurements.ts`, card `MeasurementLog` under Service → Kalibrieren, companion library
  `measurements`): `record(kind, values)` at every calibration, camera scale and offset (also the one set by a tap on the picture),
  grid, backlash, tilt, ruler check, tool reference and **every correction written to config.yaml** (the calibration, the config
  editor, the limits card: old and new value – the only trace of a change to the machine, except a write that failed half-way);
  the same numbers of the same kind within a minute are one entry; not while a simulator is the machine; a time is only what
  `toISOString` writes; union by id with the Pi (`syncMeasurementsDue`: at the first round, when an entry did not reach the Pi,
  and every ten minutes – the Pi is asked every 30 s, the log not; what the Pi lacks is **sent before** its entries are taken in;
  every request has a time limit); the companion checks an entry (`validateMeasurement`: a few names with numbers, texts or
  flags) and keeps the latest 5000. Per device stay: the photo map, the recent jobs, running flip and sections flows, the look of
  the app. A new setting of the machine needs nothing (it is in the settings document – but give a number a range in `insane`); one
  of the device goes into the local lists; a new document is a `Slice` (with `keys`) plus its key at the companion. **Known and
  accepted:** the state, the libraries and the relay need no login and the companion answers CORS `*` (as before this feature – the workshop network is trusted; the login protects only update, power-off and itself), so any
  page the operator opens could write the state – and, the same way, set the camera's exposure and gain (`/api/camera/controls`: the whitelist of
  picture controls and the ranges the camera reports are the limit); probe, hole, tag and tool-length results are not in the log yet.
- **Login and update of the Pi** (`docs/update-konzept.md`; companion `src/auth.ts`, `zip.ts`, `release.ts`, `updater.ts`, `version.ts`,
  `scripts/pi/{setup.sh,lib.sh,guard.sh,update-pi.bat}`; app `store/piLogin.ts`, `store/piUpdate.ts`, `lib/piUpdate.ts`,
  `components/PiAccessCard.tsx`, `PiUpdateCard.tsx`, under Einstellungen → Verbindung). **What the login protects** – and only this:
  loading code onto the Pi (`/api/update/*`), powering it down, and the login's own administration; libraries, `/api/state` and
  the FluidNC relay stay open (protecting them would stop every device that has not logged in from saving its settings). A device
  types the **Pi code** (12 characters, made at the first start into `data/pi-code.txt`, mode 600, shown by `setup.sh`) once and keeps a
  **token** (the Pi keeps only its SHA-256); the app holds it under its own storage key `lowrider-control.piLogin`, **never in the
  settings** (they sync to the Pi and every device), bound to the companion's address and sent to no other (`tokenFor`,
  `companion()`). Five wrong tries per address in five minutes lock that address, 40 from anywhere lock all. **The update**: the zip of
  `release/pi` (what `pnpm bundle` also writes as `release/lowrider-pi.zip` with its `.sha256` – deterministic, the build is the
  _time of the commit_, never a counter; a tree with uncommitted changes gets the time of the build and `+dirty`, and then is not reproducible) is read strictly (`zip.ts`: sizes bounded before inflating, CRC, plain names, no
  zip64/encryption/links/duplicates), mapped by a whitelist onto fixed names (`release.ts`; `setup.sh`, `lib.sh`, `guard.sh`, `health-gate.sh` are
  **never applied from an upload**), put beside the running version under `releases/`, **tried** (`node companion.mjs --check`: loads,
  builds its server, answers – no port, no real database – and must be the build its `release.json` names), and only then
  `current` is swapped atomically (symlink + rename); `previous` is the way back. Before: a copy of the database _now_
  (`runUpdateBackup`; refuses when it cannot), `busy()` (a browser on the relay – the app closes its own connection first and asks again –
  or a recording), the setup level (`SETUP_LEVEL` in `setup.sh` = `version.ts` – a test holds them together; a version that needs
  more is refused: that one goes through `update-pi.bat`). The new version confirms itself after 30 s up (`LOWRIDER_CONFIRM_MS`);
  until then `trial` exists and **`guard.sh` (ExecStartPre, must always exit 0)** counts starts and, at the third without a
  confirmation, points `current` back at `previous` (**`health-gate.sh`**, `ExecStartPost`, exits 1 while a trial exists and the companion does not answer in 30 s, so systemd restarts it and the guard counts that start too – the hang case; whether systemd restarts after a failed `ExecStartPost` is **not tested here**) – at once when `current/companion.mjs` is missing or empty (a power cut; the updater
  writes files with fsync and swaps `current` first when rolling back, and the confirmation takes the same lock as an apply, so a
  half-made `.incoming-*` is never cleared under it). The app waits (`waitForRestart`: the process must go away – it answers with the
  old build for a moment – and then answer with the new one; another build after that means the guard took it away). **Layout is
  `scripts/pi/lib.sh`** (shell functions, tested under `set -euo pipefail`): `setup.sh` migrates a flat setup into a release
  (a copy; the flat files go only after the health check passes), keeps the Jackpot and camera values and unknown lines of
  `/etc/lowrider.env`, switches back and says so loudly when the new version does not answer, and prints the Pi code last. **What
  could not be tested here (one list, the same in `docs/update-konzept.md` and decision 41):** systemd itself (`ExecStartPre`,
  `ExecStartPost`, `Restart=always`, the exit code of `systemctl restart` after a failed `ExecStartPost`, `TimeoutStopSec`), the
  flow of `setup.sh` between its early questions and its end (packages, `sudo`, `visudo`, `raspi-config`, NodeSource, the services,
  the health wait and the switch-back – a reviewer ran it against stubs and a self-made fake systemd, no more), `scp`/`ssh` and
  `cmd.exe` reading the bat (the bat is only checked as text), the Pi, and the app's client against a real companion (the e2e uses
  a hand-written fake Pi, `pi.test.ts` plain `fetch`). `apps/companion/test/pi.test.ts` plays systemd with the real bundle, `lib.sh`,
  `guard.sh` and `health-gate.sh`. The code and the token travel in
  clear over http: they keep other web pages and guests out, not someone who reads the WLAN; where the service user may `sudo`
  without a password, the Pi code is root on the Pi. `update-pi.bat` is plain ASCII with CRLF (the bundle makes it so), runs
  `scp` + `ssh -t`, and stays the way when the Pi no longer answers.
- **The camera's picture settings from the app** (Einstellungen → Kamera → "Belichtung und Bild", `CameraControlsCard`, `store/cameraControls.ts`, pure
  `lib/cameraControls.ts`; companion `src/camera.ts` + `GET/PUT /api/camera/controls`, `cameraControls: true` in `/api/health` – the card shows only
  where that is said; `docs/companion.md`): the companion runs `v4l2-ctl -d $CAMERA_DEVICE --list-ctrls-menus` / `--set-ctrl name=int` (`execFile`,
  fixed arguments, no shell, 3 s with `SIGKILL` and a runner of its own that answers `timeout` after 1 s more even when the child does not go – the one queue cannot be held –, one call at a time, ≤ 4 write batches waiting (`MAX_QUEUED_WRITES`, then `rate-limited`), `restore` reads what is stored **when its turn comes** (after a write queued before it), ≤ 12 controls and 4 KB per request, one write batch per 500 ms, `access(R|W)` on the device decides
  `no-device`/`no-permission` – never the message of a set, because uvcvideo answers a set of an inactive control with "Permission denied" =
  `refused:driver`). **Names, ranges, steps and menus are read from the camera, never wired in**; only the whitelist `ALLOWED_CONTROLS` (both old and
  new kernel names) may be set, a value is **refused, never clamped** (`refusal`: range, step grid from `min`, menu entries – sparse –, bool 0/1,
  inactive, read-only), the switches (`MODE_CONTROLS`: auto exposure, auto white balance, autofocus) go first and the list is read again, and the
  answer is the list read again with a result per control – **the read-back is the truth** and what is kept (`store.setSetting('cameraControls')`,
  the companion's own table, **not** a `STATE_KEYS` slice) and put back best-effort at the companion's start (`restoreAtStart`, never awaited, retries
  while the device is missing). The exposure time is shown in ms **only** for `exposure_time_absolute`/`exposure_absolute` (V4L2: 100 µs units);
  every other control shows the camera's own number. In the scan panel "Aus der Kamera übernehmen" reads the camera **at that tap** and fills the
  field only for manual exposure with an active time (`takeover`), only where this device's picture is the companion's stream
  (`streamIsPis`), never silently and never from a typed value. The e2e fake Pi (`installFakeCameraPi` in `e2e/helpers.ts`) runs the companion's own
  `CameraControls` over `apps/companion/test/cameraRig.ts`. **Not verified:** a real camera, `v4l2-ctl` and the permission case on a Pi (the sample
  output is written from the format of v4l-utils 1.22, not captured).
- Rotary axis A: prepared only – the DRO shows A and the jog panel gets A−/A+ (steps in degrees)
  when the machine profile has a rotary axis; nothing else.
- Connecting (`store/machine.ts` `connect`/`link`, pure `lib/link.ts`): a connection is up only once
  FluidNC answered (the library sends `?` at open and waits up to 8 s; `ConnectError` says
  unreachable / closed with code and reason / silent). A failure names the missing device: the Pi
  (`pi`), FluidNC behind the Pi (`relay` – the companion closes with 1011 `FluidNC unreachable: <url>`)
  or FluidNC typed in directly (`direct`); one warning per series (`link.*`, groups `linkPi` …).
  Outside a job the app tries again by itself (2 s → 30 s, `retryDelay`) while `autoRetry` is on
  ("Aufhören" switches it off, remembered); `mayRetry` refuses during a job and while
  `link.lostDuringJob` is set. A reconnect only asks (`?`, `$I`, `$G`, `$#`). The relay drops
  commands sent before FluidNC is there (only a status query waits). **Relay stamps are opt-in per client**: the socket
  through the Pi is opened with `?stamp=1` (`socketUrl`; the typed address stays what `isRelayUrl` compares), and only
  then the companion sends a `STAMP:<mono>:<wall>` text frame (the Pi's CLOCK_MONOTONIC and real time in ms) right before
  each message of FluidNC – every other client sees byte-identical frames as before, because an older app glues an unknown
  text frame onto the next line and loses the report (pinned frame-list tests in `apps/companion/test`). The library
  consumes the frame (`STAMP` is in its meta list, parsed strictly, a malformed one is dropped as meta), keeps it for the
  very next frame only and gives it to the reports that frame holds – the one a line began in, if it is split – as the
  second argument of `status` (`RelayStamp`); the store keeps it as `statusStamp`, set in the same step as `status`, `null`
  for a report without one (simulator, FluidNC direct, an older companion that ignores the parameter). `/api/health` says
  `stamps: true` – and nothing of the Pi's clock (the answer is open to every page; the app compares stamps with the newest
  report's, never with a time from the health answer). The strip scan uses the stamps (one clock per scan, see the photo map below); `docs/companion.md`. With a companion relaying,
  "Über den Pi verbinden" is the one way in the connection card; HTTP uploads go to FluidNC's own
  host (`fluidncHttpBase`), not the Pi. **The status is asked for every `STATUS_INTERVAL_MS` = 100 ms** (10 Hz; `packages/fluidnc-client/src/connection.ts`, the
  default of `statusIntervalMs`; it was 200 ms). It is the one number that everything counted in report spacing derives from: `store/restWait.ts` `REPORTS` =
  ceil(200 / interval) + 1 (3 – the position still has to stand still for 200 ms), the "report that says stopped" term of `store/photomap.ts`
  `restSeconds`/`stopRestSeconds`/`probePauseSeconds` (one interval: the estimates are 0.1 s per stop shorter), `STRIP_POLL_MS` = 2 × interval, the `MiniMap`
  refresh. FluidNC's own auto-report (`$Report/Interval`) is not used (it writes controller settings). `settled()`, `atRest` (1.5 s), `reportOld` and
  `PositionTrack.fit(k = 4)` count no spacing and are unchanged; the simulator answers each `?` itself and the relay forwards 1:1
  (`apps/companion/test/statusRate.test.ts`: 3 devices × 10 Hz for a minute, in node – it says nothing of a Pi). **The relay has no throttle and no
  back-pressure:** every device's `?` goes upstream and every report to every device (+ a STAMP frame), so N devices put N × 10 `?` a second on the Jackpot
  (a viewer beside a scanning tablet: 20 at rest, 25 during a strip run) – unmeasured, open; and the `REPORTS` rule counts reports, not time, so with a second
  device polling the three reports span about 100 ms. The scan trace records twice the reports in a scan by stops (a strip run is unchanged, 15 Hz). What
  the faster status does to the pictures is in "What the table picture paints" above.
- FluidNC's limits ("Grenzen der Steuerung", `MachineLimitsCard`, `store/limits.ts`, pure
  `lib/limits.ts`): max rate and acceleration per axis, read from `$CD`; written only at rest, by a
  hold, with `$/axes/<a>/<item>=<v>` (FluidNC validates; its planner uses the value at once), each
  read back. Kept beyond a restart only where config.yaml can be read byte for byte – through the
  companion (`/api/fluidnc/files/<name>`, `readFlashFile`) or the simulator: the old file goes to
  `<name>.bak`, the new one is `setConfigValues` (fluidnc-client: only the touched keys change,
  golden test) – both uploaded to `/files` and compared. Otherwise the card says "gilt bis zum
  Neustart"; never claim it is saved. The app's jog speed is its own and shows the cap
  (`effectiveFeed`). The simulator caps every move by its max rates like FluidNC's planner.
- Feedback (DESIGN.md §6.2): every control shows a press – `lib/press.ts` puts `data-press` on it at
  pointerdown (capture, passive) and `controls.css` lays `--press-tint` over its surface (both themes;
  NOT-HALT and PAUSE keep their own); `e2e/feedback.spec.ts` checks every visible control. Where the
  effect does not show by itself, the control carries a result mark (`components/Ack.tsx`:
  `useAck` + `AckMark` – busy · done · not possible, shape and word, no toast); a `HoldButton` whose
  `onConfirm` returns a promise shows it by itself (`false` = not possible). Commands sent with
  `useMachine.command` set `lastCommand`; `CommandAck` (jog panel, console) shows FluidNC's ok or
  `error:n` with its meaning.
- The reference plate of the camera calibration (`docs/kalibrierung.md`; pure `lib/calibrationPlate.ts`, card `CalibrationWizard`,
  settings `calibration.pitch/dots/dotDiameter`, defaults = `docs/kalibriertafel.svg`: 19 × 19, 10 mm, Ø 3): the plate is counted **in
  dots, not in mm** (`pitchSteps`: a field is a whole number of pitches within a quarter of one – a print that shrank, measured at 178.6 mm, is still the 18-pitch plate; a quarter is the budget _along_ the move, _across_ it the budget is the tilt: `stepsClear` offers a count only where the first step, predicted as a pure translation, stays nearer the right dot than a neighbour at the card's ±1° – below about 25 pitches between points, which matters for fine-pitch plates; `offeredPoints` offers 2…8 points
  where `n − 1` divides both fields in pitches – a stored count that is not offered stays shown and warned, never changed silently;
  hand-made fields are **warned, never blocked**). The field follows `(dots − 1) × pitch` only while it still is the plate's – and
  only while that is a place of a table (`PLACE`). **`precise` defaults to false** (a print is trusted for its angle only); a stored
  calibration **without `pitch`** (older browser state or Pi document) is flipped to false **once** (`normalizeCalibration`) – the safe
  direction, the operator can switch it on again. `normalizeCalibration(…, heal)`: the device's own storage is healed, **a Pi document
  is not** (`settingsFrom` passes `false`: only what it lacks is filled in, an out-of-range value stays for `insane` to refuse – the
  card's ranges are exactly `insane`'s, a test holds them together). The dot-size hint ("Kamera-Maßstab prüfen", > 10 % off) and the
  room hint **never gate a button**; the run itself refuses _before the first move_ where the machine is homed with soft limits and the
  field does not fit the travel (`gridShortfall`, from the corner dot towards +X/+Y, 0.3 mm approach, **room at both ends of both axes** = max(5 mm, 5 % of the larger field): a plate askew by 1° puts points below the first dot too, and the first dot is not under the crosshair – the log says
  `calibration.noRoom`, not "no marker"); not homed means not checked, and the card says so. The room hint hides while a task runs (the machine then stands wherever the run is).
  **A settings document from before the plate is read the way this app reads its own storage – on both sides of the merge:**
  `Slice.upgrade` (`store/stateSync.ts`; the settings slice maps `calibration` through `normalizeCalibration(…, false)`) is applied to the
  base and the Pi's copy _before_ `merge3`, so the one-time flip of `precise` is no edit of this device's that could override what another
  device set on the Pi meanwhile (the early-exit comparisons stay on the raw documents, which is what writes the flip back once). And
  `merge3` takes a sub-key the other copy lacks, inside a part both sides changed, as unchanged (as it does one level up) – a device with
  its own plate numbers does not lose them to a copy that predates them. The e2e rig believes 18 px/mm while it
  really is 20, which is why the size hint is exercised with explicit diameters there.
- **The photo map and scanning** (`store/photomap.ts`; pure `lib/mosaic.ts`, `lib/register.ts`, `lib/strips.ts`; the tests lay pictures
  of a made-up table, `test/synthetic.ts`, and compare with it): the map is **blended, not cut and pasted** – `Mosaic` keeps RGBA per
  chunk plus the summed weight per pixel; a frame counts 1 over its trusted middle (`CROP`, 70 % – what `planScan` plans its overlap
  with) and falls smoothly to 0 over the rim outside it (`edgeWeight`, `RAMP`), pixels where frames meet are the weighted mean, a frame's
  brightness is matched to what lies there (`matchGain`, ±20 %) and the camera's vignette is taken out (`FlatField`: radial and
  monotone, never a gain per cell – an edge of the board in every frame must not become a gradient). **A pixel is "covered" (alpha 255, the
  only kind `mapPicture` trusts) from `COVERED` of summed weight, and a test holds every pixel inside a scanned area – turned camera,
  vignette – to it**: tie the planning crop, the weight profile and `COVERED` together or the finders lose the rim of the scan (the series
  spec found it). `MEMORY` caps how much earlier pictures weigh, so a newer picture of a place takes over within a few frames. The chunk
  canvases only show the pixels (`putImageData`); a stream that cannot be read (another origin without permission) falls back to the old
  hard crop and cannot be scanned in strips (`stripsNeedPixels`).
  **Two ways to scan an area** (`scanArea(area, { precise })`, this device's choice in the panel `mode` · `tempo`, kept under
  `lowrider-control.scan`, never synced; **the default is by stops** – "In Fahrt" is opt-in): **by stops** (one picture at rest per
  point – `planScan`; what the series flow always uses, `precise: true`) and **in strips** (`planStrips` along the longer side, side by
  side as the rows of a scan by stops so the same coverage holds, a row run in segments of at most `MAX_STRIP_MM` = 400 so a scale error,
  the pictures waiting in memory and what one failed link can cost stay small; null – and then by stops – where the area is shorter
  than `MIN_STRIP_FRAMES` pictures). A strip: hop to its start, a **picture at rest** (the start anchor), a **`$J=` jog** (`jogMachine`:
  ends cleanly with `jogCancel`, a G1 move could not be stopped without a reset) along it, a picture at rest at its end.
  **The clock is no ruler**: the reports come every 100 ms (`STATUS_INTERVAL_MS`, 10 Hz; a run on the Pi's clock asks for 5 more a second, `STRIP_POLL_MS` 200 ms, so about 15 a
  second – the rate the figures of a Pi-clock run below were measured at, when the interval was 200 ms and the extra poll 100 ms; a run on the browser's clock has only the regular poll: its figures
  were measured at 5 reports a second and not again at 10), the camera's picture is late by an unknown time and the network jitters –
  10 ms is 0.5 mm at 50 mm/s – so `PositionTrack` (a line through the nearest reports at the time a picture was *first seen*,
  `FrameWatch` on every screen frame; lag `stripLag`, learned from the strips with `lagFromCorrections`) is only the first guess, and
  `solveStripSteps` places the pictures by what they show: each is registered (`registerShift`: normalised correlation of grey windows
  on the map raster, ±(2 + 0.06·speed) mm along the strip, 0.5 mm across, texture taken out by `highPassFrame` once per frame – **not**
  per window: a per-window mean moved with the edge of the valid region and biased every link by 1–4 %) against the one before it, **in
  both directions** – from the start anchor and from the end anchor. **Strict, in the order of what can go wrong:** two pictures are
  compared only where the clock already puts `LINK_MIN_OVERLAP` (35 %) of their trusted middles on one another and at the shift found
  (two that hardly meet agree on any repeating texture, wherever the shift that makes them meet is), the window holds both pictures
  *and* the room to move one against the other, shifts that leave little overlap still count as *other answers* (`weak`) so a repeating
  texture cannot win by having the true shift just below the floor, and a link needs a peak clear of the edge of the search, a second
  peak `minMargin` below it, enough texture and a correlation of `LINK_MIN_SCORE` (0.8 – a fainter link may be right but its shift is
  noisy, and a wrong place on the map costs more than a picture taken again). A picture both chains reach is placed at their blend by the
  distance along the strip, judged on how far it is from the chains' **common offset** (a scale error of the camera or the machine drifts
  both alike by error × length – the blend takes that out exactly; `MAX_SCALE_ERROR` 0.5 % is what a calibration may have, beyond it
  nothing both chains vouch for is placed; 0.5 mm from the common offset); one only one chain reaches is placed by that chain. **The
  lag is measured first**: until it is known (`lagKnown`; reset when the camera's source or stream changes) a short slow probe (≤ 110 mm
  at `PROBE_SPEED` 12 mm/s, where the clock's error is smaller than half a dot of the precision plate) runs before anything else; if it
  cannot be fitted – or a later segment's predecessor could not (`poor`: ≥ 6 pictures, fewer than half placed) – the run is **given up
  before the next jog** (`gaveUp`, store `stripsBad`: the panel says so, the estimate switches to stops, the next scan goes by stops
  until "In Fahrt" is chosen again), so a table without texture costs the probe and one segment, not the scan. **A segment is laid down
  only when its end anchor is in** (blended pixels cannot be taken back) – `solveAndLay` runs in slices (`turn()` after every link
  *and* every laid picture: PAUSE and NOT-HALT must never wait for it) while the machine hops to the next segment – and **what the strips
  left out is scanned by stops afterwards** (`holesIn`, `stripsRefill`; not for an area the map cannot hold – more chunks than
  `MAX_CHUNKS`), so a table with too little texture ends as a slow scan, not a wrong one. A scan ends on `cancelScan` (jog cancel), on a
  hold or an alarm (`held`: nothing more is sent, the operator decides – a resume finishes the jog) and on a lost connection; `ScanStats`
  (`scanStats()`, also `window.lowriderMap` for the tests) says what a scan did, per segment. The simulator's camera can be made late,
  unsteady and out of focus unseen by the app (`window.lowriderCameraLag`: `ms`, `jitterMs`, `blurPx`); `e2e/strips.spec.ts` scans the plate
  in strips with a lag of 0.3 s ± 40 ms and holds each dot to where a scan by stops puts it, in both directions, ends a scan by cancel and
  by PAUSE, and gives up on a board out of focus. **Measured on the simulator** (stock LowRider values): the time model
  (`scanEstimate`: trapezoid times with the machine's acceleration, one rule for both ways) reproduces a scan by stops of the demo's
  725 × 290 mm area to 2 % (202 s against 198 s – measured BEFORE the scale probe; the estimate now adds the probe's stops, and that sum was held only on `restwait.spec`'s 8-picture scan: 29.9 s promised against 27.2 s taken, 9.9 % over, tablet, one run at the 10 Hz report rhythm (30.4 s against 27.6 s, 10.1 %, at 5 Hz) – the gate is 15 % and does not tell the estimator's 0.8 s from none – `scanScale.test.ts` recomputes the sum with the seconds passed in, the app's `PROBE_ESTIMATOR_SECONDS` is pinned by no test; the big area was not measured again, and its 202 s against 198 s is of the 5 Hz rhythm – the estimate has been 0.1 s per stop shorter since); in strips it forecasts about ×1.5 at "Normal", ×2 at "Schnell" there, nothing at
  "Sanft" or for areas under about 300 × 300 mm. **What the code cannot do and the tests cannot show (one list):** a table that
  repeats itself with a pitch the clock's error can cover (a pattern of about 10 mm or less seen through a search of ±5 mm) – one
  picture off by a period is placed a period away, and both chains agree, because they share the clock; a plain board with no
  texture (the simulator's board in the demo scene: the run is given up there); a real camera's lag and its jitter, rolling shutter,
  exposure time and the motion blur at speed, a real controller's report timing and its feed hold during a jog (Grbl-family firmware
  ends a jog on a hold as Idle, the simulator as Hold – both end the scan), a real table's texture. Hence "In Fahrt" is opt-in with both
  estimates side by side, the series flow stays by stops, and `docs/scan.md` says how to check a strip scan on the machine.
  **One clock per scan, the Pi's or the browser's – never a mixture** (`lib/scanClock.ts` pure, `chooseScanClock` in `store/photomap.ts`,
  decided once per scan before the probe run): on **`pi`** the reports are put on the line with the relay's stamp (`statusStamp`, in the
  domain the pictures are stamped in: `mono` for a grab time, `wall` for `X-Timestamp`) and the pictures are the **stamped stream's**
  (`store/stampedFrames.ts`, opened once per scan and **closed as soon as the runs are over** – `closeStream` in `scanArea`: where the probe ends
  the strips (the clock went away, the table gave too little) because the area then goes by stops, after the strip loop – before the last strip
  is solved and before the refill by stops – whichever way the loop ended, and in `finally` for every other way out; between two strips it keeps
  running, because the clock check before the next strip needs a fresh picture; the pictures it kept stay readable and are decoded after the
  close; `e2e/strips.spec.ts` looks every 10 ms at how many simulated streams are open, `lowriderMap.streams()`; `lib/mjpeg.ts`, `lib/frameStamp.ts`) instead of the page's `FrameWatch`
  sampling – during the run only bytes and stamps are copied, `pickStripFrames` chooses the pictures after it (those inside the span of the
  `Jog` reports with the lag allowed for, ≥ 3 mm from the start, `MAX_STRIP_PICTURES`) and `decodeStamped` makes pixels of them one at a
  time with `turn()` in between; the status is asked for every `STRIP_POLL_MS` (200 ms) on top of the regular poll (100 ms; `useMachine.pollStatus`,
  only a `?`) for the run only – 10 + 5 keeps the 15 reports a second a run always had, where 100 on top of 100 would ask a Jackpot 20 times a second, a load nobody measured. Everything after that – anchors at rest, `registerShift`, `solveStripSteps`, the give-up gate, the
  refill by stops – is unchanged. **`browser` is the old path and its code did not change** (`browserCollector` is the moved sampler).
  The Pi's clock is used only if the reports carry a stamp (`relay`), the camera is a stream of the Pi (`device`), the stamped stream opened
  and gave a picture (`stream`, with the failure code in `clockDetail` – never an address) **and** one picture of it can be made into pixels by this
  browser (`picturesDecode` in `store/photomap.ts`, asked once at the choice before anything moves, `decodable` in `clockFromStream`; else `stream` /
  `no-decode` – or the probe would get no pictures and `stripsBad` would blame the table) **and** the newest picture's stamp lies within
  `STAMP_WINDOW_S` (3 s) of the newest report's in the same clock (`window`: a driver that stamps with another clock); otherwise the scan
  runs on the browser's clock and says why (`ScanStats.clockReason`, the log, the panel) – and no reason where no Pi is part of the
  connection. A stream that dies or leaves the window **during** the scan stops the runs before the next strip moves (`clockLost` in
  `lib/scanClock.ts`, asked at the start of every strip **and, where the probe run could not be fitted, once more before that is blamed on the table** –
  a stream that dropped or reports that lost their stamp during the probe are `clockLost`, not `gaveUp`; the refill by stops covers the rest, `stripsBad` is not set).
  **Cancel**: `cancelScan` also closes a stamped stream that is still being opened (`opening`, handed out by `openStampedStream`'s `onCreate`), the
  clock choice then says nothing (no log, no `lastClock`), and neither the probe nor `runStrip` sends the hop of a scan that is cancelled. **It compares the newest
  kept picture, so that one must be fresh**: a run keeps pictures `every` seconds apart (0.3 × field ÷ speed: 5 s at 5 mm/s for a field of 84 mm, the demo's – more than the 3 s window), so when
  the run is over the stream's spacing goes back to `MIN_FRAME_SPACING_S` (**`evicted`** – pictures pushed out of the 300-picture ring – is a
  note in the recording, `stamped-pictures`, and refuses nothing: a run keeps ~21 pictures, so it needs a huge frame or a long wait at rest
  to overflow, and then the solver places what is there and the refill by stops covers the start; untested, the simulator never overflows);
  a newest picture older than `STALE_PICTURE_MS` is a stopped
  stream (`stream`), not a clock that left (`window`). **The lag is per clock** (`lagClock`): a scan on another clock than the last
  one forgets it and measures again (also on a change of camera source or stream, as before); the Pi's first guess is 0 and its limits
  are `PI_LAG_LIMITS` (−0.5 … 1.5 s) because a report is stamped when the Pi *received* it, a little after FluidNC measured, so the lag
  between the two stamps can be below zero. `ScanStats` says `clock`, `clockReason`, `clockLost`, `stamp`, and `timingNoiseMs` – the spread
  of what the single pictures imply for the lag around its median, which no constant takes out (`timingNoiseMs` in `lib/strips.ts`). **The
  panel** names the clock of the last scan in strips and why not the Pi's (`lastClock`) **in words** (`lib/clockText.ts`: a German sentence for
  each reason at the choice, other sentences for a clock that went away mid-scan – "not connected through the Pi" is not true then –, the
  stream's failure code as a cause, `no-decode` as "the pictures cannot be made into pixels", the stamp's header as "capture time of the camera
  driver" …; the raw code or header is shown only beside it, in the mono face at the panel's own 14 px – DESIGN.md §7 knows no smaller text; `test/clockText.test.ts` reads `StampedFailure` from the source so a new code
  needs a sentence), and has the exposure of the camera (this device's, kept with mode and tempo under `lowrider-control.scan`, 0 = unknown):
  `maxSpeedForBlur` caps `stripSpeed` at 0.3 mm of blur, and where that is below 5 mm/s (the lag cannot be learned slower) the scan goes by
  stops and says so – **and the panel's estimate is then the by-stops one** (the same test, `stripSpeed(tempo) < MIN_LAG_SPEED`, in `scanArea`
  and in `PhotoMapPanel`), not "N Streifen" that will not be run. **The simulator's Pi** is
  `window.lowriderPiClock` (`PiClockSetup` in `sim/index.ts`; undefined by default = the simulator as it was): a Pi clock `offsetMs`
  hours ahead of the page's (7.2 million ms in the tests, so any mixing fails loudly), every message of the simulated controller late and
  uneven on its way to the page (`linkMs`, `linkJitterMs`, in order), a `STAMP:` frame before each (`stampLagMs`, `stampNoiseMs` are what
  stays in the stamp), `stamps: false` for a companion that stamps nothing (switchable while a scan runs: the stamps are lost mid-run), `undecodable: true` for pictures this
  browser cannot make pixels of, and `simulatorFrameSource()` – the camera's pictures at the true
  moment (the machine is caught up to it), stamped to the millisecond with `frameStampNoiseMs`, `frameClockOffsetMs` for a driver with its
  own clock; the camera's browser-side lag (`lowriderCameraLag`) touches neither stamp nor picture (`window.lowriderMap.stamp()` is the newest report's stamp, for the tests to wait for). `test/stampedPath.test.ts` drives the real chain end to end – a synthetic ustreamer stream with the header names of several versions through
  `openStampedStream` (fake `fetch` body, the real parser), the real `stampedCollector` (exported for it: its store subscription, the span of
  `Jog` reports, `pickStripFrames`) and `decode` with a fake `createImageBitmap` and a fake canvas – and says what it does not reach: a real
  browser's `fetch`/CORS, a real JPEG through a real `createImageBitmap`, the pixels of `readFrame`, the recording branch. `e2e/strips.spec.ts` holds the Pi's
  clock to the plate like a scan by stops, compares it with the browser's on a bad link and camera (numbers in `docs/scan.md`), and
  checks the fallback. **What stays and cannot be tested here:** the jitter of the Jackpot→Pi WLAN hop and FluidNC's own sampling and
  send time (both in the report's stamp), the V4L2 driver's buffer timestamp semantics, ustreamer's 1 ms resolution, a Safari on the iPad
  that may not stream a fetch body (then `stream`/`no-body-stream`, the browser's clock), the camera's own constant latency (learned),
  and which ustreamer version the Pi runs – `docs/scan.md` gives the two commands that tell. **Not told apart:** a stream whose first picture decodes and
  whose later ones do not (the probe then gets few pictures and sets `stripsBad`, as for a table with nothing to fit by) – only the picture the choice decodes is checked.
- **The wait at a stop is adaptive – where the pictures give evidence** (scan by stops, `stopAt` in `scanArea`; pure `lib/calm.ts`, `store/restWait.ts`
  `RestWaiter`/`Eye`): the picture is taken once the reports (`positionCalm`: three Idle reports within 0.02 mm – `REPORTS` = ceil(200 / `STATUS_INTERVAL_MS`) + 1, the same 200 ms of standing still that two reports 200 ms apart were) *and* the picture are calm, not after
  `settleMs + FRAME_LAG_MS`. **Evidence rule – all of it, else the fixed pause exactly as before:** the picture is looked at every 25 ms at its own
  resolution (five 48 px patches, block-averaged); only a **new frame** counts (it differs at all from the one before – a sensor has noise, a re-shown
  or stalled picture is identical, so a camera without noise, the simulator's default, is no evidence); the move must have shown in the pictures
  (`account().moved`); the last ≥ 150 ms must hold ≥ 3 new frames within the noise of the newest, which must be fresh (`calmNow`); and not before the
  flush time learned on the first three points (`FlushLearner`: machine reports rest → picture final; 0.9 quantile + the margin), which keep the fixed
  pause while they are watched. A picture still changing at the fixed pause (or standing still after changing on a camera that showed noise) is waited
  for – 1.5 s a point beyond the fixed pause (the fixed pause alone missed by 1.8 mm at 0.8 s over a whole table), 15 s a scan for waits that came to nothing; two such points in a row make it forget. **Such a picture (`unsure`) still lies on the map, as before, and is told once per scan** (`photomap.restUnsure`, "n of m pictures …", group `scanTiming`, a warning); **a wait cut short by a cancel or a lost link (`RestResult.aborted`) lays no picture and teaches the waiter nothing** (`stopAt` returns `cancelled`). Unchanged: `precise` scans (the series on blanks – with the panel the only caller of `scanArea`; jigs do not scan), the strips' rest pictures
  (`restPicture`), `<video>` pictures, an unreadable picture, a table with nothing to see. `scanEstimate` counts the pause the last scan applied
  (`stopRestSeconds`, `restMs`). **The pre-stop test** (`e2e/restwait.spec.ts`; simulator camera `noise`, `frozen`, `flat`, `shown`): every picture is
  held, as the app reads it, against where the tool rests (< 0.02 mm) at lags 0 / 0.15 / 0.4 / 0.8 s, a lag that jumps to 1 s at the stop and a camera
  that freezes at every stop. **What that test does not reach:** the simulator shows a lag jump as a stall (its picture time never goes back) and, once `now − lag` has passed it, as *older scenes with fresh noise* – which is a camera replaying an earlier stop. **Measured (the "said once" test prints it): learned at 0.15 s, then 5 s late from the stop of the fifth picture: of 8 pictures 2 were taken as `adaptive` – early, 0.56 and 0.83 s after Idle – and lay 52 mm (one hop) from the tool; the replayed stop satisfied `moved`, calm and the reports, and the bogus flush went into the learner.** The fixed pause would have been as wrong there (the camera shows an old stop), so it is no worse than before, but the evidence rule is not proof against a camera seconds late; the tests cover 0–1 s. The guards `moved`, `positionCalm` (`REPORTS`, `ON_TARGET`) and the learned wait are held one by one by `test/restWait.test.ts` (its `World` has `still`, slow and ringing reports; each was deleted in turn and a test failed), and a plain wait and a calm told by the clock are shown to take a pre-stop picture on the same model – the millimetres once quoted for them came from a one-off run that is not kept. **Limits, the first pinned by a test:** on a learned camera a picture that shows nothing of the move – a board with no texture, or a camera later than the hop plus the fixed pause – is taken at the fixed pause and can be from before the stop; and a camera seconds late can pass an older stop as evidence (above). The app cannot tell either from this stop (Merkliste `tim-j`: the change in the picture would have to be tied to this hop). Numbers and what stays unknown: `docs/scan.md`.
- **The scale of the scanned surface – measured before a scan by stops** (`lib/scaleMeasure.ts` the estimator, `lib/scanScale.ts` the decisions,
  `lib/scaleProbe.ts` the driver, `scale*`/`cameraNow()`/`nominalZ()` in `store/photomap.ts`; `docs/scan.md` "Der Maßstab der gescannten Fläche"): the
  calibration holds at the distance the plate lay at; a Z zero or a stock that moves the surface away makes every shift between two pictures shorter than
  the placement expects (the operator's recording: 237 px where 347 were expected, 0.68 – every feature of an overlap on the map twice). **The one rule:** a
  scan by stops (precise or not) drives to two or three stops inside its plan's hull, takes a PAIR of pictures at each (the stop counts only if the two are the
  same picture within 0.35 px: `steadyPair`; up to two more looks), measures the shift of the content between the stops along X and Y from the REPORTED
  positions (`measureSteps`: a generator that yields in slices of a few ms; the probe's own blocks – preparing a picture, the steadiness check – are tens of ms
  each on the development machine and have a `turn()` and a cancel check after each; the machine stands at rest during every one of them. **PAUSE and NOT-HALT
  during a probe were not exercised** – only a cancel and a link lost are) and, if the answer is clear and outside the dead band,
  **plans and lays with s × pxPerMm**. The probe's hops are the longest whose pair answers every s up to 1.5 **and two coarse steps beyond it** (`hopFor`: the
  estimator refuses a best sample at the last answerable one, `edge-high`, so without the reserve a true 1.5 was refused on the Y hop – `test/scaleMeasure.test.ts`
  recovers 0.55–1.5 at the hops `probePlan` really gives). Never for strips (they read the map's factor where the map has one), **never for a `<video>`** (the browser's own
  camera: `e2e/control.spec.ts` counts the sent moves), never where the plan has no room or the pictures cannot be read – then no extra motion and the
  calibration, said once in the log. The probe pictures are never laid on the map and never go through the `RestWaiter`. **The factor is owned by the MAP**
  (`usePhotoMap.scale` `{factor, z}`, z = the nominal machine Z `cal.focusHeight + wco[2]` – the surface's distance moves with the Z zero, not with the stored
  height –, `cameraNow()` = `scaled(settings.camera, f)`, the same object at 1): `visibleFrame`, `lay` (transform AND extent box), `addPicture`, `solveAndLay`
  and the auto-tiler read it; a picture is never laid at a scale known not to fit the height (`mayLay`); it is **never written to the settings, never synced,
  never touches the calibration** and goes with `clear()` and a changed calibration. What the live picture does (tap tools, series measuring, jig tags, sections,
  outlines) stays on the calibration – the warning says so. **Decisions** (`SCALE_RULES`, each with its evidence in a comment): range 0.5–1.6; two axes must agree
  within 5 % and a correction needs the mean off by 3 % and each axis by 2 %; one axis alone needs 5 %; inside the band the target is exactly 1. **`reconcile`**
  (pure, every cell of the table tested) says what the map does with the outcome: an empty map takes the factor, a map at the calibration is cleared only for a
  clear deviation, a map with a factor keeps it within the band, a map made at another height is always cleared – before the first picture, and a cancelled or
  failed probe leaves the map alone. **The plan needs the factor at once; the map does not:** the factor is set at once, but the clearing, the log lines and
  `lastScale` wait for the FIRST picture (`beforeFirstPicture`, run by `addPicture`/`lay`), and the scan's `finally` puts the old scale back where none was laid – a
  scan that lays nothing (a link lost after the last stop, a hold, a failed move) leaves the map, its scale and the panel's line as they were (the probe also
  ends a scan as failed when the link or the Idle state is gone before anything is decided). A scan passes ITS camera to `lay` (the strip solver's), so a link lost
  half-way cannot lay the rest of a segment at the calibration while it was solved at the map's factor. `clear()` also takes `lastScale` away. **Messages:** an applied deviation is a warning (`photomap.scaleFarther|Nearer`, group `scanScale`; the hint sentence from
  10 % of the percent that is SHOWN); "not measured" (`scaleNote`: `unclear` – the calibration; `kept` – the map's factor, its own line) and "cleared" are lines for
  the log only. The warning says what was measured and that it FITS a surface further from or nearer to the camera than when the scale was calibrated – or a machine
  that travels another distance than reported (the probe cannot tell them apart); the reason groups are `texture`, `range` (edge-low/high: outside what the probe
  answers, 0.6–1.5), `shift` (a picture that moved otherwise than expected, a hop too short), `disagree`, `room`, `unreadable`. A map made at another Z zero
  that takes no pictures says so in the panel (`scaleMismatch()`, a quiet line). **Recording:** `options.scale` `{factor, source, applied, reason}` on every scan (`TraceRecorder.setScale`),
  `probe` pictures (the accepted one per stop – not `rest`/`anchor`), the note `scale`; `meta.camera.pxPerMm` stays the calibrated value and `scripts/analyze-scan.py`
  multiplies by the scan's factor. **Simulator:** `lowriderCameraLag.scale` (default 1, e2e only). Measured: the estimator on the operator's five pictures
  (0.686 / 0.681 / 0.681, every wrong claim on them refused – `test/scaleMeasureReal.test.ts`), the whole probe driver on them (`test/scaleProbeReal.test.ts`: an
  X pair and a Y pair as one-axis probes through the real preparation at k = 1/3 – with the prefilter sized without `k` all three true pairs are refused), the probe on
  the simulator's blanks scene (`e2e/scale.spec.ts`: the factors, the pictures laid, the map made at 0.68 held against the map made at the calibration's scale cell by
  cell, a link lost at the last stop, a Z zero that moved). **Not measured, and limits:** the probe's precision at its short hops on a real camera; a real iPad's run time; the operator's table
  (the ghosts being gone is not shown); one place (the hull's centre) – a bland or periodic spot gives no value; the thresholds rest on five pictures of one
  board and synthetic sweeps; it cannot tell the camera's magnification from the machine's real travel (39 mm moved where 40 are believed is read as 0.975),
  and it cannot fix lens distortion (the outer rim window cannot see a change confined to the ring beyond the 0.7 window: pinned in `scaleMeasure.test.ts`), parallax, a tilted or warped surface or parts at several heights (one scalar per map); **a deviation inside the dead band is not corrected and not warned of – up to about 1.7 mm of doubled feature at the scan's 57 mm step for two axes (3 %), 2.9 mm for one axis (5 %)**; a camera that shows one old frame twice
  looks steady (the steady thresholds, 0.35 px and a correlation of 0.5, were set on synthetic noise and are NOT measured against a real sensor); strips on a surface off by more than 0.5 % still give up (`MAX_SCALE_ERROR`) and the refill by stops lays at the map's factor. Merkliste group
  "Maßstab der Fläche". Tests: `scaleMeasure`, `scaleMeasureReal` (fixture `test/fixtures/scale`: the pictures are the operator's own, kept as 8-bit luminance only –
  the JPEGs are not in the repo, the `.z` files are the source of record and pinned by sha-256; the script in the header documents how they were made and cannot be re-run
  from the tree), `scaleProbeReal`, `scanScale`, `scaleProbe`, `photomapScale` (nominal Z, `cameraNow`, `scaleMismatch`, the calibration change, `clear()`),
  `photoMapScalePanel`, `scanTrace`, `messages`, `e2e/scale.spec.ts`, `e2e/strips.spec.ts` (the recording holds the `probe` pictures, `options.scale` and the `scale` note),
  `e2e/restwait.spec.ts` (the estimate with the probe).
- **Recording a scan for analysis** (`lib/scanTrace.ts`, `store/scanTrace.ts`, the checkbox and the buttons in the photo map panel,
  `scripts/analyze-scan.py`): the lag of the camera, its blur at speed and what the real table gives to fit pictures by cannot be
  tested here, so a scan can be **recorded** and the file worked through away from the machine (`python3 scripts/analyze-scan.py
  file.zip`, needs numpy and Pillow). Off unless asked for, hooked into `scanArea` only – **no motion code of its own**; one recording
  spans several scans until it is saved or discarded (a scan by stops over the same area is the ground truth of the strip scan). One
  zip: `trace.json` and JPEGs (`TraceFile`; 40 MB cap, `dropped` counts what did not fit) holding every status report and every new
  picture of the camera with its arrival time on the page, the jog's send / ok / end, every picture as it was taken (**raw – before
  gain and vignette**, also the ones the solver refuses), the pictures at rest with where the machine reported itself, a dense grey
  series (320 × 240, up to 400 per run) and, per run, what the solver was given and answered (`solved`: anchors, predicted positions,
  both chains). Rules: **during a jog only pixels and stamps are copied** – encoding (`toBlob`) happens after the run, a picture at a
  time with `setTimeout(0)` in between; rAF gaps over `GAP_MS` are logged so stalls show up in the file (they are the recorder's own
  footprint too); **while recording, the run is not given up** (`keepGoing`: the give-up gate would empty the file on exactly the table
  it is wanted for – refused pictures stay off the map, holes are still refilled); the meta holds calibration, picture size, speeds, the
  lag as known, `viaCompanion` – **never an address or a login** (the e2e greps the whole text of `trace.json` – reports, pictures, solved events – and the names in the zip for addresses and login words) – and the user agent; the file contains photos of the
  table and the panel says so. The analyzer reports the rhythm of reports and pictures, stalls, how long a jog takes to start, the
  **lag of the pictures behind the reports from the registered (placed) pictures** – a lag cannot be found from positions that are
  relative within stretches, a steady speed hides it; absolute positions need the anchors, which is what the solver's placements are,
  checked against the pictures at rest – its timing noise, the sharpness by speed (content dependent), what the app could place and
  where the placed pictures really lie against the pictures at rest. `e2e/strips.spec.ts` records a stops and a strip scan with a lag
  of 0.3 s ± 40 ms and the pair was proven on it: lag found 342 ms (0.3 s + the mean of the jitter + the frame), timing noise 21 ms,
  placement against rest 0.03 mm mean, 0.12 mm worst. **A scan on the Pi's clock records both clocks** (still `TRACE_VERSION` 1, the new
  fields optional): `meta.clock` (`pi`, `browser`, `mixed`) and `options.clock` per scan, `stamp` on a report (the relay's mono/wall),
  `pictures` (every picture the stream kept in a run: when the page got it and the Pi's stamp), `stamp` on a `run` picture, and on a
  `solved` event the clock and per picture its stamp and its arrival – so one file gives the analyzer the lag and the timing noise of the
  page's *arrival* times (a report when the page received it, a picture when the page read the stream chunk that completed it – **not** when
  `<img>`/the screen first showed it, which is what a scan on the browser's clock uses) and of the Pi's stamps from the same placed pictures,
  says which scatters less – arrival of bytes against stamps, not a whole browser-clock scan – and reports how unevenly the page got reports and
  pictures against their stamps. An older file, or a run on the browser's clock, has none of it and is read as before.
- **The accuracy check with a rule and the squaring of the gantry** (`components/AccuracyCheck.tsx`, `AccuracySketch.tsx`,
  `CorrectionPanel.tsx`, pure `lib/squaring.ts`): frame of reference everywhere – the same as the test pattern's labels – origin
  at the **front left**, X to the right, Y to the back (Y is the long axis, the Y belts left and right – a LowRider has one rail and rollers on the other side, so the distance asked for is the one between the two belts, where the motors push the gantry; the correction is linear in that distance – 1 % off is 1 % of the correction – and the control measurement says whether it was right), the gantry's ends **X− and X+**,
  "vorne" is where the operator stands. The correction is **electronic**: the pull-off (`pulloff_mm`) of the two Y motors, the
  same as moving a limit switch (`squaringPulloff` in the workshop library: the X+ end runs ahead by W·tan γ, a larger pull-off
  leaves a motor further +Y when homing towards −Y). **Where the direction is decided is `proposeCorrections` – the words are
  made from its `squareness` and `shift` (`squaringStory`), never from a second calculation**, and `test/squaring.test.ts` holds
  the sentence to the geometry (marks laid with the X+ end ahead by a known angle, measured, corrected: both motor sides ×
  both homing directions × both signs; a swapped motor side doubles the error). **What can go wrong is after the write**:
  the six values and the result are cleared when the correction is written (a second "Auswerten" on them would correct the
  corrected config again); the first measurement is kept as `before` in `lowrider-control.accuracy` (a restart, a homing and a
  whole job lie between the write and its control) and survives a reload; **steps tick only from what is seen** – "restart
  and homing" from a homing run (`Home`) or a dropped link followed by a homed machine, watched at module level because homing is
  done from the jog panel which covers the card; before that a pattern's values may be entered, but the correction is **blocked**
  (it would show the old error); the control measurement is judged per metre (`compareSquaring`: good within the ruler's 0.3 mm/m ·
  better · unchanged – did not act · **doubled – the side of motor 1 is the other** · overshot – the belt distance too large).
  Drawings: lines are told apart by **number and line style**, the one being typed is thick as well as blue, every field has a
  small drawing of its own line beside it (so the reference is in view with the number pad open at 800 × 600), motor 1 is filled
  and numbered. The simulator's gantry answers to the pull-offs (`SIM_GANTRY`: belts 1400 mm apart, motor 1 on the right,
  homing −Y; the lean after every homing of Y is its own `SIM_ERRORS.gamma` plus atan(Δpull-off / width)), so
  `e2e/squaring.spec.ts` runs write → homing → control measurement and the wrong-side case on it. **Not covered:** the real
  machine's mechanics (which side motor 1 is on is the operator's answer, the drawing and the doubling verdict are the
  safeguards), and that the simulator does not change its scale when `steps_per_mm` is written (only the lean follows).
- After a measuring move, read the position and take pictures only after `settled()`
  (`store/settle.ts`): the status report in the store may be older than the move.
- No safety function lives in the browser; the app triggers and displays, FluidNC enforces.
