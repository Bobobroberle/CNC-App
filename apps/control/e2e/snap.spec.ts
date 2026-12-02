import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  clearSelection,
  closeDrawers,
  drawShape,
  drawThreePlates,
  goTo,
  moreOptions,
  onStage,
  openApp,
  openCam,
  rested,
  restingTable,
  selectEverything,
  stripButton,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * Snapping to the lines of the other parts and of the stock while a part is dragged, and the gaps to the
 * neighbours – on the table of the drawing workspace. Three plates by hand (x from, y from, x to, y to):
 *   A: 0 0 40 20      B: 100 40 130 70      C: 60 100 110 110
 * The table says what it shows in `data-drawing-snap` (the guides, only while something snapped) and
 * `data-drawing-gaps` (only while a part is held), and the box of the selection in `data-drawing-selected`.
 *
 * A press selects nothing (it draws a frame: `lib/camPress.ts`), so a part is TAPPED first – that selects it, alone – and
 * then taken and carried: a press on a SELECTED part takes hold of it, and a drag moves ALL that is selected (here the one
 * part, or in the last case two). The other parts are not selected, so they are what the carried part snaps to.
 *
 * A drag here starts beyond the tap slop along x alone, so the part follows the finger from there with no lag in
 * y – a finger that goes on `dx` px moves the part by exactly that much. It takes a part on its bottom line, 10 mm
 * from the corner: clear of the handles of a part that is selected (a corner and the middle of the side – a handle is
 * taken before the part itself, within 24 px of it, a little less inside a small frame). The one case with a 20 mm part
 * takes it in the middle of its frame, where a small selected part (under 96 px on the screen) takes hold anywhere.
 *
 * Layout M (Stage 3.2): "Fangen" is a button of the strip under the picture (`aria-pressed`), "Abstände zeigen" a box in the menu
 * "Anzeigen" next to it, "Alles auswählen"/"Auswahl aufheben" are in the properties window – and a window or the menu over the
 * table takes the taps that land on it, so each gesture starts with them put away.
 */

