import { expect, test, type Page } from '@playwright/test';
import { drawShape, goTo, restingTable, tableGeometry } from './helpers';

/**
 * The machine's marker on the table (`render/live.ts`, `components/useLiveLayer.ts`): a canvas of its own over the table
 * picture. The status is asked for ten times a second (`STATUS_INTERVAL_MS`), and a report that moves the machine – or
 * the job's progress – paints that layer and nothing else: the table picture (grid, clamps, the drawing, the job's layer)
 * is not painted again, and no finger is ever taken by the layer.
 *
 * The simulator is the machine; `window.lowriderSimulator` moves it (at a higher speed, so a test does not wait for a
 * LowRider's feed).
 */

/**
 * Counts what is painted on the table's canvases: a paint of the table picture starts with one fill of the whole canvas
 * (the ground), a paint of the layer – the second one on – with one clear of the rectangle that stood there
 */
async function countPaints(page: Page) {
  await page.addInitScript(() => {
    const counts = { main: 0, live: 0 };
    (window as unknown as { __paints: typeof counts }).__paints = counts;
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (
      ...a: [number, number, number, number]
    ) {
      const canvas = this.canvas;
      if (
        canvas.dataset.testid === 'stage-canvas' &&
        a[0] === 0 &&
        a[1] === 0 &&
        Math.abs(a[2] - canvas.clientWidth) < 1
      )
        counts.main++;
      return fill.apply(this, a);
    };
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (
      ...a: [number, number, number, number]
    ) {
      if (this.canvas.dataset.testid === 'stage-live') counts.live++;
      return clear.apply(this, a);
    };
  });
}
const paints = (page: Page) =>
  page.evaluate(() => ({
    ...(window as unknown as { __paints: { main: number; live: number } }).__paints,
  }));

async function connectedDrawing(page: Page) {
  await page.goto('/#simulator');
  await expect(page.getByTestId('machine-state')).toContainText('Bereit', { timeout: 20_000 });
  await goTo(page, 'CAM');
  await drawShape(page, 'Rechteck');
  await page.locator('[data-find=fit]').first().click();
  await restingTable(page);
}

/** Sends the machine to a work point (mm) and waits until it stands there – at ten times the speed */
async function moveTo(page: Page, x: number, y: number) {
  await page.evaluate(
    ([px, py]) => {
      const sim = (
        window as unknown as { lowriderSimulator: { speed: number; line(l: string): string[] } }
      ).lowriderSimulator;
      sim.speed = 20;
      sim.line(`G90 G0 X${px} Y${py} Z5`);
    },
    [x, y],
  );
  await page.waitForFunction(() =>
    (window as unknown as { lowriderSimulator: { status(): string } }).lowriderSimulator
      .status()
      .startsWith('<Idle'),
  );
  // the next report says so, and the layer paints it
  await page.waitForTimeout(400);
}

/** Work points that lie in the view: a quarter and three quarters across, half way down */
async function twoPlaces(page: Page) {
  const g = await tableGeometry(page);
  const at = (share: number) => ({
    x: Math.round(((g.box.width * share - g.originX) / g.scale) * 10) / 10,
    y: Math.round(((g.originY - g.box.height * 0.5) / g.scale) * 10) / 10,
  });
  return { a: at(0.25), b: at(0.75), g };
}

/** How many pixels of the colour of the selection (the marker's) lie within `r` CSS px of a work point on the layer */
async function violetNear(page: Page, work: { x: number; y: number }, r: number) {
  const g = await tableGeometry(page);
  return page.evaluate(
    ({ x, y, r, origin }) => {
      const canvas = document.querySelector('[data-testid=stage-live]') as HTMLCanvasElement;
      const k = canvas.width / canvas.clientWidth;
      const css = getComputedStyle(canvas).getPropertyValue('--stage-select').trim();
      const want = [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
      const cx = (origin.x + x * origin.scale) * k;
      const cy = (origin.y - y * origin.scale) * k;
      const half = Math.round(r * k);
      const px = Math.max(0, Math.round(cx) - half);
      const py = Math.max(0, Math.round(cy) - half);
      const w = Math.min(canvas.width - px, 2 * half);
      const h = Math.min(canvas.height - py, 2 * half);
      const d = canvas.getContext('2d')!.getImageData(px, py, w, h).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3]! > 200 && [0, 1, 2].every((c) => Math.abs(d[i + c]! - want[c]!) < 40)) n++;
      }
      return n;
    },
    { x: work.x, y: work.y, r, origin: { x: g.originX, y: g.originY, scale: g.scale } },
  );
}

