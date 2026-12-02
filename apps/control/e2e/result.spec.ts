import { expect, test, type Page } from '@playwright/test';
import {
  camCard,
  camRoot,
  closeDrawers,
  drawShape,
  field,
  onStage,
  openApp,
  openParts,
  partKind,
  rested,
  restingTable,
  seedTools,
  setEye,
  tableGeometry,
  tableSpot,
  tool,
} from './helpers';

/**
 * The line of the result – the part as the cutter leaves it (`lib/camResult.ts`, `render/shapes.ts`) – and the legend that names it.
 * The table says what it draws in `data-drawing-result` (JSON, one entry for each contour that has a line to show: its part,
 * the kind of cut, the cutter's diameter, how many stretches differ from the drawn line, their length and where the first
 * begins) and `data-result-pending` (while lines are still being worked out, in slices between the frames).
 *
 * The numbers are hand-checked ones: a 40 × 30 pocket with the 6 mm cutter has an arc of radius 3 round each of the centres
 * (3,3), (37,3), (37,27), (3,27) – 2 π r = 18.85 mm of line in all.
 *
 * Layout M (Stage 3.2): the drawing's cutter is the "Werkzeug" of the properties window's tab Zeichnung, a part's own cutter the
 * "Werkzeug von Teil n" of its tab Teil, the eye and the rows are in the parts window (mounted while it is open), "Messen" is a tool
 * of the column – and a window over the table takes the taps that land on it, so every gesture starts with the windows put away.
 * What the table draws (its pixels, the data, the legend) is the same as before: that is what these cases measure.
 */

