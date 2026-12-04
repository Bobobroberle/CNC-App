import { describe, expect, it } from 'vitest';
import {
  circle,
  flipContours,
  rectangle,
  toGcode,
  toolpaths,
  type Contour,
  type CutSettings,
  type Operation,
  type Point,
} from '../src';
import {
  L_SHAPE,
  nestOf,
  report,
  retractsInText,
  settings as pocketSettings,
} from './pocketSupport';

/**
 * Which way the cutter goes round – judged from the program TEXT alone, with physics and nothing of the library.
 *
 * Every other test of the direction pins a sign the library itself gave (`ccw()`, `signedArea`, a golden file
 * made by the code), so when the library has a wrong idea of what climb milling is, all of them agree with it. This
 * one does not: it reads what `toGcode` wrote, and works out for every stretch of a wall pass, from the
 * spindle's sense (`M3`: clockwise seen from above, `M4`: counter-clockwise), the drawn wall and the way the
 * cutter travels, whether the tooth meets the material thick-to-thin (climb) or thin-to-thick (conventional).
 *
 * The rule, one derivation, no table:
 *  - the tooth at the contact point has the velocity ω × ρ, ω the spindle's angular velocity (M3: −z, M4: +z),
 *    ρ the unit vector from the cutter's centre to the contact point on the drawn wall (the wall's nearest point);
 *  - the workpiece moves past the cutter against the travel direction t: v_work = −t;
 *  - the tooth moves WITH the workpiece at the contact point: ω × ρ · v_work > 0 – CLIMB (the chip is thick where
 *    the tooth enters). Against it – conventional.
 * With M3 that makes the kept material lie on the RIGHT of the cutter's travel for climb milling (outside
 * cuts clockwise, holes counter-clockwise, a bored hole on G3), and it is what the hand-checked passes at the
 * top pin before any library case is believed.
 *
 * Deliberately not used from the library: `ccw`, `cw`, `signedArea`, `pointInPolygon`, anything of `result.ts`
 * or `offset.ts`. The kept side of a wall comes from a ray cast on the DRAWN contour, so the test does not
 * depend on which way a contour is wound.
 */

// ---- what the oracle knows: the program text -------------------------------------------------------------

/** One feed move of the program, looked at from above */
interface Pass {
  from: Point;
  to: Point;
  /** An arc: its direction (G2 clockwise, G3 counter-clockwise) and its centre */
  arc?: { cw: boolean; centre: Point };
}

interface Program {
  spindle: 'M3' | 'M4';
  passes: Pass[];
}

/** The words of a line of G-code with the comments taken away: `[letter, number]` pairs, whole words only */
function wordsOf(line: string): [string, number][] {
  const code = line.replace(/\(.*?\)/g, ' ').replace(/;.*$/, '');
  return [...code.toUpperCase().matchAll(/([A-Z])\s*(-?\d+(?:\.\d*)?|-?\.\d+)/g)].map(
    (m) => [m[1]!, Number(m[2])] as [string, number],
  );
}

/** Reads the feed moves and the spindle of a program, keeping the modal state (the G word, the axes not written) */
function readProgram(text: string): Program {
  const spindles = new Set<'M3' | 'M4'>();
  const passes: Pass[] = [];
  let mode = -1;
  let at: Point = { x: 0, y: 0 };
  for (const line of text.split('\n')) {
    const words = wordsOf(line);
    const value = (letter: string) => words.find(([l]) => l === letter)?.[1];
    for (const [letter, n] of words) {
      if (letter === 'G' && [0, 1, 2, 3].includes(n)) mode = n;
      if (letter === 'M' && n === 3) spindles.add('M3');
      if (letter === 'M' && n === 4) spindles.add('M4');
    }
    const to = { x: value('X') ?? at.x, y: value('Y') ?? at.y };
    if (mode === 1 && (to.x !== at.x || to.y !== at.y)) {
      passes.push({ from: at, to });
    }
    if ((mode === 2 || mode === 3) && value('X') !== undefined) {
      const centre = { x: at.x + (value('I') ?? 0), y: at.y + (value('J') ?? 0) };
      passes.push({ from: at, to, arc: { cw: mode === 2, centre } });
    }
    at = to;
  }
  expect(spindles.size, 'the program starts its spindle with one of M3 / M4').toBe(1);
  return { spindle: [...spindles][0]!, passes };
}

