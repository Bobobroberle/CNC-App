import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  closeDrawers,
  drawThreePlates,
  groupRows,
  onStage,
  openApp,
  openParts,
  openProperties,
  rested,
  restingTable,
  selectNoParts,
  tableGeometry,
  tableSpot,
  tool,
  TARGET_MIN,
} from './helpers';

/**
 * Several parts at once, aligned, spread evenly and grouped – as in a drawing program. There is no switch for taking
 * several: a tap selects a part, Shift or Ctrl + tap takes it in or out, a press on a SELECTED part carries everything
 * that is selected, and a press on anything else draws a frame (`lib/camPress.ts`, DESIGN.md §5); the boxes of the parts
 * window's rows, "Alles auswählen" and "Auswahl umkehren" are the touch screen's way to a set. What a press takes in detail is
 * `e2e/select.spec.ts`; here it is what the arranging needs of it, and the rows of the list that must stay under the finger.
 * Three plates, each its own thing, by hand (x from, y from, x to, y to):
 *   1: 0 0 40 20      2: 100 40 130 70      3: 60 100 110 110
 * together 0 0 130 110. The table shows the box of what is selected in `data-drawing-selected`.
 *
 * LAYOUT M (Stage 3.2): there is no panel beside the picture. The rows with their boxes are in the PARTS window (`openParts`), the
 * numbers and the buttons of arranging – "Alles auswählen", "Auswahl umkehren", "Gruppieren", the six aligning and four spreading
 * buttons – are SYMBOL buttons of the PROPERTIES window, tab "Teil" (`openProperties`, their accessible name is the old word); one window at
 * a time, and a window over the table takes the taps that land on it, so `closeDrawers` comes before a gesture on the table.
 * Messen is a tool of the column, and the sentence that says how several parts are taken is the hint line of the strip.
 *
 * Void and DELETED with Layout M (decision 11: there is no 800 × 600 screen, no sheet in the CAM): "the same on the machine screen
 * (800 × 600), in the sheet at its largest" – the rows are in a window of their own and nothing above them changes with a tick.
 * REWRITTEN in the new form (the guarantee holds for the rows of the parts window): "the box of a row stays where the finger put it"
 * and "the boxes of three rows ticked one after the other at places worked out before the first tick" – the viewport is no longer
 * raised to 1100 px for the rows to be on the screen at once, the three lean rows are in the window as they are.
 */

const A = [0, 0, 40, 20];
const B = [100, 40, 130, 70];
const C = [60, 100, 110, 110];
const AB = [0, 0, 130, 70];

const selectedBox = async (page: Page) =>
  ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '')
    .split(',')
    .map(Number);

async function openDrawing(page: Page) {
  await openApp(page);
  const cam = await drawThreePlates(page);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  return cam;
}

/** The box of the part in row `n`, taken by selecting it alone (the drawing is not changed by looking) */
async function part(page: Page, n: number) {
  // (a part of a group has its row inside the row of its group, unfolded for it; a tap on that name takes the whole group)
  await openParts(page, { unfold: true });
  await camRoot(page)
    .getByRole('button', { name: new RegExp(`^${n}\\. `) })
    .click();
  // the picture shows the new selection a moment after the tap
  return rested(page, () => selectedBox(page));
}
const parts = async (page: Page) => [await part(page, 1), await part(page, 2), await part(page, 3)];

