import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  camScroller,
  closeDrawers,
  drawnProgram,
  drawShape,
  goTo,
  inReach,
  openApp,
  openCam,
  openParts,
  openProperties,
  partDepth,
  partKind,
  seedTools,
  selectAllParts,
  selectNoParts,
  stripButton,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * Colour groups ("Farbgruppen"): four colours A–D, a part has at most one, and a colour holds the depth, the
 * direction, the cutter and the tab defaults its parts share – a part's own value goes over it. The choice is in
 * the card of the selection, what a colour sets in a folded card below the list, the colour on the table is the
 * letter and a line in the colour. Read from the program the workspace saves and from the page's own geometry.
 *
 * LAYOUT M (Stage 3.2): the choice "Farbe" is a row of the PROPERTIES window, tab "Teil"; the card "Farbgruppen" (`cam-colors`, folded until
 * it is opened once) is on the tab "Zeichnung"; the rows with the colour pills are in the PARTS window (mounted only while it is open); the
 * cutter of a part is in the options block of the properties window and the sentence of the tools in the PROBLEMS window; the program is read
 * with `drawnProgram` and the project saved on the tab "Zeichnung". One window at a time; a window over the table takes the taps that land on it,
 * so `closeDrawers` comes before the pixels of the table are read.
 *
 * Void and DELETED with Layout M: "the machine screen (800 × 600): the choice and the card are in reach in the sheet" (decision 11: no sheet in the
 * CAM). REWRITTEN in the new form: the same guarantees at the project viewport – the choice and the card of the colours are in reach in the
 * PROPERTIES window's scroller and a colour changes no row (height, place) of the parts window. In "the card lists the colours in use below the list"
 * the assertion that the card lies below the list is void (the card is on the tab "Zeichnung", the list in its own window): it keeps "closed until opened
 * once" and the target size.
 */

/** Every Z a program goes to */
const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
/** The lines of a program that change the cutter */
const changes = (text: string) => text.split('\n').filter((l) => /^T\d+ M6$/.test(l));

/** Two plates (60 × 40 and 30 × 30, side by side), the first selected last drawn: the second */
async function drawTwoPlates(page: Page) {
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '0',
  });
  await expect(await openParts(page)).toBeVisible();
  await expect(rows(cam)).toHaveCount(2);
  await closeDrawers(page);
  return cam;
}

/** A plate and a circle on it engraved along its line */
async function drawPlateAndCircle(page: Page) {
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await (await partKind(cam, 2)).selectOption('on');
  await openParts(page);
  await expect(rows(cam)).toHaveCount(2);
  await closeDrawers(page);
  return cam;
}

/** The choice of the colour in the card of the selection (the properties window, tab "Teil", opened for it) */
async function choice(page: Page) {
  const win = await openProperties(page, 'part');
  return win.getByTestId('cam-arrange').getByRole('combobox', { name: 'Farbe', exact: true });
}
/** The row of the nth part: its name takes it alone into the selection (a tap on the one selected lets go of it) */
async function pick(page: Page, n: number) {
  await openParts(page);
  const name = camRoot(page)
    .getByTestId('cam-contours')
    .getByRole('button', { name: new RegExp(`^${n}\\. `) });
  if ((await name.getAttribute('aria-pressed')) !== 'true') await name.click();
  await expect(name).toHaveAttribute('aria-pressed', 'true');
}
/** The rows of the list (in the parts window: they are in the page while it is open) */
const rows = (cam: Locator) => cam.getByTestId('cam-contours').getByRole('listitem');
const heights = async (page: Page) => {
  await openParts(page);
  return rows(camRoot(page)).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
};
const tops = async (page: Page) => {
  await openParts(page);
  return rows(camRoot(page)).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
};
/** The pills of the colours in the rows of the parts window (opened for it) */
async function pills(page: Page) {
  await openParts(page);
  return camRoot(page).getByTestId('cam-color-pill');
}

