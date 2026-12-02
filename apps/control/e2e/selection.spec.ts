import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  closeDrawers,
  drawShape,
  field,
  frameSentence,
  groupRows,
  onStage,
  openApp,
  openCam,
  openContoursSingly,
  openParts,
  openProperties,
  partKind,
  partRow,
  programAsFound,
  rested,
  restingTable,
  seedTools,
  selectAllParts,
  selectionCaption,
  setEye,
  tableSpot,
  TARGET_MIN,
  unfoldGroups,
} from './helpers';

/**
 * Stage 3.3 of the drawing workspace: what several parts selected together are – ONE card "Auswahl" in the tab "Teil" of the properties
 * window (side, holding tabs, way round, relief, cutter: one control each, one action, one step of undo, "verschieden" where the parts
 * differ), the raster as ONE rigid group with ONE row in the parts window (its chevron unfolds the pieces, its eye hides all of them in one
 * step, its × removes the group), and the order of the cuts as a block for a group (the fold "Reihenfolge": "Gruppe früher / später fräsen",
 * "Schnitt a–b von m"). The cutting values are read from the program the workspace saves, never from the store (a spec has no door to it).
 *
 * How a spec reaches what it needs: `groupRows`, `unfoldGroups`, `partRow` (the row of part n, a group's unfolded for it), `openContoursSingly`
 * (the fold "Konturen einzeln" with today's block of each contour of ONE group of 2…24) – `e2e/cam.ts`. A tap on a part's name inside a group takes
 * the WHOLE group; "Gruppierung aufheben" is the way to one piece.
 */

