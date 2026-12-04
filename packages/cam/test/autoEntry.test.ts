import { describe, expect, it } from 'vitest';
import {
  circle,
  ellipse,
  rectangle,
  toolpaths,
  type Contour,
  type CutSettings,
  type Move,
  type Operation,
} from '../src';
import { boxOf, L_SHAPE, replay, report, settings, steepest } from './pocketSupport';

/**
 * `Operation.entry: 'auto'` – the helix wherever a helix hole fits, else the ramp, and then NO problem (decision 39
 * of the pocket strategy). Written BEFORE the feature, from the spec and from physics; every assertion is derived
 * from the spec text, never from the pocket branch of `toolpaths`.
 *
 * What it proves:
 *  - `auto` (with the strategy left as it is: the rings) is the explicit helix, byte for byte, wherever the hole of
 *    1.5 × the cutter fits; with the hole of 1.25 × where only that fits (the spec's order: 1.5, then 1.25, the first
 *    that fits wins); the ramp with no problem where neither fits or the cutter's path radius would be under 0.75 mm
 *    (the spec's "not worth a helix"); the hole keeps off the islands and the finishing allowance is part of the room.
 *  - the explicit choices are untouched: absent entry = `'ramp'`, `'helix'` still says `helix-too-big` where it does
 *    not fit (these cases are controls: they pass before the feature exists and must keep passing).
 *  - with `auto` the way into the material is a helix: the first move that goes below the surface is an arc, nothing
 *    goes straight down in the material (a pure-Z feed move removes nothing – the 1 mm step in the air above the
 *    surface does not count), and the spiral's steepest descent is the ramp angle's (+ 0.5°).
 *
 * What it cannot prove: the helix's own geometry beyond what `entry.test.ts` pins (that file is unchanged), a cut on
 * the machine, a real cutter's centre-cutting ability.
 *
 * **A reading of the spec, said so.** L3 asks that "the steepest descent of any feed move ≤ `rampAngle` + 0.5°" for
 * `auto` on a Ø35 pocket with the 6 mm cutter. With the RINGS strategy that cannot be: today's explicit helix on that
 * pocket already measures 7.3° (the ring of radius 2.5 is too short to ramp 2 mm at 5°: it goes down within its one
 * lap – 15.7 mm of path for 2 mm of depth), and `auto` is "today's helix". So the strict clause is asserted where it
 * can hold – the rings' 10 and 12 mm cutters (5.0° measured) and the SPIRAL for all three cutters, where only the helix
 * descends – and for the rings with the 6 mm cutter `auto` is held to what the explicit helix does (never steeper,
 * and byte-equal to it). The lead should read this as a question about the spec, not as a loosened test.
 *
 * Several of these fail until the feature exists: `entry: 'auto'` and `strategy` are unknown fields today, so
 * `toolpaths` ignores them (and `tsc` rejects them until the types are in) – the failures say that the program is the
 * ramp program, not a helix.
 */

const pocketOp = (extra: Partial<Operation> = {}): Operation => ({
  contour: 0,
  kind: 'pocket',
  ...extra,
});
const run = (contours: Contour[], extra: Partial<Operation>, s: CutSettings) =>
  toolpaths(contours, [pocketOp(extra)], s);
const same = (a: Move[], b: Move[]) => JSON.stringify(a) === JSON.stringify(b);
const arcsOf = (moves: Move[]) => moves.filter((m) => m.arc);
/** The path radius of the helix of a program (every turn has the same), or null where it has none */
const helixRadius = (moves: Move[]): number | null => {
  const a = arcsOf(moves)[0];
  return a ? Math.abs(a.arc!.i) : null;
};

const round35 = circle(30, 25, 35);

