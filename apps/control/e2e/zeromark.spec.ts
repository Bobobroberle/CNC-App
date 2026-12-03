import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  connect,
  drawShape,
  goTo,
  installFakeFluidNC,
  openApp,
  openCam,
  restingTable,
  tableGeometry,
  tableSpot,
} from './helpers';

/**
 * The zero mark on the table (Stage 4, lane A: `lib/zeroMark.ts`, `drawZeroMark` (called from `drawTable`, after the work area's frame) and `drawZeroChip` in `render/draw.ts`,
 * `data-zero-mark` of `table-view`).
 *
 * The table is drawn in work coordinates, so the work zero is where the picture's origin is; it has two grey arrows with the
 * letters X and Y at their tips and a label – "Nullpunkt" without a status, "Nullpunkt G54" with one, one label
 * "Nullpunkt G54 = Maschinen-Nullpunkt" where the offset is all zero – and, where the machine is homed and the zero moved, a
 * ring for the machine's own zero. A zero out of the picture is a chip at its edge. What `TableView` writes for the tests
 * is `data-zero-mark`, a JSON of what the frame painted (`label`, `wcs`, `machine`, `place`, `onScreen`, `axes`); the canvas
 * itself is looked at through the words it is asked to paint (`strokeText` for the label and the letters, which have a rim;
 * `fillText` only for the chip) and through pixels.
 *
 * The machine is the e2e's fake FluidNC (`installFakeFluidNC`: `window.__status` is what the next `?` is answered with; a
 * `$H` is answered with the homing message), so the offset, the homing and the system are the test's.
 *
 * Run first by the e2e lane of Stage 4 (tablet and desktop, one worker, a private build): 6 cases each, all green after one repair of
 * the pixel case – the program of the drawing starts at the zero, so the cutter's marker (`drawToolMark`, a disc of 0.18 alpha in
 * the text colour and a cross, painted over the table) lies on the inner part of both arrows; there the grey is the token blended
 * 18 % towards the text colour, which the pixel count accepts as well as the plain token. The placement itself (`placeZeroMark`)
 * is held by `test/zeroMark.test.ts`, not by a box in the page.
 */

interface ZeroMark {
  label: string;
  wcs: string | null;
  machine: boolean;
  place: 'q1' | 'q4' | 'q2' | 'q3' | 'edge';
  onScreen: boolean;
  axes: 'xy' | 'xz';
}

const tableView = (page: Page) => page.getByTestId('table-view');

/** What the table said about the zero in its last frame; null where the picture has the plain cross (no attribute) */
async function mark(page: Page): Promise<ZeroMark | null> {
  const raw = await tableView(page).getAttribute('data-zero-mark');
  return raw === null ? null : (JSON.parse(raw) as ZeroMark);
}

const status = (page: Page, text: string) =>
  page.evaluate((s) => {
    (window as unknown as { __status: string }).__status = s;
  }, text);

/** The words the table's canvas is asked to paint: with a rim (`strokeText`) or without (`fillText`, the chip's) */
async function spyOnWords(page: Page) {
  await page.addInitScript(() => {
    const words = { stroke: [] as string[], fill: [] as string[] };
    (window as unknown as { __words: typeof words }).__words = words;
    const proto = CanvasRenderingContext2D.prototype;
    for (const [name, into] of [
      ['strokeText', words.stroke],
      ['fillText', words.fill],
    ] as const) {
      const real = proto[name];
      proto[name] = function (this: CanvasRenderingContext2D, ...args: Parameters<typeof real>) {
        if (this.canvas.dataset.testid === 'stage-canvas') into.push(String(args[0]));
        return real.apply(this, args);
      };
    }
  });
}
const words = (page: Page) =>
  page.evaluate(() => {
    const w = (window as unknown as { __words: { stroke: string[]; fill: string[] } }).__words;
    return { stroke: [...w.stroke], fill: [...w.fill] };
  });
const forgetWords = (page: Page) =>
  page.evaluate(() => {
    const w = (window as unknown as { __words: { stroke: string[]; fill: string[] } }).__words;
    w.stroke.length = 0;
    w.fill.length = 0;
  });

const cluster = (page: Page, name: 'Vergrößern' | 'Verkleinern' | 'Einpassen') =>
  camDom(page).cluster.getByRole('button', { name, exact: true });

/**
 * The drawing workspace with one plate next to the zero (10 mm from it on both axes), fitted and at rest. Near on purpose: "Verkleinern"
 * stops at half the fitted scale (CLAUDE.md, "The view cluster"), so a zero that the fit leaves out must be near enough for
 * that floor – 10 mm from the plate is.
 */
