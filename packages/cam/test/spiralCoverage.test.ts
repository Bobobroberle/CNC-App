import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SPIRAL_MAX_STEPOVER,
  distance,
  rectangle,
  star,
  toolpaths,
  type Contour,
  type Point,
} from '../src';
import {
  BLEND_MAX_POINTS,
  BLEND_STEP,
  allowedRegion,
  blendPoints,
  planLaps,
  smooth,
  type Region,
} from '../src/spiral';
import {
  L_SHAPE,
  U_SHAPE,
  boxOf,
  compareStocks,
  nestOf,
  reachProblems,
  regionProblems,
  replay,
  retractEvents,
  retractIndices,
  settings,
  steepest,
  xyRapidsAbove,
  zRises,
} from './pocketSupport';

/**
 * What the spiral strategy's own helpers owe, written for the places the blind battery (`spiralOracle`,
 * `spiralProperty`) never reaches because its shapes are convex or lie in a place where every blend passes its check:
 *  - `allowedRegion`: a zero-length edge, a point beyond the box, a notch thinner than the sampling step (found only
 *    by the crossing test);
 *  - `planLaps` with hand-made rings and regions: the three kinds of hop (blend, link, lift), the ramp of the first ring,
 *    the outermost ring that has no hop;
 *  - the driver of `toolpaths` where a lap goes over into the next ring by a LIFT (`planLaps` is wrapped here and made to
 *    refuse every blend and link – no real drawing found in a random search of about 1 700 links made a lift, because a
 *    ring of the next level that cannot be reached by a straight line is rare): the programs are judged with the
 *    same oracles as the blind battery – stock equal to the rings', nothing left, nothing overcut, the cutter in the
 *    allowed region, a rise of z only at a lift, no sideways rapid below the clearance plane;
 *  - two U-shaped pockets whose return line between two levels is not clear (the line is lifted, over, and down).
 */

const forced = vi.hoisted(() => ({ lift: false }));

vi.mock('../src/spiral', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/spiral')>();
  return {
    ...real,
    planLaps: (input: Parameters<typeof real.planLaps>[0]) =>
      real.planLaps(
        forced.lift ? { ...input, region: { contains: () => true, clear: () => false } } : input,
      ),
  };
});

afterEach(() => {
  forced.lift = false;
});

const pts = (list: [number, number][]): Point[] => list.map(([x, y]) => ({ x, y }));

/** A square of side `side` about (0, 0), counter-clockwise from its lower left corner */
const square = (side: number): Point[] => {
  const h = side / 2;
  return pts([
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ]);
};

describe('allowedRegion', () => {
  const box = allowedRegion(
    pts([
      [0, 0],
      [20, 0],
      [20, 10],
      [0, 10],
    ]),
  );

  it('holds the inside and the boundary, and nothing beyond the box of the polygon', () => {
    expect(box.contains({ x: 10, y: 5 })).toBe(true);
    expect(box.contains({ x: 20, y: 5 })).toBe(true);
    expect(box.contains({ x: 20.003, y: 5 })).toBe(true);
    expect(box.contains({ x: 20.02, y: 5 })).toBe(false);
    expect(box.contains({ x: 100, y: 100 })).toBe(false);
    expect(box.contains({ x: 10, y: -3 })).toBe(false);
  });

  it('knows a zero-length edge (a vertex given twice) for the point it is', () => {
    const region = allowedRegion(
      pts([
        [0, 0],
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]),
    );
    // Outside the polygon by 3 µm, at the doubled vertex: on the boundary
    expect(region.contains({ x: -0.003, y: 0 })).toBe(true);
    expect(region.contains({ x: -0.02, y: 0 })).toBe(false);
  });

  it('clears a way inside and refuses one that starts or ends outside', () => {
    expect(box.clear({ x: 2, y: 2 }, { x: 18, y: 8 })).toBe(true);
    expect(box.clear({ x: 2, y: 2 }, { x: 2, y: 2 })).toBe(true);
    expect(box.clear({ x: 2, y: 2 }, { x: 25, y: 5 })).toBe(false);
    expect(box.clear({ x: -5, y: 5 }, { x: 5, y: 5 })).toBe(false);
  });

  it('refuses a way through a notch that is seen from neither of its samples (the crossing test)', () => {
    // A slot 0.02 mm wide cut into the top edge down to y = 5
    const comb = allowedRegion(
      pts([
        [0, 0],
        [20, 0],
        [20, 20],
        [10.01, 20],
        [10.01, 5],
        [9.99, 5],
        [9.99, 20],
        [0, 20],
      ]),
    );
    const a = { x: 5, y: 15 };
    const b = { x: 15.03, y: 15 };
    // Both ends and every sample (0.0993 mm apart: 9.966, 10.065) lie in the polygon …
    const steps = Math.ceil(distance(a, b) / 0.1);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      expect(comb.contains({ x: a.x + (b.x - a.x) * t, y: 15 })).toBe(true);
    }
    // … and the way is refused all the same: it crosses the slot's two walls
    expect(comb.clear(a, b)).toBe(false);
    // Under the slot's foot the same way is clear
    expect(comb.clear({ x: 5, y: 3 }, { x: 15.03, y: 3 })).toBe(true);
  });

  it('refuses a way across a notch that the samples do see', () => {
    const u = allowedRegion(
      pts([
        [0, 0],
        [30, 0],
        [30, 20],
        [20, 20],
        [20, 8],
        [10, 8],
        [10, 20],
        [0, 20],
      ]),
    );
    expect(u.clear({ x: 5, y: 15 }, { x: 25, y: 15 })).toBe(false);
    expect(u.clear({ x: 5, y: 15 }, { x: 5, y: 2 })).toBe(true);
  });
});

