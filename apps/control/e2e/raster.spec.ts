import { expect, test, type Page } from '@playwright/test';
import {
  camRoot,
  camScroller,
  closeDrawers,
  drawShape,
  expectReadableHint,
  groupRows,
  inReach,
  openApp,
  openCam,
  openParts,
  openProperties,
  rested,
  tableGeometry,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * "Raster": copies of the selection in columns and rows, with ghosts on the table while the numbers are typed
 * (`data-drawing-preview` tells the plan, the canvas shows it), one step when applied, nothing selected afterwards,
 * and a refusal that names the numbers. A circle of 20 mm is the part: a grid of holes is a circle and a raster.
 *
 * LAYOUT M (Stage 3.2): the fold "Raster" – its fields, its count and its refusals, the fixed place of "Anwenden" and "Abbrechen" – is the last fold
 * of the card of the PROPERTIES window, tab "Teil" (`openProperties`); the rows of the parts are in the PARTS window (`openParts`), mounted while it is
 * open. One window at a time (a case that needs the list looks at it and goes back to the window of the raster), and a window over the table takes a
 * wheel turn that lands on it, so `closeDrawers` comes before the wheel: the draft of the raster is a state of the store, the window can be away while
 * the table is zoomed.
 *
 * STAGE 3.3: the raster is ONE rigid group – after "Anwenden" the parts window lists ONE group row (`listedGroup`), nothing is selected, and the pieces are
 * looked at one by one only after "Gruppierung aufheben" (a tap on a piece takes the whole group). The group's own cases are in `e2e/selection.spec.ts`.
 *
 * KEPT: the fixed place of "Anwenden" and "Abbrechen" (0 px over 11 states) – measured in the properties window, relative to the head of the fold.
 * Void and DELETED with Layout M (decision 11: no 800 × 600 screen, no sheet in the CAM): "on the machine screen (800 × 600): the fields and the button are
 * in reach in the sheet, and the ghosts show on the picture above it". REWRITTEN in the new form: the fields and the buttons are in reach in the properties
 * window's scroller, the ghosts show on the picture while the window lies over it, and the buttons keep their place for a refusal in words.
 */

const table = (page: Page) => page.getByTestId('table-view');
const preview = async (page: Page) => {
  const text = await table(page).getAttribute('data-drawing-preview');
  return text === null ? null : (JSON.parse(text) as Record<string, unknown>);
};
const selectedBox = async (page: Page) =>
  ((await table(page).getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);

async function openDrawing(page: Page) {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis');
  const cam = camRoot(page);
  // the card of the selection is in the properties window, which stays open – the raster is its last fold
  const arrange = (await openProperties(page, 'part')).getByTestId('cam-arrange');
  await expect(arrange.getByTestId('cam-selected')).toContainText('Kreis');
  return { cam, arrange };
}

/** How many rows the parts window lists (it is opened for it, and the properties window comes back after) */
async function listed(page: Page, n: number) {
  await openParts(page);
  await expect(camRoot(page).getByTestId('cam-contours').getByRole('listitem')).toHaveCount(n);
  await openProperties(page, 'part');
}

/**
 * What the parts window lists once a raster is made (Stage 3.3: the raster is ONE rigid group): exactly ONE row, folded – the row of
 * a group of `n` contours, not a row per piece (the pieces' rows are inside it, one tap on its chevron away).
 */
async function listedGroup(page: Page, n: number) {
  const list = await openParts(page);
  await expect(groupRows(page)).toHaveCount(1);
  await expect(groupRows(page).first()).toHaveAttribute('data-count', String(n));
  await expect(groupRows(page).first()).toContainText(`Gruppe aus ${n} Konturen`);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await openProperties(page, 'part');
}

/** Selects part `n` alone by its name in the parts window; the properties window comes back after */
async function pickPart(page: Page, n: number) {
  await openParts(page);
  await camRoot(page)
    .getByRole('button', { name: new RegExp(`^${n}\\. `) })
    .click();
  await openProperties(page, 'part');
}

/** The pixels of the table picture around a place on the page (a block of 16 × 16 device pixels) */
const block = (page: Page, spot: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="stage-canvas"]')!;
    const r = canvas.getBoundingClientRect();
    const k = canvas.width / r.width;
    const px = canvas
      .getContext('2d')!
      .getImageData(Math.round((x - r.left) * k) - 8, Math.round((y - r.top) * k) - 8, 16, 16).data;
    return Array.from(px).join(',');
  }, spot);

