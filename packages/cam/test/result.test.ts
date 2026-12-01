import { describe, expect, it, vi } from 'vitest';
import {
  RESULT_MAX_POINTS,
  RESULT_ON_LINE,
  circle,
  finishKey,
  finishedLoops,
  finishedPart,
  finishedStretches,
  islandsOf,
  pathLength,
  rectangle,
  stretchesOf,
  type Contour,
  type Point,
} from '../src';
import { distanceToDrawn, ccw } from '../src/result';
import { areaOf, poly, toLoops } from './resultSupport';

// (the 5 000-point cases below take about a second alone and several on a busy machine: the 5 s default is no margin)
vi.setConfig({ testTimeout: 60_000 });

/**
 * The finished part with hand-checked numbers. A vertex distance is the strict test (the arcs are polylines of
 * vertices ON the circle the offset draws, to a micrometre); an area is the second: a polygon's area is
 * less than the circle's by the chords' sag, so each is held to 0.15 mm² of the exact one (the bays and
 * fillets are small against 1 000 – 2 000 mm²). The exact values are worked out in the comments.
 */
const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const R = 0.002;

describe('a hole 40 × 30 cut inside with a 6 mm cutter: the opening of the rectangle', () => {
  const hole = rectangle(0, 0, 40, 30);
  const part = finishedPart({ contour: hole, kind: 'inside', toolDiameter: 6 });

  it('rounds each corner with the cutter: the arc about (3, 3) has every vertex 3 from it', () => {
    expect(part.loops).toHaveLength(1);
    const centres = [
      { x: 3, y: 3 },
      { x: 37, y: 3 },
      { x: 37, y: 27 },
      { x: 3, y: 27 },
    ];
    // every vertex of the loop is either on the rectangle's straight edges or on one of the four circles
    for (const p of part.loops[0]!) {
      const onCircle = centres.some((c) => Math.abs(near(p, c) - 3) <= R);
      const onEdge =
        (Math.abs(p.x) <= R || Math.abs(p.x - 40) <= R) && p.y >= -R && p.y <= 30 + R
          ? true
          : (Math.abs(p.y) <= R || Math.abs(p.y - 30) <= R) && p.x >= -R && p.x <= 40 + R;
      expect(onCircle || onEdge).toBe(true);
    }
    // the lower left arc: the vertices that lie in the corner square [0, 3]² are all 3 from (3, 3)
    const corner = part.loops[0]!.filter((p) => p.x < 3 - R && p.y < 3 - R);
    expect(corner.length).toBeGreaterThanOrEqual(5);
    for (const p of corner) expect(Math.abs(near(p, centres[0]!) - 3)).toBeLessThanOrEqual(R);
    // and none of the loop lies outside the rectangle
    for (const p of part.loops[0]!) {
      expect(p.x).toBeGreaterThanOrEqual(-R);
      expect(p.y).toBeLessThanOrEqual(30 + R);
    }
  });

  it('has four stretches, the four quarter arcs, which add up to 2π · 3 = 18.850', () => {
    expect(part.stretches).toHaveLength(4);
    const lengths = part.stretches.map((s) => pathLength(s.points, false));
    for (const l of lengths) expect(Math.abs(l - (Math.PI * 3) / 2)).toBeLessThan(0.02);
    expect(Math.abs(lengths.reduce((a, b) => a + b, 0) - 2 * Math.PI * 3)).toBeLessThan(0.05);
    // each begins and ends on the drawn line: the tangent points (3, 0) and (0, 3) of the lower left
    const ll = part.stretches.find((s) => s.points.some((p) => near(p, { x: 0, y: 3 }) < R))!;
    const ends = [ll.points[0]!, ll.points[ll.points.length - 1]!];
    expect(ends.some((p) => near(p, { x: 0, y: 3 }) <= R)).toBe(true);
    expect(ends.some((p) => near(p, { x: 3, y: 0 }) <= R)).toBe(true);
    expect(part.stretches.every((s) => !s.closed)).toBe(true);
  });

  it('has the area 1 200 − (4 − π) · 9 = 1 192.274 (the polygon of its arcs is a little less)', () => {
    expect(Math.abs(areaOf(part.loops) - 1192.274)).toBeLessThan(0.15);
  });
});