describe('blendPoints', () => {
  it('smooth is 0 at 0, 1 at 1, ½ at ½ and flat at both ends', () => {
    expect(smooth(0)).toBe(0);
    expect(smooth(1)).toBe(1);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(0.01)).toBeLessThan(0.001);
    expect(smooth(0.99)).toBeGreaterThan(0.999);
  });

  it('goes through the convex combination, ends exactly at the arrival and keeps its steps short', () => {
    const start = { x: 0, y: 0 };
    const arrival = { x: 30, y: 10 };
    const points = blendPoints(
      start,
      (t) => ({ x: 20 * t, y: 0 }),
      (t) => ({ x: 10 + 20 * t, y: 10 }),
      arrival,
    )!;
    // 4, 8, 16, … points are tried: the first count with every step ≤ BLEND_STEP wins
    expect(points.length).toBeGreaterThanOrEqual(64);
    expect(Math.log2(points.length) % 1).toBe(0);
    expect(points[points.length - 1]).toBe(arrival);
    let last = start;
    for (const p of points) {
      expect(distance(last, p)).toBeLessThanOrEqual(BLEND_STEP + 1e-9);
      last = p;
    }
    // Halfway (t = ½, w = ½) it is the middle of the two points
    const n = points.length;
    expect(points[n / 2 - 1]!.x).toBeCloseTo(0.5 * 10 + 0.5 * 20, 6);
    expect(points[n / 2 - 1]!.y).toBeCloseTo(5, 6);
  });

  it('gives up – null, at once – where no count of points makes the steps short enough: a ring that jumps, a point that is no number', () => {
    const start = { x: 0, y: 0 };
    const jump = (t: number) => ({ x: t < 0.5 ? 0 : 100, y: 0 });
    expect(blendPoints(start, jump, jump, { x: 100, y: 0 })).toBeNull();
    const nan = () => ({ x: Number.NaN, y: 0 });
    expect(blendPoints(start, nan, nan, { x: 1, y: 0 })).toBeNull();
    // The most it ever tries is BLEND_MAX_POINTS: 4 + 8 + … + 4096 points in all, never a loop without an end
    let calls = 0;
    blendPoints(
      start,
      (t) => {
        calls++;
        return jump(t);
      },
      jump,
      { x: 100, y: 0 },
    );
    expect(calls).toBe(2 * BLEND_MAX_POINTS - 4);
    expect(BLEND_MAX_POINTS).toBe(4096);
  });
});

