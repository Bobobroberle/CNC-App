import {
  distanceToPath,
  pointInPolygon,
  toolpaths,
  type Contour,
  type CutSettings,
  type Operation,
  type Point,
} from '../src';
import { simulate, type Stock } from './support';

/**
 * What the tests of the finished part (`result.test.ts`, `resultOracle.test.ts`, `resultNoise.test.ts`) share:
 * the real program run on a heightmap and read WITHOUT the library's offsets (flood fill on the uncut cells),
 * a region read off loops by parity, and the seeded random polygons.
 */

export const poly = (...pts: [number, number][]): Contour => ({
  closed: true,
  points: pts.map(([x, y]) => ({ x, y })),
});

/** Cutting values of the oracle: one straight plunge per pass (no ramp), no tabs, a stepover that leaves no ridge */
export const oracleCut = (toolDiameter: number, own: Partial<CutSettings> = {}): CutSettings => ({
  toolDiameter,
  depth: 2,
  stepdown: 2,
  stepover: 0.4,
  feed: 1000,
  plungeFeed: 300,
  rampAngle: 90,
  safeZ: 5,
  climb: true,
  ...own,
});

/** The cells of the heightmap that the program cut (they went below the surface) */
export const cutCells = (stock: Stock): Uint8Array =>
  Uint8Array.from(stock.height, (h) => (h < -1e-6 ? 1 : 0));

/** The centre of a cell */
const centreOf = (stock: Stock, i: number): Point => ({
  x: stock.x0 + (i % stock.nx) * stock.res,
  y: stock.y0 + Math.floor(i / stock.nx) * stock.res,
});

/**
 * The cells that can be reached through UNCUT cells from the given ones (four neighbours): what is left of the
 * stock outside a cut band, or the part that a cut-around leaves – found from the program's moves alone.
 */
