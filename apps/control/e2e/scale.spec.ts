import { expect, test, type Page } from '@playwright/test';
import { goTo, openDemo } from './helpers';

// A scan by stops measures the scale of the surface before it plans: the calibration holds at the distance the plate lay at, and a
// surface that is farther from the camera (the operator's table: the content shifted by 237 px where 347 were expected, 0.68) puts
// every feature of an overlap on the map twice. The simulator's camera can be given a scale the app does not know
// (`lowriderCameraLag.scale`: real px/mm over believed, 0.68 = farther away) – one constant factor, no model of Z. What the tests
// hold is what the app does with it: the factor it measures (`stats().scale`), what it plans with (the pictures it takes), what it
// says, and what it leaves alone. The simulator's texture is faint (a speckle) – the scene is the blanks of the series flow, on
// which the spike found a clear answer; the precision plate is NO scale ruler (10 mm pitch against a hop of 2–3 pitches: the
// lattice is ambiguous by a period, the probe must say nothing there, E10).
//
// Every case sets the scale, clears the map, waits for the canvas to paint with it, scans, and reads before anything moves the
// machine again (the auto-tiler is by design at the map's factor, E8).

test.beforeEach(({}, info) => {
  test.skip(info.project.name === 'ipad', 'the touch project adds nothing here');
});