/** Unfolds the card "Farbgruppen" on the tab "Zeichnung" (it is folded until it is opened once) */
async function openColors(page: Page) {
  const win = await openProperties(page, 'drawing');
  const fold = win.getByTestId('cam-colors');
  const trigger = fold.getByRole('button', { name: 'Farbgruppen', exact: true });
  if ((await trigger.getAttribute('aria-expanded')) === 'false') await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return fold;
}
const colourField = (page: Page, name: string) =>
  camDom(page).propsDrawer.getByTestId('cam-colors').getByRole('textbox', { name, exact: true });

test('a colour gives its parts one depth, a part with a depth of its own keeps it – and a colour that sets nothing changes nothing', async ({
  page,
}) => {
  await openApp(page);
  const cam = await drawTwoPlates(page);
  const plain = await drawnProgram(page);
  expect(Math.min(...zs(plain))).toBe(-6);

  // Both parts get colour A: it sets nothing yet, so the program is the one of before – byte for byte
  await selectAllParts(page);
  await (await choice(page)).selectOption('a');
  await expect(await pills(page)).toHaveCount(2);
  expect(await drawnProgram(page)).toBe(plain);

  // A depth for the colour: every part of it is cut to it
  await openColors(page);
  await colourField(page, 'Frästiefe (mm) von Farbe A').fill('3');
  const three = await drawnProgram(page);
  expect(three).not.toBe(plain);
  expect(Math.min(...zs(three))).toBe(-3);
  expect(zs(three)).not.toContain(-6);
  // the bar shows it as what the part is cut to where it has no depth of its own
  await expect(await partDepth(cam, 1)).toHaveAttribute('placeholder', '3');
  await expect(await partDepth(cam, 2)).toHaveAttribute('placeholder', '3');

  // A part with a depth of its own keeps it: the second part 4 mm, the first still the colour's 3
  await (await partDepth(cam, 2)).fill('4');
  const own = zs(await drawnProgram(page));
  expect(own).toContain(-3);
  expect(own).toContain(-4);
  expect(Math.min(...own)).toBe(-4);
  expect(own).not.toContain(-6);

  // Taking its own away brings the colour's back; giving the colour up brings the drawing's
  await (await partDepth(cam, 2)).fill('');
  expect(Math.min(...zs(await drawnProgram(page)))).toBe(-3);
  await selectAllParts(page);
  await (await choice(page)).selectOption('');
  await expect(await pills(page)).toHaveCount(0);
  expect(await drawnProgram(page)).toBe(plain);
});

test('a colour with another cutter makes two blocks with a tool change; back to the drawing’s cutter it is one – as before', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await drawPlateAndCircle(page);
  const plain = await drawnProgram(page);
  expect(changes(plain)).toEqual([]);

  // The circle (part 2, engraved) gets colour B, and the colour the V-bit
  await pick(page, 2);
  await (await choice(page)).selectOption('b');
  await openColors(page);
  const tool = camDom(page)
    .propsDrawer.getByTestId('cam-colors')
    .getByRole('combobox', { name: 'Werkzeug von Farbe B', exact: true });
  await expect(tool.locator('option').first()).toHaveText(
    'Wie die Zeichnung (T1 Schaftfräser 8 mm (Ø 8,0))',
  );
  await tool.selectOption('v1');
  // the sentence of the tools is in the problems window (the strip's "Probleme")
  await stripButton(page, 'Probleme').click();
  const summary = camDom(page).root.getByTestId('cam-tools-summary');
  await expect(summary).toContainText(
    '2 Werkzeuge in einem Programm: T4 V-Fräser 60° · T1 Schaftfräser 8 mm.',
  );
  const two = await drawnProgram(page);
  // the engraving first (the V-bit), the outline that frees the part last (the drawing's cutter) – two blocks
  expect(changes(two)).toEqual(['T4 M6', 'T1 M6']);
  expect(two).toContain('(T4 D=3 V-Fräser 60°)');
  expect(two).toContain('S12000 M3');
  // the options of the part name what it is cut with: the colour's cutter
  const partTool = async () =>
    (await openProperties(page, 'part')).getByRole('combobox', {
      name: 'Werkzeug von Teil 2',
      exact: true,
    });
  await expect((await partTool()).locator('option').first()).toHaveText(
    'Wie Farbe B (T4 V-Fräser 60°, Ø 3,0)',
  );

  // A part that names its own cutter keeps it: the drawing's cutter for the circle makes one block again
  await (await partTool()).selectOption('t1');
  expect(changes(await drawnProgram(page))).toEqual([]);
  await (await partTool()).selectOption('');
  expect(changes(await drawnProgram(page))).toEqual(['T4 M6', 'T1 M6']);

  // The colour back to "wie die Zeichnung": the program of before, byte for byte
  await openColors(page);
  await tool.selectOption('');
  await stripButton(page, 'Probleme').click();
  await expect(camDom(page).root.getByTestId('cam-tools-summary')).toHaveCount(0);
  expect(await drawnProgram(page)).toBe(plain);
});