/** Places along a pass, in the middle of its stretches (never at a vertex, where two walls can tie), with the way the cutter travels there */
function along(pass: Pass): { at: Point; travel: Point }[] {
  const { from, to, arc } = pass;
  if (!arc) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const travel = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    return [0.25, 0.5, 0.75].map((f) => ({
      at: { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f },
      travel,
    }));
  }
  const { cw, centre } = arc;
  const radius = Math.hypot(from.x - centre.x, from.y - centre.y);
  const a0 = Math.atan2(from.y - centre.y, from.x - centre.x);
  const a1 = Math.atan2(to.y - centre.y, to.x - centre.x);
  let sweep = a1 - a0;
  if (cw) while (sweep > 1e-9) sweep -= 2 * Math.PI;
  else while (sweep < -1e-9) sweep += 2 * Math.PI;
  // A turn that ends where it began is a full one
  if (Math.hypot(to.x - from.x, to.y - from.y) < 1e-9) sweep = cw ? -2 * Math.PI : 2 * Math.PI;
  const n = 12;
  return Array.from({ length: n }, (_, k) => {
    const a = a0 + (sweep * (k + 0.5)) / n;
    return {
      at: { x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) },
      travel: cw ? { x: Math.sin(a), y: -Math.cos(a) } : { x: -Math.sin(a), y: Math.cos(a) },
    };
  });
}

// ---- the drawn walls -------------------------------------------------------------------------------------

/** A wall of the drawing: the nearest point of it to a place, and which side of it the material that STAYS lies on */
interface Wall {
  nearest(p: Point): Point;
  /** Whether a place is on the side that stays (the cutter's centre must not be) */
  kept(p: Point): boolean;
}

/** Ray cast: whether a point lies inside a polygon, however it is wound */
function inside(p: Point, polygon: readonly Point[]): boolean {
  let in_ = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      in_ = !in_;
  }
  return in_;
}

/** The wall along a drawn contour; `stays`: the material that stays is inside the contour (a part) or outside it (a hole, a pocket) */
function polygonWall(contour: Contour, stays: 'inside' | 'outside'): Wall {
  const points = contour.points;
  return {
    nearest(p) {
      let best = points[0]!;
      let bestDistance = Infinity;
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length2 = dx * dx + dy * dy;
        const t =
          length2 === 0
            ? 0
            : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
        const q = { x: a.x + dx * t, y: a.y + dy * t };
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < bestDistance) {
          best = q;
          bestDistance = d;
        }
      });
      return best;
    },
    kept: (p) => inside(p, points) === (stays === 'inside'),
  };
}

/** The wall of a round hole drawn as a circle (the exact one, not its chords): the material that stays is outside it */
function circleWall(
  cx: number,
  cy: number,
  r: number,
  stays: 'inside' | 'outside' = 'outside',
): Wall {
  return {
    nearest(p) {
      const d = Math.hypot(p.x - cx, p.y - cy) || 1;
      return { x: cx + ((p.x - cx) * r) / d, y: cy + ((p.y - cy) * r) / d };
    },
    kept: (p) => Math.hypot(p.x - cx, p.y - cy) < r === (stays === 'inside'),
  };
}

// ---- the judgement ---------------------------------------------------------------------------------------

interface Tally {
  /** Places that were judged */
  samples: number;
  climb: number;
  conventional: number;
  /** Too sideways to say: the travel is not along the wall (never for a wall pass) */
  ambiguous: number;
  /** The cutter's centre lay on the side of the wall that stays: it cuts the part, not the waste */
  wrongSide: number;
  /** Places judged against each wall, in the order of the walls (the arcs of a bore are counted after them) */
  byWall: number[];
}

