import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The way through the CAM place for the e2e specs – the ONE file that knows where the pieces of the drawing workspace
 * live (Stage 3, "Layout M": a tool column, one fixed bar, a strip, a properties window and a parts drawer instead of
 * one panel beside the picture). Re-exported from `helpers.ts`; a spec asks for a thing here and never writes down
 * where it lies, so the layout moves in this file and not in 590 locators.
 *
 * ON TODAY'S LAYOUT (one panel beside the picture, `cam-card` its root) every call that has to "open" something is a
 * NO-OP and every locator is an alias of what the specs wrote by hand before: the specs stay exactly as green as they
 * were. What changes with the new layout is marked `LAYOUT M:` at each function – that is the whole list of edits.
 * No helper here may click, scroll or wait for something that does not exist today.
 *
 * Imports nothing but Playwright (`helpers.ts` re-exports this file; a module that imported `helpers.ts` back would be
 * a cycle).
 */

/**
 * The smallest touch target of the CAM chrome (bar, tool column, strip, windows, the cluster, the fields and rows of
 * the properties and parts windows), in px: 44 in the design (`--cam-target: 2.75rem`), a half pixel of room for the
 * rounding of boxes. Today every one of them is still 48 px, so a check against this number passes either way.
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
 * LAYOUT M: unchanged (the shell keeps the id, as the DOM contract says).
 */
export const camCard = (page: Page): Locator => page.getByTestId('cam-card');

/**
 * Everything the drawing workspace consists of: what a spec scopes its locators to (`const cam = camRoot(page)`).
 * Today that is `cam-card`, which holds the whole panel – the bar, the tiles, the selection card, the list and the
 * cards of the drawing.
 * LAYOUT M: the bar, the tool column, the strip and the windows are laid around and over the picture and are not under
 * `cam-card` – this becomes the main area that holds them all (`.main`). THE one line to change.
 */
export const camRoot = (page: Page): Locator => camCard(page);

/**
 * The named pieces of the workspace as locators. Those that do not exist today (the strip) match nothing – count 0 –
 * until they are built; nothing here waits for anything.
 * LAYOUT M: `root` as above; `bar` stays `cam-bar` (one bar, in the chrome); `tools` is `cam-add` (the symbol column);
 * `strip` is `cam-strip`; `propsDrawer` is the properties window (`cam-arrange` inside it); `partsDrawer` is
 * `cam-parts-drawer` (with `cam-contours` inside); `hint` is the hint line in the strip (`cam-frame-hint`).
 */
export interface CamDom {
  root: Locator;
  /** How the selection is cut: kind and depth (and, later, the measures) – one bar, as tall in every state */
  bar: Locator;
  /** The tiles that put a shape, a text or a file on the table (later: the symbol column) */
  tools: Locator;
  /** The row of the switches and of the hand-over under the picture – not there yet */
  strip: Locator;
  /** Hand, +, −, Einpassen over the table */
  cluster: Locator;
  /** The table's picture */
  canvas: Locator;
  /** The measures, the arranging, the colour, the tabs – everything a selected part has beyond kind and depth */
  propsDrawer: Locator;
  /** The list of the parts (today: the card "Wie") */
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
    propsDrawer: root.getByTestId('cam-arrange'),
    partsDrawer: root.locator('[data-find="cam-how"]'),
    hint: root.getByTestId('cam-frame-hint'),
  };
}

/**
 * Into the drawing workspace the way an operator goes, from wherever the app stands. Idempotent: where the workspace is
 * shown nothing is done. Returns `camRoot`.
 * LAYOUT M: unchanged unless the entry moves – the button of the Job room and the tab "CAM" are both tried.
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
 * A button of the tool column by its name: Rechteck, Kreis, Langloch, Text, Datei, Weitere Grundformen (the fold of
 * the four more shapes – not the shapes themselves, which are `tool` as well once the fold is open).
 * LAYOUT M: the symbol column; the names are the buttons' `aria-label`s (the same words), so this stays an exact role
 * match.
 */
export const tool = (page: Page, name: string): Locator =>
  camDom(page).tools.getByRole('button', { name, exact: true });

