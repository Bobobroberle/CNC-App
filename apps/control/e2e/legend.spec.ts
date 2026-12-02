import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camCard,
  camRoot,
  closeDrawers,
  drawShape,
  drawThreePlates,
  field,
  goTo,
  onStage,
  openApp,
  openDemo,
  openParts,
  openProperties,
  partKind,
  rested,
  restingTable,
  selectNoParts,
  setField,
  stageMode,
  startJob,
  tableGeometry,
  tableSpot,
} from './helpers';

/**
 * The legend of the table (`components/StageLegend.tsx`, `lib/legend.ts`, `.legend` in `stage.css`).
 *
 * The operator's complaint: the contour in the violet of the selection was not named in the legend. What is measured:
 * which entries the legend lists in each state of the drawing – with and without a program, a hidden part, a colour, the
 * back of a two-sided part, a finished contour – and that the other places list what they always did; where the box lies –
 * inside the picture, clear of the buttons of the view, in 14 px text, with the room the fit keeps for it (64 px while the box
 * is two rows, as in every other place; the box's own – 88 – where it is more, or would be with the widest the grid's line can
 * say: at the width of a tablet that is the drawing with four colour groups and more); that the
 * violet swatch is the colour of the selected outline on the canvas, pixel for pixel; that the grid's size, which the table
 * writes into its line itself, is there whatever the legend lists.
 *
 * An entry names a line that is on the picture. The finished contour (`Fertige Kontur (Fräser Ø d mm)`, or one for the radius
 * of each cutter) is on it only where the cut leaves a stretch that differs from the drawn line – a gear, the corners of a
 * hole, a pocket – and not for a plain rectangle cut outside; `gefahren` and `aktuell` are on it only while a job's progress
 * is. The word of the finished contour is the whole of its explanation (no title: the box takes no pointer). A tap changes
 * no entry – what is selected is none – so the first tap of a double tap moves neither the box nor the room.
 */

const legend = (page: Page) => page.getByTestId('stage-legend');
const cam = (page: Page) => camRoot(page);

/** The ids of what the legend lists, in order (the last is the grid) */
const ids = (page: Page) =>
  legend(page)
    .locator(':scope > li')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-legend')));

/** The lines of the material a program has on the table; the five colours of the toolpath add how far a job has come */
const MATERIAL = ['rapid', 'air', 'cut'];
const TOOLPATH = [...MATERIAL, 'done', 'current'];

async function openCam(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await expect(camCard(page)).toBeVisible();
}

/** A part of its own in the drawing workspace */
const plate = (page: Page, x: number, w = 30, h = 20) =>
  drawShape(page, 'Rechteck', {
    'Breite (mm)': String(w),
    'Höhe (mm)': String(h),
    'X links (mm)': String(x),
    'Y unten (mm)': '40',
  });

/** The part whose row is `n`, alone in the selection (a tap on the name of the one that is selected would let go of it) */
async function pick(page: Page, n: number) {
  // (the list lies in the parts window, mounted only while it is open)
  const name = (await openParts(page)).getByRole('button', { name: new RegExp(`^${n}\\. `) });
  if ((await name.getAttribute('aria-pressed')) !== 'true') await name.click();
  await expect(name).toHaveAttribute('aria-pressed', 'true');
}

/** The eye of the part in row `n` (1-based) */
async function eye(page: Page, n: number) {
  await (
    await openParts(page)
  )
    .getByTestId('cam-eye')
    .nth(n - 1)
    .click();
}

/** A colour for the part in row `n` ('a'–'d') */
async function colour(page: Page, n: number, id: 'a' | 'b' | 'c' | 'd') {
  await pick(page, n);
  await (await field(page, 'Farbe')).selectOption(id);
}

/** "Von beiden Seiten fräsen", on or off (the drawing's, on the tab "Zeichnung" of the properties window) */
async function bothSides(page: Page, on: boolean) {
  await (await field(page, 'Von beiden Seiten fräsen')).setChecked(on);
}

/** The part in row `n` cut from the back (its own choice, in the options of the part selected alone) */
async function fromTheBack(page: Page, n: number) {
  await pick(page, n);
  await (await field(page, `Seite Kontur ${n}`)).selectOption('back');
}

/**
 * The drawing with everything the legend can name from the drawing: five parts – the first a gear (its cut leaves stretches:
 * the finished contour has a line), four of them in the colours A–D, the fifth hidden – and the second cut from the back of a
 * two-sided part; a program lies on the table.
 */
async function everything(page: Page) {
  await openCam(page);
  await drawShape(page, 'Zahnrad');
  for (const x of [60, 110, 160, 210]) await plate(page, x);
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(5);
  for (const [n, id] of [
    [1, 'a'],
    [2, 'b'],
    [3, 'c'],
    [4, 'd'],
  ] as const) {
    await colour(page, n, id);
  }
  await eye(page, 5);
  await bothSides(page, true);
  await fromTheBack(page, 2);
  // (the windows are away: they lie over the picture, and what is measured here is the picture's)
  await closeDrawers(page);
  await restingTable(page);
}

