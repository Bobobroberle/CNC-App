import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camRoot,
  drawShape,
  onStage,
  openApp,
  rested,
  restingTable,
  tableGeometry,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * Several parts at once, aligned, spread evenly and grouped – as in a drawing program. There is no switch for taking
 * several: a tap selects a part, Shift or Ctrl + tap takes it in or out, a press on a SELECTED part carries everything
 * that is selected, and a press on anything else draws a frame (`lib/camPress.ts`, DESIGN.md §5); the boxes of the list's
 * rows, "Alles auswählen" and "Auswahl umkehren" are the touch screen's way to a set. What a press takes in detail is
 * `e2e/select.spec.ts`; here it is what the arranging needs of it, and the rows of the list that must stay under the finger.
 * Three plates, each its own thing, by hand (x from, y from, x to, y to):
 *   1: 0 0 40 20      2: 100 40 130 70      3: 60 100 110 110
 * together 0 0 130 110. The table shows the box of what is selected in `data-drawing-selected`.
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
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '50',
    'Höhe (mm)': '10',
    'X links (mm)': '60',
    'Y unten (mm)': '100',
  });
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  await expect.poll(() => selectedBox(page)).toEqual(C);
  return cam;
}

/** The box of the part in row `n`, taken by selecting it alone (the drawing is not changed by looking) */
async function part(page: Page, n: number) {
  await camRoot(page)
    .getByRole('button', { name: new RegExp(`^${n}\\. `) })
    .click();
  // the picture shows the new selection a moment after the tap
  return rested(page, () => selectedBox(page));
}
const parts = async (page: Page) => [await part(page, 1), await part(page, 2), await part(page, 3)];