const SNAP_PX = 8;
/** The three plates (x from, y from, x to, y to); A is the one that is carried */
const A = [0, 0, 40, 20];
const B = [100, 40, 130, 70];
const table = (page: Page) => page.getByTestId('table-view');
const selectedBox = async (page: Page) =>
  ((await table(page).getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
const json = async (page: Page, name: string) => {
  const text = await table(page).getAttribute(name);
  return text === null ? null : (JSON.parse(text) as unknown);
};
const guides = (page: Page) => json(page, 'data-drawing-snap');
const gapTexts = async (page: Page) =>
  ((await json(page, 'data-drawing-gaps')) as { side: string; text: string }[] | null)?.map((g) => [
    g.side,
    g.text,
  ]) ?? null;
/** The frame a press draws across the table, x from, y from, x to, y to in mm – null while none is drawn */
const frame = async (page: Page) => {
  const text = await table(page).getAttribute('data-drawing-marquee');
  return text === null ? null : text.split(',').map(Number);
};
const frameHits = async (page: Page) =>
  JSON.parse((await table(page).getAttribute('data-drawing-marquee-hits')) ?? 'null') as
    | number[]
    | null;
const gaps = async (page: Page) =>
  (
    (await json(page, 'data-drawing-gaps')) as
      | { side: string; gap: number; equal: boolean }[]
      | null
  )?.map((g) => [g.side, g.gap, g.equal]) ?? null;

async function setup(page: Page) {
  await openApp(page);
  const cam = await drawThreePlates(page);
  await restingTable(page);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  const g = await restingTable(page);
  // The threshold in mm at this zoom; the grid is 1 mm here (below 12 px/mm), so a line that is 0.8 of the
  // threshold away is further from the grid's nearest whole mm than from the line itself
  expect(g.scale).toBeLessThan(10);
  const threshold = SNAP_PX / g.scale;
  const off = Math.min(0.8 * threshold, 1.4);
  expect(off).toBeGreaterThan(0.6);
  return { cam, g, threshold, off };
}

/**
 * A TAP at a point of a part's line selects it – and it alone, unless a key says otherwise (Shift: adds). A press does not
 * (it draws a frame), and a tap on a part that is selected already leaves the selection as it is. `box` is what the
 * selection must be then (x from, y from, x to, y to): a tap that took more than that part fails here, before a drag.
 */
async function tapSelect(
  page: Page,
  work: { x: number; y: number },
  box: number[],
  keys: string[] = [],
) {
  await closeDrawers(page);
  const spot = await tableSpot(page, work);
  expect(await onStage(page, spot), 'the tap is on the stage').toBe(true);
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.click(spot.x, spot.y);
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
  near(await rested(page, () => selectedBox(page)), box);
}

/**
 * Takes a SELECTED part at a point of its line and carries it by (dx, dy) px: `to` moves on, `up` lets go (the part is
 * tapped first – see `tapSelect`; a press on a part that is not selected would draw a frame and move nothing)
 */
async function carry(page: Page, work: { x: number; y: number }, keys: string[] = []) {
  await expect(table(page), 'the part is selected before it is pressed').toHaveAttribute(
    'data-drawing-selected',
    /\d/,
  );
  await closeDrawers(page);
  const from = await tableSpot(page, work);
  expect(await onStage(page, from), 'the grip is on the stage').toBe(true);
  await page.mouse.move(from.x, from.y);
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y);
  return {
    to: (dx: number, dy: number) => page.mouse.move(from.x + 6 + dx, from.y + dy, { steps: 4 }),
    up: async () => {
      await page.mouse.up();
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    },
  };
}

const near = (box: number[], want: number[], digits = 1) => {
  expect(box).toHaveLength(4);
  box.forEach((v, i) => expect(v, `box[${i}] of ${box}`).toBeCloseTo(want[i]!, digits));
};

test('a dragged part snaps to the line of another one – the guide and the gaps show only while it is held', async ({
  page,
}) => {
  const { cam, g, off } = await setup(page);
  const undo = cam.getByRole('button', { name: 'Rückgängig', exact: true });
  await tapSelect(page, { x: 10, y: 0 }, A);
  const carrying = await carry(page, { x: 10, y: 0 });
  // A's left edge 60 + off: C's left edge (60) is nearer than the grid's whole mm
  await carrying.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  near(await rested(page, () => selectedBox(page)), [60, 30, 100, 50]);
  // The guide runs from A (y 30…50) to C (y 100…110) along x = 60
  expect(await guides(page)).toEqual([{ axis: 'x', at: 60, from: 30, to: 110 }]);
  // The room to the neighbours across from it: B on the right touches (its left edge is 100), C 50 above
  expect(await gaps(page)).toEqual([
    ['right', 0, false],
    ['up', 50, false],
  ]);
  // On, out of reach of every line: nobody snaps, the grid keeps its whole mm, the guide is gone
  await carrying.to(75.4 * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).toBeNull();
  near(await rested(page, () => selectedBox(page)), [75, 30, 115, 50]);
  // …and back on the line
  await carrying.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  await carrying.up();
  // Let go: the guide and the gaps are gone, the part stays on the line
  await expect.poll(() => guides(page)).toBeNull();
  expect(await gaps(page)).toBeNull();
  near(await rested(page, () => selectedBox(page)), [60, 30, 100, 50]);
  // The whole drag is one step of undo
  await undo.click();
  near(await rested(page, () => selectedBox(page)), [0, 0, 40, 20]);
});

test('snaps a middle line too, and the two axes each to another part', async ({ page }) => {
  const { g, off } = await setup(page);
  await tapSelect(page, { x: 10, y: 0 }, A);
  const carrying = await carry(page, { x: 10, y: 0 });
  // x: A's middle (its left edge + 20) off from C's middle (85); y: A's bottom off from B's bottom (40)
  await carrying.to((65 - off) * g.scale, -(40 - off) * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  near(await rested(page, () => selectedBox(page)), [65, 40, 105, 60]);
  const found = (await guides(page)) as { axis: string; at: number; from: number; to: number }[];
  expect(found.sort((p, q) => p.axis.localeCompare(q.axis))).toEqual([
    // x = 85 from A's foot (40) up to C's top (110); y = 40 from A's left (65) across to B's right (130)
    { axis: 'x', at: 85, from: 40, to: 110 },
    { axis: 'y', at: 40, from: 65, to: 130 },
  ]);
  await carrying.up();
});

test('Alt turns snapping off for a drag – held when it starts or while it goes on – the gaps stay', async ({
  page,
}) => {
  const { cam, g, off } = await setup(page);
  const undo = cam.getByRole('button', { name: 'Rückgängig', exact: true });
  // Alt down first: the grid alone and no guide, though the gaps show
  await tapSelect(page, { x: 10, y: 0 }, A);
  const alt = await carry(page, { x: 10, y: 0 }, ['Alt']);
  await alt.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => gaps(page)).not.toBeNull();
  expect(await guides(page)).toBeNull();
  // The grid's whole mm: 60 + off rounds away from the line
  expect((await rested(page, () => selectedBox(page)))[0]).toBe(Math.round(60 + off));
  await alt.up();
  await undo.click();
  near(await rested(page, () => selectedBox(page)), [0, 0, 40, 20]);

  // Without Alt the same drag snaps – Alt pressed on the way takes it away at once, let go brings it back
  await tapSelect(page, { x: 10, y: 0 }, A);
  const on = await carry(page, { x: 10, y: 0 });
  await on.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  await page.keyboard.down('Alt');
  await on.to((60 + off) * g.scale + 1, -30 * g.scale);
  await expect.poll(() => guides(page)).toBeNull();
  expect(await gaps(page)).not.toBeNull();
  await page.keyboard.up('Alt');
  await on.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  await on.up();
  near(await rested(page, () => selectedBox(page)), [60, 30, 100, 50]);
});

test('"Fangen" and "Abstände zeigen" are switches of the strip – on, remembered, and no step of undo', async ({
  page,
}) => {
  const { cam, g, off } = await setup(page);
  // "Fangen" is a button of the strip with a state, "Abstände zeigen" a box in the menu "Anzeigen": both are on from the start,
  // each a full target. The menu lies over the table while it is open – it is put away before the part is taken.
  const snap = stripButton(page, 'Fangen');
  const display = stripButton(page, 'Anzeigen');
  const menu = camDom(page).strip.getByTestId('cam-display');
  const spaces = menu.getByTestId('cam-gaps');
  const openMenu = async () => {
    if ((await display.getAttribute('aria-expanded')) !== 'true') await display.click();
    await expect(menu).toBeVisible();
  };
  const closeMenu = async () => {
    if ((await display.getAttribute('aria-expanded')) === 'true') await display.click();
    await expect(menu).toBeHidden();
  };
  for (const button of [snap, display]) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(box.width).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await expect(snap).toHaveAttribute('aria-pressed', 'true');
  await expect(menu).toBeHidden();
  await openMenu();
  await expect(spaces).toBeChecked();
  expect(
    (await spaces.locator('xpath=ancestor::label').boundingBox())!.height,
  ).toBeGreaterThanOrEqual(TARGET_MIN);
  await closeMenu();
  const undo = cam.getByRole('button', { name: 'Rückgängig', exact: true });

  await snap.click();
  await expect(snap).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('lowrider-control.dragAids'))).toBe(
    // (the third switch of the menu, "Bezugspunkt der Zeichnung", is stored with the other two: off until it is switched on)
    JSON.stringify({ snap: false, gaps: true, origin: false }),
  );
  await tapSelect(page, { x: 10, y: 0 }, A);
  const drag = await carry(page, { x: 10, y: 0 });
  await drag.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => gaps(page)).not.toBeNull();
  expect(await guides(page)).toBeNull();
  expect((await rested(page, () => selectedBox(page)))[0]).toBe(Math.round(60 + off));
  await drag.up();
  // The switches are no step of the drawing: the one step of undo is the drag
  await undo.click();
  near(await rested(page, () => selectedBox(page)), [0, 0, 40, 20]);

  // The gaps off, snapping on: the guide shows, the numbers do not
  await snap.click();
  await expect(snap).toHaveAttribute('aria-pressed', 'true');
  await openMenu();
  await spaces.click();
  await expect(spaces).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('lowrider-control.dragAids'))).toBe(
    JSON.stringify({ snap: true, gaps: false, origin: false }),
  );
  await closeMenu();
  await tapSelect(page, { x: 10, y: 0 }, A);
  const again = await carry(page, { x: 10, y: 0 });
  await again.to((60 + off) * g.scale, -30 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  expect(await gaps(page)).toBeNull();
  await again.up();
  await openMenu();
  await spaces.click();
  await expect(spaces).toBeChecked();
  await closeMenu();
});

