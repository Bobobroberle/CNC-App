import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  drawBackground,
  drawTable,
  fitViewport,
  gridRun,
  gridStep,
  MAX_GRID_LINES,
  MAX_VIEW_SPAN,
  screenToWorld,
  worldToScreen,
  type Colors,
  type Viewport,
  viewable,
} from '../src/render/draw';
import { LEGEND_ROOM, legendRoomFor } from '../src/lib/legend';

const job = { minU: 0, maxU: 300, minV: 0, maxV: 180 };

describe('fitViewport', () => {
  it('shows the whole extent, below the legend', () => {
    const vp = fitViewport(job, 520, 320, 1);
    const [left, bottom] = worldToScreen(vp, job.minU, job.minV);
    const [right, top] = worldToScreen(vp, job.maxU, job.maxV);
    expect(left).toBeGreaterThanOrEqual(31.9);
    expect(right).toBeLessThanOrEqual(520 - 31.9);
    expect(top).toBeGreaterThanOrEqual(63.9);
    expect(bottom).toBeLessThanOrEqual(320 - 31.9);
  });

  it('keeps the extent clear of the inset in the top right corner', () => {
    const corner = { width: 156, height: 124 };
    for (const [width, height] of [
      [520, 320],
      [790, 520],
      [300, 600],
    ] as const) {
      const vp = fitViewport(job, width, height, 1, corner);
      const [right, top] = worldToScreen(vp, job.maxU, job.maxV);
      // Either left of the inset or below it.
      const clear = right <= width - corner.width + 0.1 || top >= corner.height - 0.1;
      expect(clear, `${width}×${height}`).toBe(true);
      // And never smaller than without the inset would be needed for one of the two ways.
      expect(vp.scale).toBeGreaterThan(0.3);
    }
  });

  it('lets the inset cover a corner rather than shrink the picture to a stamp', () => {
    const corner = { width: 156, height: 124 };
    // A short, narrow stage (Split View): going beside or below the inset would cost most of the size.
    const small = fitViewport(job, 330, 230, 1, corner);
    const plain = fitViewport(job, 330, 230, 1);
    expect(small.scale).toBe(plain.scale);
    // With room, the picture still keeps clear.
    const roomy = fitViewport(job, 700, 420, 1, corner);
    expect(roomy.scale).toBeLessThan(fitViewport(job, 700, 420, 1).scale);
  });

  it('keeps the room the legend needs at the top: 64 px unless it is told another', () => {
    // two rows of 14 px text end 60 px below the top of the picture, three 83 (`e2e/legend.spec.ts` measures both)
    expect(LEGEND_ROOM).toBe(64);
    for (const [top, room] of [
      [undefined, LEGEND_ROOM],
      [LEGEND_ROOM, LEGEND_ROOM],
      [legendRoomFor(83), 88],
    ] as const) {
      const vp = fitViewport(job, 520, 320, 1, undefined, top);
      const [, above] = worldToScreen(vp, job.maxU, job.maxV);
      expect(above).toBeGreaterThanOrEqual(room - 0.1);
    }
    // the larger room costs picture where the height decides, and nowhere else
    const tall = fitViewport(job, 520, 320, 1, undefined, 88);
    const plain = fitViewport(job, 520, 320, 1);
    expect(tall.scale).toBeLessThan(plain.scale);
    expect(tall.scale).toBeCloseTo((320 - 32 - 88) / 180, 6);
    expect(plain.scale).toBeCloseTo((320 - 32 - LEGEND_ROOM) / 180, 6);
    expect(fitViewport(job, 520, 320, 1, undefined, undefined).scale).toBe(plain.scale);
    // a wide, low extent is limited by its width: the room at the top changes nothing
    const wide = { minU: 0, maxU: 600, minV: 0, maxV: 40 };
    expect(fitViewport(wide, 520, 420, 1, undefined, 88).scale).toBe(
      fitViewport(wide, 520, 420, 1).scale,
    );
  });

  it('falls back to a 100 mm square around the zero without an extent', () => {
    const vp = fitViewport(null, 400, 400, 2);
    const [u, v] = screenToWorld(vp, 200, 216);
    expect(u).toBeCloseTo(50, 5);
    expect(v).toBeCloseTo(50, 5);
    expect(vp.dpr).toBe(2);
  });
});

