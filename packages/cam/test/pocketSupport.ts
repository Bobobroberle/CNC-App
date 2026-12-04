import {
  circle,
  ellipse,
  pocketRings,
  rectangle,
  slot,
  star,
  type Contour,
  type CutSettings,
  type Move,
  type Point,
} from '../src';

/**
 * What the tests of the pocket strategy (`autoEntry`, `spiralOracle`, `spiralProperty`, the spiral cases of
 * `climbOracle`) judge a program with. Everything here is written from the SPEC of the feature and from plain
 * geometry – none of it calls the library's pocket code (`pocketRings`/`pocketWall`/`toolpaths` are asked by the
 * tests only for the programs that are being judged, and `pocketRings` once, in the shape catalogue's
 * preconditions, to say which of the drawings are "a simple nest" – a fact the spec states in the library's terms).
 *
 *  - `replay`: a heightmap replay of a program, move by move, with what each move did (how much it removed,
 *    how wide a strip it cut, how steeply it went down). It is the same model as `support.simulate` (same
 *    sampling, same 0.02 mm smaller cutter) – `test/spiralOracle.test.ts` holds the two equal cell for cell on a
 *    real program, so what this file adds is only the per-move bookkeeping.
 *  - `reachProblems`: what a pocket's final stock must be, from the drawn contour alone: every cell the cutter
 *    can reach is cut to the depth, no cell outside the drawn wall is touched.
 *  - `compareStocks`, `engagement`, `retractEvents`, `steepest`, … small readings of a program.
 *
 * What none of it can show: the real chip load, a real cutter's shape (a flat cylinder, as everywhere in the
 * library's tests), the machine.
 */

// ---- geometry the tests bring themselves -------------------------------------------------------------------

/** Ray cast, however the polygon is wound */
export function insidePolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Distance from a point to the segment a–b */
export function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Distance from a point to the boundary of a closed polygon */
export function boundaryDistance(p: Point, polygon: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    best = Math.min(best, segmentDistance(p, polygon[i]!, polygon[(i + 1) % polygon.length]!));
  }
  return best;
}

/**
 * Whether a cutter's centre may stand at a point: inside the drawn pocket and `clear` mm or more from its wall
 * (`clear` = radius + finishing allowance for the roughing, the radius alone for the finishing pass). This is
 * the spec's "allowed region" (the polygon of the outermost ring of a level) stated without a ring.
 */
export const allowedCentre = (p: Point, polygon: readonly Point[], clear: number, slack = 0.03) =>
  insidePolygon(p, polygon) && boundaryDistance(p, polygon) >= clear - slack;

