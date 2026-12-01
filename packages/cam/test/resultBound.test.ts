import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  distanceToDrawn,
  finishedLoops,
  finishedPart,
  RESULT_MAX_COORDINATE,
  RESULT_MAX_WALKED,
  RESULT_MAX_WORK,
  stretchesOf,
  tightWork,
  type GridProbe,
  type Point,
} from '../src';
import * as offset from '../src/offset';
import { poly } from './resultSupport';

/**
 * What bounds the work of the finished part – as COUNTS, never as a clock: a test that waits on a timer fails on a busy
 * machine and passes with the guard taken out on a quiet one (the 1.8 s of the old 5 000-point test). Here the offset
 * the library asks Clipper for is counted: a case that is too much to work out must never reach the band along its
 * loops (`strokeLine`), and a drawing of five thousand points must not look at more than a sliver of the squares of its
 * segments. Without its guard each of the cases below would take seconds to minutes (measured: 18 s, more than 25 s), so
 * a missing guard shows twice – as a count and as a timeout.
 */

vi.mock('../src/offset', async (original) => {
  const real = await original<typeof import('../src/offset')>();
  return {
    ...real,
    strokeLine: vi.fn(real.strokeLine),
    offsetPolygons: vi.fn(real.offsetPolygons),
  };
});

const bands = vi.mocked(offset.strokeLine);
const offsets = vi.mocked(offset.offsetPolygons);

beforeEach(() => {
  bands.mockClear();
  offsets.mockClear();
});

/** `n` points evenly round a circle of radius `radius` */
const circle = (n: number, radius: number, cx = 0): Point[] =>
  Array.from({ length: n }, (_, k) => ({
    x: cx + radius * Math.cos((2 * Math.PI * k) / n),
    y: radius * Math.sin((2 * Math.PI * k) / n),
  }));

describe('tightWork – what the band along the loops costs, counted from the loops alone', () => {
  it('a circle as wide as the cutter is one blob: every vertex counts every vertex – n², hand-checked', () => {
    // 100 points, radius 10, cutter radius 10: the radius of curvature is the cutter's radius – tight everywhere – and
    // a window of π radii to either side is the whole loop
    expect(tightWork([circle(100, 10)], 10)).toBe(100 * 100);
    expect(tightWork([circle(450, 100)], 100)).toBe(450 * 450);
    // a circle a little wider than the cutter's radius is as tight (1.4 radii: 71 of its 100 vertices are in a window)
    expect(tightWork([circle(100, 7)], 5)).toBe(100 * 71);
  });

  it('a circle that is wider than 1.5 cutter radii is not: nothing to count, whatever its points', () => {
    expect(tightWork([circle(100, 10)], 5)).toBe(0);
    expect(tightWork([circle(100, 10)], 6)).toBe(0);
    expect(tightWork([circle(5000, 100)], 3)).toBe(0);
  });

  it('a rectangle’s corners are separate when they are further apart than a half turn of the cutter, one blob when they are not', () => {
    const rectangle = poly([0, 0], [40, 0], [40, 30], [0, 30]).points;
    // cutter radius 3: a window of π · 3 = 9.4 mm holds no other corner – each counts itself
    expect(tightWork([rectangle], 3)).toBe(4);
    // cutter radius 20: 62.8 mm – the two neighbours of each corner are in it (40 and 30 mm away), the one across (50) too?
    // no: 50 mm is within 62.8 along the loop only the other way round – three corners each
    expect(tightWork([rectangle], 20)).toBe(12);
    // cutter radius 100: all four, each
    expect(tightWork([rectangle], 100)).toBe(16);
  });

  it('is the sum over loops, and does not depend on where a loop starts or which way it runs', () => {
    const a = circle(100, 10);
    const b = circle(100, 10, 100);
    expect(tightWork([a, b], 10)).toBe(tightWork([a], 10) + tightWork([b], 10));
    expect(tightWork([[...a].reverse()], 10)).toBe(100 * 100);
    expect(tightWork([[...a.slice(37), ...a.slice(0, 37)]], 10)).toBe(100 * 100);
    // a stadium: two half circles as wide as the cutter, far apart – each vertex counts its own half's, not the other's
    const m = 40;
    const stadium = [
      ...Array.from({ length: m }, (_, k) => ({
        x: 50 + 10 * Math.cos(-Math.PI / 2 + (Math.PI * (k + 0.5)) / m),
        y: 10 * Math.sin(-Math.PI / 2 + (Math.PI * (k + 0.5)) / m),
      })),
      ...Array.from({ length: m }, (_, k) => ({
        x: -50 + 10 * Math.cos(Math.PI / 2 + (Math.PI * (k + 0.5)) / m),
        y: 10 * Math.sin(Math.PI / 2 + (Math.PI * (k + 0.5)) / m),
      })),
    ];
    expect(tightWork([stadium], 10)).toBe(3200);
  });

  it('a loop of fewer than three points, a repeated point and a line out and back: nothing or next to it', () => {
    expect(tightWork([], 1)).toBe(0);
    expect(
      tightWork(
        [
          [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
          ],
        ],
        1,
      ),
    ).toBe(0);
    expect(tightWork([Array.from({ length: 4 }, () => ({ x: 1, y: 1 }))], 1)).toBe(0);
    expect(
      tightWork(
        [
          [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 20, y: 0 },
            { x: 10, y: 0 },
          ],
        ],
        2,
      ),
    ).toBe(2);
  });
});

