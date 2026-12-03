import { expect, test, type Page } from '@playwright/test';
import {
  closeDrawers,
  goTo,
  openApp,
  openCam,
  openDemo,
  openParts,
  restingTable,
  stageMode,
  startJob,
  tableSpot,
} from './helpers';

/**
 * The table of a big drawing: the parts that are not selected, and their tabs, are painted from bitmaps that only move while
 * the view moves (`render/layer.ts`, `render/shapes.ts`) – and what is painted is what is drawn straight, line for line.
 *
 * 120 plates of 50 × 20 mm on a grid of 60 × 30, each with the four tabs of the default (the hidden ones have none): with
 * the tabs that is 600 – over what the table draws from bitmaps (`HEAVY_AT`) –, some in a colour, some hidden. The same picture is made twice, in two pages: one with the bitmaps, one
 * with `window.lowriderDirectDraw` – the table drawn straight, as before the bitmaps – and the pixels are compared.
 *
 * LAYOUT M (Stage 3.2): nothing of what this file measures is in a panel – the table, its bitmaps and the pixels are the picture's. What changed is
 * how the drawing is opened and what lies over the picture: the project is read by the hidden file input of the tool column, the list of the 120 rows is
 * the PARTS window (mounted only while it is open – looked at once, then put away), and "Großbild" is gone from the CAM (there is no panel for it to
 * put away: the picture has the whole main area). No window is open while the table is pressed, panned, zoomed or compared: a window over the table
 * takes the presses that land on it and covers pixels of it.
 */

const COLUMNS = 12;
const ROWS = 10;

/** The drawing as a project file: plates, each its own part, cut outside with tabs */
function project() {
  const items = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const id = r * COLUMNS + c + 1;
      const x = c * 60;
      const y = r * 30;
      items.push({
        id,
        group: id,
        source: [
          {
            closed: true,
            points: [
              { x: 0, y: 0 },
              { x: 50, y: 0 },
              { x: 50, y: 20 },
              { x: 0, y: 20 },
            ],
          },
        ],
        placement: { a: 1, b: 0, c: 0, d: 1, e: x, f: y },
        kind: 'outside',
        tabs: true,
        relief: null,
        side: 'front',
        // some in a colour group (its outline, its letter), some hidden (faint, dashed, no tabs): they lie in the rest of the
        // drawing as well as the plain ones
        ...(id % 7 === 0 ? { color: 'a' } : {}),
        ...(id % 11 === 0 ? { hidden: true } : {}),
      });
    }
  }
  return {
    format: 'lowrider-cam-project',
    // (a colour is in use: version 2)
    version: 2,
    savedAt: '2026-11-30T00:00:00.000Z',
    name: 'raster',
    twoSided: null,
    items,
    settings: {
      toolId: 't1',
      depth: 6,
      engraveDepth: 1,
      stepdown: 2,
      stepover: 0.4,
      feed: 1500,
      plungeFeed: 400,
      rpm: 18000,
      rampAngle: 5,
      safeZ: 5,
      climb: true,
      allowance: 0,
      tabs: { count: 4, width: 6, height: 2, avoidCorners: true },
      routeShort: true,
    },
    toolDiameter: 8,
  };
}