interface Judged {
  /** The walls the cutter may touch, nearest wins */
  walls: Wall[];
  /** The cutter's diameter and the finishing allowance: a place counts as a wall pass up to radius + allowance + slack from a wall */
  tool: number;
  allowance?: number;
  /**
   * The width of a hole bored on a helix in solid stock (a pocket's entry): every G2/G3 of the program is then a
   * pass round the wall of THAT hole, a circle about the arc's own centre – the helix is far from every drawn wall
   */
  bore?: number;
}

/** Slack for the chords of a circle and for what the offset rounds, mm */
const SLACK = 0.05;

function judge(text: string, how: Judged): Tally {
  const { spindle, passes } = readProgram(text);
  // ω × ρ for ω = ∓ z: M3 turns clockwise seen from above (ω = −z), M4 the other way
  const omega = spindle === 'M3' ? -1 : 1;
  const reach = how.tool / 2 + (how.allowance ?? 0) + SLACK;
  const tally: Tally = {
    samples: 0,
    climb: 0,
    conventional: 0,
    ambiguous: 0,
    wrongSide: 0,
    byWall: [...how.walls, ...(how.bore === undefined ? [] : [null])].map(() => 0),
  };
  for (const pass of passes) {
    for (const { at, travel } of along(pass)) {
      let wall: Wall | undefined;
      let index = -1;
      if (how.bore !== undefined && pass.arc) {
        wall = circleWall(pass.arc.centre.x, pass.arc.centre.y, how.bore / 2);
        index = how.walls.length;
      } else {
        let best = reach;
        how.walls.forEach((w, i) => {
          const q = w.nearest(at);
          const d = Math.hypot(q.x - at.x, q.y - at.y);
          if (d <= best) {
            best = d;
            wall = w;
            index = i;
          }
        });
      }
      // Not near a wall: a roughing ring, a way to the middle of a hole, a lead – no wall pass
      if (!wall) continue;
      const w = wall.nearest(at);
      const length = Math.hypot(w.x - at.x, w.y - at.y);
      const rho = { x: (w.x - at.x) / length, y: (w.y - at.y) / length };
      // Tooth velocity ω × ρ = (−ω_z ρ_y, ω_z ρ_x); the workpiece goes by at −travel
      const tooth = { x: -omega * rho.y, y: omega * rho.x };
      const dot = -(tooth.x * travel.x + tooth.y * travel.y);
      tally.samples++;
      tally.byWall[index]!++;
      if (wall.kept(at)) tally.wrongSide++;
      if (dot > 0.5) tally.climb++;
      else if (dot < -0.5) tally.conventional++;
      else tally.ambiguous++;
    }
  }
  return tally;
}

/** What a tally must say for a program that is all climb (or all conventional), every place judged and each wall met */
function expectAll(tally: Tally, mode: 'climb' | 'conventional', least: number[]) {
  const other = mode === 'climb' ? 'conventional' : 'climb';
  // One object, so that a failure shows the whole count and not a single number
  expect({
    climb: tally.climb,
    conventional: tally.conventional,
    ambiguous: tally.ambiguous,
    wrongSide: tally.wrongSide,
  }).toEqual({
    climb: 0,
    conventional: 0,
    ambiguous: 0,
    wrongSide: 0,
    [mode]: tally.samples,
    [other]: 0,
  });
  least.forEach((n, i) => {
    expect(tally.byWall[i], `wall ${i} is met by at least ${n} places`).toBeGreaterThanOrEqual(n);
  });
}

// ---- the oracle itself: straight passes checked by hand, no library --------------------------------------

/** A program as `toGcode` writes one, by hand: the body is what the cutter does in the material */
const program = (spindle: 'M3' | 'M4', body: string[]) =>
  ['G21 G90 G17 G94', 'G0 Z5', `${spindle} S18000`, ...body, 'G0 Z5', 'M5', 'M30', ''].join('\n');

