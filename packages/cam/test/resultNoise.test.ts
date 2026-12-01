import { describe, expect, it, vi } from 'vitest';
import {
  RESULT_ON_LINE,
  circle,
  distanceToPath,
  ellipse,
  finishedLoops,
  finishedPart,
  gear,
  rectangle,
  stretchesOf,
  type Contour,
  type Point,
  type Relief,
} from '../src';
import { distanceToDrawn } from '../src/result';
import { seeded } from './support';
import { areaOf, hull, inLoops, poly, radialPolygon, strayOf, toLoops } from './resultSupport';

// The sweeps and heightmap runs take seconds on a busy machine: the 5 s of the default is for a unit test.
vi.setConfig({ testTimeout: 60_000 });

/**
 * The noise of the offsets against RESULT_ON_LINE, the properties the finished part must have whatever the shape
 * (on seeded random polygons), and the grid that tells the distance to the drawn line against a brute-force
 * search. The numbers in the comments were measured on these very sets.
 */
const SEED = 20240611;

describe('the noise floor: where the finished line is no further from the drawn one than the offsets blur it', () => {
  it('a convex outline cut outside comes back as itself: the closing of 150 random convex polygons strays at most 0.025 mm', () => {
    // (the closing of a convex shape is the shape: whatever distance it has from it is Clipper's – measured on
    // these 150 × 6: 0.0229, on 400 polygons × 11 radii from 0.05 to 40 mm: 0.0228, both on the band-based code)
    const rand = seeded(SEED);
    let worst = 0;
    let stretches = 0;
    for (let i = 0; i < 150; i++) {
      const n = 3 + Math.floor(rand() * 30);
      const scale = 5 + rand() * 40;
      const points = Array.from({ length: n * 3 }, () => {
        const a = rand() * 2 * Math.PI;
        const radius = scale * (0.4 + 0.6 * Math.sqrt(rand()));
        return { x: radius * Math.cos(a), y: radius * Math.sin(a) * (0.3 + 0.7 * rand()) };
      });
      const contour: Contour = { closed: true, points: hull(points) };
      if (contour.points.length < 3) continue;
      for (const r of [0.05, 0.25, 1, 3, 10, 20]) {
        const part = finishedPart({ contour, kind: 'outside', toolDiameter: 2 * r });
        worst = Math.max(worst, strayOf(part.loops, contour.points));
        stretches += part.stretches.length;
      }
    }
    expect(worst).toBeLessThan(0.03);
    expect(worst).toBeLessThan(RESULT_ON_LINE);
    expect(stretches).toBe(0);
  });

  it('a corner swept over radii 0.05 … 20 and apex angles 4° … 150°: no stretch', () => {
    for (const r of [0.05, 0.25, 0.5, 1, 1.5, 3, 5, 10, 20]) {
      for (const apex of [4, 10, 20, 30, 45, 60, 90, 120, 150]) {
        const a = (apex * Math.PI) / 180;
        const triangle = poly([0, 0], [50, 0], [50 * Math.cos(a), 50 * Math.sin(a)]);
        const part = finishedPart({ contour: triangle, kind: 'outside', toolDiameter: 2 * r });
        expect(part.stretches, `apex ${apex}° r ${r}`).toEqual([]);
        // a sharp corner comes back shortened along its axis by up to the tolerance over sin(half the angle) –
        // but never further from the two lines than 0.02 (measured 0.0165 over this sweep)
        expect(strayOf(part.loops, triangle.points)).toBeLessThan(0.02);
      }
    }
  });

  it('curves, polygonised: a circle, an ellipse, a rounded rectangle give no stretch outside, whatever the radius', () => {
    const shapes: Contour[] = [
      circle(0, 0, 60),
      circle(0, 0, 8),
      ellipse(0, 0, 20, 8),
      ellipse(0, 0, 50, 5),
      ellipse(0, 0, 10, 7),
      rectangle(0, 0, 40, 30, 5),
      rectangle(0, 0, 40, 30),
    ];
    for (const contour of shapes) {
      for (const r of [0.05, 0.5, 1.5, 3, 5, 10, 15, 20, 40]) {
        const part = finishedPart({ contour, kind: 'outside', toolDiameter: 2 * r });
        expect(part.stretches).toEqual([]);
      }
    }
  });

  it('a polygonised circle cut inside with a cutter up to 0.999 of its radius strays at most 0.04 and gives no stretch', () => {
    // measured 0.0307 at R 50 and a cutter of 0.97 R (a cutter nearly as large as the hole: the opening is built from
    // arcs round a tiny polygon)
    let worst = 0;
    for (const radius of [1, 3, 5, 10, 20, 50]) {
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.8, 0.9, 0.95, 0.97, 0.99, 0.999]) {
        const contour = circle(0, 0, 2 * radius);
        const part = finishedPart({ contour, kind: 'inside', toolDiameter: 2 * radius * f });
        worst = Math.max(worst, strayOf(part.loops, contour.points));
        expect(part.stretches, `R ${radius} f ${f}`).toEqual([]);
      }
    }
    expect(worst).toBeLessThan(0.04);
  });

  it('what is real is not noise: an ellipse whose tip is sharper than the cutter is rounded 0.32 mm deep, and says so', () => {
    // The ellipse 20 × 14 has at its tip a radius of curvature 7² / 10 = 4.9; a cutter of radius 6 cannot follow
    // it and touches the ellipse at two places x0, ±y0 beside the tip, its centre c on the axis where the normal
    // meets it: c = x0 (1 − 49 / 100) and 49 · √((x0 / 100)² + (y0 / 49)²) = 6, which gives x0² = 13 / 0.2499 =
    // 52.02, x0 = 7.212, c = 3.678 – and the opening's tip is c + 6 = 9.678, not 10
    const part = finishedPart({ contour: ellipse(0, 0, 10, 7), kind: 'inside', toolDiameter: 12 });
    expect(part.stretches).toHaveLength(2);
    expect(Math.abs(Math.max(...part.loops.flat().map((p) => p.x)) - 9.678)).toBeLessThan(0.02);
    expect(Math.abs(Math.min(...part.loops.flat().map((p) => p.x)) + 9.678)).toBeLessThan(0.02);
  });
});