async function drawing(page: Page) {
  await openCam(page);
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '60',
    'Höhe (mm)': '40',
    'X links (mm)': '10',
    'Y unten (mm)': '10',
  });
  await cluster(page, 'Einpassen').click();
  await restingTable(page);
}

/** Steps the view out until the zero is in the picture (a fit that keeps the plate need not keep the zero) */
async function zeroInView(page: Page) {
  await expect
    .poll(
      async () => {
        const m = await mark(page);
        if (m && !m.onScreen) await cluster(page, 'Verkleinern').click();
        return (await mark(page))?.onScreen;
      },
      { timeout: 20_000, intervals: [300] },
    )
    .toBe(true);
  await restingTable(page);
}

/** The simulator-free connected machine: the fake FluidNC answering `?` with `__status`, the CAM with a plate on the table */
async function connectedDrawing(page: Page, offset = '0.000,0.000,0.000') {
  await installFakeFluidNC(page);
  await spyOnWords(page);
  await openApp(page);
  await status(page, `<Idle|MPos:5.000,5.000,-10.000|FS:0,0|WCO:${offset}>`);
  await connect(page);
  await goTo(page, 'CAM');
  await drawing(page);
}

test.describe('the zero mark', () => {
  test('says only "Nullpunkt" without a status – no system name that may be stale – and has no machine zero', async ({
    page,
  }) => {
    await spyOnWords(page);
    await page.goto('/');
    await drawing(page);
    await zeroInView(page);
    const m = (await mark(page))!;
    expect(m).toMatchObject({
      label: 'Nullpunkt',
      wcs: null,
      machine: false,
      axes: 'xy',
      onScreen: true,
    });
    expect(['q1', 'q4', 'q2', 'q3']).toContain(m.place);
    // the label is painted with its rim, with the letters of the axes
    await expect
      .poll(async () => (await words(page)).stroke)
      .toEqual(expect.arrayContaining(['Nullpunkt', 'X', 'Y']));
  });

  test('names the system that is in force while a status exists, and is ONE point where the offset is all zero', async ({
    page,
  }) => {
    await connectedDrawing(page);
    await zeroInView(page);
    // the offset 0, 0, 0: the work zero is the machine zero – one label, no ring
    await expect
      .poll(async () => (await mark(page))?.label)
      .toBe('Nullpunkt G54 = Maschinen-Nullpunkt');
    expect(await mark(page)).toMatchObject({ wcs: 'G54', machine: false });
    // a zero that lies off the machine zero: its own label
    await status(page, '<Idle|MPos:35.000,25.000,-5.000|FS:0,0|WCO:30.000,20.000,-5.000>');
    await expect.poll(async () => (await mark(page))?.label).toBe('Nullpunkt G54');
    expect(await mark(page)).toMatchObject({ wcs: 'G54', machine: false });
  });

  test('marks the machine zero with a ring and a label once the machine is homed and the zero has moved – and only then', async ({
    page,
  }) => {
    // WCO −30, −20: the machine zero lies at (+30, +20) in work coordinates – inside the plate's 10…70 × 10…50 mm, so the fitted
    // view has it (an offset the other way would put it at (−30, −20), below the floor of "Verkleinern" for a picture this small)
    await connectedDrawing(page, '-30.000,-20.000,-5.000');
    await zeroInView(page);
    // not homed: the machine position is not trusted, no ring
    await expect.poll(async () => (await mark(page))?.label).toBe('Nullpunkt G54');
    expect((await mark(page))!.machine).toBe(false);
    // homed (the fake answers the homing line like FluidNC does)
    await page.evaluate(() =>
      (window as unknown as { __socket: { send(text: string): void } }).__socket.send('$H'),
    );
    // the ring lies at (30, 20) mm of the picture, in the fitted view: the next frame paints it
    await expect.poll(async () => (await mark(page))!.machine).toBe(true);
    await expect.poll(async () => (await words(page)).stroke).toContain('Maschinen-Nullpunkt');
    // …and where the offset is zero again it is one point and one label, homed or not
    await status(page, '<Idle|MPos:5.000,5.000,-10.000|FS:0,0|WCO:0.000,0.000,0.000>');
    await expect
      .poll(async () => (await mark(page))?.label)
      .toBe('Nullpunkt G54 = Maschinen-Nullpunkt');
    expect((await mark(page))!.machine).toBe(false);
  });

  test('paints two grey arrows and the letters at their tips: the pixels are those of the tokens', async ({
    page,
  }) => {
    await spyOnWords(page);
    await page.goto('/');
    await drawing(page);
    await zeroInView(page);
    const spot = await tableSpot(page, { x: 0, y: 0 });
    const g = await tableGeometry(page);
    const near = await page.getByTestId('stage-canvas').evaluate(
      (canvas: HTMLCanvasElement, at) => {
        const ctx = canvas.getContext('2d')!;
        const scale = canvas.width / canvas.getBoundingClientRect().width;
        const token = (name: string) => {
          const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
          return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        };
        /** Pixels of the box (CSS px from the canvas's corner) within `level` of one of the colours */
        const count = (
          x: number,
          y: number,
          w: number,
          h: number,
          wanted: number[][],
          level: number,
        ) => {
          const data = ctx.getImageData(
            Math.round(x * scale),
            Math.round(y * scale),
            Math.max(1, Math.round(w * scale)),
            Math.max(1, Math.round(h * scale)),
          ).data;
          let n = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (wanted.some((c) => [0, 1, 2].every((k) => Math.abs(data[i + k]! - c[k]!) <= level)))
              n++;
          }
          return n;
        };
        // The drawing's program starts at the zero, so the cutter's marker (a disc of 0.18 alpha in the text colour, `drawToolMark`)
        // lies over the inner part of the arrows: there the grey is the grey blended 18 % towards the text colour (measured on
        // the tablet project: #9aa0a6 over the table's ground reads 168,173,179 inside the disc – exactly that blend).
        const muted = token('--stage-muted');
        const text = token('--stage-text');
        const under = muted.map((m, k) => Math.round(m + 0.18 * (text[k]! - m)));
        const x = at.x - at.left;
        const y = at.y - at.top;
        return {
          // the X arrow's shaft, 18 px from the zero, 2 px thick (the grey of `--stage-muted`; a line is within 2 levels)
          shaftX: count(x + 14, y - 3, 8, 6, [muted, under], 3),
          // the Y arrow's shaft 18 px above it
          shaftY: count(x - 3, y - 22, 6, 8, [muted, under], 3),
          // the letters: a weight-600 14 px glyph is antialiased, so the colour is looked for within 24 levels
          letterX: count(x + 40, y - 9, 12, 16, [token('--stage-axis-x')], 24),
          letterY: count(x - 6, y - 56, 12, 16, [token('--stage-axis-y')], 24),
        };
      },
      { x: spot.x, left: g.box.x, y: spot.y, top: g.box.y },
    );
    expect(near.shaftX, 'the X arrow').toBeGreaterThan(4);
    expect(near.shaftY, 'the Y arrow').toBeGreaterThan(4);
    expect(near.letterX, 'the letter X in the colour of the X axis').toBeGreaterThan(0);
    expect(near.letterY, 'the letter Y in the colour of the Y axis').toBeGreaterThan(0);
  });

  test('is a chip at the picture’s edge, with the same label and no arrows or letters, where the zero is out of the picture', async ({
    page,
  }) => {
    await connectedDrawing(page, '30.000,20.000,-5.000');
    // a second plate far from the zero: the fit takes in both, the view then goes in until the zero leaves the picture
    await drawShape(page, 'Rechteck', {
      'Breite (mm)': '60',
      'Höhe (mm)': '40',
      'X links (mm)': '900',
      'Y unten (mm)': '900',
    });
    await cluster(page, 'Einpassen').click();
    await restingTable(page);
    await expect
      .poll(
        async () => {
          if ((await mark(page))?.onScreen) await cluster(page, 'Vergrößern').click();
          return (await mark(page))?.onScreen;
        },
        { timeout: 20_000, intervals: [300] },
      )
      .toBe(false);
    await restingTable(page);
    const m = (await mark(page))!;
    expect(m).toMatchObject({ place: 'edge', onScreen: false, label: 'Nullpunkt G54' });
    // The arrows and the letters are painted while the zero is less than `ZERO_REACH` (80 px) out of the picture – a piece of an
    // arrow still shows – so the letters are asked for only once the zero is further out: the view goes in step by step, each step
    // a fresh frame, until a frame has painted the chip (words without a rim) and none of the letters or the label with its rim
    await expect
      .poll(
        async () => {
          await forgetWords(page);
          await cluster(page, 'Vergrößern').click();
          await restingTable(page);
          const painted = await words(page);
          return (
            painted.fill.includes('Nullpunkt G54') &&
            !painted.stroke.includes('Nullpunkt G54') &&
            !painted.stroke.includes('X') &&
            !painted.stroke.includes('Y')
          );
        },
        { timeout: 30_000, intervals: [300] },
      )
      .toBe(true);
    expect(await mark(page)).toMatchObject({ place: 'edge', onScreen: false });
  });

  test('is no entry of the legend – the mark needs no word beside the picture', async ({
    page,
  }) => {
    await page.goto('/');
    await drawing(page);
    await expect(page.getByTestId('stage-legend')).not.toContainText('Nullpunkt');
    await expect(page.getByTestId('stage-legend')).not.toContainText('Maschinen-Nullpunkt');
  });
});
