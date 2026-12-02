import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import {
  camRoot,
  drawShape,
  goTo,
  inReach,
  onStage,
  openApp,
  restingTable,
  tableGeometry,
  tableSpot,
  tableWork,
  TARGET_MIN,
} from './helpers';

/**
 * The fixed buttons of the table view in the drawing workspace – Hand, Vergrößern, Verkleinern, Einpassen – lying over
 * the picture at its right edge (`components/ViewCluster.tsx`, `.view-cluster` in `stage.css`).
 *
 * What is measured: that each button does what its name says to the view (`data-view` of the table: scale, origin);
 * that the hand turns a drag on a part into a move of the VIEW and that it is its switch, not another change, that
 * makes the difference (the same drag with the hand off moves the part); that the hand shows by more than colour;
 * that there is ONE "Einpassen" in the place; and where the four buttons lie at the viewports that matter – a column
 * where the picture is tall enough, a row where it is not (the machine's screen at the sheet's half rest) – whole
 * inside the picture, ≥ the touch target, ≥ 8 px apart, clear of the head of the stage and of the sheet, each
 * reached by a touch at its middle (`inReach`), and no button of them taking the touch that belongs to the picture.
 *
 * Two plates and a circle (work mm): A rectangle 0 0 40 20 · B rectangle 100 40 130 70 · C circle Ø 20 at 60 100.
 */

const A = { x: 20, y: 10 };
const A_EDGE = { x: 0, y: 10 }; // the left side of A: a press there takes A once A is selected
const B = { x: 115, y: 55 };

async function drawing(page: Page, sheetFull = false) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  // (on the machine's screen the drawing is made at the sheet's largest rest – the table lies behind it – and then
  // the sheet goes back to the half rest, where the table is above it)
  if (sheetFull) await page.locator('[data-slot="sheet-larger"]').click();
  const cam = camRoot(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '20',
    'X Mitte (mm)': '60',
    'Y Mitte (mm)': '100',
  });
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  if (sheetFull) {
    await page.locator('[data-slot="sheet-smaller"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
  }
  return restingTable(page);
}

const cluster = (page: Page) => page.getByTestId('view-cluster');
const hand = (page: Page) => cluster(page).getByRole('button', { name: 'Hand', exact: true });
const zoomIn = (page: Page) =>
  cluster(page).getByRole('button', { name: 'Vergrößern', exact: true });
const zoomOut = (page: Page) =>
  cluster(page).getByRole('button', { name: 'Verkleinern', exact: true });
const fit = (page: Page) => cluster(page).getByRole('button', { name: 'Einpassen', exact: true });
const buttons = (page: Page) => [hand(page), zoomIn(page), zoomOut(page), fit(page)];
const picture = (page: Page) => page.locator('.stage-canvas');
const sheet = (page: Page) => page.locator('[data-slot="sheet"]');

/** The box of what is selected, in work mm as the table says it (u/v are x/y) */
const selectedBox = (page: Page) =>
  page.getByTestId('table-view').evaluate((el) => el.getAttribute('data-drawing-selected'));

/** Waits until the view has come to rest and says how it lies */
const rest = (page: Page) => restingTable(page);

/** A tap on the table at a work point – not within the time of a double tap of the last one */
async function tapTable(page: Page, work: { x: number; y: number }) {
  const at = await tableSpot(page, work);
  expect(await onStage(page, at), `${work.x},${work.y} is on the stage`).toBe(true);
  await page.waitForTimeout(400);
  await page.mouse.click(at.x, at.y);
}