describe('the band along the loops is made only where it stays within what is worth waiting for', () => {
  it('a 50 mm square cut outside with a cutter of ten metres: nothing – and Clipper is asked for the one offset, not the band', () => {
    // (18.5 s measured with no guard: the loop the cutter walks is a circle as wide as the cutter, 1 576 points)
    const square = poly([0, 0], [50, 0], [50, 50], [0, 50]);
    expect(finishedLoops({ contour: square, kind: 'outside', toolDiameter: 10_000 })).toEqual([]);
    expect(offsets).toHaveBeenCalledTimes(1);
    expect(bands).not.toHaveBeenCalled();
  });

  it('a polygonised circle of 100 mm radius cut inside with a cutter of 100 mm: nothing – and no band', () => {
    // (more than 25 s measured at 5 000 points, 11.6 s at 995: the loop collapses to a circle as wide as the cutter)
    const contour = { closed: true, points: circle(995, 100) };
    expect(finishedLoops({ contour, kind: 'inside', toolDiameter: 100 })).toEqual([]);
    expect(offsets).toHaveBeenCalledTimes(1);
    expect(bands).not.toHaveBeenCalled();
    const big = { closed: true, points: circle(5000, 100) };
    expect(finishedLoops({ contour: big, kind: 'inside', toolDiameter: 100 })).toEqual([]);
    expect(bands).not.toHaveBeenCalled();
  });

  it('the loops are worked out as ever with the cutters there are: the same shapes with a cutter of the shop', () => {
    const square = poly([0, 0], [50, 0], [50, 50], [0, 50]);
    expect(finishedLoops({ contour: square, kind: 'outside', toolDiameter: 6 })).toHaveLength(1);
    expect(bands).toHaveBeenCalledTimes(1);
    bands.mockClear();
    const contour = { closed: true, points: circle(995, 100) };
    expect(finishedLoops({ contour, kind: 'inside', toolDiameter: 6 })).toHaveLength(1);
    expect(bands).toHaveBeenCalledTimes(1);
  });

  it('the cap is on the count: a loop of 450 points as wide as the cutter is let through, one of 451 is not', () => {
    // (the cutter's loop is made by a mock: no Clipper in the way – only the number of points and what they are)
    const loop = (n: number) => circle(n, 50);
    expect(tightWork([loop(447)], 50)).toBe(447 * 447);
    expect(tightWork([loop(448)], 50)).toBe(448 * 448);
    for (const [n, through] of [
      [447, true],
      [448, false],
    ] as const) {
      offsets.mockClear();
      bands.mockClear();
      // a hole the shape of which does not matter: the walked loop is the mocked one
      offsets.mockImplementationOnce(() => [loop(n)]);
      bands.mockReturnValue([]);
      const square = poly([0, 0], [200, 0], [200, 200], [0, 200]);
      finishedLoops({ contour: square, kind: 'inside', toolDiameter: 100 });
      expect(bands.mock.calls.length > 0, `${n} points`).toBe(through);
    }
  });

  it('the cap is on the walked points too: 10 000 are let through, 10 001 are not', () => {
    expect(RESULT_MAX_WALKED).toBe(10_000);
    expect(RESULT_MAX_WORK).toBe(200_000);
    // a wide circle – not tight at all – so only the number of its points decides
    for (const [n, through] of [
      [10_000, true],
      [10_001, false],
    ] as const) {
      offsets.mockClear();
      bands.mockClear();
      offsets.mockImplementationOnce(() => [circle(n, 1000)]);
      bands.mockReturnValue([]);
      const square = poly([0, 0], [200, 0], [200, 200], [0, 200]);
      finishedLoops({ contour: square, kind: 'inside', toolDiameter: 3 });
      expect(bands.mock.calls.length > 0, `${n} points`).toBe(through);
    }
  });

  it('the points of every loop count together, the islands’ loops too', () => {
    offsets.mockImplementationOnce(() => [circle(6000, 1000), circle(6000, 2000, 5000)]);
    bands.mockReturnValue([]);
    const square = poly([0, 0], [200, 0], [200, 200], [0, 200]);
    finishedLoops({ contour: square, kind: 'inside', toolDiameter: 3 });
    expect(bands).not.toHaveBeenCalled();
  });
});