export function reachedUncut(stock: Stock, from: readonly number[]): Uint8Array {
  const cut = cutCells(stock);
  const seen = new Uint8Array(cut.length);
  const queue: number[] = [];
  for (const i of from) {
    if (!cut[i] && !seen[i]) {
      seen[i] = 1;
      queue.push(i);
    }
  }
  while (queue.length > 0) {
    const i = queue.pop()!;
    const x = i % stock.nx;
    const y = Math.floor(i / stock.nx);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= stock.nx || ny >= stock.ny) continue;
      const j = ny * stock.nx + nx;
      if (cut[j] || seen[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

/**
 * The part an outside cut leaves, from the program's moves and the drawn contour alone: every uncut piece of the
 * stock that the band the cutter cut shuts off from the rim AND that has a cell inside the drawn contour. (A relief
 * can cut a tip off the part – it is a loose piece of the part still; the waste a bay's void leaves standing is
 * shut off too, but has no cell inside the drawing.)
 */
export function partCells(stock: Stock, drawn: readonly Point[]): Uint8Array {
  const open = reachedUncut(stock, rim(stock));
  const cut = cutCells(stock);
  const out = new Uint8Array(cut.length);
  const seen = new Uint8Array(cut.length);
  for (let start = 0; start < cut.length; start++) {
    if (cut[start] || open[start] || seen[start]) continue;
    const piece = [start];
    seen[start] = 1;
    for (let k = 0; k < piece.length; k++) {
      const i = piece[k]!;
      const x = i % stock.nx;
      const y = Math.floor(i / stock.nx);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= stock.nx || ny >= stock.ny) continue;
        const j = ny * stock.nx + nx;
        if (cut[j] || seen[j]) continue;
        seen[j] = 1;
        piece.push(j);
      }
    }
    if (piece.some((i) => pointInPolygon(centreOf(stock, i), drawn))) {
      for (const i of piece) out[i] = 1;
    }
  }
  return out;
}

/** The cells on the rim of the heightmap */
export function rim(stock: Stock): number[] {
  const out: number[] = [];
  for (let x = 0; x < stock.nx; x++) out.push(x, (stock.ny - 1) * stock.nx + x);
  for (let y = 0; y < stock.ny; y++) out.push(y * stock.nx, y * stock.nx + stock.nx - 1);
  return out;
}

/** Whether a point lies in the region the loops make (outer loops and holes: the parity of the loops it is in) */
export const inLoops = (p: Point, loops: readonly Point[][]): boolean =>
  loops.filter((loop) => pointInPolygon(p, loop)).length % 2 === 1;

/** The distance from a point to the nearest line of the loops */
export const toLoops = (p: Point, loops: readonly Point[][]): number =>
  Math.min(...loops.map((loop) => distanceToPath(p, loop, true)));

/**
 * How the cells of `expected` and the region of `loops` disagree – cells that are in one and not the other and
 * further than `slack` from the loops' lines (a cell next to the line may fall either way: the heightmap's
 * cutter is 0.02 mm smaller, and its cells are 0.25 mm).
 */
export function disagree(
  stock: Stock,
  expected: Uint8Array,
  loops: readonly Point[][],
  slack = 1.5 * stock.res,
): { cells: number; of: number; first: Point | null } {
  let cells = 0;
  let first: Point | null = null;
  expected.forEach((e, i) => {
    const p = centreOf(stock, i);
    if (Boolean(e) === inLoops(p, loops) || toLoops(p, loops) <= slack) return;
    cells++;
    first ??= p;
  });
  return { cells, of: expected.length, first };
}

/** The program of one drawing on a heightmap that has room round the cut for the cutter's whole band */
export function run(
  contours: readonly Contour[],
  operations: readonly Operation[],
  settings: CutSettings,
  box: { minX: number; minY: number; maxX: number; maxY: number },
  margin = 2 * settings.toolDiameter + 2,
  /** Only the moves of this operation (the others cut what is theirs, which the one under test must not be blamed for) */
  only?: number,
): Stock {
  const path = toolpaths(contours, operations, settings);
  const span = path.cuts.find((c) => c.op === only);
  const moves = span ? path.moves.slice(span.start, span.end) : path.moves;
  // (the tool starts above the middle of the heightmap: the first rapid must not cross cells that are not there)
  const stock = simulate(
    moves,
    settings.toolDiameter,
    {
      minX: box.minX - margin,
      minY: box.minY - margin,
      maxX: box.maxX + margin,
      maxY: box.maxY + margin,
    },
    { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: 5 },
  );
  // A heightmap too small for the cut would flatter every comparison
  if (stock.outside !== 0) throw new Error(`the cutter left the heightmap ${stock.outside} times`);
  return stock;
}

/** The area of loops: outer counter-clockwise, holes clockwise (what the library's `polygonsArea` takes too) */
export const areaOf = (loops: readonly Point[][]): number =>
  Math.abs(
    loops.reduce((sum, l) => {
      let a = 0;
      l.forEach((p, i) => {
        const q = l[(i + 1) % l.length]!;
        a += p.x * q.y - q.x * p.y;
      });
      return sum + a / 2;
    }, 0),
  );

/** A star-shaped polygon (never self-crossing): `n` points round the centre at random radii */
export function radialPolygon(
  rand: () => number,
  n: number,
  rmin: number,
  rmax: number,
  cx = 0,
  cy = 0,
): Contour {
  return {
    closed: true,
    points: Array.from({ length: n }, (_, k) => {
      const a = (2 * Math.PI * k) / n;
      const radius = rmin + rand() * (rmax - rmin);
      return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
    }),
  };
}

/** The convex hull of points, counter-clockwise */
export function hull(points: readonly Point[]): Point[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, q) <= 0)
        out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

/** The largest distance from a vertex or the middle of a segment of the loops to the closed polygon `drawn` */
export function strayOf(loops: readonly Point[][], drawn: readonly Point[]): number {
  let worst = 0;
  for (const l of loops) {
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length]!;
      for (const p of [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]) {
        worst = Math.max(worst, distanceToPath(p, drawn, true));
      }
    });
  }
  return worst;
}