test("the machine's marker is a layer of its own over the table: it follows the machine, and leaves every touch to the table", async ({
  page,
}) => {
  await connectedDrawing(page);
  const live = page.getByTestId('stage-live');
  const main = page.getByTestId('stage-canvas');
  const [liveBox, mainBox] = [(await live.boundingBox())!, (await main.boundingBox())!];
  // the same place and size as the table picture – and a touch goes through it to the table
  expect(liveBox).toEqual(mainBox);
  expect(await live.evaluate((c: HTMLCanvasElement) => getComputedStyle(c).pointerEvents)).toBe(
    'none',
  );
  expect(
    await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid'),
      { x: mainBox.x + mainBox.width / 2, y: mainBox.y + mainBox.height / 2 },
    ),
  ).toBe('stage-canvas');

  const { a, b } = await twoPlaces(page);
  await moveTo(page, a.x, a.y);
  await expect.poll(() => violetNear(page, a, 40)).toBeGreaterThan(20);
  expect(await violetNear(page, b, 40)).toBe(0);
  // the machine goes on: the marker is where it stands, and nothing of it is left where it was
  await moveTo(page, b.x, b.y);
  await expect.poll(() => violetNear(page, b, 40)).toBeGreaterThan(20);
  await expect.poll(() => violetNear(page, a, 40)).toBe(0);
});

