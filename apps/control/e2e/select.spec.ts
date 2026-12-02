import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  clearSelection,
  closeDrawers,
  drawThreePlates,
  frameSentence,
  onStage,
  field,
  openApp,
  openParts,
  pickRow,
  pressInProperties,
  rested,
  restingTable,
  rowBox,
  selectEverything,
  selectionCaption,
  setEye,
  setField,
  tableGeometry,
  tableSpot,
  tickedRows,
  tool,
} from './helpers';

/**
 * Picking on the table of the drawing – there is no switch for it any more (`lib/camPress.ts`, DESIGN.md §5):
 *  - a TAP selects the part under it alone; Shift or Ctrl (Cmd) + tap takes a part in or out of the selection;
 *  - a press on a SELECTED part takes hold of it, and a drag moves ALL that is selected (lifted on the spot it is a
 *    tap: plain – the selection stays; Shift/Ctrl – that part is taken out);
 *  - a press on anything else (empty table, inside a shape, the line of a part that is not selected) draws a FRAME
 *    that takes what it touches on release and replaces the selection – with Shift/Ctrl it adds – or, where the device
 *    says so (`lowrider-control.oneFinger` = "view"), moves the view and only Shift/Ctrl draws the frame;
 *  - with nothing drawn, in the series flow, while measuring or putting tabs the view pans (no frame there).
 * On touch there is no tap that adds: the boxes of the list's rows, "Alles auswählen" and "Auswahl umkehren" do.
 *
 * Layout M (Stage 3.2): there is no panel beside the picture. The list of the parts and its boxes are in the parts window,
 * "Alles auswählen"/"Auswahl umkehren"/"Auswahl aufheben" and the card's count ("3 Teile") are in the properties window, the
 * sentence of the frame is the hint line under the picture and "Messen" is a tool of the column – and a window over the table
 * takes the taps that land on it, so every gesture here starts from a table with the windows put away (`spot` does that). The
 * cases of the machine's 800 × 600 screen and of the panel's cards are void (decision 11: no such screen; no card to measure).
 * Three plates by hand (x from, y from, x to, y to):
 *   A: 0 0 40 20      B: 100 40 130 70      C: 60 100 110 110
 * The table shows the box of what is selected in `data-drawing-selected` and the frame in `data-drawing-marquee`.
 * What a press on an UNSELECTED part, on a SELECTED part, the frame's live hits, the middle button and the pointer's shape
 * do in detail is `e2e/frame.spec.ts`; the device setting itself (its card, the search, the sentence) is `e2e/onefinger.spec.ts`.
 */

const A = [0, 0, 40, 20];
const B = [100, 40, 130, 70];
const C = [60, 100, 110, 110];
const AB = [0, 0, 130, 70];
const AC = [0, 0, 110, 110];
const BC = [60, 40, 130, 110];
const ALL = [0, 0, 130, 110];

const table = (page: Page) => page.getByTestId('table-view');
const selectedBox = async (page: Page) => {
  const text = await table(page).getAttribute('data-drawing-selected');
  return (text ?? '').split(',').map(Number);
};
const frameBox = async (page: Page) =>
  (await table(page).getAttribute('data-drawing-marquee')) ?? '';

type Keys = string[];
type Spot = { x: number; y: number };

/**
 * The reach of a handle and of a selected part's line is 24 px (`HANDLE_PX`, `GRAB_PX`) and the turn handle stands 30 px
 * above the upper side (`TURN_PX`): a press that is meant to start a FRAME must lie well beyond all of it, or it would take
 * hold of the selection instead. Read from the selection's box on the screen, with room to spare – so that a case that
 * draws a frame cannot pass by a press that was a move.
 */