/** The drawing on the table, fitted. `direct`: the table drawn straight, with no bitmaps */
async function openDrawing(page: Page, direct = false) {
  if (direct) await page.addInitScript('window.lowriderDirectDraw = true;');
  // What is built while the view moves: every point added to a path, in any of the page's paths
  await page.addInitScript(() => {
    const w = window as unknown as { __vertices: number };
    w.__vertices = 0;
    for (const name of ['moveTo', 'lineTo'] as const) {
      const original = Path2D.prototype[name];
      Path2D.prototype[name] = function (this: Path2D, x: number, y: number) {
        w.__vertices++;
        return original.call(this, x, y);
      };
    }
  });
  await openApp(page);
  await openCam(page);
  await page.getByTestId('cam-project-file').setInputFiles({
    name: 'raster.lowrider.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project())),
  });
  await expect(await openParts(page)).toBeVisible();
  await expect(page.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(ROWS * COLUMNS);
  await closeDrawers(page);
  await restingTable(page);
  // the program is made (a part of what the table paints) and the picture rests
  await expect
    .poll(() => page.getByTestId('table-view').getAttribute('data-drawing-tabs'))
    .toContain('"sites"');
  await page.waitForTimeout(500);
}

/** A part of the canvas as pixels (device px), RGBA */
async function pixels(page: Page, rect: { x: number; y: number; w: number; h: number }) {
  const base64 = await page.getByTestId('stage-canvas').evaluate((c: HTMLCanvasElement, r) => {
    const data = c.getContext('2d')!.getImageData(r.x, r.y, r.w, r.h).data;
    let text = '';
    for (let i = 0; i < data.length; i += 0x8000) {
      text += String.fromCharCode(...data.subarray(i, i + 0x8000));
    }
    return btoa(text);
  }, rect);
  return Buffer.from(base64, 'base64');
}

/** The middle of the canvas, device px: where the drawing lies */
async function middle(page: Page) {
  return page.getByTestId('stage-canvas').evaluate((c: HTMLCanvasElement) => {
    const w = Math.min(640, c.width);
    const h = Math.min(400, c.height);
    return { x: Math.round((c.width - w) / 2), y: Math.round((c.height - h) / 2), w, h };
  });
}

/**
 * How many pixels differ between two pictures once each is averaged over a box of (2 × radius + 1)² pixels, by more than
 * `tolerance` in any channel – and how many there are. A line that lies where it did but was drawn on another side of a pixel
 * (half a pixel is what a bitmap moved by whole pixels is off by) has the same average; a line that is missing has not.
 */
function differing(a: Buffer, b: Buffer, width: number, radius: number, tolerance: number) {
  const height = a.length / 4 / width;
  const average = (from: Buffer) => {
    // the sums of boxes, a row at a time, then a column at a time
    const rows = new Float32Array(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let x = -radius; x <= radius; x++) sum += from[(y * width + Math.max(0, x)) * 4 + c]!;
        for (let x = 0; x < width; x++) {
          rows[(y * width + x) * 3 + c] = sum;
          const out = Math.max(0, x - radius);
          const into = Math.min(width - 1, x + radius + 1);
          sum += from[(y * width + into) * 4 + c]! - from[(y * width + out) * 4 + c]!;
        }
      }
    }
    const out = new Float32Array(width * height * 3);
    const box = (2 * radius + 1) ** 2;
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let y = -radius; y <= radius; y++) sum += rows[(Math.max(0, y) * width + x) * 3 + c]!;
        for (let y = 0; y < height; y++) {
          out[(y * width + x) * 3 + c] = sum / box;
          const gone = Math.max(0, y - radius);
          const come = Math.min(height - 1, y + radius + 1);
          sum += rows[(come * width + x) * 3 + c]! - rows[(gone * width + x) * 3 + c]!;
        }
      }
    }
    return out;
  };
  const p = average(a);
  const q = average(b);
  let count = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (
      Math.abs(p[i]! - q[i]!) > tolerance ||
      Math.abs(p[i + 1]! - q[i + 1]!) > tolerance ||
      Math.abs(p[i + 2]! - q[i + 2]!) > tolerance
    ) {
      count++;
    }
  }
  return { count, of: width * height };
}

/** A part's top edge on the page, middle of it (work mm) */
const topEdge = (col: number, row: number) => ({ x: col * 60 + 25, y: row * 30 + 20 });

/**
 * Drags from a place by (dx, dy) px with the mouse and lets go at rest – a finger that stops before it lifts carries
 * the view on with no momentum, so two pages end at the same place
 */
async function dragFrom(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
  button: 'left' | 'middle' = 'left',
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  for (let i = 1; i <= 12; i++)
    await page.mouse.move(from.x + (dx * i) / 12, from.y + (dy * i) / 12);
  await page.waitForTimeout(250);
  await page.mouse.up({ button });
}

/** Where the view lies: its scale and the place of its origin on the screen (CSS px) */
const viewOf = async (page: Page) =>
  ((await page.getByTestId('table-view').getAttribute('data-view')) ?? '').split(',').map(Number);