test('snaps to the stock where one is entered, and to nothing of it where none is', async ({
  page,
}) => {
  const { cam, off } = await setup(page);
  // No stock: A's left edge −off from the stock's would-be edge goes to the grid's whole mm
  const g = await restingTable(page);
  await tapSelect(page, { x: 10, y: 0 }, A);
  const free = await carry(page, { x: 10, y: 0 });
  await free.to(-off * g.scale, -60 * g.scale);
  await expect.poll(() => selectedBox(page).then((b) => b[1])).toBeCloseTo(60, 0);
  expect((await rested(page, () => selectedBox(page)))[0]).toBe(Math.round(-off));
  expect(await guides(page)).toBeNull();
  await free.up();
  await cam.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  near(await rested(page, () => selectedBox(page)), [0, 0, 40, 20]);

  // The stock is entered in the Job room
  await goTo(page, 'Job');
  await moreOptions(page, 'workpiece');
  const material = page.getByTestId('setup-material');
  await material.getByLabel('Länge X (mm)').fill('150');
  await material.getByLabel('Breite Y (mm)').fill('120');
  await material.getByLabel('Dicke Z (mm)').fill('18');
  await material.getByRole('button', { name: /^Maße übernehmen/ }).click();
  await page.getByTestId('step-cam').click();
  const geometry = await restingTable(page);
  await tapSelect(page, { x: 10, y: 0 }, A);
  const bound = await carry(page, { x: 10, y: 0 });
  await bound.to(-off * geometry.scale, -60 * geometry.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  near(await rested(page, () => selectedBox(page)), [0, 60, 40, 80]);
  // The guide runs along the stock's left edge, from its foot (0) to A's top… and up to the stock's top (120)
  expect(await guides(page)).toEqual([{ axis: 'x', at: 0, from: 0, to: 120 }]);
  await bound.up();
});

test("names two equal gaps on opposite sides, with the number in the app's format", async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  const cam = camRoot(page);
  // L: 0 0 20.5 20 · R: 99.5 0 119.5 20 · M: 60 0 80 20 between them – at x 50 both gaps are 29.5
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '20,5', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '20',
    'Höhe (mm)': '20',
    'X links (mm)': '99,5',
    'Y unten (mm)': '0',
  });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '20',
    'Höhe (mm)': '20',
    'X links (mm)': '60',
    'Y unten (mm)': '0',
  });
  await clearSelection(page);
  // The middle part is tapped, then taken in the middle of its frame: it is 20 mm wide, so no place of its line is clear of
  // the reach of its handles (a corner and the middle of each side are 10 mm apart, and inside a small frame a handle
  // reaches a quarter of its short side – 5 mm). A selected part that is small on the screen (under 96 px) takes hold
  // anywhere in its frame, so the middle does; a press at the middle of its bottom side would be that handle's, a resize.
  // At the fitted view of this picture (wide, and not as tall as a panel's neighbour was) the 20 mm are about 108 px – not
  // small – so the view is zoomed out once, by the button of the cluster (it stops at the view's own limit: 72 px at the tablet's
  // 3.6 px/mm, 94 px at the desktop's 4.7): the precondition the case needs, made and then measured.
  const fitted = await restingTable(page);
  await camDom(page).cluster.getByRole('button', { name: 'Verkleinern', exact: true }).click();
  await expect.poll(async () => (await restingTable(page)).scale).toBeLessThan(fitted.scale * 0.9);
  const g = await restingTable(page);
  expect(20 * g.scale).toBeLessThan(96);
  await tapSelect(page, { x: 70, y: 10 }, [60, 0, 80, 20]);
  const carrying = await carry(page, { x: 70, y: 10 });
  await carrying.to(-10 * g.scale, 0);
  await expect
    .poll(() => gaps(page))
    .toEqual([
      ['left', 29.5, true],
      ['right', 29.5, true],
    ]);
  // Both carry the equals sign – the state is in the words as well as in the colour
  expect(await gapTexts(page)).toEqual([
    ['left', '= 29,5 mm'],
    ['right', '= 29,5 mm'],
  ]);
  // Two mm on: 31.5 and 27.5 – no longer equal, plain numbers
  await carrying.to(-8 * g.scale, 0);
  await expect
    .poll(() => gaps(page))
    .toEqual([
      ['left', 31.5, false],
      ['right', 27.5, false],
    ]);
  expect(await gapTexts(page)).toEqual([
    ['left', '31,5 mm'],
    ['right', '27,5 mm'],
  ]);
  await carrying.up();
  expect(await gaps(page)).toBeNull();
});