/** Row checkboxes take parts in and out of the selection */
const tick = (cam: Locator, n: number) =>
  cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` });
const label = (cam: Locator, name: string) => cam.getByRole('button', { name, exact: true });

test('picks parts with the boxes of the list, aligns and spreads them – each button one step', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const arrange = cam.getByTestId('cam-arrange');
  const undo = label(cam, 'Rückgängig');

  // Nothing selected: the way to everything, and the sentence that says how several parts are taken on the table –
  // no switch for it any more (the chips "Mehrfachauswahl" and "Rahmen aufziehen" are gone, "Messen" is the one left)
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(arrange.getByRole('button', { name: 'Alles auswählen', exact: true })).toBeVisible();
  await expect(arrange.getByTestId('cam-frame-hint')).toBeVisible();
  await expect(arrange.getByRole('checkbox', { name: 'Mehrfachauswahl' })).toHaveCount(0);
  await expect(arrange.getByRole('checkbox', { name: 'Rahmen aufziehen' })).toHaveCount(0);
  await expect(arrange.getByRole('checkbox', { name: 'Messen', exact: true })).toHaveCount(1);

  // The box of every row is a target for a finger, and takes its part in or out
  const target = (await cam.getByTestId('cam-pick').first().boundingBox())!;
  expect(target.width).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(target.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await tick(cam, 1).click();
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tick(cam, 2).click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 70]);
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
  await tick(cam, 3).click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  await tick(cam, 2).click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 110, 110]);
  await tick(cam, 2).click();
  await expect(tick(cam, 1)).toBeChecked();
  await expect(tick(cam, 2)).toBeChecked();
  await expect(tick(cam, 3)).toBeChecked();

  // Aligning shows with two or more, spreading is there, and works with three
  const align = cam.getByTestId('cam-align');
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
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Left edges: all on 0; the selection is as it was before the step
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(align, 'Linksbündig ausrichten').click();
  expect(await parts(page)).toEqual([
    [0, 0, 40, 20],
    [0, 40, 30, 70],
    [0, 100, 50, 110],
  ]);
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Equal gaps along x: the outer plates stay, the middle one (60…110) goes to 45: 5 mm either side
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(align, 'Waagerecht verteilen: gleiche Abstände').click();
  expect(await parts(page)).toEqual([A, B, [45, 100, 95, 110]]);
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Equal middles along x: the middle plate's middle halfway between 20 and 115
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(align, 'Waagerecht verteilen: gleiche Mitten').click();
  expect(await parts(page)).toEqual([A, B, [42.5, 100, 92.5, 110]]);
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await undo.click();

  // And along y: the heights 20 + 30 + 10 in 110 leave gaps of 25 – the middle one (plate 2) goes up 5
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(align, 'Senkrecht verteilen: gleiche Abstände').click();
  expect(await parts(page)).toEqual([A, [100, 45, 130, 75], C]);
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await undo.click();
  expect(await parts(page)).toEqual([A, B, C]);

  // Two parts: aligned, but nothing to spread – the button says why
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await tick(cam, 1).click();
  await tick(cam, 3).click();
  const spread = label(align, 'Waagerecht verteilen: gleiche Abstände');
  await expect(spread).toBeDisabled();
  await expect(spread).toHaveAttribute(
    'data-reason',
    'Zum Verteilen mindestens drei Teile oder Gruppen auswählen – eine Gruppe zählt als eines.',
  );
  await label(align, 'Oben ausrichten').click();
  expect(await part(page, 1)).toEqual([0, 90, 40, 110]);
  expect(await part(page, 2)).toEqual(B);
  expect(await part(page, 3)).toEqual(C);
});

test('inverts and selects everything, groups and takes apart – a group is one thing to move and align', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const arrange = cam.getByTestId('cam-arrange');
  const undo = label(cam, 'Rückgängig');
  const all = () => arrange.getByRole('button', { name: 'Alles auswählen', exact: true });

  // The second part alone: nothing to group it with and nothing to take apart – the buttons are not there
  await part(page, 2);
  await expect(label(arrange, 'Gruppieren')).toHaveCount(0);
  await expect(label(arrange, 'Gruppierung aufheben')).toHaveCount(0);
  // Inverted: the other two
  await arrange.getByRole('button', { name: 'Auswahl umkehren', exact: true }).click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 110, 110]);
  await expect(tick(cam, 2)).not.toBeChecked();
  await expect(tick(cam, 1)).toBeChecked();
  await all().click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');

  // Group them: one thing – picked, moved and aligned together, so there is nothing to align any more
  await label(arrange, 'Gruppieren').click();
  await expect(cam.getByTestId('cam-align')).toHaveCount(0);
  await expect(label(arrange, 'Gruppieren')).toBeDisabled();
  // the group is what is selected; let go of it, and a tap on a part of it takes all of it
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await part(page, 1);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  for (const n of [1, 2, 3]) await expect(tick(cam, n)).toBeChecked();
  // one thing made of three contours: said so, not as "3 Teile" next to a Gruppieren that needs two
  await expect(arrange.getByTestId('cam-selected')).toContainText('Gruppe aus 3 Konturen');
  await arrange.getByLabel('X links (mm)').fill('50');
  await expect.poll(() => selectedBox(page)).toEqual([50, 0, 180, 110]);
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);

  // Taking it apart: three things again, all selected – and aligned as three
  await label(arrange, 'Gruppierung aufheben').click();
  await expect(cam.getByTestId('cam-align')).toBeVisible();
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');
  await expect(label(arrange, 'Gruppierung aufheben')).toBeDisabled();
  expect(await part(page, 1)).toEqual(A);
  await expect(tick(cam, 2)).not.toBeChecked();
  expect(await part(page, 3)).toEqual(C);

  // One step of undo each: the group is back (and selected, as it was), and then the three things again
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 130, 110]);
  await expect(tick(cam, 3)).toBeChecked();
  await undo.click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');
  expect(await part(page, 1)).toEqual(A);
  await expect(tick(cam, 3)).not.toBeChecked();
});

test('on the table: a tap selects a part, Shift or Ctrl takes parts in or out, a press on a part of the set carries the set – there is no switch', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const arrange = cam.getByTestId('cam-arrange');
  const table = page.getByTestId('table-view');
  await restingTable(page);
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

  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(arrange.getByTestId('cam-frame-hint')).toBeVisible();

  // A plain tap inside a plate selects it – alone: the one before is let go of
  await tap(20, 10);
  await expect.poll(() => selectedBox(page)).toEqual(A);
  await tap(115, 55);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await expect(tick(cam, 1)).not.toBeChecked();
  await expect(tick(cam, 2)).toBeChecked();
  // Shift takes a part in – inside it, one after the other – and the same Shift tap on it takes it out again
  await tap(20, 10, ['Shift']);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
  await expect(tick(cam, 1)).toBeChecked();
  await expect(tick(cam, 2)).toBeChecked();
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
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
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
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await tick(cam, 2).click();
  await tick(cam, 3).click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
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
  const arrange = cam.getByTestId('cam-arrange');
  const undo = label(cam, 'Rückgängig');
  const redo = label(cam, 'Wiederholen');
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(cam, 'Linksbündig ausrichten').click();
  // Ctrl+A still selects everything, Ctrl+Z and Ctrl+Shift+Z go through the steps
  await page.getByTestId('cam-selected').click();
  await page.keyboard.press('Control+z');
  expect(await part(page, 2)).toEqual(B);
  await expect(redo).toBeEnabled();
  await page.keyboard.press('Control+Shift+z');
  expect(await part(page, 2)).toEqual([0, 40, 30, 70]);
  // the step back brings the selection of that moment with it: the second part alone, where it was
  await undo.click();
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await page.getByTestId('cam-selected').click();
  await page.keyboard.press('Control+a');
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');
});

test('a double tap fits the view and takes the first tap back – also with Shift held, and on the line of a selected part', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const arrange = cam.getByTestId('cam-arrange');
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await tick(cam, 2).click();
  await expect.poll(() => selectedBox(page)).toEqual(B);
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
  await expect(arrange.getByTestId('cam-selected')).not.toContainText('2 Teile');

  // Two quick taps with Shift held, where the first would have taken the plate INTO the set (the old "Mehrfachauswahl
  // too"): it is not in the set, and the view goes back to the whole picture
  await page.waitForTimeout(400);
  await doubleTap({ x: 20, y: 10 }, ['Shift']);
  await expect.poll(async () => (await tableGeometry(page)).scale).toBeCloseTo(fitted.scale, 1);
  await restingTable(page);
  await expect.poll(() => selectedBox(page)).toEqual(B);
  await expect(arrange.getByTestId('cam-selected')).not.toContainText('2 Teile');

  // On the line of a plate that IS selected a press takes hold of it: lifted on the spot it is a tap, and two of them are
  // a double tap there too – the view comes closer, nothing has moved and the set is still the one selected (B's left
  // edge, with A selected beside it: the middle of a side is the handle of a part that is selected alone)
  await tick(cam, 1).click();
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await page.waitForTimeout(400);
  await doubleTap({ x: 100, y: 55 });
  await expect
    .poll(async () => (await tableGeometry(page)).scale)
    .toBeGreaterThan(fitted.scale * 1.2);
  await restingTable(page);
  await expect.poll(() => selectedBox(page)).toEqual(AB);
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
  // (and the second tap was no part of a step of undo: nothing was changed in the drawing)
  expect(await parts(page)).toEqual([A, B, C]);
});

test('the header counts what the buttons count: the parts, and the contours where a group has several', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  const arrange = cam.getByTestId('cam-arrange');
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await tick(cam, 1).click();
  await tick(cam, 2).click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
  await label(arrange, 'Gruppieren').click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('Gruppe aus 2 Konturen');
  // The group and the third plate: two things made of three contours – the hint of the align panel says two too
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile, 3 Konturen');
  await expect(cam.getByTestId('cam-align')).toContainText('(2 Teile)');
  // Taken apart: three things, three contours
  await arrange.getByRole('button', { name: 'Auswahl umkehren', exact: true }).click();
  await expect(arrange.getByTestId('cam-selected')).toHaveCount(0);
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await label(arrange, 'Gruppierung aufheben').click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('3 Teile');
  await expect(arrange.getByTestId('cam-selected')).not.toContainText('Konturen');
});

/**
 * The box of a row is tapped where it is, tap after tap: what the selection makes of the cards above the list
 * (the small card of "nothing selected" becomes the whole one, the align panel comes and goes) must not take
 * the row from under the finger. Measured at the place the row stands on the screen, before and after.
 */
async function rowsStayUnderTheFinger(page: Page, cam: Locator) {
  const arrange = cam.getByTestId('cam-arrange');
  await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  // The box of row `n` in the middle of the panel (its own scroll only – a locator's click would scroll once more
  // by itself, after the place was measured) and where it stands there
  const box = async (n: number) => {
    const pick = cam.getByTestId('cam-pick').nth(n - 1);
    await pick.evaluate((el) => {
      const body = el.closest<HTMLElement>('.panel-body')!;
      const at = el.getBoundingClientRect();
      const room = body.getBoundingClientRect();
      body.scrollTop += at.top - room.top - (room.height - at.height) / 2;
    });
    await page.waitForTimeout(50);
    return (await pick.boundingBox())!;
  };
  const tap = async (n: number, checked: boolean) => {
    const before = await box(n);
    await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
    await expect(tick(cam, n)).toBeChecked({ checked });
    // the selection and what hangs on it are drawn; the scroll that holds the row is made with it
    await page.waitForTimeout(150);
    const after = (await cam
      .getByTestId('cam-pick')
      .nth(n - 1)
      .boundingBox())!;
    expect(
      Math.abs(after.y - before.y),
      `row ${n} ${checked ? 'ticked' : 'unticked'}`,
    ).toBeLessThan(1.5);
  };
  // nothing → one part (the card of the selection appears), → two (the align panel appears), → three
  await tap(1, true);
  await tap(2, true);
  await expect(cam.getByTestId('cam-align')).toBeVisible();
  await tap(3, true);
  // and back: three → two → one (the panel goes) → the tap on the last lets go of everything
  await tap(3, false);
  await tap(2, false);
  await expect(cam.getByTestId('cam-align')).toHaveCount(0);
  await tap(1, false);
  await expect(arrange.getByRole('button', { name: 'Alles auswählen', exact: true })).toBeVisible();
}

/**
 * Rows ticked one after the other at places worked out BEFORE the first tick: nothing a tick does – the cards
 * above the list that grow, a part's panel of tabs, the row's own look – may move any other row against its
 * neighbours, or the next tap lands on the wrong one. A mouse click at a point is what a finger does (a locator
 * would look the box up again and scroll to it, and so never show a row that moved). Where the three rows are not
 * on the screen at once (the machine's small screen) the rows are tapped by locator – the panel scrolls to each –
 * and what is held is the distances between them, which are what a pre-computed place stands on.
 */
async function ticksAtFixedPlaces(page: Page, cam: Locator, onScreen: boolean) {
  const arrange = cam.getByTestId('cam-arrange');
  // (nothing selected is the state to start from; the small card of it has no such button)
  if ((await arrange.getByRole('button', { name: 'Auswahl aufheben' }).count()) > 0) {
    await arrange.getByRole('button', { name: 'Auswahl aufheben' }).click();
  }
  await expect(arrange.getByRole('button', { name: 'Alles auswählen', exact: true })).toBeVisible();
  // The rows are on the screen at once, as a hand sees them – the first below the sticky head of the workspace –
  // and then not scrolled by the test again (the panel's own scroll only: scrollIntoView would take the page along)
  await cam
    .getByTestId('cam-pick')
    .first()
    .evaluate((el) => {
      const body = el.closest<HTMLElement>('.panel-body')!;
      const head = body.querySelector('.workspace-head')?.getBoundingClientRect().height ?? 0;
      body.scrollTop +=
        el.getBoundingClientRect().top - body.getBoundingClientRect().top - head - 8;
    });
  await page.waitForTimeout(150);
  const place = async (n: number) => {
    const box = (await cam.getByTestId('cam-pick').nth(n).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const spots = [await place(0), await place(1), await place(2)];
  const view = page.viewportSize()!;
  const fits = spots.every((spot) => spot.y < view.height - 24);
  if (onScreen)
    expect(fits, `the three rows on the screen at once ${JSON.stringify(spots)}`).toBe(true);
  // How far each row lies from the first one (scroll cannot change that)
  const gaps = async () => {
    const first = (await place(0)).y;
    return [(await place(1)).y - first, (await place(2)).y - first];
  };
  const before = await gaps();
  expect(before[0]!, 'the rows lie one below the other').toBeGreaterThan(40);
  for (const n of [1, 2, 3]) {
    if (fits) await page.mouse.click(spots[n - 1]!.x, spots[n - 1]!.y);
    else await tick(cam, n).click();
    for (const m of [1, 2, 3]) {
      await expect(tick(cam, m), `tick ${n}: row ${m}`).toBeChecked({ checked: m <= n });
    }
    // the selection and what hangs on it are drawn; the scroll that holds the ticked row is made with it
    await page.waitForTimeout(150);
    const now = await gaps();
    for (const m of [0, 1]) {
      expect(
        Math.abs(now[m]! - before[m]!),
        `tick ${n}: row ${m + 2} stays below row 1`,
      ).toBeLessThan(1.5);
    }
    // …and the place of the rows on the screen is the one worked out before (the panel holds the ticked row)
    if (fits) {
      for (const m of [0, 1, 2]) {
        expect(
          Math.abs((await place(m)).y - spots[m]!.y),
          `tick ${n}: row ${m + 1} stays where it was`,
        ).toBeLessThan(1.5);
      }
    }
  }
}

test('the box of a row stays where the finger put it while the cards above it grow and shrink', async ({
  page,
}) => {
  const cam = await openDrawing(page);
  await rowsStayUnderTheFinger(page, cam);
});

test('the boxes of three rows ticked one after the other at places worked out before the first tick', async ({
  page,
}) => {
  // tall enough for the three rows to be on the screen at once
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1100 });
  const cam = await openDrawing(page);
  await ticksAtFixedPlaces(page, cam, true);
});

test('the same on the machine screen (800 × 600), in the sheet at its largest', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 });
  const cam = await openDrawing(page);
  await page.locator('[data-slot="sheet-larger"]').click();
  await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'full');
  await rowsStayUnderTheFinger(page, cam);
  // (the rows are taller than a third of this screen: the distances between them are what is held)
  await ticksAtFixedPlaces(page, cam, false);
});