export interface Area {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boxOf(points: readonly Point[]): Area {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

// ---- a heightmap replay with per-move bookkeeping ----------------------------------------------------------

/** What one move of a program did to the stock */
export interface Step {
  index: number;
  move: Move;
  /** The cutter's position before and after, mm */
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  /** Horizontal length of the move: the straight distance, or the arc's own length (a turn that ends where it began is a whole one) */
  length: number;
  /** Goes down or up with no horizontal travel (a straight plunge, an air step) */
  pureZ: boolean;
  /** Does not change z */
  flat: boolean;
  /** Volume lowered by this move, mm³ */
  removed: number;
  /** The deepest a single cell was lowered by this move, mm */
  maxDrop: number;
  /**
   * The strip a flat feed move cut, mm: the area it took divided by its length – the radial engagement of the
   * cutter. 0 where it cut nothing, was not flat or had no length.
   */
  width: number;
}

export interface Replay {
  height: Float64Array;
  nx: number;
  ny: number;
  x0: number;
  y0: number;
  res: number;
  /** Rapid positions where the cutter's body was in material, at most 20 kept */
  collisions: { x: number; y: number; material: number; z: number }[];
  /** Samples at which a FEED move put a cell of the cutter outside the stock's area (a rapid's approach is not counted) */
  outside: number;
  steps: Step[];
}

/**
 * The model of `support.simulate` with the bookkeeping per move: cells begin at the surface (0) and a flat
 * cutter 0.02 mm smaller than its diameter lowers them as it passes (samples at half a cell along the move,
 * a move without a feed – a rapid – is only looked at for material in the way).
 */
export function replay(
  moves: readonly Move[],
  tool: number,
  area: Area,
  res = 0.25,
  start = { x: 0, y: 0, z: 5 },
): Replay {
  const nx = Math.ceil((area.maxX - area.minX) / res) + 1;
  const ny = Math.ceil((area.maxY - area.minY) / res) + 1;
  const out: Replay = {
    height: new Float64Array(nx * ny),
    nx,
    ny,
    x0: area.minX,
    y0: area.minY,
    res,
    collisions: [],
    outside: 0,
    steps: [],
  };
  const r = tool / 2 - 0.02;
  const reach = Math.ceil(r / res);
  const { height } = out;
  let dropped = 0;
  let deepest = 0;
  /** The cells under the cutter at a position; a cell beyond the grid counts as "outside" only for a feed move (a rapid's approach from the work zero may start anywhere) */
  const under = (px: number, py: number, countOutside: boolean, each: (i: number) => void) => {
    const cx = Math.round((px - out.x0) / res);
    const cy = Math.round((py - out.y0) / res);
    for (let j = cy - reach; j <= cy + reach; j++) {
      for (let i = cx - reach; i <= cx + reach; i++) {
        const dx = out.x0 + i * res - px;
        const dy = out.y0 + j * res - py;
        if (dx * dx + dy * dy > r * r) continue;
        if (i < 0 || j < 0 || i >= nx || j >= ny) {
          if (countOutside) out.outside++;
          continue;
        }
        each(j * nx + i);
      }
    }
  };
  const cut = (px: number, py: number, pz: number) =>
    under(px, py, true, (i) => {
      const h = height[i]!;
      if (pz < h) {
        dropped += h - pz;
        deepest = Math.max(deepest, h - pz);
        height[i] = pz;
      }
    });
  const touch = (px: number, py: number, pz: number) =>
    under(px, py, false, (i) => {
      if (height[i]! > pz + 1e-6 && out.collisions.length < 20) {
        out.collisions.push({ x: px, y: py, material: height[i]!, z: pz });
      }
    });

  let { x, y, z } = start;
  moves.forEach((m, index) => {
    const nxp = m.x ?? x;
    const nyp = m.y ?? y;
    const nzp = m.z ?? z;
    let samples: [number, number, number][];
    let length: number;
    if (m.arc) {
      const cx = x + m.arc.i;
      const cy = y + m.arc.j;
      const radius = Math.hypot(m.arc.i, m.arc.j);
      const a0 = Math.atan2(y - cy, x - cx);
      const a1 = Math.atan2(nyp - cy, nxp - cx);
      const full = Math.hypot(nxp - x, nyp - y) < 1e-9;
      let sweep = a1 - a0;
      if (m.arc.cw) {
        while (sweep >= 0) sweep -= 2 * Math.PI;
        if (full) sweep = -2 * Math.PI;
      } else {
        while (sweep <= 0) sweep += 2 * Math.PI;
        if (full) sweep = 2 * Math.PI;
      }
      length = Math.abs(sweep) * radius;
      const n = Math.max(1, Math.ceil(length / (res / 2)));
      samples = Array.from({ length: n }, (_, k) => {
        const t = (k + 1) / n;
        const a = a0 + sweep * t;
        return [cx + radius * Math.cos(a), cy + radius * Math.sin(a), z + (nzp - z) * t];
      });
    } else {
      length = Math.hypot(nxp - x, nyp - y);
      const n = Math.max(1, Math.ceil(Math.hypot(length, nzp - z) / (res / 2)));
      samples = Array.from({ length: n }, (_, k) => {
        const t = (k + 1) / n;
        return [x + (nxp - x) * t, y + (nyp - y) * t, z + (nzp - z) * t];
      });
    }
    dropped = 0;
    deepest = 0;
    for (const [px, py, pz] of samples) (m.feed === null ? touch : cut)(px, py, pz);
    const flat = Math.abs(nzp - z) < 1e-9;
    out.steps.push({
      index,
      move: m,
      from: { x, y, z },
      to: { x: nxp, y: nyp, z: nzp },
      length,
      pureZ: !m.arc && length < 1e-9 && !flat,
      flat,
      removed: dropped * res * res,
      maxDrop: deepest,
      width:
        m.feed !== null && flat && length > 1e-9 && deepest > 1e-9
          ? (dropped * res * res) / (length * deepest)
          : 0,
    });
    x = nxp;
    y = nyp;
    z = nzp;
  });
  return out;
}

export interface Difference {
  /** Cells whose heights differ by more than 1e-6 mm */
  differing: number;
  /** Cells that either stock has cut at all (the denominator that the spec's 0.2 % is read against) */
  touched: number;
  /** differing / touched */
  fraction: number;
  maxDiff: number;
  /** The first few differing cells: where, and the two heights */
  first: { x: number; y: number; a: number; b: number }[];
}

/** Two replays of the same area and resolution, cell by cell */
export function compareStocks(a: Replay, b: Replay): Difference {
  if (a.nx !== b.nx || a.ny !== b.ny) throw new Error('compareStocks: not the same grid');
  let differing = 0;
  let touched = 0;
  let maxDiff = 0;
  const first: Difference['first'] = [];
  for (let k = 0; k < a.height.length; k++) {
    const ha = a.height[k]!;
    const hb = b.height[k]!;
    if (ha < -1e-9 || hb < -1e-9) touched++;
    const d = Math.abs(ha - hb);
    if (d > 1e-6) {
      differing++;
      maxDiff = Math.max(maxDiff, d);
      if (first.length < 5) {
        first.push({
          x: a.x0 + (k % a.nx) * a.res,
          y: a.y0 + Math.floor(k / a.nx) * a.res,
          a: ha,
          b: hb,
        });
      }
    }
  }
  return { differing, touched, fraction: touched === 0 ? 0 : differing / touched, maxDiff, first };
}

// ---- what the final stock of a pocket must be --------------------------------------------------------------

/** Squared Euclidean distance transform of a grid (Felzenszwalb & Huttenlocher): 0 at the sources, a large number far from them */
function distanceTransform(sources: Uint8Array, nx: number, ny: number): Float64Array {
  const INF = 1e20;
  const line = (f: Float64Array, n: number): Float64Array => {
    const d = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k--;
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1]! < q) k++;
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
    }
    return d;
  };
  const grid = new Float64Array(nx * ny);
  for (let i = 0; i < grid.length; i++) grid[i] = sources[i] ? 0 : INF;
  const column = new Float64Array(ny);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) column[j] = grid[j * nx + i]!;
    const d = line(column, ny);
    for (let j = 0; j < ny; j++) grid[j * nx + i] = d[j]!;
  }
  const row = new Float64Array(nx);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) row[i] = grid[j * nx + i]!;
    const d = line(row, nx);
    for (let i = 0; i < nx; i++) grid[j * nx + i] = d[i]!;
  }
  return grid;
}