interface Area {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface ScaleResult {
  factor: number;
  source: 'measured' | 'map' | 'calibrated';
  inBand: boolean;
  reason: string | null;
  x: number | null;
  y: number | null;
  hopsMm: { x: number | null; y: number | null };
  probeStops: number;
  mapCleared: 'scale' | 'height' | null;
}

interface Stats {
  scale: ScaleResult;
  rest: { fixed: number; adaptive: number; unsure: number };
  probeMs: number;
  probeLooks: number[];
  seconds: number;
}

type W = {
  lowriderMap: {
    store(): {
      clear(): void;
      cancelScan(): void;
      scanArea(area: Area, options?: { precise?: boolean }): Promise<boolean>;
      tiles: number;
      scan: { probing?: boolean } | null;
      scale: { factor: number; z: number } | null;
      extent: Area | null;
      lastScale: ScaleResult | null;
    };
    stats(): Stats | null;
    estimate(area: Area): {
      stops: { count: number; seconds: number; probeSeconds: number } | null;
    } | null;
    picture(): {
      gray: Uint8Array;
      valid: Uint8Array;
      width: number;
      height: number;
      left: number;
      top: number;
      pxPerMm: number;
    } | null;
  };
  lowriderCameraLag: Record<string, number | boolean>;
  lowriderSimulator: {
    status(): string;
    line(raw: string): string[];
    mpos: { x: number; y: number; z: number };
  };
};

/** The blanks of the series scene, the simulator fast, and the area of the series test (work −35…215 × −17…190) in machine mm */
async function blanksScene(page: Page): Promise<Area> {
  await openDemo(page);
  await goTo(page, 'Einstellungen', 'Verbindung');
  const sim = page.getByTestId('simulator-card');
  await sim.getByRole('button', { name: 'Rohlinge für eine Serie' }).click();
  await expect(sim).toContainText('zwei Anhänger liegen aufeinander');
  await sim.getByRole('button', { name: '50×' }).click();
  const wco = await page.evaluate(() => {
    const m = /WCO:([-\d.]+),([-\d.]+)/.exec((window as unknown as W).lowriderSimulator.status())!;
    return [Number(m[1]), Number(m[2])] as const;
  });
  return { minX: -35 + wco[0], maxX: 215 + wco[0], minY: -17 + wco[1], maxY: 190 + wco[1] };
}

interface Run {
  ok: boolean;
  tiles: number;
  stats: Stats;
  map: { factor: number; z: number } | null;
  extent: Area | null;
}

/** One scan: the camera's scale set (and what else), the map cleared unless `keep`, the canvas given time to paint with it */
async function scan(
  page: Page,
  area: Area,
  o: {
    scale: number;
    precise?: boolean;
    keep?: boolean;
    camera?: Record<string, number | boolean>;
  },
): Promise<Run> {
  return page.evaluate(
    async ([a, opt]) => {
      const w = window as unknown as W;
      Object.assign(w.lowriderCameraLag, { scale: opt.scale, ...(opt.camera ?? {}) });
      if (!opt.keep) w.lowriderMap.store().clear();
      await new Promise((r) => setTimeout(r, 300));
      const ok = await w.lowriderMap.store().scanArea(a, { precise: opt.precise ?? true });
      const run = {
        ok,
        tiles: w.lowriderMap.store().tiles,
        stats: JSON.parse(JSON.stringify(w.lowriderMap.stats())) as Stats,
        map: w.lowriderMap.store().scale,
        extent: w.lowriderMap.store().extent,
      };
      // the camera as it was: a later case sets what it needs
      Object.assign(w.lowriderCameraLag, { scale: 1, flat: false, ms: 0 });
      return run;
    },
    [area, o] as const,
  );
}

/** The log of the app, as the operator reads it (Service & Diagnose) */
async function logText(page: Page): Promise<string> {
  await goTo(page, 'Service & Diagnose', 'Diagnose');
  return page.getByTestId('log').innerText();
}

/** The photo map panel (Einrichten → Kamera → "Fläche scannen"), opened */
async function scanPanel(page: Page) {
  await goTo(page, 'Einrichten');
  await page
    .getByRole('group', { name: 'Bereich' })
    .getByRole('button', { name: 'Kamera' })
    .click();
  const camera = page
    .getByTestId('camera-card')
    .getByRole('button', { name: 'Kamera einschalten' });
  if (await camera.isVisible()) await camera.click();
  const section = page
    .locator('.section[data-fold]')
    .filter({ has: page.getByRole('heading', { name: 'Fläche scannen', exact: true }) });
  if ((await section.getAttribute('data-open')) === null) {
    await section.locator('[data-fold-trigger]').first().click();
  }
  const panel = page.getByTestId('photo-map-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** One cell of the map as a coarse grid: machine mm (cell index, mean grey over its valid pixels) – only cells that are whole */
type Grid = [number, number, number][];

/**
 * The map as it is now, averaged into cells of 2 mm (a cell counts where nearly all its pixels are covered). Both maps of a
 * scene are in machine mm, so two scans of one table can be laid against each other cell by cell: where a picture is laid at
 * the wrong scale the content lies elsewhere and the two maps stop agreeing.
 */
async function gridOf(page: Page): Promise<Grid> {
  return page.evaluate(() => {
    const pic = (window as unknown as W).lowriderMap.picture();
    if (!pic) return [];
    const cell = 2;
    const acc = new Map<string, { ix: number; iy: number; sum: number; n: number }>();
    for (let v = 0; v < pic.height; v++)
      for (let u = 0; u < pic.width; u++) {
        const k = v * pic.width + u;
        if (!pic.valid[k]) continue;
        const x = pic.left + (u + 0.5) / pic.pxPerMm;
        const y = pic.top - (v + 0.5) / pic.pxPerMm;
        const ix = Math.floor(x / cell);
        const iy = Math.floor(y / cell);
        const key = `${ix},${iy}`;
        const a = acc.get(key) ?? { ix, iy, sum: 0, n: 0 };
        a.sum += pic.gray[k]!;
        a.n++;
        acc.set(key, a);
      }
    const whole = 0.8 * cell * cell * pic.pxPerMm * pic.pxPerMm;
    return [...acc.values()].filter((a) => a.n >= whole).map((a) => [a.ix, a.iy, a.sum / a.n]);
  });
}

/** Normalised correlation of two maps over the cells both have (and how many that is) */
function agreement(a: Grid, b: Grid): { cells: number; ncc: number } {
  const at = new Map(b.map(([ix, iy, g]) => [`${ix},${iy}`, g]));
  const pairs: [number, number][] = [];
  for (const [ix, iy, g] of a) {
    const h = at.get(`${ix},${iy}`);
    if (h !== undefined) pairs.push([g, h]);
  }
  const n = pairs.length;
  if (n < 2) return { cells: n, ncc: 0 };
  const ma = pairs.reduce((s, p) => s + p[0], 0) / n;
  const mb = pairs.reduce((s, p) => s + p[1], 0) / n;
  let sab = 0,
    saa = 0,
    sbb = 0;
  for (const [g, h] of pairs) {
    sab += (g - ma) * (h - mb);
    saa += (g - ma) ** 2;
    sbb += (h - mb) ** 2;
  }
  return { cells: n, ncc: sab / Math.sqrt(saa * sbb) };
}

/** The map's extent holds the scanned area: what a picture shows is worked out with the scale the plan was made with */
function expectCovers(extent: Area | null, area: Area) {
  expect(extent).not.toBeNull();
  expect(extent!.minX).toBeLessThanOrEqual(area.minX + 1);
  expect(extent!.minY).toBeLessThanOrEqual(area.minY + 1);
  expect(extent!.maxX).toBeGreaterThanOrEqual(area.maxX - 1);
  expect(extent!.maxY).toBeGreaterThanOrEqual(area.maxY - 1);
}

/**
 * How well the map made at 0.68 must agree with the one made at 1 (normalised correlation of 2 mm cells). Measured on the simulator:
 * 1.000 (to three places) with the pictures laid right; 0.63 with a temporary mutant that took the pixel transform of `lay` at the
 * plain calibration and left the extent, the plan, the factor and the log at the measured one – every other assertion of this
 * file stayed green under it, this one is the case that goes red.
 */
const MAP_AGREES = 0.95;

const keptPxPerMm = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem('lowrider-control.settings');
    return raw ? (JSON.parse(raw) as { camera?: { pxPerMm?: number } }).camera?.pxPerMm : undefined;
  });

test('a scan by stops measures the scale of the surface: right where it is the calibration, 0.68 and 1.11 where it is not', async ({
  page,
}) => {
  test.setTimeout(900_000);
  const area = await blanksScene(page);
  const before = await keptPxPerMm(page);
  // the estimate counts the probe (three pauses and the way over its stops), and says how much of it that is
  const est = await page.evaluate(
    (a) => (window as unknown as W).lowriderMap.estimate(a)!.stops!,
    area,
  );
  expect(est.probeSeconds).toBeGreaterThan(3);
  expect(est.seconds).toBeGreaterThan(est.probeSeconds);

  // E1 – the reference (the calibration is right): measured, inside the band, the factor exactly 1, nothing said
  const e1 = await scan(page, area, { scale: 1 });
  expect(e1.ok).toBe(true);
  expect(e1.stats.scale).toMatchObject({
    factor: 1,
    source: 'measured',
    inBand: true,
    reason: null,
    probeStops: 3,
    mapCleared: null,
  });
  console.log(
    'E1 (scale 1): x',
    e1.stats.scale.x,
    'y',
    e1.stats.scale.y,
    'factor',
    e1.stats.scale.factor,
    'hops',
    JSON.stringify(e1.stats.scale.hopsMm),
    'probe s',
    (e1.stats.probeMs / 1000).toFixed(1),
    'tiles',
    e1.tiles,
  );
  // the simulator's own mechanics (a travel 0.15 % off in X, 0.15 % the other way in Y) are what it measured
  expect(Math.abs(e1.stats.scale.x! - 1)).toBeLessThan(0.01);
  expect(Math.abs(e1.stats.scale.y! - 1)).toBeLessThan(0.01);
  expect(e1.stats.scale.hopsMm.x).toBeGreaterThan(30);
  expect(e1.map).toBeNull();
  expect(e1.tiles).toBe(16);
  expectCovers(e1.extent, area);
  expect(e1.stats.probeLooks).toEqual([2, 2, 2]);
  // the map at the calibration's scale, as a coarse grid: what the map made at 0.68 is held against below
  const reference = await gridOf(page);
  expect(reference.length).toBeGreaterThan(1000);
  let log = await logText(page);
  expect(log).not.toContain('weiter von der Kamera');
  expect(log).not.toContain('näher an der Kamera');
  // the panel says it, quietly
  await scanPanel(page);
  await expect(page.getByTestId('scan-scale-line')).toContainText('Geprüft:');
  await expect(page.getByTestId('scan-scale-line')).toContainText('es gilt die Kalibrierung');

  // E2 – a surface farther away (the operator's case): 0.68 measured, the plan made with it, the warning said once
  const e2 = await scan(page, area, { scale: 0.68 });
  expect(e2.ok).toBe(true);
  expect(e2.stats.scale.source).toBe('measured');
  expect(e2.stats.scale.inBand).toBe(false);
  expect(Math.abs(e2.stats.scale.factor - 0.68)).toBeLessThan(0.03);
  expect(e2.stats.scale.probeStops).toBe(3);
  expect(e2.map!.factor).toBe(e2.stats.scale.factor);
  console.log(
    'E2 (scale 0.68): x',
    e2.stats.scale.x,
    'y',
    e2.stats.scale.y,
    'factor',
    e2.stats.scale.factor,
    'tiles',
    e2.tiles,
    'probe s',
    (e2.stats.probeMs / 1000).toFixed(1),
  );
  // fewer pictures cover the same area: each shows less of it per pixel – 9 against 16 by the plan's arithmetic
  expect(e2.tiles).toBeLessThan(0.7 * e1.tiles);
  expectCovers(e2.extent, area);
  // WHERE the pictures lie: the map made at 0.68 shows the table where the map made at the calibration's scale shows it. A picture
  // laid at the wrong scale puts its content elsewhere (the farther from the middle of the picture, the more), and the two maps
  // stop agreeing – the extent above and the counts cannot see that. Measured: see the log line below.
  const g2 = await gridOf(page);
  const same = agreement(reference, g2);
  console.log('MAP AT 0.68 AGAINST THE MAP AT 1: cells', same.cells, 'ncc', same.ncc.toFixed(4));
  expect(same.cells).toBeGreaterThan(1000);
  expect(same.ncc).toBeGreaterThan(MAP_AGREES);
  log = await logText(page);
  expect(log).toContain('weiter von der Kamera entfernt');
  // the percent the log says is the one of the factor that was measured (not a number of its own)
  expect(log).toContain(`${Math.round((1 - e2.stats.scale.factor) * 100)} % kleiner`);
  // the panel's line says it too, with the same factor
  await scanPanel(page);
  await expect(page.getByTestId('scan-scale-line')).toContainText('Gemessen:');
  await expect(page.getByTestId('scan-scale-line')).toContainText('% kleiner');
  log = await logText(page);
  // never the calibration
  expect(await keptPxPerMm(page)).toBe(before);

  // E9 – the same surface at the calibration's scale again, onto the map that was made at 0.68: the map is cleared, said, factor 1
  const e9 = await scan(page, area, { scale: 1, keep: true });
  expect(e9.stats.scale).toMatchObject({ factor: 1, source: 'measured', mapCleared: 'scale' });
  expect(e9.map).toBeNull();
  expect(e9.tiles).toBe(16);
  expect(await logText(page)).toContain('weicht von dem der Karte ab');

  // E4 – a surface nearer to the camera: 1.11
  const e4 = await scan(page, area, { scale: 1.11 });
  expect(Math.abs(e4.stats.scale.factor - 1.11)).toBeLessThan(0.03);
  expect(e4.stats.scale.source).toBe('measured');
  console.log(
    'E4 (scale 1.11): factor',
    e4.stats.scale.factor,
    'x',
    e4.stats.scale.x,
    'y',
    e4.stats.scale.y,
  );
  expectCovers(e4.extent, area);
  expect(await logText(page)).toContain('näher an der Kamera');

  // E8 – the auto-tiler after a corrected scan: a third of a picture further, at rest at camera height, lays a picture at the
  // MAP's factor, not the calibration – the factor stays and the map grows
  const tiles = await page.evaluate(() => (window as unknown as W).lowriderMap.store().tiles);
  await page.evaluate(() => {
    const sim = (window as unknown as W).lowriderSimulator;
    const m = /MPos:([-\d.]+),([-\d.]+)/.exec(sim.status())!;
    // 60 mm along X: more than a third of the picture, still inside the area
    sim.line(`G90 G53 G1 X${Number(m[1]) + 60} Y${Number(m[2])} F6000`);
  });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as W).lowriderMap.store().tiles), {
      timeout: 60_000,
    })
    .toBeGreaterThan(tiles);
  const after = await page.evaluate(() => (window as unknown as W).lowriderMap.store().scale);
  expect(after!.factor).toBe(e4.map!.factor);
  expect(await keptPxPerMm(page)).toBe(before);
});

