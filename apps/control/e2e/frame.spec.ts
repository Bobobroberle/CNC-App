import { expect, test, type Page } from '@playwright/test';
import {
  camRoot,
  clearSelection,
  closeDrawers,
  drawThreePlates,
  field,
  onStage,
  openApp,
  pickRow,
  restingTable,
  selectEverything,
  setEye,
  tableGeometry,
  tableSpot,
  tableWork,
  tickedRows,
  tool,
} from './helpers';

/**
 * What a press on the table of the drawing does, measured on the page with real mouse events (`lib/camPress.ts` is the one
 * decision, DESIGN.md §5): nothing is selected by a press – a TAP selects –; a press on a part that is not selected, on empty
 * table or inside a shape draws a FRAME; a press on a SELECTED part (or on a handle) takes hold and a drag moves everything
 * that is selected; the middle button and the hand move the view; a double tap fits the view wherever it falls on the table;
 * the pointer's shape says what a press would take. While a frame is dragged the table shows what it would take – the groups
 * in `data-drawing-marquee-hits`, their outline, and a count tag painted on the canvas – and the groups shown are the ones that
 * are selected on release (`rectSelection` is the one function behind both).
 *
 * What is NOT measured here, because other specs own it: the selection on release, Shift/Ctrl taps, hidden parts after the
 * release, the series flow and an empty drawing (`e2e/select.spec.ts`), the device setting and its card
 * (`e2e/onefinger.spec.ts`), the buttons of the view, their geometry and the hand's switch (`e2e/viewcluster.spec.ts`),
 * touch (`e2e/ipad.spec.ts`). This file adds what happens WHILE the finger is down, the middle button, the hand's reach, the
 * double tap on a line or a handle, and the pointer's shape.
 *
 * Every "nothing happens" case has a control in the same test – the same drag with the left button, the hand off or the part
 * selected, which does move something – so a case cannot pass because the gesture never reached the table.
 *
 * Three plates by hand (work mm, x from, y from, x to, y to):  A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110.
 * At the fitted view the table shows SCALE px per mm – read, never carried over: the picture is WIDER than it was beside a panel
 * but LESS TALL (the top bar and the strip take the height), so the three plates fit at about 3.13 px/mm at the tablet project's
 * 1138 × 712 (they were about 3.4 beside the panel; the desktop's 1280 × 720 is larger). A (20 mm high) and C (10 mm) are SMALL in
 * the sense of `lookAt` – a selected one takes a press anywhere in its frame –, and so is B (30 mm = 94 px, under the 96 px of
 * `4 × HANDLE_PX`) at the tablet's fit: the case that needs a part that is NOT small zooms in by the button of the view cluster
 * and measures there (`the pointer says what a press would take`).
 *
 * Layout M (Stage 3.2): there is no panel beside the picture. The rows of the list (which plates are selected, as the list says
 * it) are in the parts window, "Alles auswählen"/"Auswahl aufheben" in the properties window, the eyes in the parts window and
 * "Messen" is a tool of the column – and a window over the table takes the taps that land on it, so every spot is taken with the
 * windows put away (`spot`) and the list is read only where no mouse button is down (opening a window is a click: while a frame
 * is held the box of the selection stands for it). The Hand is a button of the view cluster over the table, as it was.
 */

type Spot = { x: number; y: number };
type Keys = string[];
type Box = [number, number, number, number];

const A: Box = [0, 0, 40, 20];
const B: Box = [100, 40, 130, 70];
const C: Box = [60, 100, 110, 110];
const ALL: Box = [0, 0, 130, 110];

/** The tap slop of the mouse in the gesture layer: a pan begins where the pointer left it (`TAP_SLOP.mouse`) */
const MOUSE_SLOP = 4;
/** The reach of a handle and of a selected part's line in screen px (`HANDLE_PX`, `GRAB_PX`), the turn dot's height (`TURN_PX`) */
const REACH_PX = 24;
const TURN_PX = 30;
/** Grid step of a drag at the fitted view: whole millimetres (`step` in `TableView.grab`, below 12 px/mm) */
const STEP_MM = 1;
/** What a double tap zooms by when the view is fitted (`DOUBLE_TAP_ZOOM` in `TableView`); from any other view it fits */
const DOUBLE_TAP_ZOOM = 2.5;

const table = (page: Page) => page.getByTestId('table-view');
const canvas = (page: Page) => page.getByTestId('stage-canvas');
const cluster = (page: Page) => page.getByTestId('view-cluster');
const handButton = (page: Page) => cluster(page).getByRole('button', { name: 'Hand', exact: true });

/** The box of what is selected as the table says it (work mm), or null where nothing is */
async function selectedBox(page: Page): Promise<Box | null> {
  const text = await table(page).getAttribute('data-drawing-selected');
  return text === null ? null : (text.split(',').map(Number) as Box);
}

/** What the table says about a frame and a dragged part, all of it only while a finger is down */
async function live(page: Page) {
  const read = (name: string) => table(page).getAttribute(`data-drawing-${name}`);
  return {
    frame: await read('marquee'),
    hits: await read('marquee-hits'),
    outline: await read('marquee-outline'),
    snap: await read('snap'),
    gaps: await read('gaps'),
  };
}
const noLive = { frame: null, hits: null, outline: null, snap: null, gaps: null };

/**
 * The count tag of a frame is painted on the canvas and told nowhere else, so the page's `fillText` is watched: every text the
 * table paints is kept, and the last one that is a count is what the tag says. `forget` first, then look – a tag painted
 * before is not the answer to a frame moved since.
 */
async function watchTexts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __texts: string[] };
    w.__texts = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (
      this: CanvasRenderingContext2D,
      ...args: Parameters<typeof fill>
    ) {
      w.__texts.push(args[0]);
      return fill.apply(this, args);
    };
  });
}
const forgetTexts = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __texts: string[] }).__texts.length = 0));
/** How many texts the table has painted since `forgetTexts` – a table that has painted a frame since has painted its grid labels */
const paintedTexts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __texts: string[] }).__texts.length);
const countTag = (page: Page) =>
  page.evaluate(() => {
    const texts = (window as unknown as { __texts: string[] }).__texts;
    for (let i = texts.length - 1; i >= 0; i--) {
      if (/^(Kein Teil|1 Teil|\d+ Teile)$/.test(texts[i]!)) return texts[i]!;
    }
    return null;
  });

/** The pointer's shape over the table now */
const cursor = (page: Page) => canvas(page).evaluate((el) => (el as HTMLElement).style.cursor);