/**
 * What the final stock of a pocket cut to `depth` must look like, judged from the drawn polygon alone:
 *  - leftover: every cell that a cutter centre allowed to stand anywhere ≥ radius from the wall can reach
 *    (with a margin of half a cell and 0.05 mm against the grid) is at −depth;
 *  - overcut: no cell outside the drawn wall is lowered at all (skipped for a relief, which cuts beyond it by design);
 *  - nothing outside the box of the pocket, and no rapid with the cutter in material.
 * Returns what is wrong, as short sentences – empty for a good program.
 */
export function reachProblems(
  rep: Replay,
  polygon: readonly Point[],
  tool: number,
  depth: number,
  relief = false,
): string[] {
  const wrong: string[] = [];
  const { nx, ny, res } = rep;
  const r = tool / 2 - 0.02;
  const centre = (k: number): Point => ({
    x: rep.x0 + (k % nx) * res,
    y: rep.y0 + Math.floor(k / nx) * res,
  });
  // Where a cutter's centre may stand: inside, a radius or more from the wall
  const feasible = new Uint8Array(nx * ny);
  for (let k = 0; k < feasible.length; k++) {
    const p = centre(k);
    if (insidePolygon(p, polygon) && boundaryDistance(p, polygon) >= tool / 2 - 1e-9)
      feasible[k] = 1;
  }
  const near = distanceTransform(feasible, nx, ny);
  const margin = 0.5 * res + 0.05;
  const leftover: string[] = [];
  const overcut: string[] = [];
  let leftoverCount = 0;
  let overcutCount = 0;
  for (let k = 0; k < feasible.length; k++) {
    const h = rep.height[k]!;
    if (Math.sqrt(near[k]!) * res <= r - margin && h > -depth + 1e-6) {
      leftoverCount++;
      if (leftover.length < 3)
        leftover.push(`(${centre(k).x.toFixed(2)}, ${centre(k).y.toFixed(2)}) at ${h}`);
    }
    if (!relief && h < -1e-6) {
      const p = centre(k);
      if (!insidePolygon(p, polygon) && boundaryDistance(p, polygon) >= 1e-6) {
        overcutCount++;
        if (overcut.length < 3) overcut.push(`(${p.x.toFixed(2)}, ${p.y.toFixed(2)}) at ${h}`);
      }
    }
  }
  if (leftoverCount > 0)
    wrong.push(
      `${leftoverCount} cells inside the reach are not cut to ${-depth}: ${leftover.join(', ')}`,
    );
  if (overcutCount > 0)
    wrong.push(`${overcutCount} cells outside the drawn wall were cut: ${overcut.join(', ')}`);
  if (rep.outside > 0) wrong.push(`${rep.outside} cutter positions outside the box of the pocket`);
  if (rep.collisions.length > 0)
    wrong.push(`a rapid with the cutter in material: ${JSON.stringify(rep.collisions[0])}`);
  return wrong;
}