test('a press on the line of a part that is NOT selected draws a frame and moves nothing – the selected part stands, no guide, no gap numbers', async ({
  page,
}) => {
  const { g } = await setup(page);
  await tapSelect(page, { x: 10, y: 0 }, A);
  // B's bottom line, 10 mm from its corner. B is not selected, and A's frame, handles and line are far away: the press
  // takes hold of nothing – it draws a frame
  await closeDrawers(page);
  const from = await tableSpot(page, { x: 110, y: 40 });
  expect(await onStage(page, from), 'the press is on the stage').toBe(true);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y);
  // 10 mm to the right and 10 mm up from the press: inside B, and touching nothing else
  await page.mouse.move(from.x + 6 + 10 * g.scale, from.y - 10 * g.scale, { steps: 4 });
  await expect.poll(() => frame(page)).not.toBeNull();
  // The frame runs from where the finger came down to where it is now – B is not dragged away from under it
  const drawn = (await rested(page, () => frame(page)))!;
  expect(drawn[0]!).toBeCloseTo(110, 0);
  expect(drawn[1]!).toBeCloseTo(40, 0);
  expect(drawn[2]!).toBeGreaterThan(119);
  expect(drawn[3]!).toBeCloseTo(50, 0);
  // It touches B (one group) – and while it is drawn nothing is selected by it yet: A is still the selection, where it was
  expect(await frameHits(page)).toHaveLength(1);
  near(await rested(page, () => selectedBox(page)), A);
  // Nothing is held: no guide, no gap numbers (they belong to a part that is carried)
  expect(await guides(page)).toBeNull();
  expect(await gaps(page)).toBeNull();
  await page.mouse.up();
  // Let go: the frame is gone, B is what it touched – selected where it stands, never moved
  await expect.poll(() => frame(page)).toBeNull();
  near(await rested(page, () => selectedBox(page)), B);
  expect(await guides(page)).toBeNull();
  expect(await gaps(page)).toBeNull();
  // Nothing of the drawing changed: the three plates are where they were – the box of all of them is what it was drawn as
  await selectEverything(page);
  near(await rested(page, () => selectedBox(page)), [0, 0, 130, 110]);
});