/** A drag with the mouse from a place on the page by (dx, dy), slowly enough to leave no fling behind */
async function dragMouse(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

const near = (value: number, wanted: number, within: number) =>
  expect(Math.abs(value - wanted), `${value} is within ${within} of ${wanted}`).toBeLessThanOrEqual(
    within,
  );

/* ---------- what each button does to the view ---------- */

test('Vergrößern and Verkleinern zoom the view by one step about its middle, within a glide', async ({
  page,
}) => {
  const fitted = await drawing(page);
  const middle = {
    x: fitted.box.x + fitted.box.width / 2,
    y: fitted.box.y + fitted.box.height / 2,
  };
  const under = await tableWork(page, middle);

  await zoomIn(page).click();
  const once = await rest(page);
  near(once.scale / fitted.scale, 1.5, 0.03);
  // about the middle: the place under the middle of the picture is the one that was there
  const after = await tableWork(page, middle);
  near(after.x, under.x, 0.5);
  near(after.y, under.y, 0.5);

  await zoomIn(page).click();
  const twice = await rest(page);
  near(twice.scale / fitted.scale, 2.25, 0.05);

  await zoomOut(page).click();
  const back = await rest(page);
  near(back.scale / fitted.scale, 1.5, 0.03);
  const still = await tableWork(page, middle);
  near(still.x, under.x, 0.5);
  near(still.y, under.y, 0.5);
});

test('Einpassen fits the whole picture again after a zoom – and is the only one of that name', async ({
  page,
}) => {
  const fitted = await drawing(page);
  await expect(page.getByRole('button', { name: 'Einpassen', exact: true })).toHaveCount(1);
  await zoomIn(page).click();
  await rest(page);
  await zoomIn(page).click();
  const zoomed = await rest(page);
  expect(zoomed.scale).toBeGreaterThan(fitted.scale * 2);
  await fit(page).click();
  const again = await rest(page);
  near(again.scale, fitted.scale, 0.001 * fitted.scale);
  near(again.originX, fitted.originX, 1);
  near(again.originY, fitted.originY, 1);
});

test('the quick search and the key "e" still fit the view, and the search lands on the cluster’s own button', async ({
  page,
}) => {
  const fitted = await drawing(page);
  await zoomIn(page).click();
  await rest(page);
  await page.keyboard.press('e');
  near((await rest(page)).scale, fitted.scale, 0.001 * fitted.scale);
  await zoomIn(page).click();
  await rest(page);
  await page.keyboard.press('Control+k');
  await page.getByTestId('find-input').fill('Einpassen');
  await expect(page.getByTestId('find-list').getByRole('option').first()).toContainText(
    'Einpassen',
  );
  await page.keyboard.press('Enter');
  near((await rest(page)).scale, fitted.scale, 0.001 * fitted.scale);
  // the anchor the search outlines is the cluster's button – one of them in the page
  await expect(page.locator('[data-find="fit"]')).toHaveCount(1);
  await expect(cluster(page).locator('[data-find="fit"]')).toHaveCount(1);
});

/* ---------- the hand ---------- */

test('the hand shows that it is on by more than colour: aria-pressed, a thicker rim, a filled hand', async ({
  page,
}) => {
  await drawing(page);
  const rim = (b: Locator) => b.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
  const filled = (b: Locator) => b.locator('svg[data-filled]').count();
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'false');
  const off = await rim(hand(page));
  expect(await filled(hand(page))).toBe(0);
  await hand(page).click();
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await rim(hand(page))).toBeGreaterThan(off);
  expect(await filled(hand(page))).toBe(1);
  // none of the other three is a switch
  for (const other of [zoomIn(page), zoomOut(page), fit(page)]) {
    await expect(other).not.toHaveAttribute('aria-pressed', /.*/);
  }
  await hand(page).click();
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await rim(hand(page))).toBe(off);
});

test('with the hand on a drag on a part moves the VIEW, never the part; a tap still selects; off, the same drag moves the part', async ({
  page,
}) => {
  await drawing(page);
  // A is the part taken: a tap selects it, so that a press on its line would take hold of it
  await tapTable(page, A);
  await expect.poll(() => selectedBox(page)).toBe('0.0,0.0,40.0,20.0');
  await hand(page).click();
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'true');

  const before = await rest(page);
  const edge = await tableSpot(page, A_EDGE);
  await dragMouse(page, edge, 70, 45);
  const moved = await rest(page);
  // the view went with the hand: by what the mouse travelled, give or take the slop the gesture layer waits for
  near(moved.originX - before.originX, 70, 8);
  near(moved.originY - before.originY, 45, 8);
  expect(moved.scale).toBe(before.scale);
  // and the part did not move
  expect(await selectedBox(page)).toBe('0.0,0.0,40.0,20.0');

  // a tap still selects: B, beside the part that is selected
  await tapTable(page, B);
  await expect.poll(() => selectedBox(page)).toBe('100.0,40.0,130.0,70.0');
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'true');
  // the view is where the hand left it – a tap moves nothing
  const tapped = await rest(page);
  near(tapped.originX, moved.originX, 0.5);
  near(tapped.originY, moved.originY, 0.5);

  // the hand off: the same drag on the selected part's line moves the PART
  await hand(page).click();
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'false');
  const g = await tableGeometry(page);
  const lineOfB = await tableSpot(page, { x: 100, y: 55 });
  await dragMouse(page, lineOfB, 60, 0);
  await expect.poll(() => selectedBox(page)).not.toBe('100.0,40.0,130.0,70.0');
  const after = await rest(page);
  near(after.originX, g.originX, 0.5);
  near(after.originY, g.originY, 0.5);
});