// ---- readings of a program ---------------------------------------------------------------------------------

/**
 * How many times the cutter is taken out of the material to the clearance plane: a feed move followed by a
 * rapid that ends at `safeZ` or above. The approach before the first cut is not one (nothing was cut yet), the
 * lift at the very end is.
 */
export function retractEvents(moves: readonly Move[], safeZ: number): number {
  let count = 0;
  let cutting = false;
  for (const m of moves) {
    if (m.feed === null) {
      if (cutting && m.z !== undefined && m.z >= safeZ - 1e-9) count++;
      cutting = false;
    } else cutting = true;
  }
  return count;
}

/** Rapid moves that travel sideways (the approaches between cuts) */
export const xyRapids = (moves: readonly Move[]) =>
  moves.filter((m) => m.feed === null && (m.x !== undefined || m.y !== undefined)).length;

/**
 * Rapid moves that travel sideways at the clearance plane or above: the approaches after a lift (and the first one). A rapid
 * at the floor of a level – a way back to the next helix that the spec leaves open as feed or rapid – is none.
 */
export function xyRapidsAbove(moves: readonly Move[], safeZ: number): number {
  let z = 5;
  let count = 0;
  for (const m of moves) {
    if (m.feed === null && (m.x !== undefined || m.y !== undefined) && z >= safeZ - 1e-9) count++;
    if (m.z !== undefined) z = m.z;
  }
  return count;
}

/** The program's rapid travel in the XY plane, mm, from the work zero (the library's own `rapidLength` is that too; this one is read on the spot) */
export function rapidMm(moves: readonly Move[]): number {
  let x = 0;
  let y = 0;
  let total = 0;
  for (const m of moves) {
    const nx = m.x ?? x;
    const ny = m.y ?? y;
    if (m.feed === null) total += Math.hypot(nx - x, ny - y);
    x = nx;
    y = ny;
  }
  return total;
}

/**
 * The steepest way a feed move goes down, degrees from the horizontal, and where. The step from 1 mm above
 * the surface to the surface (a feed move in the air: its lower end is not below the stock) is not counted:
 * it cuts nothing, `replay` shows that.
 */
