import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import {
  camCard,
  camDom,
  closeDrawers,
  connect,
  drawShape,
  inReach,
  installFakeFluidNC,
  openApp,
  openParts,
  openProperties,
  restingTable,
  SAFETY_MIN,
  selectAllParts,
  selectNoParts,
  setField,
  stripButton,
  TARGET_MIN,
  tool,
} from './helpers';

/**
 * The chrome of the drawing workspace – the guarantees of Layout M (Stage 3.2), measured on the built page: the tool column on the
 * left, the top bar with the bar of the selection, the strip under the picture and the three windows over it (parts, properties,
 * problems). What must hold wherever the chrome lies, at the project's viewport (tablet 1138 × 712, desktop 1280 × 720) and upright
 * (820 × 1180):
 *   - PAUSE and NOT-HALT are where they are and nothing covers them with any piece of the chrome open, and they are 24 px apart;
 *   - every control of the chrome is a target (44 px) and stands 8 px from the next; the view's buttons stay clear of everything;
 *   - the picture has room (a free 55 % of the window with every window closed) and keeps it: selecting a part or opening a window
 *     moves and resizes nothing of it;
 *   - a window takes the presses that land on it – no frame is drawn from its header, a wheel over it does not zoom the table;
 *   - the series flow takes the chrome away and gives it back, and the table is the same node through it;
 *   - the strip shows words where it has the room and symbols alone where it has not, with the same names and the hint line kept;
 *   - the top bar drops what it has no room for, tier by tier, and never overlaps, overflows or changes its height;
 *   - the column: seven buttons, a tap adds a shape selected, the flyout of the further shapes, the labels switch, a long press;
 *   - the menu "Anzeigen" and its third switch "Bezugspunkt der Zeichnung" (Stage 4): three rows a target high, 8 px apart, in reach, the
 *     menu under the picture's top; switched on, the hint line says where the parts lie from the zero (`data-kind="origin"`) in the
 *     box the table itself reports, in the same line, with nothing around it moved;
 *   - the quick search lands in the window that holds what it was asked for – and clicks and focuses nothing.
 * Void with Layout M (not ported anywhere): the panel and its sheet – rests, handle, the 800 × 600 and 640 × 600 cases (decision 11:
 * no such screen), the card that came into view after a tap on the table, the pinned head and `--cam-pinned`
 * (`e2e/camreveal.spec.ts` is deleted for that).
 */

const UPRIGHT = { width: 820, height: 1180 };
const SIZES = [
  ['the project’s viewport', null],
  ['an iPad upright, 820 × 1180', UPRIGHT],
] as const;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const right = (b: Box) => b.x + b.width;
const bottom = (b: Box) => b.y + b.height;
/** The distance between two boxes along the axis they are apart on (0 where they touch or overlap) */
const apart = (a: Box, b: Box) =>
  Math.max(
    0,
    Math.max(a.x, b.x) - Math.min(right(a), right(b)),
    Math.max(a.y, b.y) - Math.min(bottom(a), bottom(b)),
  );
const overlaps = (a: Box, b: Box) =>
  a.x < right(b) - 0.5 && b.x < right(a) - 0.5 && a.y < bottom(b) - 0.5 && b.y < bottom(a) - 0.5;

/** The drawing workspace with parts in it: a rectangle and a circle, the circle selected; no window open */
async function chrome(page: Page, parts: 'one' | 'none' = 'one') {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await expect(camDom(page).tools).toBeVisible();
  if (parts === 'one') {
    await tool(page, 'Rechteck').click();
    await tool(page, 'Kreis').click();
    await expect(camDom(page).bar).toHaveAttribute('data-state', 'parts');
    await restingTable(page);
  }
  return camDom(page);
}

const box = async (locator: Locator) => (await locator.boundingBox())!;
const pause = (page: Page) => page.getByTestId('pause');
const estop = (page: Page) => page.getByRole('button', { name: 'NOT-HALT', exact: true });

/** The windows by the button that opens them, and the test id of each */
const WINDOWS = [
  ['Teile', 'cam-parts-drawer'],
  ['Eigenschaften', 'cam-props-window'],
  ['Probleme', 'cam-problems-window'],
] as const;

/** Opens a window the way an operator does: the strip's button, or the top bar's "…" for the properties */
async function openWindow(page: Page, name: (typeof WINDOWS)[number][0]) {
  if (name === 'Eigenschaften') await page.getByTestId('cam-top-props').click();
  else await stripButton(page, name).click();
  const id = WINDOWS.find(([n]) => n === name)![1];
  await expect(page.getByTestId(id)).toBeVisible();
  return page.getByTestId(id);
}

/** What a touch at the middle of a control reaches: is it the control (or something inside it)? */
const reachedAtMiddle = (control: Locator) =>
  control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });

for (const [name, size] of SIZES) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => {
      if (size) await page.setViewportSize(size);
    });

    test('PAUSE and NOT-HALT are identical, reached and 24 px apart – with the column, bar, strip and every window open', async ({
      page,
    }) => {
      const dom = await chrome(page);
      const base = { pause: await box(pause(page)), estop: await box(estop(page)) };
      // 24 px between them, both whole size targets of the safety kind – never the chrome's smaller token
      expect(base.estop.x - right(base.pause)).toBeGreaterThanOrEqual(24);
      for (const b of [base.pause, base.estop]) {
        expect(b.height).toBeGreaterThanOrEqual(SAFETY_MIN);
        expect(b.width).toBeGreaterThanOrEqual(SAFETY_MIN);
      }
      // the column, the bar and the strip are on the screen and none of them reaches the status bar
      const status = await box(page.locator('.statusbar'));
      for (const piece of [dom.tools, dom.bar, dom.strip]) {
        await expect(piece).toBeVisible();
        expect((await box(piece)).y).toBeGreaterThanOrEqual(status.y + status.height - 0.5);
      }
      for (const button of [null, 'Teile', 'Eigenschaften', 'Probleme'] as const) {
        const what = button ?? 'nothing open';
        if (button) {
          const win = await openWindow(page, button);
          expect(
            (await box(win)).y,
            `${what}: the window starts below the status bar`,
          ).toBeGreaterThanOrEqual(status.y + status.height - 0.5);
        } else await closeDrawers(page);
        expect(await box(pause(page)), `PAUSE with ${what}`).toEqual(base.pause);
        expect(await box(estop(page)), `NOT-HALT with ${what}`).toEqual(base.estop);
        expect(await reachedAtMiddle(pause(page)), `a touch at PAUSE with ${what}`).toBe(true);
        expect(await reachedAtMiddle(estop(page)), `a touch at NOT-HALT with ${what}`).toBe(true);
      }
    });

    test('every control of the chrome is a target and stands 8 px from the next – the column, the bar, the strip, the windows’ own buttons', async ({
      page,
    }) => {
      const dom = await chrome(page);
      /** The controls of a piece: what takes a touch and is on the screen (not hidden from assistive technology, with a box) */
      const controls = (piece: Locator) =>
        piece.evaluateAll((roots) => {
          const out: { name: string; x: number; y: number; width: number; height: number }[] = [];
          for (const el of roots.flatMap((root) => [
            ...root.querySelectorAll<HTMLElement>(
              'button, select, input:not([type="checkbox"]):not([type="file"]), [role="checkbox"]',
            ),
          ])) {
            if (el.closest('[aria-hidden="true"], [hidden]')) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            // (a select or an input is wrapped in a box with its border: the wrapper is the target)
            const shell = el.closest<HTMLElement>(
              '[data-slot="select-control"], [data-slot="input-control"]',
            );
            const b = (shell ?? el).getBoundingClientRect();
            out.push({
              name: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName,
              x: b.x,
              y: b.y,
              width: b.width,
              height: b.height,
            });
          }
          return out;
        });
      const groups: [string, (Box & { name: string })[]][] = [
        ['the column', await controls(dom.tools)],
        ['the top row', await controls(dom.root.getByTestId('cam-topbar'))],
        ['the strip', await controls(dom.strip)],
        ['the view’s buttons', await controls(dom.cluster)],
      ];
      for (const [what, list] of groups) {
        expect(list.length, `${what} has controls`).toBeGreaterThan(2);
        for (const c of list) {
          expect(c.height, `${what}: ${c.name} is a target high`).toBeGreaterThanOrEqual(
            TARGET_MIN,
          );
          expect(c.width, `${what}: ${c.name} is a target wide`).toBeGreaterThanOrEqual(TARGET_MIN);
        }
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            expect(
              apart(list[i]!, list[j]!),
              `${what}: ${list[i]!.name} and ${list[j]!.name} are 8 px apart`,
            ).toBeGreaterThanOrEqual(7.5);
          }
        }
      }
      // each window: its close button is a target, reached and clear of the window's other controls; the properties' two tabs are one
      // segmented control (segments 2 px apart, as everywhere in the app) and each segment a target
      for (const [button, id] of WINDOWS) {
        const win = await openWindow(page, button);
        const list = await controls(win.locator('.float-window-head'));
        expect(list, `${button}: the close button`).toHaveLength(1);
        for (const c of [...list, ...(await controls(win.locator('.subnav')))]) {
          expect(c.height, `${button}: ${c.name}`).toBeGreaterThanOrEqual(TARGET_MIN);
          expect(c.width, `${button}: ${c.name}`).toBeGreaterThanOrEqual(TARGET_MIN);
        }
        expect(await reachedAtMiddle(page.getByTestId(`${id}-close`))).toBe(true);
      }
    });

    test('the free picture is at least 55 % of the window with every window closed – and nothing of it moves for a selection or a window', async ({
      page,
    }) => {
      const dom = await chrome(page, 'none');
      const viewport = page.viewportSize()!;
      const picture = () => box(dom.canvas);
      const empty = await picture();
      expect(
        (empty.width * empty.height) / (viewport.width * viewport.height),
      ).toBeGreaterThanOrEqual(0.55);
      const frame = async () => ({
        picture: await picture(),
        top: await box(dom.root.getByTestId('cam-top')),
        strip: await box(dom.strip),
      });
      const before = await frame();
      // a part is drawn and selected: the bar fills, the strip's problems may count – the picture is the same box
      await tool(page, 'Rechteck').click();
      await expect(dom.bar).toHaveAttribute('data-state', 'parts');
      expect(await frame()).toEqual(before);
      // each window opens over it, and none of them changes the box (they float, they do not push)
      for (const [button] of WINDOWS) {
        await openWindow(page, button);
        expect(await frame(), `with ${button} open`).toEqual(before);
      }
      await closeDrawers(page);
      // the same with nothing selected
      await page.mouse.click(...(await emptySpot(page)));
      await expect(dom.bar).toHaveAttribute('data-state', 'none');
      expect(await frame()).toEqual(before);
    });

    test('the view’s buttons are clear of the column, the bar, the strip, the legend and an open window', async ({
      page,
    }) => {
      const dom = await chrome(page);
      const buttons = await Promise.all((await dom.cluster.getByRole('button').all()).map(box));
      expect(buttons).toHaveLength(4);
      const check = async (what: string, other: Locator, gap: number) => {
        if (!(await other.isVisible())) return;
        const o = await box(other);
        for (const [i, b] of buttons.entries()) {
          expect(overlaps(b, o), `${what}: button ${i} is not over it`).toBe(false);
          expect(apart(b, o), `${what}: button ${i} is ${gap} px from it`).toBeGreaterThanOrEqual(
            gap - 0.5,
          );
        }
      };
      const legend = page.getByTestId('stage-legend');
      await expect(legend).toBeVisible();
      await check('the column', dom.tools, 8);
      await check('the top row', dom.root.getByTestId('cam-top'), 0);
      await check('the strip', dom.strip, 0);
      await check('the legend', legend, 8);
      for (const [button, id] of WINDOWS) {
        await openWindow(page, button);
        await check(`the ${button} window`, page.getByTestId(id), 8);
      }
    });

    test('a window takes the presses that land on it: no frame from its header, no zoom from a wheel over it', async ({
      page,
    }) => {
      const dom = await chrome(page);
      const table = page.getByTestId('table-view');
      const scale = async () =>
        ((await table.getAttribute('data-view')) ?? '').split(',').map(Number);
      for (const [button, id] of WINDOWS) {
        const win = await openWindow(page, button);
        const at = await box(win);
        // a drag from the header over the table: nothing draws a frame, the selection is what it was
        const was = await table.getAttribute('data-drawing-selected');
        const head = { x: at.x + 40, y: at.y + 14 };
        await page.mouse.move(head.x, head.y);
        await page.mouse.down();
        await page.mouse.move(head.x - 200, head.y + 200, { steps: 8 });
        await expect(
          table,
          `${button}: no frame while dragging from the header`,
        ).not.toHaveAttribute('data-drawing-marquee');
        await page.mouse.up();
        expect(await table.getAttribute('data-drawing-selected'), `${button}: the selection`).toBe(
          was,
        );
        // a wheel over the window does not zoom the table
        const view = await scale();
        await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(250);
        expect(await scale(), `${button}: the view after a wheel`).toEqual(view);
        // …and the window is still the one that was open
        await expect(page.getByTestId(id)).toBeVisible();
      }
      // the control: the same drag from empty table beside the windows DOES draw a frame, and the same wheel on the table zooms
      await closeDrawers(page);
      const pic = await box(dom.canvas);
      const [fx, fy] = await emptySpot(page);
      const from = { x: fx, y: fy };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 140, from.y - 90, { steps: 8 });
      await expect(table).toHaveAttribute('data-drawing-marquee', /.+/);
      await page.mouse.up();
      const view = await scale();
      await page.mouse.move(pic.x + pic.width / 2, pic.y + pic.height / 2);
      await page.mouse.wheel(0, -300);
      await expect.poll(scale).not.toEqual(view);
    });

    test('the series flow takes the chrome away and gives it back – the table is the same node', async ({
      page,
    }) => {
      const dom = await chrome(page, 'none');
      await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '16' });
      await closeDrawers(page);
      await page.getByTestId('view-zoom-in').click();
      const table = page.getByTestId('table-view');
      const scaleOf = async () =>
        Number(((await table.getAttribute('data-view')) ?? '').split(',')[0]);
      await restingTable(page);
      const before = await scaleOf();
      await table.evaluate(
        (el) => ((el as unknown as { __mark: string }).__mark = 'the same node'),
      );
      const win = await openProperties(page, 'drawing');
      await win.getByRole('button', { name: 'Serie: auf Rohlinge verteilen' }).click();
      await expect(page.getByTestId('series-card')).toBeVisible();
      // there is one workspace shell, the chrome is not in the page (the bar is hidden), Großbild is
      await expect(page.getByTestId('cam-card')).toHaveCount(1);
      for (const gone of [dom.tools, dom.strip, dom.propsDrawer, dom.partsDrawer])
        await expect(gone).toHaveCount(0);
      await expect(page.getByTestId('cam-topbar')).toBeHidden();
      await expect(page.getByTestId('stage-wide')).toBeVisible();
      expect(await table.evaluate((el) => (el as unknown as { __mark?: string }).__mark)).toBe(
        'the same node',
      );
      // and back: the chrome returns, the table is the node it was, the view is where it was left (the flow's own refit aside)
      await page.getByTestId('series-back').click();
      await expect(dom.strip).toBeVisible();
      await expect(dom.tools).toBeVisible();
      await expect(page.getByTestId('stage-wide')).toHaveCount(0);
      await expect(page.getByTestId('cam-topbar')).toBeVisible();
      expect(await table.evaluate((el) => (el as unknown as { __mark?: string }).__mark)).toBe(
        'the same node',
      );
      await restingTable(page);
      expect(Math.abs((await scaleOf()) - before) / before).toBeLessThan(0.01);
    });
  });
}

