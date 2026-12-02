import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The way through the CAM place for the e2e specs – the ONE file that knows where the pieces of the drawing workspace
 * live (Stage 3, "Layout M": a tool column, one fixed bar, a strip, a properties window and a parts drawer instead of
 * one panel beside the picture). Re-exported from `helpers.ts`; a spec asks for a thing here and never writes down
 * where it lies, so the layout moves in this file and not in 590 locators.
 *
 * THE LAYOUT (Layout M; there is no panel beside the picture – the series flow's excepted): the tool column `cam-add` on the
 * left, the bar `cam-bar` in the top bar, the strip `cam-strip` under the picture, and three windows over it – the parts
 * (`cam-parts-drawer`), the properties (`cam-props-window`, tabs "Teil" and "Zeichnung") and the problems. A window
 * opens by its button – the parts and the problems by the strip, the properties by the top bar's "…" (`cam-top-props`) – and is a
 * layout reveal, never a job for the machine; `openProperties`/`openParts` do that for a spec, idempotently, and
 * `closeDrawers` puts the windows away before a gesture on the table (a window over the table takes the taps that land on it).
 *
 * Imports nothing but Playwright (`helpers.ts` re-exports this file; a module that imported `helpers.ts` back would be
 * a cycle).
 */

/**
 * The smallest touch target of the CAM chrome (bar, tool column, strip, windows, the cluster, the fields and rows of
 * the properties and parts windows), in px: 44 in the design (`--cam-target: 2.75rem`), a half pixel of room for the
 * rounding of boxes (the chrome's `--target`, `.cam-chrome` in `camchrome.css`).
 */
export const TARGET_MIN = 43.5;

/**
 * The smallest size of what the safety of the machine hangs on – PAUSE, NOT-HALT, every `HoldButton`, the jog keys –
 * and of the global audits of the other places, in px: 48 with the same half pixel. It NEVER follows `TARGET_MIN`: the
 * CAM chrome gets its own smaller token, the rest of the app keeps 48 (56 on a coarse pointer under 1024 px).
 */
export const SAFETY_MIN = 47.5;

/**
 * The element that exists exactly while the drawing workspace is shown: `data-testid="cam-card"` – the shell of the CAM
 * place, with `data-program-pending` while the program of the last edit is still being made. For "is the CAM there",
 * "the program is pending" and the like; to look INSIDE the workspace use `camRoot`.
 */
export const camCard = (page: Page): Locator => page.getByTestId('cam-card');

/**
 * Everything the drawing workspace consists of: what a spec scopes its locators to (`const cam = camRoot(page)`).
 * The main area (`main.main`): the bar, the tool column, the strip and the windows are laid around and over the
 * picture; the series flow's panel lies beside it. One scope holds all of them (`cam-card` is the grid and holds the
 * chrome, but not that panel).
 */
export const camRoot = (page: Page): Locator => page.locator('main.main');

/**
 * The named pieces of the workspace as locators; nothing here waits for anything (a piece that is not mounted – the strip
 * and the windows during the series flow – matches nothing, count 0). `root` as above; `bar` is `cam-bar` (kind and depth,
 * in the top bar); `tools` is `cam-add` (the symbol column); `strip` is `cam-strip`; `propsDrawer` is the properties window
 * (`cam-arrange` inside it); `partsDrawer` is `cam-parts-drawer` (with `cam-contours` inside, mounted while it is open);
 * `hint` is the hint line in the strip (`cam-frame-hint`).
 */
export interface CamDom {
  root: Locator;
  /** How the selection is cut: kind and depth – one bar, as tall in every state (its size, cutter, copy and delete are the group beside it) */
  bar: Locator;
  /** The symbol column: the tools that put a shape, a text or a file on the table, and Messen */
  tools: Locator;
  /** The row under the picture: the hint line, the switches, the problems, the parts, the hand-over */
  strip: Locator;
  /** Hand, +, −, Einpassen over the table */
  cluster: Locator;
  /** The table's picture */
  canvas: Locator;
  /** The measures, the arranging, the colour, the tabs – everything a selected part has beyond kind and depth */
  propsDrawer: Locator;
  /** The window of the list of the parts */
  partsDrawer: Locator;
  /** The sentence that says what a drag on the table does */
  hint: Locator;
}

export function camDom(page: Page): CamDom {
  const root = camRoot(page);
  return {
    root,
    bar: root.getByTestId('cam-bar'),
    tools: root.getByTestId('cam-add'),
    strip: root.getByTestId('cam-strip'),
    cluster: page.getByTestId('view-cluster'),
    canvas: page.getByTestId('stage-canvas'),
    propsDrawer: root.getByTestId('cam-props-window'),
    partsDrawer: root.getByTestId('cam-parts-drawer'),
    hint: root.getByTestId('cam-frame-hint'),
  };
}

/**
 * Into the drawing workspace the way an operator goes, from wherever the app stands. Idempotent: where the workspace is
 * shown nothing is done. Returns `camRoot`.
 */
export async function openCam(page: Page): Promise<Locator> {
  if ((await camCard(page).count()) === 0) {
    const entry = page.getByRole('button', { name: 'Zeichnen / DXF' });
    if ((await entry.count()) > 0) await entry.click();
    else await page.getByTestId('step-cam').click();
  }
  await expect(camCard(page)).toHaveCount(1);
  return camRoot(page);
}

/**
 * A button of the tool column by its name: Rechteck, Kreis, Langloch, Text, "Datei (DXF, SVG)", "Weitere Formen" (the
 * flyout of the four more shapes – not the shapes themselves, Ellipse, Stern, Zahnrad and Spirale, which are `tool` as well
 * once the flyout is open), Messen. The names are the buttons' `aria-label`s (the same words, also where the labels
 * switch shows the word beside the symbol), so this stays an exact role match.
 */
export const tool = (page: Page, name: string): Locator =>
  camDom(page).tools.getByRole('button', { name, exact: true });

/** The tabs of the properties window: the selected part's, or the drawing's as a whole */
export type PropsTab = 'part' | 'drawing';

/**
 * Makes sure the properties window is on the screen – open, on the tab asked for (`'part'`: the selection's numbers,
 * arranging, colour, tabs …; `'drawing'`: the cutter, the depths, the colours, the sides, the project; without `tab` the
 * tab that is up stays) – and returns the window. Idempotent; a spec that reads or types one of the properties calls this
 * first and never taps something to find it. The window opens by the top bar's "…" (`cam-top-props`, "Eigenschaften öffnen":
 * it opens on the tab of what is selected, and a tab asked for here is then chosen by its own button), a layout reveal and
 * no job for the machine. The strip has no door to it.
 */
export async function openProperties(page: Page, tab?: PropsTab): Promise<Locator> {
  const win = camDom(page).propsDrawer;
  if (!(await win.isVisible())) {
    await camDom(page).root.getByTestId('cam-top-props').click();
    await expect(win).toBeVisible();
  }
  if (tab !== undefined) {
    const button = win.getByRole('button', {
      name: tab === 'part' ? 'Teil' : 'Zeichnung',
      exact: true,
    });
    if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
    await expect(win.getByTestId(`cam-props-${tab}`)).toBeVisible();
  }
  return win;
}

/**
 * Everything selected, by the properties window's own button "Alles auswählen" (the tab "Teil"; a key acts only while nothing is
 * typed into, and the window is the place the button lives in). The window stays open – `closeDrawers` before a gesture on the
 * table.
 */
export async function selectAllParts(page: Page): Promise<void> {
  const win = await openProperties(page, 'part');
  await win.getByRole('button', { name: 'Alles auswählen' }).click();
}

/**
 * Nothing selected, by the "Auswahl aufheben" button of the properties window (the tab "Teil"). Where nothing is selected
 * already, nothing is done. The window stays open if it had to be opened.
 */
export async function selectNoParts(page: Page): Promise<void> {
  const bar = camDom(page).bar;
  if ((await bar.getAttribute('data-state')) !== 'parts') return;
  const win = await openProperties(page, 'part');
  await win.getByTestId('cam-arrange').getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(bar).toHaveAttribute('data-state', 'none');
}

/**
 * The program of the drawing as the workspace saves it ("Als .nc speichern", on the tab "Zeichnung" of the properties window),
 * as text. The window is opened for it and put away again if it was not open – the next thing a spec does is usually a gesture
 * on the table, which an open window would take. A single-part drawing is one file; the two sides of a two-sided one are two
 * downloads and this reads the first.
 */
export async function drawnProgram(page: Page): Promise<string> {
  const win = camDom(page).propsDrawer;
  const was = await win.isVisible();
  const body = win.locator('.panel-body');
  // The window is left as it was found, its scroll offset included: reading the program must not leave the window scrolled to
  // the foot of the tab "Zeichnung" for whoever opens it next (that the two tabs share one scroller is a thing of its own,
  // measured in `e2e/camchrome.spec.ts`, not something this helper may hide or cause)
  const scrolled = await body.evaluate((el) => el.scrollTop);
  await openProperties(page, 'drawing');
  const download = page.waitForEvent('download');
  await win.getByRole('button', { name: 'Als .nc speichern' }).click();
  const text = readFileSync(await (await download).path(), 'utf8');
  await body.evaluate((el, y) => (el.scrollTop = y), scrolled);
  if (!was) await closeDrawers(page);
  return text;
}

/**
 * Makes sure the list of the parts is on the screen and returns the list (`cam-contours`). Idempotent. Needs at least one
 * part for the list to exist. The window opens by the strip's "Teile" and stays open until it is closed (`closeDrawers`):
 * a spec that taps the table afterwards closes it first – a window over the table takes the taps that land on it.
 */
export async function openParts(page: Page, opts: { unfold?: boolean } = {}): Promise<Locator> {
  const win = camDom(page).partsDrawer;
  if (!(await win.isVisible())) {
    await stripButton(page, 'Teile').click();
    await expect(win).toBeVisible();
  }
  if (opts.unfold) await unfoldGroups(page);
  return win.getByTestId('cam-contours');
}

/**
 * The rows of GROUPS of several parts in the parts window (Stage 3.3: a raster, an imported file's contours and what was grouped by
 * hand are ONE row each, `GroupRow`, `data-testid="cam-group-row"`, folded until its chevron is tapped). A part alone in its
 * group is an ordinary row and is none of these. The window must be open (`openParts`); the rows exist only while it is.
 */
export const groupRows = (page: Page): Locator =>
  camDom(page).partsDrawer.getByTestId('cam-group-row');

/**
 * Unfolds every group row of the parts window, so each part of a group has the row it has on its own (`ItemRow`: its box, name, eye,
 * summary – inside the group's row, `cam-group-parts`). Idempotent: nothing is done where no group row is folded. The window must be
 * open. A tap on a part's name or box inside a group acts on the GROUP, as the group's own row does – the rows are for reading and
 * for the controls that are a part's (its eye, its ×), never for picking one part of a group out of it ("Gruppierung aufheben").
 */
export async function unfoldGroups(page: Page): Promise<void> {
  const folded = camDom(page).partsDrawer.locator(
    '[data-testid="cam-group-toggle"][aria-expanded="false"]',
  );
  for (let guard = 0; guard < 1000 && (await folded.count()) > 0; guard++) {
    await folded.first().click();
  }
  await expect(folded).toHaveCount(0);
}

/**
 * The row of part `n` (1-based: its number in the list, the number of "Kontur n zur Auswahl" and of the name "n. …") in the parts
 * window – opened for it –, found by the part's own box so that it does not matter where it lies: in the list itself, or inside the
 * row of its group, which is unfolded for it. Count 1 once it is found. Never index the rows of the list by `listitem` – a group row
 * is an `li` that holds `li`s.
 */
export async function partRow(page: Page, n: number): Promise<Locator> {
  const list = await openParts(page);
  const row = list.locator('li.cam-row:not(.cam-group-row)').filter({
    has: page.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl`, exact: true }),
  });
  if ((await row.count()) === 0) await unfoldGroups(page);
  await expect(row).toHaveCount(1);
  return row;
}

/** The windows of the workspace over the picture: the parts, the properties, the problems */
const WINDOWS = ['cam-parts-drawer', 'cam-props-window', 'cam-problems-window'] as const;

/**
 * Closes whatever floats over the picture, so that a tap on the table lands on the table. Call before a gesture on the
 * drawing. Idempotent when none is open.
 */
export async function closeDrawers(page: Page): Promise<void> {
  for (const id of WINDOWS) {
    if (await page.getByTestId(id).isVisible()) {
      await page.getByTestId(`${id}-close`).click();
      await expect(page.getByTestId(id)).toBeHidden();
    }
  }
}

/**
 * A field of the workspace by its accessible name – wherever it lives: in the bar first, else in the properties window (on
 * the tab that holds it – opened for it: both tabs are in the page, so a hidden field is found and then shown), else
 * anywhere in the workspace (the column of the tools, the strip). Waits for it to exist and returns it as a locator for ONE
 * element; a name taken as a string is matched whole (`exact`), as the specs always did. Use `camDom(page)` locators to check
 * that a field is NOT there – this waits for it.
 */
export async function field(page: Page, label: string | RegExp): Promise<Locator> {
  const dom = camDom(page);
  const exact = typeof label === 'string' ? { exact: true } : {};
  // (a checkbox of the app is a `role=checkbox` span and, beside it, a hidden `input[type=checkbox]` with the same label: only
  // what is not hidden from assistive technology is "the field")
  const shown = page.locator(':not([aria-hidden="true"])');
  let found: Locator | null = null;
  await expect
    .poll(
      async () => {
        found = null;
        const inBar = dom.bar.getByLabel(label, exact).and(shown);
        if ((await inBar.count()) > 0) {
          found = inBar;
          return true;
        }
        for (const tab of ['part', 'drawing'] as const) {
          const there = dom.propsDrawer
            .getByTestId(`cam-props-${tab}`)
            .getByLabel(label, exact)
            .and(shown);
          if ((await there.count()) > 0) {
            await openProperties(page, tab);
            found = there;
            return true;
          }
        }
        const anywhere = dom.root.getByLabel(label, exact).and(shown);
        if ((await anywhere.count()) > 0) {
          found = anywhere;
          return true;
        }
        // The controls of one contour of a group ("Ecken Kontur 2", "Werkzeug von Teil 3") are in the fold "Konturen einzeln" of the
        // card "Auswahl" (Stage 3.3: one card for a group, the contours' own blocks mounted only while that fold is open): open it,
        // as an operator would, and look again in the next round
        if ((await dom.propsDrawer.getByTestId('cam-parts-singly').count()) > 0) {
          await openContoursSingly(page);
        }
        return false;
      },
      { message: `no field named ${String(label)} in the drawing workspace`, timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

/**
 * The fold "Konturen einzeln" of the card "Auswahl" – there for ONE group of 2…24 contours that is selected (a raster, an imported
 * file's contours): today's block of each contour, mounted only while the fold is open – opened, idempotent, and returned. The
 * properties window is opened on its tab "Teil" for it. A spec that reaches a contour's own control ("Richtung Kontur 3", "Werkzeug von
 * Teil 2", "Stege von Teil 1 einstellen") calls this first, or asks `field` – which opens it where the name is nowhere else; one
 * that asserts that a contour's control is NOT there opens it first too: a closed fold has no block mounted, and "not there" would
 * pass for nothing.
 */
export async function openContoursSingly(page: Page): Promise<Locator> {
  const win = await openProperties(page, 'part');
  const fold = win.getByTestId('cam-parts-singly');
  const head = fold.getByRole('button', { name: 'Konturen einzeln', exact: true });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  return fold;
}

/** Types `value` into the field `label` (see `field`) – replacing what stands there, as `fill` does. */
export async function setField(page: Page, label: string | RegExp, value: string): Promise<void> {
  await (await field(page, label)).fill(value);
}

/**
 * A button of the strip under the picture by its name: Fangen, Anzeigen, Probleme (the count is its description, not its
 * name), Teile, G-Code erzeugen. Matched whole – the name is the same where the strip shows the symbol alone. The properties
 * window is not one of them: its door is the top bar's "…" (`openProperties`).
 */
export const stripButton = (page: Page, name: string): Locator =>
  camDom(page).strip.getByRole('button', { name, exact: true });

/**
 * Whether a control is in reach of a finger: it lies inside the visible area of the container that scrolls and a touch
 * at its middle hits it – `toBeVisible` cannot see a control that a scroll box clips or another box covers. A closed
 * field takes no pointer events (`pointer-events: none`): the touch lands on the wrapper that carries its reason
 * (`data-reason`), which counts as reaching it.
 */
export async function inReach(_page: Page, control: Locator, container: Locator) {
  const area = (await container.boundingBox())!;
  const box = (await control.boundingBox())!;
  const reached = await control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return el.contains(hit) || hit?.closest('[data-reason]')?.contains(el) === true;
  });
  return {
    inside: box.y >= area.y - 0.5 && box.y + box.height <= area.y + area.height + 0.5,
    reached,
    box,
    area,
  };
}

/**
 * The box that scrolls what a control of the workspace lies in – the thing a spec measures `inReach` against, whose
 * `scrollTop` it reads or sets: the body of the window (`.panel-body`: the parts, the properties, the problems) the control
 * lies in – pass `of` for a control in a window; without it the properties window's body. A control in the fixed bar has no
 * scroller above it.
 */
export const camScroller = (page: Page, of?: Locator): Locator =>
  of
    ? of.locator('xpath=ancestor::*[contains(@class,"panel-body")][1]')
    : camDom(page).propsDrawer.locator('.panel-body');

/**
 * `inReach` with the container found for you: the scroll box the control lies in (`.panel-body`: a window's body, and the
 * series flow's panel), else the whole workspace. Pass `container` where the control must lie inside something else – the
 * picture, the strip under the picture. A control in the fixed bar has no scroller above it and is measured against the
 * workspace.
 */
export async function reach(page: Page, control: Locator, container?: Locator) {
  if (container) return inReach(page, control, container);
  const scroller = camScroller(page, control);
  return inReach(page, control, (await scroller.count()) > 0 ? scroller : camRoot(page));
}

/* ==========================================================================================================================
 * Lane W2b (Stage 3.2, phase 3c) – the table and gesture family: what a spec needs to read and change the SELECTION without a
 * panel beside the picture. The rows of the list and the numbers of a part live in windows over the picture, and a window over
 * the table takes the taps that land on it – so each of these opens what it needs, does its one thing and puts the windows
 * away again (`closeDrawers`): the spec's next gesture on the table lands on the table. None of them is called while a finger
 * (a mouse button) is down: opening a window is a click.
 * ======================================================================================================================== */

/**
 * Takes part `n` (1-based, the number in the list) as the ONE part selected by tapping the NAME of its row in the parts window,
 * and puts the window away. A tap on the name of the row that is the one selected lets go of it (`ItemRow`): start with
 * another part selected or with none.
 */
export async function pickRow(page: Page, n: number): Promise<void> {
  const row = await partRow(page, n);
  await row.locator('.cam-name').click();
  await closeDrawers(page);
}

/**
 * The numbers of the rows (1…`count`) whose box is ticked – which is what is selected, as the list says it. Opens the parts
 * window to read it and puts it away. Not while a mouse button is down.
 */
export async function tickedRows(page: Page, count = 3): Promise<number[]> {
  const list = await openParts(page, { unfold: true });
  const on: number[] = [];
  for (let n = 1; n <= count; n++) {
    const box = list.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` });
    if ((await box.getAttribute('aria-checked')) === 'true') on.push(n);
  }
  await closeDrawers(page);
  return on;
}