/** Where the controls of a piece are: what takes a touch (a switch is its row, a select its box) and is on the screen */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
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
const controlsOf = (piece: Locator): Promise<Box[]> =>
  piece.evaluateAll((roots) => {
    const out: Box[] = [];
    for (const el of roots.flatMap((root) => [
      ...root.querySelectorAll<HTMLElement>(
        'button, select, input:not([type="checkbox"]):not([type="file"]), [role="checkbox"]',
      ),
    ])) {
      if (el.closest('[aria-hidden="true"], [hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // (a switch beside a button of its row – "Haltestege" and "Stege einstellen" – has a hit area of its own, measured by e2e/tabs.spec)
      if (el.getAttribute('role') === 'checkbox' && !el.closest('label.prop-row')) continue;
      // a select or an input is wrapped in a box with its border: the wrapper is the target; a switch's target is its row (the label)
      const shell = el.closest<HTMLElement>(
        '[data-slot="select-control"], [data-slot="input-control"], label.prop-row',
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
    // (one target is one control: a switch's role box and the row around it are the same)
    const seen = new Set<string>();
    return out.filter((c) => {
      const key = `${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.width)},${Math.round(c.height)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

/** Every control of the piece is a target and stands 8 px from the next */
async function expectTargets(what: string, piece: Locator) {
  const list = await controlsOf(piece);
  expect(list.length, `${what} has controls`).toBeGreaterThan(1);
  for (const c of list) {
    expect(
      c.height,
      `${what}: ${c.name} is a target high (${JSON.stringify(c)})`,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      expect(
        apart(list[i]!, list[j]!),
        `${what}: ${list[i]!.name} and ${list[j]!.name} are 8 px apart (${JSON.stringify([list[i], list[j]])})`,
      ).toBeGreaterThanOrEqual(7.5);
    }
  }
  // what was measured, for the notes of the stage (the annotations of the report)
  const gaps = list.flatMap((a, i) => list.slice(i + 1).map((b) => apart(a, b)));
  test.info().annotations.push({
    type: 'measured',
    description: `${what}: ${list.length} controls, smallest ${Math.min(...list.map((c) => c.height)).toFixed(1)} px high, closest pair ${Math.min(...gaps).toFixed(1)} px apart`,
  });
  return list;
}

/** `columns × rows` copies of the part that is selected (the fold "Raster" of the properties window): ONE group, nothing selected afterwards */
async function makeRaster(page: Page, columns: number, rows: number) {
  const arrange = (await openProperties(page, 'part')).getByTestId('cam-arrange');
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill(String(columns));
  await arrange.getByLabel('Reihen').fill(String(rows));
  await arrange.getByRole('button', { name: 'Anwenden' }).click();
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'none');
}

/** The name of a group's row – its own, not the names of the parts inside it once it is unfolded */
const nameOf = (row: Locator) => row.locator(':scope > .cam-head > .cam-name');

/** Takes the group of row `i` of the parts window by a tap on its name – the whole raster is selected; the parts window stays open */
async function pickGroup(page: Page, i = 0) {
  await openParts(page);
  await nameOf(groupRows(page).nth(i)).click();
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'parts');
}

/** The card "Auswahl" of the properties window (opened on its tab "Teil") */
const cardOf = async (page: Page) =>
  (await openProperties(page, 'part')).getByTestId('cam-selection-options');

/** The numbers after one letter in the lines of a program: "X" → every X word's value */
const words = (text: string, letter: string) =>
  [...text.matchAll(new RegExp(`${letter}(-?\\d+(?:\\.\\d+)?)`, 'g'))].map((m) => Number(m[1]));

/** The program cut in its blocks of one cutter each: `T3 M6` starts the block of T3; what stands before the first is the first block's header */
function blocks(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  let name = 'T?';
  for (const line of text.split('\n')) {
    const m = /^T(\d+) M6$/.exec(line.trim());
    if (m) name = `T${m[1]}`;
    out[name] = (out[name] ?? '') + line + '\n';
  }
  return out;
}

const undo = (page: Page) => camRoot(page).getByRole('button', { name: 'Rückgängig', exact: true });

/* ================================================================================================================================ */
/* the card                                                                                                                          */
/* ================================================================================================================================ */

test('a raster of three holes selected: ONE card "Auswahl", no card per contour – a cutter chosen once is every part’s, in one step of undo', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await openCam(page);
  // a plate that stays on the drawing's cutter (T1), so that the blocks of the program say which cutter cuts what
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  await pickGroup(page);
  const win = await openProperties(page, 'part');
  const card = win.getByTestId('cam-selection-options');

  // ONE card for the three parts, named by what is selected; the contours' own blocks are in the fold, which is closed – no block is mounted
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-count', '3');
  await expect(card).toHaveAttribute('aria-label', 'Auswahl: Gruppe aus 3 Konturen');
  const fold = win.getByTestId('cam-parts-singly');
  await expect(fold.getByRole('button', { name: 'Konturen einzeln', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(win.getByTestId('cam-part-options')).toHaveCount(0);
  await expect(win.getByTestId('cam-part-options-of')).toHaveCount(0);
  await expect(card.getByTestId('cam-selection-apart')).toHaveCount(0);

  // every name is said once in the workspace: the card's cutter is no second "Werkzeug der Auswahl" (that is the top bar's)
  const select = card.getByRole('combobox', { name: 'Werkzeug für die Auswahl', exact: true });
  await expect(select).toHaveCount(1);
  await expect(camRoot(page).getByLabel('Werkzeug für die Auswahl', { exact: true })).toHaveCount(
    1,
  );
  await expect(camRoot(page).getByLabel('Werkzeug der Auswahl', { exact: true })).toHaveCount(1);
  await expect(select).toHaveValue('');
  await expect(select.locator('option').first()).toHaveText(
    'Wie die Zeichnung (T1 Schaftfräser 8 mm, Ø 8,0)',
  );

  // one cutter for all three: T3 (6 mm). The program has the block of T3 for the three circles and the plate stays on T1
  const before = await programAsFound(page);
  expect(Object.keys(blocks(before))).not.toContain('T3');
  await (await cardOf(page))
    .getByRole('combobox', { name: 'Werkzeug für die Auswahl', exact: true })
    .selectOption('t3');
  const after = await programAsFound(page);
  const parts = blocks(after);
  expect(
    Object.keys(parts)
      .filter((k) => k !== 'T?')
      .sort(),
    after,
  ).toEqual(['T1', 'T3']);
  expect(after).toContain('(T3 D=6 Schaftfräser 6 mm)');
  // T3 cuts every circle (their centres: x 100, 120, 140 – each with the 6 mm cutter around the 10 mm hole: 8 mm from the middle), T1 none
  const x3 = words(parts['T3']!, 'X');
  for (const [low, high] of [
    [91.5, 108.5],
    [111.5, 128.5],
    [131.5, 148.5],
  ] as const) {
    expect(
      x3.some((x) => x >= low && x <= high),
      `T3 cuts a circle between x ${low} and ${high}`,
    ).toBe(true);
  }
  expect(
    Math.max(...words(parts['T1']!, 'X')),
    'the plate stays on the drawing’s cutter',
  ).toBeLessThan(70);
  // the card says it
  await expect(
    (await cardOf(page)).getByRole('combobox', { name: 'Werkzeug für die Auswahl', exact: true }),
  ).toHaveValue('t3');
  // …and so does every contour's own block, in the fold
  await openContoursSingly(page);
  for (const n of [2, 3, 4]) {
    await expect(await field(page, `Werkzeug von Teil ${n}`), `part ${n}`).toHaveValue('t3');
  }
  await expect(win.getByTestId('cam-part-options-of')).toHaveCount(3);

  // ONE step of undo gives all three back: the card says "wie die Zeichnung" again and the program is the one it was
  await undo(page).click();
  await expect(
    (await cardOf(page)).getByRole('combobox', { name: 'Werkzeug für die Auswahl', exact: true }),
  ).toHaveValue('');
  expect(await programAsFound(page)).toBe(before);
});

test('the fold "Konturen einzeln": a contour’s own way round, and the card says "verschieden" – one part selected is today’s block, no card', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '30' });
  await makeRaster(page, 3, 1);
  await pickGroup(page);
  const card = await cardOf(page);
  const direction = card.getByRole('combobox', { name: 'Laufrichtung der Auswahl', exact: true });
  await expect(direction).toHaveValue('job');
  await expect(direction.locator('option[value="mixed"]')).toHaveCount(0);
  // the fold holds today's block of each of the three contours – their names as they were
  await openContoursSingly(page);
  const own = await field(page, 'Laufrichtung von Teil 2');
  await own.selectOption('climb');
  // …and the card now says that the parts differ: a closed choice of its own, selected, no value
  await expect(direction).toHaveValue('mixed');
  await expect(direction.locator('option[value="mixed"]')).toBeDisabled();
  await expect(direction.locator('option[value="mixed"]')).toHaveText('verschieden');
  // a real choice is for all three, in one step: the contours say so one by one, and one undo brings the difference back
  await direction.selectOption('conventional');
  await expect(direction).toHaveValue('conventional');
  for (const n of [1, 2, 3]) {
    await expect(await field(page, `Laufrichtung von Teil ${n}`), `part ${n}`).toHaveValue(
      'conventional',
    );
  }
  await undo(page).click();
  await expect(direction).toHaveValue('mixed');

  // one part alone – a tap on the name of a row after the group is taken apart – has today's block and no card
  // (the group is still the selection after the undo)
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  await (await openProperties(page, 'part'))
    .getByRole('button', { name: 'Gruppierung aufheben', exact: true })
    .click();
  await (await partRow(page, 2)).locator('.cam-name').click();
  const win = await openProperties(page, 'part');
  await expect(win.getByTestId('cam-selection-options')).toHaveCount(0);
  await expect(win.getByTestId('cam-parts-singly')).toHaveCount(0);
  await expect(win.getByTestId('cam-part-options-of')).toHaveCount(1);
  await expect(
    win.getByRole('combobox', { name: 'Laufrichtung von Teil 2', exact: true }),
  ).toHaveValue('climb');
});

test('two parts picked together: the card, its rows that apply to one of them only, and a part a row does not apply to is left alone – an engraving beside a plate', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  // the circle has a way round of its own (cut around: conventional), then it is engraved along its line: no tabs and no way round for it
  await (await field(page, 'Laufrichtung von Teil 2')).selectOption('conventional');
  await (await partKind(cam, 2)).selectOption('on');
  await selectAllParts(page);
  const card = await cardOf(page);
  await expect(card).toHaveAttribute('data-count', '2');
  await expect(card).toHaveAttribute('aria-label', 'Auswahl: 2 Teile');
  // two separate parts, not one group: no fold, and no sentence about taking a group apart (there is none to take apart – each of
  // them is a single part already; the sentence stands only for a selected group of several contours, which is what "Gruppierung
  // aufheben" can act on)
  await expect(card.getByTestId('cam-selection-apart')).toHaveCount(0);
  await expect(camDom(page).propsDrawer.getByTestId('cam-parts-singly')).toHaveCount(0);

  // the rows that apply to one of the two say so (the plate), and the switch is the plate's: on
  const tabs = card.getByRole('checkbox', { name: 'Haltestege der Auswahl', exact: true });
  await expect(tabs).toHaveAttribute('aria-checked', 'true');
  await expect(tabs).toHaveAttribute('aria-description', 'gilt für 1 von 2 Teilen');
  const direction = card.getByRole('combobox', { name: 'Laufrichtung der Auswahl', exact: true });
  await expect(direction).toHaveAttribute('aria-description', 'gilt für 1 von 2 Teilen');
  // (the engraving's own way round is not one of the values: the plate's is all there is – "wie der Job")
  await expect(direction).toHaveValue('job');
  // there is no "Stege einstellen" in the card: tabs by hand are one part's – a line says where
  await expect(card.getByRole('button', { name: /Stege/ })).toHaveCount(0);
  await expect(card.getByTestId('cam-selection-tabs-note')).toContainText('ein Teil wählen');

  // the plate's way round, for the selection: the plate only – the engraving beside it keeps what it had; one undo gives it back
  await direction.selectOption('climb');
  await expect(direction).toHaveValue('climb');
  await (await partRow(page, 1)).locator('.cam-name').click();
  await expect(await field(page, 'Laufrichtung von Teil 1')).toHaveValue('climb');
  // the circle cut around again: its own way round is the one it had – the card did not write to it
  await (await partKind(cam, 2)).selectOption('outside');
  await expect(await field(page, 'Laufrichtung von Teil 2')).toHaveValue('conventional');
  // the tabs: the plate has them, the circle (cut around again) has none – the switch says "verschieden" (the third state); a tap switches
  // both on and opens no panel, the next switches both off
  await selectAllParts(page);
  const same = (await cardOf(page)).getByRole('checkbox', {
    name: 'Haltestege der Auswahl',
    exact: true,
  });
  await expect(same).toHaveAttribute('aria-checked', 'mixed');
  await same.click();
  await expect(same).toHaveAttribute('aria-checked', 'true');
  await expect(camDom(page).propsDrawer.getByTestId('cam-tabs')).toHaveCount(0);
  await same.click();
  await expect(same).toHaveAttribute('aria-checked', 'false');
  // each part says so in the box of its own block
  for (const n of [1, 2]) {
    await (await partRow(page, n)).locator('.cam-name').click();
    await expect(
      (await openProperties(page, 'part')).getByRole('checkbox', {
        name: 'Haltestege',
        exact: true,
      }),
      `part ${n}`,
    ).toHaveAttribute('aria-checked', 'false');
  }
  // undo: the two taps of the one switch are one step – "verschieden" again, and the selection with it (the step brings back the one that
  // stood when it began) – then the kind of the circle, then the way round of the plate: "wie der Job" again
  await undo(page).click();
  await expect(
    (await cardOf(page)).getByRole('checkbox', { name: 'Haltestege der Auswahl', exact: true }),
  ).toHaveAttribute('aria-checked', 'mixed');
  await undo(page).click();
  await undo(page).click();
  await (await partRow(page, 1)).locator('.cam-name').click();
  await expect(await field(page, 'Laufrichtung von Teil 1')).toHaveValue('job');
});

for (const [count, folded] of [
  [24, true],
  [25, false],
] as const) {
  test(`${count} contours of one raster: ${folded ? 'the card has the fold "Konturen einzeln"' : 'the card has no fold, a sentence says "Gruppierung aufheben"'}`, async ({
    page,
  }) => {
    await openApp(page);
    await openCam(page);
    await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '10' });
    // 24 = 6 × 4, 25 = 5 × 5 (the circle is the first piece)
    if (count === 24) await makeRaster(page, 6, 4);
    else await makeRaster(page, 5, 5);
    await pickGroup(page);
    const win = await openProperties(page, 'part');
    const card = win.getByTestId('cam-selection-options');
    await expect(card).toHaveAttribute('data-count', String(count));
    await expect(card).toHaveAttribute('aria-label', `Auswahl: Gruppe aus ${count} Konturen`);
    if (folded) {
      await expect(win.getByTestId('cam-parts-singly')).toHaveCount(1);
      await expect(card.getByTestId('cam-selection-apart')).toHaveCount(0);
    } else {
      await expect(win.getByTestId('cam-parts-singly')).toHaveCount(0);
      await expect(card.getByTestId('cam-selection-apart')).toHaveText(
        'Für einzelne Konturen: Gruppierung aufheben.',
      );
    }
    // (the row of the group in the parts window is one row either way)
    await openParts(page);
    await expect(groupRows(page)).toHaveCount(1);
    await expect(groupRows(page)).toHaveAttribute('data-count', String(count));
  });
}

test('every control of the card, its fold and the block of the order is a target and 8 px from the next – at the project’s viewport and upright', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  // holes (the order block is for a group of cuts that has an order), one group of three beside a single one
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '6',
    'X Mitte (mm)': '20',
    'Y Mitte (mm)': '20',
  });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '6',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '100',
  });
  await makeRaster(page, 3, 1);
  await pickGroup(page);
  for (const size of [null, { width: 820, height: 1180 }]) {
    if (size) await page.setViewportSize(size);
    const label = size ? '820 × 1180' : 'the project’s viewport';
    const win = await openProperties(page, 'part');
    await openContoursSingly(page);
    const card = win.getByTestId('cam-selection-options');
    const list = await expectTargets(`${label}: the card, its fold and the blocks`, card);
    // a select, a switch, the trigger of the fold and the controls of the three blocks are in it
    expect(list.length).toBeGreaterThan(8);
    // the fold "Reihenfolge" and its block's buttons
    const order = win.getByTestId('cam-order');
    const head = order.getByRole('button', { name: 'Reihenfolge', exact: true });
    if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
    await expect(order.getByTestId('cam-order-group-earlier')).toBeVisible();
    const buttons = await expectTargets(
      `${label}: the buttons of the order block`,
      order.locator('.prop-buttons'),
    );
    expect(buttons.length).toBe(3);
    for (const b of buttons)
      expect(b.width, `${label}: ${b.name} is a target wide`).toBeGreaterThanOrEqual(TARGET_MIN);
    await closeDrawers(page);
  }
  void cam;
});

/* ================================================================================================================================ */
/* the raster is one group                                                                                                           */
/* ================================================================================================================================ */

test('the raster is ONE group: one row named for it, nothing selected, a tap takes the whole raster – unfolded, its parts are rows of their own', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '10' });
  await makeRaster(page, 3, 1);
  // after "Anwenden": nothing is selected, and the parts window has ONE row for the three pieces
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected', /.*/);
  const list = await openParts(page);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  const row = groupRows(page).first();
  await expect(row).toHaveAttribute('data-count', '3');
  await expect(nameOf(row)).toHaveText('1–3 · Gruppe aus 3 Konturen');
  await expect(row.getByTestId('cam-group-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(row.getByTestId('cam-group-summary')).toContainText('Außen');
  // the pieces are rows only once it is unfolded: three rows of today's kind inside the one
  await row.getByTestId('cam-group-toggle').click();
  await expect(row.getByTestId('cam-group-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(row.getByTestId('cam-group-parts').getByRole('listitem')).toHaveCount(3);
  await expect(row.getByTestId('cam-group-parts').locator('.cam-name')).toHaveText([
    /^1\. Kreis/,
    /^2\. Kreis/,
    /^3\. Kreis/,
  ]);
  // a tap on one of the parts' names takes the whole group (a group is rigid) – the bar says so
  await row.getByTestId('cam-group-parts').locator('.cam-name').nth(1).click();
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  expect(await selectionCaption(page)).toContain('Gruppe aus 3 Konturen');
  // a second tap on the group's own name lets go of it; a tap on its box takes it in again
  await openParts(page);
  await nameOf(row).click();
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'none');
  await row.getByTestId('cam-group-pick').click();
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  await expect(
    row.getByRole('checkbox', { name: /Gruppe aus 3 Konturen .* zur Auswahl/ }),
  ).toBeChecked();
});

test('the controls of the group’s row are targets and stand 8 px apart – in every state of the row; the eye hides ALL of it in one step, the × removes the group in one step', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  // a plate stays (the program must not be empty) and a raster of three circles beside it
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  const list = await openParts(page);
  const row = groupRows(page).first();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  const maxX = (text: string) => Math.max(...words(text, 'X'));
  const before = await programAsFound(page);
  expect(maxX(before), 'the circles are in the program').toBeGreaterThan(140);

  // the controls of the row: box, chevron, name, eye, the words under them and the × – a target each, and 8 px from the next, with the row
  // folded, hidden and unfolded
  const controls = async (what: string) => {
    await openParts(page);
    const found = await row.evaluate((el) => {
      const box = (name: string, sel: string) => {
        const r = el.querySelector(sel)!.getBoundingClientRect();
        return { name, x: r.x, y: r.y, width: r.width, height: r.height };
      };
      return [
        box('box', '[data-testid="cam-group-pick"]'),
        box('chevron', '[data-testid="cam-group-toggle"]'),
        box('name', '.cam-name'),
        box('eye', '[data-testid="cam-group-eye"]'),
        box('summary', '[data-testid="cam-group-summary"]'),
        box('×', '[data-testid="cam-group-remove"]'),
      ];
    });
    const where = `${what}: ${JSON.stringify(found)}`;
    for (const c of found) {
      expect(c.height, `${where}: ${c.name} is a target high`).toBeGreaterThanOrEqual(TARGET_MIN);
    }
    for (const c of found.filter((f) => ['box', 'chevron', 'name', 'eye'].includes(f.name))) {
      expect(c.width, `${where}: ${c.name} is a target wide`).toBeGreaterThanOrEqual(TARGET_MIN);
    }
    // the name keeps its room in every state of the row – the state word is in the line under the head (the name was 55 px wide with
    // "teils ausgeblendet" beside it)
    expect(
      found.find((f) => f.name === 'name')!.width,
      `${where}: the name box is at least 120 px wide`,
    ).toBeGreaterThanOrEqual(120);
    for (let i = 0; i < found.length; i++) {
      for (let j = i + 1; j < found.length; j++) {
        expect(
          apart(found[i]!, found[j]!),
          `${where}: ${found[i]!.name} and ${found[j]!.name} are 8 px apart`,
        ).toBeGreaterThanOrEqual(7.5);
      }
    }
    test.info().annotations.push({
      type: 'measured',
      description: `${what}: ${found.map((c) => `${c.name} ${c.width.toFixed(0)}×${c.height.toFixed(0)}`).join(', ')}`,
    });
    return Object.fromEntries(found.map((c) => [c.name, c]));
  };
  const folded = await controls('folded');
  // the × is as large as the × of a single row (the plate's) – the group's is no smaller
  const plate = (await (await partRow(page, 1))
    .getByRole('button', { name: 'Kontur 1 entfernen' })
    .boundingBox())!;
  await openParts(page);
  expect(folded['×']!.height).toBeGreaterThanOrEqual(plate.height - 0.5);
  expect(folded['×']!.width).toBeGreaterThanOrEqual(plate.width - 0.5);
  // the row is as tall as a row of a single part (the plate's row, no more): nothing about a group makes it taller
  const rowHeight = (await row.boundingBox())!.height;
  const plateRow = (await (await partRow(page, 1)).boundingBox())!.height;
  await openParts(page);
  expect(Math.abs(rowHeight - plateRow), 'the group row is as tall as a part’s row').toBeLessThan(
    1,
  );

  // partly hidden: ONE piece's own eye (its row is inside the unfolded group) – the state is the word under the head, which keeps its
  // controls, its name and the row's height
  await unfoldGroups(page);
  await row.getByRole('button', { name: 'Teil 3 ausblenden' }).click();
  await expect(row.getByTestId('cam-group-state')).toHaveText('teils ausgeblendet');
  await expect(row.locator(':scope > .cam-head').getByTestId('cam-group-state')).toHaveCount(0);
  await row.getByTestId('cam-group-toggle').click(); // folded again
  await expect(row.getByTestId('cam-group-parts')).toHaveCount(0);
  await controls('partly hidden');
  expect(
    Math.abs((await row.boundingBox())!.height - plateRow),
    'partly hidden: as tall as a part’s row',
  ).toBeLessThan(1);
  await openParts(page);
  await row.getByTestId('cam-group-toggle').click();
  await row.getByRole('button', { name: 'Teil 3 einblenden' }).click();
  await expect(row.getByTestId('cam-group-state')).toHaveCount(0);
  await row.getByTestId('cam-group-toggle').click();

  // the eye: ALL of it goes – one step; the word "ausgeblendet", the row set apart, the circles gone from the program
  await openParts(page);
  const eye = row.getByTestId('cam-group-eye');
  await expect(eye).toHaveAccessibleName('Gruppe aus 3 Konturen (2–4) ausblenden');
  await eye.click();
  await expect(eye).toHaveAccessibleName('Gruppe aus 3 Konturen (2–4) einblenden');
  await expect(row.getByTestId('cam-group-state')).toHaveText('ausgeblendet');
  await expect(row).toHaveClass(/hidden-part/);
  await controls('hidden');
  expect(
    Math.abs((await row.boundingBox())!.height - plateRow),
    'hidden: as tall as a part’s row',
  ).toBeLessThan(1);
  await unfoldGroups(page);
  await expect(row.getByTestId('cam-group-parts').getByTestId('cam-eye')).toHaveCount(3);
  for (const n of [2, 3, 4]) {
    await expect(row.getByRole('button', { name: `Teil ${n} einblenden` })).toHaveCount(1);
  }
  const hidden = await programAsFound(page);
  expect(maxX(hidden), 'no circle is cut').toBeLessThan(70);
  // ONE undo shows the three again: the program is the one it was
  await undo(page).click();
  await openParts(page);
  await expect(row.getByTestId('cam-group-state')).toHaveCount(0);
  await expect(row).not.toHaveClass(/hidden-part/);
  await expect(row.getByTestId('cam-group-eye')).toHaveAccessibleName(
    'Gruppe aus 3 Konturen (2–4) ausblenden',
  );
  expect(await programAsFound(page)).toBe(before);

  // the ×: the group goes – one step; the plate stays
  await openParts(page);
  await row.getByTestId('cam-group-remove').click();
  await expect(groupRows(page)).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  expect(maxX(await programAsFound(page)), 'no circle is cut').toBeLessThan(70);
  await undo(page).click();
  await openParts(page);
  await expect(groupRows(page)).toHaveCount(1);
  await expect(groupRows(page)).toHaveAttribute('data-count', '3');
  expect(await programAsFound(page)).toBe(before);
  // upright (820 × 1180): the same row, the same targets, the same distances
  await page.setViewportSize({ width: 820, height: 1180 });
  await openParts(page);
  await controls('upright, 820 × 1180');
});

test('"Gruppierung aufheben" gives every piece of the raster a group of its own again – three rows, all selected; one undo brings the group back', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '10' });
  await makeRaster(page, 3, 1);
  await pickGroup(page);
  await (await openProperties(page, 'part'))
    .getByRole('button', { name: 'Gruppierung aufheben', exact: true })
    .click();
  const list = await openParts(page);
  await expect(groupRows(page)).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(3);
  for (const n of [1, 2, 3]) {
    await expect(list.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` })).toBeChecked();
  }
  expect(await selectionCaption(page)).toContain('3 Teile');
  await undo(page).click();
  await openParts(page);
  await expect(groupRows(page)).toHaveCount(1);
  await expect(groupRows(page)).toHaveAttribute('data-count', '3');
});

/* ================================================================================================================================ */
/* the order as a block                                                                                                              */
/* ================================================================================================================================ */

/** The places where the cutter reaches the bottom of a hole (z −6), as "x,y", in the order of the program */
function bottoms(text: string) {
  let x = 0;
  let y = 0;
  let z = 0;
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const m = /^(?:G[01]\s+)?((?:[XYZ]-?\d+(?:\.\d+)?\s*)+)(?:F\d+)?$/.exec(line.trim());
    if (!m) continue;
    const was = z;
    for (const word of m[1]!.trim().split(/\s+/)) {
      const v = Number(word.slice(1));
      if (word[0] === 'X') x = v;
      else if (word[0] === 'Y') y = v;
      else z = v;
    }
    if (z === -6 && was !== -6) out.push(`${x},${y}`);
  }
  return out;
}

/** The units of the order of a program's holes: "A" and "B" the singles, "G" a hole of the raster group (y = 100) – in order of the program */
const unitsOf = (text: string) =>
  bottoms(text).map((at) => {
    const [x, y] = at.split(',').map(Number);
    return y === 100 ? 'G' : x! < 50 ? 'A' : 'B';
  });

/**
 * The scene of the order cases: holes A (x 20), a hole H that becomes the raster group G (three holes in a row at y = 100: parts 2, 4 and 5 –
 * the copies are appended to the list) and B (x 220), drilled with the drawing's 6 mm cutter on the nearest-first route – the program's order
 * is the order of the walk: A, G, G, G, B. The group is the selection, the parts window is open.
 */
async function orderScene(page: Page) {
  await openApp(page);
  const cam = await openCam(page);
  // holes, drawn by hand: A, one hole H that becomes the raster group (three holes in a row at y = 100), and B
  const hole = async (x: number, y: number) =>
    drawShape(page, 'Kreis', {
      'Durchmesser (mm)': '6',
      'X Mitte (mm)': String(x),
      'Y Mitte (mm)': String(y),
    });
  await hole(20, 20);
  // the cutter of the drawing: the flat 6 mm one of the workshop's list (the 8 mm one has no hole of 6 mm)
  await (await openProperties(page, 'drawing'))
    .locator('[data-find="cam-tool"] select')
    .selectOption('t3');
  await hole(100, 100);
  await hole(220, 30);
  for (const n of [1, 2, 3]) await (await partKind(cam, n)).selectOption({ label: 'Bohren' });
  // the nearest-first route from the work zero: the order of the program is the order of the walk, whatever "the shortest" would be
  const advanced = (await openProperties(page, 'drawing')).getByTestId('cam-advanced');
  await advanced.getByRole('button', { name: 'Erweitert', exact: true }).click();
  await advanced.getByTestId('cam-route').uncheck();
  // hole 2 becomes three: a raster of three holes (16 mm apart) – the group
  await (await partRow(page, 2)).locator('.cam-name').click();
  await makeRaster(page, 3, 1);
  await pickGroup(page);
}

test('the order of the cuts as a block: a raster group moves earlier and later as one, its places read "Schnitt a–b von m", the ends are closed, undo gives the order back', async ({
  page,
}) => {
  await orderScene(page);
  const win = await openProperties(page, 'part');
  // the fold "Reihenfolge": the block's lines and buttons – the group's three holes are cut one after the other
  const fold = win.getByTestId('cam-order');
  await fold.getByRole('button', { name: 'Reihenfolge', exact: true }).click();
  const places = fold.getByTestId('cam-order-group-place');
  const earlier = fold.getByTestId('cam-order-group-earlier');
  const later = fold.getByTestId('cam-order-group-later');
  const auto = fold.getByTestId('cam-order-group-auto');
  await expect(earlier).toHaveAccessibleName('Gruppe früher fräsen');
  await expect(later).toHaveAccessibleName('Gruppe später fräsen');
  await expect(auto).toHaveAccessibleName('Gruppe automatisch einordnen');
  const start = await programAsFound(page);
  expect(unitsOf(start), 'A first, the group, B last').toEqual(['A', 'G', 'G', 'G', 'B']);
  await expect(places).toHaveText('Schnitt 2–4 von 5 (Bohrungen)');
  await expect(auto).toBeDisabled();

  // later: A, B, the group last – the three holes stay one after the other
  await later.click();
  await expect(places).toHaveText('Schnitt 3–5 von 5 (Bohrungen)');
  const moved = await programAsFound(page);
  expect(unitsOf(moved)).toEqual(['A', 'B', 'G', 'G', 'G']);
  // the end is closed, with its reason, which a tap says
  await expect(later).toBeDisabled();
  await expect(later).toHaveAttribute(
    'data-reason',
    'Die Gruppe wird schon überall als Letzte gefräst.',
  );
  await expect(auto).toBeEnabled();

  // undo: the order is the one it was – a single step
  await undo(page).click();
  await expect(places).toHaveText('Schnitt 2–4 von 5 (Bohrungen)');
  expect(await programAsFound(page)).toBe(start);

  // earlier twice: the group first, then closed
  await earlier.click();
  await expect(places).toHaveText('Schnitt 1–3 von 5 (Bohrungen)');
  expect(unitsOf(await programAsFound(page))).toEqual(['G', 'G', 'G', 'A', 'B']);
  await expect(earlier).toBeDisabled();
  await expect(earlier).toHaveAttribute(
    'data-reason',
    'Die Gruppe wird schon überall als Erste gefräst.',
  );
  // automatic: the block's numbers go; the two singles keep theirs, so the group follows them by its route
  await auto.click();
  await expect(auto).toBeDisabled();
  expect(unitsOf(await programAsFound(page))).toEqual(['A', 'B', 'G', 'G', 'G']);
  await expect(places).toHaveText('Schnitt 3–5 von 5 (Bohrungen)');
  // "Reihenfolge zurücksetzen" takes every number away: the program is the first one again
  await fold.getByTestId('cam-order-reset').click();
  expect(await programAsFound(page)).toBe(start);
  await expect(places).toHaveText('Schnitt 2–4 von 5 (Bohrungen)');
});

/* ================================================================================================================================ */
/* the independent review's findings, measured in the browser (the fix pass of Stage 3.3)                                           */
/* ================================================================================================================================ */

/** The windows of the chrome specs: the tablet's, the desktop's, and a tablet upright */
const SIZES = [
  { width: 1138, height: 712 },
  { width: 1280, height: 720 },
  { width: 820, height: 1180 },
] as const;

test('the empty choice of a cutter select names the DRAWING’s cutter, also once every piece has another one – picking it gives the pieces the drawing’s cutter (the card, and the top bar where its select stands)', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  await pickGroup(page);
  const before = await programAsFound(page);
  const card = async () =>
    (await cardOf(page)).getByRole('combobox', { name: 'Werkzeug für die Auswahl', exact: true });
  const bar = camRoot(page).getByLabel('Werkzeug der Auswahl', { exact: true });
  const drawing = 'Wie die Zeichnung (T1 Schaftfräser 8 mm, Ø 8,0)';
  const barDrawing = 'T1 Schaftfräser 8 mm · Zeichnung';
  // (the top bar's cutter select has its room from a bar 1170 px wide – the desktop's window; the tablet's drops it, the select stays
  // in the page and its words are read all the same)
  const barShown = test.info().project.name === 'desktop';
  await expect(bar).toHaveCount(1);
  expect(await bar.isVisible(), 'the bar’s cutter select is shown where the bar is wide').toBe(
    barShown,
  );

  // nothing named: the first option is what the pieces are cut with
  await expect((await card()).locator('option').first()).toHaveText(drawing);
  await expect(bar.locator('option').first()).toHaveText(barDrawing);
  // every piece gets T3 (6 mm) – the program has its block
  await (await card()).selectOption('t3');
  await expect(await card()).toHaveValue('t3');
  const with3 = await programAsFound(page);
  expect(with3).not.toBe(before);
  expect(Object.keys(blocks(with3))).toContain('T3');
  // …and the first option says what it said: it is what the EMPTY choice gives, not what the pieces own now (it read "Wie die Zeichnung
  // (T3 …)" – a label that named the cutter the pieces already had, while the choice put the drawing's T1)
  const first = (await card()).locator('option').first();
  await expect(first).toHaveText(drawing);
  await expect(first).toHaveAttribute('value', '');
  await expect(bar.locator('option').first()).toHaveText(barDrawing);
  await expect(bar).toHaveValue('t3');
  // picking the first option of the card: every piece is cut with the drawing's cutter – the program is the one it was
  await (await card()).selectOption({ index: 0 });
  await expect(await card()).toHaveValue('');
  expect(await programAsFound(page), 'the card’s first option gives the drawing’s cutter').toBe(
    before,
  );

  // the top bar's select, the same way (where it is on the screen)
  await (await card()).selectOption('t3');
  expect(Object.keys(blocks(await programAsFound(page)))).toContain('T3');
  if (barShown) {
    await expect(bar).toHaveValue('t3');
    await bar.selectOption({ index: 0 });
    await expect(bar).toHaveValue('');
    expect(await programAsFound(page), 'the bar’s first option gives the drawing’s cutter').toBe(
      before,
    );
    // chosen in the bar, the first option still names the drawing's cutter
    await bar.selectOption('t3');
    await expect(bar.locator('option').first()).toHaveText(barDrawing);
    await expect(await card()).toHaveValue('t3');
    await expect((await card()).locator('option').first()).toHaveText(drawing);
  }
});