describe('planLaps with hand-made rings', () => {
  const rings = [square(30), square(20), square(10)];
  const open: Region = { contains: () => true, clear: () => true };
  const shut: Region = { contains: () => true, clear: () => false };
  /** No way is clear that is as short as a blend's step, so no blend passes; the longer ways (a link) do */
  const links: Region = {
    contains: () => true,
    clear: (a, b) => distance(a, b) > BLEND_STEP + 0.1,
  };
  const base = {
    rings,
    first: [...rings[2]!],
    firstRamps: false,
    ramp: () => 12,
    gap: 2,
  };

  it('plans one lap per ring, the outermost without a hop, the rest blended where the region lets it', () => {
    const laps = planLaps({ ...base, region: open });
    expect(laps).toHaveLength(3);
    expect(laps.map((l) => l.hop?.kind)).toEqual(['blend', 'blend', undefined]);
    expect(laps.map((l) => l.ramps)).toEqual([false, false, false]);
    // The first lap is the ring given; each blend arrives at the start of the next lap's ring
    expect(laps[0]!.loop).toBe(base.first);
    laps.slice(0, 2).forEach((lap, j) => {
      const hop = lap.hop!;
      if (hop.kind !== 'blend') throw new Error('a blend');
      expect(hop.points[hop.points.length - 1]).toBe(laps[j + 1]!.loop[0]);
      expect(laps[j + 1]!.loop).toHaveLength(rings[1 - j]!.length);
    });
  });

  it('links where no blend is clear but the straight line to the next ring is', () => {
    const laps = planLaps({ ...base, region: links });
    expect(laps.map((l) => l.hop?.kind)).toEqual(['link', 'link', undefined]);
    // A link leaves the cutter at the level, and the next ring is entered where the cutter is nearest to it
    expect(laps.map((l) => l.ramps)).toEqual([false, false, false]);
  });

  it('lifts where nothing is clear, and the next ring is entered by a ramp', () => {
    const laps = planLaps({ ...base, region: shut });
    expect(laps.map((l) => l.hop?.kind)).toEqual(['lift', 'lift', undefined]);
    expect(laps.map((l) => l.ramps)).toEqual([false, true, true]);
  });

  it('starts a blend after the ramp of a ring that is entered by one', () => {
    const plain = planLaps({ ...base, region: open });
    const ramped = planLaps({ ...base, firstRamps: true, region: open });
    expect(ramped[0]!.ramps).toBe(true);
    const a = plain[0]!.hop!;
    const b = ramped[0]!.hop!;
    if (a.kind !== 'blend' || b.kind !== 'blend') throw new Error('blends');
    // The ring's walk is the ramp (12 mm) and a lap: the blend starts 12 mm further along it
    expect(distance(a.points[0]!, b.points[0]!)).toBeGreaterThan(1);
  });

  it('has the laps of a single ring: one lap, no hop', () => {
    const laps = planLaps({ ...base, rings: [rings[2]!], region: shut });
    expect(laps).toEqual([{ loop: base.first, ramps: false }]);
  });
});

/** A program of a spiral and the rings of the same pocket, judged the way the blind battery judges it */
function judge(
  contour: Contour,
  tool: number,
  extra: Parameters<typeof settings>[1],
  entry: 'auto' | 'ramp' | 'helix' | 'plunge' = 'ramp',
) {
  const s = settings(tool, extra);
  expect(nestOf(contour, s).simple).toBe(true);
  const spiral = toolpaths(
    [contour],
    [{ contour: 0, kind: 'pocket', entry, strategy: 'spiral' }],
    s,
  );
  const rings = toolpaths([contour], [{ contour: 0, kind: 'pocket', entry }], s);
  const area = boxOf(contour.points);
  const a = replay(spiral.moves, tool, area, 0.5);
  const b = replay(rings.moves, tool, area, 0.5);
  const diff = compareStocks(a, b);
  return { s, spiral, rings, a, b, diff, area };
}