test('with a stop for every picture and the adaptive wait (the operator’s "Mit Halt (genau)"), and where nothing can be measured: no factor, no warning', async ({
  page,
}) => {
  test.setTimeout(900_000);
  const area = await blanksScene(page);

  // E5 – a table with nothing on it, at the calibration and at 0.68: no value, the calibration, the log line and no warning
  for (const scale of [1, 0.68]) {
    const run = await scan(page, area, { scale, camera: { flat: true } });
    expect(run.ok).toBe(true);
    expect(run.stats.scale.factor).toBe(1);
    expect(run.stats.scale.source).toBe('calibrated');
    expect(['score', 'margin', 'unsteady', 'halves-none', 'rim-none']).toContain(
      run.stats.scale.reason,
    );
    expect(run.map).toBeNull();
  }
  const log = await logText(page);
  expect(log).toContain('nicht geprüft');
  expect(log).not.toContain('weiter von der Kamera');

  // E6 – a camera late by 0.8 s at the calibration's scale: still exactly 1 (a picture still on its way is no pair)
  const e6 = await scan(page, area, { scale: 1, camera: { ms: 800 } });
  expect(e6.stats.scale.factor).toBe(1);
  expect(e6.stats.scale.source).toBe('measured');
  expect(e6.stats.scale.inBand).toBe(true);
  console.log(
    'LAG 0.8 s: looks per stop',
    e6.stats.probeLooks.join(','),
    'x',
    e6.stats.scale.x,
    'y',
    e6.stats.scale.y,
  );
  // …and one that is later than the wait can cover: the retries are taken, the answer is still not made up
  const late = await scan(page, area, { scale: 1, camera: { ms: 1500 } });
  expect(late.stats.scale.factor).toBe(1);
  expect(late.stats.probeLooks.some((n) => n > 2)).toBe(true);
  console.log(
    'LAG 1.5 s: looks per stop',
    late.stats.probeLooks.join(','),
    late.stats.scale.reason,
  );

  // E3 – not precise (the adaptive wait, as the operator scanned): the same factor – last: it is the one that warns
  const e3 = await scan(page, area, { scale: 0.68, precise: false });
  expect(e3.ok).toBe(true);
  expect(e3.stats.scale.source).toBe('measured');
  expect(Math.abs(e3.stats.scale.factor - 0.68)).toBeLessThan(0.03);
  expect(e3.stats.rest.fixed + e3.stats.rest.adaptive + e3.stats.rest.unsure).toBeGreaterThan(0);
  console.log('E3 (adaptive wait, scale 0.68): factor', e3.stats.scale.factor);
});