describe('an L cut outside with a 6 mm cutter: the closing fills the reflex corner', () => {
  const L = poly([0, 0], [40, 0], [40, 20], [20, 20], [20, 40], [0, 40]);
  const part = finishedPart({ contour: L, kind: 'outside', toolDiameter: 6 });

  it('keeps every convex corner and fills the inner one with the arc about (23, 23)', () => {
    expect(part.loops).toHaveLength(1);
    for (const corner of [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 20 },
      { x: 20, y: 40 },
      { x: 0, y: 40 },
    ]) {
      expect(Math.min(...part.loops[0]!.map((p) => near(p, corner)))).toBeLessThan(0.015);
    }
    expect(part.stretches).toHaveLength(1);
    const arc = part.stretches[0]!;
    // the arc, from the tangent point (23, 20) on the lower wall to (20, 23) on the other, all 3 from (23, 23)
    expect(near(arc.points[0]!, { x: 23, y: 20 })).toBeLessThanOrEqual(R);
    expect(near(arc.points[arc.points.length - 1]!, { x: 20, y: 23 })).toBeLessThanOrEqual(R);
    for (const p of arc.points)
      expect(Math.abs(near(p, { x: 23, y: 23 }) - 3)).toBeLessThanOrEqual(R);
    // 3 · π / 2 = 4.712
    expect(Math.abs(pathLength(arc.points, false) - 4.712)).toBeLessThan(0.05);
  });

  it('adds 9 · (1 − π / 4) = 1.931 mm² to the L (400 + 800 = 1 200)', () => {
    expect(Math.abs(areaOf(part.loops) - 1200 - 1.931)).toBeLessThan(0.08);
  });
});

describe('a notch of 60°, cut outside with a 6 mm cutter', () => {
  // The plate 60 × 30 with a V in its top edge, apex (30, 10), half angle 30°
  const t = 20 * Math.tan(Math.PI / 6);
  const plate = poly([0, 0], [60, 0], [60, 30], [30 + t, 30], [30, 10], [30 - t, 30], [0, 30]);
  const part = finishedPart({ contour: plate, kind: 'outside', toolDiameter: 6 });

  it('fills the apex up to the circle of 3 that touches both walls: centre (30, 16), tangent at 3 / tan 30° = 5.196 along them', () => {
    expect(part.stretches).toHaveLength(1);
    const arc = part.stretches[0]!;
    const along = 3 / Math.tan(Math.PI / 6);
    const tangent = (side: 1 | -1) => ({
      x: 30 + side * along * Math.sin(Math.PI / 6),
      y: 10 + along * Math.cos(Math.PI / 6),
    });
    const ends = [arc.points[0]!, arc.points[arc.points.length - 1]!];
    for (const side of [1, -1] as const) {
      expect(Math.min(...ends.map((p) => near(p, tangent(side))))).toBeLessThanOrEqual(R);
    }
    for (const p of arc.points)
      expect(Math.abs(near(p, { x: 30, y: 16 }) - 3)).toBeLessThanOrEqual(R);
    // the lowest point of the arc, 3 below its centre
    expect(Math.abs(Math.min(...arc.points.map((p) => p.y)) - 13)).toBeLessThan(0.01);
  });

  it('adds r² · (cot 30° − π / 3) = 6.164 mm²', () => {
    const plain = 60 * 30 - 20 * t;
    expect(Math.abs(areaOf(part.loops) - plain - 6.164)).toBeLessThan(0.08);
  });
});

describe('a slot of 4 mm in a plate, cut outside with a 6 mm cutter: the cutter does not go in', () => {
  const plate = poly([0, 0], [60, 0], [60, 40], [32, 40], [32, 10], [28, 10], [28, 40], [0, 40]);
  const part = finishedPart({ contour: plate, kind: 'outside', toolDiameter: 6 });

  it('fills it up to a cap: the arc of 3 through both corners of the mouth, 0.764 below the edge', () => {
    // the circle of 3 through (28, 40) and (32, 40) has its centre √5 = 2.236 above the edge. The loop the cutter
    // walks meets itself over the mouth at a vertex 0.01 from that centre, so the arc's vertices are 3 ± 0.012 from
    // it; the stretch begins and ends a little beyond the mouth's corners, on the drawn edge (to 0.012: it stops where the distance stops falling)
    expect(part.stretches).toHaveLength(1);
    const arc = part.stretches[0]!;
    const inner = arc.points.slice(1, -1);
    expect(inner.length).toBeGreaterThanOrEqual(9);
    for (const p of inner) {
      expect(Math.abs(near(p, { x: 30, y: 40 + Math.sqrt(5) }) - 3)).toBeLessThanOrEqual(0.012);
    }
    for (const p of [arc.points[0]!, arc.points[arc.points.length - 1]!]) {
      expect(Math.abs(p.y - 40)).toBeLessThan(0.012);
    }
    expect(
      Math.abs(Math.min(...arc.points.map((p) => p.y)) - (40 + Math.sqrt(5) - 3)),
    ).toBeLessThan(0.01);
    // 2 · 3 · asin(2 / 3) = 4.496 (the stretch may run a little onto the edge at either end, or stop a little short of it)
    expect(Math.abs(pathLength(arc.points, false) - 4.496)).toBeLessThan(0.15);
  });

  it('fills 120 − 2.095 mm² of the 4 × 30 slot: the segment of the circle that stays open', () => {
    // segment = r² · acos(d / r) − d · √(r² − d²), d = √5
    const segment = 9 * Math.acos(Math.sqrt(5) / 3) - Math.sqrt(5) * 2;
    expect(Math.abs(segment - 2.0954)).toBeLessThan(0.0001);
    const plain = 60 * 40 - 4 * 30;
    expect(Math.abs(areaOf(part.loops) - plain - (120 - segment))).toBeLessThan(0.08);
  });
});

