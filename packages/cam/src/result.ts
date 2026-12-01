import {
  bounds,
  distance,
  distanceToSegment,
  pointInPolygon,
  signedArea,
  type Bounds,
  type Contour,
  type Point,
} from './geometry';
import { offsetPolygons, region, strokeLine, subtractPolygons, unitePolygons } from './offset';
import { reliefCorners, type Relief, type ReliefCorner } from './relief';
import type { OperationKind } from './toolpath';

/**
 * What a cut leaves – the finished part – and the geometry `toolpaths` builds its loops from. The two are one
 * definition on purpose: `cut()` in `toolpath.ts` and `finishedLoops` below call the same helpers (`sideLoops`,
 * `pocketWall`, `islandsIn`, `spursOn`), so the line drawn as "what the program leaves" cannot disagree with the
 * loops the cutter walks.
 */

/** Counter-clockwise as it is (a copy), a clockwise polygon reversed */
export const ccw = (p: readonly Point[]): Point[] =>
  signedArea(p) >= 0 ? [...p] : [...p].reverse();

function centroid(points: readonly Point[]): Point {
  const sum = points.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/** What deciding "inside" needs of a contour, worked out once: drawings have thousands of them. */
export interface Shape {
  contour: Contour;
  area: number;
  /** Its middle: where it is taken to lie */
  centre: Point;
  box: Bounds;
}

export function shapeOf(contour: Contour): Shape {
  return {
    contour,
    area: Math.abs(signedArea(contour.points)),
    centre: contour.circle
      ? { x: contour.circle.cx, y: contour.circle.cy }
      : centroid(contour.points),
    box: bounds(contour.points),
  };
}

/** A smaller contour whose centre lies in a closed outline: an island of a pocket, something inside a part. */
export function isInside(inner: Shape, outer: Shape): boolean {
  const p = inner.centre;
  const b = outer.box;
  if (inner.area >= outer.area || p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) {
    return false;
  }
  return pointInPolygon(p, outer.contour.points);
}

/**
 * The islands of the pocket `index` of `shapes`: every other closed contour that lies in it (`isInside`:
 * smaller, its middle in the outline) – whatever the operation on it is: a hole or an engraving in a pocket is an
 * island too, the cutter goes round it. `shapes` are the contours of the one `toolpaths` call. An index that
 * is no place or names an open contour has none.
 */
export function islandsIn(shapes: readonly Shape[], index: number): Point[][] {
  const outer = shapes[index];
  if (!outer?.contour.closed) return [];
  return shapes
    .filter((o, j) => j !== index && o.contour.closed && isInside(o, outer))
    .map((o) => o.contour.points);
}

/**
 * The islands of a pocket, for every contour of a drawing: `islandsOf(contours)(i)` is what the pocket on
 * `contours[i]` has as islands in the program `toolpaths(contours, …)` makes. The shapes are worked out once, so
 * asking for many pockets costs one pass over the drawing each, not one over its points.
 */
export const islandsOf = (contours: readonly Contour[]): ((index: number) => Point[][]) => {
  const shapes = contours.map(shapeOf);
  return (index) => islandsIn(shapes, index);
};

/**
 * The loops the tool CENTRE walks for an outside or inside cut `offset` mm from the line: the outline
 * (counter-clockwise) offset away from the part or into it. With the cutter's radius that is the finished cut,
 * with the radius and the finishing allowance the roughing. Empty where the offset vanishes.
 */
export const sideLoops = (outline: Point[], kind: 'outside' | 'inside', offset: number) =>
  offsetPolygons([outline], (kind === 'outside' ? 1 : -1) * offset);

/**
 * The loops of a pocket's wall `inset` mm inside the line with the islands left standing (the outline
 * counter-clockwise, the islands clockwise, as `region` makes them). With the cutter's radius that is the
 * finishing pass; empty where the tool does not fit.
 */
export const pocketWall = (outline: readonly Point[], islands: Point[][], inset: number) =>
  offsetPolygons(region(outline, islands), -inset);

/** The loop vertices where the cutter leaves for a corner, with where it goes. */
export function spursOn(
  loop: readonly Point[],
  corners: readonly ReliefCorner[],
): Map<Point, Point> {
  const spurs = new Map<Point, Point>();
  for (const c of corners) {
    // The offset keeps such a corner sharp, a few micrometres from where it belongs.
    const vertex = loop.find((p) => distance(p, c.turn) < 0.02);
    if (vertex) spurs.set(vertex, c.reach);
  }
  return spurs;
}

/**
 * How far from the drawn line a vertex or the middle of a segment of the finished part may lie and still count as ON
 * it, mm. The loops come out of Clipper's offsets – an arc tolerance of 0.01 mm at every round join, a nub of up to
 * the same size at a join on the inner side, and a rounding to a micrometre – and where nothing is really cut they
 * stray from the line by those. **Measured on this code** (`test/resultNoise.test.ts`): a convex outline cut outside,
 * which comes back as itself, strays 0.0228 mm at most (4 400 random convex polygons × 11 radii from 0.05 to 40 mm), a
 * corner sweep 0.0165, polygonised curves cut outside 0.0222, and a polygonised circle cut inside with a cutter up to
 * 0.999 of its radius 0.0307. So 0.05 – five times the arc tolerance – is clear of all of it.
 *
 * **The price: a real fill is shown only from about 0.06 mm of depth.** The arcs are polylines whose vertices are not
 * at the deepest point: a hole of 16 corners, rounded 0.059 deep in each, shows none, one of 14 corners (0.077) shows
 * all (`test/result.test.ts`).
 */
export const RESULT_ON_LINE = 0.05;

/** The vertex of a stretch's end counts as the tangent point – the stretch is not widened further – within this of the line, mm (Clipper rounds to a micrometre) */
const TANGENT = 0.002;

/**
 * The most points (the contour's and its islands') `finishedLoops` takes: above it the answer is nothing, so that a
 * drawing of a hundred thousand points is not worked out again on every edit. **The cap counts points, not work.**
 * Measured (node, one machine, compute only – a tablet is slower): outlines with short edges – a polygonised circle,
 * a traced bitmap – 60 points 1 ms, 1 000 points 31 ms, 2 000 points 70 ms, 5 000 points 0.24 to 0.4 s. **The worst case is a
 * spiky outline**, and one call cannot be cut short: a star of 5 000 points with 2 500 thin spikes took `finishedPart` 3.4 s
 * with a cutter of 3 mm and 6.1 s with 8 mm (outside; inside the same within 0.5 s), of which the offset of the loops – the one
 * `toolpaths` makes too – is 2.8 s and 5.7 s: the result costs the program's offset and a little more (0.3 to 0.6 s), and the
 * whole program for that outline takes 7.1 s and 12.4 s – so the line is never the slow part of such an edit. `TableView` keeps
 * it out of the render of the edit (`RESULT_INLINE_POINTS` in `lib/camResult.ts`), but the main thread is as blocked in the
 * timer that makes it as in the render. What the cutter's size adds on top is bounded by `RESULT_MAX_WORK` and
 * `RESULT_MAX_WALKED` below.
 */
export const RESULT_MAX_POINTS = 5000;

/**
 * The farthest from the origin a point may lie, mm: beyond it the answer is nothing. Clipper holds the coordinates as
 * integers of a micrometre and reports one beyond its range (about 4.5e12 mm) with a blocking `alert()` in a browser,
 * and nothing on a table is anywhere near it (the view stops at `MAX_VIEW_SPAN`, 1e6 mm). The answer stays clear of the
 * range by three orders of magnitude, so the arcs of an offset never reach it either.
 */
export const RESULT_MAX_COORDINATE = 1e9;

/**
 * The most points the loops the cutter walks may have together – above it the answer is nothing. They are the contour's
 * points and the arcs the offset puts into every convex turn, and the bands along them (`strokeLine`) cost in proportion:
 * measured (node, one machine) 5 000-point circles walk 4 800 to 6 200 points and their bands take 0.23 s with a cutter of
 * 3 mm and 0.9 s with one of 100 mm. The cap leaves room for that and for a doubling (not measured beyond it: the
 * answer for more is nothing).
 */
export const RESULT_MAX_WALKED = 10_000;

/**
 * The most `tightWork` the loops the cutter walks may have – above it the answer is nothing. The band along a loop is
 * made by Clipper's offset of the loop as a line; where the loop curves more sharply than the band is wide, the edges of
 * the band's inner side all cross each other – at one point where the loop is a circle as wide as the cutter – and the
 * cost grows far faster than the number of points of such a stretch. Measured (node, one machine, the bands along the
 * loops – the part of `finishedLoops` that the program does not make too – in ms): a polygonised circle of 100 mm
 * radius cut inside with a cutter of 100 mm, so that the loop is a circle as wide as the cutter, 300 points (work 90 000)
 * 82, 450 (202 500) 292, 600 (360 000) 1 612, 800 (640 000) 3 881, 995 (990 025) 11 648, 5 000 more than 25 000; a
 * 50 mm square cut outside with a cutter of 100 mm 47 (8 972), 500 mm 101 (126 736), 2 000 mm 319 (501 264), 6 000 mm
 * 1 546, 10 000 mm 11 496 – the tool list takes any diameter above 0. Everything that gears, wavy outlines and polygonised
 * circles of up to 5 000 points gave with cutters from 3 to 100 mm stayed under 71 000 and took at most 0.9 s, most of it
 * the linear part (the cost of the points, `RESULT_MAX_WALKED`). So the worst that is let through is a loop of about 450
 * points that is a circle as wide as the cutter: 0.3 s.
 */
export const RESULT_MAX_WORK = 200_000;

/** A vertex counts as part of a sharp turn where the loop's radius of curvature round it is under this many cutter radii */
const TIGHT = 1.5;

/**
 * What the band along the loops costs, as a count of work – a pure number worked out from the loops alone, before
 * Clipper is asked. At every vertex the loop's radius of curvature is read over the stretch of one cutter radius to
 * each side (its length over the angle it turns by there – the corner of a polygon that stands for a curve is a few
 * micrometres of rounding off a straight line, which only the sum over a stretch averages out); a vertex is TIGHT
 * where that is under `TIGHT` radii. Every tight vertex then counts the tight vertices within half a turn of the cutter
 * (π radii) along the loop to either side – those are the edges of the band's inner side that it can cross. A circle of
 * a thousand points as wide as the cutter: every vertex counts the thousand – a million; a rectangle's four rounded corners,
 * a gear's tooth roots, the shapes of a drawing: the few points of an arc each, a few thousand in all. A loop that turns by
 * less than a radian over a cutter's width – the long outlines of a traced bitmap, a circle much wider than the cutter –
 * has none.
 */
export function tightWork(loops: readonly (readonly Point[])[], radius: number): number {
  let work = 0;
  for (const loop of loops) {
    const n = loop.length;
    if (n < 3) continue;
    // Round the loop three times over, so that a window never has to wrap: where each vertex lies along it, and the
    // angle it turns by (counter-clockwise +)
    const along = new Float64Array(3 * n);
    const turned = new Float64Array(3 * n + 1);
    for (let k = 1; k < 3 * n; k++) {
      const a = loop[(k - 1) % n]!;
      const b = loop[k % n]!;
      along[k] = along[k - 1]! + Math.hypot(b.x - a.x, b.y - a.y);
    }
    for (let k = 0; k < 3 * n; k++) {
      const before = loop[(k + n - 1) % n]!;
      const here = loop[k % n]!;
      const after = loop[(k + 1) % n]!;
      const ax = here.x - before.x;
      const ay = here.y - before.y;
      const bx = after.x - here.x;
      const by = after.y - here.y;
      turned[k + 1] = turned[k]! + Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    }
    // The window of vertex `i` of the middle copy, as the first and last vertex in it: those within `reach` along the
    // loop, but never more than the loop's own n vertices (a loop shorter than the window is the whole of it, once):
    // `back` vertices to the one side, `ahead` to the other
    const back = Math.floor((n - 1) / 2);
    const ahead = Math.floor(n / 2);
    const windows = (reach: number): { lo: number[]; hi: number[] } => {
      const lo: number[] = [];
      const hi: number[] = [];
      let first = 0;
      let last = n;
      for (let i = n; i < 2 * n; i++) {
        while (along[i]! - along[first]! > reach || i - first > back) first++;
        last = Math.max(last, i);
        while (last + 1 < 3 * n && along[last + 1]! - along[i]! <= reach && last + 1 - i <= ahead) {
          last++;
        }
        lo.push(first);
        hi.push(last);
      }
      return { lo, hi };
    };
    const near = windows(radius);
    const tight = near.lo.map((first, i) => {
      const last = near.hi[i]!;
      const net = Math.abs(turned[last + 1]! - turned[first]!);
      return net > 0 && net * TIGHT * radius >= along[last]! - along[first]!;
    });
    // how many tight vertices lie up to the vertex k of the middle copy, counting from its first
    const upTo = [0];
    for (let k = 0; k < 3 * n; k++) upTo.push(upTo[k]! + (tight[k % n] ? 1 : 0));
    const far = windows(Math.PI * radius);
    for (let i = 0; i < n; i++) {
      if (tight[i]) work += upTo[far.hi[i]! + 1]! - upTo[far.lo[i]!]!;
    }
  }
  return work;
}

/** What the finished part of one operation is made from: everything that its loops depend on, and nothing else */
export interface FinishInput {
  /** The contour as the program cuts it (laid as it lies on the table: a part cut from the back is mirrored) */
  contour: Contour;
  /** Only `outside`, `inside` and `pocket` leave a line; every other kind gives nothing */
  kind: OperationKind;
  /** The cutter's diameter, mm: a flat cylinder – the library models every cutter as one */
  toolDiameter: number;
  /**
   * The islands of a POCKET, as the program has them (`islandsOf`): the points of every other closed contour that
   * lies in it. Ignored for every other kind – an inside cut works on its own outline alone.
   */
  islands?: readonly (readonly Point[])[];
  /** The corner relief of the operation, as the program is made with it */
  relief?: Relief;
}

/** A point Clipper can take: a number (not NaN, not infinite) within `RESULT_MAX_COORDINATE` of the origin */
const inRange = (p: Point) =>
  Math.abs(p.x) <= RESULT_MAX_COORDINATE && Math.abs(p.y) <= RESULT_MAX_COORDINATE;

/** The kinds of operation that leave a line of their own: the others cut no edge that differs from the drawn one */
type FinishKind = 'outside' | 'inside' | 'pocket';

/**
 * A key for the parts of `FinishInput` that are numbers and words: the same key and the same `contour` points
 * (and, for a pocket, the same islands) give the same loops – the loops depend on those and on nothing else
 * (not on the climb direction, the depth, the tabs, the allowance, where the tool comes from, or `circle`). Null where
 * the kind, the contour's being closed or the diameter leave nothing, whatever the points are (so a cache need
 * not look at them); a key is no promise of loops – a contour that is too large, too small or has too many
 * points gives none too.
 */
export function finishKey(
  input: Pick<FinishInput, 'kind' | 'toolDiameter' | 'relief'> & { contour: { closed: boolean } },
): string | null {
  const { kind, toolDiameter, relief } = input;
  const leaves = kind === 'outside' || kind === 'inside' || kind === 'pocket';
  if (!leaves || !input.contour.closed || !Number.isFinite(toolDiameter) || toolDiameter <= 0) {
    return null;
  }
  return `${kind}|${toolDiameter}|${relief ?? ''}`;
}

/**
 * What the cutter leaves of a closed contour – the loops of the finished part – made from the very loops the
 * toolpath walks (`sideLoops`, `pocketWall`, the corners `spursOn` goes into), so what is drawn as the result and
 * what `toolpaths` cuts cannot disagree:
 *
 * - `outside`: the part stays inside the loop the cutter walks, less the band the cutter sweeps – the outline CLOSED
 *   by the cutter's radius (`offset(offset(P, +r), −r)`): convex corners stay, every notch the cutter does not fit
 *   into is filled, with a round fillet where the rounded end of the cutter meets the walls.
 * - `inside`: the hole is the loop's region and the band round it – the outline OPENED (`offset(offset(Q, −r), +r)`):
 *   every convex corner is rounded with the cutter's radius, reflex corners stay.
 * - `pocket`: the same on the region without its islands: the outer corners are rounded, the islands stay as
 *   they are – hole loops, clockwise – with their notches filled.
 * - with `relief` the spurs the program makes are in the band: a corner counts only where the loop the cutter walks
 *   has a vertex within 0.02 mm of its `turn` – `spursOn`, the very test `toolpaths` makes – and the cutter sweeps
 *   from that vertex to the corner's `reach` and back. They are added to a hole or pocket, and taken from the fill
 *   of an outside cut.
 *
 * It is worked out as the loops' region together with (inside, pocket) or less (outside) the band along the loops:
 * grown by the radius a region is itself and the band along its edge, shrunk it is itself less that band. That is
 * the same as the two offsets, but a loop that has a whisker of no width – a spike exactly as wide as the cutter,
 * which the cutter walks out and back – keeps it (an offset of the region drops it: the loop crosses itself).
 *
 * The outer loops are counter-clockwise, holes (a pocket's islands, the void of an outline that nearly closes on
 * itself) clockwise. It depends on the contour's points, `kind`, `toolDiameter`, `relief` and – for a pocket – the
 * islands, on nothing else (`finishKey`). **Empty** for every other kind, an open contour, a diameter that is not a
 * number above 0, a cutter that does not fit (`tool-too-large`: the loop the cutter walks has vanished), a point that
 * is not a number or lies beyond `RESULT_MAX_COORDINATE`, more than `RESULT_MAX_POINTS` points, and loops the cutter
 * walks that are too many (`RESULT_MAX_WALKED`) or too sharply curved for their points (`RESULT_MAX_WORK`, `tightWork`)
 * to make the band along them in a reasonable time – a cutter of a metre, an outline of thousands of points as wide
 * as the cutter. Not modelled, and so not in the loops: tabs (the part as
 * it is once they are cut off), the finishing allowance (the last pass is at the radius), the width of an engraving,
 * the exact circle of a drill, the shape of a V-bit or a ball (a flat cylinder of that diameter), and the stock a
 * pocket's rings leave where they do not cover (a stepover above 0.5 of the diameter).
 *
 * **The loops can reach past the drawn line**: the relief of a hole or a pocket cuts past the walls – a dogbone
 * 0.29 r, a T-bone r – so a box worked out from the drawn part clips them. **One contour can give several loops**:
 * a bay whose mouth is narrower than the cutter is a hole loop, a neck narrower than the cutter splits a hole, and a
 * relief can cut a tip off an outside part (a loose piece, a loop of its own that stays).
 *
 * Where two corners' `turn` points lie less than 0.02 mm apart (a slot less than 0.02 mm wider than twice the radius)
 * the program visits only one of the two reaches – both turns find the same loop vertex first, and which vertex that
 * is depends on the order the loop is walked in (`climb`, its start); the loops here take the order of the offset's own
 * output. (One width, 0.015 wider, was run in both directions of walking and with both reliefs: the same one every
 * time. 0.03 wider is no such case – the program visits all four.)
 */
export function finishedLoops(input: FinishInput): Point[][] {
  const { contour, toolDiameter, relief } = input;
  // (the key says nothing is left of every other kind, an open contour and a diameter that is none)
  if (finishKey(input) === null) return [];
  const kind = input.kind as FinishKind;
  const islands = kind === 'pocket' ? (input.islands ?? []) : [];
  const points = contour.points.length + islands.reduce((n, island) => n + island.length, 0);
  if (points > RESULT_MAX_POINTS) return [];
  if (!contour.points.every(inRange) || !islands.every((island) => island.every(inRange)))
    return [];
  const r = toolDiameter / 2;
  // The loops the cutter's centre walks, as `cut()` makes them
  const outline = ccw(contour.points);
  const walked =
    kind === 'pocket'
      ? pocketWall(contour.points, islands as Point[][], r)
      : sideLoops(outline, kind, r);
  if (walked.length === 0) return [];
  // (the offset above is what the program makes too; the bands along these loops are not – they are only worked out
  // where that stays within what the loops allow)
  if (
    walked.reduce((n, loop) => n + loop.length, 0) > RESULT_MAX_WALKED ||
    tightWork(walked, r) > RESULT_MAX_WORK
  ) {
    return [];
  }
  const corners = relief
    ? reliefCorners(
        kind === 'pocket' ? contour.points : outline,
        kind === 'outside' ? 'outside' : 'inside',
        r,
        relief,
      )
    : [];
  // What the cutter sweeps: the band along every loop it walks (a ring, round at its turns), and the bands out to
  // a corner and back from the vertex it leaves the loop at. Grown by the cutter's radius, a region is itself
  // and the band along its edge – and shrunk, it is itself less that band – so the band is all that is needed, and
  // a loop that has a whisker of no width (a spike as wide as the cutter, which the cutter walks) is not lost
  // as it is to an offset of the region
  const swept = walked.flatMap((loop) => [
    ...strokeLine(ringOf(loop), r),
    ...[...spursOn(loop, corners)].flatMap(([from, to]) => strokeLine([from, to], r).map(ccw)),
  ]);
  return kind === 'outside'
    ? subtractPolygons(walked, swept)
    : unitePolygons([...walked, ...swept]);
}

/**
 * A closed loop as an open line that starts and ends at the middle of its longest edge: the two round ends lie on
 * that straight edge, where the band along it covers them, so no turn of the loop is blurred by an end.
 */
function ringOf(loop: readonly Point[]): Point[] {
  let at = 0;
  let longest = -1;
  loop.forEach((a, i) => {
    const length = distance(a, loop[(i + 1) % loop.length]!);
    if (length > longest) {
      longest = length;
      at = i;
    }
  });
  const a = loop[at]!;
  const b = loop[(at + 1) % loop.length]!;
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return [middle, ...loop.slice(at + 1), ...loop.slice(0, at + 1), middle];
}

/** A run of the finished part's line that differs from the drawn one: a polyline, or a whole loop (`closed`) */
export interface Stretch {
  points: Point[];
  closed: boolean;
}

/** Most cells a grid has along an axis: a huge extent costs cells, never memory without a bound */
const GRID_MAX = 512;

/**
 * What `distanceToDrawn` counts for a test, when it is given one: how many segments it has measured a distance to. The
 * grid is what keeps that a few per point – a test holds the count to a fraction of points × segments, which no
 * clock can do reliably.
 */
export interface GridProbe {
  examined: number;
  /** How many places in the grid's cells the segments take together: what building it costs, in memory and in time */
  built: number;
}

/**
 * The distance from a point to the drawn polygons where it is at most `RESULT_ON_LINE`, else `Infinity`: the
 * segments are put into a grid of cells (each into every cell its box, grown by that distance, touches), so a point
 * looks at the few segments of its own cell – a drawing of twenty thousand points is no square of them.
 */
export function distanceToDrawn(
  drawn: readonly (readonly Point[])[],
  probe?: GridProbe,
): (p: Point) => number {
  const segments: [Point, Point][] = [];
  for (const polygon of drawn) {
    polygon.forEach((a, i) => segments.push([a, polygon[(i + 1) % polygon.length]!]));
  }
  if (segments.length === 0) return () => Infinity;
  const cap = RESULT_ON_LINE;
  const box = bounds(drawn.flat());
  const x0 = box.minX - cap;
  const y0 = box.minY - cap;
  const width = box.maxX + cap - x0;
  const height = box.maxY + cap - y0;
  const size = Math.max(
    Math.sqrt((width * height) / segments.length),
    width / GRID_MAX,
    height / GRID_MAX,
    cap,
  );
  const columns = Math.floor(width / size) + 1;
  const cells = new Map<number, [Point, Point][]>();
  for (const segment of segments) {
    const [a, b] = segment;
    const first = Math.floor((Math.min(a.x, b.x) - cap - x0) / size);
    const last = Math.floor((Math.max(a.x, b.x) + cap - x0) / size);
    const top = Math.floor((Math.min(a.y, b.y) - cap - y0) / size);
    const bottom = Math.floor((Math.max(a.y, b.y) + cap - y0) / size);
    for (let row = top; row <= bottom; row++) {
      for (let column = first; column <= last; column++) {
        const key = row * columns + column;
        if (probe) probe.built++;
        const held = cells.get(key);
        if (held) held.push(segment);
        else cells.set(key, [segment]);
      }
    }
  }
  return (p) => {
    const column = Math.floor((p.x - x0) / size);
    const row = Math.floor((p.y - y0) / size);
    // (a row above the grid or below it has no cells: its key is none of the kept ones)
    if (column < 0 || column >= columns) return Infinity;
    let best = Infinity;
    for (const [a, b] of cells.get(row * columns + column) ?? []) {
      if (probe) probe.examined++;
      best = Math.min(best, distanceToSegment(p, a, b));
    }
    return best <= cap ? best : Infinity;
  };
}

/** The stretches of one loop that differ from the drawn line: see `stretchesOf` */
function stretchesOfLoop(loop: readonly Point[], near: (p: Point) => number): Stretch[] {
  const n = loop.length;
  if (n < 3) return [];
  // How far each vertex is from the drawn line (Infinity: more than `RESULT_ON_LINE`)
  const d = loop.map(near);
  // A segment differs where either end or its middle does: a long chord across a notch has near ends
  const keep = loop.map((p, i) => {
    const q = loop[(i + 1) % n]!;
    return (
      d[i]! > RESULT_ON_LINE ||
      d[(i + 1) % n]! > RESULT_ON_LINE ||
      near({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }) > RESULT_ON_LINE
    );
  });
  const far = [...keep];
  // Out to where the line leaves the drawn one – its tangent point – but never past a vertex where the distance
  // stops falling, and never into the next stretch
  far.forEach((isFar, i) => {
    if (!isFar) return;
    if (!far[(i + n - 1) % n]) {
      let v = i;
      while (d[v]! > TANGENT) {
        const before = (v + n - 1) % n;
        if (keep[before] || d[before]! >= d[v]!) break;
        keep[before] = true;
        v = before;
      }
    }
    if (!far[(i + 1) % n]) {
      let v = (i + 1) % n;
      while (d[v]! > TANGENT) {
        const after = (v + 1) % n;
        if (keep[v] || d[after]! >= d[v]!) break;
        keep[v] = true;
        v = after;
      }
    }
  });
  if (!keep.includes(true)) return [];
  if (!keep.includes(false)) return [{ points: [...loop], closed: true }];
  // Runs of kept segments, from one that has no kept segment before it
  const start = keep.findIndex((k, i) => k && !keep[(i + n - 1) % n]);
  const out: Stretch[] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!keep[i] || (k > 0 && keep[(i + n - 1) % n])) continue;
    const points = [loop[i]!];
    for (let j = i; keep[j % n]; j++) points.push(loop[(j + 1) % n]!);
    out.push({ points, closed: false });
  }
  return out;
}