describe('properties of the finished part, on random polygons', () => {
  const polygons = (count: number, seed = SEED) => {
    const rand = seeded(seed);
    return Array.from({ length: count }, () =>
      radialPolygon(rand, 5 + Math.floor(rand() * 26), 6 + rand() * 6, 12 + rand() * 18),
    );
  };
  const RADII = [0.5, 1, 2, 4];

  it('the closing contains the polygon and the opening lies in it (to 0.03 mm; a sharp tip is shortened by up to 0.01 / sin half its angle)', () => {
    for (const contour of polygons(60)) {
      for (const r of RADII) {
        const closed = finishedLoops({ contour, kind: 'outside', toolDiameter: 2 * r });
        // edge middles are clear of the tips: inside the closing, or on its line
        contour.points.forEach((a, i) => {
          const b = contour.points[(i + 1) % contour.points.length]!;
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          expect(inLoops(mid, closed) || toLoops(mid, closed) < 0.03).toBe(true);
        });
        for (const p of contour.points) {
          expect(inLoops(p, closed) || toLoops(p, closed) < 0.15).toBe(true);
        }
        const opened = finishedLoops({ contour, kind: 'inside', toolDiameter: 2 * r });
        for (const p of opened.flat()) {
          expect(inLoops(p, [contour.points]) || toLoops(p, [contour.points]) < 0.03).toBe(true);
        }
      }
    }
  });

  it('is monotone in the radius: a larger cutter fills more outside and leaves less inside (to 0.1 mm²)', () => {
    for (const contour of polygons(60)) {
      const closing = RADII.map((r) =>
        areaOf(finishedLoops({ contour, kind: 'outside', toolDiameter: 2 * r })),
      );
      const opening = RADII.map((r) =>
        areaOf(finishedLoops({ contour, kind: 'inside', toolDiameter: 2 * r })),
      );
      for (let k = 1; k < RADII.length; k++) {
        expect(closing[k]!).toBeGreaterThanOrEqual(closing[k - 1]! - 0.1);
        expect(opening[k]!).toBeLessThanOrEqual(opening[k - 1]! + 0.1);
      }
      expect(closing[0]!).toBeGreaterThanOrEqual(areaOf([contour.points]) - 0.1);
      expect(opening[0]!).toBeLessThanOrEqual(areaOf([contour.points]) + 0.1);
    }
  });

  it('closing a closed part with a smaller cutter changes it by less than 3 %', () => {
    // (exact in theory; the offsets of a polygon with a pinch of no width – where a cap meets a wall – make the
    // second closing fill a sliver here and there. Measured at most 1.9 %.)
    for (const contour of polygons(60)) {
      for (const r of [1, 2, 4]) {
        const once = finishedLoops({ contour, kind: 'outside', toolDiameter: 2 * r });
        if (once.length !== 1) continue;
        const twice = finishedLoops({
          contour: { closed: true, points: once[0]! },
          kind: 'outside',
          toolDiameter: r,
        });
        expect(Math.abs(areaOf(twice) - areaOf(once)) / areaOf(once)).toBeLessThan(0.03);
      }
    }
  });

  it('turning or mirroring the polygon turns or mirrors the result (to 0.04 mm; not for a T-bone at equal edges)', () => {
    const rand = seeded(SEED + 1);
    for (const contour of polygons(40)) {
      for (const kind of ['outside', 'inside'] as const) {
        for (const relief of [undefined, 'dogbone'] as (Relief | undefined)[]) {
          const r = RADII[Math.floor(rand() * RADII.length)]!;
          const out = finishedLoops({ contour, kind, toolDiameter: 2 * r, relief });
          const mirror = (p: Point) => ({ x: 100 - p.x, y: p.y });
          const a = rand() * 2 * Math.PI;
          const turn = (p: Point) => ({
            x: p.x * Math.cos(a) - p.y * Math.sin(a),
            y: p.x * Math.sin(a) + p.y * Math.cos(a),
          });
          for (const [map, name] of [
            [mirror, 'mirrored'],
            [turn, 'turned'],
          ] as const) {
            const moved = finishedLoops({
              contour: { closed: true, points: contour.points.map(map) },
              kind,
              toolDiameter: 2 * r,
              relief,
            });
            const expected = out.map((loop) => loop.map(map));
            expect(
              Math.abs(areaOf(moved) - areaOf(out)) / Math.max(1, areaOf(out)),
              name,
            ).toBeLessThan(0.002);
            for (const p of moved.flat()) expect(toLoops(p, expected), name).toBeLessThan(0.04);
            for (const p of expected.flat()) expect(toLoops(p, moved), name).toBeLessThan(0.04);
          }
        }
      }
    }
  });

  it('a T-bone at the corners of a square is not mirror-equivariant: of two equal edges the one that follows is the long one', () => {
    // pinned, not wished: the tie is broken after the contour is made counter-clockwise, and a mirror turns the
    // order round – so a part cut from the back has its result made from the flipped contour, never mirrored from the front
    const mirrorOf = (c: Contour): Contour => ({
      closed: true,
      points: c.points.map((p) => ({ x: 60 - p.x, y: p.y })),
    });
    const gap = (c: Contour, relief: Relief) => {
      const front = finishedLoops({ contour: c, kind: 'inside', toolDiameter: 6, relief });
      const back = finishedLoops({ contour: mirrorOf(c), kind: 'inside', toolDiameter: 6, relief });
      const mirrored = front.map((l) => l.map((p) => ({ x: 60 - p.x, y: p.y })));
      return Math.max(...back.flat().map((p) => toLoops(p, mirrored)));
    };
    expect(gap(rectangle(0, 0, 20, 20), 'tbone')).toBeGreaterThan(2.9);
    expect(gap(rectangle(0, 0, 20, 20), 'dogbone')).toBeLessThan(0.02);
    expect(gap(rectangle(0, 0, 40, 20), 'tbone')).toBeLessThan(0.02);
    expect(gap(rectangle(0, 0, 20, 40), 'tbone')).toBeLessThan(0.02);
  });
});