/** Where "Anwenden" lies below the head of its panel: the same wherever the panel is scrolled to, which a typed field does */
const applyAt = (page: Page) =>
  page.evaluate(() => {
    const head = document
      .querySelector('[data-testid="cam-raster"] [data-fold-trigger]')!
      .getBoundingClientRect();
    const apply = document
      .querySelector('[data-testid="cam-raster-apply"]')!
      .getBoundingClientRect();
    const cancel = document
      .querySelector('[data-testid="cam-raster-cancel"]')!
      .getBoundingClientRect();
    const info = document.querySelector('[data-testid="cam-raster-info"]')!.getBoundingClientRect();
    return {
      apply: Math.round((apply.top - head.top) * 10) / 10,
      cancel: Math.round((cancel.top - head.top) * 10) / 10,
      info: Math.round(info.height * 10) / 10,
    };
  });

test('shows the ghosts while the numbers are typed, in the places the pieces get – and makes nothing until "Anwenden"', async ({
  page,
}) => {
  const { cam, arrange } = await openDrawing(page);
  await listed(page, 1);
  const [minX, minY, maxX, maxY] = await rested(page, () => selectedBox(page));
  // Closed: no ghosts
  expect(await preview(page)).toBeNull();

  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('3');
  await arrange.getByLabel('Reihen').fill('2');
  await arrange.getByLabel('Abstand (mm)').fill('10');
  await expect
    .poll(() => preview(page))
    .toMatchObject({
      columns: 3,
      rows: 2,
      count: 6,
      pitch: [30, 30],
      shape: 'outline',
      offsets: [
        [30, 0],
        [60, 0],
        [0, 30],
        [30, 30],
        [60, 30],
      ],
    });
  // the count and the size stand in the panel; nothing of the drawing is touched
  await expect(arrange.getByTestId('cam-raster-count')).toContainText('6 von höchstens 600 Teilen');
  await listed(page, 1);
  expect(await selectedBox(page)).toEqual([minX, minY, maxX, maxY]);
  // the table went out to show the whole raster – the view was fit to the circle alone – and does not leave it
  await expect
    .poll(async () => {
      const { box } = await tableGeometry(page);
      const from = await tableSpot(page, { x: minX!, y: minY! });
      const to = await tableSpot(page, { x: maxX! + 60, y: maxY! + 30 });
      return (
        from.x >= box.x &&
        to.x <= box.x + box.width &&
        to.y >= box.y &&
        from.y <= box.y + box.height
      );
    })
    .toBe(true);
  // where the right edge of the first ghost lies something is painted that is gone with "Abbrechen" and back with the fold
  const edge = await rested(page, () => tableSpot(page, { x: maxX! + 30, y: (minY! + maxY!) / 2 }));
  await expect.poll(() => block(page, edge)).not.toMatch(/^(0,)*0$/);
  const painted = await block(page, edge);
  await arrange.getByTestId('cam-raster-cancel').click();
  await expect.poll(() => block(page, edge)).not.toBe(painted);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await expect.poll(() => block(page, edge)).toBe(painted);

  // Typing goes on: another number is another picture at once
  await arrange.getByLabel('Spalten').fill('4');
  await expect.poll(async () => (await preview(page))?.count).toBe(8);

  // The pieces come where the ghosts were: the parts one by one, each at the shift of its ghost
  const offsets = (await preview(page))!.offsets as [number, number][];
  await arrange.getByRole('button', { name: 'Anwenden' }).click();
  await listedGroup(page, 8);
  expect(await preview(page)).toBeNull();
  // The raster is ONE group, and a tap on a piece takes the whole of it: to look at the pieces one by one it is taken apart first –
  // "Gruppierung aufheben" gives every piece a group of its own again (all of them selected), which a tap on a name then takes alone
  await openParts(page);
  await groupRows(page).first().locator('.cam-name').click();
  await (await openProperties(page, 'part'))
    .getByRole('button', { name: 'Gruppierung aufheben', exact: true })
    .click();
  await listed(page, 8);
  for (let n = 2; n <= 8; n++) {
    await pickPart(page, n);
    const [x0, y0, x1, y1] = await rested(page, () => selectedBox(page));
    const [dx, dy] = offsets[n - 2]!;
    expect([x0, y0, x1, y1].map((v) => Math.round(v! * 100) / 100)).toEqual(
      [minX! + dx!, minY! + dy!, maxX! + dx!, maxY! + dy!].map((v) => Math.round(v * 100) / 100),
    );
  }
  // …and the original stayed
  await pickPart(page, 1);
  expect(await rested(page, () => selectedBox(page))).toEqual([minX, minY, maxX, maxY]);
});