test('a drag on a selected part carries ALL that is selected and snaps it as ONE box to the lines of the part that is not', async ({
  page,
}) => {
  const { cam, g, off } = await setup(page);
  const undo = cam.getByRole('button', { name: 'Rückgängig', exact: true });
  // A, then B added with Shift: the selection is A and B, 0 0 130 70 – C (60 100 110 110) stays out of it
  await tapSelect(page, { x: 10, y: 0 }, A);
  await tapSelect(page, { x: 110, y: 40 }, [0, 0, 130, 70], ['Shift']);
  // A press on A's line takes the whole selection. Its right side (130) is 20 mm from C's right side (110): the finger goes
  // 20 − off mm to the left, which leaves that side `off` mm from C's – nearer to the line than to the grid's whole mm – and
  // 10.4 mm up, clear of every line in y
  const carrying = await carry(page, { x: 10, y: 0 });
  await carrying.to(-(20 - off) * g.scale, -10.4 * g.scale);
  await expect.poll(() => guides(page)).not.toBeNull();
  // Both moved, as one box: B's right side – the selection's – is on C's right side, A went along (its right side alone
  // would be 21.4: nowhere near a line), the grid took the 10.4 up to a whole mm
  near(await rested(page, () => selectedBox(page)), [-20, 10, 110, 80]);
  // The guide runs along x = 110 from the moved box (y 10…80) up to C's top (110)
  expect(await guides(page)).toEqual([{ axis: 'x', at: 110, from: 10, to: 110 }]);
  // C is across from it above, 20 mm of room; nothing beside it – A and B are in the box that moves
  expect(await gaps(page)).toEqual([['up', 20, false]]);
  await carrying.up();
  await expect.poll(() => guides(page)).toBeNull();
  expect(await gaps(page)).toBeNull();
  near(await rested(page, () => selectedBox(page)), [-20, 10, 110, 80]);
  // One step of undo for both
  await undo.click();
  near(await rested(page, () => selectedBox(page)), [0, 0, 130, 70]);
});