describe('a pocket 40 × 40 with an island 10 × 10, cut with a 4 mm cutter', () => {
  const pocket = rectangle(0, 0, 40, 40);
  const island = rectangle(15, 15, 10, 10);
  const part = finishedPart({
    contour: pocket,
    kind: 'pocket',
    toolDiameter: 4,
    islands: [island.points],
  });

  it('is the region of two loops: the outer one counter-clockwise, the island clockwise and sharp', () => {
    expect(part.loops).toHaveLength(2);
    const [outer, hole] = [...part.loops].sort((a, b) => b.length - a.length);
    const signed = (l: Point[]) => areaOf([l]) * (ccw(l)[0] === l[0] ? 1 : -1);
    expect(signed(outer!) > 0 || signed(hole!) < 0).toBe(true);
    // the island keeps its four corners: the cutter reaches round it
    for (const corner of island.points) {
      expect(Math.min(...hole!.map((p) => near(p, corner)))).toBeLessThan(0.015);
    }
    // only the four outer corners differ from the drawing: arcs of 2 about (2, 2) …
    expect(part.stretches).toHaveLength(4);
    for (const s of part.stretches) {
      expect(Math.abs(pathLength(s.points, false) - Math.PI)).toBeLessThan(0.02);
    }
    const lowerLeft = part.stretches.find((s) =>
      s.points.some((p) => near(p, { x: 2, y: 2 }) < 2.01 && p.x < 2),
    )!;
    for (const p of lowerLeft.points)
      expect(Math.abs(near(p, { x: 2, y: 2 }) - 2)).toBeLessThanOrEqual(R);
  });

  it('has the area 1 600 − 100 − (4 − π) · 4 = 1 496.566', () => {
    expect(Math.abs(areaOf(part.loops) - 1496.566)).toBeLessThan(0.15);
  });

  it('is the same for islands drawn the other way round, and for a pocket drawn clockwise', () => {
    const turned = (p: readonly Point[]) => [...p].reverse();
    const other = finishedLoops({
      contour: { closed: true, points: turned(pocket.points) },
      kind: 'pocket',
      toolDiameter: 4,
      islands: [turned(island.points)],
    });
    expect(areaOf(other)).toBeCloseTo(areaOf(part.loops), 6);
  });

  it('an inside cut has no islands: it works on its own outline alone', () => {
    const inside = finishedLoops({ contour: pocket, kind: 'inside', toolDiameter: 4 });
    const told = finishedLoops({
      contour: pocket,
      kind: 'inside',
      toolDiameter: 4,
      islands: [island.points],
    });
    expect(told).toEqual(inside);
    expect(told).toHaveLength(1);
    // (and an outside cut likewise)
    expect(
      finishedLoops({
        contour: pocket,
        kind: 'outside',
        toolDiameter: 4,
        islands: [island.points],
      }),
    ).toEqual(finishedLoops({ contour: pocket, kind: 'outside', toolDiameter: 4 }));
  });
});