/** A place on the empty table: clear of the part, the legend, the cluster, the column and the strip */
async function emptySpot(page: Page): Promise<[number, number]> {
  const pic = await box(camDom(page).canvas);
  // (the fit keeps 32 px at the sides and the foot: 14 px from the corner lies on no part)
  return [pic.x + 14, pic.y + pic.height - 14];
}

/* ---------- the strip ---------- */

const STRIP_WIDTHS = [1280, 1138, 1024, 820, 700] as const;
/** The container query of the strip: words above 52 rem of its own width, symbols alone at or below */
const STRIP_WORDS_ABOVE = 832;

test('the strip shows words where it has the room and symbols alone where it has not – the names are the words at every width, the hint line stays', async ({
  page,
}) => {
  const dom = await chrome(page);
  const names = ['Fangen', 'Anzeigen', 'Probleme', 'Teile', 'G-Code erzeugen'];
  for (const width of STRIP_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(150);
    const strip = await box(dom.strip);
    const words = strip.width > STRIP_WORDS_ABOVE;
    const where = `${width} px (strip ${Math.round(strip.width)}): `;
    // the same names at every width: the word, matched whole
    for (const n of names) await expect(stripButton(page, n), where + n).toBeVisible();
    // the word of a window button is on the screen only where there is room; below, it is clipped to nothing (kept for the name)
    for (const [id, word] of [
      ['cam-problems-toggle', 'Probleme'],
      ['cam-parts-toggle', 'Teile'],
    ] as const) {
      const w = await box(page.getByTestId(id).locator('.cam-strip-word'));
      if (words) expect(w.width, `${where}${word} is written out`).toBeGreaterThan(20);
      else expect(w.width, `${where}${word} is a symbol alone`).toBeLessThanOrEqual(1.5);
      await expect(page.getByTestId(id), where + word).toHaveAccessibleName(word);
    }
    // the hand-over keeps its words at every width (the one primary action)
    expect(
      (await box(stripButton(page, 'G-Code erzeugen'))).width,
      where + 'hand-over',
    ).toBeGreaterThan(100);
    // the hint line is there, a target high, inside the strip, and has room for words
    const hint = await box(dom.hint);
    expect(hint.height, where + 'hint').toBeGreaterThanOrEqual(TARGET_MIN);
    expect(hint.width, where + 'hint width').toBeGreaterThanOrEqual(width >= 820 ? 150 : 90);
    expect(hint.x).toBeGreaterThanOrEqual(strip.x - 0.5);
    expect(right(hint)).toBeLessThanOrEqual(right(strip) + 0.5);
    // every button of the strip: a target, 8 px from the next, inside
    const buttons = await Promise.all((await dom.strip.getByRole('button').all()).map(box));
    for (const [i, b] of buttons.entries()) {
      expect(b.height, `${where}button ${i}`).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(right(b), `${where}button ${i} inside the strip`).toBeLessThanOrEqual(
        right(strip) + 0.5,
      );
      if (i > 0)
        expect(b.x - right(buttons[i - 1]!), `${where}button ${i}`).toBeGreaterThanOrEqual(7.5);
    }
  }
});

test('a part that will not be cut is said where the eye is: the strip’s buttons do not move when the count comes, the hint line names it, and the hand-over says it once more where the operator lands', async ({
  page,
}) => {
  const dom = await chrome(page, 'none');
  // a plate that is cut, and a second part that will not be
  await tool(page, 'Rechteck').click();
  await tool(page, 'Rechteck').click();
  await restingTable(page);
  const ids = [
    'cam-snap',
    'cam-display-button',
    'cam-problems-toggle',
    'cam-parts-toggle',
    'cam-hand-over',
  ];
  const xs = () => Promise.all(ids.map(async (id) => (await box(page.getByTestId(id))).x));
  const widths = () => Promise.all(ids.map(async (id) => (await box(page.getByTestId(id))).width));
  const before = { xs: await xs(), widths: await widths() };
  await expect(page.getByTestId('cam-problems-toggle')).toHaveAttribute(
    'aria-description',
    'Keine Probleme',
  );
  // a 2 × 2 hole is too small for the cutter: the program leaves it out
  await dom.bar.getByLabel('Bearbeitung Kontur 2', { exact: true }).selectOption('inside');
  await setField(page, 'Breite Kontur 2 (mm)', '2');
  await setField(page, 'Höhe Kontur 2 (mm)', '2');
  await expect(page.getByTestId('cam-problems-toggle')).toHaveAttribute(
    'aria-description',
    '1 Problem',
  );
  const after = { xs: await xs(), widths: await widths() };
  for (const [i, id] of ids.entries()) {
    expect(after.xs[i]!, `${id} does not move when the count comes`).toBeCloseTo(before.xs[i]!, 0);
    expect(after.widths[i]!, `${id} keeps its width`).toBeCloseTo(before.widths[i]!, 0);
  }
  // the hint line says it – once the function used last has faded – and does not say the standing sentence
  await expect(dom.hint).toHaveAttribute('data-kind', 'attention', { timeout: 8000 });
  await expect(dom.hint).toContainText('1 Teil wird nicht gefräst – Probleme öffnen');
  // the hand-over stays one tap and stays open; the operator lands on the Job and is told there as well
  const handOver = page.getByTestId('cam-hand-over');
  await expect(handOver).toBeEnabled();
  await handOver.click();
  await expect(camCard(page)).toHaveCount(0);
  await expect(page.getByTestId('toasts')).toContainText('1 Teil wird nicht gefräst');
});

