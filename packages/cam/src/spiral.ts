import { distance, pointInPolygon, type Point } from './geometry';
import { measure, startNear } from './loop';

/**
 * The geometry of a pocket cleared as a spiral (`Operation.strategy: 'spiral'`): where the cutter may go, and how
 * one ring runs into the next. Pure functions of points – no moves, no depths; `toolpath.ts` walks what is planned
 * here, once per level.
 *
 * The plan is made of LAPS, the innermost ring first. Every lap is a full turn round its ring; at its end the
 * cutter leaves for the next ring (the next one out) in one of three ways, tried in this order:
 *  - a BLEND: the cutter keeps going on the ring while it drifts over to the next one – at every step the point
 *    `(1 − w)·A + w·B` of the point A on this ring and the point B on the next, w rising smoothly from 0 to 1 – and
 *    arrives at the start of the next ring; no lift, no change of direction;
 *  - a LINK: one straight line from the end of the lap to the start of the next ring;
 *  - a LIFT: up to the clearance plane, over, and down again – the next ring is entered by a ramp from the level
 *    above, as the rings of the old strategy are.
 * A blend or a link is taken only where every point of it lies in the ALLOWED REGION (`allowedRegion`): the
 * polygon of the pocket's outermost ring, the loop the cutter's centre walks at the wall (plus the finishing
 * allowance). A cutter whose centre is inside it never reaches the wall or the allowance band, and what it takes
 * there is material the rings take anyway.
 */

/** A point on the boundary counts as inside, up to this far (mm): Clipper rounds to a micrometre and its arcs are chords of 0.01 mm */
const EDGE = 0.005;
/** A segment is looked at every this far (mm) – a spike of the pocket thinner than that is found by the crossing test instead */
const SAMPLE = 0.1;
/** No two points of a blend are further apart than this (mm) */
export const BLEND_STEP = 0.5;
/** A blend is never made of more points than this: where that is not enough the rings are not continuous, and the cutter goes another way */
export const BLEND_MAX_POINTS = 4096;

/** Where a cutter's centre may be, and which straight ways between two places keep to it */
export interface Region {
  /** Whether a point lies in the polygon (a point on its boundary does, up to `EDGE`) */
  contains(p: Point): boolean;
  /** Whether the straight way from `a` to `b` stays in it: both ends, every `SAMPLE` along it, and no edge of the polygon is crossed properly */
  clear(a: Point, b: Point): boolean;
}

/** The side of the line `a`–`b` that `p` is on, times the length of the line (the cross product) */
const cross = (a: Point, b: Point, p: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Two values on opposite sides of 0, each further from it than `e` */
const opposite = (x: number, y: number, e: number) => (x > e && y < -e) || (x < -e && y > e);

/** Whether the segments `a`–`b` and `c`–`d` cross properly: each one's ends lie on both sides of the other, by more than `EDGE` */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  return (
    opposite(cross(c, d, a), cross(c, d, b), distance(c, d) * EDGE) &&
    opposite(cross(a, b, c), cross(a, b, d), distance(a, b) * EDGE)
  );
}