/**
 * Makes sure the properties of the selection are on the screen and returns the container that holds them (`cam-arrange`:
 * the measures, arranging, colour, tabs …). Idempotent; a spec that reads or types one of them calls this first and
 * never taps something to find it.
 * LAYOUT M: opens the properties window (tab "Teil" with something selected, else "Zeichnung") where it is closed, waits
 * for it, and returns its body; the window is a layout reveal like unfolding a fold, never a click for the operator's
 * machine.
 */
export async function openProperties(page: Page): Promise<Locator> {
  return camDom(page).propsDrawer;
}

/**
 * Makes sure the list of the parts is on the screen and returns the list (`cam-contours`). Idempotent. Needs at least one
 * part for the list to exist.
 * LAYOUT M: opens the parts drawer ("Teile") where it is closed and returns the list in it.
 */
export async function openParts(page: Page): Promise<Locator> {
  return camRoot(page).getByTestId('cam-contours');
}

/**
 * Closes whatever floats over the picture, so that a tap on the table lands on the table. Call before a gesture on the
 * drawing.
 * LAYOUT M: closes the open window(s); idempotent when none is open.
 */
export async function closeDrawers(_page: Page): Promise<void> {
  // nothing floats over the picture today
}

/**
 * A field of the workspace by its accessible name – wherever it lives: in the bar first, else among the properties
 * (and today: anywhere in the workspace, where the drawing's own values are in the card "Wie"). Waits for it to exist
 * and returns it as a locator for ONE element; a name taken as a string is matched whole (`exact`), as the specs
 * always did. Use `camDom(page)` locators to check that a field is NOT there – this waits for it.
 * LAYOUT M: the three places are the bar, the properties window (opened by `openProperties`) and the window's other tab.
 */
export async function field(page: Page, label: string | RegExp): Promise<Locator> {
  const dom = camDom(page);
  const exact = typeof label === 'string' ? { exact: true } : {};
  const found: Locator[] = [];
  await expect
    .poll(
      async () => {
        found.length = 0;
        const scopes = [dom.bar, await openProperties(page), dom.root];
        for (const scope of scopes) {
          const where = scope.getByLabel(label, exact);
          if ((await where.count()) > 0) {
            found.push(where);
            return true;
          }
        }
        return false;
      },
      { message: `no field named ${String(label)} in the drawing workspace`, timeout: 15_000 },
    )
    .toBe(true);
  return found[0]!;
}

/** Types `value` into the field `label` (see `field`) – replacing what stands there, as `fill` does. */
export async function setField(page: Page, label: string | RegExp, value: string): Promise<void> {
  await (await field(page, label)).fill(value);
}

/**
 * A button of the strip under the picture by its name: Fangen, Anzeigen, Probleme, Teile, Nullpunkt, G-Code erzeugen.
 * NOT THERE YET: today's workspace has no strip, so this matches nothing (count 0) and no spec uses it.
 * LAYOUT M: the strip's buttons, matched whole.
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
 * `scrollTop` it reads or sets. Today the panel's `.panel-body`, found from the control (`of`) or, without one, from the
 * workspace.
 * LAYOUT M: the body of the window (parts, properties) the control lies in – pass `of` for a control in a window; without
 * it the properties window's body. A control in the fixed bar has no scroller above it.
 */
export const camScroller = (page: Page, of?: Locator): Locator =>
  (of ?? camCard(page)).locator('xpath=ancestor::*[contains(@class,"panel-body")][1]');

/**
 * `inReach` with the container found for you: the scroll box the control lies in (`.panel-body`, today's panel and
 * tomorrow's windows both carry it), else the whole workspace. Pass `container` where the control must lie inside
 * something else – the picture, the strip under the picture.
 * LAYOUT M: unchanged – a window body is a `.panel-body`; a control in the fixed bar has none above it and is measured
 * against the workspace.
 */
export async function reach(page: Page, control: Locator, container?: Locator) {
  if (container) return inReach(page, control, container);
  const scroller = camScroller(page, control);
  return inReach(page, control, (await scroller.count()) > 0 ? scroller : camRoot(page));
}