describe('a spiral whose laps go over into the next ring by a lift', () => {
  const cases: [
    string,
    Contour,
    number,
    Parameters<typeof settings>[1],
    'auto' | 'ramp' | 'helix',
  ][] = [
    [
      'rectangle 40 × 30, cutter 6, ramp',
      rectangle(0, 0, 40, 30),
      6,
      { depth: 6, stepdown: 2 },
      'ramp',
    ],
    [
      'rectangle 40 × 30, cutter 4, allowance 0.4, helix',
      rectangle(0, 0, 40, 30),
      4,
      { depth: 4, stepdown: 2, allowance: 0.4 },
      'helix',
    ],
    ['star, cutter 3, auto entry', star(30, 25, 8, 30, 9), 3, { depth: 3, stepdown: 1.5 }, 'auto'],
    [
      'star, cutter 3, allowance 0.3, conventional',
      star(30, 25, 8, 30, 9),
      3,
      { depth: 2, stepdown: 2, allowance: 0.3, climb: false },
      'ramp',
    ],
    ['L, cutter 4', { closed: true, points: L_SHAPE.points }, 4, { depth: 4, stepdown: 2 }, 'ramp'],
  ];

  it.each(cases)(
    '%s: the same stock as the rings, cut in the allowed region, lifted at every hop',
    (_name, contour, tool, extra, entry) => {
      const plain = judge(contour, tool, extra, entry);
      forced.lift = true;
      const lifted = judge(contour, tool, extra, entry);
      const { s, spiral, a, diff } = lifted;
      const allowance = s.allowance ?? 0;

      // It lifted more than the unforced spiral did, and every lift is to the clearance plane
      const lifts = retractEvents(spiral.moves, s.safeZ);
      expect(lifts).toBeGreaterThan(retractEvents(plain.spiral.moves, s.safeZ));
      expect(zRises(spiral.moves)).toEqual(retractIndices(spiral.moves, s.safeZ));
      expect(xyRapidsAbove(spiral.moves, s.safeZ)).toBe(lifts);

      // The oracles of the blind battery
      expect(reachProblems(a, contour.points, tool, s.depth)).toEqual([]);
      expect(regionProblems(a, spiral.moves, contour.points, tool, allowance)).toEqual([]);
      expect(a.collisions).toEqual([]);
      expect(a.outside).toBe(0);
      expect(diff.differing).toBeLessThanOrEqual(Math.max(3, 0.002 * diff.touched));
      expect(spiral.problems).toEqual(lifted.rings.problems);

      // The way down into the air column above the floor of the level before is a feed move of 1 mm, pure Z, in air: it removes
      // nothing (a few thousandths of a mm³ at the rim of a cell are the replay's grid: a straight plunge of this cutter would
      // remove 28 mm³ or more per mm). Every other feed move goes down along a ramp or a helix, no steeper than the rings'
      // own (a ring too short for the ramp angle is entered steeper by the rings as well: `rampLength`)
      const airSteps = a.steps.filter(
        (x) => x.pureZ && x.move.feed !== null && x.from.z - x.to.z > 0.5,
      );
      expect(airSteps.length).toBeGreaterThan(0);
      for (const x of airSteps) {
        expect(x.removed).toBeLessThan(0.01);
        expect(x.maxDrop).toBeLessThan(0.01);
        expect(x.from.z - x.to.z).toBeCloseTo(1, 9);
      }
      const slope = (r: typeof a) =>
        steepest({ ...r, steps: r.steps.filter((x) => !x.pureZ) }).angle;
      expect(slope(a)).toBeLessThanOrEqual(slope(lifted.b) + 0.5);
    },
  );

  it('is the same program as the spiral where nothing forces it, for a drawing whose blends all pass', () => {
    const contour = rectangle(0, 0, 40, 30);
    const one = toolpaths(
      [contour],
      [{ contour: 0, kind: 'pocket', strategy: 'spiral' }],
      settings(6),
    );
    forced.lift = false;
    const two = toolpaths(
      [contour],
      [{ contour: 0, kind: 'pocket', strategy: 'spiral' }],
      settings(6),
    );
    expect(two.moves).toEqual(one.moves);
  });
});

describe('a spiral whose return line between two levels is not clear', () => {
  const cases: [string, Contour, number, number][] = [
    ['U 60 × 38, arms 16, base 28, cutter 6, allowance 0.4', uShape(60, 38, 16, 28), 6, 0.4],
    ['U 72 × 62, arms 22, base 34, cutter 8', uShape(72, 62, 22, 34), 8, 0],
    ['U shape of the catalogue, cutter 6', { closed: true, points: U_SHAPE.points }, 6, 0.4],
  ];

  it.each(cases)(
    '%s: lifted between the levels, the same stock as the rings',
    (_name, contour, tool, allowance) => {
      const { s, spiral, a, diff, rings } = judge(contour, tool, {
        depth: 6,
        stepdown: 2,
        allowance,
      });
      expect(reachProblems(a, contour.points, tool, s.depth)).toEqual([]);
      expect(regionProblems(a, spiral.moves, contour.points, tool, allowance)).toEqual([]);
      expect(a.collisions).toEqual([]);
      expect(zRises(spiral.moves)).toEqual(retractIndices(spiral.moves, s.safeZ));
      expect(diff.differing).toBeLessThanOrEqual(Math.max(3, 0.002 * diff.touched));
      expect(spiral.problems).toEqual(rings.problems);
    },
  );
});