/** A touch at the middle of the control reaches it (nothing lies over it) */
const reached = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return hit !== null && el.contains(hit);
  });

test('an alarm is a row of the grid between the picture and the strip: the strip, the foot of a window, PAUSE and NOT-HALT stay in reach, there is ONE banner and the toasts leave its words alone', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  // (the connection card is where `connect` leaves the page: the tab "CAM" is the way into the drawing)
  await page.getByTestId('step-cam').click();
  await expect(camCard(page)).toBeVisible();
  const dom = camDom(page);
  await expect(dom.tools).toBeVisible();
  await tool(page, 'Rechteck').click();
  await restingTable(page);
  const pic = page.locator('.cam-pic');
  const before = await box(pic);

  // the machine goes into an alarm (what a Jackpot is at power-up until it is homed or unlocked)
  await page.evaluate(() => {
    const w = window as unknown as { __status: string; __socket: { emit(line: string): void } };
    w.__status = '<Alarm|MPos:5.000,5.000,-10.000|FS:0,0|WCO:0.000,0.000,0.000>';
    w.__socket.emit('ALARM:1');
  });
  // exactly one banner in the page, and it is in the workspace's grid – not laid over its foot
  await expect(page.locator('.alarm')).toHaveCount(1);
  const banner = camCard(page).locator('.alarm');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveCSS('position', 'static');
  const b = await box(banner);
  const strip = await box(dom.strip);
  const after = await box(pic);
  expect(b.y, 'the banner starts under the picture').toBeGreaterThanOrEqual(bottom(after) - 0.5);
  expect(bottom(b), 'and ends above the strip').toBeLessThanOrEqual(strip.y + 0.5);
  expect(after.height, 'the picture gave it the room').toBeLessThan(before.height - b.height + 1);
  expect(after.y, 'and did not move').toBeCloseTo(before.y, 0);

  // the strip: every button is reached at its middle (it was a banner that took the touch)
  for (const id of [
    'cam-snap',
    'cam-display-button',
    'cam-problems-toggle',
    'cam-parts-toggle',
    'cam-hand-over',
  ]) {
    expect(await reached(page.getByTestId(id)), `${id} is reached with an alarm showing`).toBe(
      true,
    );
  }
  // PAUSE and NOT-HALT are where they were, and the banner's own hold is a safety control: 48 px, reached
  expect(await reached(pause(page))).toBe(true);
  expect(await reached(estop(page))).toBe(true);
  const unlock = banner.locator('.hold');
  expect(
    (await box(unlock)).height,
    'the hold of the banner keeps the app’s token',
  ).toBeGreaterThanOrEqual(SAFETY_MIN);
  expect(await reached(unlock)).toBe(true);

  // a window is a share of the picture's height: it shrinks with the picture, its foot stays above the banner and is not covered
  await stripButton(page, 'Teile').click();
  const win = await box(dom.partsDrawer);
  expect(bottom(win), 'the window ends inside the picture').toBeLessThanOrEqual(
    bottom(after) + 0.5,
  );
  expect(bottom(win)).toBeLessThanOrEqual(b.y + 0.5);
  const foot = await dom.partsDrawer.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.bottom - 3);
    return hit !== null && el.contains(hit);
  });
  expect(foot, 'a touch at the foot of the window reaches the window').toBe(true);
  await closeDrawers(page);

  // the toasts (the alarm's own is one) lie clear of the banner's words
  await expect(page.getByTestId('toasts').locator('> *').first()).toBeVisible();
  const toasts = await Promise.all(
    (await page.getByTestId('toasts').locator('> *').all()).map(box),
  );
  for (const [i, toast] of toasts.entries()) {
    expect(overlaps(toast, b), `toast ${i} does not cover the banner`).toBe(false);
  }
});

/* ---------- the top bar's tiers ---------- */

/** Where the row drops things, by the container's own width (the viewport less the column and margins: 94 px) – `cambar.css` */
const BAR_TIERS = { cutter: 1170, copy: 952, short: 848, size: 723 };
/** The five widths of the strip, and the narrowest window of the one layout (600 px: 506 px of room, 495 needed) */
const BAR_WIDTHS = [...STRIP_WIDTHS, 600] as const;

async function barRow(page: Page) {
  return page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('.cam-topbar-row')!;
    const container = document.querySelector<HTMLElement>('[data-testid="cam-topbar"]')!;
    const c = container.getBoundingClientRect();
    const items: { name: string; x: number; r: number; w: number; h: number }[] = [];
    for (const el of row.querySelectorAll<HTMLElement>('button, select, input')) {
      if (el.closest('[aria-hidden="true"]') && !el.matches('select, input')) continue;
      const shell = el.closest<HTMLElement>(
        '[data-slot="select-control"], [data-slot="input-control"]',
      );
      const b = (shell ?? el).getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      items.push({
        name: el.getAttribute('aria-label') ?? el.getAttribute('data-testid') ?? el.tagName,
        x: b.x,
        r: b.right,
        w: b.width,
        h: b.height,
      });
    }
    const bar = document.querySelector('[data-testid="cam-bar"]')!.getBoundingClientRect();
    return {
      container: { x: c.x, r: c.right, w: c.width },
      bar: { h: bar.height },
      rowHeight: row.getBoundingClientRect().height,
      overflow: container.scrollWidth - container.clientWidth,
      items: items.sort((a, b) => a.x - b.x),
    };
  });
}