describe('gridStep', () => {
  it('is the smallest power of ten at least 16 px apart', () => {
    expect(gridStep(2)).toBe(10);
    expect(gridStep(1.6)).toBe(10);
    expect(gridStep(0.5)).toBe(100);
    expect(gridStep(40)).toBe(1);
  });
});

/** The loop the grid used to be, for views it can leave: the lines at the multiples of `s` from `lo` to `hi` */
function oldLines(lo: number, hi: number, s: number, ceil = false): number[] {
  const out: number[] = [];
  for (let u = (ceil ? Math.ceil(lo / s) : Math.floor(lo / s)) * s; u <= hi; u += s) out.push(u);
  return out;
}
const linesOf = (run: ReturnType<typeof gridRun>) =>
  run ? Array.from({ length: run.count }, (_, n) => (run.first + n) * run.step) : [];

describe('gridRun', () => {
  it('counts the multiples of the step in a range, from one at or before the start (floor) or at or after it (ceil)', () => {
    expect(gridRun(-3, 25, 10)).toEqual({ first: -1, count: 4, step: 10 });
    expect(linesOf(gridRun(-3, 25, 10))).toEqual([-10, 0, 10, 20]);
    expect(gridRun(-3, 25, 10, 'ceil')).toEqual({ first: -0, count: 3, step: 10 });
    expect(linesOf(gridRun(-3, 25, 10, 'ceil')).map((v) => v + 0)).toEqual([0, 10, 20]);
    // a range that holds no multiple: none for ceil, the one before it for floor
    expect(gridRun(11, 19, 10, 'ceil')!.count).toBe(0);
    expect(linesOf(gridRun(11, 19, 10))).toEqual([10]);
    // the very end counts
    expect(linesOf(gridRun(0, 30, 10))).toEqual([0, 10, 20, 30]);
  });

  it('gives the lines the old loop gave wherever that loop could leave – every zoom, far and near the origin', () => {
    for (const [lo, hi, s] of [
      [-120.5, 931.2, 10],
      [-5, 5, 0.1],
      [3000, 4200.7, 100],
      [-1e6, 1e6, 10_000],
      [0.001, 0.0093, 0.001],
    ] as const) {
      for (const ceil of [false, true]) {
        const run = gridRun(lo, hi, s, ceil ? 'ceil' : 'floor');
        const old = oldLines(lo, hi, s, ceil);
        const now = linesOf(run);
        expect(now.length, `${lo} ${hi} ${s}`).toBe(old.length);
        now.forEach((u, i) => expect(Math.abs(u - old[i]!)).toBeLessThan(1e-9));
      }
    }
  });

  it('never gives more than MAX_GRID_LINES + 1 lines, and a step that is a whole multiple of the one asked for, where the range is huge', () => {
    for (const [lo, hi] of [
      [-1e9, 1e9],
      [0, 1e12],
      [-1e15, 1e15],
    ] as const) {
      const run = gridRun(lo, hi, 10)!;
      expect(run.count).toBeLessThanOrEqual(MAX_GRID_LINES + 1);
      expect(run.count).toBeGreaterThan(MAX_GRID_LINES / 2);
      expect(run.step % 10).toBe(0);
      const lines = linesOf(run);
      // they still span the range, a step apart
      expect(lines[0]!).toBeLessThanOrEqual(lo + run.step);
      expect(lines.at(-1)!).toBeGreaterThanOrEqual(hi - run.step);
    }
  });

  it('has no lines where there are none to tell apart: no number, no range, no step, a multiple beyond what a float counts', () => {
    for (const [lo, hi, s] of [
      [NaN, 1, 10],
      [0, NaN, 10],
      [-Infinity, 0, 10],
      [0, Infinity, 10],
      [5, 4, 10],
      [0, 10, 0],
      [0, 10, -1],
      [0, 10, NaN],
      [0, 10, Infinity],
      // the range itself is finite but its width is not: no step makes it a count
      [-Number.MAX_VALUE, Number.MAX_VALUE, 10],
      // a view taken out to 1e20: the multiples are beyond 2^53 – the same number again and again, never a line
      [1e20, 1e20 + 1e5, 10],
    ] as const) {
      expect(gridRun(lo, hi, s), `${lo} ${hi} ${s}`).toBeNull();
    }
    // a range across the whole of what floats hold is still spanned – by lines far apart, not by a loop that never ends
    const huge = gridRun(-1e21, 1e21, 1e4)!;
    expect(huge.count).toBe(MAX_GRID_LINES + 1);
    expect(Number.isSafeInteger(huge.first)).toBe(true);
  });
});

