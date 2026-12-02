import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  clearSelection,
  closeDrawers,
  drawShape,
  drawThreePlates,
  onStage,
  openApp,
  openParts,
  openProperties,
  pickRow,
  restingTable,
  tableSpot,
  tableWork,
  TARGET_MIN,
  tool,
} from './helpers';

/**
 * "Messen" in the drawing workspace: a mode of the screen – a tap sets the point A, the next B, a third starts
 * again; the points snap to corners, edge middles and circle centres and can be dragged; nothing is selected,
 * changed or remembered. Three plates by hand (x from, y from, x to, y to):
 *   A: 0 0 40 20      B: 100 40 130 70      C: 60 100 110 110
 * The table says what it measures in `data-drawing-measure` (JSON), the hint line under the picture in `cam-measure-result`.
 *
 * Layout M (Stage 3.2): "Messen" is a TOOL of the column (a button with `aria-pressed`, not a chip with a checkbox), the result
 * – the sentence "Punkt A steht …", then distance, ΔX, ΔY and angle and the way to clear them – is read in the HINT LINE of the
 * strip, and a window over the table takes the taps that land on it, so each gesture starts with the windows put away. The
 * modes that end one another (Messen, the Hand, "Stege setzen") go through the windows where the tabs are put by hand.
 */

const table = (page: Page) => page.getByTestId('table-view');
interface Measure {
  a: { x: number; y: number };
  b: { x: number; y: number } | null;
  distance?: number;
  dx?: number;
  dy?: number;
  angle?: number;
}
const measured = async (page: Page): Promise<Measure | null> => {
  const text = await table(page).getAttribute('data-drawing-measure');
  return text === null ? null : (JSON.parse(text) as Measure);
};
const selected = (page: Page) => table(page).getAttribute('data-drawing-selected');