test('is one step of undo, leaves nothing selected, and the ghosts are gone for good', async ({
  page,
}) => {
  const { cam, arrange } = await openDrawing(page);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('3');
  await arrange.getByLabel('Reihen').fill('3');
  await arrange.getByRole('button', { name: 'Anwenden' }).click();
  await listedGroup(page, 9);
  // nothing selected: no box on the table, no ghosts, no Raster panel in the card
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected', /.*/);
  await expect(table(page)).not.toHaveAttribute('data-drawing-preview', /.*/);
  await expect(cam.getByTestId('cam-raster')).toHaveCount(0);
  // one tap on "Rückgängig" takes all nine pieces back
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await listed(page, 1);
  await cam.getByRole('button', { name: 'Wiederholen' }).click();
  await listedGroup(page, 9);
});

test('refuses more than 600 pieces with the numbers, shows no ghosts for it – the closed button says the same on a tap', async ({
  page,
}) => {
  const { cam, arrange } = await openDrawing(page);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('21');
  await arrange.getByLabel('Reihen').fill('30');
  const words = '21 × 30 = 630 Teile, höchstens 600';
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(words);
  expect(await preview(page)).toBeNull();
  const apply = arrange.getByTestId('cam-raster-apply');
  await expect(apply).toBeDisabled();
  // a tap on the closed button (a disabled button takes no click: the tap is at its place) says why
  await apply.scrollIntoViewIfNeeded();
  const box = (await apply.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expectReadableHint(page, words);
  await listed(page, 1);
  // 20 × 30 are 600: the ghosts are there, as outlines (600 copies of a circle are well within what a frame draws)
  await arrange.getByLabel('Spalten').fill('20');
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveCount(0);
  await expect(apply).toBeEnabled();
  await expect.poll(async () => (await preview(page))?.count).toBe(600);
  expect(await preview(page)).toMatchObject({ shape: 'outline', columns: 20, rows: 30 });
  // the last row is whole: 19 × 30 mm along, 29 × 30 up
  expect((await preview(page))!.last).toEqual({ x: 570, y: 870 });
});

test('has a switch between the room and the pitch – the pitch measures from middle to middle and warns where parts overlap', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('3');
  await arrange.getByLabel('Reihen').fill('1');
  await arrange.getByLabel('Abstand (mm)').fill('5');
  await expect.poll(async () => (await preview(page))?.pitch).toEqual([25, 25]);
  await arrange.getByTestId('cam-raster-pitch').click();
  await expect(arrange.getByLabel('Rastermaß (mm)')).toBeVisible();
  await arrange.getByLabel('Rastermaß (mm)').fill('15');
  await expect.poll(async () => (await preview(page))?.pitch).toEqual([15, 15]);
  // a circle of 20 mm every 15: they overlap, and it is said – the button is not closed for it
  await expect(arrange.getByTestId('cam-raster-overlap')).toBeVisible();
  await expect(arrange.getByTestId('cam-raster-apply')).toBeEnabled();
  await arrange.getByLabel('Rastermaß (mm)').fill('30');
  await expect(arrange.getByTestId('cam-raster-overlap')).toHaveCount(0);
  await expect
    .poll(async () => (await preview(page))?.offsets)
    .toEqual([
      [30, 0],
      [60, 0],
    ]);
  // back to the room: the number it had
  await arrange.getByTestId('cam-raster-gap').click();
  await expect(arrange.getByLabel('Abstand (mm)')).toHaveValue('5');
  await expect.poll(async () => (await preview(page))?.pitch).toEqual([25, 25]);
});