describe('relief: hand-checked reach', () => {
  const hole = rectangle(0, 0, 40, 20);

  it('a dogbone in a hole reaches the corner: the disc of 3 about (3/√2, 3/√2) goes 3 − 3/√2 = 0.879 past each wall', () => {
    const loops = finishedLoops({
      contour: hole,
      kind: 'inside',
      toolDiameter: 6,
      relief: 'dogbone',
    });
    const xs = loops.flat().map((p) => p.x);
    const ys = loops.flat().map((p) => p.y);
    const past = 3 - 3 / Math.SQRT2;
    expect(Math.abs(Math.min(...xs) + past)).toBeLessThan(0.01);
    expect(Math.abs(Math.max(...xs) - 40 - past)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...ys) + past)).toBeLessThan(0.01);
    expect(Math.abs(Math.max(...ys) - 20 - past)).toBeLessThan(0.01);
  });

  it('a T-bone goes 3 into the short edge and none into the long: the disc of 3 about (0, 3)', () => {
    const loops = finishedLoops({
      contour: hole,
      kind: 'inside',
      toolDiameter: 6,
      relief: 'tbone',
    });
    const xs = loops.flat().map((p) => p.x);
    const ys = loops.flat().map((p) => p.y);
    expect(Math.abs(Math.min(...xs) + 3)).toBeLessThan(0.01);
    expect(Math.abs(Math.max(...xs) - 43)).toBeLessThan(0.01);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-R);
    expect(Math.max(...ys)).toBeLessThanOrEqual(20 + R);
    // a vertex on the notch's circle about the reach (0, 3), 3 from it
    expect(loops.flat().some((p) => Math.abs(near(p, { x: 0, y: 3 }) - 3) <= R && p.x < -2.9)).toBe(
      true,
    );
  });

  it('a dogbone in a pocket goes the same way: the disc of 2 about (2/√2, 2/√2) is 0.586 past each wall', () => {
    const loops = finishedLoops({
      contour: rectangle(0, 0, 40, 40),
      kind: 'pocket',
      toolDiameter: 4,
      relief: 'dogbone',
    });
    const xs = loops.flat().map((p) => p.x);
    const past = 2 - 2 / Math.SQRT2;
    expect(Math.abs(Math.min(...xs) + past)).toBeLessThan(0.01);
    expect(Math.abs(Math.max(...xs) - 40 - past)).toBeLessThan(0.01);
  });

  it('a dogbone in the notch of a part takes the fill away and cuts past the wall: the disc about (22.121, 27.121)', () => {
    // plate 60 × 40, notch 20 wide from x = 20 to 40, 15 deep from the top edge: its lower left corner is (20, 25)
    const plate = poly([0, 0], [60, 0], [60, 40], [40, 40], [40, 25], [20, 25], [20, 40], [0, 40]);
    const plain = finishedLoops({ contour: plate, kind: 'outside', toolDiameter: 6 });
    const bone = finishedLoops({
      contour: plate,
      kind: 'outside',
      toolDiameter: 6,
      relief: 'dogbone',
    });
    const reach = { x: 20 + 3 / Math.SQRT2, y: 25 + 3 / Math.SQRT2 };
    // the cutter's disc passes through the corner and 0.879 beyond the left wall
    const left = bone
      .flat()
      .filter((p) => p.y > 25.5 && p.y < 29)
      .reduce((a, b) => (b.x < a.x ? b : a));
    expect(Math.abs(left.x - (20 - (3 - 3 / Math.SQRT2)))).toBeLessThan(0.01);
    expect(Math.abs(near(left, reach) - 3)).toBeLessThanOrEqual(R);
    // what it cut: the fill of the corner (and a bit of the plate) – the part is smaller than with no relief
    expect(areaOf(bone)).toBeLessThan(areaOf(plain) - 5);
  });

  it('a corner the loop does not go into has no spur: an arm of 5 mm in a 6 mm cutter’s hole', () => {
    const arm = poly([0, 0], [40, 0], [40, 30], [25, 30], [25, 40], [20, 40], [20, 30], [0, 30]);
    const plain = finishedLoops({ contour: arm, kind: 'inside', toolDiameter: 6 });
    const bone = finishedLoops({
      contour: arm,
      kind: 'inside',
      toolDiameter: 6,
      relief: 'dogbone',
    });
    // nothing of either reaches the end of the arm at y = 40 (its corners' reach lies at (22.5 ± 2.5…, 37.9))
    expect(Math.max(...bone.flat().map((p) => p.y))).toBeLessThan(32);
    expect(Math.max(...plain.flat().map((p) => p.y))).toBeLessThan(32);
    // the body has its four corners cut: 0.879 past the walls
    expect(Math.abs(Math.min(...bone.flat().map((p) => p.x)) + 0.879)).toBeLessThan(0.01);
  });

  it('no relief where there is no corner of that side: a hole’s reflex corners and a plate’s convex ones', () => {
    const plate = rectangle(0, 0, 40, 20);
    const outside = finishedLoops({
      contour: plate,
      kind: 'outside',
      toolDiameter: 6,
      relief: 'dogbone',
    });
    expect(areaOf(outside)).toBeCloseTo(
      areaOf(finishedLoops({ contour: plate, kind: 'outside', toolDiameter: 6 })),
      6,
    );
  });
});