/** What the label column of a row of the card is, measured: its words, whether a word is broken across lines, and where its parts lie */
async function labelsOf(card: Locator) {
  return card.locator('.prop-row').evaluateAll((rows) =>
    rows.map((row) => {
      const label = row.querySelector<HTMLElement>('.prop-label')!;
      const value = row.querySelector<HTMLElement>('.prop-value')!;
      const mark = row.querySelector<HTMLElement>('[data-testid="cam-selection-some"]');
      const rect = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      // a word is broken where the range of its letters has boxes on two lines (the label wraps at spaces and breaks a word only
      // where the column is too narrow for it)
      const broken: string[] = [];
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const m of (node.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, m.index!);
          range.setEnd(node, m.index! + m[0].length);
          const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
          if (tops.size > 1) broken.push(m[0]);
        }
      }
      return {
        text: (label.textContent ?? '').replace(/\s+/g, ' ').trim(),
        row: rect(row),
        label: rect(label),
        value: rect(value),
        overflow: label.scrollWidth - label.clientWidth,
        mark: mark ? { ...rect(mark), text: mark.textContent ?? '' } : null,
        broken,
      };
    }),
  );
}

test('"n von m" stands on the screen in the label column of a row that applies to fewer parts – whole, no cut word, the row one height, 8 px from the next; the control’s name is still its aria-label – at 1138 × 712, 1280 × 720 and 820 × 1180', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  // the circle engraved along its line: no tabs and no way round for it – two rows apply to the plate alone
  await (await partKind(cam, 2)).selectOption('on');
  await selectAllParts(page);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    const where = `${size.width} × ${size.height}`;
    const card = await cardOf(page);
    await expect(card).toHaveAttribute('data-count', '2');
    const rows = await labelsOf(card);
    const marked = rows.filter((r) => r.mark !== null);
    expect(
      marked.map((r) => r.text),
      `${where}: the rows that apply to one of the two parts`,
    ).toEqual(['Haltestege 1 von 2', 'Richtung 1 von 2']);
    // the row that applies to both has no mark – and it sets the height of a row
    const tool = rows.find((r) => r.text.startsWith('Werkzeug'))!;
    expect(tool.mark, `${where}: a row that applies to both parts says nothing`).toBeNull();
    const rowHeight = tool.row.bottom - tool.row.top;
    expect(
      rowHeight,
      `${where}: a row is a target and its two borders high`,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
    for (const r of rows) {
      expect(r.row.bottom - r.row.top, `${where}: ${r.text} keeps the row’s height`).toBeCloseTo(
        rowHeight,
        0,
      );
      expect(r.broken, `${where}: no word of "${r.text}" is cut across lines`).toEqual([]);
      expect(
        r.overflow,
        `${where}: "${r.text}" does not run out of its column`,
      ).toBeLessThanOrEqual(0.5);
      expect(r.label.right, `${where}: the column ends before the control`).toBeLessThanOrEqual(
        r.value.left - 7.5,
      );
    }
    for (const r of marked) {
      const m = r.mark!;
      expect(m.text, `${where}: the mark says "n von m"`).toMatch(/^\d+ von \d+$/);
      // inside its label column and inside its row: whole, not under the control, not out of the row
      expect(m.left, `${where}: ${r.text}`).toBeGreaterThanOrEqual(r.label.left - 0.5);
      expect(m.right, `${where}: ${r.text}`).toBeLessThanOrEqual(r.label.right + 0.5);
      expect(m.right, `${where}: ${r.text} is clear of the control`).toBeLessThanOrEqual(
        r.value.left - 7.5,
      );
      expect(m.top, `${where}: ${r.text}`).toBeGreaterThanOrEqual(r.row.top - 0.5);
      expect(m.bottom, `${where}: ${r.text}`).toBeLessThanOrEqual(r.row.bottom + 0.5);
    }
    test.info().annotations.push({
      type: 'measured',
      description: `${where}: ${rows.map((r) => `"${r.text}" ${(r.label.right - r.label.left).toFixed(0)}×${(r.row.bottom - r.row.top).toFixed(1)}${r.mark ? ` mark ${(r.mark.right - r.mark.left).toFixed(0)} px at ${(r.mark.left - r.label.left).toFixed(0)}` : ''}`).join('; ')}`,
    });
    // the controls: a target each, 8 px from the next, with the marks in the page
    await expectTargets(`${where}: the card with its marks`, card);
    // the name of a control is its aria-label, never the visible words of its row – and the mark is for the eye alone
    const direction = card.getByRole('combobox', { name: 'Laufrichtung der Auswahl', exact: true });
    await expect(direction).toHaveCount(1);
    await expect(direction).toHaveAccessibleName('Laufrichtung der Auswahl');
    await expect(direction).toHaveAttribute('aria-description', 'gilt für 1 von 2 Teilen');
    const tabs = card.getByRole('checkbox', { name: 'Haltestege der Auswahl', exact: true });
    await expect(tabs).toHaveCount(1);
    await expect(tabs).toHaveAttribute('aria-description', 'gilt für 1 von 2 Teilen');
    await expect(card.getByRole('combobox', { name: /von 2/ })).toHaveCount(0);
    await expect(card.getByTestId('cam-selection-some')).toHaveCount(2);
    await expect(card.getByTestId('cam-selection-some').first()).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  }
});