/**
 * Pans the view by (dx, dy) px with the MIDDLE button of the mouse: on the table of the drawing a press with the main button
 * draws a frame (on empty table it moves nothing), so only the middle button, two fingers, the wheel and the hand move the
 * view there. Fails where the view did not go by that – the cases that pan to compare two pictures must not compare two
 * views that never moved. The pan starts where the pointer leaves the 4 px tap slop, at the first of the 12 steps, so the view
 * goes 11/12 of the way (measured: −55 and 36.6 for −60 and 40).
 */
async function pan(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  const before = await viewOf(page);
  await dragFrom(page, from, dx, dy, 'middle');
  await restingTable(page);
  const after = await viewOf(page);
  expect(after[0], 'the scale stays').toBeCloseTo(before[0]!, 6);
  expect(
    Math.abs(after[1]! - before[1]! - (dx * 11) / 12),
    'x: how far the view went',
  ).toBeLessThan(1.5);
  expect(
    Math.abs(after[2]! - before[2]! - (dy * 11) / 12),
    'y: how far the view went',
  ).toBeLessThan(1.5);
}

test.describe('a big drawing painted from bitmaps', () => {
  test('is the picture of the table drawn straight: at rest, with a part selected', async ({
    page,
    context,
  }) => {
    await openDrawing(page);
    const direct = await context.newPage();
    await openDrawing(direct, true);
    // the same part selected in both: a tap on its line
    for (const p of [page, direct]) {
      const spot = await tableSpot(p, topEdge(3, 4));
      await p.mouse.click(spot.x, spot.y);
      await expect(p.getByTestId('table-view')).toHaveAttribute('data-drawing-selected', /\d/);
      await p.waitForTimeout(400);
    }
    expect(await page.getByTestId('table-view').getAttribute('data-view')).toBe(
      await direct.getByTestId('table-view').getAttribute('data-view'),
    );
    const rect = await middle(page);
    const a = await pixels(page, rect);
    const b = await pixels(direct, rect);
    // something is drawn: the outlines and tabs of the plates
    const inked = [...a].filter((v, i) => i % 4 === 0 && v > 200).length;
    expect(inked).toBeGreaterThan(500);
    // the same line for line: what differs is the rounding of a bitmap laid over the picture (a level or two)
    const miss = differing(a, b, rect.w, 0, 6);
    expect(miss.count / miss.of).toBeLessThan(0.001);
    await direct.close();
  });

  test('moves with the view: after a pan the lines lie where the table draws them straight (within a pixel)', async ({
    page,
    context,
  }) => {
    await openDrawing(page);
    const direct = await context.newPage();
    await openDrawing(direct, true);
    const box = (await page.getByTestId('stage-canvas').boundingBox())!;
    for (const p of [page, direct]) {
      // a pan from empty table above the drawing, 60 px to the left and 40 down – inside the margin of the bitmaps
      await pan(p, { x: box.x + box.width / 2, y: box.y + 12 }, -60, 40);
      await p.waitForTimeout(500);
    }
    expect(await page.getByTestId('table-view').getAttribute('data-view')).toBe(
      await direct.getByTestId('table-view').getAttribute('data-view'),
    );
    const rect = await middle(page);
    const a = await pixels(page, rect);
    const b = await pixels(direct, rect);
    // the bitmaps are moved by whole pixels, the straight table is drawn where the view is: half a pixel at most – every
    // edge of every line differs by the way it falls on a pixel (a seventh of its contrast over a box of 7 × 7), a missing
    // line or tab by a third of it or more
    const miss = differing(a, b, rect.w, 3, 40);
    expect(miss.count / miss.of).toBeLessThan(0.001);
    await direct.close();
  });

  test('is drawn again sharp when a zoom rests: the picture is the table drawn straight', async ({
    page,
    context,
  }) => {
    await openDrawing(page);
    const direct = await context.newPage();
    await openDrawing(direct, true);
    const box = (await page.getByTestId('stage-canvas').boundingBox())!;
    for (const p of [page, direct]) {
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.wheel(0, -300);
      await restingTable(p);
      await p.waitForTimeout(600);
    }
    expect(await page.getByTestId('table-view').getAttribute('data-view')).toBe(
      await direct.getByTestId('table-view').getAttribute('data-view'),
    );
    const rect = await middle(page);
    const miss = differing(await pixels(page, rect), await pixels(direct, rect), rect.w, 0, 6);
    expect(miss.count / miss.of).toBeLessThan(0.001);
    await direct.close();
  });

  test('is not made again while the view moves: a pan builds next to no paths, the table drawn straight builds the tabs of every frame', async ({
    page,
    context,
  }) => {
    const verticesOfPan = async (p: Page) => {
      const box = (await p.getByTestId('stage-canvas').boundingBox())!;
      await p.evaluate(() => ((window as unknown as { __vertices: number }).__vertices = 0));
      await pan(p, { x: box.x + box.width / 2, y: box.y + 12 }, -80, 30);
      await p.waitForTimeout(300);
      return p.evaluate(() => (window as unknown as { __vertices: number }).__vertices);
    };
    await openDrawing(page);
    const layered = await verticesOfPan(page);
    const direct = await context.newPage();
    await openDrawing(direct, true);
    const straight = await verticesOfPan(direct);
    // a frame drawn straight adds a bar and two ticks for each of the 480 tabs; from the bitmaps a frame adds the grid, the
    // work origin, a few overlay marks. Over the frames of a pan of 12 mouse moves and the glide after it the difference is
    // a factor of a hundred and more – asked for a tenth, so another frame count does not decide
    expect(straight).toBeGreaterThan(20_000);
    expect(layered).toBeLessThan(straight / 10);
    await direct.close();
  });

  test('keeps the rest while one part is dragged: its tabs and the others’ are told as before, the dragged one moves', async ({
    page,
  }) => {
    await openDrawing(page);
    const table = page.getByTestId('table-view');
    const marks = async () =>
      JSON.parse((await table.getAttribute('data-drawing-tabs')) ?? '[]') as {
        item: number;
        selected: boolean;
        sites: { x: number; y: number }[];
      }[];
    const before = await marks();
    // (a hidden plate has no tabs to tell)
    expect(before).toHaveLength(ROWS * COLUMNS - Math.floor((ROWS * COLUMNS) / 11));
    expect(before.some((m) => m.selected)).toBe(false);
    // a TAP on the line of a part selects it (a press alone would draw a frame and move nothing) – the rest of the drawing is
    // painted from bitmaps, and the selection's own shapes straight, so both bitmaps are made anew and the picture rests again
    const g = await restingTable(page);
    const top = await tableSpot(page, topEdge(4, 5));
    await page.mouse.click(top.x, top.y);
    await expect.poll(async () => (await marks()).filter((m) => m.selected).length).toBe(1);
    await page.waitForTimeout(400);
    expect(await restingTable(page)).toEqual(g);
    // then a finger on the SELECTED part takes it – a plate is 28 px on the screen here, a small selected part takes hold anywhere
    // in its frame – at 12 mm from its left side, in the middle of its height: 22 px from the nearest handle (the corners and the
    // middle of the top and bottom sides), where a handle reaches 8 px inside so small a frame – dragged 25 px to the right, the
    // part has moved, all others stand
    const spot = await tableSpot(page, { x: topEdge(4, 5).x - 13, y: topEdge(4, 5).y - 10 });
    // (Alt held: no snapping to the lines of the neighbours – 25 px is within the reach of two of them)
    await page.keyboard.down('Alt');
    await dragFrom(page, spot, 25, 0);
    await page.keyboard.up('Alt');
    await expect.poll(async () => (await marks()).filter((m) => m.selected).length).toBe(1);
    const after = await marks();
    const dragged = after.find((m) => m.selected)!;
    const was = before.find((m) => m.item === dragged.item)!;
    // one part has moved to the right by about the 25 px (the finger's first few px are the tap's slop) – and told as selected …
    const moved = dragged.sites[0]!.x - was.sites[0]!.x;
    expect(moved).toBeGreaterThan(15 / g.scale);
    expect(moved).toBeLessThan(26 / g.scale);
    expect(dragged.sites[0]!.y).toBeCloseTo(was.sites[0]!.y, 1);
    // … all the others stand where they stood, not selected, and told the same
    const rest = (list: typeof after) => list.filter((m) => m.item !== dragged.item);
    expect(rest(after)).toEqual(rest(before));
    expect(rest(after).every((m) => !m.selected)).toBe(true);
  });
});