async function setup(page: Page, circle = false) {
  await openApp(page);
  const cam = await drawThreePlates(page);
  if (circle) {
    // A round hole in the free middle of the table: its centre is at 30 60
    await drawShape(page, 'Kreis', {
      'Durchmesser (mm)': '10',
      'X Mitte (mm)': '30',
      'Y Mitte (mm)': '60',
    });
  }
  await restingTable(page);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  const g = await restingTable(page);
  // the hint line says the measurement; the mode is the column's tool
  const hint = camDom(page).hint;
  const mode = tool(page, 'Messen');
  /** A tap as a hand makes it – not a double tap, which would fit the view – with keys held as given */
  const tap = async (x: number, y: number, keys: string[] = []) => {
    await closeDrawers(page);
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    await page.waitForTimeout(400);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  return { cam, hint, g, mode, tap };
}

const close = (value: number | undefined, want: number, digits = 1) =>
  expect(value, `${value} ≈ ${want}`).toBeCloseTo(want, digits);

test('taps set A and B on corners, read distance, ΔX, ΔY and angle – a third tap starts again; nothing is selected', async ({
  page,
}) => {
  const { hint, mode, tap } = await setup(page);
  const result = hint.getByTestId('cam-measure-result');
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await expect(result).toHaveCount(0);
  // Off: no attribute
  expect(await measured(page)).toBeNull();

  await mode.click();
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  await expect(hint).toHaveAttribute('data-kind', 'measure');
  await expect(hint.getByTestId('cam-measure-hint')).toBeVisible();
  // A: a tap near the corner 0 0 of the first plate – on its line, where a tap would select it – snaps to it
  await tap(1, 1);
  await expect.poll(() => measured(page)).toMatchObject({ a: { x: 0, y: 0 }, b: null });
  await expect(result).toContainText('Punkt A steht');
  // B: near the corner 130 70 of the second
  await tap(131, 71);
  await expect.poll(async () => (await measured(page))?.b).toEqual({ x: 130, y: 70 });
  const m = (await measured(page))!;
  expect(m.a).toEqual({ x: 0, y: 0 });
  close(m.distance, Math.hypot(130, 70), 3);
  expect([m.dx, m.dy]).toEqual([130, 70]);
  // Counter-clockwise from the X axis, y up: atan2(70, 130)
  close(m.angle, (Math.atan2(70, 130) * 180) / Math.PI, 3);
  // The hint line says the same, in the app's format
  await expect(hint).toHaveAttribute('data-kind', 'measured');
  await expect(hint.getByTestId('cam-measure-distance')).toHaveText('147,65 mm');
  await expect(hint.getByTestId('cam-measure-dx')).toHaveText('+130,00 mm');
  await expect(hint.getByTestId('cam-measure-dy')).toHaveText('+70,00 mm');
  await expect(hint.getByTestId('cam-measure-angle')).toHaveText('28,3°');
  // A tap measures and selects nothing; the drawing is as it was
  expect(await selected(page)).toBeNull();

  // A third tap starts again – far from every feature the point stays where it was put
  await tap(30, 60);
  const again = (await measured(page))!;
  expect(again.b).toBeNull();
  close(again.a.x, 30, 0);
  close(again.a.y, 60, 0);
  expect(Math.abs(again.a.x - 30) + Math.abs(again.a.y - 60)).toBeGreaterThan(0);
  await expect(result).toContainText('Punkt A steht');

  // "Messung löschen": the points go, the mode stays; a 44 px target (the chrome's)
  const clear = result.getByRole('button', { name: 'Messung löschen' });
  const box = (await clear.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(box.width).toBeGreaterThanOrEqual(TARGET_MIN);
  await clear.click();
  expect(await measured(page)).toBeNull();
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  await expect(hint.getByTestId('cam-measure-hint')).toBeVisible();
  // Switched off, the points go with the mode
  await tap(1, 1);
  await expect.poll(() => measured(page)).not.toBeNull();
  await mode.click();
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  expect(await measured(page)).toBeNull();
  await expect(result).toHaveCount(0);
  await expect(hint).not.toHaveAttribute('data-kind', 'measured');
  // The list still has its three parts (it is mounted while its window is open: look at the rows, not at a count of a list that
  // is not there)
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(3);
});

test('snaps to edge middles and circle centres – and to nothing where nothing is clear', async ({
  page,
}) => {
  const { tap, mode } = await setup(page, true);
  await mode.click();
  // The middle of the first plate's top edge (20 20): a tap beside it
  await tap(21, 21);
  await expect.poll(async () => (await measured(page))?.a).toEqual({ x: 20, y: 20 });
  // The centre of the hole (30 60), though the tap is beside it
  await tap(31, 61);
  await expect.poll(async () => (await measured(page))?.b).toEqual({ x: 30, y: 60 });
  const m = (await measured(page))!;
  expect([m.dx, m.dy]).toEqual([10, 40]);
  close(m.distance, Math.hypot(10, 40), 3);
  // Nothing clear: 14 mm from the hole's edge and from every corner – the point is where the finger put it
  await tap(80, 85);
  const free = (await measured(page))!.a;
  expect(Math.abs(free.x - 80)).toBeLessThan(0.6);
  expect(Math.abs(free.y - 85)).toBeLessThan(0.6);
  expect(Number.isInteger(free.x) && Number.isInteger(free.y)).toBe(false);
});

test('a point is taken by its handle and follows the finger, snapping – Alt leaves it free', async ({
  page,
}) => {
  const { hint, g, mode, tap } = await setup(page, true);
  await mode.click();
  await tap(31, 61); // A on the hole's centre
  await tap(80, 85); // B on a free spot
  await expect.poll(async () => (await measured(page))?.b).not.toBeNull();
  const b0 = (await measured(page))!.b!;
  const result = hint.getByTestId('cam-measure-result');

  /** Takes the handle at a work point, carries it to another and lets go */
  const drag = async (
    from: { x: number; y: number },
    to: { x: number; y: number },
    keys: string[] = [],
  ) => {
    await closeDrawers(page);
    const start = await tableSpot(page, from);
    const end = await tableSpot(page, to);
    await page.mouse.move(start.x, start.y);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.down();
    await page.mouse.move(start.x + 6, start.y);
    await page.mouse.move(end.x + 6, end.y, { steps: 6 });
    await page.mouse.up();
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };

  // B to a spot beside the corner 100 40 of the second plate: it snaps there. (The finger's offset is the first
  // step – 6 px along x – so the handle lands the same distance behind the finger.)
  await drag(b0, { x: 101, y: 41 });
  await expect.poll(async () => (await measured(page))?.b).toEqual({ x: 100, y: 40 });
  const m = (await measured(page))!;
  expect(m.a).toEqual({ x: 30, y: 60 });
  expect([m.dx, m.dy]).toEqual([70, -20]);
  close(m.angle, (Math.atan2(-20, 70) * 180) / Math.PI, 3);
  await expect(hint.getByTestId('cam-measure-dy')).toHaveText('−20,00 mm');
  // The view did not move and nothing was selected by it
  expect(await selected(page)).toBeNull();
  expect(Math.abs((await restingTable(page)).scale - g.scale)).toBeLessThan(1e-9);

  // With Alt held the same drag leaves the point where it came to: 1 mm beside the corner, not on it
  await drag({ x: 100, y: 40 }, { x: 101, y: 41 }, ['Alt']);
  await expect.poll(async () => (await measured(page))?.b?.x).toBeGreaterThan(100.3);
  const free = (await measured(page))!.b!;
  expect(free.x).toBeLessThan(101.8);
  expect(free.y).toBeGreaterThan(40.3);
  await expect(result).toContainText('Abstand');
});

test('a tap close to A is B – a line shorter than a finger is measured by tapping, and both stay when a point is tapped again', async ({
  page,
}) => {
  const { hint, mode, tap } = await setup(page);
  await mode.click();
  // A on the lower left corner of the third plate; B 4 mm to the right and 2 up – inside the finger's reach of A,
  // outside the reach of a snap (12 px: 3.5 mm here) of A and of the middle of the plate's left edge (60 105)
  await tap(61, 101);
  await expect.poll(async () => (await measured(page))?.a).toEqual({ x: 60, y: 100 });
  await tap(64, 102);
  await expect.poll(async () => (await measured(page))?.b).not.toBeNull();
  const m = (await measured(page))!;
  expect(m.a).toEqual({ x: 60, y: 100 });
  close(m.b!.x, 64, 0);
  close(m.b!.y, 102, 0);
  close(m.distance, Math.hypot(m.b!.x - 60, m.b!.y - 100), 3);
  await expect(hint.getByTestId('cam-measure-distance')).toContainText('mm');
  // With both there, a tap on one of them leaves things as they are (it is no way to a third point)
  const again = await tableSpot(page, { x: m.b!.x, y: m.b!.y });
  await page.waitForTimeout(400);
  await page.mouse.click(again.x, again.y);
  await page.waitForTimeout(300);
  expect(await measured(page)).toEqual(m);
});

test('a double click is a double tap – never two points: the first tap is taken back and the view answers', async ({
  page,
}) => {
  const { hint, mode, tap } = await setup(page);
  await mode.click();
  await tap(1, 1);
  await tap(131, 71);
  await expect.poll(async () => (await measured(page))?.b).toEqual({ x: 130, y: 70 });
  const pair = (await measured(page))!;
  const fitted = await restingTable(page);

  /** Two clicks in a row on a work point, as a hand makes a double tap (after the pause of an earlier one) */
  const double = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    await page.waitForTimeout(400);
    await page.mouse.dblclick(at.x, at.y);
  };

  // On B itself, where a finger takes the point: nothing is moved or set, the view comes closer to the spot
  await double(130, 70);
  await expect
    .poll(async () => (await restingTable(page)).scale / fitted.scale)
    .toBeCloseTo(2.5, 1);
  expect(await measured(page)).toEqual(pair);

  // On a free spot of the zoomed view (the first tap would have started A anew, and B gone): back to the whole
  // table, and the pair is as it was
  const zoomed = await restingTable(page);
  const free = await tableWork(page, {
    x: zoomed.box.x + zoomed.box.width / 2,
    y: zoomed.box.y + zoomed.box.height / 2 + 60,
  });
  await double(free.x, free.y);
  await expect.poll(async () => (await restingTable(page)).scale / fitted.scale).toBeCloseTo(1, 2);
  expect(await measured(page)).toEqual(pair);

  // With A alone and a double tap beside it – inside a finger's reach, where one tap would be B: A alone stays
  await hint.getByRole('button', { name: 'Messung löschen' }).click();
  await tap(61, 101);
  await expect.poll(async () => (await measured(page))?.a).toEqual({ x: 60, y: 100 });
  await double(64, 102);
  await expect
    .poll(async () => (await restingTable(page)).scale / fitted.scale)
    .toBeCloseTo(2.5, 1);
  expect(await measured(page)).toMatchObject({ a: { x: 60, y: 100 }, b: null });

  // Two taps with a pause between are two points, as ever (the view is zoomed now: a plain tap leaves it alone)
  const spot = await tableSpot(page, { x: 64, y: 102 });
  await page.waitForTimeout(400);
  await page.mouse.click(spot.x, spot.y);
  await expect.poll(async () => (await measured(page))?.b).not.toBeNull();
});

test('a double tap whose first tap was a finger on a point – and whose second lands beyond the reach of every point – is a double tap too', async ({
  page,
}) => {
  const { mode, tap } = await setup(page);
  await mode.click();
  await tap(61, 101);
  await expect.poll(async () => (await measured(page))?.a).toEqual({ x: 60, y: 100 });
  const whole = await restingTable(page);
  const on = await tableSpot(page, { x: 60, y: 100 });
  const beside = { x: on.x + 30, y: on.y };
  expect(await onStage(page, beside), 'the second tap is on the stage').toBe(true);
  await page.waitForTimeout(400);
  // The first is a finger on A (it would be B), the second 30 px away: past the finger's reach (24 px) of A and B,
  // inside the slop of a double tap (36 px). The first is taken back, the view answers
  await page.mouse.click(on.x, on.y);
  await page.mouse.click(beside.x, beside.y);
  await expect
    .poll(async () => Math.abs((await restingTable(page)).scale / whole.scale - 1))
    .toBeGreaterThan(0.01);
  expect(await measured(page)).toMatchObject({ a: { x: 60, y: 100 }, b: null });
});

test('the modes that give a tap or a drag another meaning end one another: Messen, the Hand and putting tabs by hand', async ({
  page,
}) => {
  const { hint, mode, tap } = await setup(page);
  const hand = page.getByTestId('view-cluster').getByRole('button', { name: 'Hand', exact: true });
  const placing = () => table(page).getAttribute('data-drawing-placing');
  // the tabs are put by hand in the panel of a part's tabs: the properties window, the tab "Teil", for the part selected alone
  const place = () =>
    camDom(page).propsDrawer.getByTestId('cam-tabs').getByRole('button', { name: 'Stege setzen' });
  const measuring = async (on: boolean) =>
    expect(mode).toHaveAttribute('aria-pressed', on ? 'true' : 'false');

  // The Hand ends measuring – and takes its points away
  await mode.click();
  await measuring(true);
  await tap(1, 1);
  await expect.poll(() => measured(page)).not.toBeNull();
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  await hand.click();
  await expect(hand).toHaveAttribute('aria-pressed', 'true');
  await measuring(false);
  expect(await measured(page)).toBeNull();
  await expect(hint.getByTestId('cam-measure-hint')).toHaveCount(0);
  await expect(hint.getByTestId('cam-measure-result')).toHaveCount(0);
  await expect(hint).not.toHaveAttribute('data-kind', /^measure/);
  // Measuring ends the Hand, and starts without the points of before
  await mode.click();
  await measuring(true);
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  expect(await measured(page)).toBeNull();
  await expect(hint.getByTestId('cam-measure-hint')).toBeVisible();
  // (it measures: the hand is off, a tap sets A again)
  await tap(1, 1);
  await expect.poll(async () => (await measured(page))?.a).toEqual({ x: 0, y: 0 });

  // Measuring does not stop the view from panning – and draws no frame: a drag beside the points moves the view…
  await closeDrawers(page);
  const before = (await restingTable(page)).originX;
  const from = await tableSpot(page, { x: 30, y: 60 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y, { steps: 6 });
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.mouse.up();
  await expect.poll(async () => (await tableGeometry(page)).originX).toBeGreaterThan(before + 20);
  // …and so does one that starts on a plate's line: that line is no handle, and nothing is selected or moved
  const panned = (await restingTable(page)).originX;
  const line = await tableSpot(page, { x: 20, y: 0 });
  expect(await onStage(page, line), 'the line of plate A is on the stage').toBe(true);
  await page.mouse.move(line.x, line.y);
  await page.mouse.down();
  await page.mouse.move(line.x + 40, line.y - 20, { steps: 6 });
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.mouse.up();
  await expect.poll(async () => (await tableGeometry(page)).originX).toBeGreaterThan(panned + 15);
  expect(await selected(page)).toBeNull();

  // Putting tabs by hand ends measuring – the points go with it. (A part is taken up by the name of its row – a tap on the table
  // selects nothing while measuring – and its tabs are opened in the properties window; measuring goes on through all of that.)
  await pickRow(page, 1);
  const win = await openProperties(page, 'part');
  await win.getByTestId('cam-tabs-open').click();
  await win.getByTestId('cam-tabs').getByRole('button', { name: 'Von Hand' }).click();
  await measuring(true);
  expect(await measured(page)).not.toBeNull();
  await place().click();
  await expect(place()).toHaveAttribute('aria-pressed', 'true');
  expect(await placing()).toBe('1');
  await measuring(false);
  expect(await measured(page)).toBeNull();
  // …and measuring ends putting tabs by hand (the window stays open beside the column: its button says so)
  await mode.click();
  await expect(place()).toHaveAttribute('aria-pressed', 'false');
  expect(await placing()).toBeNull();
  await measuring(true);
  await tap(1, 1);
  await expect.poll(() => measured(page)).not.toBeNull();

  // The control for the drags above: with Messen off the same drag from the same spot draws a frame
  await mode.click();
  await measuring(false);
  expect(await measured(page)).toBeNull();
  await closeDrawers(page);
  const start = await tableSpot(page, { x: 30, y: 60 });
  const origin = (await restingTable(page)).originX;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y, { steps: 6 });
  await expect.poll(() => table(page).getAttribute('data-drawing-marquee')).not.toBeNull();
  await page.mouse.up();
  expect((await tableGeometry(page)).originX).toBe(origin);
});

async function tableGeometry(page: Page) {
  const text = (await table(page).getAttribute('data-view')) ?? '';
  const [scale = 0, originX = 0, originY = 0] = text.split(',').map(Number);
  return { scale, originX, originY };
}
