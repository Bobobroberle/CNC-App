import { describe, expect, it, vi } from 'vitest';
import {
  circle,
  finishedLoops,
  finishedPart,
  flipContours,
  islandsOf,
  offsetPolygons,
  reliefCorners,
  rectangle,
  strokeLine,
  subtractPolygons,
  toolpaths,
  unitePolygons,
  gear,
  type Contour,
  type Move,
  type Operation,
  type Point,
  type Relief,
} from '../src';
import {
  areaOf,
  cutCells,
  disagree,
  oracleCut,
  partCells,
  poly,
  reachedUncut,
  rim,
  run,
  radialPolygon,
  toLoops,
} from './resultSupport';
import { ccw } from '../src/result';
import { seeded } from './support';

// The sweeps and heightmap runs take seconds on a busy machine: the 5 s of the default is for a unit test.
vi.setConfig({ testTimeout: 60_000 });

/**
 * The finished part against what the real program does. The program is run move by move on a heightmap
 * (`simulate`, which knows nothing of offsets) and read by flood fill: for a CUT AROUND an outline the part is
 * the uncut component that holds a point of the part; for a cut INSIDE the hole is everything the uncut stock
 * outside does not reach; for a POCKET it is the cut cells. A cell may fall either way within 1.5 cells (0.375 mm)
 * of the line – the heightmap's cutter is 0.02 mm smaller and its cells 0.25 mm.
 */
const box = (c: Contour) => {
  const xs = c.points.map((p) => p.x);
  const ys = c.points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
};

/**
 * The part an outside cut leaves, from the program alone: the uncut pieces the cutter's band shuts off from the
 * rim that have a cell inside the drawn contour (a relief may cut a tip off the part: it stays a loose piece)
 */
function partOf(contour: Contour, d: number, own = {}, relief?: Relief) {
  const stock = run(
    [contour],
    [{ contour: 0, kind: 'outside', relief }],
    oracleCut(d, own),
    box(contour),
  );
  return { stock, expected: partCells(stock, contour.points) };
}

/** The hole an inside cut leaves: everything the stock outside the band does not reach */
function holeOf(contour: Contour, d: number, own = {}, relief?: Relief) {
  const stock = run(
    [contour],
    [{ contour: 0, kind: 'inside', relief }],
    oracleCut(d, own),
    box(contour),
  );
  const outer = reachedUncut(stock, rim(stock));
  return { stock, expected: Uint8Array.from(outer, (o) => 1 - o) };
}

const SQUARE_GEAR = gear(0, 0, 12, 20, 15);