const SIDE_ROOM = 40;
const TOP_ROOM = 70;
async function clearOfSelection(page: Page, at: Spot) {
  const box = await selectedBox(page);
  if (box.length !== 4 || box.some(Number.isNaN)) return;
  const [x0, y0, x1, y1] = box as [number, number, number, number];
  const a = await tableSpot(page, { x: x0, y: y1 });
  const b = await tableSpot(page, { x: x1, y: y0 });
  const inside =
    at.x >= a.x - SIDE_ROOM &&
    at.x <= b.x + SIDE_ROOM &&
    at.y >= a.y - TOP_ROOM &&
    at.y <= b.y + SIDE_ROOM;
  expect(inside, `the press at ${at.x},${at.y} lies clear of the selection and its handles`).toBe(
    false,
  );
}

async function setup(page: Page) {
  await openApp(page);
  const cam = await drawThreePlates(page);
  await restingTable(page);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  const spot = async (x: number, y: number) => {
    // a window over the table would take the press: the table is looked at with the windows put away
    await closeDrawers(page);
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  /** A click as a hand makes it: not a double tap (which fits the view), with keys held as given */
  const click = async (x: number, y: number, keys: Keys = []) => {
    const at = await spot(x, y);
    await page.waitForTimeout(400);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  return { cam, spot, click };
}

/** A drag from one place of the page to another with the mouse held down meanwhile (`release` false: it stays down) */
async function drag(page: Page, from: Spot, to: Spot, keys: Keys = [], release = true) {
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  if (!release) return;
  await page.mouse.up();
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
}

/** A drag that is a frame: from a work point to another, the start clear of what is selected (see `clearOfSelection`) */
async function frame(
  page: Page,
  spot: (x: number, y: number) => Promise<Spot>,
  from: [number, number],
  to: [number, number],
  keys: Keys = [],
) {
  const start = await spot(...from);
  await clearOfSelection(page, start);
  await drag(page, start, await spot(...to), keys);
}

/** A drag with the mouse that the view answers: slowly enough to leave no fling behind */
async function pan(page: Page, from: Spot, dx: number, dy: number, keys: Keys = []) {
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
  return async () => {
    await page.waitForTimeout(150);
    await page.mouse.up();
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
}

/** The mouse's tap slop in the gesture layer (`TAP_SLOP.mouse`): a pan begins where the pointer left it */
const MOUSE_SLOP = 4;
/**
 * How far the view moved against what the mouse travelled (`dx` of a drag of `length` px in `steps` steps): the view goes
 * with the mouse from where it left the slop – on the first step beyond it, so at most the slop and one step are lost –
 * and never goes further than the mouse did. A measure that stands for what the pan really is, not a loose tolerance.
 */
function followed(moved: number, dx: number, length: number, steps: number) {
  const lost = MOUSE_SLOP + length / steps + 1;
  const [low, high] = dx === 0 ? [-1, 1] : dx > 0 ? [dx - lost, dx + 1] : [dx - 1, dx + lost];
  expect(moved, `the view moved ${moved} of ${dx}`).toBeGreaterThanOrEqual(low);
  expect(moved, `the view moved ${moved} of ${dx}`).toBeLessThanOrEqual(high);
}

test('Shift or Ctrl and a tap take a part in or out of the selection – there is no switch for it', async ({
  page,
}) => {
  const { click } = await setup(page);

  // The switches "Mehrfach" and "Rahmen" are gone: "Messen" is the one mode, a tool of the column – a switch with a state, not
  // a checkbox – and the hint line under the picture says the way
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'false');
  await expect(
    page.getByRole('checkbox', { name: /Mehrfachauswahl|Rahmen aufziehen/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Mehrfachauswahl|Rahmen aufziehen/ })).toHaveCount(
    0,
  );
  await expect(await frameSentence(page)).toContainText('Ziehen auf leerer Fläche zeichnet');
  for (const gone of ['cam-multi-hint', 'cam-marquee-hint', 'cam-multi', 'cam-marquee']) {
    await expect(page.getByTestId(gone), gone).toHaveCount(0);
  }

  // Without a key a tap picks one part alone, as ever
  await click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  // Shift: on its line, and inside a plate, both take it in
  await click(100, 55, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await click(85, 105, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(ALL);
  expect(await selectionCaption(page)).toContain('3 Teile');
  // Ctrl lets go of one that is in – on the line (a press on a selected part: lifted on the spot it is a tap) as well as
  // inside it (a press that starts a frame: the tap it ends in)
  await click(20, 0, ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(BC);
  await click(115, 55, ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  // Cmd is Ctrl
  await click(20, 0, ['Meta']);
  await expect.poll(() => selectedBox(page)).toEqual(AC);
  // A tap beside everything with a key held keeps the selection – without one it lets go
  await click(110, 20, ['Shift']);
  await page.waitForTimeout(300);
  expect(await selectedBox(page)).toEqual(AC);
  await click(110, 20);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  // None of it made a frame or turned a switch on
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await expect(camDom(page).hint).toHaveAttribute('data-kind', 'frame');
  // The list agrees with the table
  await click(20, 10);
  await click(100, 55, ['Shift']);
  expect(await tickedRows(page)).toEqual([1, 2]);
});

test('a press on a part of the selection carries the whole selection – with Shift held too; lifted on the spot with Shift it takes the part out', async ({
  page,
}) => {
  const { spot, click } = await setup(page);
  await click(20, 10);
  await click(100, 55, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);

  // Shift lifted on the spot on B's line (B is selected: the press takes hold of it, the tap takes it out) – and once more:
  // B is no longer selected, so the same tap takes it in again
  await click(100, 55, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await click(100, 55, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);

  // A drag on B's line moves both plates together, their distance stays – no key needed
  const grab = await spot(100, 55);
  await drag(page, grab, { x: grab.x + 50, y: grab.y - 40 });
  const first = await rested(page, () => selectedBox(page));
  expect(first[0]!).toBeGreaterThan(5);
  expect(first[2]! - first[0]!).toBeCloseTo(130, 1);
  expect(first[3]! - first[1]!).toBeCloseTo(70, 1);
  expect(await selectionCaption(page)).toContain('2 Teile');

  // With Shift held as it comes down, the same press is still a move – not a frame that adds: no frame is drawn, both
  // plates go (the left side of B lies 30 mm left of the right side of the box, halfway up its height)
  await closeDrawers(page);
  const b = await tableSpot(page, { x: first[2]! - 30, y: first[3]! - 15 });
  expect(await onStage(page, b)).toBe(true);
  await page.waitForTimeout(400);
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x - 40, b.y + 45, { steps: 8 });
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const second = await rested(page, () => selectedBox(page));
  expect(first[0]! - second[0]!).toBeGreaterThan(5);
  expect(second[2]! - second[0]!).toBeCloseTo(130, 1);
  expect(second[3]! - second[1]!).toBeCloseTo(70, 1);
  expect(await selectionCaption(page)).toContain('2 Teile');

  // Each drag is one step: undo twice brings them both back, first to where the first drag left them
  const undo = camRoot(page).getByRole('button', { name: 'Rückgängig' });
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual(first);
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual(AB);
});

test('the wheel with Ctrl held still zooms the view and picks nothing', async ({ page }) => {
  const { spot } = await setup(page);
  const fitted = await restingTable(page);
  const over = await spot(60, 60);
  await page.mouse.move(over.x, over.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(fitted.scale * 1.1);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
});

test('the key sheet lists the taps and drags with a key held – rows of the pointer, no key of their own', async ({
  page,
}) => {
  await setup(page);
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('?');
  const sheet = page.locator('.keys-sheet');
  await expect(sheet).toBeVisible();
  const row = (label: string) => sheet.locator('dl > div').filter({ hasText: label });
  // each row says what the pointer does and with which key held: its caps are "Umschalt" "Tippen", then "Strg" "Tippen" …
  // (the single caps – the groups of a row hold the word "oder" between them)
  const caps = (label: string) =>
    row(label).locator('dt kbd:not([data-slot="kbd-group"])').allTextContents();
  expect(await caps('Teil in die Auswahl nehmen oder herausnehmen')).toEqual([
    'Umschalt',
    'Tippen',
    'Strg',
    'Tippen',
  ]);
  expect(await caps('Rahmen aufziehen, der zur Auswahl hinzufügt')).toEqual([
    'Umschalt',
    'Ziehen',
    'Strg',
    'Ziehen',
  ]);
  // Alt while a part is dragged: no snapping for that drag
  expect(await caps('Teil ziehen ohne Einrasten')).toEqual(['Alt', 'Ziehen']);
  // on empty table a plain drag is a frame – no key at all
  expect(await caps('Auf leerer Fläche: Rahmen aufziehen')).toEqual(['Ziehen']);
  // what the old switches said is gone from the sheet
  await expect(sheet).not.toContainText('Mehrfachauswahl');
  await expect(sheet).not.toContainText('Rahmen aufziehen: zur Auswahl hinzufügen');
});

test('a frame across the table takes what it touches on release – nothing moves, nothing needs a switch', async ({
  page,
}) => {
  const { spot, click } = await setup(page);
  const view = await restingTable(page);

  // From beside the plates, over A and the corner of B: while the button is down the frame is drawn and nothing is
  // selected; on release A and B are
  const from = await spot(-8, -8);
  const to = await spot(104, 44);
  await drag(page, from, to, [], false);
  await expect.poll(() => frameBox(page)).not.toBe('');
  const drawn = (await frameBox(page)).split(',').map(Number);
  expect(drawn[0]!).toBeCloseTo(-8, 0);
  expect(drawn[2]!).toBeGreaterThan(95);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  await page.mouse.up();
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  expect(await selectionCaption(page)).toContain('2 Teile');
  // The view and the plates stayed where they were
  expect(await tableGeometry(page)).toEqual(view);

  // A frame replaces the selection …
  await frame(page, spot, [55, 95], [115, 115]);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  // … or, with Shift held as it is started, is added to it
  await frame(page, spot, [-8, -8], [10, 10], ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AC);
  // The frame can be drawn from any corner: from the right edge to the left
  await frame(page, spot, [135, 75], [95, 35]);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  // A frame that touches nothing lets go of the selection – drawn with a key held it changes nothing
  await frame(page, spot, [70, 60], [80, 70], ['Control']);
  await page.waitForTimeout(200);
  expect(await selectedBox(page)).toEqual(B);
  await frame(page, spot, [70, 60], [80, 70]);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');

  // Ctrl and Cmd add like Shift: A, then B beside it
  await frame(page, spot, [-8, -8], [10, 10], ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await frame(page, spot, [135, 75], [95, 35], ['Meta']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);

  // A drag that starts on the line of a part that is not selected draws a frame as well: the part is not moved by it –
  // and, with ANOTHER part selected (C, below), neither is that one: a press takes hold of what is selected only, so a press
  // on A's line must not carry C. (C is selected by the name of its row, not by a tap on the table: a tap that lands within
  // reach of C's line would itself be taken for a press on the selection if that rule broke, and the case would end there
  // instead of at the frame.)
  await pickRow(page, 3);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  const line = await spot(20, 0);
  await clearOfSelection(page, line);
  await drag(page, line, await spot(60, 40), [], false);
  await expect.poll(() => frameBox(page)).not.toBe('');
  // (while the frame is down C is still what is selected, and nothing has moved)
  expect(await selectedBox(page)).toEqual(C);
  await page.mouse.up();
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.waitForTimeout(300);
  expect(await selectedBox(page)).toEqual(A);
  // every plate is where it was drawn
  // (the name of the part that is selected lets go of it: start with another)
  for (const [n, box] of [
    [2, B],
    [3, C],
    [1, A],
  ] as const) {
    await pickRow(page, n);
    await expect.poll(() => selectedBox(page)).toEqual(box);
  }
  // …and so is the view
  expect(await tableGeometry(page)).toEqual(view);

  // A tap is a tap: it picks the part under it and a tap beside lets go of the selection
  await click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await click(110, 20);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
});

test('a frame takes no hidden part and no registration hole', async ({ page }) => {
  const { spot } = await setup(page);
  // plate B hidden: the frame over all of it takes the other two
  await setEye(page, 2, true);
  await restingTable(page);
  await frame(page, spot, [-8, -8], [135, 115]);
  await expect.poll(() => selectedBox(page)).toEqual(AC);
  expect(await selectionCaption(page)).toContain('2 Teile');

  // two registration holes are not taken either – and the frame does reach them: "everything" is the parts with their
  // holes, so its box says where the holes lie and the frame is drawn well beyond it
  // (the two sides are the drawing's, the tab "Zeichnung" of the properties window)
  await (await field(page, 'Von beiden Seiten fräsen')).check();
  await closeDrawers(page);
  await restingTable(page);
  await selectEverything(page);
  const everything = await selectedBox(page);
  expect(
    everything[0]! < AC[0]! ||
      everything[1]! < AC[1]! ||
      everything[2]! > AC[2]! ||
      everything[3]! > AC[3]!,
    `the holes lie beyond the parts' box: ${everything}`,
  ).toBe(true);
  await clearSelection(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  // (from the upper left to the lower right: the upper right corner of the picture is where the buttons of the view lie)
  await frame(
    page,
    spot,
    [everything[0]! - 6, everything[3]! + 6],
    [everything[2]! + 6, everything[1]! - 6],
  );
  await expect.poll(() => selectedBox(page)).toEqual(AC);
  expect(await selectionCaption(page)).toContain('2 Teile');
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
});

test('with the device setting "Ansicht schieben" a drag on empty table moves the view – a tap still selects, Shift/Ctrl + drag still draws a frame', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('lowrider-control.oneFinger', '"view"'));
  const { spot, click } = await setup(page);
  await expect(await frameSentence(page)).toContainText(
    'Ein Finger auf leerer Fläche schiebt die Ansicht',
  );

  // a plain drag on empty table pans: no frame, nothing selected, the view goes with the mouse
  const before = await restingTable(page);
  const start = await spot(70, 60);
  const end = await pan(page, start, 60, 25);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await end();
  const moved = await restingTable(page);
  // (by what the mouse travelled, but the stretch the gesture layer waits out before a pan begins)
  followed(moved.originX - before.originX, 60, Math.hypot(60, 25), 12);
  followed(moved.originY - before.originY, 25, Math.hypot(60, 25), 12);
  expect(moved.scale).toBe(before.scale);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');

  // a tap still selects – the view stays where it was
  await click(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  expect(await tableGeometry(page)).toEqual(moved);

  // Shift or Ctrl held as the drag starts: a frame that adds, the view stays
  await frame(page, spot, [135, 75], [95, 35], ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  expect(await tableGeometry(page)).toEqual(moved);
  await page.waitForTimeout(400);
  await frame(page, spot, [55, 95], [115, 115], ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(ALL);
  expect(await tableGeometry(page)).toEqual(moved);
});

test('with nothing drawn a drag on the table moves the view – the frame of a drawing with parts is its control', async ({
  page,
}) => {
  const { spot } = await setup(page);
  // the control: with parts on the table the same drag draws a frame
  const start = await spot(40, 40);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 30, { steps: 8 });
  await expect.poll(() => frameBox(page)).not.toBe('');
  await page.mouse.up();
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');

  // the middle button, with parts on the table: the view goes with the mouse and no frame is drawn – the main button's
  // drag above drew one. (Where nothing is drawn the main button pans as well, so the step below says no more than that the
  // middle button is not ignored there; that it is not taken for the main button is decided here.)
  const parts = await restingTable(page);
  const grip = await spot(70, 60);
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(grip.x - 50, grip.y + 20, { steps: 10 });
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.waitForTimeout(150);
  await page.mouse.up({ button: 'middle' });
  const slid = await restingTable(page);
  followed(slid.originX - parts.originX, -50, Math.hypot(50, 20), 10);
  followed(slid.originY - parts.originY, 20, Math.hypot(50, 20), 10);
  expect(slid.scale).toBe(parts.scale);
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');

  await openParts(page);
  await camDom(page).partsDrawer.getByRole('button', { name: 'Zeichnung leeren' }).click();
  // (the list is mounted only while its window is open: look at the window, not at a count of rows that is vacuous when closed)
  await expect(camDom(page).partsDrawer).toContainText('Noch nichts gezeichnet');
  await closeDrawers(page);
  // the sentence that talks of a frame is gone with the parts – a drag must not draw one that nothing explains: the hint line
  // says what the tools do, and the bar has nothing to edit
  await expect(camDom(page).hint).toHaveAttribute('data-kind', 'empty');
  await expect(camDom(page).hint).not.toContainText('Rahmen');
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'empty');

  // a drag pans: no frame is drawn, the view goes with the mouse – with Shift held too
  for (const keys of [[], ['Shift']] as Keys[]) {
    const view = await restingTable(page);
    const at = await spot(40, 40);
    const end = await pan(page, at, 80, 30, keys);
    await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
    await end();
    const moved = await restingTable(page);
    followed(moved.originX - view.originX, 80, Math.hypot(80, 30), 12);
    followed(moved.originY - view.originY, 30, Math.hypot(80, 30), 12);
    expect(moved.scale).toBe(view.scale);
  }

  // the middle button pans as well (only "not ignored": the main button pans here too), the wheel zooms
  const view = await restingTable(page);
  const at = await spot(30, 30);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(at.x - 50, at.y + 20, { steps: 10 });
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
  await page.waitForTimeout(150);
  await page.mouse.up({ button: 'middle' });
  const middle = await restingTable(page);
  followed(middle.originX - view.originX, -50, Math.hypot(50, 20), 10);
  followed(middle.originY - view.originY, 20, Math.hypot(50, 20), 10);
  expect(middle.scale).toBe(view.scale);
  const over = await spot(30, 30);
  await page.mouse.move(over.x, over.y);
  await page.mouse.wheel(0, -300);
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(view.scale * 1.1);
});

test('on touch the list adds: its boxes, "Alles auswählen" and "Auswahl umkehren" – a tap never does, it selects alone', async ({
  page,
}) => {
  const { click } = await setup(page);
  // the boxes of the list are in the parts window, "Alles auswählen" and "Auswahl umkehren" in the properties window; a tap on
  // the table (`click`) puts the windows away first
  const tick = async (n: number) => (await rowBox(page, n)).click();

  // The box of every row takes its part in or out, with no key and no switch
  await tick(1);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tick(2);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  expect(await selectionCaption(page)).toContain('2 Teile');
  expect(await tickedRows(page)).toEqual([1, 2]);

  // A plain tap on a part of the selection – on its line, or inside it – leaves the set as it is
  await click(20, 0);
  await page.waitForTimeout(300);
  expect(await selectedBox(page)).toEqual(AB);
  await click(115, 55);
  await page.waitForTimeout(300);
  expect(await selectedBox(page)).toEqual(AB);
  // A plain tap on a part that is not in it takes the selection to that part alone: a tap never adds
  await click(85, 105);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  expect(await selectionCaption(page)).not.toContain('2 Teile');
  expect(await tickedRows(page)).toEqual([3]);

  // The boxes add to it, and take out again
  await tick(1);
  await expect.poll(() => selectedBox(page)).toEqual(AC);
  await tick(3);
  await expect.poll(() => selectedBox(page)).toEqual(A);

  // "Alles auswählen" and "Auswahl umkehren": everything; the rest of what is selected; the whole of it again
  await pressInProperties(page, 'Alles auswählen');
  await expect.poll(() => selectedBox(page)).toEqual(ALL);
  expect(await selectionCaption(page)).toContain('3 Teile');
  await tick(1);
  await expect.poll(() => selectedBox(page)).toEqual(BC);
  await pressInProperties(page, 'Auswahl umkehren');
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await pressInProperties(page, 'Auswahl umkehren');
  await expect.poll(() => selectedBox(page)).toEqual(BC);

  // The table agrees with the list: nothing of it drew a frame
  await expect(table(page)).not.toHaveAttribute('data-drawing-marquee');
});