test('a probe that is cancelled leaves the map as it was', async ({ page }) => {
  test.setTimeout(600_000);
  const area = await blanksScene(page);

  // a map at 0.68 to hold on to
  const first = await scan(page, area, { scale: 0.68 });
  expect(first.map).not.toBeNull();

  // E7 – cancelled during the probe: nothing decided, nothing cleared, the old map and its scale stay
  const result = await page.evaluate(async (a) => {
    const w = window as unknown as W;
    const store = w.lowriderMap.store();
    const tiles = store.tiles;
    const scale = store.scale;
    Object.assign(w.lowriderCameraLag, { scale: 1.11 });
    await new Promise((r) => setTimeout(r, 300));
    const done = store.scanArea(a, { precise: true });
    const give = performance.now() + 30_000;
    while (!w.lowriderMap.store().scan?.probing) {
      if (performance.now() > give) throw new Error('the probe never began');
      await new Promise((r) => setTimeout(r, 5));
    }
    // let it get under way: a stop or so
    await new Promise((r) => setTimeout(r, 1500));
    const probing = w.lowriderMap.store().scan?.probing === true;
    w.lowriderMap.store().cancelScan();
    const ok = await done;
    Object.assign(w.lowriderCameraLag, { scale: 1 });
    return {
      ok,
      probing,
      tiles: [tiles, w.lowriderMap.store().tiles],
      scale: [scale, w.lowriderMap.store().scale],
    };
  }, area);
  expect(result.probing).toBe(true);
  expect(result.ok).toBe(false);
  expect(result.tiles[1]).toBe(result.tiles[0]);
  expect(result.scale[1]).toEqual(result.scale[0]);
  // a cancelled scan decides nothing about the scale
  const log = await logText(page);
  expect(log).toContain('Scan abgebrochen');
});