describe('what gives nothing', () => {
  const square = rectangle(0, 0, 5, 5);
  const ok = { contour: rectangle(0, 0, 40, 30), toolDiameter: 6 } as const;

  it('a cutter that does not fit: a hole of 5 × 5 with a 6 mm cutter has no loop to walk', () => {
    expect(finishedLoops({ contour: square, kind: 'inside', toolDiameter: 6 })).toEqual([]);
    expect(finishedPart({ contour: square, kind: 'inside', toolDiameter: 6 })).toEqual({
      loops: [],
      stretches: [],
    });
    expect(
      finishedLoops({
        contour: rectangle(0, 0, 40, 40),
        kind: 'pocket',
        toolDiameter: 50,
        islands: [],
      }),
    ).toEqual([]);
    // an outside cut always has a loop
    expect(finishedLoops({ contour: square, kind: 'outside', toolDiameter: 6 }).length).toBe(1);
  });

  it('a drill, an engraving and no cut leave no line of their own', () => {
    for (const kind of ['drill', 'on', 'none'] as const) {
      expect(finishedLoops({ ...ok, kind })).toEqual([]);
      expect(finishKey({ ...ok, kind })).toBeNull();
    }
  });

  it('an open contour', () => {
    const open: Contour = { closed: false, points: rectangle(0, 0, 40, 30).points };
    for (const kind of ['outside', 'inside', 'pocket'] as const) {
      expect(finishedLoops({ contour: open, kind, toolDiameter: 6 })).toEqual([]);
    }
  });

  it('a diameter that is not a number above 0', () => {
    for (const toolDiameter of [0, -3, NaN, Infinity, -Infinity]) {
      expect(finishedLoops({ contour: ok.contour, kind: 'outside', toolDiameter })).toEqual([]);
      expect(finishKey({ contour: ok.contour, kind: 'outside', toolDiameter })).toBeNull();
    }
  });

  it('a point that is not a number, in the contour or in an island', () => {
    const bad = (p: Point): Contour => ({
      closed: true,
      points: [...rectangle(0, 0, 40, 30).points, p],
    });
    for (const p of [
      { x: NaN, y: 1 },
      { x: 1, y: Infinity },
    ]) {
      expect(finishedLoops({ contour: bad(p), kind: 'outside', toolDiameter: 6 })).toEqual([]);
      expect(
        finishedLoops({ ...ok, kind: 'pocket', islands: [[...rectangle(10, 10, 5, 5).points, p]] }),
      ).toEqual([]);
    }
  });

  it(`more than ${RESULT_MAX_POINTS} points, the contour's and its islands' together`, () => {
    const ring = (n: number, R2: number): Point[] =>
      Array.from({ length: n }, (_, k) => ({
        x: R2 * Math.cos((2 * Math.PI * k) / n),
        y: R2 * Math.sin((2 * Math.PI * k) / n),
      }));
    const full = { closed: true, points: ring(RESULT_MAX_POINTS, 50) };
    expect(finishedLoops({ contour: full, kind: 'outside', toolDiameter: 6 }).length).toBe(1);
    const over = { closed: true, points: ring(RESULT_MAX_POINTS + 1, 50) };
    expect(finishedLoops({ contour: over, kind: 'outside', toolDiameter: 6 })).toEqual([]);
    // an island's points count too
    const some = { closed: true, points: ring(RESULT_MAX_POINTS - 4, 50) };
    expect(
      finishedLoops({ contour: some, kind: 'pocket', toolDiameter: 6, islands: [ring(4, 5)] })
        .length,
    ).toBe(2);
    expect(
      finishedLoops({ contour: some, kind: 'pocket', toolDiameter: 6, islands: [ring(5, 5)] }),
    ).toEqual([]);
  });

  it('no points, one, two, or all on a line: nothing, and no throw', () => {
    const shapes: Point[][] = [
      [],
      [{ x: 1, y: 1 }],
      [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
      ],
      [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
      ],
      [
        { x: 2, y: 2 },
        { x: 2, y: 2 },
        { x: 2, y: 2 },
      ],
    ];
    for (const points of shapes) {
      for (const kind of ['outside', 'inside', 'pocket'] as const) {
        const part = finishedPart({ contour: { closed: true, points }, kind, toolDiameter: 3 });
        for (const p of part.loops.flat()) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        }
      }
    }
    expect(
      finishedLoops({ contour: { closed: true, points: [] }, kind: 'inside', toolDiameter: 3 }),
    ).toEqual([]);
  });
});