/** What a measure of the picture says, relative to the picture's own box */
async function layout(page: Page) {
  return page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('[data-testid="stage-legend"]')!;
    const picture = document.querySelector<HTMLElement>('.stage-canvas')!;
    const cluster = document.querySelector<HTMLElement>('[data-testid="view-cluster"]');
    const p = picture.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    const rel = (r: DOMRect) => ({
      left: r.left - p.left,
      top: r.top - p.top,
      right: r.right - p.left,
      bottom: r.bottom - p.top,
    });
    const items = [...list.querySelectorAll<HTMLElement>(':scope > li')];
    return {
      picture: { width: p.width, height: p.height },
      legend: rel(l),
      // the buttons of the view: each one's box
      buttons: cluster
        ? [...cluster.querySelectorAll('button')].map((b) => rel(b.getBoundingClientRect()))
        : [],
      rows: new Set(items.map((li) => Math.round(li.getBoundingClientRect().top))).size,
      fontSize: getComputedStyle(list).fontSize,
      clipped: items.filter((li) => li.scrollWidth > li.clientWidth + 1).length,
      target: getComputedStyle(document.documentElement).getPropertyValue('--target').trim(),
    };
  });
}

type Layout = Awaited<ReturnType<typeof layout>>;

/** The box lies in the picture, in 14 px text, nothing of it cut, and keeps clear of every button of the view */
function expectOrdered(m: Layout, room: number, what: string) {
  const { legend: box, picture } = m;
  expect(m.fontSize, `${what}: 14 px text`).toBe('14px');
  expect(box.left, `${what}: inside, left`).toBeGreaterThanOrEqual(0);
  expect(box.top, `${what}: inside, top`).toBeGreaterThanOrEqual(0);
  expect(box.right, `${what}: inside, right`).toBeLessThanOrEqual(picture.width);
  expect(box.bottom, `${what}: inside, bottom`).toBeLessThanOrEqual(picture.height);
  expect(m.clipped, `${what}: no entry cut`).toBe(0);
  // what the fit keeps free at the top – nothing of the legend may lie below it
  expect(box.bottom, `${what}: within the room of the fit (${room})`).toBeLessThanOrEqual(room);
  for (const b of m.buttons) {
    const apart =
      box.right <= b.left - 8 || b.right <= box.left || box.bottom <= b.top || b.bottom <= box.top;
    expect(apart, `${what}: clear of a button of the view`).toBe(true);
  }
  // the column of buttons stands at the right edge: the box ends at least 8 px before the first of them
  if (m.buttons.length > 0) {
    const first = Math.min(...m.buttons.map((b) => b.left));
    expect(box.right, `${what}: ends 8 px before the buttons`).toBeLessThanOrEqual(first - 8);
  }
}

/** A cutter of its own for part `n` (the entry of the result then names each part's cutter: another word and another width) */
const ownCutter = async (page: Page, n: number, tool = 't3') => {
  await pick(page, n);
  await (await field(page, `Werkzeug von Teil ${n}`)).selectOption(tool);
};

/* ---------- which entries, in which state ---------- */