test('a finger or the mouse that goes down on a button never starts a gesture on the picture below', async ({
  page,
}) => {
  await drawing(page);
  await tapTable(page, A);
  await expect.poll(() => selectedBox(page)).toBe('0.0,0.0,40.0,20.0');
  const before = await rest(page);
  for (const button of [hand(page), zoomIn(page), zoomOut(page), fit(page)]) {
    const box = (await button.boundingBox())!;
    // down on the button, up 90 px away: no pan, nothing selected or moved
    await dragMouse(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, -90, 60);
  }
  await page.waitForTimeout(300);
  expect(await selectedBox(page)).toBe('0.0,0.0,40.0,20.0');
  const after = await rest(page);
  // (Einpassen was not pressed – a press that ends elsewhere is no click – and the view is as it was)
  near(after.scale, before.scale, 1e-9);
  near(after.originX, before.originX, 0.5);
  near(after.originY, before.originY, 0.5);
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'false');
});

/* ---------- one Einpassen ---------- */

test('there is one "Einpassen" in the drawing workspace and the stage head keeps its own in the other places', async ({
  page,
}) => {
  await drawing(page);
  const fits = page.getByRole('button', { name: 'Einpassen', exact: true });
  await expect(fits).toHaveCount(1);
  await expect(cluster(page).getByRole('button', { name: 'Einpassen', exact: true })).toHaveCount(
    1,
  );
  await expect(page.locator('.stage-head').getByRole('button', { name: 'Einpassen' })).toHaveCount(
    0,
  );
  // Einrichten shows the picture with its own head: its Einpassen, none of the cluster
  await goTo(page, 'Einrichten');
  await expect(page.getByTestId('view-cluster')).toHaveCount(0);
  await expect(fits).toHaveCount(1);
  await expect(page.locator('.stage-head').getByRole('button', { name: 'Einpassen' })).toHaveCount(
    1,
  );
});

/* ---------- where the four buttons lie ---------- */

interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
}
const overlap = (a: Spot, b: Spot) =>
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5;

/**
 * The geometry of the cluster at the viewport the page has now: whole inside the picture, each button the touch
 * target at least, 8 px between neighbours, clear of the head of the stage, of the sheet and of PAUSE and NOT-HALT,
 * reached by a touch at its middle, and in a column or a row as the picture's height asks. Returns the layout.
 */