/**
 * The stretches of `loops` that differ from the `drawn` polygons: a segment of a loop does when either end, or its
 * middle, is further than `RESULT_ON_LINE` from every drawn segment (the drawn line closes on itself, as every
 * polygon does here); each run of such segments is widened to the vertex where it leaves the line – the first
 * within 0.002 mm of it, or where the distance stops falling – so that an arc starts at its tangent point. The
 * stretches are open polylines of the loops' own points, in the order of the loop; a loop that never comes back to
 * the line is one closed stretch, a loop that stays on it gives none. Loops of fewer than three points are skipped.
 */
export function stretchesOf(
  loops: readonly (readonly Point[])[],
  drawn: readonly (readonly Point[])[],
  probe?: GridProbe,
): Stretch[] {
  if (loops.length === 0) return [];
  const near = distanceToDrawn(drawn, probe);
  return loops.flatMap((loop) => stretchesOfLoop(loop, near));
}

/** The finished part of one operation: its loops and where they differ from the drawn line */
export interface Finished {
  loops: Point[][];
  stretches: Stretch[];
}

/**
 * `finishedLoops` and the stretches of those loops that differ from the drawn line – the contour and, for a
 * pocket, its islands – in one go, the offset made once.
 */
export function finishedPart(input: FinishInput): Finished {
  const loops = finishedLoops(input);
  const drawn = [input.contour.points, ...(input.kind === 'pocket' ? (input.islands ?? []) : [])];
  return { loops, stretches: stretchesOf(loops, drawn) };
}

/** The stretches of `finishedPart`: where the finished line differs from the drawn one */
export const finishedStretches = (input: FinishInput): Stretch[] => finishedPart(input).stretches;