/** What the hint line is, measured: its box, the box and the height of its text, how many lines the text takes, whether the clamp cuts it */
async function hintLine(page: Page) {
  return camDom(page).hint.evaluate((el) => {
    const text = el.querySelector<HTMLElement>('.cam-hint-text')!;
    const r = el.getBoundingClientRect();
    const t = text.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(text);
    const lines = new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size;
    return {
      kind: el.getAttribute('data-kind'),
      title: el.getAttribute('title'),
      text: (text.textContent ?? '').trim(),
      height: r.height,
      width: r.width,
      textHeight: t.height,
      lineHeight: parseFloat(getComputedStyle(text).lineHeight),
      lines,
      cut: text.scrollHeight > text.clientHeight + 0.5,
    };
  });
}

/** A tap on the table at a work point: the windows away (a window takes the taps that land on it), the table at rest, no double tap */
async function tapTable(page: Page, work: { x: number; y: number }) {
  await closeDrawers(page);
  await restingTable(page);
  const at = await tableSpot(page, work);
  expect(await onStage(page, at), `${work.x},${work.y} is on the stage`).toBe(true);
  await page.waitForTimeout(400);
  await page.mouse.click(at.x, at.y);
}

const GROUP_SENTENCE = 'Gruppe aus 3 Konturen: zusammen bewegt. Einzeln: Gruppierung aufheben.';