describe('the finished part is what the program leaves – outside', () => {
  for (const d of [3, 6]) {
    for (const climb of [true, false]) {
      it(`a gear cut outside with ${d} mm (climb ${climb}): the gaps the cutter does not fit are filled`, () => {
        const { stock, expected } = partOf(SQUARE_GEAR, d, { climb });
        const part = finishedPart({ contour: SQUARE_GEAR, kind: 'outside', toolDiameter: d });
        expect(disagree(stock, expected, part.loops)).toMatchObject({ cells: 0 });
        // … and the result is not the drawn gear: the 3.9 mm gaps between the teeth do not take a 6 mm cutter,
        // and a 3 mm one leaves the rounding of the bottom of each gap
        expect(part.stretches.length).toBeGreaterThan(0);
        expect(areaOf(part.loops)).toBeGreaterThan(areaOf([SQUARE_GEAR.points]) + 1);
        if (d === 6) {
          expect(disagree(stock, expected, [SQUARE_GEAR.points], 0.375).cells).toBeGreaterThan(20);
        }
      });
    }
  }

  it('does not depend on the finishing allowance: the last pass is at the radius', () => {
    const plain = partOf(SQUARE_GEAR, 3);
    const rough = partOf(SQUARE_GEAR, 3, { allowance: 0.4, stepdown: 1 });
    const loops = finishedLoops({ contour: SQUARE_GEAR, kind: 'outside', toolDiameter: 3 });
    expect(disagree(plain.stock, plain.expected, loops).cells).toBe(0);
    expect(disagree(rough.stock, rough.expected, loops).cells).toBe(0);
  });

  it('a relief can cut a tip off the part: the loop becomes several, and each is a piece that stays', () => {
    // (found by a sweep: star-shaped polygons with sharp spikes, a 4 or 6 mm cutter, a dogbone or a T-bone at the
    // notches between them – 524 of 3 000 such cuts have more loops with the relief than without it)
    const rand = seeded(4242);
    let found = 0;
    for (let i = 0; i < 3000 && found < 2; i++) {
      const contour = radialPolygon(
        rand,
        5 + Math.floor(rand() * 40),
        2 + rand() * 6,
        10 + rand() * 14,
      );
      const d = rand() < 0.5 ? 4 : 6;
      const relief = rand() < 0.5 ? 'dogbone' : 'tbone';
      const plain = finishedLoops({ contour, kind: 'outside', toolDiameter: d });
      const loops = finishedLoops({ contour, kind: 'outside', toolDiameter: d, relief });
      if (plain.length !== 1 || loops.length < 2) continue;
      found++;
      const { stock, expected } = partOf(contour, d, {}, relief);
      expect(disagree(stock, expected, loops).cells).toBe(0);
    }
    expect(found).toBe(2);
  });

  it('a bay whose mouth is narrower than the cutter: the plug stays, the loop that surrounds the bay is a hole', () => {
    // 40 × 40 with a cavity 20 × 20 reached through a mouth 4 mm wide – the cutter (6) walks round the part and
    // round the void in the cavity, and cannot enter the mouth
    const bay = poly(
      [0, 0],
      [40, 0],
      [40, 40],
      [22, 40],
      [22, 30],
      [30, 30],
      [30, 10],
      [10, 10],
      [10, 30],
      [18, 30],
      [18, 40],
      [0, 40],
    );
    const { stock, expected } = partOf(bay, 6);
    const loops = finishedLoops({ contour: bay, kind: 'outside', toolDiameter: 6 });
    expect(disagree(stock, expected, loops).cells).toBe(0);
    // the outer outline and the cavity, which the plug has closed (a clockwise hole)
    expect(loops).toHaveLength(2);
    const [outer, hole] = [...loops].sort((a, b) => areaOf([b]) - areaOf([a]));
    expect(areaOf([outer!])).toBeGreaterThan(1500);
    expect(Math.min(...hole!.map((p) => p.x))).toBeGreaterThan(9.9);
    expect(Math.max(...hole!.map((p) => p.x))).toBeLessThan(30.1);
    // The cavity (20 × 20): its four corners rounded by the cutter, 400 − (4 − π) · 9 = 392.27, and a bump over the
    // mouth. The loop the cutter walks round the void goes round the two corners of the mouth on arcs of 3 and
    // meets itself at (20, 27.76), and the hole is that loop grown by 3: a circle of 3 about that point, which
    // passes through both corners of the mouth and stands 3 − √(9 − 4) = 0.764 above them – a segment of
    // 9 · acos(√5 / 3) − √5 · 2 = 2.095 – so the hole is 394.37 and reaches y = 30.764
    expect(Math.abs(areaOf([hole!]) - 394.37)).toBeLessThan(0.15);
    expect(Math.abs(Math.max(...hole!.map((p) => p.y)) - 30.764)).toBeLessThan(0.01);
  });

  it('a notch with a dogbone: the cutter runs into the corner and the fill goes', () => {
    const notch = poly([0, 0], [60, 0], [60, 40], [40, 40], [40, 25], [20, 25], [20, 40], [0, 40]);
    for (const relief of [undefined, 'dogbone', 'tbone'] as const) {
      const { stock, expected } = partOf(notch, 6, {}, relief);
      const loops = finishedLoops({ contour: notch, kind: 'outside', toolDiameter: 6, relief });
      expect(disagree(stock, expected, loops).cells).toBe(0);
    }
  });
});