const table = (page: Page) => page.getByTestId('table-view');
const cam = (page: Page) => camRoot(page);
interface Line {
  part: number;
  c: number;
  kind: string;
  d: number;
  stretches: number;
  length: number;
  first: { x: number; y: number };
}
const lines = async (page: Page): Promise<Line[] | null> => {
  const text = await table(page).getAttribute('data-drawing-result');
  return text === null ? null : (JSON.parse(text) as Line[]);
};
const selectedBox = async (page: Page) =>
  ((await table(page).getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
const legendIds = (page: Page) =>
  page
    .getByTestId('stage-legend')
    .locator(':scope > li')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-legend')));
const legendText = (page: Page) =>
  page.getByTestId('stage-legend').locator('li[data-legend="result"]');
/** The drawing's own cutter: T1 8 mm, T3 6 mm … (chosen in the properties window, which is put away again) */
async function cutter(page: Page, id: string) {
  await (await field(page, 'Werkzeug')).selectOption(id);
  await closeDrawers(page);
}

async function openCam(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await expect(camCard(page)).toBeVisible();
}

/** A 40 × 30 pocket at the work zero, cut with the 6 mm cutter */
async function pocket(page: Page) {
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '30' });
  await (await partKind(cam(page), 1)).selectOption('pocket');
  await cutter(page, 't3');
  await expect.poll(() => lines(page)).not.toBeNull();
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (t) => localStorage.setItem('lowrider-control.theme', JSON.stringify(t)),
        theme,
      );
    });

    test('a pocket of 40 × 30 with the 6 mm cutter: four arcs of radius 3 – on the data and on the canvas', async ({
      page,
    }) => {
      await pocket(page);
      await restingTable(page);
      const [line, ...more] = (await lines(page))!;
      expect(more).toEqual([]);
      expect(line).toMatchObject({ c: 0, kind: 'pocket', d: 6, stretches: 4 });
      expect(Math.abs(line!.length - 2 * Math.PI * 3)).toBeLessThan(0.3);
      // where the first stretch begins lies on the arc round one of the four centres, radius 3
      const centres = [
        { x: 3, y: 3 },
        { x: 37, y: 3 },
        { x: 37, y: 27 },
        { x: 3, y: 27 },
      ];
      const dist = (p: { x: number; y: number }, c: { x: number; y: number }) =>
        Math.hypot(p.x - c.x, p.y - c.y);
      const centre = centres.reduce((best, c) =>
        Math.abs(dist(line!.first, c) - 3) < Math.abs(dist(line!.first, best) - 3) ? c : best,
      );
      expect(Math.abs(dist(line!.first, centre) - 3)).toBeLessThan(0.03);

      // the canvas: a place on that arc that is in a dash of the phantom line (10 px dash, 3 px gap, two 1.5 px dots: the pattern
      // is 22 px long and starts where the stretch does) and well clear of the drawn line – the arc leaves it only slowly:
      // 6 px from both edges of the corner – has the colour of the drawn line; a place inside the arc, off every line, has not
      const corner = { x: centre.x < 20 ? 0 : 40, y: centre.y < 15 ? 0 : 30 };
      const angle = (p: { x: number; y: number }) => Math.atan2(p.y - centre.y, p.x - centre.x);
      const turn = Math.atan2(
        Math.sin(angle(corner) - angle(line!.first)),
        Math.cos(angle(corner) - angle(line!.first)),
      );
      const g = await tableGeometry(page);
      const arcPx = (Math.PI / 2) * 3 * g.scale;
      const along = (px: number, radius = 3) => {
        const at = angle(line!.first) + Math.sign(turn) * (px / (3 * g.scale));
        return { x: centre.x + radius * Math.cos(at), y: centre.y + radius * Math.sin(at) };
      };
      const clear = (p: { x: number; y: number }) =>
        Math.min(Math.abs(p.x - corner.x), Math.abs(p.y - corner.y)) * g.scale;
      // (the middle of each dash is the best place; at this viewport's fit of the pocket – about 9.7 px/mm, the arc of radius 3 is
      // 46 px long – no dash middle that lies on the arc is clear of the edges (5 is on the line, 27 is 5.8 px from it), so every
      // place at least 3 px inside a dash is looked at, the dash middles first: 25 px, 7.1 px clear, was the first that fits)
      const dashPlaces = [0, 1, 2, 3].flatMap((k) => [5, 3, 4, 6, 7, 8, 9].map((o) => k * 22 + o));
      const inDash = [...new Set(dashPlaces)].find((s) => s < arcPx - 5 && clear(along(s)) >= 6);
      expect(
        inDash,
        `a place of the arc in a dash, clear of the edges (the arc is ${arcPx} px long)`,
      ).toBeDefined();
      const on = along(inDash!);
      const off = along(inDash!, 3 - 8 / g.scale);
      /** How far from the table's ground the strongest pixel round a place is, as a share of the text colour's distance from it */
      const contrast = (work: { x: number; y: number }) =>
        page.getByTestId('stage-canvas').evaluate(
          (canvas: HTMLCanvasElement, probe) => {
            const hex = (name: string) => {
              // (the build writes #fff for #ffffff)
              let text = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
              if (text.length === 4) text = '#' + [...text.slice(1)].map((d) => d + d).join('');
              return [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16));
            };
            const [text, ground] = [hex('--stage-text'), hex('--stage-bg')];
            const apart = (a: number[], b: number[]) =>
              Math.max(...a.map((v, k) => Math.abs(v - b[k]!)));
            const dpr = canvas.width / canvas.getBoundingClientRect().width;
            const x = Math.round(probe.x * dpr);
            const y = Math.round(probe.y * dpr);
            const data = canvas.getContext('2d')!.getImageData(x - 1, y - 1, 3, 3).data;
            let best = 0;
            for (let i = 0; i < data.length; i += 4) {
              best = Math.max(best, apart([data[i]!, data[i + 1]!, data[i + 2]!], ground));
            }
            return best / apart(text, ground);
          },
          { x: g.originX + work.x * g.scale, y: g.originY - work.y * g.scale },
        );
      expect(await contrast(on), 'the line of the drawn colour on the arc').toBeGreaterThan(0.45);
      expect(await contrast(off), 'nothing a little inside it').toBeLessThan(0.3);
    });
  });
}

test('a gear cut outside with T1: one fillet at the root of each gap; another cutter, other fillets', async ({
  page,
}) => {
  await openCam(page);
  await drawShape(page, 'Zahnrad');
  await expect.poll(() => lines(page)).not.toBeNull();
  const [t1] = (await lines(page))!;
  // the drawing's cutter is T1, 8 mm; the default gear has 16 teeth, so 16 gaps – and each has its fillet
  expect(t1).toMatchObject({ kind: 'outside', d: 8, stretches: 16 });
  expect(t1!.length).toBeGreaterThan(50);
  await cutter(page, 't3');
  await expect.poll(async () => (await lines(page))?.[0]?.d).toBe(6);
  const [t3] = (await lines(page))!;
  // (6 mm leaves more of each gap than 8: its fillet breaks where the cutter's end meets the flanks – at least one a gap)
  expect(t3!.stretches).toBeGreaterThanOrEqual(16);
  // a smaller cutter reaches deeper into each gap: less is filled
  expect(t3!.length).toBeLessThan(t1!.length);
  expect(await legendText(page).innerText()).toContain('6');
});