test('the hint line says it while ONE group of several parts is selected – kind "group", one target high, two lines at most, the whole sentence in the tooltip; one plate, everything and the parts of a group taken apart do not say it', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  const hint = camDom(page).hint;

  // a tap on a piece ON THE TABLE takes the whole raster – and the line says so (the notes of the last function fade first)
  await tapTable(page, { x: 120, y: 20 });
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  await expect(hint).toHaveAttribute('data-kind', 'group', { timeout: 10_000 });
  // …and the same for the group taken by its row of the parts window
  await openParts(page);
  await nameOf(groupRows(page).first()).click(); // lets go of it
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'none');
  await expect(hint).not.toHaveAttribute('data-kind', 'group');
  await pickGroup(page);
  await expect(hint).toHaveAttribute('data-kind', 'group');

  // the line: the sentence whole in its tooltip and in the page, a target high, two lines of text at most inside it
  for (const size of SIZES) {
    await page.setViewportSize(size);
    const where = `${size.width} × ${size.height}`;
    await expect(hint).toHaveAttribute('data-kind', 'group');
    const line = await hintLine(page);
    expect(line.title, `${where}: the tooltip holds the whole sentence`).toBe(GROUP_SENTENCE);
    expect(line.text, `${where}: the words in the page are the whole sentence`).toBe(
      GROUP_SENTENCE,
    );
    expect(line.height, `${where}: the line is a target high`).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(line.height, `${where}: and no higher than one`).toBeLessThanOrEqual(46);
    expect(line.lines, `${where}: at most two lines`).toBeLessThanOrEqual(2);
    expect(line.textHeight, `${where}: the text sits inside the line`).toBeLessThanOrEqual(
      Math.min(line.height, 2 * line.lineHeight + 0.5),
    );
    test.info().annotations.push({
      type: 'measured',
      description: `${where}: hint line ${line.width.toFixed(0)}×${line.height.toFixed(0)} px, ${line.lines} line(s) of ${line.lineHeight} px, ${line.cut ? 'the end is cut (tooltip has it whole)' : 'not cut'}`,
    });
  }
  await page.setViewportSize({ width: 1138, height: 712 });

  // one plate alone is not a group: the standing sentence
  await (await partRow(page, 1)).locator('.cam-name').click();
  await closeDrawers(page);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '1');
  await expect(await frameSentence(page)).toHaveAttribute('data-kind', 'frame');
  // everything is two groups (the plate and the raster): not ONE group
  await selectAllParts(page);
  await closeDrawers(page);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '4');
  await expect(await frameSentence(page)).toHaveAttribute('data-kind', 'frame');
  // the raster taken apart: three parts selected, each its own group – not one group any more
  await pickGroup(page);
  await expect(hint).toHaveAttribute('data-kind', 'group');
  await (await openProperties(page, 'part'))
    .getByRole('button', { name: 'Gruppierung aufheben', exact: true })
    .click();
  await closeDrawers(page);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  await expect(await frameSentence(page)).toHaveAttribute('data-kind', 'frame');
});