/**
 * Three plates, nothing selected, the view at rest. `spot` is a work point as a point of the page – on the stage, never under
 * a button of the view; `click` a tap as a hand makes it (not within the time of a double tap of the last one); `ticked` the
 * numbers of the rows of the list whose boxes are ticked, which says what is selected; `boxes` where each plate is, read by taking
 * the plate up by the name of its row (that leaves the last of them selected).
 */
async function setup(page: Page, aids = true) {
  await watchTexts(page);
  if (!aids) {
    // snapping and the gaps off: a drag then moves by whole millimetres of the finger's way, nothing is pulled to a line
    await page.addInitScript(() =>
      localStorage.setItem(
        'lowrider-control.dragAids',
        JSON.stringify({ snap: false, gaps: false }),
      ),
    );
  }
  await openApp(page);
  const cam = await drawThreePlates(page);
  await restingTable(page);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  const spot = async (x: number, y: number): Promise<Spot> => {
    // a window over the table would take the press
    await closeDrawers(page);
    const at = await tableSpot(page, { x, y });
    expect(
      await onStage(page, at),
      `${x},${y} is on the stage – what lies there: ${await page.evaluate(
        ({ px, py }) => {
          const el = document.elementFromPoint(px, py);
          return `${el?.tagName}.${el?.className} [${el?.closest('[data-testid]')?.getAttribute('data-testid')}] at ${Math.round(px)},${Math.round(py)}`;
        },
        { px: at.x, py: at.y },
      )}`,
    ).toBe(true);
    return at;
  };
  const click = async (x: number, y: number, keys: Keys = []) => {
    const at = await spot(x, y);
    await page.waitForTimeout(400);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  /** The numbers of the rows that are ticked – read through the parts window, so never while a mouse button is down */
  const ticked = () => tickedRows(page);
  const boxes = async () => {
    const found: Box[] = [];
    for (const n of [1, 2, 3]) {
      // (the name of the row that is the one selected lets go of it: that plate is read as it stands)
      const now = await ticked();
      if (now.length !== 1 || now[0] !== n) await pickRow(page, n);
      await expect.poll(async () => (await ticked()).join()).toBe(String(n));
      found.push((await selectedBox(page))!);
    }
    return found;
  };
  return { cam, spot, click, ticked, boxes };
}
type Setup = Awaited<ReturnType<typeof setup>>;

/** The selection's handles reach 24 px and the turn dot stands 30 px above: a frame must start well clear of them */
async function clearOfSelection(page: Page, at: Spot) {
  const box = await selectedBox(page);
  if (box === null) return;
  const [x0, y0, x1, y1] = box;
  const a = await tableSpot(page, { x: x0, y: y1 });
  const b = await tableSpot(page, { x: x1, y: y0 });
  const room = REACH_PX + 16;
  const inside =
    at.x >= a.x - room && at.x <= b.x + room && at.y >= a.y - TURN_PX - room && at.y <= b.y + room;
  expect(inside, `a press at ${at.x},${at.y} lies clear of the selection and its handles`).toBe(
    false,
  );
}

/** A drag with the mouse; `release` false leaves the button down. Keys are held for the whole drag and let go after it. */
async function drag(
  page: Page,
  from: Spot,
  to: Spot,
  { keys = [] as Keys, release = true, button = 'left' as 'left' | 'middle', steps = 12 } = {},
) {
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  await page.mouse.move(to.x, to.y, { steps });
  if (release) {
    // still for a moment before it lets go: no fling is left in a view that was panned
    await page.waitForTimeout(150);
    await page.mouse.up({ button });
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  }
}
const letGo = async (page: Page, keys: Keys = [], button: 'left' | 'middle' = 'left') => {
  await page.waitForTimeout(150);
  await page.mouse.up({ button });
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
};

/**
 * How far the view moved against what the mouse travelled: the view goes with the mouse from where it left the slop – at most
 * the slop and one step are lost – and never goes further than the mouse did. Not a loose tolerance: it is what a pan is.
 */
function followed(moved: number, dx: number, length: number, steps: number) {
  const lost = MOUSE_SLOP + length / steps + 1;
  const [low, high] = dx === 0 ? [-1, 1] : dx > 0 ? [dx - lost, dx + 1] : [dx - 1, dx + lost];
  expect(moved, `the view moved ${moved} of ${dx}`).toBeGreaterThanOrEqual(low);
  expect(moved, `the view moved ${moved} of ${dx}`).toBeLessThanOrEqual(high);
}

/** The view at rest after a drag, and how far it moved against `before` */
async function panned(page: Page, before: Awaited<ReturnType<typeof tableGeometry>>) {
  const now = await restingTable(page);
  return { now, dx: now.originX - before.originX, dy: now.originY - before.originY };
}

const near = (value: number, wanted: number, within: number, what = '') =>
  expect(
    Math.abs(value - wanted),
    `${what} ${value} is within ${within} of ${wanted}`,
  ).toBeLessThanOrEqual(within);

/** A box moved by (dx, dy) – every number within `within` mm of it */
function expectBox(found: Box | null, wanted: Box, within = 0.06, what = 'the box') {
  expect(found, `${what} exists`).not.toBeNull();
  for (let i = 0; i < 4; i++) near(found![i]!, wanted[i]!, within, `${what}[${i}]`);
}
const moved = (b: Box, dx: number, dy: number): Box => [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];

/**
 * A part goes by the way the finger went beyond the tap slop (it is carried from where the finger left the slop), rounded to
 * the grid: the shift on one axis, in work mm, lies between what the mouse travelled minus what it lost to the slop and what
 * it travelled. `px` is the mouse's way along that axis of the WORK plane (up is positive); the drag is `steps` moves of
 * `length` px in all, so the finger leaves the slop at the first move whose distance is beyond it – at the end of move
 * `⌊slop / (length / steps)⌋ + 1` – and what is lost is that share of the way (the old bound, "the slop and one pixel", was
 * only right while one move was shorter than the slop: it passed the 10 moves of 60 px at 3.4 px/mm by the luck of the
 * grid's rounding and failed at 3.13: 17 mm of 17.27).
 */
function expectShift(
  shift: number,
  px: number,
  scale: number,
  what: string,
  { steps, length }: { steps: number; length: number },
) {
  const lostShare = (Math.floor(MOUSE_SLOP / (length / steps)) + 1) / steps;
  const lo = (Math.abs(px) * (1 - lostShare) - 1) / scale - STEP_MM / 2;
  const hi = Math.abs(px) / scale + STEP_MM / 2;
  expect(Math.sign(shift), `${what}: ${shift} goes the way the mouse went`).toBe(Math.sign(px));
  expect(Math.abs(shift), `${what}: ${shift} of ${px / scale} mm`).toBeGreaterThanOrEqual(
    lo - 1e-6,
  );
  expect(Math.abs(shift), `${what}: ${shift} of ${px / scale} mm`).toBeLessThanOrEqual(hi + 1e-6);
}
const shiftOf = (found: Box, original: Box): [number, number] => [
  found[0] - original[0],
  found[1] - original[1],
];

/** A work point lies at least a handle's reach and a margin from every handle of a frame (corners, sides, the turn dot) – so a press there is the part's line, never a handle */
async function clearOfHandles(page: Page, box: Box, at: { x: number; y: number }) {
  const { scale } = await tableGeometry(page);
  const [x0, y0, x1, y1] = box;
  const mx = (x0 + x1) / 2;
  const handles = [
    [x0, y0],
    [mx, y0],
    [x1, y0],
    [x0, (y0 + y1) / 2],
    [x1, (y0 + y1) / 2],
    [x0, y1],
    [mx, y1],
    [x1, y1],
    [mx, y1 + TURN_PX / scale],
  ] as const;
  for (const [hx, hy] of handles) {
    const d = Math.hypot(hx - at.x, hy - at.y) * scale;
    expect(d, `${d.toFixed(0)} px from the handle at ${hx},${hy}`).toBeGreaterThanOrEqual(
      REACH_PX + 8,
    );
  }
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* 1  What a press takes: a part that is not selected, a part that is                                                  */
/* ------------------------------------------------------------------------------------------------------------------ */

test('a press on the line of a part that is NOT selected draws a frame: the press selects nothing, nothing moves, the frame takes what it touches', async ({
  page,
}) => {
  const s = await setup(page);
  // A is taken first, so there is a selection a press could change
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  expect(await s.ticked()).toEqual([1]);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');

  // (i) 3 mm outside the left side of B – within the reach of its line (24 px = 7 mm), so the press is "on B's line" – dragged
  // away from B, up and to the left, over C. B is not touched by that frame: if the press had selected B, or moved it, B would
  // show it now
  const near_b = await s.spot(97, 55);
  const toC = await s.spot(80, 105);
  await drag(page, near_b, toC, { release: false });
  await expect.poll(async () => (await live(page)).frame).not.toBeNull();
  let now = await live(page);
  expect(now.frame, 'the frame runs from the press').toMatch(/^80\.\d,55\.\d,97\.\d,105\.\d$/);
  expect(JSON.parse(now.hits!).length, 'it would take one group: C').toBe(1);
  // nothing was selected by the press or by the drag so far, nothing is being dragged: no snapping, no gaps
  expect(await selectedBox(page), 'the selection is still A').toEqual(A);
  expect(now.snap, 'no part is dragged: no guides').toBeNull();
  expect(now.gaps, 'no part is dragged: no gaps').toBeNull();
  await letGo(page);
  // released: the frame replaces the selection by what it touched – C alone, neither A nor B
  await expect.poll(() => selectedBox(page)).toEqual(C);
  expect(await s.ticked()).toEqual([3]);
  expect(await live(page)).toEqual(noLive);

  // (ii) exactly on the line of B, dragged away from B over empty table: the frame touches B (it starts on its side), so
  // B is selected on release – with the box it was drawn with, which says it did not move
  const onB = await s.spot(100, 55);
  await clearOfSelection(page, onB);
  await drag(page, onB, await s.spot(140, 85), { release: false });
  await expect.poll(async () => (await live(page)).frame).not.toBeNull();
  now = await live(page);
  expect(now.frame).toMatch(/^100\.\d,55\.\d,140\.\d,85\.\d$/);
  expect(await selectedBox(page), 'still C while the finger is down').toEqual(C);
  expect(now.snap).toBeNull();
  await letGo(page);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  expect(await s.ticked()).toEqual([2]);
  expect(await live(page)).toEqual(noLive);
  // every plate is where it was drawn
  expect(await s.boxes()).toEqual([A, B, C]);

  // control: the same press on the same line moves the part once the part IS selected (B is, after the drag above)
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  const line = await s.spot(100, 47.5);
  await drag(page, line, { x: line.x + 40, y: line.y - 25 });
  await expect.poll(async () => (await selectedBox(page))![0]).toBeGreaterThan(105);
  expect(await live(page)).toEqual(noLive);
});

test('a press on the line of a SELECTED part takes hold: a drag moves ALL that is selected by one vector, and only that', async ({
  page,
}) => {
  const s = await setup(page, false);
  const scale = (await tableGeometry(page)).scale;

  // one part selected: it alone moves, the others stay – A is small, so its top side is held (so is anything in its frame)
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  const top = await s.spot(10, 20);
  await drag(page, top, { x: top.x + 60, y: top.y - 40 }, { release: false, steps: 10 });
  // while it is dragged: a part moves, no frame is drawn, nothing is taken by a frame
  const down = await live(page);
  expect(down.frame, 'no frame while a part is dragged').toBeNull();
  expect(down.hits).toBeNull();
  await letGo(page);
  await expect.poll(async () => (await selectedBox(page))![0]).toBeGreaterThan(10);
  const movedA = (await selectedBox(page))!;
  const [ax, ay] = shiftOf(movedA, A);
  expectShift(ax, 60, scale, 'A in x', { steps: 10, length: Math.hypot(60, 40) });
  expectShift(ay, 40, scale, 'A in y', { steps: 10, length: Math.hypot(60, 40) });
  // a size is kept: it was moved, not resized
  near(movedA[2] - movedA[0], 40, 0.01, 'A is as wide as it was');
  near(movedA[3] - movedA[1], 20, 0.01, 'A is as high as it was');
  expect(await s.ticked()).toEqual([1]);
  expect(await live(page)).toEqual(noLive);
  // B and C did not move with it
  await pickRow(page, 2);
  expect(await selectedBox(page)).toEqual(B);
  await pickRow(page, 3);
  expect(await selectedBox(page)).toEqual(C);
  // one step of undo brings A back
  await camRoot(page).getByRole('button', { name: 'Rückgängig' }).click();
  // (and the selection that stood when the drag began, A, is back with it)
  await expect.poll(() => selectedBox(page)).toEqual(A);
  expect(await s.ticked()).toEqual([1]);

  // everything selected: a press on the line of ONE plate – C's right side – carries all three by the same vector
  await selectEverything(page);
  await expect.poll(() => selectedBox(page)).toEqual(ALL);
  const side = await s.spot(110, 105);
  await clearOfHandles(page, ALL, { x: 110, y: 105 });
  await drag(page, side, { x: side.x - 50, y: side.y + 30 }, { release: false, steps: 10 });
  expect((await live(page)).frame, 'no frame while the selection is dragged').toBeNull();
  await letGo(page);
  await expect.poll(async () => (await selectedBox(page))![0]).toBeLessThan(-8);
  expect(await s.ticked()).toEqual([1, 2, 3]);
  const all = (await selectedBox(page))!;
  const [sx, sy] = shiftOf(all, ALL);
  expectShift(sx, -50, scale, 'everything in x', { steps: 10, length: Math.hypot(50, 30) });
  expectShift(sy, -30, scale, 'everything in y', { steps: 10, length: Math.hypot(50, 30) });
  near(all[2] - all[0], 130, 0.01, 'the whole is as wide as it was');
  near(all[3] - all[1], 110, 0.01, 'the whole is as high as it was');
  // each plate went by that same vector, so their distances are what they were
  const [a, b, c] = await s.boxes();
  expectBox(a!, moved(A, sx, sy), 0.01, 'A');
  expectBox(b!, moved(B, sx, sy), 0.01, 'B');
  expectBox(c!, moved(C, sx, sy), 0.01, 'C');
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* 2  The frame shows its hits while it is dragged                                                                     */
/* ------------------------------------------------------------------------------------------------------------------ */

/** The groups a plate has: learned by taking each plate with a frame of its own – the rows say which plate it was */
async function learnGroups(page: Page, s: Setup) {
  const trials: [number, [number, number], [number, number]][] = [
    [1, [-8, -8], [20, 10]],
    [2, [140, 35], [115, 55]],
    [3, [55, 95], [85, 105]],
  ];
  const group: Record<number, number> = {};
  for (const [n, from, to] of trials) {
    const start = await s.spot(...from);
    await clearOfSelection(page, start);
    await drag(page, start, await s.spot(...to), { release: false });
    await expect.poll(async () => (await live(page)).hits).not.toBeNull();
    const hits = JSON.parse((await live(page)).hits!) as number[];
    expect(hits, `a frame over plate ${n} alone takes one group`).toHaveLength(1);
    await letGo(page);
    await expect.poll(async () => (await s.ticked()).join()).toBe(String(n));
    group[n] = hits[0]!;
  }
  expect(new Set(Object.values(group)).size, 'three plates, three groups').toBe(3);
  return group;
}
const groupsOf = (rows: number[], group: Record<number, number>) =>
  rows.map((n) => group[n]!).sort((a, b) => a - b);
const hitsOf = async (page: Page) =>
  (JSON.parse((await live(page)).hits ?? 'null') as number[] | null)?.sort((a, b) => a - b) ?? null;

test('while a frame grows and shrinks over the plates it shows what it takes – the groups, the outline and the count – and they are what is selected on release', async ({
  page,
}) => {
  const s = await setup(page);
  const group = await learnGroups(page, s);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');

  // the frame starts below and left of everything and is drawn up and to the right, then back
  const corner = await s.spot(-8, -8);
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  const steps: { to: [number, number]; rows: number[]; tag: string }[] = [
    { to: [-2, -2], rows: [], tag: 'Kein Teil' },
    { to: [10, 10], rows: [1], tag: '1 Teil' },
    { to: [104, 44], rows: [1, 2], tag: '2 Teile' },
    { to: [115, 105], rows: [1, 2, 3], tag: '3 Teile' },
    { to: [10, 10], rows: [1], tag: '1 Teil' }, // it shrinks again
    { to: [-2, -2], rows: [], tag: 'Kein Teil' },
    { to: [104, 44], rows: [1, 2], tag: '2 Teile' },
  ];
  for (const step of steps) {
    const at = await s.spot(...step.to);
    await forgetTexts(page);
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await expect
      .poll(() => hitsOf(page), { message: `the groups at ${step.to}` })
      .toEqual(groupsOf(step.rows, group));
    // the count is painted on the canvas: what the page painted last that is a count is the tag
    await expect.poll(() => countTag(page), { message: `the tag at ${step.to}` }).toBe(step.tag);
    const now = await live(page);
    // the outline of what it takes is on the picture once there is something to take
    expect(now.outline, `the outline at ${step.to}`).toBe(step.rows.length > 0 ? '1' : '0');
    expect(now.frame).not.toBeNull();
    // and nothing is selected while the finger is down (the box says it: the list is not read with a button down)
    await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  }
  // lifted with plates 1 and 2 in the frame: what was shown is what is selected, and the view of the frame is gone
  const shown = await hitsOf(page);
  await forgetTexts(page);
  await letGo(page);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 70]);
  const after = await s.ticked();
  expect(groupsOf(after, group), 'the groups shown are the groups selected').toEqual(shown);
  expect(after).toEqual([1, 2]);
  expect(await live(page)).toEqual(noLive);
  // the table has painted since the release (its grid labels are in what it painted) – and no count with it
  await expect
    .poll(() => paintedTexts(page), { message: 'the table painted after the release' })
    .toBeGreaterThan(0);
  await page.waitForTimeout(200);
  expect(await countTag(page), 'the tag is not painted any more').toBeNull();
});

test('a frame started with Shift adds: it shows the groups it touches, the selection on release is those and what was selected before', async ({
  page,
}) => {
  const s = await setup(page);
  const group = await learnGroups(page, s);
  // the last frame of the lesson left plate 3 selected: it is what the next frame adds to
  expect(await s.ticked()).toEqual([3]);
  const before = groupsOf(await s.ticked(), group);

  // Shift held as the frame starts; it is drawn over A only
  const start = await s.spot(-8, -8);
  await clearOfSelection(page, start);
  await forgetTexts(page);
  await drag(page, start, await s.spot(20, 10), { keys: ['Shift'], release: false });
  await expect.poll(() => hitsOf(page)).toEqual(groupsOf([1], group));
  // the hits are what the frame touches – not the plates that are already selected
  await expect.poll(() => countTag(page)).toBe('1 Teil');
  expect(await selectedBox(page), 'nothing changes while the finger is down').toEqual(C);
  const shown = await hitsOf(page);
  await letGo(page, ['Shift']);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1,3');
  expect(groupsOf(await s.ticked(), group), 'before ∪ hits').toEqual(
    [...new Set([...before, ...shown!])].sort((a, b) => a - b),
  );
  expect(await live(page)).toEqual(noLive);

  // control: the same frame without Shift REPLACES the selection – the shown groups are the selection then, plate 3 is let go
  const again = await s.spot(-20, 30);
  await clearOfSelection(page, again);
  await page.waitForTimeout(400);
  await drag(page, again, await s.spot(20, 10), { release: false });
  await expect.poll(() => hitsOf(page)).toEqual(groupsOf([1], group));
  await letGo(page);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1');
  expect(await selectedBox(page)).toEqual(A);

  // a frame with Shift that touches nothing shows "Kein Teil" and changes nothing
  const empty = await s.spot(70, 60);
  await clearOfSelection(page, empty);
  await forgetTexts(page);
  await drag(page, empty, await s.spot(80, 70), { keys: ['Shift'], release: false });
  await expect.poll(() => hitsOf(page)).toEqual([]);
  await expect.poll(() => countTag(page)).toBe('Kein Teil');
  await letGo(page, ['Shift']);
  await page.waitForTimeout(200);
  expect(await selectedBox(page)).toEqual(A);
});

test('a frame never shows a hidden part or a registration hole – and never selects one', async ({
  page,
}) => {
  const s = await setup(page);
  const group = await learnGroups(page, s);
  await clearSelection(page);

  // plate 2 hidden: the frame over everything shows the other two, and "2 Teile"
  await setEye(page, 2, true);
  await restingTable(page);
  const start = await s.spot(-8, 120);
  await forgetTexts(page);
  await drag(page, start, await s.spot(135, -8), { release: false });
  await expect.poll(() => hitsOf(page)).toEqual(groupsOf([1, 3], group));
  await expect.poll(() => countTag(page)).toBe('2 Teile');
  expect((await live(page)).outline).toBe('1');
  await letGo(page);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1,3');

  // a frame over the place of the hidden plate alone takes nothing
  await clearSelection(page);
  await forgetTexts(page);
  await drag(page, await s.spot(95, 35), await s.spot(135, 75), { release: false });
  await expect.poll(() => hitsOf(page)).toEqual([]);
  await expect.poll(() => countTag(page)).toBe('Kein Teil');
  expect((await live(page)).outline).toBe('0');
  await letGo(page);
  await page.waitForTimeout(200);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');

  // two registration holes: "everything" reaches them (its box is wider than the plates'); a frame over them alone takes
  // nothing, and one over everything takes only plates
  await setEye(page, 2, false);
  // (the two sides are the drawing's: the tab "Zeichnung" of the properties window)
  await (await field(page, 'Von beiden Seiten fräsen')).check();
  await closeDrawers(page);
  await restingTable(page);
  await selectEverything(page);
  const everything = (await selectedBox(page))!;
  await clearSelection(page);
  const grown =
    everything[0] < ALL[0] - 0.5 ||
    everything[1] < ALL[1] - 0.5 ||
    everything[2] > ALL[2] + 0.5 ||
    everything[3] > ALL[3] + 0.5;
  expect(grown, `the holes lie beyond the plates: ${everything}`).toBe(true);
  // the strip between the plates' box and the box of everything, on a side where the holes reach out
  const strips: [[number, number], [number, number]][] = [];
  if (everything[0] < ALL[0] - 0.5)
    strips.push([
      [everything[0] - 3, everything[3] + 3],
      [ALL[0] - 0.5, everything[1] - 3],
    ]);
  if (everything[2] > ALL[2] + 0.5)
    strips.push([
      [ALL[2] + 0.5, everything[3] + 3],
      [everything[2] + 3, everything[1] - 3],
    ]);
  if (everything[1] < ALL[1] - 0.5)
    strips.push([
      [everything[0] - 3, ALL[1] - 0.5],
      [everything[2] + 3, everything[1] - 3],
    ]);
  if (everything[3] > ALL[3] + 0.5)
    strips.push([
      [everything[0] - 3, everything[3] + 3],
      [everything[2] + 3, ALL[3] + 0.5],
    ]);
  expect(strips.length, 'the holes reach out on at least one side').toBeGreaterThan(0);
  for (const [from, to] of strips) {
    await forgetTexts(page);
    await drag(page, await s.spot(...from), await s.spot(...to), { release: false });
    await expect.poll(() => hitsOf(page), { message: `the strip ${from} → ${to}` }).toEqual([]);
    await expect.poll(() => countTag(page)).toBe('Kein Teil');
    await letGo(page);
    await page.waitForTimeout(200);
    await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  }
  await forgetTexts(page);
  await drag(
    page,
    await s.spot(everything[0] - 6, everything[3] + 6),
    await s.spot(everything[2] + 6, everything[1] - 6),
    { release: false },
  );
  await expect.poll(() => hitsOf(page)).toEqual(groupsOf([1, 2, 3], group));
  await expect.poll(() => countTag(page)).toBe('3 Teile');
  await letGo(page);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1,2,3');
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* 3  The middle mouse button                                                                                          */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Places where a plain left press would do something different each time (B is selected): move it, size it, draw a frame from
 * inside it, draw a frame from the line of a part that is not selected, draw a frame from empty table – the pointer's shape
 * says each of them in the last case of this file – and where the middle button and the hand must do nothing but move the view
 */
const STARTS: { what: string; at: [number, number] }[] = [
  { what: 'the line of the selected part', at: [100, 47.5] },
  { what: 'a handle of the selected part', at: [100, 40] },
  { what: 'inside the selected part', at: [115, 55] },
  { what: 'the line of a part that is not selected', at: [20, 20] },
  { what: 'empty table', at: [70, 60] },
];

test('the middle button pans the view wherever it comes down and selects, draws and moves nothing – a middle press that never moves is no tap – and the wheel still zooms', async ({
  page,
}) => {
  const s = await setup(page, false);
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);

  let direction = 1;
  for (const { what, at } of STARTS) {
    const before = await restingTable(page);
    const from = await s.spot(...at);
    const to = { x: from.x + 60 * direction, y: from.y + 40 * direction };
    await drag(page, from, to, { button: 'middle', release: false });
    // while the button is down: a hand on the table – no frame, no part dragged, nothing taken by a frame
    expect(await live(page), `nothing but the view moves from ${what}`).toEqual(noLive);
    expect(await selectedBox(page), `${what}: B is still the selection`).toEqual(B);
    await letGo(page, [], 'middle');
    const { now, dx, dy } = await panned(page, before);
    followed(dx, 60 * direction, Math.hypot(60, 40), 12);
    followed(dy, 40 * direction, Math.hypot(60, 40), 12);
    expect(now.scale, `${what}: the view only moved`).toBe(before.scale);
    // B was neither selected away, nor moved, nor sized
    expect(await selectedBox(page), `${what}: B is where it was`).toEqual(B);
    expect(await s.ticked()).toEqual([2]);
    expect(await live(page)).toEqual(noLive);
    direction = -direction;
  }
  // a middle press that never moves is no tap: a left tap on A would select it, one on empty table would let go of B
  await page.waitForTimeout(400);
  const onA = await s.spot(20, 10);
  await page.mouse.click(onA.x, onA.y, { button: 'middle' });
  const empty = await s.spot(70, 60);
  await page.waitForTimeout(400);
  await page.mouse.click(empty.x, empty.y, { button: 'middle' });
  await page.waitForTimeout(300);
  expect(await selectedBox(page), 'B stays selected').toEqual(B);
  expect(await s.ticked()).toEqual([2]);
  // control: the same tap with the left button does both
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await s.click(70, 60);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');

  // controls: a left drag from empty table draws a frame – so the frame that the middle button's drags did not draw is one this
  // table does draw – and one from B's line moves B (the absence above is the button's, not the place's)
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  const start = await s.spot(70, 60);
  await clearOfSelection(page, start);
  await drag(page, start, await s.spot(85, 75), { release: false });
  expect((await live(page)).frame, 'a left drag on empty table is a frame').not.toBeNull();
  await letGo(page);
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  const line = await s.spot(100, 47.5);
  await drag(page, line, { x: line.x + 40, y: line.y - 25 });
  await expect.poll(async () => (await selectedBox(page))![0]).toBeGreaterThan(105);

  // the wheel still zooms, about the pointer, and picks nothing
  const kept = await selectedBox(page);
  const under = await s.spot(70, 60);
  const workBefore = await tableWork(page, under);
  const scaleBefore = (await restingTable(page)).scale;
  await page.mouse.move(under.x, under.y);
  await page.mouse.wheel(0, -300);
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(scaleBefore * 1.1);
  await restingTable(page);
  const workAfter = await tableWork(page, under);
  near(workAfter.x, workBefore.x, 0.5, 'the place under the pointer stays (x)');
  near(workAfter.y, workBefore.y, 0.5, 'the place under the pointer stays (y)');
  expect(await selectedBox(page), 'the wheel selects nothing and moves nothing').toEqual(kept);
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* 4  The hand                                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

test('with the hand on, a drag anywhere moves the VIEW and selects, draws and moves nothing; the same drags with the hand off do their own things', async ({
  page,
}) => {
  const s = await setup(page, false);
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'true');

  let direction = 1;
  for (const { what, at } of STARTS) {
    const before = await restingTable(page);
    const from = await s.spot(...at);
    const to = { x: from.x + 60 * direction, y: from.y + 40 * direction };
    await drag(page, from, to, { release: false });
    expect(await live(page), `the hand: nothing but the view moves from ${what}`).toEqual(noLive);
    expect(await selectedBox(page), `${what}: B is still the selection`).toEqual(B);
    await letGo(page);
    const { now, dx, dy } = await panned(page, before);
    followed(dx, 60 * direction, Math.hypot(60, 40), 12);
    followed(dy, 40 * direction, Math.hypot(60, 40), 12);
    expect(now.scale).toBe(before.scale);
    expect(await selectedBox(page), `${what}: B is where it was`).toEqual(B);
    expect(await s.ticked()).toEqual([2]);
    direction = -direction;
  }
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'true');

  // controls, the hand off: from empty table the same drag draws a frame and leaves the view where it is …
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'false');
  const view = await restingTable(page);
  const start = await s.spot(70, 60);
  await clearOfSelection(page, start);
  await drag(page, start, { x: start.x + 60, y: start.y + 40 }, { release: false });
  expect(
    (await live(page)).frame,
    'without the hand a drag on empty table is a frame',
  ).not.toBeNull();
  await letGo(page);
  expect(await tableGeometry(page)).toEqual(view);
  // … and from the line of the selected part it moves the part
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  const line = await s.spot(100, 47.5);
  await drag(page, line, { x: line.x + 40, y: line.y - 25 });
  await expect.poll(async () => (await selectedBox(page))![0]).toBeGreaterThan(105);
  expect(await tableGeometry(page)).toEqual(view);
});

test('with the hand on a tap still selects – with Shift it adds and takes out – and Shift + drag is the view, not a frame; turned off, the frame is back', async ({
  page,
}) => {
  const s = await setup(page);
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'true');

  // taps: A alone, then Shift adds B, Shift again takes it out
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await s.click(100, 55, ['Shift']);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1,2');
  await s.click(100, 55, ['Shift']);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1');
  expect(await selectedBox(page)).toEqual(A);

  // Shift held as the drag starts, the hand on: the hand wins – the view moves, no frame is drawn, the selection stays
  const before = await restingTable(page);
  const from = await s.spot(70, 60);
  await clearOfSelection(page, from);
  await drag(page, from, { x: from.x + 60, y: from.y + 40 }, { keys: ['Shift'], release: false });
  expect(await live(page)).toEqual(noLive);
  await letGo(page, ['Shift']);
  const { dx, dy, now } = await panned(page, before);
  followed(dx, 60, Math.hypot(60, 40), 12);
  followed(dy, 40, Math.hypot(60, 40), 12);
  expect(now.scale).toBe(before.scale);
  expect(await selectedBox(page)).toEqual(A);

  // the hand off: the same Shift + drag is a frame that ADDS (here over B's place) and the view stays
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'false');
  const view = await restingTable(page);
  const start = await s.spot(140, 35);
  await clearOfSelection(page, start);
  await page.waitForTimeout(400);
  await drag(page, start, await s.spot(115, 55), { keys: ['Shift'], release: false });
  expect((await live(page)).frame).not.toBeNull();
  await letGo(page, ['Shift']);
  await expect.poll(async () => (await s.ticked()).join()).toBe('1,2');
  expect(await tableGeometry(page)).toEqual(view);

  // and a plain drag is a frame that replaces: C alone
  const plain = await s.spot(55, 95);
  await clearOfSelection(page, plain);
  await drag(page, plain, await s.spot(85, 105), { release: false });
  expect((await live(page)).frame).not.toBeNull();
  await letGo(page);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  expect(await tableGeometry(page)).toEqual(view);
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* 5  The double tap                                                                                                   */
/* ------------------------------------------------------------------------------------------------------------------ */

interface DoubleClickCase {
  what: string;
  at: [number, number];
  /** What is selected before: nothing, A or B – set by a tap on it (or on empty table) */
  before: 'none' | 'A' | 'B';
}

/**
 * One double click at a place, from the fitted view and again from the zoomed one: the first zooms in about the spot by the
 * double tap's own factor, the second fits again; each time the selection is what it was before the first tap – the first tap of
 * a double click is a real tap (it would select, or let go) and is taken back when the second comes – and no part moved.
 */
async function doubleClickAt(
  page: Page,
  s: Setup,
  fitted: Awaited<ReturnType<typeof restingTable>>,
  c: DoubleClickCase,
) {
  const { what, at, before } = c;
  if (before === 'A') await s.click(20, 10);
  if (before === 'B') await s.click(115, 55);
  if (before === 'none') await s.click(70, 60);
  const wanted = before === 'A' ? A : before === 'B' ? B : null;
  await expect.poll(() => selectedBox(page)).toEqual(wanted);
  const ticks = await s.ticked();
  const start = await restingTable(page);
  near(start.scale, fitted.scale, 1e-6 * fitted.scale, `${what}: the view starts fitted`);
  const spot = await s.spot(...at);
  const under = await tableWork(page, spot);

  // from the fitted view a double click zooms in about the spot
  await page.waitForTimeout(400);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect
    .poll(async () => (await restingTable(page)).scale, { message: `${what}: zoomed in` })
    .toBeGreaterThan(fitted.scale * 1.5);
  const zoomed = await restingTable(page);
  near(zoomed.scale / fitted.scale, DOUBLE_TAP_ZOOM, 0.03, `${what}: the zoom`);
  const still = await tableWork(page, spot);
  near(still.x, under.x, 0.5, `${what}: the place under the pointer stays (x)`);
  near(still.y, under.y, 0.5, `${what}: the place under the pointer stays (y)`);
  // the first tap was taken back: what was selected before is selected now, and nothing moved
  expect(await selectedBox(page), `${what}: the selection is as it was`).toEqual(wanted);
  expect(await s.ticked()).toEqual(ticks);

  // and from the zoomed view it fits again
  await page.waitForTimeout(400);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect
    .poll(async () => (await restingTable(page)).scale, { message: `${what}: fitted again` })
    .toBeLessThan(fitted.scale * 1.01);
  const fits = await restingTable(page);
  near(fits.scale, fitted.scale, 1e-3 * fitted.scale, `${what}: the fit`);
  near(fits.originX, fitted.originX, 1, `${what}: the fit (x)`);
  near(fits.originY, fitted.originY, 1, `${what}: the fit (y)`);
  expect(await selectedBox(page), `${what}: still as it was`).toEqual(wanted);
  expect(await s.ticked()).toEqual(ticks);
}

test('a double click on empty table or inside a shape fits the view and takes its first tap back – the first tap would have let go of the selection, or taken the shape', async ({
  page,
}) => {
  const s = await setup(page);
  const fitted = await restingTable(page);
  await doubleClickAt(page, s, fitted, {
    what: 'empty table, a part selected (the first tap would let go of it)',
    at: [70, 60],
    before: 'A',
  });
  await doubleClickAt(page, s, fitted, {
    what: 'inside a shape that is not selected (the first tap would take it)',
    at: [115, 55],
    before: 'none',
  });
  // control: the first tap of a double click is a real tap – the same click once, alone, takes the part under it
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
});

test('a double click on the line of a part fits the view, whether the part is selected (a press that takes hold) or not (a press that starts a frame) – the first tap is taken back', async ({
  page,
}) => {
  const s = await setup(page);
  const fitted = await restingTable(page);
  await doubleClickAt(page, s, fitted, {
    what: 'the line of a part that is not selected (the first tap would take it)',
    at: [100, 55],
    before: 'A',
  });
  await doubleClickAt(page, s, fitted, {
    what: 'the line of a selected part (a press that takes hold)',
    at: [100, 47.5],
    before: 'B',
  });
  // control: once, alone, a click on that line of a part that is not selected takes it
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await s.click(100, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
});

test('a double click on a handle of the selected part fits the view and leaves the part as it is', async ({
  page,
}) => {
  const s = await setup(page);
  const fitted = await restingTable(page);
  await doubleClickAt(page, s, fitted, {
    what: 'a handle of the selected part (a press that takes hold)',
    at: [100, 40],
    before: 'B',
  });
  // the part is exactly as big as it was drawn: the handle was taken twice and never pulled
  expect(await s.boxes()).toEqual([A, B, C]);
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* 6  The pointer's shape over the table                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

/** The shape of the pointer at a page point: moved there with the keys held (it is looked at on a move with no button down) */
async function shapeAt(page: Page, at: Spot, keys: Keys = []) {
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.move(at.x - 3, at.y);
  await page.mouse.move(at.x, at.y);
  const shape = await cursor(page);
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
  return shape;
}

test('the pointer says what a press would take: a frame, a move only over a selected part’s line, the hand, a measurement – and grabbing while the view is held', async ({
  page,
}) => {
  const s = await setup(page, false);
  const empty = await s.spot(70, 60);
  const outside = await s.spot(-20, 60);
  const aLine = await s.spot(10, 20);
  const bLine = await s.spot(100, 47.5);
  const corner = await s.spot(0, 0);

  // A alone is selected (a small part: a press anywhere in its frame takes hold of it); B and C are not
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  expect(await shapeAt(page, await s.spot(20, 10)), 'inside the selected small part').toBe('move');
  expect(await shapeAt(page, aLine), 'on the line of the selected part').toBe('move');
  // the line of a part that is NOT selected promises a frame: it used to say "move"
  expect(await shapeAt(page, bLine), 'on the line of a part that is not selected').toBe(
    'crosshair',
  );
  expect(await shapeAt(page, await s.spot(115, 55)), 'inside a part that is not selected').toBe(
    'crosshair',
  );
  expect(await shapeAt(page, empty), 'on empty table').toBe('crosshair');
  expect(await shapeAt(page, outside), 'beside everything').toBe('crosshair');
  expect(await shapeAt(page, empty, ['Shift']), 'empty table with Shift: a frame that adds').toBe(
    'crosshair',
  );
  expect(await shapeAt(page, empty, ['Control'])).toBe('crosshair');
  expect(
    await shapeAt(page, aLine, ['Shift']),
    'a selected line with Shift is still the part',
  ).toBe('move');
  // a handle has its own shape
  expect(await shapeAt(page, corner), 'a handle of the selected part').toMatch(/-resize$/);

  // B is not small (a side of 30 mm is above four reaches of a handle): inside it a press is a frame, on its line a move, at its
  // corner a size – the three places the middle button and the hand are measured at above. At the FITTED view of this picture
  // B is about 94 px – a small part, which a press takes anywhere in its frame (it was 103 px beside a panel) – so the view is
  // zoomed in once by the button of the cluster for this block (and fitted again after it): the guarantee, measured where it holds
  const fitted = await restingTable(page);
  await cluster(page).getByRole('button', { name: 'Vergrößern', exact: true }).click();
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(fitted.scale * 1.4);
  const scale = (await restingTable(page)).scale;
  expect(30 * scale, 'B is not a small part at this view').toBeGreaterThanOrEqual(4 * REACH_PX);
  await s.click(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  expect(await shapeAt(page, await s.spot(115, 55)), 'inside the selected part B').toBe(
    'crosshair',
  );
  expect(await shapeAt(page, await s.spot(100, 47.5)), 'on the line of the selected part B').toBe(
    'move',
  );
  expect(
    await shapeAt(page, await s.spot(100, 40)),
    'at the corner of the selected part B',
  ).toMatch(/-resize$/);
  // back to the fitted view for the rest (every spot above was taken at it)
  await cluster(page).getByRole('button', { name: 'Einpassen', exact: true }).click();
  await expect.poll(async () => (await tableGeometry(page)).scale).toBeCloseTo(fitted.scale, 2);
  near((await restingTable(page)).originX, fitted.originX, 1, 'the fit again (x)');
  near((await restingTable(page)).originY, fitted.originY, 1, 'the fit again (y)');

  // everything selected: "move" is the lines of the plates, not the room between them inside the box of the selection
  await selectEverything(page);
  await expect.poll(() => selectedBox(page)).toEqual(ALL);
  await clearOfHandles(page, ALL, { x: 10, y: 20 });
  await clearOfHandles(page, ALL, { x: 100, y: 47.5 });
  expect(await shapeAt(page, aLine)).toBe('move');
  expect(await shapeAt(page, bLine)).toBe('move');
  expect(
    await shapeAt(page, empty),
    'room between the plates inside the box of the selection',
  ).toBe('crosshair');

  // the hand: grab everywhere – over a line and a handle that would move or size, over empty table
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await shapeAt(page, empty)).toBe('grab');
  expect(await shapeAt(page, aLine), 'the hand beats a selected line').toBe('grab');
  expect(await shapeAt(page, corner), 'the hand beats a handle').toBe('grab');
  expect(await shapeAt(page, empty, ['Shift']), 'the hand beats Shift').toBe('grab');
  // held, it grabs: a drag of the view says grabbing while the button is down and grab again after it
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  expect(await cursor(page)).toBe('grabbing');
  await page.mouse.move(empty.x + 30, empty.y + 20, { steps: 6 });
  expect(await cursor(page), 'still grabbing while it is dragged').toBe('grabbing');
  // (still for a moment before it lets go – no fling is left in the view; see the middle button's release below)
  await page.waitForTimeout(150);
  await page.mouse.up();
  expect(await cursor(page), 'grab again when it lets go').toBe('grab');
  await restingTable(page);
  await handButton(page).click();
  await expect(handButton(page)).toHaveAttribute('aria-pressed', 'false');
  const again = await s.spot(70, 60);
  expect(await shapeAt(page, again), 'the hand off: the frame again').toBe('crosshair');

  // the middle button holds the view in a hand as well, wherever it is pressed
  const line = await s.spot(10, 20);
  await page.mouse.move(line.x, line.y);
  await page.mouse.down({ button: 'middle' });
  expect(await cursor(page), 'the middle button is held: grabbing').toBe('grabbing');
  await page.mouse.move(line.x + 30, line.y + 20, { steps: 6 });
  expect(await cursor(page)).toBe('grabbing');
  // still for a moment before it lets go, as every pan of this file: a view let go in motion keeps gliding (momentum is the
  // view's), and on this picture – the plates lie low in it – the glide of a drag released at once took plate A's top line
  // under the strip in two runs of three
  await page.waitForTimeout(150);
  await page.mouse.up({ button: 'middle' });
  expect(await cursor(page), 'let go over the selected line: move again').toBe('move');
  await restingTable(page);

  // measuring: a crosshair wherever the pointer is, also over a selected line
  // (a tool of the column, a switch with a state: `aria-pressed`)
  const measure = tool(page, 'Messen');
  await measure.click();
  await expect(measure).toHaveAttribute('aria-pressed', 'true');
  const lineNow = await s.spot(10, 20);
  expect(await shapeAt(page, lineNow), 'measuring over a selected line').toBe('crosshair');
  expect(await shapeAt(page, await s.spot(70, 60)), 'measuring over empty table').toBe('crosshair');
  await measure.click();
  await expect(measure).toHaveAttribute('aria-pressed', 'false');
  expect(await shapeAt(page, await s.spot(10, 20)), 'not measuring any more: move').toBe('move');
});

test('with the device setting "Ansicht schieben" the pointer promises no frame on empty table – and still one with Shift or Ctrl', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('lowrider-control.oneFinger', '"view"'));
  const s = await setup(page);
  await s.click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  const empty = await s.spot(70, 60);
  expect(await shapeAt(page, empty), 'no frame: the view').toBe('');
  expect(
    await shapeAt(page, await s.spot(100, 55)),
    'on the line of a part that is not selected',
  ).toBe('');
  expect(await shapeAt(page, empty, ['Shift']), 'Shift: a frame that adds').toBe('crosshair');
  expect(await shapeAt(page, empty, ['Control'])).toBe('crosshair');
  expect(await shapeAt(page, await s.spot(10, 20)), 'a selected line is still held').toBe('move');
  // the hand names itself in either setting
  await handButton(page).click();
  expect(await shapeAt(page, empty)).toBe('grab');
});