/** A block of material that stays, as a drawn contour: x0…x1, y0…y1 */
const block = (x0: number, y0: number, x1: number, y1: number): Contour => ({
  closed: true,
  points: [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ],
});

const tool = 3;
const run = (spindle: 'M3' | 'M4', body: string[], walls: Wall[], extra: Partial<Judged> = {}) =>
  judge(program(spindle, body), { walls, tool, ...extra });

describe('the oracle itself – hand-checked passes, no library', () => {
  // A cutter of 3 mm travelling east along y = 0, material on one side of it. The tooth of a clockwise
  // spindle at the SOUTH side of the cutter moves west (−x); at the NORTH side east (+x).
  const east = ['G0 X0 Y0', 'G1 Z-1 F300', 'G1 X10 F1200'];
  const south = polygonWall(block(-5, -20, 15, -1.5), 'inside');
  const north = polygonWall(block(-5, 1.5, 15, 20), 'inside');

  it('M3, travelling east with the material to the SOUTH (on the right): climb', () => {
    // The workpiece moves west past the cutter, the tooth at the south side moves west too: it enters thick.
    expectAll(run('M3', east, [south]), 'climb', [3]);
  });

  it('M3, travelling east with the material to the NORTH (on the left): conventional', () => {
    expectAll(run('M3', east, [north]), 'conventional', [3]);
  });

  it('M4 turns the other way and mirrors both', () => {
    expectAll(run('M4', east, [south]), 'conventional', [3]);
    expectAll(run('M4', east, [north]), 'climb', [3]);
  });

  it('travelling west is the mirror of travelling east', () => {
    const west = ['G0 X10 Y0', 'G1 Z-1 F300', 'G1 X0 F1200'];
    expectAll(run('M3', west, [south]), 'conventional', [3]);
    expectAll(run('M3', west, [north]), 'climb', [3]);
  });

  it('a clockwise round a block that stays is climb with M3, counter-clockwise conventional', () => {
    // The block 0…10 × 0…10, the cutter's centre 1.5 mm outside it. Up the west side the block lies to the
    // east – on the right of the travel.
    const wall = polygonWall(block(0, 0, 10, 10), 'inside');
    const clockwise = [
      'G0 X-1.5 Y-1.5',
      'G1 Z-1 F300',
      'G1 Y11.5 F1200',
      'X11.5',
      'Y-1.5',
      'X-1.5',
    ];
    const counterClockwise = [
      'G0 X-1.5 Y-1.5',
      'G1 Z-1 F300',
      'G1 X11.5 F1200',
      'Y11.5',
      'X-1.5',
      'Y-1.5',
    ];
    expectAll(run('M3', clockwise, [wall]), 'climb', [12]);
    expectAll(run('M3', counterClockwise, [wall]), 'conventional', [12]);
    expectAll(run('M4', clockwise, [wall]), 'conventional', [12]);
  });

  it('a counter-clockwise round a hole is climb with M3, clockwise conventional', () => {
    // The slot 0…10 × 0…10 is cut out, the material stays outside; the centre runs 1.5 mm inside the wall.
    // Up the east side (x = 8.5) the wall lies to the east – on the right of the travel.
    const wall = polygonWall(block(0, 0, 10, 10), 'outside');
    const counterClockwise = [
      'G0 X1.5 Y1.5',
      'G1 Z-1 F300',
      'G1 X8.5 F1200',
      'Y8.5',
      'X1.5',
      'Y1.5',
    ];
    const clockwise = ['G0 X1.5 Y1.5', 'G1 Z-1 F300', 'G1 Y8.5 F1200', 'X8.5', 'Y1.5', 'X1.5'];
    expectAll(run('M3', counterClockwise, [wall]), 'climb', [12]);
    expectAll(run('M3', clockwise, [wall]), 'conventional', [12]);
  });

  it('a bored hole: G3 is climb with M3, G2 conventional, M4 the other way', () => {
    // A circle of 5 mm about the origin, the hole's wall 6.5 mm out, the material outside. At the east point
    // G3 goes north, the tooth there (clockwise) goes south – with the workpiece, which moves south past
    // a cutter that moves north.
    const wall = circleWall(0, 0, 6.5);
    const bore = (g: 'G2' | 'G3') => ['G0 X5 Y0', 'G1 Z-1 F300', `${g} X5 Y0 I-5 J0 F1200`];
    expectAll(run('M3', bore('G3'), [wall]), 'climb', [12]);
    expectAll(run('M3', bore('G2'), [wall]), 'conventional', [12]);
    expectAll(run('M4', bore('G3'), [wall]), 'conventional', [12]);
    expectAll(run('M4', bore('G2'), [wall]), 'climb', [12]);
  });

  it('a helix in solid stock is judged round the wall of its own hole', () => {
    // The same circle, no drawn wall anywhere near: the cutter's path is 5 mm out from the helix's axis and the
    // cutter 1.5 mm wide on each side, so the hole it bores is 13 mm across (6.5 from the axis).
    const helix = ['G0 X5 Y0', 'G1 Z-1 F300', 'G3 X5 Y0 Z-2 I-5 J0 F1200'];
    const tallied = run('M3', helix, [], { bore: 13 });
    expectAll(tallied, 'climb', [12]);
    expectAll(
      run('M3', ['G0 X5 Y0', 'G1 Z-1 F300', 'G2 X5 Y0 Z-2 I-5 J0 F1200'], [], { bore: 13 }),
      'conventional',
      [12],
    );
  });

  it('a place far from every wall is no wall pass, and a centre inside the material is flagged', () => {
    const far = run(
      'M3',
      ['G0 X0 Y0', 'G1 Z-1 F300', 'G1 X10 F1200'],
      [polygonWall(block(-5, 10, 15, 20), 'inside')],
    );
    expect(far.samples).toBe(0);
    // The cutter's centre 1 mm inside a block that stays: nearest wall 1 mm away, centre on the kept side.
    const inBlock = run(
      'M3',
      ['G0 X0 Y0', 'G1 Z-1 F300', 'G1 X10 F1200'],
      [polygonWall(block(-5, -1, 15, 20), 'inside')],
    );
    expect(inBlock.samples).toBe(3);
    expect(inBlock.wrongSide).toBe(3);
  });

  it('keeps the modal state and reads whole words: no M30 is an M3, no G21 is a G2', () => {
    const text = [
      '(LowRider Control CAM: reading)',
      'G21 G90 G17 G94',
      'G0 Z5',
      'M3 S18000',
      'G0 X0 Y0',
      'G1 Z-1 F300',
      'X10 F1200',
      'Y3',
      'G0 Z5',
      'M5',
      'M30',
      '',
    ].join('\n');
    const read = readProgram(text);
    expect(read.spindle).toBe('M3');
    expect(read.passes).toEqual([
      { from: { x: 0, y: 0 }, to: { x: 10, y: 0 } },
      { from: { x: 10, y: 0 }, to: { x: 10, y: 3 } },
    ]);
  });
});