test('the name of a group’s row tells groups apart and keeps its room – at least 120 px wide folded, partly hidden and hidden, at 1138 × 712 and 820 × 1180; two rasters of one size have two names; the state is the word in the line under the head', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  // a plate (a row of a single part: the height a row has), then two rasters of three circles of ONE size
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '80',
  });
  await makeRaster(page, 3, 1);
  const list = await openParts(page);
  await expect(groupRows(page)).toHaveCount(2);
  await expect(list.getByRole('listitem')).toHaveCount(3);
  const first = groupRows(page).nth(0);
  const second = groupRows(page).nth(1);
  // the numbers of the parts lead the name, as a single row's number does: the same size, a different name
  await expect(nameOf(first)).toHaveText('2–4 · Gruppe aus 3 Konturen');
  await expect(nameOf(second)).toHaveText('5–7 · Gruppe aus 3 Konturen');
  await expect(first.getByTestId('cam-group-pick').getByRole('checkbox')).toHaveAccessibleName(
    /^Gruppe aus 3 Konturen \(2–4\) zur Auswahl$/,
  );
  await expect(second.getByTestId('cam-group-pick').getByRole('checkbox')).toHaveAccessibleName(
    /^Gruppe aus 3 Konturen \(5–7\) zur Auswahl$/,
  );
  const plateRow = (await (await partRow(page, 1)).boundingBox())!.height;

  const measure = (state: string) =>
    first.evaluate((row, label) => {
      const rect = (sel: string) => {
        const el = row.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          cut: el.scrollWidth > el.clientWidth + 0.5,
          text: (el.textContent ?? '').trim(),
        };
      };
      return {
        label,
        row: row.getBoundingClientRect().height,
        head: rect(':scope > .cam-head'),
        name: rect(':scope > .cam-head > .cam-name'),
        stateInHead:
          row.querySelector(':scope > .cam-head [data-testid="cam-group-state"]') !== null,
        state: rect(':scope > .cam-group-line > [data-testid="cam-group-state"]'),
        summary: rect(':scope > .cam-group-line > [data-testid="cam-group-summary"]'),
      };
    }, state);
  const states: { label: string; word: string | null }[] = [
    { label: 'all in sight', word: null },
    { label: 'partly hidden', word: 'teils ausgeblendet' },
    { label: 'all hidden', word: 'ausgeblendet' },
  ];
  for (const [i, { label, word }] of states.entries()) {
    if (i === 1) {
      // one piece's own eye (its row inside the unfolded group)
      await (await partRow(page, 3)).getByRole('button', { name: 'Teil 3 ausblenden' }).click();
      await first.getByTestId('cam-group-toggle').click(); // folded again
    }
    if (i === 2) await first.getByTestId('cam-group-eye').click();
    for (const size of [
      { width: 1138, height: 712 },
      { width: 820, height: 1180 },
    ]) {
      await page.setViewportSize(size);
      await openParts(page);
      const where = `${label}, ${size.width} × ${size.height}`;
      const m = await measure(where);
      expect(
        m.name!.width,
        `${where}: the name box is at least 120 px wide (${JSON.stringify(m)})`,
      ).toBeGreaterThanOrEqual(120);
      expect(m.name!.text, `${where}: the name`).toBe('2–4 · Gruppe aus 3 Konturen');
      // the state is in the line under the head, never in the head
      expect(m.stateInHead, `${where}: no state word in the head`).toBe(false);
      if (word === null) expect(m.state, `${where}: nothing is hidden`).toBeNull();
      else {
        expect(m.state, `${where}: the word of the state`).not.toBeNull();
        expect(m.state!.text, where).toBe(word);
        expect(m.state!.cut, `${where}: the word is whole`).toBe(false);
        // 8 px before the summary, which gives way
        expect(
          m.summary!.x - (m.state!.x + m.state!.width),
          `${where}: the word and the summary are 8 px apart`,
        ).toBeGreaterThanOrEqual(7.5);
        expect(m.summary!.width, `${where}: the summary keeps some room`).toBeGreaterThan(40);
      }
      // the row is as tall as a single part's row in every state
      expect(Math.abs(m.row - plateRow), `${where}: as tall as a part’s row`).toBeLessThan(1);
      expect(m.head!.height, `${where}: the head is a target high`).toBeGreaterThanOrEqual(
        TARGET_MIN,
      );
      test.info().annotations.push({
        type: 'measured',
        description: `${where}: name ${m.name!.width.toFixed(0)} px${m.name!.cut ? ' (cut)' : ''}, ${m.state ? `state word ${m.state.width.toFixed(0)} px, ` : ''}summary ${m.summary!.width.toFixed(0)} px${m.summary!.cut ? ' (cut)' : ''}, row ${m.row.toFixed(1)} px (a part's ${plateRow.toFixed(1)})`,
      });
    }
  }
  // a longer summary beside the state word – "Linie gravieren · 1 mm tief" – is measured, not asserted: how much of it may be cut next to
  // "teils ausgeblendet" is a question of the design (the whole sentence is the summary's title)
  await openParts(page);
  await page.setViewportSize({ width: 1138, height: 712 });
  await first.getByTestId('cam-group-eye').click(); // shows all of it again
  await nameOf(first).click();
  await camDom(page).bar.getByLabel('Bearbeitung der Auswahl', { exact: true }).selectOption('on');
  const engraved = async (label: string) => {
    await openParts(page);
    const m = await measure(label);
    test.info().annotations.push({
      type: 'measured',
      description: `${label}, 1138 × 712: "${m.summary!.text}" ${m.summary!.width.toFixed(0)} px${m.summary!.cut ? ' (cut, whole in its title)' : ''}${m.state ? ` beside "${m.state.text}" ${m.state.width.toFixed(0)} px` : ''}`,
    });
    expect(m.name!.width, `${label}: the name box`).toBeGreaterThanOrEqual(120);
  };
  await engraved('engraving, all in sight');
  await first.getByTestId('cam-group-toggle').click();
  await first.getByRole('button', { name: 'Teil 3 ausblenden' }).click();
  await first.getByTestId('cam-group-toggle').click();
  await engraved('engraving, partly hidden');
  await first.getByTestId('cam-group-eye').click();
  await engraved('engraving, all hidden');

  // the second raster is told apart in every state of the first: its name did not change
  await expect(nameOf(second)).toHaveText('5–7 · Gruppe aus 3 Konturen');
  await expect(nameOf(first)).not.toHaveText(await nameOf(second).innerText());
});