export function steepest(rep: Replay): { angle: number; at: number; move: Move | undefined } {
  let angle = 0;
  let at = -1;
  for (const s of rep.steps) {
    if (s.move.feed === null || s.to.z >= s.from.z - 1e-9) continue;
    if (s.to.z >= -1e-9) continue;
    const a = (Math.atan2(s.from.z - s.to.z, s.length) * 180) / Math.PI;
    if (a > angle) {
      angle = a;
      at = s.index;
    }
  }
  return { angle, at, move: rep.steps[at]?.move };
}

/** Length-weighted percentile of the strip widths of flat feed moves that cut (at least 0.4 mm long, a drop of at least 0.01 mm) */
export function engagement(
  rep: Replay,
  quantile = 0.95,
): { p: number; max: number; moves: number } {
  const used = rep.steps.filter((s) => s.width > 0 && s.length >= 0.4 && s.maxDrop >= 0.01);
  if (used.length === 0) return { p: 0, max: 0, moves: 0 };
  const sorted = [...used].sort((a, b) => a.width - b.width);
  const total = sorted.reduce((sum, s) => sum + s.length, 0);
  let seen = 0;
  let p = sorted[sorted.length - 1]!.width;
  for (const s of sorted) {
    seen += s.length;
    if (seen >= quantile * total) {
      p = s.width;
      break;
    }
  }
  return { p, max: sorted[sorted.length - 1]!.width, moves: used.length };
}

/** Feed moves along a level: flat, not an arc */
export const flatFeed = (rep: Replay) =>
  rep.steps.filter((s) => s.move.feed !== null && s.flat && !s.move.arc);

// ---- the program as text -----------------------------------------------------------------------------------

const wordsOf = (line: string): [string, number][] =>
  [
    ...line
      .replace(/\(.*?\)/g, ' ')
      .replace(/;.*$/, '')
      .toUpperCase()
      .matchAll(/([A-Z])\s*(-?\d+(?:\.\d*)?|-?\.\d+)/g),
  ].map((m) => [m[1]!, Number(m[2])] as [string, number]);

/**
 * How many times a program TEXT takes the cutter out of the material to the clearance plane: a rapid (G0) to a Z at or above
 * `safeZ`, after a cutting line (G1, G2, G3). The text twin of `retractEvents`, for the cases that judge only
 * what `toGcode` wrote.
 */
export function retractsInText(text: string, safeZ: number): number {
  let count = 0;
  let mode = -1;
  let cutting = false;
  for (const line of text.split('\n')) {
    const words = wordsOf(line);
    const g = words.find(([l, n]) => l === 'G' && [0, 1, 2, 3].includes(n));
    if (g) mode = g[1];
    const z = words.find(([l]) => l === 'Z')?.[1];
    const moves = words.some(([l]) => l === 'X' || l === 'Y' || l === 'Z');
    if (!moves) continue;
    if (mode === 0) {
      if (cutting && z !== undefined && z >= safeZ - 1e-9) count++;
      cutting = false;
    } else if (mode >= 1) cutting = true;
  }
  return count;
}

// ---- where the cutter went ---------------------------------------------------------------------------------

/** Places along a step of a replay, at most `spacing` mm apart, the end included (a turn that ends where it began is a whole one) */
export function samplesOf(step: Step, spacing = 0.5): Point[] {
  const { from, to, move } = step;
  const n = Math.max(1, Math.ceil(step.length / spacing));
  if (!move.arc) {
    return Array.from({ length: n }, (_, k) => ({
      x: from.x + ((to.x - from.x) * (k + 1)) / n,
      y: from.y + ((to.y - from.y) * (k + 1)) / n,
    }));
  }
  const cx = from.x + move.arc.i;
  const cy = from.y + move.arc.j;
  const radius = Math.hypot(move.arc.i, move.arc.j);
  const a0 = Math.atan2(from.y - cy, from.x - cx);
  const sign = move.arc.cw ? -1 : 1;
  const sweep = sign * (step.length / radius);
  return Array.from({ length: n }, (_, k) => {
    const a = a0 + (sweep * (k + 1)) / n;
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  });
}