describe('a point beyond Clipper’s range is no part: nothing, before Clipper is asked', () => {
  const square = (x0: number) => poly([x0, 0], [x0 + 50, 0], [x0 + 50, 50], [x0, 50]);

  it('5e12 and 1e13 mm – where Clipper reports a range error with a blocking alert – give nothing', () => {
    for (const x0 of [5e12, 1e13, 1e300]) {
      offsets.mockClear();
      expect(
        finishedLoops({ contour: square(x0), kind: 'outside', toolDiameter: 6 }),
        `${x0}`,
      ).toEqual([]);
      expect(finishedPart({ contour: square(x0), kind: 'inside', toolDiameter: 6 })).toEqual({
        loops: [],
        stretches: [],
      });
      expect(offsets).not.toHaveBeenCalled();
    }
  });

  it('a thousand million mm is the edge: a part that reaches it is worked out, one beyond it is not – in either coordinate', () => {
    // (written out, not read from the constant: a test that moves with the number it tests holds nothing)
    const EDGE = 1e9;
    expect(RESULT_MAX_COORDINATE).toBe(EDGE);
    for (const x0 of [EDGE - 50, -EDGE]) {
      expect(
        finishedLoops({ contour: square(x0), kind: 'outside', toolDiameter: 6 }),
        `${x0}`,
      ).toHaveLength(1);
    }
    expect(finishedLoops({ contour: square(EDGE - 49), kind: 'outside', toolDiameter: 6 })).toEqual(
      [],
    );
    expect(finishedLoops({ contour: square(-EDGE - 1), kind: 'outside', toolDiameter: 6 })).toEqual(
      [],
    );
    const high = poly([0, EDGE + 1], [50, EDGE + 1], [25, EDGE + 50]);
    expect(finishedLoops({ contour: high, kind: 'outside', toolDiameter: 6 })).toEqual([]);
    const low = poly([0, -EDGE - 1], [50, -EDGE - 1], [25, -EDGE + 50]);
    expect(finishedLoops({ contour: low, kind: 'outside', toolDiameter: 6 })).toEqual([]);
  });

  it('an island of a pocket beyond it spoils the pocket as a point of the contour does', () => {
    const pocket = poly([0, 0], [100, 0], [100, 100], [0, 100]);
    const island = square(1e13).points;
    expect(
      finishedLoops({ contour: pocket, kind: 'pocket', toolDiameter: 6, islands: [island] }),
    ).toEqual([]);
    expect(offsets).not.toHaveBeenCalled();
    // … and a point that is no number still is nothing
    const nan = poly([0, 0], [100, 0], [Number.NaN, 100]);
    expect(finishedLoops({ contour: nan, kind: 'inside', toolDiameter: 6 })).toEqual([]);
    const infinite = poly([0, 0], [Infinity, 0], [100, 100]);
    expect(finishedLoops({ contour: infinite, kind: 'inside', toolDiameter: 6 })).toEqual([]);
  });
});