test('a tap on a piece of the raster ON THE TABLE takes the whole group, a drag of a piece moves all of it, and after "Gruppierung aufheben" a tap takes ONE piece', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '10',
    'X Mitte (mm)': '100',
    'Y Mitte (mm)': '20',
  });
  await makeRaster(page, 3, 1);
  const table = page.getByTestId('table-view');
  const selectedBox = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  // the pieces stand at x 100, 120 and 140 (the gap of the raster is 10 mm, the circle 10 mm wide)
  await expect(table).not.toHaveAttribute('data-drawing-selected', /.*/);
  await tapTable(page, { x: 120, y: 20 });
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'parts');
  await expect(camDom(page).bar).toHaveAttribute('data-count', '3');
  expect(await selectionCaption(page)).toContain('Gruppe aus 3 Konturen');
  const box = await rested(page, selectedBox);
  expect(box[0]!).toBeCloseTo(95, 1);
  expect(box[2]!).toBeCloseTo(145, 1);
  expect(box[3]! - box[1]!).toBeCloseTo(10, 1);
  await expect(camDom(page).hint).toHaveAttribute('data-kind', 'group', { timeout: 10_000 });

  // a drag of the last piece by its own line (the left side of the circle at x 140) carries all three: the box keeps its size and the
  // distance between the pieces
  const grab = await tableSpot(page, { x: 135, y: 20 });
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 90, grab.y - 70, { steps: 10 });
  await page.mouse.up();
  const moved = await rested(page, selectedBox);
  expect(moved[0]! - box[0]!, 'the box moved right').toBeGreaterThan(5);
  expect(moved[1]! - box[1]!, 'the box moved up').toBeGreaterThan(5);
  expect(moved[2]! - moved[0]!).toBeCloseTo(50, 1);
  expect(moved[3]! - moved[1]!).toBeCloseTo(10, 1);
  expect(await selectionCaption(page)).toContain('Gruppe aus 3 Konturen');

  // "Gruppierung aufheben": three parts, each selected alone it is a circle of the raster that moved by the same amount
  await (await openProperties(page, 'part'))
    .getByRole('button', { name: 'Gruppierung aufheben', exact: true })
    .click();
  const dx = moved[0]! - box[0]!;
  const dy = moved[1]! - box[1]!;
  for (const [i, n] of [1, 2, 3].entries()) {
    await (await partRow(page, n)).locator('.cam-name').click();
    const one = await rested(page, selectedBox);
    expect(one[2]! - one[0]!, `piece ${n} is a circle of 10 mm`).toBeCloseTo(10, 1);
    expect((one[0]! + one[2]!) / 2, `piece ${n} moved by the drag in x`).toBeCloseTo(
      100 + 20 * i + dx,
      1,
    );
    expect((one[1]! + one[3]!) / 2, `piece ${n} moved by the drag in y`).toBeCloseTo(20 + dy, 1);
  }
  // …and a tap on the table now takes ONE piece – the middle one (nothing is selected first: a tap on a selected part keeps the set)
  await closeDrawers(page);
  await tapTable(page, { x: 100 + 20 * 0 + dx - 20, y: 20 + dy - 30 }); // empty table: lets go of the selection
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'none');
  await tapTable(page, { x: 120 + dx, y: 20 + dy });
  await expect(camDom(page).bar).toHaveAttribute('data-count', '1');
  const one = await rested(page, selectedBox);
  expect(one[2]! - one[0]!).toBeCloseTo(10, 1);
  expect((one[0]! + one[2]!) / 2).toBeCloseTo(120 + dx, 1);
  await expect(await frameSentence(page)).toHaveAttribute('data-kind', 'frame');
});