describe('a stepover over 0.5, where the rings leave a ridge of their own: no spiral, the rings and the note', () => {
  // `rect 15.6 × 43.3`, cutter 4.5, allowance 0.4: the last ring is wider than the cutter and too narrow for another, so the
  // rings leave a strip down the middle standing at the surface (the finding of `spiralProperty.test.ts`). The spiral's
  // feed moves – the way back to the entry point, the blends – would cut it to the floor of a level, a full-width slot the
  // rings never make; a pocket with a stepover over `SPIRAL_MAX_STEPOVER` is therefore cleared with rings.
  const contour = rectangle(0, 0, 15.6, 43.3);
  const tool = 4.5;
  const made = (
    strategy: 'spiral' | undefined,
    stepover: number,
    entry: 'ramp' | 'helix' | 'auto',
  ) =>
    toolpaths(
      [contour],
      [{ contour: 0, kind: 'pocket', entry, ...(strategy ? { strategy } : {}) }],
      settings(tool, { depth: 4, stepdown: 2, allowance: 0.4, stepover }),
    );

  it('names the limit', () => {
    expect(SPIRAL_MAX_STEPOVER).toBe(0.5);
  });

  it.each(['ramp', 'helix', 'auto'] as const)(
    'entry %s, stepover 0.6: the rings program, byte for byte, and one spiral-not-possible after the rings own problems',
    (entry) => {
      const spiral = made('spiral', 0.6, entry);
      const rings = made(undefined, 0.6, entry);
      expect(spiral.moves).toEqual(rings.moves);
      expect(spiral.problems).toEqual([
        ...rings.problems,
        { contour: 0, code: 'spiral-not-possible' },
      ]);
    },
  );

  it('is the spiral – no note, other moves, the rings stock – at 0.5 and just above it by float noise, the rings from 0.51', () => {
    const rings = made(undefined, 0.5, 'ramp');
    for (const stepover of [0.5, 0.5 + 1e-12]) {
      const spiral = made('spiral', stepover, 'ramp');
      expect(spiral.problems).toEqual(rings.problems);
      expect(spiral.moves).not.toEqual(rings.moves);
    }
    const { diff, a } = judge(
      contour,
      tool,
      { depth: 4, stepdown: 2, allowance: 0.4, stepover: 0.5 },
      'ramp',
    );
    expect(diff.differing).toBe(0);
    expect(reachProblems(a, contour.points, tool, 4)).toEqual([]);
    expect(made('spiral', 0.51, 'ramp').moves).toEqual(made(undefined, 0.51, 'ramp').moves);
  });
});

describe('a pocket that has no ring to spiral', () => {
  // The cutter reaches the walls with its first pass: only the finishing wall pass is left, which the rings and the spiral
  // cut alike – so the spiral says nothing (it was told "not possible" for a pocket it did not change)
  const cases: [string, Contour, number][] = [
    ['rectangle 6.5 × 30', rectangle(0, 0, 6.5, 30), 6],
    ['rectangle 6.2 × 6.2', rectangle(0, 0, 6.2, 6.2), 6],
  ];
  it.each(cases)('%s, allowance 0.4: the rings program and no note', (_name, contour, tool) => {
    const s = settings(tool, { allowance: 0.4 });
    for (const entry of ['auto', 'ramp', 'helix'] as const) {
      const spiral = toolpaths(
        [contour],
        [{ contour: 0, kind: 'pocket', entry, strategy: 'spiral' }],
        s,
      );
      const rings = toolpaths([contour], [{ contour: 0, kind: 'pocket', entry }], s);
      expect(spiral.moves).toEqual(rings.moves);
      expect(spiral.problems).toEqual(rings.problems);
      expect(spiral.problems.some((p) => p.code === 'spiral-not-possible')).toBe(false);
    }
  });
});