describe('the stretches say every place where the finished line leaves the drawn one', () => {
  it('every segment of a finished loop whose middle or end is further than RESULT_ON_LINE from the drawn line is on a stretch', () => {
    const rand = seeded(SEED + 2);
    const subjects: { contour: Contour; kind: 'outside' | 'inside'; d: number }[] = [
      { contour: gear(0, 0, 12, 20, 15), kind: 'outside', d: 6 },
      { contour: gear(0, 0, 12, 20, 15), kind: 'outside', d: 3 },
      { contour: gear(0, 0, 16, 20, 17), kind: 'inside', d: 2 },
      ...Array.from({ length: 30 }, () => ({
        contour: radialPolygon(rand, 5 + Math.floor(rand() * 26), 6 + rand() * 6, 12 + rand() * 18),
        kind: (rand() < 0.5 ? 'outside' : 'inside') as 'outside' | 'inside',
        d: [1, 2, 4, 8][Math.floor(rand() * 4)]!,
      })),
    ];
    let far = 0;
    for (const { contour, kind, d } of subjects) {
      const { loops, stretches } = finishedPart({ contour, kind, toolDiameter: d });
      const onStretch = (a: Point, b: Point) =>
        stretches.some(
          (s) => s.closed || s.points.some((p, k) => k > 0 && s.points[k - 1] === a && p === b),
        );
      for (const loop of loops) {
        loop.forEach((a, i) => {
          const b = loop[(i + 1) % loop.length]!;
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const stray = Math.max(
            distanceToPath(a, contour.points, true),
            distanceToPath(b, contour.points, true),
            distanceToPath(mid, contour.points, true),
          );
          if (stray > RESULT_ON_LINE) {
            far++;
            expect(onStretch(a, b)).toBe(true);
          }
        });
      }
      // and a stretch is only where the loop is: its points are the loop's own points
      for (const s of stretches) {
        for (const p of s.points) expect(loops.some((l) => l.includes(p))).toBe(true);
      }
    }
    expect(far).toBeGreaterThan(500);
  });

  it('a stretch begins and ends on the drawn line (to its noise) wherever the loop is not all of it', () => {
    const contour = gear(0, 0, 12, 20, 15);
    for (const d of [3, 6]) {
      const part = finishedPart({ contour, kind: 'outside', toolDiameter: d });
      expect(part.stretches.length).toBeGreaterThan(0);
      for (const s of part.stretches.filter((x) => !x.closed)) {
        for (const end of [s.points[0]!, s.points[s.points.length - 1]!]) {
          expect(distanceToPath(end, contour.points, true)).toBeLessThan(0.02);
        }
      }
    }
  });
});