test('the order block with a hidden member: the hidden piece is numbered into the block, so showing it again leaves the group together', async ({
  page,
}) => {
  await orderScene(page);
  const win = await openProperties(page, 'part');
  const fold = win.getByTestId('cam-order');
  await fold.getByRole('button', { name: 'Reihenfolge', exact: true }).click();
  const places = fold.getByTestId('cam-order-group-place');
  expect(unitsOf(await programAsFound(page))).toEqual(['A', 'G', 'G', 'G', 'B']);
  // the group is parts 2, 4 and 5 (the copies are appended to the list); the eye hides the middle one of the three – it is not cut now
  await setEye(page, 4, true);
  expect(unitsOf(await programAsFound(page)), 'the hidden piece is out of the program').toEqual([
    'A',
    'G',
    'G',
    'B',
  ]);
  await openProperties(page, 'part');
  await expect(places).toHaveText('Schnitt 2–3 von 4 (Bohrungen)');
  // the group goes first – the two pieces that are cut
  await fold.getByTestId('cam-order-group-earlier').click();
  await expect(places).toHaveText('Schnitt 1–2 von 4 (Bohrungen)');
  expect(unitsOf(await programAsFound(page))).toEqual(['G', 'G', 'A', 'B']);
  // shown again, the piece is in the block (it carried a number of the block's rank, not an old one or none: an unnumbered part is cut
  // after every numbered one, which would put it behind A and B and tear the group)
  await setEye(page, 4, false);
  expect(unitsOf(await programAsFound(page)), 'the group is still one block').toEqual([
    'G',
    'G',
    'G',
    'A',
    'B',
  ]);
  await openProperties(page, 'part');
  await expect(places).toHaveText('Schnitt 1–3 von 5 (Bohrungen)');
});