/** Distance from `p` to the segment `a`–`b` */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** The region inside a closed polygon, its boundary included */
export function allowedRegion(polygon: readonly Point[]): Region {
  const n = polygon.length;
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const box = {
    minX: Math.min(...xs) - EDGE,
    maxX: Math.max(...xs) + EDGE,
    minY: Math.min(...ys) - EDGE,
    maxY: Math.max(...ys) + EDGE,
  };
  const contains = (p: Point) => {
    if (p.x < box.minX || p.x > box.maxX || p.y < box.minY || p.y > box.maxY) return false;
    if (pointInPolygon(p, polygon)) return true;
    for (let i = 0; i < n; i++) {
      if (toSegment(p, polygon[i]!, polygon[(i + 1) % n]!) <= EDGE) return true;
    }
    return false;
  };
  const clear = (a: Point, b: Point) => {
    if (!contains(a) || !contains(b)) return false;
    const steps = Math.ceil(distance(a, b) / SAMPLE);
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      if (!contains({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
    }
    for (let i = 0; i < n; i++) {
      if (crosses(a, b, polygon[i]!, polygon[(i + 1) % n]!)) return false;
    }
    return true;
  };
  return { contains, clear };
}

/** 0 at 0, 1 at 1, flat at both ends: the way a blend leaves one ring and settles on the next */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The points of a blend from the end of a lap to the start of the next ring: `from(t)` is the point on this ring and
 * `to(t)` the one on the next, for t from 0 to 1; the cutter goes through `(1 − w)·from + w·to` with w = `smooth(t)`
 * and ends exactly at `arrival`. Sampled by the path the cutter really takes: no two points – nor the first of them
 * and `start` – are further apart than `BLEND_STEP`. `start` itself is not in the list. Null where `BLEND_MAX_POINTS`
 * are not enough (a ring that jumps, a point that is no number): the caller takes a link or a lift, and nothing
 * here can run for ever.
 */
export function blendPoints(
  start: Point,
  from: (t: number) => Point,
  to: (t: number) => Point,
  arrival: Point,
): Point[] | null {
  for (let n = 4; n <= BLEND_MAX_POINTS; n *= 2) {
    const points = Array.from({ length: n }, (_, k) => {
      const t = (k + 1) / n;
      const a = from(t);
      const b = to(t);
      const w = smooth(t);
      return { x: (1 - w) * a.x + w * b.x, y: (1 - w) * a.y + w * b.y };
    });
    points[n - 1] = arrival;
    const longest = points.reduce(
      (m, p, k) => Math.max(m, distance(k === 0 ? start : points[k - 1]!, p)),
      0,
    );
    if (longest <= BLEND_STEP) return points;
  }
  return null;
}

/** How a lap goes over into the next ring (see the top of the file) */
export type Hop = { kind: 'blend'; points: Point[] } | { kind: 'link' } | { kind: 'lift' };

/** One turn round a ring, and how the cutter goes on from it */
export interface Lap {
  /** The ring as the cutter walks it, the lap starting at its first vertex */
  loop: Point[];
  /** Entered by a ramp along the ring from the level above (after a lift; the first ring may be entered so) – else the cutter is at the level already */
  ramps: boolean;
  /** Absent for the outermost ring: the level ends there */
  hop?: Hop;
}

export interface SpiralInput {
  /** The rings as the cutter walks them (direction applied), the outermost first and the innermost last */
  rings: readonly (readonly Point[])[];
  /** The innermost ring starting where the cutter enters it */
  first: Point[];
  /** Whether the innermost ring is entered by a ramp along it */
  firstRamps: boolean;
  /** How far a ramp goes along a ring of this perimeter, mm (the walk of that ring is that and the perimeter long) */
  ramp: (perimeter: number) => number;
  /** The distance between two rings, mm */
  gap: number;
  region: Region;
}

/**
 * Plans the laps of one level, the innermost ring first. Each ring is walked in full (after its ramp, if it has one)
 * and then left over a stretch of `Lw = min(perimeter / 4, 4 × gap)` along the ring itself: the blend starts at the
 * end of the lap and ends at the vertex of the next ring that is nearest to where the cutter would be by then, so that
 * the two rings run side by side from there. Every ring is therefore cut all the way round before the cutter leaves it
 * – the innermost ring's inner side is no one's else.
 */
export function planLaps({ rings, first, firstRamps, ramp, gap, region }: SpiralInput): Lap[] {
  const laps: Lap[] = [];
  let loop = first;
  let ramps = firstRamps;
  for (let j = rings.length - 1; j > 0; j--) {
    const here = measure(loop);
    const P = here.length;
    const end = (ramps ? ramp(P) : 0) + P;
    const outer = rings[j - 1]!;
    const lw = Math.min(P / 4, 4 * gap);
    const at = here.pointAt(end % P);
    const arrive = startNear([...outer], here.pointAt((end + lw) % P));
    const next = measure(arrive);
    const points = blendPoints(
      at,
      (t) => here.pointAt((end + t * lw) % P),
      (t) => next.pointAt(next.length - ((1 - t) * lw * next.length) / P),
      arrive[0]!,
    );
    const lap: Lap = { loop, ramps };
    laps.push(lap);
    if (points && points.every((p, k) => region.clear(k === 0 ? at : points[k - 1]!, p))) {
      lap.hop = { kind: 'blend', points };
      loop = arrive;
      ramps = false;
    } else {
      const there = startNear([...outer], at);
      loop = there;
      lap.hop = region.clear(at, there[0]!) ? { kind: 'link' } : { kind: 'lift' };
      ramps = lap.hop.kind === 'lift';
    }
  }
  laps.push({ loop, ramps });
  return laps;
}