test('lists the lines of the drawing as they come: nothing drawn, a part, no program, a hidden part, a colour, the back', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openCam(page);
  // nothing drawn: the grid's size alone, as before
  expect(await ids(page)).toEqual(['grid']);
  await expect(legend(page)).toHaveAccessibleName('Legende');

  // a plain rectangle cut outside: the line of the drawing and the selection are named, and – a program lies on the table – the
  // lines of the material. No finished contour: the part is the rectangle, there is no line of it on the picture – and no word
  // for one. Nothing runs: `gefahren` and `aktuell` colour nothing
  await plate(page, 0);
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', ...MATERIAL, 'grid']);
  await expect(legend(page).locator('[data-legend="drawn"]')).toHaveText('Zeichnung');
  await expect(legend(page).locator('[data-legend="selected"]')).toHaveText('ausgewählt');

  // the same part cut inside: its corners are rounded by the cutter, the finished contour has a line – and its word, in full
  await (await partKind(cam(page), 1)).selectOption({ label: 'Innen' });
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', 'result', ...MATERIAL, 'grid']);
  await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
    'Fertige Kontur (Fräser Ø 8 mm)',
  );
  // (nothing is the explanation of a line but its word: the box takes no pointer, a title would be reached by nobody)
  await expect(legend(page).locator('[title]')).toHaveCount(0);

  // cut as nothing: no program – the drawing's lines stay named, the toolpath's colours and the finished contour go
  await (await partKind(cam(page), 1)).selectOption({ label: 'Nicht fräsen' });
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', 'grid']);
  await (await partKind(cam(page), 1)).selectOption({ label: 'Außen' });
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', ...MATERIAL, 'grid']);

  // a hidden part is named only while one is hidden – with the only part hidden the line of the drawing is the dotted one
  await eye(page, 1);
  await expect.poll(() => ids(page)).toEqual(['hidden', 'grid']);
  await expect(legend(page).locator('[data-legend="hidden"]')).toHaveText('ausgeblendet');
  await plate(page, 60);
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', 'hidden', ...MATERIAL, 'grid']);
  await eye(page, 1);
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', ...MATERIAL, 'grid']);

  // the colour groups in use: the word, and the letter of each – the letter is the carrier
  await colour(page, 1, 'c');
  await expect.poll(() => ids(page)).toEqual(['drawn', 'selected', 'groups', ...MATERIAL, 'grid']);
  const groups = legend(page).locator('[data-legend="groups"]');
  await expect(groups).toContainText('Farbgruppen');
  await expect(groups).toContainText('C');
  await expect(groups.getByRole('img', { name: 'Farbe C, Türkis' })).toHaveCount(1);
  await colour(page, 2, 'a');
  await expect(groups.locator('[data-legend-group]')).toHaveText(['A', 'C']);
  // the entry of the groups makes no row taller than the others (it did, by 4 px: the box jumped when the first colour was given),
  // and the swatches are the lines they name – 2 px for the thin drawn line and the groups', 3 for the selection's
  const boxes = await legend(page)
    .locator(':scope > li')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(boxes).size, `every entry is as high as the others: ${boxes}`).toBe(1);
  const swatch = (selector: string) =>
    legend(page)
      .locator(selector)
      .first()
      .evaluate((e) => e.getBoundingClientRect().height);
  expect(await swatch('[data-legend="drawn"] > i')).toBe(2);
  expect(await swatch('[data-legend="selected"] > i')).toBe(3);
  expect(await swatch('[data-legend-group] > i')).toBe(2);
  // a coloured part that is hidden is drawn grey on the table, so its colour is not on the picture
  await eye(page, 2);
  await expect(groups.locator('[data-legend-group]')).toHaveText(['C']);
  await eye(page, 2);

  // the back of a two-sided part
  await bothSides(page, true);
  await fromTheBack(page, 1);
  await expect.poll(() => ids(page)).toContain('back');
  await expect(legend(page).locator('[data-legend="back"]')).toHaveText('Rückseite');
  expect(await ids(page)).toEqual(['drawn', 'selected', 'back', 'groups', ...MATERIAL, 'grid']);
  // the part cut from the back is in colour C, and the picture draws its dashed line in it: so is the swatch of the back
  await expect(legend(page).locator('[data-legend="back"] > i')).toHaveAttribute('data-color', 'c');
});

test('names the finished contour where a line of it is on the picture: one cutter in its size, several in other words, none where there is none', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const result = legend(page).locator('[data-legend="result"]');
  await openCam(page);
  // a gear cut outside: every gap has a fillet at its root
  await drawShape(page, 'Zahnrad');
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 8 mm)');
  // a part of another cutter's that leaves a line too: the cutters differ, so each has its radius
  await plate(page, 120, 40, 30);
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 8 mm)');
  await (await partKind(cam(page), 2)).selectOption({ label: 'Innen' });
  await ownCutter(page, 2);
  await expect(result).toHaveText('Fertige Kontur (Radius je Fräser)');
  // the plate cut outside leaves no line (a convex rectangle is its own contour): the gear's cutter alone is named again
  await (await partKind(cam(page), 2)).selectOption({ label: 'Außen' });
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 8 mm)');
  // nothing left that has a line: no word
  await eye(page, 1);
  await expect(result).toHaveCount(0);
  await eye(page, 1);
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 8 mm)');
});

test('names gefahren and aktuell in the drawing workspace only while a job’s progress is on the picture', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openDemo(page);
  // a program lies on the table and nothing runs: the Job names all five colours, as it always did
  await goTo(page, 'Job');
  expect(await ids(page)).toEqual([...TOOLPATH, 'grid']);
  // … the drawing workspace over the same program names the three of the material, the others colour nothing there (the demo
  // has a drawing of its own: its lines come first)
  await goTo(page, 'CAM');
  await expect.poll(() => ids(page)).toContain('cut');
  expect(await ids(page)).toEqual(expect.arrayContaining(MATERIAL));
  expect(await ids(page)).not.toContain('done');
  expect(await ids(page)).not.toContain('current');
  // a job under way: how far it has come is painted on the table, so it is named
  await startJob(page);
  await goTo(page, 'CAM');
  await expect.poll(() => ids(page)).toEqual(expect.arrayContaining(TOOLPATH));
  expect((await ids(page)).slice(-6)).toEqual([...TOOLPATH, 'grid']);
});