describe('the grid of the drawn line is what keeps the search short: a count of segments looked at', () => {
  /** A drawn line of 5 000 segments, and the same number of points a millimetre from it */
  const drawn = [circle(5000, 100)];
  const outside = circle(5000, 101);

  it('a point looks at a few segments, not at all of them: a fraction of points × segments, hand-set at 1/50', () => {
    const probe: GridProbe = { examined: 0, built: 0 };
    const near = distanceToDrawn(drawn, probe);
    for (const p of outside) expect(near(p)).toBe(Infinity);
    // 5 000 points × 5 000 segments is 25 000 000: the grid looks at the segments of a point's cell (about 40)
    expect(probe.examined).toBeGreaterThan(0);
    expect(probe.examined).toBeLessThan((5000 * 5000) / 50);
  });

  it('is the same for stretchesOf, which asks it for every vertex and every middle of a segment of the loops', () => {
    const probe: GridProbe = { examined: 0, built: 0 };
    const stretches = stretchesOf([outside], drawn, probe);
    // (1 mm from the drawn line all the way round: one closed stretch)
    expect(stretches).toHaveLength(1);
    expect(stretches[0]!.closed).toBe(true);
    expect(probe.examined).toBeGreaterThan(0);
    expect(probe.examined).toBeLessThan((2 * 5000 * 5000) / 50);
  });

  it.each([
    ['wide', (x: number, y: number) => ({ x, y })],
    ['tall', (x: number, y: number) => ({ x: y, y: x })],
  ])(
    'the grid has at most 512 cells along an axis however long the drawing is (%s): two segments of a kilometre take 2 × 513 places, not 2 × 130 000',
    (_, at) => {
      // two edges a kilometre long and 0.2 mm apart, and a tiny circle of 5 000 segments at one end: the cell that suits the
      // segments (about 8 mm) would be 130 000 columns (rows), and each long edge would take every one of them
      const long = [at(0, 0), at(1e6, 0), at(1e6, 0.2), at(0, 0.2)];
      const small = circle(5000, 0.05).map((p) => at(p.x, p.y));
      const probe: GridProbe = { examined: 0, built: 0 };
      const near = distanceToDrawn([long, small], probe);
      // the places: the long edges 513 cells each at most, the short ones one to four cells; no more than 50 000 in all
      expect(probe.built).toBeGreaterThan(5000);
      expect(probe.built).toBeLessThan(50_000);
      // … and the grid still answers: a point on the long edge, one 0.04 off it, one far away
      expect(near(at(5e5, 0))).toBeCloseTo(0, 12);
      expect(near(at(7e5, 0.04))).toBeCloseTo(0.04, 12);
      expect(near(at(5e5, 3))).toBe(Infinity);
    },
  );

  it('counts what it builds: one place per segment and cell, nothing for a drawing with no segment', () => {
    const none: GridProbe = { examined: 0, built: 0 };
    expect(distanceToDrawn([], none)(poly([0, 0], [1, 1], [2, 0]).points[0]!)).toBe(Infinity);
    expect(none.built).toBe(0);
    const some: GridProbe = { examined: 0, built: 0 };
    distanceToDrawn([poly([0, 0], [10, 0], [10, 10]).points], some);
    expect(some.built).toBeGreaterThanOrEqual(3);
  });

  it('a point on the drawn line is found at once, and a line that is not asked about counts nothing', () => {
    const probe: GridProbe = { examined: 0, built: 0 };
    const near = distanceToDrawn(drawn, probe);
    expect(near(drawn[0]![0]!)).toBeCloseTo(0, 12);
    expect(probe.examined).toBeGreaterThan(0);
    const before = probe.examined;
    expect(near({ x: 1e6, y: 1e6 })).toBe(Infinity);
    expect(probe.examined).toBe(before);
  });
});