describe('the finished part is what the program leaves – inside', () => {
  const hole = rectangle(0, 0, 40, 20);
  for (const relief of [undefined, 'dogbone', 'tbone'] as const) {
    for (const climb of [true, false]) {
      it(`a hole 40 × 20 with a 6 mm cutter, relief ${relief} (climb ${climb})`, () => {
        const { stock, expected } = holeOf(hole, 6, { climb }, relief);
        const loops = finishedLoops({ contour: hole, kind: 'inside', toolDiameter: 6, relief });
        expect(disagree(stock, expected, loops).cells).toBe(0);
      });
    }
  }

  it('two lobes joined by a neck narrower than the cutter: the neck stays, the lobes are cut apart', () => {
    const dumbbell = poly(
      [0, 0],
      [20, 0],
      [20, 8],
      [30, 8],
      [30, 0],
      [50, 0],
      [50, 20],
      [30, 20],
      [30, 12],
      [20, 12],
      [20, 20],
      [0, 20],
    );
    const { stock, expected } = holeOf(dumbbell, 6);
    const loops = finishedLoops({ contour: dumbbell, kind: 'inside', toolDiameter: 6 });
    expect(disagree(stock, expected, loops).cells).toBe(0);
    expect(loops).toHaveLength(2);
    // the neck lies between them: nothing of either loop is in the middle of it
    for (const loop of loops) {
      expect(loop.some((p) => p.x > 21 && p.x < 29 && p.y > 8.5 && p.y < 11.5)).toBe(false);
    }
  });

  it('a slot 0.015 wider than twice the radius: two corners share a vertex, the program goes into two of the four – so does the result', () => {
    // The turns of a pair of corners lie 0.015 apart, both within 0.02 of one loop vertex, and only one of the two
    // reaches is visited. Which one depends on the way the loop is walked (climb) – the result takes the offset's
    // order – and here it is the same one every time. (If it were not, an ear would be at the other end and a hundred
    // cells would disagree.) A slot 0.03 wider is the control: the turns are 0.03 apart, no vertex is shared and the
    // program goes into all four.
    for (const [width, spurs] of [
      [6.015, 2],
      [6.03, 4],
    ] as const) {
      for (const climb of [true, false]) {
        for (const relief of ['dogbone', 'tbone'] as const) {
          const slot = rectangle(0, 0, width, 20);
          const reaches = reliefCorners(slot.points, 'inside', 3, relief).map((c) => c.reach);
          const path = toolpaths(
            [slot],
            [{ contour: 0, kind: 'inside', relief }],
            oracleCut(6, { climb }),
          );
          const visits = reaches.filter((q) =>
            path.moves.some(
              (m) => m.feed !== null && Math.hypot((m.x ?? NaN) - q.x, (m.y ?? NaN) - q.y) < 1e-6,
            ),
          );
          expect(visits, `${width} ${climb} ${relief}`).toHaveLength(spurs);
          const { stock, expected } = holeOf(slot, 6, { climb }, relief);
          const loops = finishedLoops({ contour: slot, kind: 'inside', toolDiameter: 6, relief });
          expect(disagree(stock, expected, loops).cells, `${width} ${climb} ${relief}`).toBe(0);
        }
      }
    }
  });

  it('a spike exactly as wide as the cutter, where the loop the cutter walks has a whisker of no width: the whisker is cut and is in the result', () => {
    // a star-shaped polygon (seed 777, case 181 of the random sweep) with a spike about 3.0 mm wide at 3 mm: the
    // erosion leaves a hairline whisker, which the cutter walks out and back – and which an offset of the region
    // drops (the loop crosses itself there): 142.70 mm² against the 145.48 the band along the loop gives
    const spike = poly(
      [9.437641, 0],
      [13.680148, 2.282813],
      [10.682158, 3.66719],
      [2.533712, 1.371176],
      [3.952082, 3.076029],
      [8.29257, 9.008132],
      [6.230931, 9.537151],
      [2.067572, 4.713589],
      [3.762991, 14.859714],
      [0.470824, 5.682003],
      [-0.201983, 2.437566],
      [-1.367359, 5.399577],
      [-1.386277, 3.160392],
      [-2.172651, 3.32549],
      [-4.485162, 4.872184],
      [-7.583367, 5.902371],
      [-6.233923, 3.373631],
      [-2.466803, 0.846855],
      [-11.241969, 1.875953],
      [-14.825908, 0],
      [-7.930173, -1.323312],
      [-9.718961, -3.336524],
      [-13.425283, -7.2654],
      [-3.643821, -2.836099],
      [-8.538512, -9.275297],
      [-4.094843, -6.267625],
      [-2.109769, -4.809789],
      [-3.224291, -12.732436],
      [-1.220488, -14.729094],
      [0.846331, -10.213692],
      [1.532839, -6.053043],
      [6.067564, -13.832653],
      [4.806774, -7.357315],
      [1.829874, -1.987773],
      [10.594931, -8.246366],
      [11.435921, -6.188811],
      [6.691355, -2.297145],
      [8.841033, -1.475307],
    );
    const { stock, expected } = holeOf(spike, 3, { climb: false });
    const loops = finishedLoops({ contour: spike, kind: 'inside', toolDiameter: 3 });
    expect(disagree(stock, expected, loops).cells).toBe(0);
    const regionOnly = offsetPolygons(offsetPolygons([ccw(spike.points)], -1.5), 1.5);
    expect(areaOf(loops) - areaOf(regionOnly)).toBeGreaterThan(2);
    expect(disagree(stock, expected, regionOnly).cells).toBeGreaterThan(20);
  });

  it('an arm too narrow for the cutter is not cut, and its corners get no spur', () => {
    const arm = poly([0, 0], [40, 0], [40, 30], [25, 30], [25, 40], [20, 40], [20, 30], [0, 30]);
    const { stock, expected } = holeOf(arm, 6, {}, 'dogbone');
    const loops = finishedLoops({
      contour: arm,
      kind: 'inside',
      toolDiameter: 6,
      relief: 'dogbone',
    });
    expect(disagree(stock, expected, loops).cells).toBe(0);
    // the arm (5 wide) is out of the hole: the result stops where the round nose of the cutter has gone into its
    // mouth – a disc of 3 centred at (22.5, 28.3) fits and reaches y = 31.3 – and nowhere near its end at y = 40
    expect(Math.max(...loops.flat().map((p) => p.y))).toBeLessThan(32);
  });
});