// ---- the library, cut by cut ------------------------------------------------------------------------------

const base: CutSettings = {
  toolDiameter: tool,
  depth: 4,
  stepdown: 2,
  stepover: 0.4,
  feed: 1200,
  plungeFeed: 300,
  rampAngle: 90,
  safeZ: 5,
  climb: true,
};

/** One drawing, how it is cut, and the walls its cutting meets */
interface Scene {
  name: string;
  /** The drawing and its operations; `climb` is what a contour asks for itself (absent: the job's) */
  make(climb: boolean | undefined): { contours: Contour[]; operations: Operation[] };
  /** Settings of its own */
  settings?: Partial<CutSettings>;
  /** The walls (for the arcs of a bore: none needed) */
  walls: Wall[];
  bore?: number;
  /** How many places each wall (and the bore) must be judged at */
  least: number[];
}

const plate = rectangle(10, 10, 40, 25);
const slot = rectangle(20, 20, 30, 8);
const round = circle(40, 40, 14);
const bored = circle(30, 30, 12);
const pocket = rectangle(0, 0, 60, 40);
const island = rectangle(22, 14, 16, 12);

/** An L-shaped plate, nothing about it symmetric, a cut-out and a round hole in it, as in the two-sided tests */
const L: Contour = {
  closed: true,
  points: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 30 },
    { x: 40, y: 30 },
    { x: 40, y: 60 },
    { x: 0, y: 60 },
  ],
};
const lSlot = rectangle(8, 8, 22, 8);
const lHole = circle(70, 15, 12);