test('the precision plate is no scale ruler: its lattice gives no value at the calibration’s scale and at 0.68', async ({
  page,
}) => {
  test.setTimeout(600_000);
  await openDemo(page);
  // E10 – the demo's own scene: 19 × 19 dots, 10 mm apart. A hop of 2–3 pitches fits a scale of 0.81, 1.19 or 0.5 as well as 1.
  // This case guards against FALSE LOCKS; it is no proof that the probe measures anything – an app without the probe passes it
  // too (the cases above are the ones that fail without it).
  const area: Area = { minX: 100, minY: 100, maxX: 340, maxY: 200 };
  for (const scale of [1, 0.68]) {
    const run = await scan(page, area, { scale });
    expect(run.ok).toBe(true);
    // never applied, never a lock on another period (about 0.81, 1.19, 0.5, 1.5)
    expect(run.stats.scale.factor).toBe(1);
    expect(run.stats.scale.source).not.toBe('map');
    expect(run.map).toBeNull();
    // …it says why, in a reason of the estimator or the probe's own (a lattice: the pair is ambiguous by a period)
    expect(run.stats.scale.reason).not.toBeNull();
  }
  expect(await logText(page)).not.toContain('weiter von der Kamera');
});

test('nothing measured over a map that has a scale: the scan lays at the MAP’s scale and its log line says so – not "the calibration"', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const area = await blanksScene(page);
  const first = await scan(page, area, { scale: 0.68 });
  expect(first.map).not.toBeNull();
  // a table with nothing on it measures nothing; the map has its factor for this height
  const second = await scan(page, area, { scale: 0.68, keep: true, camera: { flat: true } });
  expect(second.ok).toBe(true);
  expect(second.stats.scale).toMatchObject({ source: 'map', factor: first.map!.factor });
  expect(second.stats.scale.reason).not.toBeNull();
  // the pictures were laid at the map's factor: the map grew and kept it
  expect(second.tiles).toBeGreaterThan(first.tiles);
  expect(second.map!.factor).toBe(first.map!.factor);
  const log = await logText(page);
  expect(log).toContain('nicht neu geprüft');
  expect(log).toContain('mit dem Maßstab der Karte (0,68 ×)');
  expect(log).not.toContain('der Scan rechnet mit der Kalibrierung');
  // the panel's line says it the same way
  await scanPanel(page);
  await expect(page.getByTestId('scan-scale-line')).toContainText('Von der Karte übernommen');
});