describe('the finished part is what the program leaves – pocket', () => {
  const pocket = rectangle(0, 0, 40, 40);
  const island = rectangle(15, 15, 10, 10);

  it('a pocket with an island: the island stands, the outer corners are rounded', () => {
    for (const allowance of [undefined, 0.3]) {
      const contours = [pocket, island];
      const operations = [
        { contour: 0, kind: 'pocket' as const },
        { contour: 1, kind: 'none' as const },
      ];
      const settings = oracleCut(4, { allowance });
      const stock = run(contours, operations, settings, box(pocket));
      const loops = finishedLoops({
        contour: pocket,
        kind: 'pocket',
        toolDiameter: 4,
        islands: islandsOf(contours)(0),
      });
      expect(disagree(stock, cutCells(stock), loops).cells).toBe(0);
      expect(loops).toHaveLength(2);
    }
  });

  it('a pocket with relief and an island: the spurs of the corners are in what the cutter cleared', () => {
    for (const relief of ['dogbone', 'tbone'] as const) {
      const contours = [rectangle(0, 0, 40, 30), island];
      const operations = [
        { contour: 0, kind: 'pocket' as const, relief },
        { contour: 1, kind: 'none' as const },
      ];
      const stock = run(contours, operations, oracleCut(4), box(contours[0]!), undefined, 0);
      const loops = finishedLoops({
        contour: contours[0]!,
        kind: 'pocket',
        toolDiameter: 4,
        relief,
        islands: islandsOf(contours)(0),
      });
      expect(disagree(stock, cutCells(stock), loops).cells).toBe(0);
      // the corners are cut past the walls
      expect(Math.min(...loops.flat().map((p) => p.x))).toBeLessThan(-0.5);
    }
  });

  it('what lies in a pocket is an island whatever is done to it: a drilled hole, an engraving – not an open line', () => {
    const drilled = {
      ...poly([8, 8], [12, 8], [12, 12], [8, 12]),
      circle: { cx: 10, cy: 10, r: 2 },
    };
    const engraving = rectangle(28, 28, 6, 6);
    const line: Contour = {
      closed: false,
      points: [
        { x: 5, y: 35 },
        { x: 12, y: 35 },
      ],
    };
    const contours = [pocket, drilled, engraving, line];
    const operations = [
      { contour: 0, kind: 'pocket' as const },
      { contour: 1, kind: 'drill' as const },
      { contour: 2, kind: 'on' as const },
      { contour: 3, kind: 'on' as const },
    ];
    const islands = islandsOf(contours)(0);
    expect(islands).toEqual([drilled.points, engraving.points]);
    // the moves of the pocket alone: they go round both, and the result has them as holes
    const stock = run(contours, operations, oracleCut(4), box(pocket), undefined, 0);
    const loops = finishedLoops({ contour: pocket, kind: 'pocket', toolDiameter: 4, islands });
    expect(disagree(stock, cutCells(stock), loops).cells).toBe(0);
    expect(loops).toHaveLength(3);
    // told of no islands, the result would be a plain rounded square – and is no longer what the pocket cuts
    const bare = finishedLoops({ contour: pocket, kind: 'pocket', toolDiameter: 4 });
    expect(bare).toHaveLength(1);
    expect(disagree(stock, cutCells(stock), bare).cells).toBeGreaterThan(100);
  });
});