test('the card of the colours in use is folded until opened once, and a colour changes no row', async ({
  page,
}) => {
  await openApp(page);
  const cam = await drawTwoPlates(page);
  const win = await openProperties(page, 'drawing');
  const fold = win.getByTestId('cam-colors');
  const trigger = fold.getByRole('button', { name: 'Farbgruppen', exact: true });

  // On the tab "Zeichnung", folded, no colour in use: it says how to give one
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await openColors(page);
  await expect(fold).toContainText('Noch keine Farbe vergeben');
  await expect(page.getByTestId('cam-color-a')).toHaveCount(0);

  // Giving a part a colour changes no row: not a height, not a place – the mark is a fixed size beside the name
  await pick(page, 1);
  const before = { heights: await heights(page), tops: await tops(page) };
  await (await choice(page)).selectOption('a');
  const pill = await pills(page);
  await expect(pill).toHaveCount(1);
  await expect(pill).toHaveAttribute('aria-label', 'Farbe A, Orange');
  await expect(pill).toHaveText('A');
  const mark = (await pill.boundingBox())!;
  expect(mark.width).toBeLessThan(40);
  expect(mark.height).toBeLessThan(40);
  await page.waitForTimeout(150);
  for (const [i, h] of (await heights(page)).entries()) {
    expect(Math.abs(h - before.heights[i]!), `row ${i + 1}`).toBeLessThan(0.5);
  }
  for (const [i, top] of (await tops(page)).entries()) {
    expect(Math.abs(top - before.tops[i]!), `row ${i + 1}`).toBeLessThan(0.5);
  }
  // only the colour in use is listed
  await openProperties(page, 'drawing');
  await expect(page.getByTestId('cam-color-a')).toBeVisible();
  await expect(page.getByTestId('cam-color-b')).toHaveCount(0);
  await expect(page.getByTestId('cam-color-a-count')).toHaveText('Teile: 1');

  // A second colour for the other part – and a colour in use by several parts counts them – hidden ones too
  await pick(page, 2);
  await (await choice(page)).selectOption('b');
  await openProperties(page, 'drawing');
  await expect(page.getByTestId('cam-color-b')).toBeVisible();
  await selectAllParts(page);
  await expect(await choice(page)).toHaveValue('mixed');
  await (await choice(page)).selectOption('c');
  await openProperties(page, 'drawing');
  await expect(page.getByTestId('cam-color-c-count')).toHaveText('Teile: 2');
  await expect(page.getByTestId('cam-color-a')).toHaveCount(0);
  await openParts(page);
  await cam.getByRole('button', { name: 'Teil 2 ausblenden' }).click();
  await openProperties(page, 'drawing');
  await expect(page.getByTestId('cam-color-c-count')).toHaveText(
    'Teile: 2 · davon ausgeblendet: 1',
  );
  // a hidden part keeps its colour (the letter stays in its row)
  await expect(await pills(page)).toHaveCount(2);

  // Every control of the card is a full target; the number pad comes by `inputMode` as everywhere
  await openProperties(page, 'drawing');
  const card = page.getByTestId('cam-color-c');
  for (const control of [
    card.getByRole('textbox', { name: 'Frästiefe (mm) von Farbe C', exact: true }),
    card.getByRole('textbox', { name: 'Gravurtiefe (mm) von Farbe C', exact: true }),
    card.getByRole('combobox', { name: 'Laufrichtung von Farbe C', exact: true }),
    card.getByRole('combobox', { name: 'Werkzeug von Farbe C', exact: true }),
  ]) {
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(box.width).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await expect(
    card.getByRole('textbox', { name: 'Frästiefe (mm) von Farbe C', exact: true }),
  ).toHaveAttribute('inputmode', 'decimal');
  // …and the tab defaults under "Mehr Optionen"
  await card.getByTestId('depth-more-camColorC').locator('[data-fold-trigger]').first().click();
  for (const name of [
    'Anzahl Stege von Farbe C',
    'Stegbreite (mm) von Farbe C',
    'Steghöhe (mm) von Farbe C',
  ]) {
    const field = card.getByRole('textbox', { name });
    await expect(field).toHaveAttribute('inputmode', 'decimal');
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  // The choice itself is a full target too
  const select = (await (await choice(page)).boundingBox())!;
  expect(select.height).toBeGreaterThanOrEqual(TARGET_MIN);

  // Folded again and opened on the next visit as it was left
  await openProperties(page, 'drawing');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('the tab defaults of a colour reach the parts: the places on the table and in the program, the panel of a part shows them', async ({
  page,
}) => {
  await openApp(page);
  await drawTwoPlates(page);
  await pick(page, 1);
  const tabs = async () =>
    (await page.getByTestId('table-view').getAttribute('data-drawing-tabs')) ?? '[]';
  const count = async () =>
    (JSON.parse(await tabs()) as { item: number; sites: unknown[] }[])[0]?.sites.length ?? 0;
  await expect.poll(count).toBe(4);
  await (await choice(page)).selectOption('a');
  await openColors(page);
  await page
    .getByTestId('cam-color-a')
    .getByTestId('depth-more-camColorA')
    .locator('[data-fold-trigger]')
    .first()
    .click();
  await colourField(page, 'Anzahl Stege von Farbe A').fill('2');
  await expect.poll(count).toBe(2);
  // the panel of the part: the colour's count is what it follows (the placeholder), its own value goes over it
  const win = await openProperties(page, 'part');
  await win.getByTestId('cam-tabs-open').first().click();
  const panel = win.getByTestId('cam-tabs');
  await expect(panel.getByRole('textbox', { name: 'Anzahl Stege', exact: true })).toHaveAttribute(
    'placeholder',
    '2',
  );
  await panel.getByRole('textbox', { name: 'Anzahl Stege', exact: true }).fill('3');
  await expect.poll(count).toBe(3);
});

test('the colour on the table: the letter at the part and a line in the colour – the selection over it, the others as ever', async ({
  page,
}) => {
  await openApp(page);
  await drawTwoPlates(page);
  const table = page.getByTestId('table-view');
  await pick(page, 1);
  await (await choice(page)).selectOption('a');
  // the parts of the colour are told to the table; the selected one carries no letter (its handles sit there)
  await selectNoParts(page);
  const colors = async () =>
    JSON.parse((await table.getAttribute('data-drawing-colors')) ?? 'null') as
      | { color: string; parts: number[] }[]
      | null;
  await expect.poll(colors).toEqual([{ color: 'a', parts: [expect.any(Number)] }]);

  // The line of the part in the plate's colour: orange (the dark theme's A), along the lower edge (away from the
  // tab in the middle of it) – read from the picture itself. The plate lies at 0…60 × 0…40, the other at 100…130.
  // (the windows are put away: what lies over the table is not the table's picture)
  await closeDrawers(page);
  const orange = { r: 251, g: 146, b: 60 };
  const found = async (x: number, y: number, rgb: { r: number; g: number; b: number }) => {
    const spot = await tableSpot(page, { x, y });
    return page.getByTestId('stage-canvas').evaluate(
      (c: HTMLCanvasElement, args) => {
        const r = c.getBoundingClientRect();
        const k = c.width / r.width;
        const px = Math.round((args.spot.x - r.left) * k);
        const py = Math.round((args.spot.y - r.top) * k);
        const w = 11;
        const d = c.getContext('2d')!.getImageData(px - 5, py - 5, w, w).data;
        let hits = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (
            Math.abs(d[i]! - args.rgb.r) < 24 &&
            Math.abs(d[i + 1]! - args.rgb.g) < 24 &&
            Math.abs(d[i + 2]! - args.rgb.b) < 24
          ) {
            hits += 1;
          }
        }
        return hits;
      },
      { spot, rgb },
    );
  };
  await expect.poll(() => found(45, 0, orange)).toBeGreaterThan(0);
  // …and the other plate, with no colour, has none of it along its edge
  expect(await found(107, 0, orange)).toBe(0);
  // The colour a part gets is its letter's: give the second part B and the letters are two
  await pick(page, 2);
  await (await choice(page)).selectOption('b');
  await selectNoParts(page);
  await closeDrawers(page);
  await expect.poll(async () => (await colors())?.map((c) => c.color)).toEqual(['a', 'b']);
  const lime = { r: 163, g: 230, b: 53 };
  await expect.poll(() => found(107, 0, lime)).toBeGreaterThan(0);
  expect(await found(45, 0, lime)).toBe(0);
  // A hidden part is grey and dashed again – its colour is not drawn (the letter stays in the list)
  await openParts(page);
  await camRoot(page).getByRole('button', { name: 'Teil 1 ausblenden' }).click();
  await expect(await pills(page)).toHaveCount(2);
  await closeDrawers(page);
  await expect.poll(() => found(45, 0, orange)).toBe(0);
  // Colours exist only in the drawing: the look of the 3D picture and of the run is the one it was
  await goTo(page, 'Fräsen');
  await expect(page.getByTestId('table-view')).toHaveCount(0);
});

test('undo brings the colour and what it set back – step by step – and redo takes them forward again', async ({
  page,
}) => {
  await openApp(page);
  await drawTwoPlates(page);
  const plain = await drawnProgram(page);
  await pick(page, 1);
  await (await choice(page)).selectOption('a');
  await openColors(page);
  await colourField(page, 'Frästiefe (mm) von Farbe A').fill('3');
  const three = await drawnProgram(page);
  // (the colour's part is cut to 3 mm; the other plate has no colour and goes on to the drawing's 6)
  expect(zs(three)).toContain(-3);
  expect(three).not.toBe(plain);
  // a number being typed is one step: back at once to the colour without a value
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await openColors(page);
  await expect(colourField(page, 'Frästiefe (mm) von Farbe A')).toHaveValue('');
  expect(await drawnProgram(page)).toBe(plain);
  await expect(await pills(page)).toHaveCount(1);
  // …the step of the colour itself
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(await pills(page)).toHaveCount(0);
  await openProperties(page, 'drawing');
  await expect(page.getByTestId('cam-color-a')).toHaveCount(0);
  // forward again: the colour, then its depth
  await page.getByRole('button', { name: 'Wiederholen' }).click();
  await page.getByRole('button', { name: 'Wiederholen' }).click();
  await expect(await pills(page)).toHaveCount(1);
  await openColors(page);
  await expect(colourField(page, 'Frästiefe (mm) von Farbe A')).toHaveValue('3');
  expect(await drawnProgram(page)).toBe(three);
});

test('a project file keeps the colours: saved, emptied, opened again – the same program', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  const cam = await drawPlateAndCircle(page);
  await pick(page, 1);
  await (await choice(page)).selectOption('a');
  await openColors(page);
  await colourField(page, 'Frästiefe (mm) von Farbe A').fill('3');
  await pick(page, 2);
  await (await choice(page)).selectOption('b');
  await openColors(page);
  await camDom(page)
    .propsDrawer.getByTestId('cam-colors')
    .getByRole('combobox', { name: 'Werkzeug von Farbe B', exact: true })
    .selectOption('v1');
  const made = await drawnProgram(page);
  expect(changes(made)).toEqual(['T4 M6', 'T1 M6']);

  const drawing = await openProperties(page, 'drawing');
  const download = page.waitForEvent('download');
  await drawing.getByTestId('cam-project-save').click();
  const file = await download;
  const saved = await file.path();
  const text = JSON.parse(readFileSync(saved, 'utf8'));
  // colours are in use: version 2, the table and the diameter of the cutter they name
  expect(text.version).toBe(2);
  expect(text.colors).toEqual({ a: { depth: 3 }, b: { toolId: 'v1' } });
  expect(text.toolDiameters).toEqual({ v1: 3 });
  expect(text.items.map((i: { color?: string }) => i.color)).toEqual(['a', 'b']);

  await openParts(page);
  await cam.getByRole('button', { name: 'Zeichnung leeren' }).click();
  await expect(camDom(page).partsDrawer).toContainText('Noch nichts gezeichnet');
  await page.getByTestId('cam-project-file').setInputFiles(saved);
  await expect(rows(cam)).toHaveCount(2);
  await expect(await pills(page)).toHaveCount(2);
  await openColors(page);
  await expect(colourField(page, 'Frästiefe (mm) von Farbe A')).toHaveValue('3');
  expect(await drawnProgram(page)).toBe(made);
  // "Rückgängig" brings the empty drawing back – with no colours
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await openParts(page);
  await expect(camDom(page).partsDrawer).toContainText('Noch nichts gezeichnet');
  await expect(page.getByTestId('cam-colors')).toHaveCount(0);
});

test('a drawing without a colour is saved as the file it always was: version 1, no colours', async ({
  page,
}) => {
  await openApp(page);
  await drawTwoPlates(page);
  const drawing = await openProperties(page, 'drawing');
  const download = page.waitForEvent('download');
  await drawing.getByTestId('cam-project-save').click();
  const text = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  expect(text.version).toBe(1);
  expect(text).not.toHaveProperty('colors');
  expect(text.items.some((i: object) => 'color' in i)).toBe(false);
});

test('the choice and the card of the colours are in reach in the properties window – and a colour changes no row of the parts window', async ({
  page,
}) => {
  await openApp(page);
  await drawTwoPlates(page);
  await pick(page, 1);
  const scroller = camScroller(page);
  const select = await choice(page);
  await select.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  let where = await inReach(page, select, scroller);
  expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  // A colour changes no row: every row keeps its height and its place
  const before = { heights: await heights(page), tops: await tops(page) };
  await (await choice(page)).selectOption('a');
  await expect(await pills(page)).toHaveCount(1);
  await page.waitForTimeout(150);
  for (const [i, h] of (await heights(page)).entries()) {
    expect(Math.abs(h - before.heights[i]!), `row ${i + 1} height`).toBeLessThan(0.5);
  }
  for (const [i, top] of (await tops(page)).entries()) {
    expect(Math.abs(top - before.tops[i]!), `row ${i + 1} top`).toBeLessThan(0.5);
  }
  await openColors(page);
  const card = page.getByTestId('cam-color-a');
  for (const control of [
    card.getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A', exact: true }),
    card.getByRole('combobox', { name: 'Laufrichtung von Farbe A', exact: true }),
    card.getByRole('combobox', { name: 'Werkzeug von Farbe A', exact: true }),
  ]) {
    await control.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    where = await inReach(page, control, scroller);
    expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
    expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  // Typed in the window: the depth reaches the program
  await colourField(page, 'Frästiefe (mm) von Farbe A').fill('2,5');
  expect(zs(await drawnProgram(page))).toContain(-2.5);
});

test('the pill of a colour in the light theme: the letter in the text colour on the card’s fill, framed in the colour of the theme', async ({
  page,
}) => {
  await openApp(page);
  await goTo(page, 'Einstellungen', 'Maschine');
  await page.getByTestId('appearance').getByRole('button', { name: 'Hell' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await goTo(page, 'Job');
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await (await choice(page)).selectOption('a');
  const pill = await pills(page);
  await expect(pill).toBeVisible();
  const look = await pill.evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor, border: style.borderTopColor };
  });
  // the letter is the text colour, on the card's fill, framed in the light theme's A (#c2410c)
  expect(look.border).toBe('rgb(194, 65, 12)');
  expect(look.color).not.toBe(look.border);
  expect(look.background).not.toBe('rgba(0, 0, 0, 0)');
});