describe('the grid and the scale of a view taken out beyond what a float counts', () => {
  const colors: Colors = {
    bg: 'BG',
    grid: 'GRID',
    gridMajor: 'MAJOR',
    axis: 'AXIS',
    rapid: 'RAPID',
    air: 'AIR',
    danger: 'CUT',
    done: 'DONE',
    current: 'CURRENT',
    tool: 'TOOL',
    live: 'LIVE',
    text: 'TEXT',
    axisX: 'AXISX',
    axisY: 'AXISY',
    axisZ: 'AXISZ',
    groups: { a: 'A', b: 'B', c: 'C', d: 'D' },
  };
  /**
   * A canvas that counts what it is asked to draw and THROWS past a bound: the loop that used to hang the page – the origin
   * of the view at 1e19 mm, where adding a step changes nothing – shows here as a failed test, never as a test that does not end.
   */
  function counting(bound = 20_000) {
    const calls: Record<string, number> = {};
    let all = 0;
    const ctx = new Proxy(
      {},
      {
        get: (_, name) => () => {
          calls[String(name)] = (calls[String(name)] ?? 0) + 1;
          if (++all > bound) throw new Error(`a frame of more than ${bound} calls`);
        },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, calls };
  }
  // (the table's work origin is a path of its own)
  beforeAll(() =>
    vi.stubGlobal(
      'Path2D',
      class {
        moveTo() {}
        lineTo() {}
      },
    ),
  );
  afterAll(() => vi.unstubAllGlobals());
  const view = (own: Partial<Viewport>): Viewport => ({
    width: 1138,
    height: 712,
    dpr: 1,
    scale: 0.01,
    originX: 0,
    originY: 0,
    ...own,
  });

  it('draw their lines and labels in bounded number at every origin – 1e19, 1e20, 1e308, Infinity, none', () => {
    for (const origin of [1e12, 1e17, 1e19, -1e19, 1e20, 1e300, 1e308, -1e308, Infinity, NaN]) {
      for (const scale of [0.01, 1e-4, 14, 1e-20]) {
        const vp = view({ originX: origin, originY: -origin, scale });
        const { ctx, calls } = counting();
        drawBackground(ctx, vp, colors);
        // (a line is a moveTo and a lineTo; two kinds of line, two axes, each at most MAX_GRID_LINES + 1)
        expect(calls.moveTo ?? 0, `${origin} ${scale}`).toBeLessThanOrEqual(
          4 * (MAX_GRID_LINES + 1),
        );
        const table = counting();
        drawTable(table.ctx, vp, { workspace: null, drawingPreview: null }, colors, true);
        expect(table.calls.fillText ?? 0, `${origin} ${scale}`).toBeLessThanOrEqual(
          2 * (MAX_GRID_LINES + 1),
        );
      }
    }
  });

  it('draw what they always drew in a view a person can use – lines 16 px apart: about 70 across 1138 px', () => {
    const vp = view({ scale: 1.6, originX: 40, originY: 600 });
    const { ctx, calls } = counting();
    drawBackground(ctx, vp, colors);
    // 10 mm lines across 1138 px and up 712 px, and the 100 mm ones: far from any bound
    expect(calls.moveTo).toBeGreaterThan(100);
    expect(calls.moveTo).toBeLessThan(300);
  });
});

describe('viewable', () => {
  const e = { minU: -50, maxU: 2450, minV: 0, maxV: 1250 };

  it('is the extent itself where it is a place – a table, a job, a raster of a few metres', () => {
    expect(viewable(e)).toBe(e);
    const km = {
      minU: -MAX_VIEW_SPAN,
      maxU: MAX_VIEW_SPAN,
      minV: -MAX_VIEW_SPAN,
      maxV: MAX_VIEW_SPAN,
    };
    expect(viewable(km)).toBe(km);
  });

  it('is nothing for no extent, for a number that is none and for one beyond a kilometre – the view is not taken there', () => {
    expect(viewable(null)).toBeNull();
    expect(viewable(undefined)).toBeNull();
    for (const bad of [NaN, Infinity, -Infinity, 1e20, -1e308, MAX_VIEW_SPAN + 1]) {
      for (const key of ['minU', 'maxU', 'minV', 'maxV'] as const) {
        expect(viewable({ ...e, [key]: bad }), `${key} ${bad}`).toBeNull();
      }
    }
  });
});