test('closes with "Abbrechen", with its fold and with another selection – the ghosts go with it', async ({
  page,
}) => {
  const { cam, arrange } = await openDrawing(page);
  const fold = arrange.getByRole('button', { name: 'Raster', exact: true });
  await fold.click();
  await expect.poll(async () => (await preview(page))?.count).toBe(2);
  await arrange.getByTestId('cam-raster-cancel').click();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => preview(page)).toBeNull();
  await fold.click();
  await expect.poll(async () => (await preview(page))?.count).toBe(2);
  await fold.click();
  await expect.poll(() => preview(page)).toBeNull();
  // another part picked: the panel is closed for it, and the ghosts stay away until it is opened again
  await drawShape(page, 'Rechteck');
  await fold.click();
  await expect.poll(async () => (await preview(page))?.count).toBe(2);
  await pickPart(page, 1);
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => preview(page)).toBeNull();
  await listed(page, 2);
});

test('its controls are as large as a finger needs', async ({ page }) => {
  const { arrange } = await openDrawing(page);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  for (const control of [
    arrange.getByLabel('Spalten'),
    arrange.getByLabel('Reihen'),
    arrange.getByLabel('Abstand (mm)'),
    arrange.getByTestId('cam-raster-gap'),
    arrange.getByTestId('cam-raster-pitch'),
    arrange.getByTestId('cam-raster-apply'),
    arrange.getByTestId('cam-raster-cancel'),
  ]) {
    await control.scrollIntoViewIfNeeded();
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(box.width).toBeGreaterThanOrEqual(TARGET_MIN);
  }
});

test('goes out to show a raster that is out of view – and leaves the view alone once a finger or the wheel has taken it', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  const view = async () => (await table(page).getAttribute('data-view')) ?? '';
  const scale = async () => Number((await view()).split(',')[0]);
  const tight = await rested(page, scale);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('4');
  // 4 columns of a circle of 20 mm (110 mm across) at 13 px per mm: further than the view reaches – it goes out. (Three were
  // enough before the picture was the whole width of the main area: at 1202 px they fit the scale the circle alone was fitted to,
  // and the view only moved)
  await expect.poll(scale).toBeLessThan(tight);
  const shown = await rested(page, view);
  // a part that is moved (here by its number, 30 mm to the right: the last copies of the raster leave the view, the part
  // does not) never moves the view – only what is typed does
  await arrange.getByLabel('X Mitte (mm)').fill('40');
  await page.waitForTimeout(500);
  expect(await view()).toBe(shown);
  await arrange.getByLabel('X Mitte (mm)').fill('10');
  await page.waitForTimeout(300);
  expect(await view()).toBe(shown);
  // the wheel takes the view (the window is put away: a window over the table takes a turn that lands on it – the draft of the
  // raster is the store's, not the window's); more columns are typed: the view stays where the operator put it
  await closeDrawers(page);
  const { box } = await tableGeometry(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -200);
  const taken = await rested(page, view);
  expect(taken).not.toBe(shown);
  await openProperties(page, 'part');
  await arrange.getByLabel('Spalten').fill('5');
  await expect.poll(async () => (await preview(page))?.count).toBe(5);
  await page.waitForTimeout(500);
  expect(await view()).toBe(taken);
});

test('a spacing of twenty digits is refused with the sizes it names – nothing is drawn, the view stays, and the page and PAUSE keep answering', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  const view = async () => (await table(page).getAttribute('data-view')) ?? '';
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('3');
  await expect.poll(async () => (await preview(page))?.count).toBe(3);
  const shown = await rested(page, view);
  const words = 'Das Raster wäre über 1.000.000 mm breit, höchstens 20.000 mm';
  // (before the plan had a bound the page stopped here: the view was taken out to 1e20 mm and the grid's loop never ended)
  for (const value of ['99999999999999999999', '1e20', '1e300', '1e308']) {
    await arrange.getByLabel('Abstand (mm)').fill(value);
    await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(words);
    expect(await preview(page)).toBeNull();
    // the page answers (a frozen one never returns from this), and PAUSE is there to be pressed
    expect(await page.evaluate(() => 6 * 7)).toBe(42);
    await page.getByTestId('pause').click({ trial: true, timeout: 5000 });
    await expect(page.getByTestId('pause')).toBeInViewport({ ratio: 1 });
    expect(await view()).toBe(shown);
  }
  // the closed button says the same on a tap
  const apply = arrange.getByTestId('cam-raster-apply');
  await expect(apply).toBeDisabled();
  await apply.scrollIntoViewIfNeeded();
  const box = (await apply.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expectReadableHint(page, words);
  // a number that is far but can be written: the size it would be
  await arrange.getByLabel('Abstand (mm)').fill('30000');
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(
    'Das Raster wäre 60.060 mm breit, höchstens 20.000 mm',
  );
  // the pitch is no different, and so are the rows
  await arrange.getByTestId('cam-raster-pitch').click();
  await arrange.getByLabel('Rastermaß (mm)').fill('1e20');
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(words);
  expect(await page.evaluate(() => 6 * 7)).toBe(42);
  expect(await view()).toBe(shown);
  // …and a number that fits brings the raster back, in view
  await arrange.getByLabel('Rastermaß (mm)').fill('30');
  await expect.poll(async () => (await preview(page))?.count).toBe(3);
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveCount(0);
  await page.getByTestId('pause').click({ trial: true, timeout: 5000 });
});