test('a report repaints the marker and not the table: the table picture rests while the machine moves and stands', async ({
  page,
}) => {
  await countPaints(page);
  await connectedDrawing(page);
  const { a, b } = await twoPlaces(page);
  await moveTo(page, a.x, a.y);
  // whatever else the page was still doing as it came up (the simulated camera's first picture, the fonts) is done
  await expect
    .poll(
      async () => {
        const before = await paints(page);
        await page.waitForTimeout(800);
        return JSON.stringify(before) === JSON.stringify(await paints(page));
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  // the machine stands: ten reports a second for a second and a half – and next to no paint, of the table or of the layer
  // (a stray one – a font, a picture of the simulated camera – is allowed; the table used to be painted for every report,
  // ten of them in this window)
  const rest = await paints(page);
  await page.waitForTimeout(1500);
  const resting = await paints(page);
  expect(resting.main - rest.main).toBeLessThanOrEqual(1);
  expect(resting.live - rest.live).toBeLessThanOrEqual(1);

  // the machine moves from one side of the view to the other – slowly enough for a dozen reports to show it
  await page.evaluate(() => {
    (window as unknown as { lowriderSimulator: { speed: number } }).lowriderSimulator.speed = 0.5;
  });
  const before = await paints(page);
  await page.evaluate(
    ([x, y]) =>
      (
        window as unknown as { lowriderSimulator: { line(l: string): string[] } }
      ).lowriderSimulator.line(`G90 G0 X${x} Y${y} Z5`),
    [b.x, b.y],
  );
  await page.waitForTimeout(1500);
  const during = await paints(page);
  // the layer was painted by the reports – at least every other one of the dozen or so that came – the table at most by
  // the changes that are no report (the first of them when the machine sets out)
  expect(during.live - before.live).toBeGreaterThanOrEqual(6);
  expect(during.main - before.main).toBeLessThanOrEqual(2);
});

/**
 * The glide of the cross (`lib/glide.ts`, `components/useLiveLayer.ts`): between two reports the marker is drawn on its way to
 * the newest one – one report interval behind it, never beyond it. The live canvas carries both places, written together in
 * the paint that drew them: `data-reported` (the newest report, work X Y Z) and `data-drawn` (where the cross is painted).
 * A MutationObserver on `data-drawn` sees every paint that moved the cross, one record per animation frame.
 */
interface Sample {
  t: number;
  r: [number, number, number];
  d: [number, number, number];
  /** The view the table showed in that paint (`data-view`: scale, origin X, origin Y) */
  view: [number, number, number];
  /** Pixels of the marker's colour in a window round the drawn place, and the x of their centre (CSS px) – every 6th paint */
  px?: { n: number; x: number };
}

/** Starts the machine along X at `feed` mm/min (the simulator at its own speed) and returns what the canvas showed while it ran */
async function driveAndSample(
  page: Page,
  from: { x: number; y: number },
  toX: number,
  feed: number,
  pixels = true,
) {
  const g = await tableGeometry(page);
  await page.evaluate(
    ({ g: geo, pixels: withPixels }) => {
      const canvas = document.querySelector('[data-testid=stage-live]') as HTMLCanvasElement;
      const rows: unknown[] = [];
      (window as unknown as { __glide: unknown[] }).__glide = rows;
      const read = (text?: string) => (text ? text.split(',').map(Number) : null);
      const css = getComputedStyle(canvas).getPropertyValue('--stage-select').trim();
      const want = [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
      const k = canvas.width / canvas.clientWidth;
      new MutationObserver(() => {
        const d = read(canvas.dataset.drawn);
        const r = read(canvas.dataset.reported);
        if (!d || !r) return;
        const view = (document.querySelector('[data-testid=table-view]') as HTMLElement).dataset
          .view!.split(',')
          .map(Number);
        const row: Record<string, unknown> = { t: performance.now(), r, d, view };
        if (withPixels && rows.length % 6 === 0) {
          const half = 40;
          const cx = geo.originX + d[0]! * geo.scale;
          const cy = geo.originY - d[1]! * geo.scale;
          const x0 = Math.max(0, Math.round((cx - half) * k));
          const y0 = Math.max(0, Math.round((cy - half) * k));
          const w = Math.min(canvas.width - x0, Math.round(2 * half * k));
          const h = Math.min(canvas.height - y0, Math.round(2 * half * k));
          const data = canvas.getContext('2d')!.getImageData(x0, y0, w, h).data;
          let n = 0;
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (
              data[i + 3]! > 200 &&
              [0, 1, 2].every((c) => Math.abs(data[i + c]! - want[c]!) < 40)
            ) {
              n++;
              sum += x0 + ((i / 4) % w);
            }
          }
          row.px = { n, x: n ? sum / n / k : 0 };
        }
        rows.push(row);
      }).observe(canvas, { attributes: true, attributeFilter: ['data-drawn'] });
    },
    { g, pixels },
  );
  await page.evaluate(
    ([x, y, f]) => {
      const sim = (
        window as unknown as { lowriderSimulator: { speed: number; line(l: string): string[] } }
      ).lowriderSimulator;
      sim.speed = 1;
      sim.line(`G90 G1 X${x} Y${y} F${f}`);
    },
    [toX, from.y, feed],
  );
  await page.waitForFunction(() =>
    (window as unknown as { lowriderSimulator: { status(): string } }).lowriderSimulator
      .status()
      .includes('Run'),
  );
  await page.waitForFunction(() =>
    (window as unknown as { lowriderSimulator: { status(): string } }).lowriderSimulator
      .status()
      .startsWith('<Idle'),
  );
  // the last report and the paint that follows it
  await page.waitForTimeout(500);
  const rows = await page.evaluate(() => (window as unknown as { __glide: Sample[] }).__glide);
  return { rows, g };
}

/** The samples grouped by the report they were drawn on the way to, in order */
function byReport(rows: Sample[]) {
  const groups = new Map<string, Sample[]>();
  for (const row of rows) {
    const key = row.r.join();
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

test('the cross glides to each report: it never leads the reported position, never goes back, and takes many places between two reports', async ({
  page,
}) => {
  await countPaints(page);
  await connectedDrawing(page);
  const { a, b } = await twoPlaces(page);
  await moveTo(page, a.x, a.y);
  const toX = Math.round((a.x + Math.min(150, b.x - a.x)) * 10) / 10;
  const before = await paints(page);
  // 50 mm/s: 5 mm between two reports
  const { rows, g } = await driveAndSample(page, a, toX, 3000);
  const during = await paints(page);

  // one record per paint that moved the cross: 60 a second while it was on its way
  expect(rows.length).toBeGreaterThan(60);
  // never ahead of the newest report along the travel (+X), never back, and the other axes stay where the machine says
  let last = -Infinity;
  let worstLead = -Infinity;
  for (const row of rows) {
    worstLead = Math.max(worstLead, row.d[0] - row.r[0]);
    expect(row.d[0]).toBeGreaterThanOrEqual(last - 1e-9);
    expect(row.d[1]).toBeCloseTo(row.r[1], 3);
    expect(row.d[2]).toBeCloseTo(row.r[2], 3);
    last = row.d[0];
  }
  expect(worstLead).toBeLessThanOrEqual(0.0006);

  // smooth: between two reports the drawn x takes many distinct values (the stepping cross took one)
  const groups = byReport(rows);
  const middle = groups.slice(Math.floor(groups.length * 0.25), Math.ceil(groups.length * 0.75));
  expect(middle.length).toBeGreaterThanOrEqual(5);
  const distinct = middle.map((rowsOfOne) => new Set(rowsOfOne.map((r) => r.d[0])).size);
  const sorted = [...distinct].sort((x, y) => x - y);
  expect(sorted[Math.floor(sorted.length / 2)]).toBeGreaterThanOrEqual(4);
  expect(distinct.filter((n) => n >= 3).length).toBeGreaterThanOrEqual(middle.length * 0.8);

  const step = Math.max(
    ...groups.map((rowsOfOne, i) => (i ? rowsOfOne[0]!.r[0] - groups[i - 1]![0]!.r[0] : 0)),
  );
  const lags = rows.map((r) => r.r[0] - r.d[0]);
  // it lags – by about one report interval (one step), not by more than two – and the lag can be seen
  expect(Math.max(...lags)).toBeGreaterThan(step * 0.3);
  expect(Math.max(...lags)).toBeLessThanOrEqual(step * 2);

  // the canvas shows what the attribute says: the marker's pixels are centred on the drawn place (within a pixel or two),
  // never on the reported one, which lies several pixels ahead
  const checked = rows.filter((r) => r.px && Math.abs(r.r[0] - r.d[0]) * g.scale > 4);
  expect(checked.length).toBeGreaterThan(5);
  for (const row of checked) {
    const drawnPx = g.originX + row.d[0] * g.scale;
    const reportedPx = g.originX + row.r[0] * g.scale;
    expect(row.px!.n).toBeGreaterThan(20);
    expect(Math.abs(row.px!.x - drawnPx)).toBeLessThan(2.5);
    expect(Math.abs(row.px!.x - drawnPx)).toBeLessThan(Math.abs(row.px!.x - reportedPx));
  }

  // it ends on the report, exactly: the machine is where the last report says, and so is the cross
  const end = rows[rows.length - 1]!;
  expect(end.d).toEqual(end.r);
  expect(end.r[0]).toBeCloseTo(toX, 2);
  // the loop is over: nothing is painted any more…
  const rest = await paints(page);
  await page.waitForTimeout(1200);
  expect((await paints(page)).live - rest.live).toBeLessThanOrEqual(1);
  // …and the loop paints this layer only: the table picture rested all the while
  expect(during.live - before.live).toBeGreaterThanOrEqual(40);
  // (the table repaints where the move starts and ends – states change – but not once per frame: a handful of paints
  // against the live layer's hundred; a fixed 2 was too narrow for a loaded runner: 3 was seen)
  expect(during.main - before.main).toBeLessThan((during.live - before.live) / 8);
});

test('with reduced motion the cross is where the report says, at every frame – one place per report, as it was before the glide', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await connectedDrawing(page);
  const { a, b } = await twoPlaces(page);
  await moveTo(page, a.x, a.y);
  const toX = Math.round((a.x + Math.min(150, b.x - a.x)) * 10) / 10;
  const { rows } = await driveAndSample(page, a, toX, 3000);
  // a paint for each report that moved it, and never a place of its own
  expect(rows.length).toBeGreaterThan(8);
  for (const row of rows) expect(row.d).toEqual(row.r);
  for (const rowsOfOne of byReport(rows)) {
    expect(new Set(rowsOfOne.map((r) => r.d[0])).size).toBe(1);
  }
  // …and about one paint per report, not one per frame
  expect(rows.length).toBeLessThan(60);
});

test('following the machine the cross is not glided: it is where the report says and in the middle of the view, at every frame', async ({
  page,
}) => {
  await page.goto('/#simulator');
  await expect(page.getByTestId('machine-state')).toContainText('Bereit', { timeout: 20_000 });
  await goTo(page, 'Fräsen');
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Tisch', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await restingTable(page);
  await moveTo(page, 20, 20);
  const follow = page.getByRole('button', { name: 'Folgen' });
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'true');
  const { rows } = await driveAndSample(page, { x: 20, y: 20 }, 80, 3000, false);
  expect(rows.length).toBeGreaterThan(8);
  const size = await page.getByTestId('stage-canvas').evaluate((c: HTMLCanvasElement) => ({
    w: c.clientWidth,
    h: c.clientHeight,
  }));
  for (const row of rows) {
    // the report and the cross are the same place…
    expect(row.d).toEqual(row.r);
    // …which the view keeps in its middle (a cross on the way to it would be off the middle by its lag)
    const [scale, originX, originY] = row.view;
    expect(Math.abs(originX + row.d[0] * scale - size.w / 2)).toBeLessThan(1);
    expect(Math.abs(originY - row.d[1] * scale - size.h / 2)).toBeLessThan(1);
  }
  // one paint of the cross a report, as before the glide
  expect(rows.length).toBeLessThan(60);
});