test('keeps the other places as they were – only the toolpath’s colours and the grid – whatever the drawing holds', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await everything(page);
  expect(await ids(page)).toEqual([
    'drawn',
    'selected',
    'hidden',
    'back',
    'groups',
    'result',
    ...MATERIAL,
    'grid',
  ]);

  // the drawing's parts, colours and sides are still in the store: the picture of the Job does not name them
  await goTo(page, 'Job');
  expect(await ids(page)).toEqual([...TOOLPATH, 'grid']);
  await expect(legend(page).locator('[data-legend="rapid"]')).toHaveText('Eilgang');
  await expect(legend(page).locator('[data-legend="air"]')).toHaveText('über Z0');
  await expect(legend(page).locator('[data-legend="cut"]')).toHaveText('im Material');
  await expect(legend(page).locator('[data-legend="done"]')).toHaveText('gefahren');
  await expect(legend(page).locator('[data-legend="current"]')).toHaveText('aktuell');
  await expect(legend(page)).not.toHaveAttribute('data-cluster', '');

  await goTo(page, 'Einrichten');
  expect(await ids(page)).toEqual([...TOOLPATH, 'grid']);

  await goTo(page, 'Fräsen');
  await stageMode(page, 'Tisch').click();
  expect(await ids(page)).toEqual([...TOOLPATH, 'grid']);

  // and back in the drawing workspace they are named again
  await goTo(page, 'CAM');
  await expect
    .poll(() => ids(page))
    .toEqual(['drawn', 'selected', 'hidden', 'back', 'groups', 'result', ...MATERIAL, 'grid']);
});

test('is moved by no tap: the selection changes no entry, no box, no room – the first tap of a double tap included', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openCam(page);
  await drawShape(page, 'Zahnrad');
  const fitted = await restingTable(page);
  const before = await layout(page);
  const idsBefore = await ids(page);
  const table = page.getByTestId('table-view');
  // let go of the selection and take it up again, by the row's name
  await selectNoParts(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  expect(await ids(page)).toEqual(idsBefore);
  expect((await layout(page)).legend).toEqual(before.legend);
  await pick(page, 1);
  await expect(table).toHaveAttribute('data-drawing-selected', /.+/);
  expect(await ids(page)).toEqual(idsBefore);
  expect((await layout(page)).legend).toEqual(before.legend);

  // … and by a double tap on the table: it is the fitted view, so the double tap zooms in (the first tap selects, the second takes
  // it back – the legend is the same before, between and after, and the fit it compares with is the one it was made with)
  await selectNoParts(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await closeDrawers(page);
  const at = await tableSpot(page, { x: 24, y: 24 });
  expect(await onStage(page, at)).toBe(true);
  await page.mouse.dblclick(at.x, at.y);
  const zoomed = await rested(page, () => tableGeometry(page));
  expect(zoomed.scale, 'the double tap zoomed in – it did not fit what was fitted').toBeGreaterThan(
    fitted.scale * 1.3,
  );
  expect(await ids(page)).toEqual(idsBefore);
  expect((await layout(page)).legend).toEqual(before.legend);
});

/** A 40 × 30 pocket at the work zero, cut with the 6 mm cutter: its four corners have a stretch of the finished contour */
async function pocket(page: Page) {
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '30' });
  await (await partKind(cam(page), 1)).selectOption('pocket');
  await (await openProperties(page, 'drawing'))
    .locator('[data-find="cam-tool"] select')
    .selectOption('t3');
  await closeDrawers(page);
  await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
    'Fertige Kontur (Fräser Ø 6 mm)',
  );
}

test('does not blink while a finger holds the only part that has a line: the entry stays, the same words, until the finger lets go and after', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await pocket(page);
  const table = page.getByTestId('table-view');
  const result = legend(page).locator('[data-legend="result"]');
  await expect.poll(() => table.getAttribute('data-drawing-result')).not.toBeNull();
  const g = await restingTable(page);
  const idsBefore = await ids(page);
  const boxBefore = (await layout(page)).legend;
  // the part is tapped on its bottom line, then pressed there and carried
  const tap = await tableSpot(page, { x: 10, y: 0 });
  expect(await onStage(page, tap)).toBe(true);
  await page.mouse.click(tap.x, tap.y);
  await expect(table).toHaveAttribute('data-drawing-selected', /.+/);
  await page.mouse.move(tap.x, tap.y);
  await page.mouse.down();
  await page.mouse.move(tap.x + 6, tap.y);
  await page.mouse.move(tap.x + 6 + 12 * g.scale, tap.y - 20 * g.scale, { steps: 6 });
  // held: the part that moves has no line (the table says so) – and the legend still names it, in the same words and the same box
  await expect.poll(() => table.getAttribute('data-drawing-result')).toBeNull();
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 6 mm)');
  expect(await ids(page)).toEqual(idsBefore);
  expect((await layout(page)).legend).toEqual(boxBefore);
  await page.mouse.move(tap.x + 6 + 14 * g.scale, tap.y - 22 * g.scale, { steps: 4 });
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 6 mm)');
  await page.mouse.up();
  // let go: the line is back where the part lies now, and the legend is as it was
  await expect.poll(() => table.getAttribute('data-drawing-result')).not.toBeNull();
  await expect(result).toHaveText('Fertige Kontur (Fräser Ø 6 mm)');
  expect(await ids(page)).toEqual(idsBefore);
});