test('a link lost at the last stop of the probe is a scan that failed: the map, its scale and the panel’s line are as they were', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const area = await blanksScene(page);
  const first = await scan(page, area, { scale: 0.68 });
  expect(first.map).not.toBeNull();
  await goTo(page, 'Einstellungen', 'Verbindung');
  const r = await page.evaluate(async (a) => {
    const w = window as unknown as W;
    const store = () => w.lowriderMap.store();
    const sim = w.lowriderSimulator;
    const before = { tiles: store().tiles, scale: store().scale, last: store().lastScale };
    // a surface at another scale: a scan that got as far as deciding would clear the map and warn
    Object.assign(w.lowriderCameraLag, { scale: 1.11 });
    await new Promise((res) => setTimeout(res, 300));
    const done = store().scanArea(a, { precise: true });
    // watch the machine: a stop is a place it stood still at, more than 5 mm from the last one; the link goes 450 ms after the third
    let ref = { x: sim.mpos.x, y: sim.mpos.y };
    let prev = { ...ref };
    let steadySince = performance.now();
    let stops = 0;
    let probingAtDrop: boolean | null = null;
    const give = performance.now() + 120_000;
    while (store().scan) {
      if (performance.now() > give) throw new Error('the scan never ended');
      await new Promise((res) => setTimeout(res, 20));
      const p = { x: sim.mpos.x, y: sim.mpos.y };
      if (Math.hypot(p.x - prev.x, p.y - prev.y) > 0.01) steadySince = performance.now();
      prev = p;
      if (performance.now() - steadySince > 150 && Math.hypot(p.x - ref.x, p.y - ref.y) > 5) {
        ref = p;
        stops++;
        if (stops === 3) {
          await new Promise((res) => setTimeout(res, 450));
          probingAtDrop = store().scan?.probing === true;
          const button = [...document.querySelectorAll('button')].find(
            (b) => b.textContent?.trim() === 'Trennen',
          );
          if (!button) throw new Error('no disconnect button');
          button.click();
          break;
        }
      }
    }
    const ok = await done;
    Object.assign(w.lowriderCameraLag, { scale: 1 });
    return {
      ok,
      stops,
      probingAtDrop,
      before,
      after: { tiles: store().tiles, scale: store().scale, last: store().lastScale },
    };
  }, area);
  // whether the link went in the window this case is about (after the third stop, the probe still on) is said, not asserted: the
  // invariants below hold wherever it went – before the last stop the probe fails (as it always did), after it nothing is decided
  console.log(
    'LINK DROP: stops seen',
    r.stops,
    'probing at the drop',
    r.probingAtDrop,
    'scan ok',
    r.ok,
  );
  expect(r.stops).toBeGreaterThanOrEqual(2);
  expect(r.ok).toBe(false);
  expect(r.after.tiles).toBe(r.before.tiles);
  expect(r.after.scale).toEqual(r.before.scale);
  expect(r.after.last).toEqual(r.before.last);
  const log = await logText(page);
  // nothing was said of the scale of this scan, and the map was not cleared for it
  expect(log).not.toContain('näher an der Kamera');
  expect(log).not.toContain('weicht von dem der Karte ab');
});