describe('the spurs are the ones the program makes', () => {
  /** The spurs of a program, read from its moves alone: where the cutter goes to a corner's reach and from where */
  function visited(moves: readonly Move[], reaches: readonly Point[]) {
    const out = new Map<string, [Point, Point]>();
    let at: Point = { x: 0, y: 0 };
    for (const m of moves) {
      const to = { x: m.x ?? at.x, y: m.y ?? at.y };
      const reach = reaches.find((q) => Math.hypot(q.x - to.x, q.y - to.y) < 1e-6);
      if (reach && m.feed !== null) out.set(`${reach.x},${reach.y}`, [at, reach]);
      at = to;
    }
    return [...out.values()];
  }

  const cases: { name: string; contour: Contour; kind: 'inside' | 'outside'; relief: Relief }[] = [
    {
      name: 'a hole 40 × 20, dogbone',
      contour: rectangle(0, 0, 40, 20),
      kind: 'inside',
      relief: 'dogbone',
    },
    {
      name: 'a hole 40 × 20, tbone',
      contour: rectangle(0, 0, 40, 20),
      kind: 'inside',
      relief: 'tbone',
    },
    {
      name: 'a hole with an arm that is too narrow, dogbone',
      contour: poly([0, 0], [40, 0], [40, 30], [25, 30], [25, 40], [20, 40], [20, 30], [0, 30]),
      kind: 'inside',
      relief: 'dogbone',
    },
    {
      name: 'a notch of a part, dogbone',
      contour: poly([0, 0], [60, 0], [60, 40], [40, 40], [40, 25], [20, 25], [20, 40], [0, 40]),
      kind: 'outside',
      relief: 'dogbone',
    },
    {
      name: 'a notch of a part, tbone',
      contour: poly([0, 0], [60, 0], [60, 40], [40, 40], [40, 25], [20, 25], [20, 40], [0, 40]),
      kind: 'outside',
      relief: 'tbone',
    },
  ];
  for (const { name, contour, kind, relief } of cases) {
    it(`${name}: the corners the program goes into are the ones the result has a spur at`, () => {
      const settings = oracleCut(6);
      const path = toolpaths([contour], [{ contour: 0, kind, relief }], settings);
      const corners = reliefCorners(contour.points, kind, 3, relief);
      const spurs = visited(
        path.moves,
        corners.map((c) => c.reach),
      );
      // A spur that is made once per pass: the corners of the drawing that the program does not go into are
      // not in the list, and there are some in the arm's case
      expect(spurs.length).toBeGreaterThan(0);
      expect(spurs.length).toBeLessThanOrEqual(corners.length);
      const plain = finishedLoops({ contour, kind, toolDiameter: 6 });
      const bands = spurs.flatMap(([from, to]) => strokeLine([from, to], 3));
      const expected =
        kind === 'outside' ? subtractPolygons(plain, bands) : unitePolygons([...plain, ...bands]);
      const loops = finishedLoops({ contour, kind, toolDiameter: 6, relief });
      expect(areaOf(loops)).toBeCloseTo(areaOf(expected), 1);
      // the corners that are left out are really not visited: the result without them is the same
      expect(areaOf(loops)).not.toBeCloseTo(areaOf(plain), 1);
    });
  }

  it('the arm: exactly the four corners of the body are gone into, none of the arm', () => {
    const arm = poly([0, 0], [40, 0], [40, 30], [25, 30], [25, 40], [20, 40], [20, 30], [0, 30]);
    const path = toolpaths(
      [arm],
      [{ contour: 0, kind: 'inside', relief: 'dogbone' }],
      oracleCut(6),
    );
    const corners = reliefCorners(arm.points, 'inside', 3, 'dogbone');
    const spurs = visited(
      path.moves,
      corners.map((c) => c.reach),
    );
    // eight corners of the drawing turn inwards, only those of the body are reached by the loop
    expect(corners.length).toBeGreaterThan(spurs.length);
    expect(spurs).toHaveLength(4);
  });
});