/** The box of row `n` in the parts window (the window must be open): takes the part in or out of the selection */
const tickBox = (cam: Locator, n: number) =>
  cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` });
/** A tap on the box of row `n` of the parts window (the window is opened for it) */
async function tick(page: Page, n: number) {
  await openParts(page, { unfold: true });
  await tickBox(camRoot(page), n).click();
}
/** What the parts window's boxes say right now, for rows 1, 2, 3 */
async function ticked(page: Page) {
  await openParts(page, { unfold: true });
  const cam = camRoot(page);
  return [
    await tickBox(cam, 1).isChecked(),
    await tickBox(cam, 2).isChecked(),
    await tickBox(cam, 3).isChecked(),
  ];
}
/** The card of the selection in the properties window, tab "Teil" (the window is opened for it) */
async function arrangeCard(page: Page) {
  const win = await openProperties(page, 'part');
  return win.getByTestId('cam-arrange');
}
/** What the head of the card says of the selection ("2 Teile", "Gruppe aus 3 Konturen" …); '' with nothing selected */
async function said(page: Page) {
  const card = await arrangeCard(page);
  return (await card.getByTestId('cam-selected').allTextContents()).join('');
}
/** `said`, with the window put away again (a gesture on the table comes next) */
async function saidAway(page: Page) {
  const text = await said(page);
  await closeDrawers(page);
  return text;
}
const label = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });

test('picks parts with the boxes of the list, aligns and spreads them – each button one step', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const undo = label(cam, 'Rückgängig');

  // Nothing selected: the way to everything, and the sentence that says how several parts are taken on the table –
  // no switch for it any more (the chips "Mehrfachauswahl" and "Rahmen aufziehen" are gone, "Messen" is a tool of the column)
  await selectNoParts(page);
  const arrange = await arrangeCard(page);
  await expect(label(arrange, 'Alles auswählen')).toBeVisible();
  await expect(camDom(page).hint).toBeVisible();
  for (const chip of ['Mehrfachauswahl', 'Rahmen aufziehen', 'Messen']) {
    await expect(cam.getByRole('checkbox', { name: chip, exact: true })).toHaveCount(0);
  }
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'false');

  // The box of every row is a target for a finger, and takes its part in or out
  await openParts(page);
  const target = (await cam.getByTestId('cam-pick').first().boundingBox())!;
  expect(target.width).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(target.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await tick(page, 1);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tick(page, 2);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 70]);
  await expect.poll(() => said(page)).toContain('2 Teile');
  await tick(page, 3);
  await expect.poll(() => said(page)).toContain('3 Teile');
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  await tick(page, 2);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 110, 110]);
  await tick(page, 2);
  await expect.poll(() => ticked(page)).toEqual([true, true, true]);

  // Aligning shows with two or more, spreading is there, and works with three
  const all = async () => label(await arrangeCard(page), 'Alles auswählen');
  const align = (await arrangeCard(page)).getByTestId('cam-align');
  await expect(align).toBeVisible();
  for (const control of await align.getByRole('button').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }

  // Horizontal middles: all on the middle of the selection (65)
  await label(align, 'Waagerecht mittig ausrichten').click();
  expect(await parts(page)).toEqual([
    [45, 0, 85, 20],
    [50, 40, 80, 70],
    [40, 100, 90, 110],
  ]);
  // ONE step brings the three back – and the selection with them
  await (await all()).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Left edges: all on 0; the selection is as it was before the step
  await (await all()).click();
  await label(align, 'Linksbündig ausrichten').click();
  expect(await parts(page)).toEqual([
    [0, 0, 40, 20],
    [0, 40, 30, 70],
    [0, 100, 50, 110],
  ]);
  await (await all()).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Equal gaps along x: the outer plates stay, the middle one (60…110) goes to 45: 5 mm either side
  await (await all()).click();
  await label(align, 'Waagerecht verteilen: gleiche Abstände').click();
  expect(await parts(page)).toEqual([A, B, [45, 100, 95, 110]]);
  await (await all()).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Equal middles along x: the middle plate's middle halfway between 20 and 115
  await (await all()).click();
  await label(align, 'Waagerecht verteilen: gleiche Mitten').click();
  expect(await parts(page)).toEqual([A, B, [42.5, 100, 92.5, 110]]);
  await (await all()).click();
  await undo.click();

  // And along y: the heights 20 + 30 + 10 in 110 leave gaps of 25 – the middle one (plate 2) goes up 5
  await (await all()).click();
  await label(align, 'Senkrecht verteilen: gleiche Abstände').click();
  expect(await parts(page)).toEqual([A, [100, 45, 130, 75], C]);
  await (await all()).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Two parts: aligned, but nothing to spread – the button says why
  await selectNoParts(page);
  await tick(page, 1);
  await tick(page, 3);
  const aligned = (await arrangeCard(page)).getByTestId('cam-align');
  const spread = label(aligned, 'Waagerecht verteilen: gleiche Abstände');
  await expect(spread).toBeDisabled();
  await expect(spread).toHaveAttribute(
    'data-reason',
    'Zum Verteilen mindestens drei Teile oder Gruppen auswählen – eine Gruppe zählt als eines.',
  );
  await label(aligned, 'Oben ausrichten').click();
  expect(await part(page, 1)).toEqual([0, 90, 40, 110]);
  expect(await part(page, 2)).toEqual(B);
  expect(await part(page, 3)).toEqual(C);
});

test('inverts and selects everything, groups and takes apart – a group is one thing to move and align', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const undo = label(cam, 'Rückgängig');
  const all = async () => label(await arrangeCard(page), 'Alles auswählen');

  // The second part alone: nothing to group it with and nothing to take apart – the buttons are not there
  await part(page, 2);
  let arrange = await arrangeCard(page);
  await expect(label(arrange, 'Gruppieren')).toHaveCount(0);
  await expect(label(arrange, 'Gruppierung aufheben')).toHaveCount(0);
  // Inverted: the other two
  await label(arrange, 'Auswahl umkehren').click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 110, 110]);
  await expect.poll(() => ticked(page)).toEqual([true, false, true]);
  await (await all()).click();
  await expect.poll(() => said(page)).toContain('3 Teile');

  // Group them: one thing – picked, moved and aligned together, so there is nothing to align any more
  arrange = await arrangeCard(page);
  await label(arrange, 'Gruppieren').click();
  await expect(arrange.getByTestId('cam-align')).toHaveCount(0);
  await expect(label(arrange, 'Gruppieren')).toBeDisabled();
  // the parts window lists the group as ONE row, folded – its three parts are inside it, one tap away
  const folded = await openParts(page);
  await expect(groupRows(page)).toHaveCount(1);
  await expect(folded.getByRole('listitem')).toHaveCount(1);
  await expect(groupRows(page).first()).toContainText('1–3 · Gruppe aus 3 Konturen');
  await expect(groupRows(page).first().getByTestId('cam-group-toggle')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  // the group is what is selected; let go of it, and a tap on a part of it takes all of it
  await selectNoParts(page);
  await part(page, 1);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  await expect.poll(() => ticked(page)).toEqual([true, true, true]);
  // one thing made of three contours: said so, not as "3 Teile" next to a Gruppieren that needs two
  await expect.poll(() => said(page)).toContain('Gruppe aus 3 Konturen');
  arrange = await arrangeCard(page);
  await arrange.getByLabel('X links (mm)').fill('50');
  await expect.poll(() => selectedBox(page)).toEqual([50, 0, 180, 110]);
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);

  // Taking it apart: three things again, all selected – and aligned as three
  await label(await arrangeCard(page), 'Gruppierung aufheben').click();
  // …three rows of their own in the parts window, no group row
  const apart = await openParts(page);
  await expect(groupRows(page)).toHaveCount(0);
  await expect(apart.getByRole('listitem')).toHaveCount(3);
  arrange = await arrangeCard(page);
  await expect(arrange.getByTestId('cam-align')).toBeVisible();
  await expect.poll(() => said(page)).toContain('3 Teile');
  await expect(label(arrange, 'Gruppierung aufheben')).toBeDisabled();
  expect(await part(page, 1)).toEqual(A);
  await expect.poll(() => ticked(page)).toEqual([true, false, false]);
  expect(await part(page, 3)).toEqual(C);

  // One step of undo each: the group is back (and selected, as it was), and then the three things again
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  await expect.poll(() => ticked(page)).toEqual([true, true, true]);
  await undo.click();
  await expect.poll(() => said(page)).toContain('3 Teile');
  expect(await part(page, 1)).toEqual(A);
  await expect.poll(() => ticked(page)).toEqual([true, false, false]);
});

test('on the table: a tap selects a part, Shift or Ctrl takes parts in or out, a press on a part of the set carries the set – there is no switch', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const table = page.getByTestId('table-view');
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at)).toBe(true);
    return at;
  };
  /** A tap as a hand makes it, keys held as given */
  const tap = async (x: number, y: number, keys: string[] = []) => {
    const at = await spot(x, y);
    // not a double tap (which fits the view and takes the first tap back): a hand waits a moment
    await page.waitForTimeout(400);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  /** What the boxes of the list say, read with the window opened and put away again: a window over the table takes the taps */
  const boxes = async () => {
    const list = await ticked(page);
    await closeDrawers(page);
    return list;
  };

  await selectNoParts(page);
  await closeDrawers(page);
  await restingTable(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(camDom(page).hint).toBeVisible();

  // A plain tap inside a plate selects it – alone: the one before is let go of
  await tap(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tap(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  expect(await boxes()).toEqual([false, true, false]);
  // Shift takes a part in – inside it, one after the other – and the same Shift tap on it takes it out again
  await tap(20, 10, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect.poll(() => saidAway(page)).toContain('2 Teile');
  expect(await boxes()).toEqual([true, true, false]);
  await tap(20, 10, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  // A plain tap on what is selected leaves the selection as it is – and with one small part selected alone a press
  // anywhere in its frame takes hold of it, which a Shift tap lifted on the spot answers by taking it out
  await tap(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tap(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tap(20, 10, ['Shift']);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await tap(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tap(115, 55, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  // A plain tap on a part of the set keeps the whole set (inside it, where the press is a frame that never moved, as
  // on its line, where it takes hold)
  await tap(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await tap(100, 55);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect.poll(() => saidAway(page)).toContain('2 Teile');
  // A tap beside everything: with Shift it keeps the set, plain it lets go of it
  await tap(20, 85, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await tap(20, 85);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  // On a line it is the same, with Ctrl: this one is not in the set, so the tap takes it in; the next takes it out
  await tap(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await tap(20, 0, ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await tap(20, 0, ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await tap(20, 0, ['Control']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);

  // A press on a part of the set carries the whole selection: both plates move together, their distance stays
  const grab = await spot(100, 55);
  const to = { x: grab.x + 60, y: grab.y - 40 };
  await page.waitForTimeout(400);
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  const moved = await rested(page, () => selectedBox(page));
  expect(moved[0]!).toBeGreaterThan(5);
  expect(moved[2]! - moved[0]!).toBeCloseTo(130, 1);
  expect(moved[3]! - moved[1]!).toBeCloseTo(70, 1);
  // One step of undo brings both back, still selected – and leaves a way forward (redo), which a new step would take
  await label(cam, 'Rückgängig').click();
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  const redo = label(cam, 'Wiederholen');
  await expect(redo).toBeEnabled();

  // A press on a part that is NOT in the set takes no hold of it: a frame is drawn from the line of the third plate, the
  // plates stay where they are, no step of undo is made (the redo stays), and on release the frame's catch is what is
  // selected – the set before is let go of
  const from = await spot(85, 100);
  const across = await spot(95, 106);
  await page.waitForTimeout(400);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(across.x, across.y, { steps: 8 });
  await expect(table).toHaveAttribute('data-drawing-marquee', /.+/);
  await expect
    .poll(async () => JSON.parse((await table.getAttribute('data-drawing-marquee-hits')) ?? '[]'))
    .toHaveLength(1);
  // (while the finger is down nothing is selected anew)
  expect(await selectedBox(page)).toEqual(AB);
  await page.mouse.up();
  await expect.poll(() => selectedBox(page)).toEqual(C);
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  await expect(redo).toBeEnabled();
  expect(await parts(page)).toEqual([A, B, C]);
  await closeDrawers(page);
  // The control that gives "no step" its meaning: a part that really is moved IS a step, and takes the redo away (the
  // third plate is small, so a press inside its frame – clear of its handles – takes hold of it); one step back
  await expect.poll(() => selectedBox(page)).toEqual(C);
  const inside = await spot(72, 105);
  await page.waitForTimeout(400);
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.down();
  await page.mouse.move(inside.x + 40, inside.y, { steps: 6 });
  await page.mouse.up();
  await expect(redo).toBeDisabled();
  await label(cam, 'Rückgängig').click();
  expect(await parts(page)).toEqual([A, B, C]);

  // The boxes of the list make a set too: a finger on one of its parts keeps it, a tap beside everything lets go
  await selectNoParts(page);
  await tick(page, 2);
  await tick(page, 3);
  await expect.poll(() => saidAway(page)).toContain('2 Teile');
  await expect.poll(() => selectedBox(page)).toEqual([60, 40, 130, 110]);
  await tap(100, 55);
  await expect.poll(() => selectedBox(page)).toEqual([60, 40, 130, 110]);
  await tap(20, 85);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
});

test('the steps of arranging go through undo, redo and the keys like any other', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const undo = label(cam, 'Rückgängig');
  const redo = label(cam, 'Wiederholen');
  let arrange = await arrangeCard(page);
  await label(arrange, 'Alles auswählen').click();
  await label(arrange, 'Linksbündig ausrichten').click();
  // Ctrl+A still selects everything, Ctrl+Z and Ctrl+Shift+Z go through the steps
  await (await arrangeCard(page)).getByTestId('cam-selected').click();
  await page.keyboard.press('Control+z');
  expect(await part(page, 2)).toEqual(B);
  await expect(redo).toBeEnabled();
  await page.keyboard.press('Control+Shift+z');
  expect(await part(page, 2)).toEqual([0, 40, 30, 70]);
  // the step back brings the selection of that moment with it: the second part alone, where it was
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual(B);
  arrange = await arrangeCard(page);
  await arrange.getByTestId('cam-selected').click();
  await page.keyboard.press('Control+a');
  await expect.poll(() => said(page)).toContain('3 Teile');
});

test('a double tap fits the view and takes the first tap back – also with Shift held, and on the line of a selected part', async ({
  page,
}) => {
  await openDrawing(page);
  await selectNoParts(page);
  await tick(page, 2);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await closeDrawers(page);
  const fitted = await restingTable(page);
  const doubleTap = async (work: { x: number; y: number }, keys: string[] = []) => {
    const at = await tableSpot(page, work);
    expect(await onStage(page, at)).toBe(true);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.dblclick(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  // Two quick taps inside the first plate: it is not selected (the first tap would have, the second takes it back),
  // and the view comes closer
  await doubleTap({ x: 20, y: 10 });
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(fitted.scale * 1.2);
  await restingTable(page);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  expect(await saidAway(page)).not.toContain('2 Teile');

  // Two quick taps with Shift held, where the first would have taken the plate INTO the set (the old "Mehrfachauswahl
  // too"): it is not in the set, and the view goes back to the whole picture
  await page.waitForTimeout(400);
  await doubleTap({ x: 20, y: 10 }, ['Shift']);
  await expect.poll(async () => (await tableGeometry(page)).scale).toBeCloseTo(fitted.scale, 1);
  await restingTable(page);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  expect(await saidAway(page)).not.toContain('2 Teile');

  // On the line of a plate that IS selected a press takes hold of it: lifted on the spot it is a tap, and two of them are
  // a double tap there too – the view comes closer, nothing has moved and the set is still the one selected (B's left
  // edge, with A selected beside it: the middle of a side is the handle of a part that is selected alone)
  await tick(page, 1);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await closeDrawers(page);
  await page.waitForTimeout(400);
  await doubleTap({ x: 100, y: 55 });
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(fitted.scale * 1.2);
  await restingTable(page);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  expect(await saidAway(page)).toContain('2 Teile');
  // (and the second tap was no part of a step of undo: nothing was changed in the drawing)
  expect(await parts(page)).toEqual([A, B, C]);
});

test('the header counts what the buttons count: the parts, and the contours where a group has several', async ({
  page,
}) => {
  await openDrawing(page);
  await selectNoParts(page);
  await tick(page, 1);
  await tick(page, 2);
  await expect.poll(() => said(page)).toContain('2 Teile');
  let arrange = await arrangeCard(page);
  await label(arrange, 'Gruppieren').click();
  await expect.poll(() => said(page)).toContain('Gruppe aus 2 Konturen');
  // The group and the third plate: two things made of three contours – the hint of the align panel says two too
  arrange = await arrangeCard(page);
  await label(arrange, 'Alles auswählen').click();
  await expect.poll(() => said(page)).toContain('2 Teile, 3 Konturen');
  await expect(arrange.getByTestId('cam-align')).toContainText('(2 Teile)');
  // Taken apart: three things, three contours
  await label(arrange, 'Auswahl umkehren').click();
  await expect(arrange.getByTestId('cam-selected')).toHaveCount(0);
  await label(arrange, 'Alles auswählen').click();
  await label(arrange, 'Gruppierung aufheben').click();
  await expect.poll(() => said(page)).toContain('3 Teile');
  expect(await said(page)).not.toContain('Konturen');
});

/**
 * The box of a row is tapped where it is, tap after tap: what the selection makes of the picture and of the bar must not take the
 * row from under the finger, nor change a row's height. Measured at the place the row stands on the screen, before and after
 * – in the PARTS window, which holds nothing but the list (the rows are lean: name, eye, colour, summary).
 */
async function rowsStayUnderTheFinger(page: Page, cam: Locator) {
  await selectNoParts(page);
  await openParts(page);
  const heights = () =>
    cam
      .getByTestId('cam-contours')
      .getByRole('listitem')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  const still = await heights();
  const tap = async (n: number, checked: boolean) => {
    const pick = cam.getByTestId('cam-pick').nth(n - 1);
    const before = (await pick.boundingBox())!;
    await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
    await expect(tickBox(cam, n)).toBeChecked({ checked });
    // the selection and what hangs on it are drawn
    await page.waitForTimeout(150);
    const after = (await pick.boundingBox())!;
    expect(
      Math.abs(after.y - before.y),
      `row ${n} ${checked ? 'ticked' : 'unticked'}`,
    ).toBeLessThan(1.5);
    for (const [i, h] of (await heights()).entries()) {
      expect(Math.abs(h - still[i]!), `row ${i + 1} keeps its height`).toBeLessThan(0.5);
    }
  };
  // nothing → one part → two → three
  await tap(1, true);
  await tap(2, true);
  await tap(3, true);
  // and back: three → two → one → the tap on the last lets go of everything
  await tap(3, false);
  await tap(2, false);
  await tap(1, false);
  await expect.poll(() => said(page)).toBe('');
}

/**
 * Rows ticked one after the other at places worked out BEFORE the first tick: nothing a tick does may move any other row
 * against its neighbours, or the next tap lands on the wrong one. A mouse click at a point is what a finger does (a locator
 * would look the box up again and scroll to it, and so never show a row that moved).
 */
async function ticksAtFixedPlaces(page: Page, cam: Locator) {
  await selectNoParts(page);
  await openParts(page);
  const place = async (n: number) => {
    const box = (await cam.getByTestId('cam-pick').nth(n).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const spots = [await place(0), await place(1), await place(2)];
  const view = page.viewportSize()!;
  // the three rows are on the screen at once, as a hand sees them: the lean rows of the window need no scrolling
  expect(
    spots.every((spot) => spot.y < view.height - 24),
    `the three rows on the screen at once ${JSON.stringify(spots)}`,
  ).toBe(true);
  // How far each row lies from the first one
  const gaps = async () => {
    const first = (await place(0)).y;
    return [(await place(1)).y - first, (await place(2)).y - first];
  };
  const before = await gaps();
  expect(before[0]!, 'the rows lie one below the other').toBeGreaterThan(40);
  for (const n of [1, 2, 3]) {
    await page.mouse.click(spots[n - 1]!.x, spots[n - 1]!.y);
    for (const m of [1, 2, 3]) {
      await expect(tickBox(cam, m), `tick ${n}: row ${m}`).toBeChecked({ checked: m <= n });
    }
    // the selection and what hangs on it are drawn
    await page.waitForTimeout(150);
    const now = await gaps();
    for (const m of [0, 1]) {
      expect(
        Math.abs(now[m]! - before[m]!),
        `tick ${n}: row ${m + 2} stays below row 1`,
      ).toBeLessThan(1.5);
    }
    // …and the place of the rows on the screen is the one worked out before
    for (const m of [0, 1, 2]) {
      expect(
        Math.abs((await place(m)).y - spots[m]!.y),
        `tick ${n}: row ${m + 1} stays where it was`,
      ).toBeLessThan(1.5);
    }
  }
}

test('the box of a row stays where the finger put it while the selection grows and shrinks', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  await rowsStayUnderTheFinger(page, cam);
});

test('the boxes of three rows ticked one after the other at places worked out before the first tick', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  await ticksAtFixedPlaces(page, cam);
});

/**
 * The controls inside a row of the parts window – the box that takes the part into the selection, its name, the eye – stood 4 px
 * apart (the review of Stage 3.2 measured it at every width; `camchrome.spec` measures the column, the bar, the strip and the
 * cluster, not the rows of a window). The chrome's rule is 8 px between controls and 44 px for each of them. A hidden part's row
 * and a row with a place in the order carry more between the controls (the word "ausgeblendet", the badge): the gap between
 * neighbours is never smaller then.
 */
test('the controls of a row of the parts window – the box, the name, the eye – are targets and stand 8 px apart, in every state of a row', async ({
  page,
}) => {
  await openDrawing(page);
  // the states that put something between the controls: a hidden part ("ausgeblendet"), a selected one, one with a place of its own
  const list = await openParts(page);
  await list.getByRole('listitem').nth(1).getByTestId('cam-eye').click();
  const rows = list.getByRole('listitem');
  await expect(rows).toHaveCount(3);
  for (let n = 0; n < 3; n++) {
    const found = await rows.nth(n).evaluate((row) => {
      const box = (el: Element | null) => {
        const r = el!.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      const head = row.querySelector('.cam-head')!;
      return {
        pick: box(head.querySelector('[data-testid="cam-pick"]')),
        name: box(head.querySelector('.cam-name')),
        eye: box(head.querySelector('[data-testid="cam-eye"]')),
        state: head.querySelector('.cam-state') !== null,
      };
    });
    const where = `row ${n + 1}: ${JSON.stringify(found)}`;
    for (const c of [found.pick, found.name, found.eye]) {
      expect(c.h, where).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(c.w, where).toBeGreaterThanOrEqual(TARGET_MIN);
    }
    expect(
      found.name.x - (found.pick.x + found.pick.w),
      `${where}: box → name`,
    ).toBeGreaterThanOrEqual(7.5);
    expect(
      found.eye.x - (found.name.x + found.name.w),
      `${where}: name → eye`,
    ).toBeGreaterThanOrEqual(7.5);
    // (row 2 is the hidden one: its word stands between the name and the eye and keeps the gaps)
    expect(found.state, where).toBe(n === 1);
  }
});