describe('what the key says', () => {
  const contour = rectangle(0, 0, 40, 30);
  it('is a string of the kind, the diameter and the relief, and null where nothing is left', () => {
    expect(finishKey({ contour, kind: 'outside', toolDiameter: 6 })).toBe('outside|6|');
    expect(finishKey({ contour, kind: 'pocket', toolDiameter: 3.175, relief: 'tbone' })).toBe(
      'pocket|3.175|tbone',
    );
    expect(finishKey({ contour, kind: 'inside', toolDiameter: 6, relief: 'dogbone' })).toBe(
      'inside|6|dogbone',
    );
    expect(finishKey({ contour: { closed: false }, kind: 'inside', toolDiameter: 6 })).toBeNull();
  });
  it('the same key and points give the same loops, whatever else is said of the operation', () => {
    const a = finishedLoops({ contour, kind: 'inside', toolDiameter: 6, relief: 'dogbone' });
    const b = finishedLoops({
      contour: { ...contour, circle: { cx: 1, cy: 1, r: 1 }, layer: 'x' },
      kind: 'inside',
      toolDiameter: 6,
      relief: 'dogbone',
      islands: [rectangle(5, 5, 5, 5).points],
    });
    expect(b).toEqual(a);
  });
});

describe('the islands of a pocket', () => {
  const pocket = rectangle(0, 0, 40, 40);

  it('are the other closed contours that lie in it: smaller, with their middle in its outline', () => {
    const inner = rectangle(10, 10, 5, 5);
    const circleIn = circle(30, 30, 6);
    const straddle = rectangle(35, 15, 12, 6); // its middle (41, 18) is outside: not in the pocket
    const far = rectangle(100, 100, 5, 5);
    const open: Contour = { closed: false, points: rectangle(20, 5, 3, 3).points };
    const same = rectangle(0, 0, 40, 40); // as large: not smaller, so not an island
    const reaching = rectangle(30, 5, 14, 10); // its middle (37, 10) is inside, though it reaches out: an island
    const contours = [pocket, inner, circleIn, straddle, far, open, same, reaching];
    const find = islandsOf(contours);
    expect(find(0)).toEqual([inner.points, circleIn.points, reaching.points]);
    // the others: nothing lies in a small square but the pocket's own neighbours are no islands of it
    expect(find(1)).toEqual([]);
    expect(find(3)).toEqual([]);
    // a contour is not its own island, and a hole is no island of what is no bigger
    expect(find(6)).toEqual([inner.points, circleIn.points, reaching.points]);
  });

  it('are none for an open contour or a place that is not one', () => {
    const open: Contour = { closed: false, points: pocket.points };
    expect(islandsOf([open, rectangle(10, 10, 5, 5)])(0)).toEqual([]);
    expect(islandsOf([pocket])(3)).toEqual([]);
    expect(islandsOf([pocket])(-1)).toEqual([]);
    expect(islandsOf([])(0)).toEqual([]);
  });

  it('a circle is where its centre is, not where the points of its polygon lie', () => {
    // the polygon's points average to the centre too, but the exact circle's centre is what counts
    const round = circle(20, 20, 8);
    expect(islandsOf([pocket, round])(0)).toEqual([round.points]);
    const shifted: Contour = { ...circle(50, 20, 8), points: circle(20, 20, 8).points };
    // the centre of the exact circle lies outside the pocket: not an island, whatever the polygon says
    expect(islandsOf([pocket, shifted])(0)).toEqual([]);
  });
});