test('the top bar drops what it has no room for, tier by tier – no overlap, no overflow, one height – at every width and in every kind of state', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const dom = await chrome(page, 'none');
  const states: [string, () => Promise<void>][] = [
    ['rectangle', () => tool(page, 'Rechteck').click()],
    [
      'ellipse (Rx, Ry)',
      async () => {
        await tool(page, 'Weitere Formen').click();
        await tool(page, 'Ellipse').click();
        await expect(page.getByTestId('cam-bar-size-rx')).toBeVisible();
      },
    ],
    [
      'slot (L, B)',
      async () => {
        await tool(page, 'Langloch').click();
        await expect(page.getByTestId('cam-bar-size-l')).toBeVisible();
      },
    ],
    ['circle', () => tool(page, 'Kreis').click()],
    ['text', () => tool(page, 'Text').click()],
    [
      'everything at once ("verschieden")',
      async () => {
        await closeDrawers(page);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press('Control+a');
        await expect(dom.bar).toHaveAttribute('data-count', '5');
      },
    ],
    [
      'not cut',
      async () => {
        await dom.bar.getByLabel('Bearbeitung der Auswahl').selectOption('none');
      },
    ],
  ];
  const seenTiers = new Set<string>();
  for (const [state, enter] of states) {
    // (a state is entered at a width that has room for what it shows: the narrow ones drop the size fields)
    await page.setViewportSize({ width: 1280, height: 800 });
    await enter();
    for (const width of BAR_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(100);
      const m = await barRow(page);
      const where = `${state} @${width} (container ${Math.round(m.container.w)})`;
      expect(m.rowHeight, `${where}: the row is one target`).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(m.bar.h, `${where}: the bar is 44`).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(m.bar.h, `${where}: the bar is 44`).toBeLessThan(TARGET_MIN + 1.5);
      expect(m.overflow, `${where}: nothing overflows the row`).toBeLessThanOrEqual(1);
      for (const [i, item] of m.items.entries()) {
        expect(item.h, `${where}: ${item.name} is a target high`).toBeGreaterThanOrEqual(
          TARGET_MIN,
        );
        expect(item.x, `${where}: ${item.name} starts inside`).toBeGreaterThanOrEqual(
          m.container.x - 0.5,
        );
        expect(item.r, `${where}: ${item.name} ends inside`).toBeLessThanOrEqual(
          m.container.r + 0.5,
        );
        if (i > 0) {
          expect(
            item.x - m.items[i - 1]!.r,
            `${where}: ${m.items[i - 1]!.name} → ${item.name}`,
          ).toBeGreaterThanOrEqual(7.5);
        }
      }
      // the tiers, by the container's width: what is there and what is gone (only where a part is selected)
      const container = m.container.w;
      const has = (testId: string) => page.getByTestId(testId).isVisible();
      if (state === 'rectangle' || state === 'circle') {
        expect(await has('cam-bar-tool-box'), `${where}: the cutter`).toBe(
          container > BAR_TIERS.cutter,
        );
        expect(await has('cam-bar-duplicate'), `${where}: copy`).toBe(container > BAR_TIERS.copy);
        expect(await has('cam-bar-delete'), `${where}: delete`).toBe(container > BAR_TIERS.copy);
        expect(await has('cam-bar-size'), `${where}: the size`).toBe(container > BAR_TIERS.size);
        // below the tier the short word stands before the field – a WORD (35 px of "Tiefe"), never a bare letter
        const short = dom.bar.locator('.cam-bar-dshort');
        expect(await short.isVisible(), `${where}: the short word`).toBe(
          container <= BAR_TIERS.short,
        );
        if (container <= BAR_TIERS.short) {
          await expect(short, `${where}: it is "Tiefe"`).toHaveText('Tiefe');
          expect((await box(short)).width, `${where}: more than a letter`).toBeGreaterThan(25);
        }
        expect(await dom.bar.locator('.cam-bar-dword').isVisible(), `${where}: the word`).toBe(
          container > BAR_TIERS.short,
        );
        seenTiers.add(
          [
            container > BAR_TIERS.cutter,
            container > BAR_TIERS.copy,
            container > BAR_TIERS.short,
            container > BAR_TIERS.size,
          ].join(),
        );
        // the names stay whole for assistive technology wherever the words are letters
        await expect(dom.bar.locator('input').first()).toHaveAccessibleName(
          /tiefe Kontur \d \(mm\)$/,
        );
      }
    }
  }
  // the five widths walked through five different tiers of the row
  expect(seenTiers.size).toBe(5);
});

/* ---------- the column ---------- */