/** The indices of the moves that take the cutter out of the material to the clearance plane (`retractEvents` counts them) */
export function retractIndices(moves: readonly Move[], safeZ: number): number[] {
  const out: number[] = [];
  let cutting = false;
  moves.forEach((m, k) => {
    if (m.feed === null) {
      if (cutting && m.z !== undefined && m.z >= safeZ - 1e-9) out.push(k);
      cutting = false;
    } else cutting = true;
  });
  return out;
}

/**
 * Where the cutter's centre went wrong, judged from the drawn polygon alone: every place along every cutting
 * move (and every move below the surface – a link or a return line made at a rapid is no excuse) lies inside the
 * pocket and, for the roughing, `allowance` + radius or more from its wall – for the finishing pass (everything
 * after the second-to-last retract of a program with an allowance) the radius alone. Samples are 0.5 mm apart,
 * the ends included. This is the spec's "allowed region" for blends, links and return lines, with the test's
 * own point-in-polygon and distance; a relief goes beyond the wall by design and is no case for it.
 */
export function regionProblems(
  rep: Replay,
  moves: readonly Move[],
  polygon: readonly Point[],
  tool: number,
  allowance: number,
  safeZ = 5,
): string[] {
  const r = tool / 2;
  const retracts = retractIndices(moves, safeZ);
  const finishFrom =
    allowance > 0 && retracts.length >= 2 ? retracts[retracts.length - 2]! : Infinity;
  const wrong: string[] = [];
  for (const step of rep.steps) {
    const low = Math.min(step.from.z, step.to.z);
    if (step.move.feed === null && low >= -1e-9) continue;
    const clear = step.index > finishFrom ? r : r + allowance;
    for (const p of samplesOf(step)) {
      if (!allowedCentre(p, polygon, clear)) {
        const d = boundaryDistance(p, polygon);
        wrong.push(
          `move ${step.index} at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}) z ${step.to.z.toFixed(2)}: ${insidePolygon(p, polygon) ? `${d.toFixed(3)} from the wall` : `outside, ${d.toFixed(3)} beyond the wall`}, needs ${clear.toFixed(2)}`,
        );
        break;
      }
    }
    if (wrong.length >= 3) break;
  }
  return wrong;
}

/**
 * The places where z RISES after the first cut (a retract, or a move that goes back up to where it came from).
 * A rise under a thousandth of a millimetre is none: the ramp's last step comes out a few millionths of a
 * millimetre above the one before it (floating point), which no cutter feels.
 */
export function zRises(moves: readonly Move[]): number[] {
  const out: number[] = [];
  let z = 5;
  let cutting = false;
  moves.forEach((m, k) => {
    if (m.feed !== null) cutting = true;
    if (m.z !== undefined) {
      if (cutting && m.z > z + 1e-3) out.push(k);
      z = m.z;
    }
  });
  return out;
}

/** What `pocketRings` says of a pocket: how many rings (levels) it has and whether each is ONE loop – the spec's "simple nest", the first condition of a spiral */
export function nestOf(contour: Contour, s: CutSettings, islands: Point[][] = []) {
  const levels = pocketRings(contour.points, islands, s, s.allowance ?? 0);
  return {
    rings: levels.length,
    simple: islands.length === 0 && levels.length >= 1 && levels.every((l) => l.length === 1),
  };
}

// ---- the drawings ------------------------------------------------------------------------------------------

export interface PocketShape {
  name: string;
  contour: Contour;
  /** Convex: every convex combination of two points of the allowed region lies in it, so no blend, link or return line can fail its check */
  convex: boolean;
  /** The cutters the battery uses (mm) */
  tools: number[];
  /** Has inside corners a relief applies to */
  corners: boolean;
}

const pts = (list: [number, number][]): Contour => ({
  closed: true,
  points: list.map(([x, y]) => ({ x, y })),
});