test('no line where the cutter does not leave one: a hidden part, a drill, a ball cutter, a V-bit – and no word for it in the legend', async ({
  page,
}) => {
  await seedTools(page);
  await pocket(page);
  await expect(legendText(page)).toContainText('Fertige Kontur (Fräser Ø 6 mm)');
  // a ball cutter and a V-bit are no flat cylinder: the drawing's cutter takes the line away
  for (const tool of ['t2', 'v1']) {
    await cutter(page, tool);
    await expect.poll(() => lines(page), tool).toBeNull();
    await expect(legendText(page), tool).toHaveCount(0);
  }
  await cutter(page, 't3');
  await expect.poll(() => lines(page)).not.toBeNull();
  // a hole drilled
  await (await partKind(cam(page), 1)).selectOption('drill');
  await expect.poll(() => lines(page)).toBeNull();
  await expect(legendText(page)).toHaveCount(0);
  await (await partKind(cam(page), 1)).selectOption('pocket');
  await expect.poll(() => lines(page)).not.toBeNull();
  // hidden with the eye: not cut, no line
  await setEye(page, 1, true);
  await expect.poll(() => lines(page)).toBeNull();
  await expect(legendText(page)).toHaveCount(0);
  await setEye(page, 1, false);
  await expect.poll(() => lines(page)).not.toBeNull();
});

test('the legend names the line: one cutter in its words, several in other words, none when there is none', async ({
  page,
}) => {
  await pocket(page);
  await expect(legendText(page)).toHaveText('Fertige Kontur (Fräser Ø 6 mm)');
  expect(await legendIds(page)).toEqual(expect.arrayContaining(['drawn', 'selected', 'result']));
  // the legend lists it after the lines of the drawing and before the colours of the toolpath
  const ids = await legendIds(page);
  expect(ids.indexOf('result')).toBeGreaterThan(ids.indexOf('selected'));
  expect(ids.at(-1)).toBe('grid');
  // a second part with another cutter of its own
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
  });
  await (await partKind(cam(page), 2)).selectOption('pocket');
  await expect(legendText(page)).toHaveText('Fertige Kontur (Fräser Ø 6 mm)');
  // (a part's own cutter is in the tab "Teil" of the properties window, for the part selected alone)
  await (await field(page, 'Werkzeug von Teil 2')).selectOption('t1');
  await closeDrawers(page);
  await expect(legendText(page)).toHaveText('Fertige Kontur (Radius je Fräser)');
  await expect.poll(async () => (await lines(page))?.map((l) => l.d).sort()).toEqual([6, 8]);
});

test('a drag works nothing out: the part that is held has no line until the finger lets go, the others keep theirs', async ({
  page,
}) => {
  await pocket(page);
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '0',
  });
  await (await partKind(cam(page), 2)).selectOption('pocket');
  await expect.poll(async () => (await lines(page))?.length).toBe(2);
  await expect(table(page)).not.toHaveAttribute('data-result-pending');
  const g = await restingTable(page);
  const before = (await lines(page))!;
  const [first, second] = before as [Line, Line];
  // part 1 is taken on its bottom line and carried: it is tapped first (a press draws a frame), then pressed
  await closeDrawers(page);
  const tap = await tableSpot(page, { x: 10, y: 0 });
  expect(await onStage(page, tap)).toBe(true);
  await page.mouse.click(tap.x, tap.y);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 40, 30]);
  await page.mouse.move(tap.x, tap.y);
  await page.mouse.down();
  await page.mouse.move(tap.x + 6, tap.y);
  await page.mouse.move(tap.x + 6 + 12 * g.scale, tap.y - 20 * g.scale, { steps: 6 });
  // held: the part that moves has no line, the one beside it has the very one it had
  await expect.poll(async () => (await lines(page))?.map((l) => l.part)).toEqual([second.part]);
  expect(await lines(page)).toEqual([second]);
  const moving = await rested(page, () => selectedBox(page));
  expect(moving[0]).toBeGreaterThan(5);
  await page.mouse.move(tap.x + 6 + 14 * g.scale, tap.y - 22 * g.scale, { steps: 4 });
  expect(await lines(page)).toEqual([second]);
  await page.mouse.up();
  // let go: both have a line, the carried one where it lies now – as far as the box of the selection says
  await expect.poll(async () => (await lines(page))?.length).toBe(2);
  const after = (await lines(page))!;
  const moved = after.find((l) => l.part === first.part)!;
  const box = await rested(page, () => selectedBox(page));
  expect(Math.abs(moved.first.x - first.first.x - box[0]!)).toBeLessThan(0.15);
  expect(Math.abs(moved.first.y - first.first.y - box[1]!)).toBeLessThan(0.15);
  expect(moved.stretches).toBe(first.stretches);
  expect(after.find((l) => l.part === second.part)).toEqual(second);
});