test('a Z zero that moved under a map made at a scale: the panel says so, no picture is laid on it, the next scan clears it and says why', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const area = await blanksScene(page);
  const first = await scan(page, area, { scale: 0.68 });
  expect(first.map).not.toBeNull();
  // the Z zero moves 15 mm down: the surface lies at another distance from the camera than the map's scale was measured at
  const wcoZ = await page.evaluate(() => {
    const w = window as unknown as W;
    return Number(/WCO:[-\d.]+,[-\d.]+,([-\d.]+)/.exec(w.lowriderSimulator.status())![1]);
  });
  await page.evaluate((z) => {
    (window as unknown as W).lowriderSimulator.line(`G10 L2 P0 Z${z}`);
  }, wcoZ - 15);
  await scanPanel(page);
  await expect(page.getByTestId('scan-scale-mismatch')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('scan-scale-mismatch')).toContainText('anderen Z-Nullpunkt');
  // at camera height in the new frame, more than a third of a picture further along X: nothing is laid
  const cameraHeight = first.map!.z - wcoZ;
  const tiles = await page.evaluate(() => (window as unknown as W).lowriderMap.store().tiles);
  await page.evaluate((f) => {
    const sim = (window as unknown as W).lowriderSimulator;
    sim.line(`G90 G0 Z${f}`);
    const m = /MPos:([-\d.]+),([-\d.]+)/.exec(sim.status())!;
    sim.line(`G90 G53 G1 X${Number(m[1]) + 60} Y${Number(m[2])} F6000`);
  }, cameraHeight);
  await page.waitForTimeout(6000);
  expect(await page.evaluate(() => (window as unknown as W).lowriderMap.store().tiles)).toBe(tiles);
  // the next scan finds a map made at another height, clears it before its first picture and says so
  const second = await scan(page, area, { scale: 0.68, keep: true });
  expect(second.ok).toBe(true);
  expect(second.stats.scale.mapCleared).toBe('height');
  expect(second.map).not.toBeNull();
  expect(second.map!.z).not.toBe(first.map!.z);
  expect(await logText(page)).toContain('anderen Z-Nullpunkt');
});