test('goes out to show the raster whatever the view was before the panel opened – and every opening is a new one', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  const scale = async () =>
    Number(((await table(page).getAttribute('data-view')) ?? '').split(',')[0]);
  const fold = arrange.getByRole('button', { name: 'Raster', exact: true });
  const [minX, minY, maxX, maxY] = await rested(page, () => selectedBox(page));
  const inView = async (copies: number) => {
    const { box } = await tableGeometry(page);
    const from = await tableSpot(page, { x: minX!, y: minY! });
    const to = await tableSpot(page, { x: maxX! + (copies - 1) * 30, y: maxY! });
    return (
      from.x >= box.x && to.x <= box.x + box.width && to.y >= box.y && from.y <= box.y + box.height
    );
  };
  const zoomIn = async () => {
    // (the window is put away for the wheel: a window over the table takes a turn that lands on it)
    await closeDrawers(page);
    const { box } = await tableGeometry(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const before = await scale();
    await page.mouse.wheel(0, -300);
    await expect.poll(scale).toBeGreaterThan(before);
    const rest = await rested(page, scale);
    await openProperties(page, 'part');
    return rest;
  };
  // the operator zooms in on the part – the view is theirs – and only then opens "Raster" and asks for twelve columns
  const zoomed = await zoomIn();
  await fold.click();
  await arrange.getByLabel('Spalten').fill('12');
  await expect.poll(async () => (await preview(page))?.count).toBe(12);
  await expect.poll(() => inView(12)).toBe(true);
  expect(await scale()).toBeLessThan(zoomed);
  // a finger or the wheel while it is open: the view is left where it was put (the raster is not in it)
  const taken = await zoomIn();
  await arrange.getByLabel('Spalten').fill('13');
  await expect.poll(async () => (await preview(page))?.count).toBe(13);
  await page.waitForTimeout(400);
  expect(await scale()).toBe(taken);
  // closed, and opened again with nothing to draw for the moment (one piece): the view was taken in the opening
  // before – this opening is a new one, so the raster of twelve is brought into view again
  await arrange.getByTestId('cam-raster-cancel').click();
  await expect.poll(() => preview(page)).toBeNull();
  await fold.click();
  await arrange.getByLabel('Spalten').fill('1');
  await expect.poll(() => preview(page)).toBeNull();
  await zoomIn();
  await arrange.getByTestId('cam-raster-cancel').click();
  await fold.click();
  await arrange.getByLabel('Spalten').fill('12');
  await expect.poll(async () => (await preview(page))?.count).toBe(12);
  await expect.poll(() => inView(12)).toBe(true);
});