describe('auto – the rings strategy as it is today, entered by a helix where one fits', () => {
  // The pockets, the cutters, the finishing allowance: wherever the 1.5 × hole fits, `auto` IS the explicit helix
  const fits: [string, Contour, number][] = [
    ['circle Ø35', round35, 6],
    ['circle Ø35', round35, 10],
    ['circle Ø35', round35, 12],
    ['rectangle 60×40', rectangle(0, 0, 60, 40), 6],
    ['rectangle 60×40', rectangle(0, 0, 60, 40), 10],
    ['ellipse 50×30', ellipse(30, 25, 25, 15), 6],
    ['L-shape', L_SHAPE, 6],
    ['square 12×12', rectangle(0, 0, 12, 12), 6],
  ];

  it.each(fits.map(([name, shape, tool]) => ({ name, shape, tool })))(
    '$name, cutter $tool: the program is the explicit helix, byte for byte, with no problem',
    ({ shape, tool }) => {
      for (const allowance of [0, 0.4]) {
        for (const climb of [true, false]) {
          const s = settings(tool, { allowance, climb });
          const helix = run([shape], { entry: 'helix' }, s);
          // The control: the explicit helix fits here (nothing of the new feature is in this line)
          expect(helix.problems).toEqual([]);
          expect(arcsOf(helix.moves).length).toBeGreaterThan(0);
          const auto = run([shape], { entry: 'auto' }, s);
          expect(auto.problems, `allowance ${allowance}, climb ${climb}`).toEqual([]);
          expect(
            same(auto.moves, helix.moves),
            `allowance ${allowance}, climb ${climb}: auto is the explicit helix`,
          ).toBe(true);
        }
      }
    },
  );

  it('the helix is 1.5 × the cutter wide – the cutter goes on a circle of a quarter of its diameter – and turns the way climb asks', () => {
    for (const tool of [6, 10, 12]) {
      for (const climb of [true, false]) {
        const { moves, problems } = run(
          [round35],
          { entry: 'auto' },
          settings(tool, { depth: 12, climb }),
        );
        expect(problems).toEqual([]);
        const first = moves.findIndex((m) => m.arc);
        // Right after the approach (lift, rapid, 1 mm above, the step down to the surface)
        expect(first, `cutter ${tool}`).toBeGreaterThanOrEqual(0);
        expect(first).toBeLessThanOrEqual(6);
        const arc = moves[first]!.arc!;
        expect(Math.abs(arc.i)).toBeCloseTo(0.25 * tool, 9);
        expect(arc.j).toBeCloseTo(0, 9);
        // G3 (counter-clockwise) for climb, G2 for conventional – the helix's wall is the material that stays
        expect(arc.cw).toBe(!climb);
        expect(arcsOf(moves).every((m) => m.arc!.cw === !climb)).toBe(true);
      }
    }
  });

  it('where only the hole of 1.25 × the cutter fits, that one is bored (the spec tries 1.5 first, then 1.25)', () => {
    // 10 × 10, cutter 6, stepover 0.2: the rings are 3 and 4.2 mm from the wall (hand-checked: squares 4 × 4 and 1.6 × 1.6);
    // the helix needs the first ring's corner at least half the hole + 0.05 from the wall: 1.5 × → 9 wide → 4.55 > 4.2 no;
    // 1.25 × → 7.5 wide → 3.8 ≤ 4.2 yes, the cutter's path a circle of radius 0.75
    const square = [rectangle(0, 0, 10, 10)];
    const s = settings(6, { stepover: 0.2 });
    expect(run(square, { entry: 'helix' }, s).problems).toEqual([
      { contour: 0, code: 'helix-too-big' },
    ]);
    const narrow = run(square, { entry: 'helix', helixDiameter: 7.5 }, s);
    expect(narrow.problems).toEqual([]);
    const auto = run(square, { entry: 'auto' }, s);
    expect(auto.problems).toEqual([]);
    expect(helixRadius(auto.moves)).toBeCloseTo(0.75, 9);
    expect(same(auto.moves, narrow.moves)).toBe(true);
  });

  it('the finishing allowance is part of the room: the same pocket takes the narrow hole with 0.4 and the ramp with 1', () => {
    const square = [rectangle(0, 0, 10, 10)];
    // allowance 0.4: rings 3.4 and 4.6; 1.5 × needs 0.4 + 4.5 + 0.05 = 4.95 no; 1.25 × needs 0.4 + 3.75 + 0.05 = 4.2 yes
    const some = settings(6, { stepover: 0.2, allowance: 0.4 });
    const narrow = run(square, { entry: 'helix', helixDiameter: 7.5 }, some);
    expect(narrow.problems).toEqual([]);
    const auto = run(square, { entry: 'auto' }, some);
    expect(auto.problems).toEqual([]);
    expect(same(auto.moves, narrow.moves)).toBe(true);
    // allowance 1: only the ring 4 mm from the wall is left; 1.25 × needs 1 + 3.75 + 0.05 = 4.8
    const much = settings(6, { stepover: 0.2, allowance: 1 });
    expect(run(square, { entry: 'helix', helixDiameter: 7.5 }, much).problems).toEqual([
      { contour: 0, code: 'helix-too-big' },
    ]);
    const none = run(square, { entry: 'auto' }, much);
    expect(none.problems).toEqual([]);
    expect(none.moves.some((m) => m.arc)).toBe(false);
    expect(same(none.moves, run(square, {}, much).moves)).toBe(true);
  });

  it('where no hole fits it is the ramp program with NO problem – the explicit helix there still says helix-too-big', () => {
    const narrowSlot = [rectangle(0, 0, 8, 30)];
    const smallSquare = [rectangle(0, 0, 10, 10)];
    for (const shape of [narrowSlot, smallSquare]) {
      const s = settings(6);
      const ramp = run(shape, {}, s);
      expect(ramp.problems).toEqual([]);
      // controls: the explicit ramp is the absent entry, the explicit helix does not fit
      expect(same(run(shape, { entry: 'ramp' }, s).moves, ramp.moves)).toBe(true);
      expect(run(shape, { entry: 'helix' }, s).problems).toEqual([
        { contour: 0, code: 'helix-too-big' },
      ]);
      const auto = run(shape, { entry: 'auto' }, s);
      expect(auto.problems).toEqual([]);
      expect(same(auto.moves, ramp.moves)).toBe(true);
    }
  });

  it('a path radius under 0.75 mm is not worth a helix: the 3 mm cutter bores (0.75, not under), the 2.5 mm cutter ramps', () => {
    const wide = [rectangle(0, 0, 40, 40)];
    // cutter 3: 1.5 × = 4.5 wide, path radius (4.5 − 3) / 2 = 0.75 – not under 0.75: a helix
    const three = settings(3);
    const bored = run(wide, { entry: 'auto' }, three);
    expect(bored.problems).toEqual([]);
    expect(helixRadius(bored.moves)).toBeCloseTo(0.75, 9);
    expect(same(bored.moves, run(wide, { entry: 'helix' }, three).moves)).toBe(true);
    // cutter 2.5: 1.5 × = 3.75 → 0.625; 1.25 × = 3.125 → 0.3125: both under – the ramp, and no problem though a helix would fit
    const small = settings(2.5);
    const explicit = run(wide, { entry: 'helix' }, small);
    expect(explicit.problems).toEqual([]);
    expect(arcsOf(explicit.moves).length).toBeGreaterThan(0);
    const auto = run(wide, { entry: 'auto' }, small);
    expect(auto.problems).toEqual([]);
    expect(arcsOf(auto.moves)).toEqual([]);
    expect(same(auto.moves, run(wide, {}, small).moves)).toBe(true);
  });

  it('keeps the hole off an island – and takes the ramp, with no problem, where an island leaves no room', () => {
    // The settings of entry.test.ts: 60 × 40 with a round island Ø20 in the middle, the helix fits beside it
    const s: CutSettings = settings(6, { depth: 6, stepdown: 3, rampAngle: 10, climb: false });
    const withIsland = [rectangle(0, 0, 60, 40), circle(30, 20, 20)];
    const helix = run(withIsland, { entry: 'helix' }, s);
    expect(helix.problems).toEqual([]);
    expect(arcsOf(helix.moves).length).toBeGreaterThan(0);
    const auto = run(withIsland, { entry: 'auto' }, s);
    expect(auto.problems).toEqual([]);
    expect(same(auto.moves, helix.moves)).toBe(true);
    // An island that leaves only the corners: the explicit helix says helix-too-big, auto takes the ramp without a word
    const corners = [rectangle(0, 0, 40, 40), circle(20, 20, 34)];
    expect(run(corners, { entry: 'helix' }, s).problems).toEqual([
      { contour: 0, code: 'helix-too-big' },
    ]);
    const quiet = run(corners, { entry: 'auto' }, s);
    expect(quiet.problems).toEqual([]);
    expect(same(quiet.moves, run(corners, {}, s).moves)).toBe(true);
  });

  it('the explicit choices stay what they were: absent entry = ramp; absent strategy = rings, byte for byte', () => {
    for (const shape of [round35, rectangle(0, 0, 60, 40), ellipse(30, 25, 25, 15)]) {
      const s = settings(6, { allowance: 0.4 });
      const absent = run([shape], {}, s);
      expect(same(run([shape], { entry: 'ramp' }, s).moves, absent.moves)).toBe(true);
      expect(same(run([shape], { strategy: 'rings' }, s).moves, absent.moves)).toBe(true);
      expect(run([shape], { strategy: 'rings' }, s).problems).toEqual(absent.problems);
    }
  });
});