for (const [name, size] of [
  ['the viewport of the project', null],
  ['an iPad upright, 820 × 1180', { width: 820, height: 1180 }],
] as const) {
  test(`the room does not hang on the zoom: gear and four colour groups, the legend’s box lies within it at every grid size – ${name}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    if (size) await page.setViewportSize(size);
    await openCam(page);
    await drawShape(page, 'Zahnrad');
    for (const x of [60, 110, 160]) await plate(page, x);
    for (const [n, id] of [
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
      [4, 'd'],
    ] as const) {
      await colour(page, n, id);
    }
    // a tall part decides the fit, so the room at the top is what is measured – upright the picture is tall, so the part is too
    const tallBy = size ? 700 : 220;
    await drawShape(page, 'Rechteck', {
      'Breite (mm)': '20',
      'Höhe (mm)': String(tallBy),
      'X links (mm)': '260',
      'Y unten (mm)': '0',
    });
    // (the windows lie over the picture: what is measured here is the picture's)
    await closeDrawers(page);
    await restingTable(page);
    const cluster = page.getByTestId('view-cluster');
    const grid = legend(page).locator('[data-legend="grid"]');
    const first = await fittedRoom(page, { x: 270, y: tallBy + 4 });
    // Measured (Layout M; the picture is 1060 px wide at 1138, 1202 at 1280 and 742 at 820): this drawing's entries are one row at the
    // desktop's width and two at the tablet's and upright, so the room is the 64 px every place keeps – the three rows and the box's
    // own room (88) are reached by the fullest state of all (`lies inside the picture …`, upright). The room is read from the fit,
    // and the grid's line is zoomed through its sizes below: it must never lie lower than that room.
    const m = await layout(page);
    console.log(
      `${test.info().project.name} ${name}: ${m.rows} rows at rest, room of the fit ${first.room.toFixed(1)}`,
    );
    expect(first.room, `${m.rows} rows at rest: the room of the fit`).toBeGreaterThanOrEqual(
      roomOf(m) - 1,
    );
    if (!size) {
      expect(m.rows).toBeLessThanOrEqual(2);
      expect(first.room).toBeLessThanOrEqual(66);
    } else {
      expect(first.room).toBeLessThanOrEqual(90);
    }
    // The box with the line of the grid as the table writes it – and zoomed out, in and in again with every other size the line says:
    // it never lies lower than the room the fit keeps, and the fit asked from there keeps the same
    const sizes = new Set([await grid.textContent()]);
    const step = async (name: 'Verkleinern' | 'Vergrößern', times: number) => {
      for (let i = 0; i < times; i++) {
        await cluster.getByRole('button', { name }).click();
        await restingTable(page);
        const now = await layout(page);
        sizes.add(await grid.textContent());
        expect(
          now.legend.bottom,
          `the box (${now.rows} rows, "${await grid.textContent()}") lies within the room ${first.room}`,
        ).toBeLessThanOrEqual(first.room);
      }
    };
    await step('Verkleinern', 3);
    const out = await fittedRoom(page, { x: 270, y: tallBy + 4 });
    await step('Vergrößern', 8);
    const closer = await fittedRoom(page, { x: 270, y: tallBy + 4 });
    expect(sizes.size, `the grid said more than one size: ${[...sizes]}`).toBeGreaterThan(1);
    for (const r of [out.room, closer.room]) expect(Math.abs(r - first.room)).toBeLessThan(0.6);
  });
}

/* ---------- where it lies ---------- */

/**
 * The room the fit keeps for a legend of that many rows (`legendRoomFor`): 64 px for one or two, 88 for three. Right only
 * where the rows do not hang on the width of the grid's line: the fullest state is three rows at the width of a tablet and
 * two, with room to spare, at a desktop's – the states that use it
 */
const roomOf = (m: Layout) => (m.rows <= 2 ? 64 : 88);

for (const [name, size] of [
  ['the viewport of the project', null],
  ['an iPad upright, 820 × 1180', { width: 820, height: 1180 }],
] as const) {
  test(`lies inside the picture, in 14 px, clear of the buttons of the view, within the room of the fit – ${name}`, async ({
    page,
  }, info) => {
    test.setTimeout(150_000);
    if (size) await page.setViewportSize(size);

    // a plain rectangle and its program: one row, the entries that are there most of the time
    await openCam(page);
    await plate(page, 0);
    await restingTable(page);
    expect(await ids(page)).toEqual(['drawn', 'selected', ...MATERIAL, 'grid']);
    const plain = await layout(page);
    expectOrdered(plain, 64, 'a part with its program');
    expect(plain.rows, 'a part with its program: one row').toBe(1);
    // … a gear, whose finished contour has a line: it is named, in two rows – the 64 px every other place keeps
    await drawShape(page, 'Zahnrad', { 'X links (mm)': '60', 'Y unten (mm)': '40' });
    await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
      'Fertige Kontur (Fräser Ø 8 mm)',
    );
    await restingTable(page);
    const gear = await layout(page);
    expectOrdered(gear, 64, 'a gear, its program and its finished contour');
    expect(gear.rows, 'a gear with its program: at most two rows').toBeLessThanOrEqual(2);
    // … and with another cutter on a part that leaves a line too: named for each part's cutter – the longer words
    await plate(page, 130, 40, 30);
    await (await partKind(cam(page), 3)).selectOption({ label: 'Innen' });
    await ownCutter(page, 3);
    await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
      'Fertige Kontur (Radius je Fräser)',
    );
    await closeDrawers(page);
    await restingTable(page);
    const many = await layout(page);
    expectOrdered(many, 64, 'a gear and a pocket of another cutter, their program');
    expect(many.rows).toBeLessThanOrEqual(2);

    // every state the drawing can name, with the finished contour of the gear: the room is the box's, 64 px for two rows
    await everything(page);
    await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
      'Fertige Kontur (Fräser Ø 8 mm)',
    );
    const all = await layout(page);
    expectOrdered(all, roomOf(all), 'everything the drawing names');
    expect(all.rows).toBeLessThanOrEqual(3);
    // (a two-sided job is one cutter's: with a cutter of its own on a part there is no program – and no line – so the sides go first)
    await bothSides(page, false);
    await (await partKind(cam(page), 4)).selectOption({ label: 'Innen' });
    await ownCutter(page, 4);
    await expect(legend(page).locator('[data-legend="result"]')).toHaveText(
      'Fertige Kontur (Radius je Fräser)',
    );
    await closeDrawers(page);
    await restingTable(page);
    const manyAll = await layout(page);
    expectOrdered(
      manyAll,
      roomOf(manyAll),
      'everything but the back, with the contour of each cutter',
    );
    expect(manyAll.rows).toBeLessThanOrEqual(3);
    const line = (what: string, m: Layout) =>
      `${what}: ${m.rows} rows, box ${Math.round(m.legend.right - m.legend.left)} × ${Math.round(m.legend.bottom - m.legend.top)} px, bottom at ${Math.round(m.legend.bottom)} of ${Math.round(m.picture.width)} × ${Math.round(m.picture.height)}, ends ${Math.round(Math.min(...m.buttons.map((b) => b.left)) - m.legend.right)} px before the buttons`;
    for (const [what, m] of [
      ['a part, its program', plain],
      ['a gear, its program, its finished contour', gear],
      ['a gear and a pocket of another cutter', many],
      ['everything the drawing names', all],
      ['everything but the back, contour of each cutter', manyAll],
    ] as const) {
      info.annotations.push({ type: 'measured', description: line(what, m) });
      console.log(`${info.project.name} ${name} – ${line(what, m)}`);
    }

    // the other places: today's entries only – two rows at most, 64 px
    await goTo(page, 'Job');
    expect(await ids(page)).toEqual([...TOOLPATH, 'grid']);
    const job = await layout(page);
    expectOrdered({ ...job, buttons: [] }, 64, 'the Job');
    info.annotations.push({
      type: 'measured',
      description: `the Job: ${job.rows} rows, bottom at ${Math.round(job.legend.bottom)}`,
    });
    console.log(
      `${info.project.name} ${name} – the Job: ${job.rows} rows, box ${Math.round(job.legend.right - job.legend.left)} × ${Math.round(job.legend.bottom - job.legend.top)}, bottom at ${Math.round(job.legend.bottom)}`,
    );
  });
}

/** Where the fit puts the top of a tall part's toolpath below the picture's top – the room it kept – after "Einpassen" */
async function fittedRoom(page: Page, top: { x: number; y: number }) {
  await page
    .getByTestId('view-cluster')
    .getByRole('button', { name: 'Einpassen', exact: true })
    .click();
  const fitted = await restingTable(page);
  const at = await tableSpot(page, top);
  return { room: at.y - fitted.box.y, fitted, at };
}

test('the fit keeps the legend’s room: 64 px at the top for one or two rows – in the drawing workspace as in the Job – and the box’s own where it is three', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openCam(page);
  // a tall part: its height decides the fit, so the room at the top is what is measured
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '200' });
  await restingTable(page);
  // what is fitted is the toolpath around the part: the cutter's radius (T1, Ø 8) beyond its top and its foot
  const { room, fitted } = await fittedRoom(page, { x: 20, y: 204 });
  const bottom = await tableSpot(page, { x: 20, y: -4 });
  // its top edge lies on the 64 px (the same as the Job's, and as before the legend named more), its foot on the 32 px
  expect(room).toBeGreaterThanOrEqual(63);
  expect(room).toBeLessThanOrEqual(66);
  expect(fitted.box.y + fitted.box.height - bottom.y).toBeGreaterThanOrEqual(31);
  // and the legend – one row here: a part and its program – lies above it
  const m = await layout(page);
  expect(m.legend.bottom).toBeLessThanOrEqual(room);
  expect(m.rows).toBeLessThanOrEqual(2);

  // the fullest state – a gear's contour, four colour groups, a hidden part, the back of a two-sided part – and a tall part
  // beside them: the room is what the legend's box needs (64 px where it is two rows, as at the width of a desktop; 88 where it
  // is three, as at the width of a tablet), and the part lies below the box – at every zoom the grid's line is written in
  await everything(page);
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '20',
    'Höhe (mm)': '220',
    'X links (mm)': '260',
    'Y unten (mm)': '0',
  });
  await restingTable(page);
  const all = await layout(page);
  const tall = await fittedRoom(page, { x: 270, y: 224 });
  expect(tall.room).toBeGreaterThanOrEqual(roomOf(all) - 1);
  expect(tall.room).toBeLessThanOrEqual(roomOf(all) + 2);
  expect(all.legend.bottom).toBeLessThanOrEqual(tall.room);
  // a zoom changes the grid's words and nothing of the room: the fit asked again gives the same
  const cluster = page.getByTestId('view-cluster');
  await cluster.getByRole('button', { name: 'Vergrößern' }).click();
  await cluster.getByRole('button', { name: 'Vergrößern' }).click();
  await restingTable(page);
  const again = await fittedRoom(page, { x: 270, y: 224 });
  expect(Math.abs(again.room - tall.room)).toBeLessThan(0.6);

  // the Job keeps what it always had: the same program, fitted with 64 px at the top – no more
  await goTo(page, 'Job');
  await restingTable(page);
  await page.getByRole('button', { name: 'Einpassen', exact: true }).click();
  const job = await restingTable(page);
  const jobTop = (await tableSpot(page, { x: 270, y: 224 })).y - job.box.y;
  expect(jobTop).toBeGreaterThanOrEqual(63);
  expect(jobTop).toBeLessThanOrEqual(66);
});

test('the view after drawing three plates is the fitted view, and no plate lies under the legend', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openApp(page);
  await drawThreePlates(page);
  const drawn = await restingTable(page);
  await page
    .getByTestId('view-cluster')
    .getByRole('button', { name: 'Einpassen', exact: true })
    .click();
  const fitted = await restingTable(page);
  // a view made by the drawing is the one "Einpassen" makes – so a double tap zooms in first (`e2e/arrange.spec.ts`,
  // `e2e/measure.spec.ts`), and does not fit what is fitted
  expect(Math.abs(fitted.scale - drawn.scale)).toBeLessThan(0.01);
  // the third plate (60…110 × 100…110, its toolpath 4 mm beyond) is the topmost: it lies below the box of the legend
  const top = await tableSpot(page, { x: 85, y: 114 });
  const m = await layout(page);
  expect(top.y - fitted.box.y).toBeGreaterThanOrEqual(m.legend.bottom);
});

test('a part that grows up into the legend’s box by its fields fits the view anew: after no edit does a part lie under the box, and the view is the fitted one', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openCam(page);
  await drawShape(page, 'Zahnrad');
  // The box is one row (38 px) at the width of both projects now that the picture is wide (Layout M; two rows, 61 px, beside the
  // panel). A view that holds the part in sight and clear of the box STAYS – so each edit below lifts the plate by exactly what puts
  // its toolpath 20 px from the picture's top on a view that stays (under the box, inside the picture). The fit that follows is the
  // rule at work: a view that stayed would show the scale unchanged and the part under the box.
  let y = 100;
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '20',
    'X links (mm)': '20',
    'Y unten (mm)': String(y),
  });
  await closeDrawers(page);
  const fit = async () => {
    await page
      .getByTestId('view-cluster')
      .getByRole('button', { name: 'Einpassen', exact: true })
      .click();
    return restingTable(page);
  };
  await fit();
  /** The top of the selected plate's toolpath (the cutter T1, Ø 8, reaches 4 mm beyond its upper edge) in px below the picture's top */
  const reach = async () => {
    const g = await restingTable(page);
    const maxV = Number(
      ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '').split(
        ',',
      )[3],
    );
    return { g, top: g.originY - maxV * g.scale - 4 * g.scale };
  };
  const seen: string[] = [];
  for (let k = 0; k < 3; k++) {
    const before = await reach();
    const box = await layout(page);
    expect(
      before.top,
      `the fit keeps the room (${box.legend.bottom} px box)`,
    ).toBeGreaterThanOrEqual(box.legend.bottom);
    // the lift that would put the toolpath at 20 px – under the box (38) – on the view as it stands
    y += (before.top - 20) / before.g.scale;
    await setField(page, 'Y unten (mm)', y.toFixed(2).replace('.', ','));
    await closeDrawers(page);
    await expect.poll(async () => (await restingTable(page)).scale).not.toBe(before.g.scale);
    const after = await reach();
    const boxAfter = await layout(page);
    seen.push(
      `${k}: scale ${before.g.scale.toFixed(3)} → ${after.g.scale.toFixed(3)}, toolpath top ${before.top.toFixed(1)} → ${after.top.toFixed(1)}, box bottom ${boxAfter.legend.bottom.toFixed(1)}`,
    );
    expect(after.g.scale, `the view was fitted anew: ${seen.join('; ')}`).toBeLessThan(
      before.g.scale - 0.01,
    );
    expect(after.top, `no part under the box: ${seen.join('; ')}`).toBeGreaterThanOrEqual(
      boxAfter.legend.bottom,
    );
    // …and the view the edit left is the one "Einpassen" makes
    const resting = await restingTable(page);
    const fitted = await fit();
    expect(Math.abs(fitted.scale - resting.scale), seen.join('; ')).toBeLessThan(0.01);
  }
  console.log(`${test.info().project.name}: ${seen.join(' | ')}`);
});

test('a part dropped under the legend’s box by a drag: the view stays while the finger holds it, and fits anew on release – the part then lies below the box', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openApp(page);
  await drawThreePlates(page);
  const before = await restingTable(page);
  // the third plate (60…110 × 100…110) lies at the top and is the one selected: press on its lower line at a quarter of its width
  const from = await tableSpot(page, { x: 72.5, y: 100 });
  const plateTop = async () => {
    const g = await tableGeometry(page);
    const maxV = Number(
      ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '').split(
        ',',
      )[3],
    );
    return { g, top: g.originY - maxV * g.scale };
  };
  const start = await plateTop();
  const box = await layout(page);
  expect(start.top, 'the plate starts below the box').toBeGreaterThanOrEqual(box.legend.bottom);
  // (no double tap: the press comes after the time a second tap of a pair needs)
  await page.waitForTimeout(400);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 50, { steps: 14 });
  // held: the picture is the finger's – the plate follows it up under the box, the view does not move
  const held = await plateTop();
  // (the plate's toolpath – the cutter's radius, 4 mm, beyond its upper edge – is what the view's rule asks about: it lies under the
  // box and still inside the picture, so a view that stays leaves it there; a drag of 70 px would put it outside the picture, which
  // fits anew on any build)
  const reach = held.top - 4 * held.g.scale;
  expect(reach, 'held: the plate’s toolpath lies under the box, inside the picture').toBeLessThan(
    box.legend.bottom,
  );
  expect(reach).toBeGreaterThan(0);
  expect(Math.abs(held.g.scale - before.scale)).toBeLessThan(0.001);
  await page.mouse.up();
  // released: the program is made anew and the view with it – the plate no longer lies under the box
  await expect
    .poll(async () => (await plateTop()).top, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(box.legend.bottom);
  const after = await restingTable(page);
  expect(after.scale, 'the view fitted anew: further out').toBeLessThan(before.scale);
});

/* ---------- the colours ---------- */

const rgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** The colour a swatch is drawn in, as [r, g, b] */
async function swatchColour(swatch: Locator) {
  return swatch.evaluate((el) => {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(el).backgroundColor)!;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  });
}

test('the violet swatch of "ausgewählt" is the colour of the selected outline on the canvas, pixel for pixel', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '80', 'Höhe (mm)': '40' });
  await restingTable(page);
  const swatch = legend(page).locator('[data-legend="selected"] > i');
  const wanted = await swatchColour(swatch);
  // it is the token of the selection, not a colour of its own
  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--stage-select').trim(),
  );
  expect(wanted).toEqual(rgb(token));

  // a quarter along the left side of the selected rectangle (the handles sit at the corners and the middles of the sides,
  // the tabs in the middle of a side): a horizontal scan across the line, device pixels of the canvas
  const g = await tableGeometry(page);
  const spot = await tableSpot(page, { x: 0, y: 10 });
  const found = await page.getByTestId('stage-canvas').evaluate(
    (canvas: HTMLCanvasElement, at) => {
      const ctx = canvas.getContext('2d')!;
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      const x0 = Math.round((at.x - at.left - 8) * scale);
      const y = Math.round((at.y - at.top) * scale);
      const width = Math.round(16 * scale);
      const data = ctx.getImageData(x0, y, width, 1).data;
      const row: number[][] = [];
      for (let i = 0; i < width; i++) row.push([data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]);
      return row;
    },
    { x: spot.x, left: g.box.x, y: spot.y, top: g.box.y },
  );
  // (a line is antialiased: where the picture is drawn at a fraction of a pixel the full pixels of it are a level off the token's
  // colour – one in green on a desktop – so "the colour" is a pixel within 2 levels of the swatch's; the nearest other colour
  // of the picture, the text colour, is far away)
  const near = (p: number[]) => p.every((v, k) => Math.abs(v - wanted[k]!) <= 2);
  const hits = found.filter(near);
  expect(
    hits.length,
    `a pixel of the outline is within 2 levels of rgb(${wanted.join(', ')}); the scan found ${JSON.stringify(found)}`,
  ).toBeGreaterThan(0);
});

test('the swatch of each colour group is the colour of its token, and its letter says the group', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openCam(page);
  await plate(page, 0);
  await plate(page, 60);
  await plate(page, 110);
  await colour(page, 1, 'b');
  await colour(page, 2, 'd');
  await colour(page, 3, 'a');
  const groups = legend(page).locator('[data-legend="groups"]');
  // in the order of the groups, not of the parts
  await expect(groups.locator('[data-legend-group]')).toHaveText(['A', 'B', 'D']);
  for (const id of ['a', 'b', 'd']) {
    const token = await page.evaluate(
      (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
      `--stage-group-${id}`,
    );
    expect(await swatchColour(groups.locator(`[data-legend-group="${id}"] > i`)), id).toEqual(
      rgb(token),
    );
  }
});