test('a pocket whose island is carried has no line until the finger lets go: the island moves under it, and the line made for the old place would be a wrong one', async ({
  page,
}) => {
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '100', 'Höhe (mm)': '60' });
  await (await partKind(cam(page), 1)).selectOption('pocket');
  await cutter(page, 't3');
  // an island in it: a part cut on its line (an engraving) – the pocket goes round whatever lies in it
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '24',
    'X links (mm)': '30',
    'Y unten (mm)': '18',
  });
  await (await partKind(cam(page), 2)).selectOption('on');
  await expect.poll(async () => (await lines(page))?.length).toBe(1);
  await expect(table(page)).not.toHaveAttribute('data-result-pending');
  const g = await restingTable(page);
  const [pocketLine] = (await lines(page))! as [Line];
  // the island is tapped first, then pressed on its bottom line clear of its handles, and carried
  await closeDrawers(page);
  const tap = await tableSpot(page, { x: 40, y: 18 });
  expect(await onStage(page, tap)).toBe(true);
  await page.mouse.click(tap.x, tap.y);
  await expect.poll(() => selectedBox(page)).toEqual([30, 18, 70, 42]);
  await page.mouse.move(tap.x, tap.y);
  await page.mouse.down();
  await page.mouse.move(tap.x + 6, tap.y);
  await page.mouse.move(tap.x + 6 + 10 * g.scale, tap.y - 4 * g.scale, { steps: 6 });
  // held: the island has moved (the box of the selection says so) and the pocket that goes round it has no line – it is not the
  // pocket's own part that is held, only its island, which the line is made from
  const moving = await rested(page, () => selectedBox(page));
  expect(moving[0]).toBeGreaterThan(33);
  expect(await lines(page)).toBeNull();
  await page.mouse.up();
  // let go: the pocket has its line again, made for the island where it lies now
  await expect.poll(async () => (await lines(page))?.length).toBe(1);
  const after = (await lines(page))!;
  expect(after[0]!.part).toBe(pocketLine.part);
  // (the island lies well inside the pocket, so its walls – and the arcs at the corners of the line – are where they were)
  expect(after[0]!.stretches).toBe(pocketLine.stretches);
});

/** Three plates as a project file: cut as holes with a dogbone relief – their line reaches past the drawn walls */
function plates() {
  const rect = (x0: number, y0: number, x1: number, y1: number, id: number) => ({
    id,
    group: id,
    source: [
      {
        closed: true,
        points: [
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
        ],
      },
    ],
    placement: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    kind: 'inside',
    tabs: false,
    relief: 'dogbone',
    side: 'front',
  });
  return {
    format: 'lowrider-cam-project',
    version: 1,
    savedAt: '2026-12-01T00:00:00.000Z',
    name: 'platten',
    twoSided: null,
    items: [rect(0, 0, 40, 20, 1), rect(100, 40, 130, 70, 2), rect(60, 100, 110, 110, 3)],
    settings: {
      toolId: 't3',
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
    toolDiameter: 6,
  };
}

async function openPlates(page: Page) {
  await openCam(page);
  await page.getByTestId('cam-project-file').setInputFiles({
    name: 'platten.lowrider.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(plates())),
  });
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(3);
  await closeDrawers(page);
  // every plate has its line – the premise: a relief reaches past the drawn walls
  await expect.poll(async () => (await lines(page))?.length).toBe(3);
  const g = await restingTable(page);
  return g;
}

test('snapping, the gaps and the measure still go by the drawn size, with the lines of dogbone holes past the walls on the table', async ({
  page,
}) => {
  const g = await openPlates(page);
  const guides = async () => {
    const text = await table(page).getAttribute('data-drawing-snap');
    return text === null ? null : JSON.parse(text);
  };
  const gaps = async () => {
    const text = await table(page).getAttribute('data-drawing-gaps');
    return text === null
      ? null
      : (JSON.parse(text) as { side: string; gap: number; equal: boolean }[]).map((x) => [
          x.side,
          x.gap,
          x.equal,
        ]);
  };
  // the same numbers as `e2e/snap.spec.ts` has for these plates (there they are plain outlines): A is carried to x = 60
  const threshold = 8 / g.scale;
  const off = Math.min(0.8 * threshold, 1.4);
  await closeDrawers(page);
  const grip = await tableSpot(page, { x: 10, y: 0 });
  expect(await onStage(page, grip)).toBe(true);
  await page.mouse.click(grip.x, grip.y);
  await expect.poll(() => selectedBox(page)).toEqual([0, 0, 40, 20]);
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 6, grip.y);
  await page.mouse.move(grip.x + 6 + (60 + off) * g.scale, grip.y - 30 * g.scale, { steps: 4 });
  await expect.poll(() => guides()).not.toBeNull();
  expect(await guides()).toEqual([{ axis: 'x', at: 60, from: 30, to: 110 }]);
  // B on the right touches A (its left edge 100 is A's right edge) and C is 50 above: the drawn boxes, not the lines
  expect(await gaps()).toEqual([
    ['right', 0, false],
    ['up', 50, false],
  ]);
  await page.mouse.up();
  const dropped = await rested(page, () => selectedBox(page));
  dropped.forEach((v, i) => expect(v).toBeCloseTo([60, 30, 100, 50][i]!, 1));
});