/** An L: two arms 20 wide */
export const L_SHAPE = pts([
  [0, 0],
  [60, 0],
  [60, 20],
  [20, 20],
  [20, 50],
  [0, 50],
]);
/** A U with arms and base 17 mm thick: with a 6 mm cutter (allowance 0 or 0.4) every ring is one loop – the corners where arm meets base hold more than the arms, and a U of other thickness splits there at its last ring */
export const U_SHAPE = pts([
  [0, 0],
  [51, 0],
  [51, 34],
  [34, 34],
  [34, 17],
  [17, 17],
  [17, 34],
  [0, 34],
]);
/** The same U with 20 mm arms: its last ring (the fourth, with a 6 mm cutter) falls into two loops */
export const THIN_U = pts([
  [0, 0],
  [60, 0],
  [60, 40],
  [40, 40],
  [40, 20],
  [20, 20],
  [20, 40],
  [0, 40],
]);

/** Two discs of Ø24 joined by a neck 10 wide – with a 6 mm cutter the neck is gone at the second ring: two loops from there */
export function dumbbell(): Contour {
  const R = 12;
  const neck = 5;
  const a = Math.asin(neck / R);
  const around = (cx: number, from: number, to: number, n: number) =>
    Array.from({ length: n + 1 }, (_, k) => {
      const t = from + ((to - from) * k) / n;
      return { x: cx + R * Math.cos(t), y: R * Math.sin(t) };
    });
  return {
    closed: true,
    points: [...around(0, a, 2 * Math.PI - a, 60), ...around(40, Math.PI + a, 3 * Math.PI - a, 60)],
  };
}

export const SHAPES: PocketShape[] = [
  { name: 'circle Ø35', contour: circle(30, 25, 35), convex: true, tools: [6, 10], corners: false },
  { name: 'circle Ø20', contour: circle(30, 25, 20), convex: true, tools: [6, 10], corners: false },
  {
    name: 'rectangle 60×40',
    contour: rectangle(0, 0, 60, 40),
    convex: true,
    tools: [6, 10],
    corners: true,
  },
  {
    name: 'square 12×12',
    contour: rectangle(0, 0, 12, 12),
    convex: true,
    tools: [6],
    corners: true,
  },
  { name: 'slot 40×10', contour: slot(30, 25, 40, 10), convex: true, tools: [6], corners: false },
  {
    name: 'ellipse 50×30',
    contour: ellipse(30, 25, 25, 15),
    convex: true,
    tools: [6, 10],
    corners: false,
  },
  {
    name: 'rounded rectangle 50×30',
    contour: rectangle(0, 0, 50, 30, 8),
    convex: true,
    tools: [6],
    corners: false,
  },
  { name: 'L-shape', contour: L_SHAPE, convex: false, tools: [6], corners: true },
  { name: 'U-shape', contour: U_SHAPE, convex: false, tools: [6], corners: true },
  { name: 'star', contour: star(30, 25, 5, 30, 14), convex: false, tools: [6], corners: true },
  // Thin points: here a blend from ring to ring cuts across the wall of a point (the only shapes of the battery where it does)
  {
    name: 'thin star 5×30/9',
    contour: star(30, 25, 5, 30, 9),
    convex: false,
    tools: [6],
    corners: true,
  },
  {
    name: 'thin star 8×30/9',
    contour: star(30, 25, 8, 30, 9),
    convex: false,
    tools: [3, 6],
    corners: true,
  },
];

/** The job's settings for the pocket tests; a test changes what it needs */
export const settings = (tool: number, extra: Partial<CutSettings> = {}): CutSettings => ({
  toolDiameter: tool,
  depth: 6,
  stepdown: 2,
  stepover: 0.4,
  feed: 1500,
  plungeFeed: 300,
  rampAngle: 5,
  safeZ: 5,
  climb: true,
  ...extra,
});

/** Prints a line of what was measured when POCKET_REPORT is set – for the report of the lane, never needed to pass */
export const report = (line: string) => {
  if (process.env.POCKET_REPORT) console.info(`[pocket] ${line}`);
};