describe('a part cut from the back', () => {
  it('is what the program leaves of the mirrored contour, and the mirror of what the front would leave', () => {
    const part = poly([0, 0], [50, 0], [50, 30], [30, 30], [30, 12], [10, 12], [10, 30], [0, 30]);
    const flip = { axis: 'x' as const, at: 60 };
    const [back] = flipContours([part], flip);
    // what the program makes of the mirrored contour is what the result says
    const { stock, expected } = partOf(back!, 6);
    const loops = finishedLoops({ contour: back!, kind: 'outside', toolDiameter: 6 });
    expect(disagree(stock, expected, loops).cells).toBe(0);
    // mirrored back, it is what the front makes (no relief: the offsets are symmetric)
    const front = finishedLoops({ contour: part, kind: 'outside', toolDiameter: 6 });
    const mirrored = loops.map((l) => l.map((p) => ({ x: 120 - p.x, y: p.y })));
    expect(areaOf(mirrored)).toBeCloseTo(areaOf(front), 2);
    expect(mirrored.flat().every((p) => toLoops(p, front) < 0.02)).toBe(true);
  });
});

describe('random drawings', () => {
  it('90 star-shaped polygons cut outside, inside or as a pocket, with any relief, cutter and direction: no cell disagrees', () => {
    // (the same sweep over 2 700 polygons – seeds 777, 4242 and 31337 – had no disagreement either, once the part of
    // an outside cut counted a piece that a relief cuts off; it found the whisker of the test above)
    const rand = seeded(777);
    let relieved = 0;
    let islanded = 0;
    for (let i = 0; i < 90; i++) {
      const kind = (['outside', 'inside', 'pocket'] as const)[i % 3]!;
      const contour = radialPolygon(
        rand,
        5 + Math.floor(rand() * 40),
        2 + rand() * 6,
        10 + rand() * 14,
      );
      const d = [2, 3, 4, 6, 8][Math.floor(rand() * 5)]!;
      const relief = rand() < 0.5 ? undefined : ((rand() < 0.5 ? 'dogbone' : 'tbone') as Relief);
      const climb = rand() < 0.5;
      const contours: Contour[] = [contour];
      const operations: Operation[] = [{ contour: 0, kind, relief }];
      if (kind === 'pocket') {
        for (let k = Math.floor(rand() * 3); k > 0; k--) {
          const a = rand() * 2 * Math.PI;
          const radius = rand() * 3;
          const x = Math.cos(a) * radius;
          const y = Math.sin(a) * radius;
          contours.push(
            rand() < 0.5 ? circle(x, y, 2 + rand() * 2) : rectangle(x - 1.5, y - 1.5, 3, 3),
          );
          operations.push({ contour: contours.length - 1, kind: 'none' });
          islanded++;
        }
      }
      if (relief) relieved++;
      const stock = run(
        contours,
        operations,
        oracleCut(d, { climb }),
        box(contour),
        undefined,
        kind === 'pocket' ? 0 : undefined,
      );
      const expected =
        kind === 'outside'
          ? partCells(stock, contour.points)
          : kind === 'inside'
            ? Uint8Array.from(reachedUncut(stock, rim(stock)), (o) => 1 - o)
            : cutCells(stock);
      const loops = finishedLoops({
        contour,
        kind,
        toolDiameter: d,
        relief,
        islands: kind === 'pocket' ? islandsOf(contours)(0) : undefined,
      });
      const off = disagree(stock, expected, loops);
      expect(off.cells, `#${i} ${kind} d ${d} ${relief ?? 'no relief'} climb ${climb}`).toBe(0);
    }
    expect(relieved).toBeGreaterThan(20);
    expect(islanded).toBeGreaterThan(5);
  });
});