describe('the stretches of a loop', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 20 },
    { x: 0, y: 20 },
  ];

  it('are none where the loop is the drawn line, whatever its vertices – more of them, another start, the other way round', () => {
    expect(stretchesOf([square], [square])).toEqual([]);
    const more = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 20, y: 20 },
      { x: 10, y: 20 },
      { x: 0, y: 20 },
      { x: 0, y: 10 },
    ];
    expect(stretchesOf([more], [square])).toEqual([]);
    expect(stretchesOf([[...more.slice(3), ...more.slice(0, 3)]], [square])).toEqual([]);
    expect(stretchesOf([[...more].reverse()], [square])).toEqual([]);
    expect(stretchesOf([], [square])).toEqual([]);
  });

  it('a fillet in one corner is one stretch from tangent point to tangent point, whatever vertex the loop starts at', () => {
    // the corner (20, 0) cut off by an arc of 4 about (16, 4): its vertices, from (16, 0) to (20, 4)
    const arc = Array.from({ length: 7 }, (_, k) => {
      const a = -Math.PI / 2 + (Math.PI / 2) * (k / 6);
      return { x: 16 + 4 * Math.cos(a), y: 4 + 4 * Math.sin(a) };
    });
    const loop = [{ x: 0, y: 0 }, ...arc, { x: 20, y: 20 }, { x: 0, y: 20 }];
    const tangent = [arc[0]!, arc[6]!];
    for (let start = 0; start < loop.length; start++) {
      const rotated = [...loop.slice(start), ...loop.slice(0, start)];
      const out = stretchesOf([rotated], [square]);
      expect(out).toHaveLength(1);
      expect(out[0]!.closed).toBe(false);
      const ends = [out[0]!.points[0]!, out[0]!.points[out[0]!.points.length - 1]!];
      expect(ends.some((p) => near(p, tangent[0]!) < 1e-9)).toBe(true);
      expect(ends.some((p) => near(p, tangent[1]!) < 1e-9)).toBe(true);
      expect(out[0]!.points).toHaveLength(7);
    }
  });

  it('a loop that never comes back to the line is one closed stretch', () => {
    const inner = square.map((p) => ({ x: p.x * 0.5 + 5, y: p.y * 0.5 + 5 }));
    const out = stretchesOf([inner], [square]);
    expect(out).toEqual([{ points: inner, closed: true }]);
    // drawn nothing: every loop is far from it
    expect(stretchesOf([square], [])).toEqual([{ points: square, closed: true }]);
    expect(stretchesOf([square], [[]])).toEqual([{ points: square, closed: true }]);
  });

  it('a chord across a notch whose ends are on the line is a stretch although no vertex of it is far', () => {
    // the drawn line has a notch 8 wide and 6 deep in its top edge; the loop bridges it with one segment
    const drawn = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
      { x: 19, y: 20 },
      { x: 19, y: 14 },
      { x: 11, y: 14 },
      { x: 11, y: 20 },
      { x: 0, y: 20 },
    ];
    const bridge = [drawn[0]!, drawn[1]!, drawn[2]!, drawn[3]!, drawn[6]!, drawn[7]!];
    const out = stretchesOf([bridge], [drawn]);
    expect(out).toHaveLength(1);
    expect(out[0]!.points).toEqual([drawn[3]!, drawn[6]!]);
  });

  it('loops of fewer than three points are skipped', () => {
    expect(
      stretchesOf(
        [
          [
            { x: 100, y: 100 },
            { x: 101, y: 100 },
          ],
        ],
        [square],
      ),
    ).toEqual([]);
    expect(stretchesOf([[]], [square])).toEqual([]);
  });

  it('is widened to where the line leaves the drawn one, not further: noise on the way back is not followed', () => {
    // the loop leaves the line at (10, 0) along a shallow ramp to (14, 0.4), back to the line at (18, 0). On the
    // way out it is 0.0, 0.04, 0.2, 0.4 away; on the way back 0.2, 0.04, 0.01, 0.012, 0.011, 0.0 from the line
    // – the last vertex within 0.002 ends the stretch, but the line never gets nearer than 0.01 before it –, and
    // the widening stops at the vertex where the distance stops falling (0.01), not at the end of the loop
    const drawn = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ];
    const loop = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 11, y: 0.04 },
      { x: 12, y: 0.2 },
      { x: 14, y: 0.4 },
      { x: 15, y: 0.2 },
      { x: 16, y: 0.04 },
      { x: 17, y: 0.01 },
      { x: 18, y: 0.012 },
      { x: 19, y: 0.011 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ];
    // forwards and – the loop the other way round – backwards
    const out = stretchesOf([loop], [drawn]);
    expect(out).toHaveLength(1);
    // from the vertex (10, 0) on the line to the vertex where it stopped falling: (17, 0.01)
    expect(out[0]!.points[0]).toEqual({ x: 10, y: 0 });
    expect(out[0]!.points[out[0]!.points.length - 1]).toEqual({ x: 17, y: 0.01 });
    const back = stretchesOf([[...loop].reverse()], [drawn]);
    expect(back).toHaveLength(1);
    expect(back[0]!.points[0]).toEqual({ x: 17, y: 0.01 });
    expect(back[0]!.points[back[0]!.points.length - 1]).toEqual({ x: 10, y: 0 });
  });

  it('two runs that meet are one stretch', () => {
    // two bumps with only a vertex 0.03 off the line between them: the widening of the one meets the other
    const drawn = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ];
    const loop = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 6, y: 1 },
      { x: 7, y: 0.03 },
      { x: 8, y: 1 },
      { x: 9, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ];
    const out = stretchesOf([loop], [drawn]);
    expect(out).toHaveLength(1);
    expect(out[0]!.points).toHaveLength(5);
    expect(out[0]!.points[0]).toEqual({ x: 5, y: 0 });
    expect(out[0]!.points[4]).toEqual({ x: 9, y: 0 });
  });

  it('a loop that touches the line at one vertex only is one closed stretch: both its segments there are far', () => {
    const loop = [
      { x: 0, y: 0 },
      { x: 10, y: 5 },
      { x: 10, y: 15 },
      { x: 0, y: 20 },
      { x: -10, y: 15 },
      { x: -10, y: 5 },
    ];
    expect(stretchesOf([loop], [square])).toEqual([{ points: loop, closed: true }]);
  });

  it('a loop on the line along one segment and far everywhere else is one open stretch from the end of that segment round to its start', () => {
    const loop = [
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 5, y: 12 },
      { x: 0, y: 10 },
    ];
    const out = stretchesOf([loop], [square]);
    expect(out).toHaveLength(1);
    expect(out[0]!.closed).toBe(false);
    expect(out[0]!.points).toEqual([...loop.slice(1), loop[0]]);
  });
});