test('the measure lands on the corner of the drawn part – not on the line of a dogbone that reaches past it', async ({
  page,
}) => {
  await openPlates(page);
  await expect(table(page)).not.toHaveAttribute('data-drawing-selected');
  // (a tool of the column: a button with a state)
  await tool(page, 'Messen').click();
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'true');
  const measured = async () => {
    const text = await table(page).getAttribute('data-drawing-measure');
    return text === null ? null : (JSON.parse(text) as { a: unknown; b: unknown });
  };
  const tap = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at)).toBe(true);
    await page.waitForTimeout(400);
    await page.mouse.click(at.x, at.y);
  };
  await tap(1, 1);
  await expect.poll(measured).toMatchObject({ a: { x: 0, y: 0 }, b: null });
  // (the opposite corner of the same plate: the corner of the third lies under the buttons of the view at tablet size)
  await tap(39, 19);
  await expect.poll(async () => (await measured())?.b).toEqual({ x: 40, y: 20 });
});

test('many parts: the lines are made in slices after the edit – the table says so while they are, then has them all', async ({
  page,
}) => {
  // 120 gears cut outside: some milliseconds each, so the lines come in several slices
  await page.addInitScript(() => {
    const w = window as unknown as { __pending: { seen: boolean } };
    w.__pending = { seen: false };
    new MutationObserver((records) => {
      for (const r of records) {
        if (
          r.attributeName === 'data-result-pending' &&
          (r.target as Element).hasAttribute(r.attributeName)
        ) {
          w.__pending.seen = true;
        }
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-result-pending'],
    });
  });
  await openCam(page);
  const { gear } = await import('@lowrider/cam');
  const items = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    group: i + 1,
    source: [{ closed: true, points: gear(0, 0, 20, 20, 16).points }],
    placement: { a: 1, b: 0, c: 0, d: 1, e: (i % 12) * 50, f: Math.floor(i / 12) * 50 },
    kind: 'outside',
    tabs: false,
    relief: null,
    side: 'front',
  }));
  await page.getByTestId('cam-project-file').setInputFiles({
    name: 'zahnraeder.lowrider.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...plates(), name: 'zahnraeder', items })),
  });
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(120);
  await closeDrawers(page);
  await expect.poll(async () => (await lines(page))?.length, { timeout: 30_000 }).toBe(120);
  await expect(table(page)).not.toHaveAttribute('data-result-pending');
  expect(
    await page.evaluate(
      () => (window as unknown as { __pending: { seen: boolean } }).__pending.seen,
    ),
  ).toBe(true);
  // a cutter of another size makes every line anew: again in slices, again all of them
  await cutter(page, 't1');
  // (a line that is not made yet is not there: the picture has the parts that are, and then all)
  await expect
    .poll(
      async () => {
        const now = (await lines(page)) ?? [];
        return now.length === 120 && now.every((l) => l.d === 8);
      },
      { timeout: 30_000 },
    )
    .toBe(true);
});