describe('the grid that tells the distance to the drawn line', () => {
  it('is the brute-force distance wherever that is at most RESULT_ON_LINE, else Infinity – random polygons and points', () => {
    const rand = seeded(SEED + 3);
    for (let round = 0; round < 40; round++) {
      const drawn = Array.from(
        { length: 1 + Math.floor(rand() * 3) },
        () =>
          radialPolygon(
            rand,
            3 + Math.floor(rand() * 60),
            2,
            5 + rand() * 40,
            rand() * 20,
            rand() * 20,
          ).points,
      );
      const find = distanceToDrawn(drawn);
      const all = drawn.flat();
      for (let k = 0; k < 400; k++) {
        // half the points are put within a few hundredths of a drawn edge, half anywhere in and about the drawing
        const poly = drawn[Math.floor(rand() * drawn.length)]!;
        const i = Math.floor(rand() * poly.length);
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        const t = rand();
        const p =
          k % 2 === 0
            ? {
                x: a.x + (b.x - a.x) * t + (rand() - 0.5) * 0.12,
                y: a.y + (b.y - a.y) * t + (rand() - 0.5) * 0.12,
              }
            : {
                x: Math.min(...all.map((q) => q.x)) - 5 + rand() * 80,
                y: Math.min(...all.map((q) => q.y)) - 5 + rand() * 80,
              };
        const exact = Math.min(...drawn.map((q) => distanceToPath(p, q, true)));
        const got = find(p);
        if (exact <= RESULT_ON_LINE) expect(got).toBeCloseTo(exact, 12);
        else expect(got).toBe(Infinity);
      }
    }
  });
});

describe('the grid, where its cells are small', () => {
  it('a drawing of 3 000 points in a few millimetres has cells of 0.1 mm: points 0.06 mm from an edge are found in every cell they can lie in', () => {
    // the cells are no larger than the distance asked for was four times: a segment must be put into the cells
    // that lie within RESULT_ON_LINE of it, not only into those it passes through
    const rand = seeded(SEED + 4);
    const drawn = Array.from({ length: 3000 }, (_, k) => ({
      x: 5 * Math.cos((2 * Math.PI * k) / 3000) * (1 + 0.1 * Math.sin(k / 40)),
      y: 5 * Math.sin((2 * Math.PI * k) / 3000) * (1 + 0.1 * Math.sin(k / 40)),
    }));
    const find = distanceToDrawn([drawn]);
    let near = 0;
    for (let k = 0; k < 4000; k++) {
      const i = Math.floor(rand() * drawn.length);
      const a = drawn[i]!;
      const b = drawn[(i + 1) % drawn.length]!;
      const t = rand();
      const p = {
        x: a.x + (b.x - a.x) * t + (rand() - 0.5) * 0.12,
        y: a.y + (b.y - a.y) * t + (rand() - 0.5) * 0.12,
      };
      const exact = distanceToPath(p, drawn, true);
      if (exact <= RESULT_ON_LINE) {
        near++;
        expect(find(p)).toBeCloseTo(exact, 12);
      } else {
        expect(find(p)).toBe(Infinity);
      }
    }
    expect(near).toBeGreaterThan(1500);
  });
});

describe('a long loop is no square of its points', () => {
  it('stretchesOf handles 5 000 points in a drawing as long as it is wide: the segments it looks at are a sliver of the square', () => {
    const drawn = Array.from({ length: 5000 }, (_, k) => ({
      x: 100 * Math.cos((2 * Math.PI * k) / 5000),
      y: 100 * Math.sin((2 * Math.PI * k) / 5000),
    }));
    const loop = drawn.map((p) => ({ x: p.x * 0.99, y: p.y * 0.99 }));
    // counted, not timed (6.9 ms measured on a quiet machine, 1.8 s on a busy one): `test/resultBound.test.ts` holds the
    // grid to its few segments a point – here only the answer
    const out = stretchesOf([loop], [drawn]);
    // the loop is 1 mm inside the drawn circle all the way round: one closed stretch
    expect(out).toHaveLength(1);
    expect(out[0]!.closed).toBe(true);
  });
});