describe('the distance to the drawn line, by grid', () => {
  it('is the exact distance where it is at most RESULT_ON_LINE, else Infinity', () => {
    const drawn = [rectangle(0, 0, 10, 10).points];
    const d = distanceToDrawn(drawn);
    expect(d({ x: 5, y: 0 })).toBe(0);
    expect(d({ x: 5, y: 0.03 })).toBeCloseTo(0.03, 12);
    expect(d({ x: 5, y: -0.04 })).toBeCloseTo(0.04, 12);
    expect(d({ x: 5, y: 0.0501 })).toBe(Infinity);
    expect(d({ x: 5, y: 5 })).toBe(Infinity);
    expect(d({ x: -50, y: 5 })).toBe(Infinity);
    expect(d({ x: 5, y: -50 })).toBe(Infinity);
    expect(d({ x: 500, y: 5 })).toBe(Infinity);
    expect(d({ x: 5, y: 500 })).toBe(Infinity);
    expect(RESULT_ON_LINE).toBe(0.05);
  });

  it('knows a polygon of one point, empty polygons and nothing drawn at all', () => {
    expect(distanceToDrawn([[{ x: 1, y: 1 }]])({ x: 1, y: 1.02 })).toBeCloseTo(0.02, 12);
    expect(distanceToDrawn([[], []])({ x: 1, y: 1 })).toBe(Infinity);
    expect(distanceToDrawn([])({ x: 1, y: 1 })).toBe(Infinity);
  });

  it('copes with an extent of a thousand kilometres: the grid has at most 512 cells along an axis', () => {
    const wide = [
      [
        { x: 0, y: 0 },
        { x: 1e9, y: 0 },
        { x: 1e9, y: 1e9 },
      ],
    ];
    const d = distanceToDrawn(wide);
    expect(d({ x: 5e8, y: 0.01 })).toBeCloseTo(0.01, 6);
    expect(d({ x: 5e8, y: 1 })).toBe(Infinity);
  });
});

describe('where RESULT_ON_LINE draws the line between a fill and none', () => {
  /** A regular polygon of `n` corners round the origin, circumradius 30 */
  const regular = (n: number): Contour => ({
    closed: true,
    points: Array.from({ length: n }, (_, k) => ({
      x: 30 * Math.cos((2 * Math.PI * k) / n),
      y: 30 * Math.sin((2 * Math.PI * k) / n),
    })),
  });
  /** How deep a 6 mm cutter's rounding stands in each corner of a regular n-gon: r · (1 / cos(π / n) − 1), mm */
  const depth = (n: number) => 3 * (1 / Math.cos(Math.PI / n) - 1);

  it('a hole of 12 corners is rounded 0.106 deep in each: twelve stretches', () => {
    expect(depth(12)).toBeGreaterThan(2 * RESULT_ON_LINE);
    const out = finishedStretches({ contour: regular(12), kind: 'inside', toolDiameter: 6 });
    expect(out).toHaveLength(12);
  });

  it('a fill of 0.06 mm is not shown, though it is above the line: a hole of 14 corners shows all, one of 16 none – a limit', () => {
    // 3 · (1 / cos(π / n) − 1) is 0.077 at n = 14 and 0.059 at n = 16; the arcs' vertices lie at 0.072 and 0.041 from the
    // drawn line (the deepest point of an arc is not one of them), and 0.05 is the line
    expect(depth(14)).toBeGreaterThan(depth(16));
    expect(depth(16)).toBeGreaterThan(RESULT_ON_LINE);
    expect(
      finishedStretches({ contour: regular(14), kind: 'inside', toolDiameter: 6 }),
    ).toHaveLength(14);
    expect(finishedStretches({ contour: regular(16), kind: 'inside', toolDiameter: 6 })).toEqual(
      [],
    );
  });

  it('a hole of 20 corners is rounded 0.037 deep: under the line, none', () => {
    expect(depth(20)).toBeLessThan(RESULT_ON_LINE);
    expect(finishedStretches({ contour: regular(20), kind: 'inside', toolDiameter: 6 })).toEqual(
      [],
    );
    expect(finishedStretches({ contour: regular(100), kind: 'inside', toolDiameter: 6 })).toEqual(
      [],
    );
  });
});