async function geometry(page: Page): Promise<'column' | 'row'> {
  // the touch target the page asks for here: 48 px, 56 on the machine's own touch screen (coarse pointer under
  // 1024 px) – read from the token through a box that is that high, never written down as a number. The box is put
  // where the cluster lives: the CAM chrome has a token of its own (`TARGET_MIN`), the rest of the app keeps 48.
  const target = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:var(--target)';
    const where = document.querySelector('[data-testid="view-cluster-host"]') ?? document.body;
    where.append(probe);
    const px = probe.getBoundingClientRect().height;
    probe.remove();
    return px;
  });
  expect(target).toBeGreaterThanOrEqual(TARGET_MIN);
  const machineScreen = await page.evaluate(
    () => matchMedia('(pointer: coarse) and (max-width: 1023px)').matches,
  );
  if (machineScreen) expect(target).toBeGreaterThanOrEqual(55.5);
  const canvas = (await picture(page).boundingBox())!;
  const boxes = await Promise.all(buttons(page).map(async (b) => (await b.boundingBox())!));
  for (const [i, box] of boxes.entries()) {
    expect(box.width, `button ${i} is a target wide`).toBeGreaterThanOrEqual(target - 0.5);
    expect(box.height, `button ${i} is a target high`).toBeGreaterThanOrEqual(target - 0.5);
    expect(box.x, `button ${i} inside the picture, left`).toBeGreaterThanOrEqual(canvas.x - 0.5);
    expect(box.y, `button ${i} inside the picture, top`).toBeGreaterThanOrEqual(canvas.y - 0.5);
    expect(box.x + box.width, `button ${i} inside, right`).toBeLessThanOrEqual(
      canvas.x + canvas.width + 0.5,
    );
    expect(box.y + box.height, `button ${i} inside, bottom`).toBeLessThanOrEqual(
      canvas.y + canvas.height + 0.5,
    );
    const reach = await inReach(page, buttons(page)[i]!, picture(page));
    expect(reach.reached, `a touch at the middle of button ${i} reaches it`).toBe(true);
    expect(reach.inside, `button ${i} lies inside the picture`).toBe(true);
  }
  const column = new Set(boxes.map((b) => Math.round(b.x))).size === 1;
  const row = new Set(boxes.map((b) => Math.round(b.y))).size === 1;
  expect(column !== row, 'a column or a row, one of the two').toBe(true);
  // 8 px between neighbours, in the order Hand, Vergrößern, Verkleinern, Einpassen
  for (let i = 1; i < boxes.length; i++) {
    const a = boxes[i - 1]!;
    const b = boxes[i]!;
    const gap = column ? b.y - (a.y + a.height) : b.x - (a.x + a.width);
    expect(gap, `gap before button ${i}`).toBeGreaterThanOrEqual(7.5);
    expect(overlap(a, b), `buttons ${i - 1} and ${i} do not overlap`).toBe(false);
  }
  // clear of the head of the stage, PAUSE and NOT-HALT, and of the sheet
  const around: Locator[] = [page.locator('.stage-head'), page.getByTestId('pause')];
  if ((await sheet(page).count()) > 0) around.push(sheet(page));
  for (const other of around) {
    if (!(await other.isVisible())) continue;
    const box = (await other.boundingBox())!;
    for (const [i, b] of boxes.entries()) {
      expect(
        overlap(b, box),
        `button ${i} clear of ${await other.evaluate((e) => e.className)}`,
      ).toBe(false);
    }
  }
  // at the right edge of the picture, within a margin of it
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  expect(canvas.x + canvas.width - right).toBeLessThanOrEqual(16);
  // the host takes no touch: the picture beside the buttons answers a touch there
  const beside = {
    x: canvas.x + canvas.width / 2,
    y: canvas.y + canvas.height / 2,
  };
  expect(await onStage(page, beside)).toBe(true);
  return column ? 'column' : 'row';
}

test('desktop 1280 × 720: a column in the top right corner of the picture', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await drawing(page);
  expect(await geometry(page)).toBe('column');
  const canvas = (await picture(page).boundingBox())!;
  const first = (await hand(page).boundingBox())!;
  expect(first.y - canvas.y).toBeLessThanOrEqual(16);
});

test('tablet 1138 × 712: a column', async ({ page }) => {
  await page.setViewportSize({ width: 1138, height: 712 });
  await drawing(page);
  expect(await geometry(page)).toBe('column');
});

test('iPad upright 820 × 1180: a column', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await drawing(page);
  expect(await geometry(page)).toBe('column');
});

test('the machine screen 800 × 600: a row in the bottom right corner at the sheet’s half rest and at the peek, a column on a taller screen, nothing at full', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await drawing(page, true);
  await expect(sheet(page)).toHaveAttribute('data-level', 'half');
  // the machine's own screen is a touch screen under 1024 px: its targets are the larger ones
  const canvas = (await picture(page).boundingBox())!;
  expect(canvas.height, 'the picture is short at the half rest').toBeLessThan(264);
  expect(await geometry(page)).toBe('row');
  const row = await Promise.all(buttons(page).map(async (b) => (await b.boundingBox())!));
  // the bottom right corner: the legend and the head are not there at the half rest, and nothing else is
  expect(
    canvas.y + canvas.height - Math.max(...row.map((b) => b.y + b.height)),
  ).toBeLessThanOrEqual(16);

  // the sheet at its handle: the head of the stage is back (74 px), so the picture is 242 px – still too short for a
  // column of four 56 px buttons (264 px with the margins): the row stays, and it is the picture's height that says so
  await sheet(page).locator('[data-slot="sheet-smaller"]').click();
  await expect(sheet(page)).toHaveAttribute('data-level', 'peek');
  await rest(page);
  const peeked = (await picture(page).boundingBox())!;
  expect(peeked.height).toBeGreaterThan(canvas.height);
  expect(await geometry(page)).toBe(peeked.height <= 264 ? 'row' : 'column');

  // a taller screen of the same width: the picture has the room again and the buttons stand in a column
  await page.setViewportSize({ width: 800, height: 900 });
  await rest(page);
  const tall = (await picture(page).boundingBox())!;
  expect(tall.height, 'the picture is tall enough for a column').toBeGreaterThan(264);
  expect(await geometry(page)).toBe('column');
  await page.setViewportSize({ width: 800, height: 600 });
  await rest(page);

  // the sheet at its largest covers the picture – and the buttons with it: what lies at the place of each is the sheet
  await sheet(page).locator('[data-slot="sheet-larger"]').click();
  await sheet(page).locator('[data-slot="sheet-larger"]').click();
  await expect(sheet(page)).toHaveAttribute('data-level', 'full');
  for (const [i, b] of buttons(page).entries()) {
    const box = (await b.boundingBox())!;
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-slot="sheet"]') !== null,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(hit, `at full the sheet is over button ${i}`).toBe(true);
  }
});