/** What a program does on its way into the material, as the replay sees it (the Ø35 pocket, depth 12, the ramp angle of the spec, 5°) */
function entryReport(moves: Move[], tool: number) {
  const rep = replay(moves, tool, boxOf(round35.points), 0.5);
  const firstDown = rep.steps.find((s) => s.move.feed !== null && s.to.z < -1e-9);
  const pureZRemoved = rep.steps
    .filter((s) => s.pureZ && s.move.feed !== null)
    .reduce((sum, s) => sum + s.removed, 0);
  return { rep, firstDownIsArc: !!firstDown?.move.arc, pureZRemoved, steep: steepest(rep) };
}

describe('auto – no vertical plunge into the material (Ø35 pocket, depth 12, ramp angle 5°)', () => {
  const s = (tool: number, extra: Partial<CutSettings> = {}) =>
    settings(tool, { depth: 12, rampAngle: 5, ...extra });

  describe.each([6, 10, 12])('cutter %d, rings', (tool) => {
    it('starts with a helix, makes no problem, and no pure-Z feed move removes material', () => {
      const { moves, problems } = run([round35], { entry: 'auto' }, s(tool));
      expect(problems).toEqual([]);
      const got = entryReport(moves, tool);
      expect(got.firstDownIsArc, 'the first move below the surface is a helix turn').toBe(true);
      // Today the innermost ring is a point and the cutter goes down on it nearly straight (0.046 mm³ at most per program)
      expect(got.pureZRemoved).toBe(0);
    });

    it('goes down no steeper than the explicit helix does – and for the 10 and 12 mm cutters no steeper than the ramp angle + 0.5°', () => {
      const auto = entryReport(run([round35], { entry: 'auto' }, s(tool)).moves, tool);
      const helix = entryReport(run([round35], { entry: 'helix' }, s(tool)).moves, tool);
      report(
        `Ø35 cutter ${tool}, rings: steepest descent auto ${auto.steep.angle.toFixed(1)}° (explicit helix ${helix.steep.angle.toFixed(1)}°)`,
      );
      expect(auto.steep.angle).toBeLessThanOrEqual(helix.steep.angle + 1e-9);
      // The strict clause of the spec, where it can hold with rings (see the header: the 6 mm cutter's short ring goes down at 7.3°)
      if (tool !== 6) expect(auto.steep.angle).toBeLessThanOrEqual(5 + 0.5);
    });
  });

  describe.each([6, 10, 12])('cutter %d, spiral', (tool) => {
    it('starts with a helix, makes no problem, never plunges and goes down at most at the ramp angle + 0.5°', () => {
      const { moves, problems } = run([round35], { entry: 'auto', strategy: 'spiral' }, s(tool));
      expect(problems).toEqual([]);
      const got = entryReport(moves, tool);
      expect(got.firstDownIsArc).toBe(true);
      expect(got.pureZRemoved).toBe(0);
      report(`Ø35 cutter ${tool}, spiral: steepest descent ${got.steep.angle.toFixed(1)}°`);
      expect(got.steep.angle).toBeLessThanOrEqual(5 + 0.5);
      // Only a helix goes down: every feed move that ends below the surface and is lower than it began is a turn of an arc
      const downs = got.rep.steps.filter(
        (x) => x.move.feed !== null && x.to.z < x.from.z - 1e-9 && x.to.z < -1e-9,
      );
      expect(downs.length).toBeGreaterThan(0);
      expect(downs.every((x) => !!x.move.arc)).toBe(true);
    });
  });
});