/** The back of the L as the app cuts it: the geometry mirrored (so the contours run the other way round) in the machine's frame */
const back = (flip: { axis: 'x' | 'y'; at: number }) => {
  const [part, cutout, hole] = flipContours([L, lSlot, lHole], flip);
  return { part: part!, cutout: cutout!, hole: hole! };
};

const scenes: Scene[] = [
  {
    name: 'outside rectangle, tabs, ramp',
    make: (climb) => ({
      contours: [plate],
      operations: [{ contour: 0, kind: 'outside', climb, tabs: { count: 4, width: 4, height: 1 } }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(plate, 'inside')],
    least: [60],
  },
  {
    name: 'outside rectangle, finishing allowance',
    make: (climb) => ({
      contours: [plate],
      operations: [{ contour: 0, kind: 'outside', climb }],
    }),
    settings: { allowance: 0.3 },
    walls: [polygonWall(plate, 'inside')],
    least: [90],
  },
  {
    name: 'inside slot',
    make: (climb) => ({
      contours: [slot],
      operations: [{ contour: 0, kind: 'inside', climb }],
    }),
    walls: [polygonWall(slot, 'outside')],
    least: [24],
  },
  {
    name: 'inside round cut-out (not drilled)',
    make: (climb) => ({
      contours: [round],
      operations: [{ contour: 0, kind: 'inside', climb }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(round, 'outside')],
    least: [40],
  },
  {
    name: 'bored hole (helix)',
    make: (climb) => ({
      contours: [bored],
      operations: [{ contour: 0, kind: 'drill', climb }],
    }),
    settings: { rampAngle: 10 },
    walls: [circleWall(30, 30, 6)],
    least: [12],
  },
  {
    name: 'pocket with island (wall + island ring)',
    make: (climb) => ({
      contours: [pocket, island],
      operations: [
        { contour: 0, kind: 'pocket', climb },
        { contour: 1, kind: 'none' },
      ],
    }),
    // The wall ring of the pocket (the material stays outside it) and the ring round the island (it stays inside)
    walls: [polygonWall(pocket, 'outside'), polygonWall(island, 'inside')],
    least: [24, 24],
  },
  {
    name: 'pocket with helix entry (bore + wall)',
    make: (climb) => ({
      contours: [pocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'helix', helixDiameter: 4.5 }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(pocket, 'outside')],
    // 4.5 mm wide: the cutter's path is a circle of 0.75 mm radius, the hole's wall 1.5 mm beyond it
    bore: 4.5,
    least: [30, 12],
  },
  {
    name: 'back about x: outline, cut-out, hole',
    make: (climb) => {
      const { part, cutout, hole } = back({ axis: 'x', at: 50 });
      return {
        contours: [part, cutout, hole],
        operations: [
          { contour: 0, kind: 'outside', climb },
          { contour: 1, kind: 'inside', climb },
          { contour: 2, kind: 'drill', climb },
        ],
      };
    },
    walls: (() => {
      const { part, cutout, hole } = back({ axis: 'x', at: 50 });
      return [
        polygonWall(part, 'inside'),
        polygonWall(cutout, 'outside'),
        circleWall(hole.circle!.cx, hole.circle!.cy, hole.circle!.r),
      ];
    })(),
    least: [60, 24, 12],
  },
  {
    name: 'back about y: outline and pocket',
    make: (climb) => {
      const { part, cutout } = back({ axis: 'y', at: 100 });
      return {
        contours: [part, cutout],
        operations: [
          { contour: 0, kind: 'outside', climb },
          { contour: 1, kind: 'pocket', climb },
        ],
      };
    },
    walls: (() => {
      const { part, cutout } = back({ axis: 'y', at: 100 });
      return [polygonWall(part, 'inside'), polygonWall(cutout, 'outside')];
    })(),
    least: [60, 24],
  },
];

/** The program a scene makes, as text – and nothing else about it is looked at but what `toolpaths` reports as a problem */
const programOf = (scene: Scene, jobClimb: boolean, contourClimb?: boolean) => {
  const { contours, operations } = scene.make(contourClimb);
  const settings = { ...base, ...scene.settings, climb: jobClimb };
  const { moves, problems } = toolpaths(contours, operations, settings);
  // A cut that falls back (a helix that does not fit, a cutter too large) would leave the case judging less
  expect(problems).toEqual([]);
  return toGcode(moves, { name: 'oracle', rpm: 18000, safeZ: settings.safeZ });
};

const judged = (scene: Scene, text: string) =>
  judge(text, {
    walls: scene.walls,
    tool,
    allowance: scene.settings?.allowance,
    bore: scene.bore,
  });

describe('Gleichlauf (climb: true) and Gegenlauf (climb: false) as the cutter really meets the material', () => {
  describe.each(scenes)('$name', (scene) => {
    it('climb: true is climb milling – the tooth enters the material thick', () => {
      expectAll(judged(scene, programOf(scene, true)), 'climb', scene.least);
    });

    it('climb: false is conventional milling', () => {
      expectAll(judged(scene, programOf(scene, false)), 'conventional', scene.least);
    });

    it("the contour's own choice wins over the job's, both ways", () => {
      expectAll(judged(scene, programOf(scene, false, true)), 'climb', scene.least);
      expectAll(judged(scene, programOf(scene, true, false)), 'conventional', scene.least);
    });
  });

  it('judges the same programs the same way whatever the stepdown, so a pass at a depth is not the odd one', () => {
    // One deeper cut, three passes: every pass of the outline runs the way the first did
    const scene = scenes[0]!;
    const { contours, operations } = scene.make(true);
    const settings = { ...base, ...scene.settings, depth: 6, stepdown: 2, climb: true };
    const { moves, problems } = toolpaths(contours, operations, settings);
    expect(problems).toEqual([]);
    const text = toGcode(moves, { name: 'deep', rpm: 18000, safeZ: 5 });
    expect(text).toContain('Z-6');
    expectAll(judged(scene, text), 'climb', [100]);
  });
});

// ---- the pocket strategies: the helix of `auto` and the spiral -------------------------------------------

/**
 * The same judgement for the two things the pocket strategy adds (decisions 39–41): the helix that `entry: 'auto'` bores
 * and the spiral's laps. The spiral walks every ring in today's sense (`turned(ring)`), at every level, and the wall
 * ring of each level is a wall pass like any other – with an allowance the roughing ring at `allowance` from the wall
 * and the finishing pass after the last level are both judged. The blend from one ring to the next is no wall pass (it
 * lies more than a radius + allowance from the wall except at its very end, where it runs nearly along the wall, so
 * it is judged the same way as the lap it joins – and a blend that cut the other way round would show). The program
 * is read as TEXT only, as above; what is added beside it is how often the program lifts the cutter out
 * (`retractsInText`: a rapid up to the clearance plane after a cutting line), which tells a spiral from the rings.
 *
 * Written before the feature, so most of it fails until the spiral exists: the rings program (a ramp or a helix per ring,
 * a lift after every ring) is climb for `climb: true` as well – what fails is the count of lifts, and the pass counts
 * where the spiral lays more laps on the wall than the rings do.
 */
interface PocketScene extends Scene {
  /** How many times the program lifts the cutter out to the clearance plane: a number, or `'several'` – the rings lift after every ring */
  lifts?: number | 'several';
}

/** A drawn L as a pocket: arms 20 wide, a reflex corner a blend must not cut across */
const lPocket = L_SHAPE;

const pocketScenes: PocketScene[] = [
  {
    name: 'rings with entry auto (the helix of the 3 mm cutter: bore 4.5, a path of 0.75 mm)',
    make: (climb) => ({
      contours: [pocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'auto' }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(pocket, 'outside')],
    bore: 4.5,
    least: [30, 48],
    lifts: 'several',
  },
  {
    name: 'spiral with entry auto (helix at every level, one lift at the end)',
    make: (climb) => ({
      contours: [pocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'auto', strategy: 'spiral' }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(pocket, 'outside')],
    bore: 4.5,
    least: [24, 48],
    lifts: 1,
  },
  {
    name: 'spiral with the ramp (the wall ring is a lap of every level)',
    make: (climb) => ({
      contours: [pocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'ramp', strategy: 'spiral' }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(pocket, 'outside')],
    least: [24],
    lifts: 1,
  },
  {
    name: 'spiral with entry auto and a finishing allowance (roughing ring, finishing pass)',
    make: (climb) => ({
      contours: [pocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'auto', strategy: 'spiral' }],
    }),
    settings: { rampAngle: 10, allowance: 0.3 },
    walls: [polygonWall(pocket, 'outside')],
    bore: 4.5,
    least: [40, 48],
    lifts: 2,
  },
  {
    name: 'spiral with entry auto in an L (blends round a reflex corner)',
    make: (climb) => ({
      contours: [lPocket],
      operations: [{ contour: 0, kind: 'pocket', climb, entry: 'auto', strategy: 'spiral' }],
    }),
    settings: { rampAngle: 10 },
    walls: [polygonWall(lPocket, 'outside')],
    bore: 4.5,
    least: [60, 48],
  },
];

describe('Gleichlauf and Gegenlauf of the pocket strategies – the helix of auto and the spiral', () => {
  it('the L of the last scene is a simple nest for the 3 mm cutter, so its spiral is one (a precondition)', () => {
    expect(nestOf(lPocket, pocketSettings(3)).simple).toBe(true);
  });

  describe.each(pocketScenes)('$name', (scene) => {
    it('climb: true is climb milling – a helix runs G3, the laps counter-clockwise, the wall is met thick', () => {
      const text = programOf(scene, true);
      expectAll(judged(scene, text), 'climb', scene.least);
      if (scene.bore !== undefined) {
        expect(text).toMatch(/G3 /);
        expect(text).not.toMatch(/G2 /);
      }
    });

    it('climb: false is conventional milling – a helix runs G2, the laps the other way round', () => {
      const text = programOf(scene, false);
      expectAll(judged(scene, text), 'conventional', scene.least);
      if (scene.bore !== undefined) {
        expect(text).toMatch(/G2 /);
        expect(text).not.toMatch(/G3 /);
      }
    });

    it("the contour's own choice wins over the job's, both ways", () => {
      expectAll(judged(scene, programOf(scene, false, true)), 'climb', scene.least);
      expectAll(judged(scene, programOf(scene, true, false)), 'conventional', scene.least);
    });

    it('lifts the cutter out as often as the strategy says (read from the text)', () => {
      if (scene.lifts === undefined) return;
      const lifts = retractsInText(programOf(scene, true), base.safeZ);
      report(`${scene.name}: ${lifts} lifts in the text`);
      if (scene.lifts === 'several') expect(lifts).toBeGreaterThan(1);
      else expect(lifts).toBe(scene.lifts);
    });
  });
});