test('keeps "Anwenden" and "Abbrechen" where they are while numbers are typed – ready, one piece, refused, far, overlapping, a long apply', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  // four parts: the longest words ("… ergäben 2.400 Konturen …") and a long apply come with them
  for (let n = 0; n < 3; n++) await drawShape(page, 'Kreis');
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await expect(arrange.getByTestId('cam-selected')).toContainText('4 Teile');
  await page.addStyleTag({
    content: '.panel-body, .panel-body * { overflow-anchor: none !important }',
  });
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  const columns = arrange.getByLabel('Spalten');
  const rows = arrange.getByLabel('Reihen');
  const gap = arrange.getByLabel('Abstand (mm)');
  const info = arrange.getByTestId('cam-raster-info');
  const states: [string, () => Promise<void>, string][] = [
    [
      'ready',
      async () => {
        await columns.fill('2');
        await rows.fill('1');
        await gap.fill('10');
      },
      'ready',
    ],
    [
      'one piece',
      async () => {
        await columns.fill('1');
      },
      'single',
    ],
    [
      'a field emptied',
      async () => {
        await columns.fill('');
      },
      'single',
    ],
    [
      'the gap emptied (its default)',
      async () => {
        await columns.fill('3');
        await gap.fill('');
      },
      'ready',
    ],
    [
      'more than 600',
      async () => {
        await columns.fill('21');
        await rows.fill('30');
      },
      'over',
    ],
    [
      'more than the file takes',
      async () => {
        await columns.fill('30');
        await rows.fill('20');
        await gap.fill('10');
      },
      'large',
    ],
    [
      'far',
      async () => {
        await columns.fill('3');
        await rows.fill('1');
        await gap.fill('99999999999999999999');
      },
      'far',
    ],
    [
      'a long apply',
      async () => {
        await gap.fill('10');
        await columns.fill('20');
        await rows.fill('1');
      },
      'ready',
    ],
    [
      'a pitch that is none',
      async () => {
        await arrange.getByTestId('cam-raster-pitch').click();
        await arrange.getByLabel('Rastermaß (mm)').fill('0');
      },
      'pitch',
    ],
    [
      'overlapping',
      async () => {
        await arrange.getByLabel('Rastermaß (mm)').fill('5');
      },
      'ready',
    ],
    [
      'the room again',
      async () => {
        await arrange.getByTestId('cam-raster-gap').click();
        await columns.fill('2');
      },
      'ready',
    ],
  ];
  const seen: Record<string, unknown> = {};
  let first: Awaited<ReturnType<typeof applyAt>> | null = null;
  for (const [name, set, kind] of states) {
    await set();
    await expect(info).toHaveAttribute('data-raster', kind);
    // (the picture follows in the next frame: let it settle before looking at the panel)
    await page.waitForTimeout(80);
    const at = await applyAt(page);
    seen[name] = at;
    first ??= at;
    expect(at, `${name}: ${JSON.stringify(seen)}`).toEqual(first);
  }
  // the long apply said so, and the overlapping one said that instead
  await columns.fill('20');
  await expect(arrange.getByTestId('cam-raster-slow')).toBeVisible();
  await arrange.getByTestId('cam-raster-pitch').click();
  await arrange.getByLabel('Rastermaß (mm)').fill('5');
  await expect(arrange.getByTestId('cam-raster-overlap')).toBeVisible();
  await expect(arrange.getByTestId('cam-raster-slow')).toHaveCount(0);
  expect(await applyAt(page)).toEqual(first);
});

test('keeps "Anwenden" where it is in the fullest state, too: the count over two lines, then the frames and the long apply together', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  // a star of 32 tips (64 vertices): 599 copies are more lines than outlines are drawn for – frames, said in the panel
  await drawShape(page, 'Stern', { Spitzen: '32' });
  const arrange = (await openProperties(page, 'part')).getByTestId('cam-arrange');
  await page.addStyleTag({
    content: '.panel-body, .panel-body * { overflow-anchor: none !important }',
  });
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  await arrange.getByLabel('Spalten').fill('2');
  await arrange.getByLabel('Reihen').fill('1');
  await expect.poll(async () => (await preview(page))?.count).toBe(2);
  const ready = await applyAt(page);
  await arrange.getByLabel('Spalten').fill('30');
  await arrange.getByLabel('Reihen').fill('20');
  await expect(arrange.getByTestId('cam-raster-boxes')).toBeVisible();
  await expect(arrange.getByTestId('cam-raster-slow')).toBeVisible();
  expect(await preview(page)).toMatchObject({ shape: 'boxes', count: 600 });
  await page.waitForTimeout(80);
  expect(await applyAt(page)).toEqual(ready);
  // and with the notes gone for the overlap warning of a small pitch, and for a refusal
  await arrange.getByTestId('cam-raster-pitch').click();
  await arrange.getByLabel('Rastermaß (mm)').fill('5');
  await expect(arrange.getByTestId('cam-raster-overlap')).toBeVisible();
  expect(await applyAt(page)).toEqual(ready);
  await arrange.getByLabel('Spalten').fill('21');
  await arrange.getByLabel('Reihen').fill('30');
  await expect(arrange.getByTestId('cam-raster-refused')).toBeVisible();
  expect(await applyAt(page)).toEqual(ready);
});