test.describe('the job on the table', () => {
  test('has the chunks that are done added to its layer as they come: the green grows with the job – and is the same picture when the layer is drawn again', async ({
    page,
  }) => {
    await openDemo(page);
    await startJob(page);
    await goTo(page, 'Fräsen');
    await stageMode(page, 'Tisch').click();
    await restingTable(page);
    // the simulated machine at forty times its speed: the demo's job is done in a few seconds
    await page.evaluate(() => {
      (window as unknown as { lowriderSimulator: { speed: number } }).lowriderSimulator.speed = 40;
    });
    /** Pixels in the colour of what is done (green) on the table */
    const done = () =>
      page.getByTestId('stage-canvas').evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 1]! > 150 && d[i + 1]! > d[i]! + 60 && d[i + 1]! > d[i + 2]! + 60) n++;
        }
        return n;
      });
    const samples: number[] = [];
    await expect
      .poll(
        async () => {
          samples.push(await done());
          return page.getByTestId('machine-state').textContent();
        },
        { timeout: 60_000, intervals: [400] },
      )
      .toContain('Bereit');
    await page.waitForTimeout(500);
    const finished = await done();
    // it grew with the job, and never went back (a bitmap that is added to keeps what it has)
    expect(finished).toBeGreaterThan(2000);
    expect(finished).toBeGreaterThan(samples[0]! - 1);
    samples.forEach((n, i) => i > 0 && expect(n).toBeGreaterThanOrEqual(samples[i - 1]! * 0.99));

    const near = (a: number, b: number, share = 0.01) => Math.abs(a - b) <= share * b;
    const box = (await page.getByTestId('stage-canvas').boundingBox())!;
    // a pan inside the margin: the bitmap is moved – what it holds is shown
    const viewBefore = await viewOf(page);
    await page.mouse.move(box.x + box.width / 2, box.y + 12);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(box.x + box.width / 2 - (30 * i) / 8, box.y + 12 + (20 * i) / 8);
    }
    await page.waitForTimeout(250);
    await page.mouse.up();
    await restingTable(page);
    // (the view went – this table is not the drawing's: a press with the main button pans it – by 7/8 of the 30 and 20 px)
    const viewAfter = await viewOf(page);
    expect(Math.abs(viewAfter[1]! - viewBefore[1]! + (30 * 7) / 8)).toBeLessThan(1.5);
    expect(Math.abs(viewAfter[2]! - viewBefore[2]! - (20 * 7) / 8)).toBeLessThan(1.5);
    await page.waitForTimeout(500);
    // (what lies at the edge of the view comes and goes by a few of a hundred)
    expect(near(await done(), finished, 0.03)).toBe(true);
    // zoomed in the layer is drawn again – from all the chunks – and so it is when the view is back: the same green as
    // the layer that was added to piece by piece. The zoom is about the zero mark's own place: since Stage 4 a zero
    // that leaves the picture shows an edge chip, painted last over the job (88 % opaque), which hides done-green that
    // the bitmap holds – a zoom about the middle of the picture lost 5 % of the green to it (a build without the
    // chip keeps it; the Merkliste entry cam-zero22 carries the operator's question about the chip)
    const zero = await tableSpot(page, { x: 0, y: 0 });
    await page.mouse.move(zero.x, zero.y);
    await page.mouse.wheel(0, -400);
    await restingTable(page);
    await page.waitForTimeout(700);
    expect(await done()).toBeGreaterThan(finished);
    await page.locator('[data-find=fit]').first().click();
    await restingTable(page);
    await page.waitForTimeout(700);
    expect(near(await done(), finished)).toBe(true);
  });
});