/** The box of a row of the parts window – to tick or untick by a tap (the window stays open: `closeDrawers` before the table) */
export async function rowBox(page: Page, n: number): Promise<Locator> {
  const row = await partRow(page, n);
  return row.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` });
}

/** The eye of row `n` in the parts window, by its name ("Teil n ausblenden" / "Teil n einblenden"); the window is put away */
export async function setEye(page: Page, n: number, hide: boolean): Promise<void> {
  const row = await partRow(page, n);
  await row
    .getByRole('button', { name: hide ? `Teil ${n} ausblenden` : `Teil ${n} einblenden` })
    .click();
  await closeDrawers(page);
}

/** Nothing selected, and the windows away: `selectNoParts` and then `closeDrawers` (where nothing is selected, nothing is opened) */
export async function clearSelection(page: Page): Promise<void> {
  await selectNoParts(page);
  await closeDrawers(page);
}

/** Everything selected by the properties window's "Alles auswählen", and the windows away */
export async function selectEverything(page: Page): Promise<void> {
  await selectAllParts(page);
  await closeDrawers(page);
}

/**
 * What the card of the selection says it holds ("3 Teile", "Rechteck …"): `cam-selected` of the properties window's tab Teil.
 * Opens the window to read it and puts it away. Not while a mouse button is down.
 */
export async function selectionCaption(page: Page): Promise<string> {
  const win = await openProperties(page, 'part');
  const text = (await win.getByTestId('cam-selected').textContent()) ?? '';
  await closeDrawers(page);
  return text;
}

/** One of the buttons of the properties window's tab Teil ("Alles auswählen", "Auswahl umkehren" …): clicked, the window put away */
export async function pressInProperties(page: Page, name: string): Promise<void> {
  const win = await openProperties(page, 'part');
  await win.getByTestId('cam-arrange').getByRole('button', { name, exact: true }).click();
  await closeDrawers(page);
}

/**
 * The hint line once it says what a tap and a drag on the table do (`data-kind="frame"`): the name of the function used last
 * ("Rechteck hinzugefügt") stands in front of it for `USED_MS` (4 s) and then fades – so a spec that reads the sentence waits
 * for it (the default `expect` timeout of 5 s is too close to those 4 s). Returns the hint line.
 */
export async function frameSentence(page: Page): Promise<Locator> {
  const hint = camDom(page).hint;
  await expect(hint).toHaveAttribute('data-kind', 'frame', { timeout: 10_000 });
  return hint;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lane W2a (phase 3c, the panel family of specs) – helpers added after W1a's, general ones, nothing of W1a changed.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Makes sure the problems window is on the screen – the notes of the drawing ("Gefräst, aber anders als gewünscht"
 * `cam-differences`, the red list `cam-problems`, the tools' sentence `cam-tools-summary`, the other-job sentence) – and
 * returns it. Idempotent: the strip's "Probleme" toggles, so it is tapped only while the window is away. A window that is
 * open and the properties window's tab are not changed by anything else.
 */
export async function openProblems(page: Page): Promise<Locator> {
  const win = page.getByTestId('cam-problems-window');
  if (!(await win.isVisible())) {
    await stripButton(page, 'Probleme').click();
    await expect(win).toBeVisible();
  }
  return win;
}

/**
 * `drawnProgram`, with the windows left as they were found: open or closed – and, where the properties window was open, on the
 * tab it showed (`drawnProgram` leaves it on "Zeichnung", where the button is). For a spec that works in the tab "Teil" and
 * reads the program between two steps of it, so that its next locator is in the tab that is shown (the tab comes back at its TOP:
 * the two tabs share one scroller and a tab that comes up starts at its top – `drawnProgram` keeps the scroll offset of the tab it
 * was on, but the tab it switches back to is shown from the top, as the app does it). Where the parts or the
 * problems window was open it is open again (the list is mounted anew, as `openParts` mounts it).
 */
export async function programAsFound(page: Page): Promise<string> {
  const props = camDom(page).propsDrawer;
  const parts = camDom(page).partsDrawer;
  const problems = page.getByTestId('cam-problems-window');
  const propsTab: PropsTab | null = (await props.isVisible())
    ? (await props.getByTestId('cam-props-part').isVisible())
      ? 'part'
      : 'drawing'
    : null;
  const partsWas = await parts.isVisible();
  const problemsWas = await problems.isVisible();
  const text = await drawnProgram(page);
  if (propsTab !== null) await openProperties(page, propsTab);
  else if (partsWas) await openParts(page);
  else if (problemsWas) await openProblems(page);
  return text;
}