test('says that nothing is copied where the selected part is hidden, closes the button with the words – and nothing moves for it', async ({
  page,
}) => {
  const { cam, arrange } = await openDrawing(page);
  await page.addStyleTag({
    content: '.panel-body, .panel-body * { overflow-anchor: none !important }',
  });
  const fold = arrange.getByRole('button', { name: 'Raster', exact: true });
  await fold.click();
  await arrange.getByLabel('Spalten').fill('3');
  await expect.poll(async () => (await preview(page))?.count).toBe(3);
  const ready = await applyAt(page);
  // the eye of the part (in the parts window): hidden, still the one that is selected
  await openParts(page);
  await cam.getByTestId('cam-eye').first().click();
  await openProperties(page, 'part');
  const info = arrange.getByTestId('cam-raster-info');
  await expect(info).toHaveAttribute('data-raster', 'hidden');
  const words =
    'Alle gewählten Teile sind ausgeblendet: Es gibt nichts zu kopieren. Erst einblenden.';
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(words);
  await expect.poll(() => preview(page)).toBeNull();
  const apply = arrange.getByTestId('cam-raster-apply');
  await expect(apply).toBeDisabled();
  await page.waitForTimeout(80);
  expect(await applyAt(page)).toEqual(ready);
  await apply.scrollIntoViewIfNeeded();
  const box = (await apply.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expectReadableHint(page, words);
  await listed(page, 1);
  // shown again: the ghosts are back
  await openParts(page);
  await cam.getByTestId('cam-eye').first().click();
  await openProperties(page, 'part');
  await expect.poll(async () => (await preview(page))?.count).toBe(3);
  await expect(apply).toBeEnabled();
});

test('the fields and the buttons are in reach in the properties window, and the ghosts show on the picture the window lies over', async ({
  page,
}) => {
  const { arrange } = await openDrawing(page);
  const body = camScroller(page);
  await arrange.getByRole('button', { name: 'Raster', exact: true }).click();
  for (const control of [
    arrange.getByLabel('Spalten'),
    arrange.getByLabel('Reihen'),
    arrange.getByLabel('Abstand (mm)'),
    arrange.getByTestId('cam-raster-apply'),
  ]) {
    await control.scrollIntoViewIfNeeded();
    const where = await inReach(page, control, body);
    expect(where.inside, JSON.stringify(where)).toBe(true);
    expect(where.reached, JSON.stringify(where)).toBe(true);
    expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await arrange.getByLabel('Spalten').fill('4');
  await expect.poll(async () => (await preview(page))?.count).toBe(4);
  // the window lies over the picture and takes no room from it: the picture's box is the same with the window away and open …
  const canvas = page.getByTestId('stage-canvas');
  await closeDrawers(page);
  const closed = await canvas.boundingBox();
  await openProperties(page, 'part');
  expect(await canvas.boundingBox()).toEqual(closed);
  // … and the ghosts are painted: where the right edge of the first copy lies there is something on the canvas
  const [minX, minY, maxX, maxY] = await rested(page, () => selectedBox(page));
  const edge = await rested(page, () => tableSpot(page, { x: maxX! + 30, y: (minY! + maxY!) / 2 }));
  await expect.poll(() => block(page, edge)).not.toMatch(/^(0,)*0$/);
  // the buttons stay where they are for what is typed here, too: a refusal in words takes the place of the count and no more
  const at = await applyAt(page);
  await arrange.getByLabel('Spalten').fill('21');
  await arrange.getByLabel('Reihen').fill('30');
  await expect(arrange.getByTestId('cam-raster-refused')).toBeVisible();
  await page.waitForTimeout(80);
  expect(await applyAt(page)).toEqual(at);
  await arrange.getByLabel('Spalten').fill('4');
  await arrange.getByLabel('Reihen').fill('1');
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveCount(0);
  await expect.poll(async () => (await preview(page))?.count).toBe(4);
  await arrange.getByTestId('cam-raster-apply').click();
  await listedGroup(page, 4);
});