describe('what the spiral keeps from the rings, pinned by moves the stock does not show', () => {
  it('the first ring of a plunge goes straight down once per level, and the stock stays the rings', () => {
    const shapes: [string, Contour, number][] = [
      ['rectangle 40 × 30, cutter 6', rectangle(0, 0, 40, 30), 6],
      ['rounded rectangle 50 × 30, cutter 3', rectangle(0, 0, 50, 30, 8), 3],
      ['star, cutter 3', star(30, 25, 5, 30, 14), 3],
    ];
    // At a stepover of 0.5 the reach of one ring just meets the next and a few cells at the rim of the cutter's reach differ
    // from the rings (16 at most in these three; a first lap that is planned as a ramp-and-lap where the cutter plunged and
    // walked one lap – the blend then starts a ramp's length too far along – leaves 80 and more)
    for (const [stepover, allowed] of [
      [0.4, 0.002],
      [0.5, 0.005],
    ] as const) {
      for (const [, contour, tool] of shapes) {
        const run = judge(contour, tool, { depth: 6, stepdown: 2, stepover }, 'plunge');
        const { s, a, diff, spiral } = run;
        // One straight plunge of a stepdown per level, at the plunge feed – a ramp in its place would be no plunge
        const plunges = a.steps.filter(
          (x) =>
            x.pureZ &&
            x.move.feed === s.plungeFeed &&
            Math.abs(x.from.z - x.to.z - s.stepdown) < 1e-9 &&
            x.removed > 1,
        );
        expect(plunges).toHaveLength(Math.ceil(s.depth / s.stepdown));
        expect(steepest(a).angle).toBeGreaterThan(85);
        // … and the laps that follow it start where the cutter stands: nothing is cut that the rings do not cut
        expect(diff.differing).toBeLessThanOrEqual(Math.max(3, allowed * diff.touched));
        if (stepover < 0.5) expect(reachProblems(a, contour.points, tool, s.depth)).toEqual([]);
        expect(spiral.problems).toEqual(run.rings.problems);
      }
    }
  });

  it('the finishing pass after the last level is the rings: down in one go, not level by level', () => {
    const contour = rectangle(0, 0, 40, 30);
    const s = settings(6, { depth: 6, stepdown: 2, allowance: 0.4 });
    const tail = (strategy?: 'spiral') => {
      const moves = toolpaths(
        [contour],
        [{ contour: 0, kind: 'pocket', entry: 'ramp', ...(strategy ? { strategy } : {}) }],
        s,
      ).moves;
      const last = moves.map((m, k) => (m.z === s.safeZ ? k : -1)).filter((k) => k >= 0);
      // The retract before the finishing pass is the second to last: the last one ends the pocket
      return moves.slice(last[last.length - 2]!);
    };
    const rings = tail();
    const spiral = tail('spiral');
    expect(Math.abs(spiral.length - rings.length)).toBeLessThanOrEqual(2);
    // Level by level it would be three laps' worth
    expect(spiral.length).toBeLessThan(rings.length * 1.5);
    expect(Math.min(...spiral.map((m) => m.z ?? 0))).toBe(-s.depth);
  });

  it('a lap leaves its ring over the next quarter of its perimeter – not over half of it', () => {
    // Two squares: the inner of side 5 (perimeter 20) starts at its lower left corner; a quarter of it is 5 mm along the
    // bottom edge, where the nearest vertex of the outer square (side 10) is its lower right corner
    const inner = square(5);
    const outer = square(10);
    const laps = planLaps({
      rings: [outer, inner],
      first: [...inner],
      firstRamps: false,
      ramp: () => 0,
      gap: 2,
      region: { contains: () => true, clear: () => true },
    });
    const hop = laps[0]!.hop!;
    if (hop.kind !== 'blend') throw new Error('a blend');
    expect(hop.points[hop.points.length - 1]).toEqual({ x: 5, y: -5 });
  });
});

describe('planLaps with a ring that is not a ring', () => {
  it('does not run for ever where a point is no number: no blend, a link or a lift', () => {
    const inner = square(5);
    const broken = pts([
      [-5, -5],
      [5, -5],
      [Number.NaN, Number.NaN],
      [-5, 5],
    ]);
    const laps = planLaps({
      rings: [broken, inner],
      first: [...inner],
      firstRamps: false,
      ramp: () => 0,
      gap: 2,
      region: { contains: () => true, clear: () => true },
    });
    expect(laps).toHaveLength(2);
    expect(laps[0]!.hop!.kind).not.toBe('blend');
  });
});

/** A U: width w, height h, arms t wide, the foot b high */
function uShape(w: number, h: number, t: number, b: number): Contour {
  return {
    closed: true,
    points: pts([
      [0, 0],
      [w, 0],
      [w, h],
      [w - t, h],
      [w - t, b],
      [t, b],
      [t, h],
      [0, h],
    ]),
  };
}