test('the column: seven symbol buttons, a tap puts the shape on the table selected, the labels are the names', async ({
  page,
}) => {
  const dom = await chrome(page, 'none');
  const names = [
    'Rechteck',
    'Kreis',
    'Langloch',
    'Text',
    'Datei (DXF, SVG)',
    'Weitere Formen',
    'Messen',
  ];
  const buttons = dom.tools.getByRole('button');
  expect(await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(
    names,
  );
  const boxes = await Promise.all((await buttons.all()).map(box));
  const column = await box(dom.tools);
  for (const [i, b] of boxes.entries()) {
    expect(b.width, names[i]).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(b.height, names[i]).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(b.x, names[i]).toBeGreaterThanOrEqual(column.x - 0.5);
    expect(right(b), names[i]).toBeLessThanOrEqual(right(column) + 0.5);
    if (i > 0)
      expect(b.y - bottom(boxes[i - 1]!), `${names[i - 1]} → ${names[i]}`).toBeGreaterThanOrEqual(
        7.5,
      );
  }
  // the column fits the stage, below the status bar, and ends before the picture
  const status = await box(page.locator('.statusbar'));
  expect(column.y).toBeGreaterThanOrEqual(status.y + status.height - 0.5);
  expect(bottom(column)).toBeLessThanOrEqual(
    bottom(await box(dom.root.getByTestId('cam-card'))) + 0.5,
  );
  expect(right(column)).toBeLessThanOrEqual((await box(dom.canvas)).x + 0.5);
  // a tap adds the shape at once, selected: the bar, the table and the hint line all say so
  await tool(page, 'Rechteck').click();
  await expect(dom.bar).toHaveAttribute('data-state', 'parts');
  await expect(dom.bar).toHaveAttribute('data-numbers', '1');
  await expect(page.getByTestId('table-view')).toHaveAttribute('data-drawing-selected', /.+/);
  await expect(dom.hint).toContainText('Rechteck hinzugefügt');
  await tool(page, 'Kreis').click();
  await expect(dom.bar).toHaveAttribute('data-numbers', '2');
});

test('the further shapes are a flyout: it opens beside its button, a choice adds the shape and closes it, a tap elsewhere closes it', async ({
  page,
}) => {
  const dom = await chrome(page, 'none');
  const more = tool(page, 'Weitere Formen');
  const fly = page.getByTestId('cam-shapes-more');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(fly).toBeHidden();
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(fly).toBeVisible();
  const f = await box(fly);
  const column = await box(dom.tools);
  expect(f.x, 'beside the column, not over it').toBeGreaterThanOrEqual(right(column));
  const status = await box(page.locator('.statusbar'));
  expect(f.y).toBeGreaterThanOrEqual(status.y + status.height);
  const shapes = await fly.getByRole('button').all();
  expect(shapes).toHaveLength(4);
  for (const shape of shapes) expect((await box(shape)).height).toBeGreaterThanOrEqual(TARGET_MIN);
  await expect(fly.getByRole('button', { name: 'Stern' })).toBeVisible();
  await tool(page, 'Stern').click();
  await expect(fly).toBeHidden();
  await expect(dom.bar).toHaveAttribute('data-state', 'parts');
  await expect(dom.hint).toContainText('Stern hinzugefügt');
  // opened again, a tap on the empty table beside it closes it – and adds nothing
  await more.click();
  await expect(fly).toBeVisible();
  const [x, y] = await emptySpot(page);
  await page.mouse.click(x, y);
  await expect(fly).toBeHidden();
  await openParts(page);
  await expect(page.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(1);
});

test('the labels switch widens the column to its words, clear of the legend and the view’s buttons – and stays over a reload', async ({
  page,
}) => {
  const dom = await chrome(page);
  const before = await box(dom.tools);
  const picture = await box(dom.canvas);
  // "Anzeigen" → "Beschriftungen zeigen" (a device setting, off at first)
  await page.getByTestId('cam-display-button').click();
  const labels = page.getByTestId('cam-labels');
  await expect(labels).not.toBeChecked();
  await labels.click();
  // (a tap on the empty table closes the menu; the selection it lets go of is no matter here)
  await page.mouse.click(...(await emptySpot(page)));
  await expect(dom.tools).toHaveAttribute('data-labels', '');
  await expect.poll(async () => (await box(dom.tools)).width).toBeGreaterThan(before.width + 60);
  const wide = await box(dom.tools);
  expect(wide.width, 'the column is as wide as its widest word, not wider').toBeLessThanOrEqual(
    200,
  );
  expect(right(wide)).toBeLessThanOrEqual((await box(dom.canvas)).x + 0.5);
  // the words are the names the buttons had
  const words = await dom.tools
    .getByRole('button')
    .evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
  expect(words).toEqual([
    'Rechteck',
    'Kreis',
    'Langloch',
    'Text',
    'Datei',
    'Weitere Formen',
    'Messen',
  ]);
  for (const b of await dom.tools.getByRole('button').all())
    expect((await box(b)).height).toBeGreaterThanOrEqual(TARGET_MIN);
  // the legend and the view's buttons stay clear of it
  const legend = await box(page.getByTestId('stage-legend'));
  expect(overlaps(legend, wide)).toBe(false);
  for (const b of await dom.cluster.getByRole('button').all())
    expect(overlaps(await box(b), wide)).toBe(false);
  // the picture gave the room, nothing else moved
  const after = await box(dom.canvas);
  expect(after.x).toBeGreaterThan(picture.x);
  expect(after.y).toBe(picture.y);
  // over a reload it is still on – and it is this device's: the setting is in the browser's storage, not in a settings document
  await page.reload();
  await page.getByTestId('step-cam').click();
  await expect(camDom(page).tools).toHaveAttribute('data-labels', '');
  expect((await box(camDom(page).tools)).width).toBeGreaterThan(before.width + 60);
});

test('the menu "Anzeigen" has a third row, "Bezugspunkt der Zeichnung": a full target 8 px from the next and in reach, off at first – and on, the hint line says where the parts lie from the zero, in the line it always was', async ({
  page,
}) => {
  // (Stage 4, decision 5: the drawing's numbers are work coordinates, so this never connects – no machine is asked)
  const dom = await chrome(page);
  const table = page.getByTestId('table-view');
  const display = page.getByTestId('cam-display-button');
  const menu = page.getByTestId('cam-display');
  const origin = page.getByTestId('cam-origin');
  const stored = () => page.evaluate(() => localStorage.getItem('lowrider-control.dragAids'));
  const before = {
    hint: await box(dom.hint),
    strip: await box(dom.strip),
    picture: await box(dom.canvas),
  };

  // the menu: three switches, each a target high, 8 px apart, the third (the new one) the last – and the menu, which grew by one row
  // upward over the picture, stays under the picture's top and every row is reached by a touch at its middle
  await display.click();
  await expect(menu).toBeVisible();
  const rows = menu.locator('label');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(2)).toContainText('Bezugspunkt der Zeichnung');
  const boxes = await Promise.all((await rows.all()).map(box));
  for (const [i, b] of boxes.entries()) {
    expect(b.height, `row ${i}`).toBeGreaterThanOrEqual(TARGET_MIN);
    if (i > 0)
      expect(b.y - bottom(boxes[i - 1]!), `row ${i} from the row above`).toBeGreaterThanOrEqual(
        7.5,
      );
    expect(await reached(rows.nth(i)), `row ${i} is reached`).toBe(true);
  }
  const open = await box(menu);
  const pic = await box(dom.canvas);
  expect(open.y, 'the menu lies under the picture’s top').toBeGreaterThanOrEqual(pic.y - 0.5);
  expect(right(open)).toBeLessThanOrEqual(right(pic) + 0.5);
  // the aid is off at first, and the line says no such thing
  await expect(origin).not.toBeChecked();
  await expect(dom.hint).not.toHaveAttribute('data-kind', 'origin');

  // switched on: remembered with the other two (this device's choice) …
  await origin.click();
  await expect(origin).toBeChecked();
  expect(JSON.parse((await stored())!)).toEqual({ snap: true, gaps: true, origin: true });
  await display.click();
  await expect(menu).toBeHidden();

  // … and the line says where the SELECTED part (the circle) lies from the zero – once the function used last has faded – with the
  // numbers of the box the table itself reports (the line says hundredths, the table's attribute tenths)
  await expect(dom.hint).toHaveAttribute('data-kind', 'origin', { timeout: 8000 });
  const said = async () => {
    // (a range and its unit are bound with non-breaking spaces, so the line never breaks inside "X 12 … 72" or before "mm")
    const m = /X (−?[\d.,]+) … (−?[\d,.]+) · Y (−?[\d,.]+) … (−?[\d,.]+) mm/.exec(
      ((await dom.hint.textContent()) ?? '').replaceAll('\u00a0', ' '),
    );
    return m ? m.slice(1).map((s) => Number(s.replace('−', '-').replace(',', '.'))) : null;
  };
  /** The table's own box of what is selected, [x0, y0, x1, y1] */
  const selected = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const agree = async (what: string, wanted: number[]) => {
    await expect.poll(said, what).not.toBeNull();
    const [x0, x1, y0, y1] = (await said())!;
    const [bx0, by0, bx1, by1] = wanted as [number, number, number, number];
    for (const [got, want] of [
      [x0!, bx0],
      [x1!, bx1],
      [y0!, by0],
      [y1!, by1],
    ] as const)
      expect(Math.abs(got - want), `${what}: ${got} against ${want}`).toBeLessThanOrEqual(0.06);
  };
  await expect(dom.hint).toContainText('Auswahl ab Nullpunkt: X ');
  const circle = await selected();
  await agree('the circle', circle);

  // everything selected: the box of both parts, still "Auswahl" (the table's own box has to have grown first)
  await selectAllParts(page);
  await expect.poll(async () => (await selected()).join()).not.toBe(circle.join());
  const both = await selected();
  await agree('both parts', both);
  await expect(dom.hint).toContainText('Auswahl ab Nullpunkt');
  // nothing selected: the same box, and the line says it is all of them
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(dom.hint).toContainText('Alle Teile ab Nullpunkt: X ');
  await agree('all parts', both);

  // the line is the line it always was: the same box, a target high, and nothing around it moved
  const after = {
    hint: await box(dom.hint),
    strip: await box(dom.strip),
    picture: await box(dom.canvas),
  };
  for (const key of ['hint', 'strip', 'picture'] as const)
    for (const side of ['x', 'y', 'width', 'height'] as const)
      expect(after[key][side], `${key}.${side} with the readout`).toBeCloseTo(before[key][side], 0);
  expect(after.hint.height).toBeGreaterThanOrEqual(TARGET_MIN);

  // off again: the readout goes, the standing sentence comes back (or the note of what was just done)
  await display.click();
  await origin.click();
  await expect(origin).not.toBeChecked();
  expect(JSON.parse((await stored())!)).toEqual({ snap: true, gaps: true, origin: false });
  await display.click();
  await expect(dom.hint).not.toHaveAttribute('data-kind', 'origin');
});

test('a long press on a button of the column names it and triggers nothing; a plain tap still adds (mouse)', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'ipad', 'a mouse');
  const dom = await chrome(page, 'none');
  const rect = tool(page, 'Rechteck');
  const b = await box(rect);
  const status = await box(page.locator('.statusbar'));
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  // not yet: 500 ms is the time
  await page.waitForTimeout(300);
  await expect(page.getByTestId('name-hint')).toHaveCount(0);
  await page.waitForTimeout(350);
  const name = page.getByTestId('name-hint');
  await expect(name).toHaveText('Rechteck');
  const n = await box(name);
  expect(n.x, 'beside the button').toBeGreaterThanOrEqual(right(b));
  expect(n.y, 'below the status bar').toBeGreaterThanOrEqual(status.y + status.height);
  await page.mouse.up();
  // nothing was added by the press that named it
  await page.waitForTimeout(200);
  await expect(dom.bar).toHaveAttribute('data-state', 'empty');
  await expect(name).toHaveCount(0, { timeout: 4000 });
  // a mouse that slides off before the time shows nothing
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + 60);
  await page.waitForTimeout(700);
  await expect(page.getByTestId('name-hint')).toHaveCount(0);
  await page.mouse.up();
  // a plain click adds the shape, as ever
  await rect.click();
  await expect(dom.bar).toHaveAttribute('data-state', 'parts');
});