/* ---------- a finger ---------- */

interface Finger {
  id: number;
  x: number;
  y: number;
}

class Touch {
  private constructor(private readonly cdp: CDPSession) {}
  static async on(page: Page) {
    return new Touch(await page.context().newCDPSession(page));
  }
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: Finger[]) {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: fingers.map((f) => ({ id: f.id, x: f.x, y: f.y, radiusX: 8, radiusY: 8 })),
    });
  }
  async tap(x: number, y: number) {
    await this.send('touchStart', [{ id: 1, x, y }]);
    await new Promise((resolve) => setTimeout(resolve, 60));
    await this.send('touchEnd', [{ id: 1, x, y }]);
  }
  /** One finger down at (x, y), dragged by (dx, dy) in steps, lifted there */
  async drag(x: number, y: number, dx: number, dy: number) {
    await this.send('touchStart', [{ id: 1, x, y }]);
    for (let i = 1; i <= 8; i++) {
      await this.send('touchMove', [{ id: 1, x: x + (dx * i) / 8, y: y + (dy * i) / 8 }]);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
    await this.send('touchEnd', [{ id: 1, x: x + dx, y: y + dy }]);
  }
}

const centre = async (button: Locator) => {
  const box = (await button.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('by finger at 1180 × 820: every button answers a touch, the hand turns a one-finger drag into a pan, a finger on a button starts no gesture', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'tablet',
    'real touches through the protocol: the touch project',
  );
  await page.setViewportSize({ width: 1180, height: 820 });
  const fitted = await drawing(page);
  const touch = await Touch.on(page);

  // Vergrößern and Verkleinern
  const z = await centre(zoomIn(page));
  await touch.tap(z.x, z.y);
  near((await rest(page)).scale / fitted.scale, 1.5, 0.03);
  const o = await centre(zoomOut(page));
  await touch.tap(o.x, o.y);
  near((await rest(page)).scale / fitted.scale, 1, 0.03);

  // the hand: a finger on the part's line moves the view
  await touch.tap(...(Object.values(await tableSpot(page, A)) as [number, number]));
  await expect.poll(() => selectedBox(page)).toBe('0.0,0.0,40.0,20.0');
  const h = await centre(hand(page));
  await touch.tap(h.x, h.y);
  await expect(hand(page)).toHaveAttribute('aria-pressed', 'true');
  const before = await rest(page);
  const edge = await tableSpot(page, A_EDGE);
  await touch.drag(edge.x, edge.y, 60, 40);
  const moved = await rest(page);
  // (a finger waits out a slop before the view follows it: less than the whole way, never more)
  near(moved.originX - before.originX, 60, 20);
  near(moved.originY - before.originY, 40, 20);
  expect(moved.originX - before.originX).toBeLessThanOrEqual(60.5);
  expect(await selectedBox(page)).toBe('0.0,0.0,40.0,20.0');

  // a finger that goes down on a button and drags away: no pan, the part stays
  const f = await centre(fit(page));
  const held = await rest(page);
  await touch.drag(f.x, f.y, -80, 30);
  const same = await rest(page);
  near(same.originX, held.originX, 0.5);
  near(same.originY, held.originY, 0.5);
  expect(await selectedBox(page)).toBe('0.0,0.0,40.0,20.0');

  // Einpassen by finger fits the picture again
  await touch.tap(f.x, f.y);
  near((await rest(page)).scale, fitted.scale, 0.001 * fitted.scale);
});