/** One CDP touch event: the real thing, the way a finger comes down, moves and goes */
function touch(
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: { x: number; y: number; id: number }[],
) {
  return cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 8, radiusY: 8 })),
  });
}

test('a long press by finger names the button and adds nothing; a tap adds; a second finger or a slide takes the name away', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'real touches through the protocol: the touch project');
  await page.setViewportSize({ width: 1180, height: 820 });
  const dom = await chrome(page, 'none');
  const cdp = await page.context().newCDPSession(page);
  const rect = await box(tool(page, 'Rechteck'));
  const circle = await box(tool(page, 'Kreis'));
  const at = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const name = page.getByTestId('name-hint');
  await touch(cdp, 'touchStart', [{ ...at(rect), id: 1 }]);
  await page.waitForTimeout(700);
  await expect(name).toHaveText('Rechteck');
  expect((await box(name)).x).toBeGreaterThanOrEqual(right(rect));
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(300);
  await expect(dom.bar).toHaveAttribute('data-state', 'empty');
  await expect(name).toHaveCount(0, { timeout: 4000 });
  // a plain tap adds the shape
  await touch(cdp, 'touchStart', [{ ...at(rect), id: 2 }]);
  await touch(cdp, 'touchEnd', []);
  await expect(dom.bar).toHaveAttribute('data-state', 'parts');
  await expect(dom.bar).toHaveAttribute('data-numbers', '1');
  // a second finger before the time: no name, and no shape of the circle's
  await touch(cdp, 'touchStart', [{ ...at(circle), id: 3 }]);
  await page.waitForTimeout(200);
  await touch(cdp, 'touchStart', [
    { ...at(circle), id: 3 },
    { x: 700, y: 400, id: 4 },
  ]);
  await page.waitForTimeout(700);
  await expect(name).toHaveCount(0);
  await touch(cdp, 'touchEnd', []);
  // a finger that slides off after the name showed takes it away, and nothing is added
  await touch(cdp, 'touchStart', [{ ...at(circle), id: 5 }]);
  await page.waitForTimeout(700);
  await expect(name).toHaveText('Kreis');
  await touch(cdp, 'touchMove', [{ x: at(circle).x + 300, y: at(circle).y, id: 5 }]);
  await page.waitForTimeout(100);
  await expect(name).toHaveCount(0);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(200);
  await expect(dom.bar).toHaveAttribute('data-numbers', '1');
  await expect(dom.bar).toHaveAttribute('data-count', '1');
});

test('a long press names the top bar’s "…", the view’s "Einpassen", a strip button and a window’s close button – and triggers nothing (mouse)', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'ipad', 'a mouse');
  const dom = await chrome(page);
  const status = await box(page.locator('.statusbar'));
  const name = page.getByTestId('name-hint');
  /** Holds the mouse on a control for 700 ms: the name shows beside it, whole and below the status bar; the lift does nothing */
  async function held(control: Locator, text: string | RegExp) {
    const b = await box(control);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(300);
    await expect(name, 'not before the time').toHaveCount(0);
    await page.waitForTimeout(400);
    await expect(name).toHaveText(text);
    const n = await box(name);
    expect(n.y, 'below the status bar').toBeGreaterThanOrEqual(status.y + status.height - 0.5);
    expect(n.x).toBeGreaterThanOrEqual(0);
    expect(right(n)).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
    await page.mouse.up();
    await page.waitForTimeout(150);
  }
  // "…": the window did not open
  await held(page.getByTestId('cam-top-props'), 'Eigenschaften öffnen');
  await expect(dom.propsDrawer).toBeHidden();
  // "Einpassen": the view did not move (zoomed in first, so that a fit would change the scale – it does after a plain click)
  await page.getByTestId('view-zoom-in').click();
  const zoomed = (await restingTable(page)).scale;
  await held(page.getByTestId('view-fit'), 'Einpassen');
  expect((await restingTable(page)).scale, 'a long press fitted nothing').toBeCloseTo(zoomed, 3);
  // a strip button: no window opened
  await held(page.getByTestId('cam-parts-toggle'), 'Teile');
  await expect(dom.partsDrawer).toBeHidden();
  // the bar's copy: nothing was copied
  const bar = await box(dom.bar);
  expect(bar.height).toBeGreaterThan(0);
  await held(page.getByTestId('cam-bar-delete'), 'Auswahl löschen');
  await expect(dom.bar).toHaveAttribute('data-count', '1');
  // a window's close button: the window stays open; a click closes it
  await openParts(page);
  await held(page.getByTestId('cam-parts-drawer-close'), 'Teile schließen');
  await expect(dom.partsDrawer).toBeVisible();
  await page.getByTestId('cam-parts-drawer-close').click();
  await expect(dom.partsDrawer).toBeHidden();
  // and a plain click still does what the button does
  await page.getByTestId('cam-top-props').click();
  await expect(dom.propsDrawer).toBeVisible();
  await page.getByTestId('cam-top-props').click();
  await page.getByTestId('view-fit').click();
  await expect
    .poll(async () => Math.abs((await restingTable(page)).scale - zoomed) > 0.01)
    .toBe(true);
});

test('a long press by finger names a button of the top bar and one of the strip and does nothing; a tap still opens the window', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'real touches through the protocol: the touch project');
  await page.setViewportSize({ width: 1180, height: 820 });
  const dom = await chrome(page);
  const cdp = await page.context().newCDPSession(page);
  const at = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const name = page.getByTestId('name-hint');
  for (const [id, text, window] of [
    ['cam-top-props', 'Eigenschaften öffnen', dom.propsDrawer],
    ['cam-parts-toggle', 'Teile', dom.partsDrawer],
  ] as const) {
    const b = await box(page.getByTestId(id));
    await touch(cdp, 'touchStart', [{ ...at(b), id: 1 }]);
    await page.waitForTimeout(700);
    await expect(name).toHaveText(text);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(250);
    await expect(window, `${id}: the long press opened nothing`).toBeHidden();
    await expect(name).toHaveCount(0, { timeout: 4000 });
    // a plain tap opens it, and a tap again closes it
    await touch(cdp, 'touchStart', [{ ...at(b), id: 2 }]);
    await touch(cdp, 'touchEnd', []);
    await expect(window).toBeVisible();
    await touch(cdp, 'touchStart', [{ ...at(b), id: 3 }]);
    await touch(cdp, 'touchEnd', []);
    await expect(window).toBeHidden();
  }
});

/* ---------- the windows ---------- */

test('one window at a time: the strip’s buttons and the bar’s "…" open and close them, say so as their state – and the strip has no door to the properties', async ({
  page,
}) => {
  const dom = await chrome(page);
  await expect(page.getByTestId('cam-props-toggle')).toHaveCount(0);
  const more = page.getByTestId('cam-top-props');
  const state = async () =>
    Object.fromEntries(
      await Promise.all(
        WINDOWS.map(async ([n, id]) => [n, await page.getByTestId(id).isVisible()] as const),
      ),
    );
  expect(await state()).toEqual({ Teile: false, Eigenschaften: false, Probleme: false });
  await stripButton(page, 'Teile').click();
  await expect(stripButton(page, 'Teile')).toHaveAttribute('aria-expanded', 'true');
  expect(await state()).toEqual({ Teile: true, Eigenschaften: false, Probleme: false });
  // another one takes the place of the first
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(stripButton(page, 'Teile')).toHaveAttribute('aria-expanded', 'false');
  expect(await state()).toEqual({ Teile: false, Eigenschaften: true, Probleme: false });
  // with a part selected the properties open on the tab of the part
  await expect(dom.propsDrawer.getByRole('button', { name: 'Teil', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await stripButton(page, 'Probleme').click();
  expect(await state()).toEqual({ Teile: false, Eigenschaften: false, Probleme: true });
  // the second tap on the same button closes it; so does the window's own button
  await stripButton(page, 'Probleme').click();
  expect(await state()).toEqual({ Teile: false, Eigenschaften: false, Probleme: false });
  await more.click();
  await page.getByTestId('cam-props-window-close').click();
  expect(await state()).toEqual({ Teile: false, Eigenschaften: false, Probleme: false });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  // with nothing selected the properties open on the tab of the drawing as a whole
  await closeDrawers(page);
  await page.mouse.click(...(await emptySpot(page)));
  await expect(dom.bar).toHaveAttribute('data-state', 'none');
  await more.click();
  await expect(
    dom.propsDrawer.getByRole('button', { name: 'Zeichnung', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('the tab of the properties window a hand switches to starts at its top – the two tabs do not share a scroll position', async ({
  page,
}) => {
  // Both tabs lie in one scroller, so what the hand scrolled on one tab was where the other one opened – the tab "Teil" up with
  // its first fields (the width) a screen above the window's top (found by this case, fixed in `TabPanel`). Repro: select a part,
  // "…", tab "Zeichnung", scroll its foot, tab "Teil".
  await chrome(page);
  const win = await openProperties(page, 'drawing');
  const body = win.locator('.panel-body');
  await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
  expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  await win.getByRole('button', { name: 'Teil', exact: true }).click();
  const width = win.getByTestId('cam-props-part').getByLabel('Breite (mm)', { exact: true });
  const circleWidth = win
    .getByTestId('cam-props-part')
    .getByLabel('Durchmesser (mm)', { exact: true });
  const first = (await width.count()) > 0 ? width : circleWidth;
  const at = await inReach(page, first, body);
  expect(
    at.inside && at.reached,
    `the first field of the tab "Teil" is in reach: ${JSON.stringify(at)}`,
  ).toBe(true);
});

/* ---------- the quick search ---------- */

test('the quick search lands in the window that holds the answer and clicks and focuses nothing', async ({
  page,
}) => {
  const dom = await chrome(page);
  const search = async (query: string) => {
    await page.getByTestId('find-button').click();
    await page.getByTestId('find-input').fill(query);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('find-list')).toBeHidden();
  };
  const focusedInWindow = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      return el !== null && el.closest('.float-window') !== null;
    });
  const cases: { query: string; anchor: string; window: string }[] = [
    { query: 'Farbgruppen', anchor: 'cam-colors', window: 'cam-props-window' },
    { query: 'Teile', anchor: 'cam-how', window: 'cam-parts-drawer' },
    { query: 'Probleme', anchor: 'cam-done', window: 'cam-problems-window' },
    { query: 'Eigenschaften', anchor: 'cam-props', window: 'cam-props-window' },
  ];
  for (const c of cases) {
    await closeDrawers(page);
    await search(c.query);
    const target = page.locator(`[data-find~="${c.anchor}"]`).first();
    await expect(target, `${c.query}: outlined`).toHaveClass(/found/);
    await expect(page.getByTestId(c.window), `${c.query}: the window is open`).toBeVisible();
    await expect(target).toBeInViewport();
    expect(await focusedInWindow(), `${c.query}: no control of the window took the focus`).toBe(
      false,
    );
  }
  // the tab of the drawing as a whole is brought up for a field that lies on it, and the part's tab for one of the part's
  await closeDrawers(page);
  await openProperties(page, 'part');
  await search('Standard-Frästiefe');
  await expect(
    dom.propsDrawer.getByRole('button', { name: 'Zeichnung', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-find~="cam-default-depth"]')).toHaveClass(/found/);
  // nothing the search reached was changed: the drawing still holds its two parts and the same selection
  await openParts(page);
  await expect(page.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(2);
});
