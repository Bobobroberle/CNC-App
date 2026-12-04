import { describe, expect, it } from 'vitest';
import {
  PROBLEM_EFFECT,
  circle,
  rectangle,
  toGcode,
  toolpaths,
  type Contour,
  type CutSettings,
  type Move,
  type Operation,
  type Relief,
} from '../src';
import { simulate } from './support';
import {
  SHAPES,
  THIN_U,
  boxOf,
  compareStocks,
  dumbbell,
  engagement,
  nestOf,
  rapidMm,
  reachProblems,
  regionProblems,
  replay,
  report,
  retractEvents,
  retractIndices,
  retractsInText,
  settings,
  steepest,
  xyRapids,
  xyRapidsAbove,
  zRises,
  type PocketShape,
  type Replay,
} from './pocketSupport';

/**
 * `Operation.strategy: 'spiral'` for a pocket – judged from the SPEC (decisions 40 and 41 of the pocket strategy) and
 * from plain geometry, written BEFORE the feature, by an author who did not read the pocket branch of `toolpaths`
 * (only `helixWalk`, `helixHole` and `pocketRings` were read: the spec names them as the pieces the spiral reuses).
 * Nothing here asks how a spiral was made; everything asks what the cutter did to a block of stock.
 *
 * What it proves (L4–L7 of the spec's verification list; the numbers refer to it):
 *  - L4, the equivalence battery: for ten drawings (circle Ø35 and Ø20, rectangle, square, slot, ellipse, rounded
 *    rectangle, L, U, star, and two thin stars whose points make a ring-to-ring blend cut across a wall) × cutters ×
 *    finishing allowance {0, 0.4} × climb {true, false} × entry {auto, ramp, helix, plunge} × relief {none, dogbone}
 *    where it applies, the spiral leaves the SAME stock as the rings (a heightmap replay, cell by cell: at most
 *    max(3, 0.2 % of the touched cells) differ – the rim's half cell), leaves nothing uncut inside the cutter's reach
 *    (an absolute check from the drawn polygon, a squared distance transform – no ring of the library is used), cuts
 *    nothing outside the drawn wall (no relief), puts the cutter nowhere outside the box of the pocket, makes no
 *    rapid with the cutter in material, records exactly the problems the rings record for the same entry, and keeps
 *    the cutter's centre in the allowed region (inside the drawn pocket, a radius + allowance from its wall – a radius
 *    for the finishing pass) at every sample of every cutting move and of every move below the surface.
 *  - L5, the lifts: where every blend, link and return line is bound to succeed (convex drawings) the spiral takes the
 *    cutter out of the material exactly once at the end, and once more before the finishing pass if there is an
 *    allowance; z never rises anywhere else; the rapid XY moves are the approaches and no others. For the headline
 *    Ø35 pocket at depth 12 and the cutters 6, 10 and 12 the rapid travel is below the rings' (reported), every level is
 *    cut at its own constant z for at least 95 % of the length of its rings (hand-computed radii), the helix of each
 *    level starts where the one above ended (`from`) and its pitch is at most the stepdown.
 *  - L6, the ineligible: an island, a level of two loops (a dumbbell, a thin U) – the program is the rings program
 *    byte for byte plus exactly one `spiral-not-possible` (`PROBLEM_EFFECT`: `cut-differently`); `strategy: 'rings'`
 *    and an absent strategy never record it, nor does an eligible spiral.
 *  - L7, continuity and order (see the reading below): the laps of a smooth drawing are at most 2 mm apart and the only
 *    longer feed moves are the return lines to the next level's helix; a circle's rings are walked from the innermost
 *    outwards (radius never falls within a level), all the way round in the sense `climb` asks.
 *  - The judges themselves (section 0): `replay` equals `support.simulate` cell for cell; every check is shown to flag
 *    a program that is wrong in exactly its way; the rings pass them; the hand formula for the ring radii agrees with
 *    the library's number of rings.
 *
 * What it cannot prove: the real chip load (the engagement is a heightmap estimate: the strip a flat move takes,
 * its area over its length), a real cutter's shape (a flat cylinder, 0.02 mm under its size, as in every test of the
 * library), the machine; that a program is the shortest or the best; the relief cases only through the stock, the
 * region check does not apply to them (a relief goes past the wall by design).
 *
 * **Readings of the spec, said so.**
 *  - L7's "no two consecutive cutting positions more than 2 mm apart" is asserted for the SMOOTH drawings only
 *    (circle Ø35 and Ø20, ellipse, cutter 6, `auto`): a rectangle's wall is one 60 mm move. It counts the straight,
 *    flat feed moves (arcs are the helix and are excluded); at most `levels − 1` may be longer – the return lines at
 *    the floor – and each must lead to the start of the next level's helix. The rings program's own laps are first
 *    held to the same 2 mm (a precondition, so a failure of the spiral is the spiral's).
 *  - L7's "p95 of the radial engagement ≤ 3.3 mm for Ø35/6" cannot be asserted as an absolute: the rings themselves
 *    measure 3.40 mm with this heightmap metric (the fresh area of a move over its length – the corners of a chord
 *    polygon and the turn of a helix add to the nominal 2.4 mm). The bound is therefore RELATIVE, against the rings with
 *    the same entry, and only where the comparison is fair: for the circle Ø35 with the 6 mm cutter and no allowance the
 *    spiral's p95 is at most 1.10 × the rings' (+ 0.05 mm: the spec's "within 10 %"), for any other pocket of four rings
 *    or more 1.75 ×; for a pocket of one to three rings only the cap of 1.2 × the cutter's diameter holds, because
 *    its innermost ring is a slot that the spiral cuts flat after one helix where the rings take most of it on their
 *    ramps, which are not flat moves (3.8 × on a stadium 11 mm wide with a 7.5 mm cutter). The numbers were set from a
 *    stand-in spiral written from the spec (worst 1.45 ×) – read them as "no worse than the spec's design", not as a limit
 *    the spec states.
 *  - The problems list of an eligible spiral is taken to be the rings' list for the same entry (`helix-too-big` where an
 *    explicit helix does not fit, nothing for `auto`): the spec says nothing else is recorded.
 *  - The way back from a level's last ring to the next level's helix is "a straight line at the floor level `from`" in the spec;
 *    whether it is cut at feed or travelled in a rapid is not said, so the tests count only the sideways rapids AT THE
 *    CLEARANCE PLANE (`xyRapidsAbove`: the approaches after a lift) and look for a lift to the clearance plane, not for a rapid.
 *  - The ramp angle (+ 0.5°) is asserted for everything before the finishing pass. The finishing pass is today's `loopWalk`
 *    and goes down the full depth within one lap of the wall ring (measured on today's rings program, Ø35, depth 12,
 *    allowance 0.4: 7.5°, 8.7° and 9.4° for the cutters 6, 10 and 12), which the spec says stays as it is.
 *  - The lift bound for the non-convex drawings is the spec's worst case (a lift for every ring-to-ring transition of every
 *    level, one per way back to a helix, the two at the end), not "no more than the rings": a thin star whose every blend
 *    fails would lift more often than the rings do.
 *  - **Where the numbers come from, said plainly:** every threshold below that is not the spec's – the 1.75 ×, the 1.2 × the cutter, the
 *    "4 of 200" of the property test, the minimum places per wall in `climbOracle` – was calibrated on a stand-in spiral that
 *    the author of the tests wrote from the spec (kept outside the repository, 103 of the 110 tests of this file and all
 *    of the other three pass on it); it is no implementation and no oracle of the spec. A RELIEF with the spiral was never run
 *    against any spiral – the stand-in has none – so the relief cases rest on the reading of the spec alone.
 *  - The strategy is no better than the rings at one thing, and the tests do not ask it to be: where the RINGS leave a
 *    ridge (see `spiralProperty.test.ts`) nothing is held against the spiral that its stock equals. The battery's stepover
 *    is 0.4, where the rings leave none.
 *  - The convex drawings carry the exact lift counts because for a convex allowed region every convex combination of two
 *    allowed points is allowed, so no verification can fail; the non-convex ones (L, U, stars) are held only to "no
 *    more retracts than the rings".
 *
 * Several tests fail until the feature exists: `strategy` is an unknown field today, so `toolpaths` makes the rings
 * (a lift after every ring, a ramp or helix per ring, no spiral) – the failures say that, not that a number is a
 * little off. The judges and the equivalence checks pass today (the rings equal themselves): they are the net the
 * implementation is let through.
 */

// ---- the programs ------------------------------------------------------------------------------------------

type Entry = 'auto' | 'ramp' | 'helix' | 'plunge';
const ENTRIES: Entry[] = ['auto', 'ramp', 'helix', 'plunge'];

const pocket = (extra: Partial<Operation> = {}): Operation => ({
  contour: 0,
  kind: 'pocket',
  ...extra,
});
const rings = (c: Contour, extra: Partial<Operation>, s: CutSettings) =>
  toolpaths([c], [pocket(extra)], s);
const spiral = (c: Contour, extra: Partial<Operation>, s: CutSettings) =>
  toolpaths([c], [pocket({ ...extra, strategy: 'spiral' })], s);
const text = (moves: Move[], s: CutSettings) =>
  toGcode(moves, { name: 'spiral', rpm: 18000, safeZ: s.safeZ });
const same = (a: Move[], b: Move[]) => JSON.stringify(a) === JSON.stringify(b);

const RES = 0.5;
/** The box of the pocket – and, where a relief may cut past a corner, a cutter's width more on every side */
const areaOf = (shape: PocketShape, tool: number, relief: boolean) => {
  const b = boxOf(shape.contour.points);
  const m = relief ? tool : 0;
  return { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m };
};
const view = (moves: Move[], shape: PocketShape, tool: number, relief: boolean) =>
  replay(moves, tool, areaOf(shape, tool, relief), RES);

/** Levels of the spec's `passDepths` for the depths used here (a multiple of the stepdown): z = −stepdown, −2·stepdown … −depth */
const levelZs = (depth: number, stepdown: number) =>
  Array.from(
    { length: Math.ceil(depth / stepdown - 1e-9) },
    (_, k) => -Math.min((k + 1) * stepdown, depth),
  );

/**
 * What the rings leave, for one drawing – the reference every spiral of the battery is held to (made once per drawing,
 * cutter, allowance and relief with the ramp, the entry of today; the engagement is read per entry, because a plunge or
 * a helix changes the strip the first laps take)
 */
const ringsCache = new Map<string, { rep: Replay }>();
function ringsOf(shape: PocketShape, tool: number, allowance: number, relief: Relief | undefined) {
  const key = `${shape.name}|${tool}|${allowance}|${relief ?? '-'}`;
  let got = ringsCache.get(key);
  if (!got) {
    const made = rings(shape.contour, relief ? { relief } : {}, settings(tool, { allowance }));
    got = { rep: view(made.moves, shape, tool, relief !== undefined) };
    ringsCache.set(key, got);
  }
  return got;
}

// ---- 0. the judges are not blind ---------------------------------------------------------------------------

describe('the judges – shown on known programs before they judge a spiral', () => {
  const tool = 6;
  const round = SHAPES[0]!; // circle Ø35 at (30, 25)
  const s = settings(tool);
  const base = rings(round.contour, {}, s);

  it('replay equals support.simulate cell for cell on a real program (what replay adds is only bookkeeping)', () => {
    const area = areaOf(round, tool, false);
    const mine = replay(base.moves, tool, area, RES);
    const theirs = simulate(base.moves, tool, area, { x: 0, y: 0, z: 5 }, RES);
    expect(mine.nx).toBe(theirs.nx);
    expect(mine.ny).toBe(theirs.ny);
    let differing = 0;
    for (let k = 0; k < mine.height.length; k++) {
      if (Math.abs(mine.height[k]! - theirs.height[k]!) > 1e-9) differing++;
    }
    expect(differing).toBe(0);
    expect(mine.collisions.length).toBe(theirs.collisions.length);
  });

  it('the rings pass the absolute oracle on every drawing of the battery (so a failure of a spiral is the spiral)', () => {
    for (const shape of SHAPES) {
      for (const tl of shape.tools) {
        for (const allowance of [0, 0.4]) {
          for (const relief of shape.corners ? [undefined, 'dogbone' as const] : [undefined]) {
            const made = rings(
              shape.contour,
              relief ? { relief } : {},
              settings(tl, { allowance }),
            );
            const rep = view(made.moves, shape, tl, relief !== undefined);
            const label = `${shape.name}, cutter ${tl}, allowance ${allowance}, relief ${relief ?? 'none'}`;
            expect(
              reachProblems(rep, shape.contour.points, tl, 6, relief !== undefined),
              label,
            ).toEqual([]);
            if (!relief) {
              expect(
                regionProblems(rep, made.moves, shape.contour.points, tl, allowance),
                label,
              ).toEqual([]);
            }
          }
        }
      }
    }
  });

  it('reachProblems says what is wrong: too shallow, too wide, outside the box, a rapid in material', () => {
    const area = areaOf(round, tool, false);
    const polygon = round.contour.points;
    // too shallow: a program for depth 5 judged against depth 6 leaves everything 1 mm high
    const shallow = replay(
      rings(round.contour, {}, settings(tool, { depth: 5 })).moves,
      tool,
      area,
      RES,
    );
    expect(reachProblems(shallow, polygon, tool, 6).join(' ')).toMatch(/not cut to -6/);
    // too wide: the program of a Ø40 pocket reaches past the wall of the Ø35
    const wide = replay(rings(circle(30, 25, 40), {}, s).moves, tool, area, RES);
    const wrong = reachProblems(wide, polygon, tool, 6).join(' ');
    expect(wrong).toMatch(/outside/);
    // a rapid down into material at the middle of the pocket after the first twenty moves
    const bad = [...base.moves.slice(0, 20), { x: 30, y: 25, z: -3, feed: null } as Move];
    const crash = replay(bad, tool, area, RES);
    expect(reachProblems(crash, polygon, tool, 6).join(' ')).toMatch(
      /rapid with the cutter in material/,
    );
  });

  it('regionProblems flags a program that is shifted 1.5 mm towards the wall', () => {
    const shifted = base.moves.map((m) => (m.x === undefined ? m : { ...m, x: m.x + 1.5 }));
    const rep = replay(shifted, tool, areaOf(round, tool, false), RES);
    const got = regionProblems(rep, shifted, round.contour.points, tool, 0);
    expect(got.length).toBeGreaterThan(0);
    expect(got[0]).toMatch(/from the wall|beyond the wall/);
  });

  it('compareStocks sees a different depth and ignores a different way to the same stock', () => {
    const area = areaOf(round, tool, false);
    const full = replay(base.moves, tool, area, RES);
    expect(compareStocks(full, replay(base.moves, tool, area, RES)).differing).toBe(0);
    const shallow = replay(
      rings(round.contour, {}, settings(tool, { depth: 4 })).moves,
      tool,
      area,
      RES,
    );
    expect(compareStocks(full, shallow).differing).toBeGreaterThan(500);
    // the same stock by another route: a closer stepover and a plunge – the rim may differ by a cell or two
    const other = replay(
      rings(round.contour, { entry: 'plunge' }, settings(tool, { stepover: 0.3 })).moves,
      tool,
      area,
      RES,
    );
    const d = compareStocks(full, other);
    expect(d.differing).toBeLessThanOrEqual(Math.max(3, Math.ceil(0.002 * d.touched)));
  });

  it('engagement grows with the stepover (a program that cuts a wider strip reads wider)', () => {
    const area = areaOf(round, tool, false);
    const narrow = engagement(
      replay(rings(round.contour, {}, settings(tool, { stepover: 0.2 })).moves, tool, area, RES),
    );
    const wide = engagement(
      replay(rings(round.contour, {}, settings(tool, { stepover: 0.6 })).moves, tool, area, RES),
    );
    report(`engagement p95: stepover 0.2 → ${narrow.p.toFixed(2)}, 0.6 → ${wide.p.toFixed(2)}`);
    expect(wide.p).toBeGreaterThan(1.8 * narrow.p);
    expect(narrow.moves).toBeGreaterThan(20);
  });

  it('the lift counters read the rings program the way it is built: one lift per ring, each followed by one XY rapid', () => {
    // 7 rings of the Ø35 pocket with the 6 mm cutter (14.5, 12.1, 9.7, 7.3, 4.9, 2.5, 0.1 by hand), each cut to depth before the next
    expect(nestOf(round.contour, s).rings).toBe(7);
    expect(retractEvents(base.moves, 5)).toBe(7);
    expect(xyRapids(base.moves)).toBe(7);
    // z only rises where the cutter is lifted out (the ramp's few-millionth jitter is no rise)
    expect(zRises(base.moves)).toEqual(retractIndices(base.moves, 5));
    // and the text twin agrees with the moves
    expect(retractsInText(text(base.moves, s), 5)).toBe(7);
  });

  it('the hand formula for the rings of a circle agrees with the library on the number of rings', () => {
    for (const [tl, allowance] of [
      [6, 0],
      [6, 0.4],
      [10, 0],
      [10, 0.4],
      [12, 0],
      [12, 0.4],
    ] as const) {
      expect(
        nestOf(round.contour, settings(tl, { allowance })).rings,
        `cutter ${tl}, allowance ${allowance}`,
      ).toBe(ringRadii(17.5, tl, allowance, 0.4).length);
    }
    expect(ringRadii(17.5, 6, 0, 0.4).map((r) => Math.round(r * 10) / 10)).toEqual([
      14.5, 12.1, 9.7, 7.3, 4.9, 2.5, 0.1,
    ]);
  });

  it('the drawings that cannot be a spiral are not a simple nest, the ones of the battery all are', () => {
    for (const allowance of [0, 0.4]) {
      expect(nestOf(dumbbell(), settings(6, { allowance })).simple, `dumbbell ${allowance}`).toBe(
        false,
      );
      expect(nestOf(THIN_U, settings(6, { allowance })).simple, `thin U ${allowance}`).toBe(false);
      for (const shape of SHAPES) {
        for (const tl of shape.tools) {
          expect(
            nestOf(shape.contour, settings(tl, { allowance })).simple,
            `${shape.name}, cutter ${tl}, allowance ${allowance}`,
          ).toBe(true);
        }
      }
    }
  });
});

/** The radii of the rings of a circle of radius `R` by hand: the wall ring a cutter radius (and the allowance) inside, then `stepover × cutter` inwards while there is something left */
function ringRadii(R: number, tool: number, allowance: number, stepover: number): number[] {
  const out: number[] = [];
  for (let r = R - tool / 2 - allowance; r > 1e-9; r -= stepover * tool) out.push(r);
  return out;
}

// ---- L4. the equivalence battery ---------------------------------------------------------------------------

const cases = SHAPES.flatMap((shape) => shape.tools.map((tool) => ({ shape, tool })));

describe('L4 – the spiral leaves the stock the rings leave, and stays where the cutter may', () => {
  describe.each(cases)('$shape.name, cutter $tool', ({ shape, tool }) => {
    describe.each([0, 0.4])('allowance %s', (allowance) => {
      const reliefs: (Relief | undefined)[] = shape.corners ? [undefined, 'dogbone'] : [undefined];
      it.each(reliefs.map((relief) => ({ relief, name: relief ?? 'none' })))(
        'relief $name: stock, reach, region, lifts and engagement – climb × entry',
        ({ relief }) => {
          const polygon = shape.contour.points;
          const hasRelief = relief !== undefined;
          const ref = ringsOf(shape, tool, allowance, relief);
          const exact = shape.name === 'circle Ø35' && tool === 6 && allowance === 0 && !hasRelief;
          // How wide a strip a lap may take. For a pocket of four rings or more: relative to the rings with the SAME entry – the
          // spec's "within 10 % of the rings'" for the pocket it names, 1.75 × elsewhere (a stand-in spiral written from the spec
          // measured up to 1.45 × on the pockets of the battery and the property test). For a pocket of one to three rings no
          // comparison is fair: its innermost ring is a slot that the spiral cuts flat at every level after one helix, where the
          // rings take most of it on their ramps (which are not flat moves and not counted) – 3.8 × on a 11 mm stadium with a
          // 7.5 mm cutter. There only the cap holds: never more than 1.2 × the cutter's diameter – a lap cannot take more than
          // the whole cutter (the 20 % are the metric's: the end cap of a short move into fresh stock counts as strip), and a
          // link or a return line that cuts through uncut stock at full width would come to it.
          const manyRings = nestOf(shape.contour, settings(tool, { allowance })).rings >= 4;
          const factor = exact ? 1.1 : 1.75;
          for (const climb of [true, false]) {
            for (const entry of ENTRIES) {
              const label = `climb ${climb}, entry ${entry}`;
              const s = settings(tool, { allowance, climb });
              const extra: Partial<Operation> = { entry, ...(relief ? { relief } : {}) };
              const sp = spiral(shape.contour, extra, s);
              const rg = rings(shape.contour, extra, s);
              // the problems are the rings' for the same entry – nothing is recorded for an eligible pocket
              expect(sp.problems, `${label}: problems`).toEqual(rg.problems);
              const rep = view(sp.moves, shape, tool, hasRelief);
              const same95 = engagement(view(rg.moves, shape, tool, hasRelief)).p;
              const bound = manyRings ? Math.min(1.2 * tool, factor * same95 + 0.05) : 1.2 * tool;
              // absolute: the drawn polygon alone says what must be cut and what must not
              expect(
                reachProblems(rep, polygon, tool, s.depth, hasRelief),
                `${label}: reach`,
              ).toEqual([]);
              // relative: the rings' stock, cell by cell
              const diff = compareStocks(rep, ref.rep);
              expect(
                diff.differing,
                `${label}: cells that differ from the rings' stock (of ${diff.touched} touched): ${JSON.stringify(diff.first)}`,
              ).toBeLessThanOrEqual(Math.max(3, Math.ceil(0.002 * diff.touched)));
              // the cutter's centre stays in the allowed region, blends, links and return lines included
              if (!hasRelief) {
                expect(
                  regionProblems(rep, sp.moves, polygon, tool, allowance, s.safeZ),
                  `${label}: region`,
                ).toEqual([]);
              }
              // the engagement does not exceed the rings' by more than the bound
              const eng = engagement(rep);
              expect(
                eng.p,
                `${label}: p95 of the radial engagement ${eng.p.toFixed(2)} against the rings' ${same95.toFixed(2)}`,
              ).toBeLessThanOrEqual(bound);
              // no straight plunge into material (the ramp and the helix are what goes down), except where one is asked for
              if (entry !== 'plunge') {
                const plunged = rep.steps
                  .filter((x) => x.pureZ && x.move.feed !== null && x.to.z < -1e-9)
                  .reduce((sum, x) => sum + x.removed, 0);
                expect(
                  plunged,
                  `${label}: material removed by pure-Z feed moves, mm³`,
                ).toBeLessThan(0.5);
              }
              // the lifts
              const lifts = retractEvents(sp.moves, s.safeZ);
              if (shape.convex) {
                // Nothing can fail its verification in a convex pocket: one lift at the end, one more before the finishing pass
                expect(lifts, `${label}: lifts to safeZ`).toBe(allowance > 0 ? 2 : 1);
                expect(
                  xyRapidsAbove(sp.moves, s.safeZ),
                  `${label}: sideways rapids at the clearance plane are the approaches`,
                ).toBe(lifts);
                expect(zRises(sp.moves), `${label}: z rises only at the lifts`).toEqual(
                  retractIndices(sp.moves, s.safeZ),
                );
              } else {
                // The spec's worst case: a lift for every transition between two rings at every level, one for every way back
                // to a level's helix – which is what a pocket whose every blend fails comes to – and the two at the end
                const levelsN = Math.ceil(s.depth / s.stepdown - 1e-9);
                const ringsN = nestOf(shape.contour, s).rings;
                expect(lifts, `${label}: lifts to safeZ`).toBeLessThanOrEqual(levelsN * ringsN + 2);
                expect(lifts).toBeGreaterThanOrEqual(1);
              }
            }
          }
        },
      );
    });
  });
});

// ---- L5. the lifts, the levels, the helix of every level ----------------------------------------------------

describe('L5 – the headline pocket: Ø35, depth 12, helix entry, one lift', () => {
  const round = circle(30, 25, 35);

  describe.each([6, 10, 12])('cutter %d', (tool) => {
    describe.each([0, 0.4])('allowance %s', (allowance) => {
      const s = settings(tool, { depth: 12, allowance });
      const sp = spiral(round, { entry: 'auto' }, s);
      const rg = rings(round, { entry: 'auto' }, s);
      const rep = replay(sp.moves, tool, boxOf(round.points), RES);
      const zs = levelZs(12, 2);
      const radii = ringRadii(17.5, tool, allowance, 0.4);

      it('takes the cutter out once at the end (twice with an allowance), and every sideways rapid is an approach', () => {
        expect(sp.problems).toEqual([]);
        const lifts = retractIndices(sp.moves, s.safeZ);
        expect(lifts.length).toBe(allowance > 0 ? 2 : 1);
        expect(xyRapidsAbove(sp.moves, s.safeZ)).toBe(lifts.length);
        expect(zRises(sp.moves)).toEqual(lifts);
        // the last one is the very last move
        expect(lifts.at(-1)).toBe(sp.moves.length - 1);
        if (allowance === 0) {
          // from the first cut to the lift at the end the cutter never goes up to the clearance plane. (Whether the way back to
          // the next level's helix is a feed move or a rapid at the floor is left open by the spec: both are allowed here.)
          const first = sp.moves.findIndex((m) => m.feed !== null);
          expect(
            sp.moves.slice(first, -1).every((m) => m.z === undefined || m.z < s.safeZ - 1e-9),
          ).toBe(true);
        }
        // the rings, on the other hand, lift after each of theirs
        expect(retractEvents(rg.moves, s.safeZ)).toBeGreaterThanOrEqual(radii.length);
        // and the result is a good pocket
        expect(reachProblems(rep, round.points, tool, 12)).toEqual([]);
      });

      it('travels less in rapids than the rings (reported)', () => {
        const mine = rapidMm(sp.moves);
        const theirs = rapidMm(rg.moves);
        report(
          `Ø35 cutter ${tool}, allowance ${allowance}: rapid mm spiral ${mine.toFixed(1)} against rings ${theirs.toFixed(1)}`,
        );
        expect(mine).toBeLessThan(theirs);
      });

      it('cuts every level at its own constant z for the length of all its rings, and the helix goes down no more than the stepdown a turn', () => {
        // the hand-computed rings: radii of the nest, a polygon of r has a perimeter of at most 2πr
        const lap = 2 * Math.PI * radii.reduce((sum, r) => sum + r, 0);
        const flatAt = (z: number) =>
          rep.steps
            .filter((x) => x.move.feed !== null && x.flat && Math.abs(x.from.z - z) < 1e-6)
            .reduce((sum, x) => sum + x.length, 0);
        for (const z of zs) {
          expect(
            flatAt(z),
            `level z ${z}: length cut flat, mm (rings add up to ${lap.toFixed(1)})`,
          ).toBeGreaterThanOrEqual(0.95 * lap);
        }
        // the helix turns: descending arcs, each one at most one stepdown lower than it began
        const turns = rep.steps.filter(
          (x) => x.move.arc && x.move.feed !== null && x.to.z < x.from.z - 1e-9,
        );
        expect(turns.length).toBeGreaterThanOrEqual(zs.length);
        for (const t of turns) expect(t.from.z - t.to.z).toBeLessThanOrEqual(2 + 1e-9);
        // and no feed move goes down anywhere else (a ring is cut at its level, a link at the floor) – but the finishing pass,
        // which ramps down along the wall from the surface as it always did
        const finishing = allowance > 0 ? retractIndices(sp.moves, s.safeZ)[0]! : Infinity;
        const downs = rep.steps.filter(
          (x) =>
            x.index < finishing &&
            x.move.feed !== null &&
            x.to.z < x.from.z - 1e-9 &&
            x.to.z < -1e-9,
        );
        expect(downs.every((x) => !!x.move.arc)).toBe(true);
        // The ramp angle holds up to the finishing pass; that pass is today's `loopWalk` and goes down 12 mm within one lap of the
        // wall ring (7.5°, 8.7° and 9.4° for the cutters 6, 10 and 12 – measured on today's rings program with the same allowance),
        // which the spec says stays as it is
        const body = { ...rep, steps: rep.steps.filter((x) => x.index < finishing) };
        expect(steepest(body).angle).toBeLessThanOrEqual(5 + 0.5);
      });

      it('starts the helix of every level where the level above ended (from, never the surface again)', () => {
        // a helix run = descending arcs one after the other; its first turn starts at `from`, its last ends at the level's z
        const runs: { from: number; to: number }[] = [];
        let inRun = false;
        for (const x of rep.steps) {
          const turn = !!x.move.arc && x.move.feed !== null && x.to.z < x.from.z - 1e-9;
          if (turn && !inRun) runs.push({ from: x.from.z, to: x.to.z });
          if (turn) runs[runs.length - 1]!.to = x.to.z;
          inRun = turn;
        }
        const starts = [0, ...zs.slice(0, -1)];
        expect(
          runs.map((r) => Math.round(r.from * 1e6) / 1e6),
          'where each helix begins',
        ).toEqual(starts);
        expect(
          runs.map((r) => Math.round(r.to * 1e6) / 1e6),
          'where each helix ends',
        ).toEqual(zs);
        // the helix is 1.5 × the cutter wide: the cutter's path a circle of a quarter of its diameter
        for (const x of rep.steps.filter((y) => y.move.arc)) {
          expect(Math.abs(x.move.arc!.i)).toBeCloseTo(0.25 * tool, 6);
        }
      });
    });
  });

  it('with the climb of the job the helix runs G3, with conventional G2, at every level', () => {
    for (const climb of [true, false]) {
      const moves = spiral(round, { entry: 'auto' }, settings(6, { depth: 12, climb })).moves;
      const arcs = moves.filter((m) => m.arc);
      expect(arcs.length).toBeGreaterThan(0);
      expect(arcs.every((m) => m.arc!.cw === !climb)).toBe(true);
    }
  });
});

// ---- L6. what cannot be a spiral is the rings, and says so --------------------------------------------------

describe('L6 – an island or a level of two loops: the rings program, and one spiral-not-possible', () => {
  const island = circle(30, 20, 20);
  const frame = rectangle(0, 0, 60, 40);
  const drawings: {
    name: string;
    contours: Contour[];
    ops: (strategy: Partial<Operation>) => Operation[];
  }[] = [
    {
      name: 'a pocket with an island',
      contours: [frame, island],
      ops: (extra) => [pocket(extra), { contour: 1, kind: 'none' }],
    },
    {
      name: 'a dumbbell (two loops from the second ring)',
      contours: [dumbbell()],
      ops: (extra) => [pocket(extra)],
    },
    {
      name: 'a thin U (two loops at its last ring)',
      contours: [THIN_U],
      ops: (extra) => [pocket(extra)],
    },
  ];

  it('the code is named, and it is a note, not a fault', () => {
    expect(PROBLEM_EFFECT['spiral-not-possible']).toBe('cut-differently');
  });

  describe.each(drawings)('$name', ({ contours, ops }) => {
    it.each(['auto', 'ramp', 'helix'] as Entry[])(
      "entry %s, allowance {0, 0.4}: the program is the rings' – byte for byte",
      (entry) => {
        for (const allowance of [0, 0.4]) {
          const s = settings(6, { allowance });
          const a = toolpaths(contours, ops({ entry, strategy: 'spiral' }), s);
          const b = toolpaths(contours, ops({ entry }), s);
          expect(same(a.moves, b.moves), `allowance ${allowance}: the same moves`).toBe(true);
          const notes = a.problems.filter((p) => p.code === 'spiral-not-possible');
          expect(notes, `allowance ${allowance}: exactly one spiral-not-possible`).toEqual([
            { contour: 0, code: 'spiral-not-possible' },
          ]);
          expect(
            a.problems.filter((p) => p.code !== 'spiral-not-possible'),
            `allowance ${allowance}: the rest of the problems are the rings'`,
          ).toEqual(b.problems);
        }
      },
    );

    it("an absent strategy and 'rings' never record it", () => {
      for (const extra of [{}, { strategy: 'rings' as const }, { entry: 'auto' as const }]) {
        const made = toolpaths(contours, ops(extra), settings(6));
        expect(made.problems.some((p) => p.code === 'spiral-not-possible')).toBe(false);
      }
    });
  });

  it('an eligible pocket cut as a spiral records nothing – and the same under any entry', () => {
    for (const shape of SHAPES) {
      for (const tool of shape.tools) {
        for (const entry of ENTRIES) {
          const made = spiral(shape.contour, { entry }, settings(tool));
          expect(
            made.problems.some((p) => p.code === 'spiral-not-possible'),
            `${shape.name}, cutter ${tool}, entry ${entry}`,
          ).toBe(false);
        }
      }
    }
  });

  it('the strategy is for pockets: a cut-out cut with it is the program it always was', () => {
    const s = settings(6);
    const plate = rectangle(0, 0, 40, 30);
    for (const kind of ['outside', 'inside'] as const) {
      const a = toolpaths([plate], [{ contour: 0, kind, strategy: 'spiral' }], s);
      const b = toolpaths([plate], [{ contour: 0, kind }], s);
      expect(same(a.moves, b.moves), kind).toBe(true);
    }
  });
});

// ---- L7. continuity, order, direction ----------------------------------------------------------------------

describe('L7 – laps without jumps, from the middle outwards, the way climb asks', () => {
  const smooth = SHAPES.filter((x) =>
    ['circle Ø35', 'circle Ø20', 'ellipse 50×30'].includes(x.name),
  );

  /** Straight feed moves that stay at their z */
  const laps = (rep: Replay) =>
    rep.steps.filter((x) => x.move.feed !== null && x.flat && !x.move.arc && x.length > 1e-9);

  it.each(smooth.map((shape) => ({ shape, name: shape.name })))(
    '$name: the rings of today lie no more than 2 mm apart in a lap (the precondition)',
    ({ shape }) => {
      const s = settings(6);
      const rep = view(rings(shape.contour, {}, s).moves, shape, 6, false);
      const longest = Math.max(...laps(rep).map((x) => x.length));
      expect(longest).toBeLessThanOrEqual(2);
    },
  );

  it.each(smooth.map((shape) => ({ shape, name: shape.name })))(
    '$name: no two cutting positions more than 2 mm apart – the only longer feed moves are the return lines to the next helix',
    ({ shape }) => {
      const s = settings(6);
      const sp = spiral(shape.contour, { entry: 'auto' }, s);
      const rep = view(sp.moves, shape, 6, false);
      const long = rep.steps.filter(
        (x) => x.move.feed !== null && !x.move.arc && !x.pureZ && x.length > 2 + 1e-9,
      );
      expect(
        long.length,
        `feed moves longer than 2 mm: ${JSON.stringify(long.map((x) => x.length))}`,
      ).toBeLessThanOrEqual(levelZs(6, 2).length - 1);
      for (const x of long) {
        // a return line is flat (at the floor of the level above) and ends where the next helix begins
        expect(x.flat).toBe(true);
        // … within a short move (the spec reaches the helix's start by the return line itself; one move more is allowed)
        const turn = rep.steps.slice(x.index + 1, x.index + 3).find((y) => y.move.arc);
        expect(turn, `a helix turn right after the return line ${x.index}`).toBeTruthy();
        expect(Math.hypot(turn!.from.x - x.to.x, turn!.from.y - x.to.y)).toBeLessThanOrEqual(2);
      }
      // laps are continuous: everything else is a short step
      const rest = laps(rep).filter((x) => !long.includes(x));
      expect(Math.max(...rest.map((x) => x.length))).toBeLessThanOrEqual(2);
    },
  );

  it.each([true, false])(
    'circle Ø35, climb %s: the rings are walked from the innermost outwards, all the way round in the sense climb asks',
    (climb) => {
      const s = settings(6, { depth: 12, climb });
      const round = circle(30, 25, 35);
      const sp = spiral(round, { entry: 'auto' }, s);
      const rep = replay(sp.moves, 6, boxOf(round.points), RES);
      const c = { x: 30, y: 25 };
      for (const z of levelZs(12, 2)) {
        const level = laps(rep).filter((x) => Math.abs(x.from.z - z) < 1e-6 && x.length <= 2);
        expect(level.length, `level ${z}`).toBeGreaterThan(50);
        const radius = level.map((x) => Math.hypot(x.to.x - c.x, x.to.y - c.y));
        // the reversed order (outermost first) is the first thing this catches
        expect(radius[0], `level ${z}: the first lap is the innermost`).toBeLessThan(3);
        expect(radius.at(-1), `level ${z}: the last lap is the outermost`).toBeGreaterThan(13.5);
        // non-decreasing within the chords' noise
        let worst = 0;
        for (let k = 1; k < radius.length; k++)
          worst = Math.max(worst, radius[k - 1]! - radius[k]!);
        expect(worst, `level ${z}: the radius never falls by more than 0.06 mm`).toBeLessThan(0.06);
        // the sense of rotation about the middle: counter-clockwise for climb (Clipper's own, G3), clockwise otherwise
        const sense = level.filter((x) => {
          const cross = (x.from.x - c.x) * (x.to.y - c.y) - (x.from.y - c.y) * (x.to.x - c.x);
          return climb ? cross > 0 : cross < 0;
        });
        expect(
          sense.length / level.length,
          `level ${z}: laps turning the asked way`,
        ).toBeGreaterThanOrEqual(0.99);
      }
    },
  );

  it('thin stars: no blend, link or return line leaves the allowed region, and the points are cut clean', () => {
    // Here a blend from one ring to the next is chord-like across the wall of a point: a spiral that does not check its
    // blends against the pocket (or checks them against the wall instead of the outermost ring) leaves it
    for (const shape of SHAPES.filter((x) => x.name.startsWith('thin star'))) {
      for (const tool of shape.tools) {
        for (const allowance of [0, 0.4]) {
          const s = settings(tool, { allowance });
          const sp = spiral(shape.contour, { entry: 'auto' }, s);
          const rep = view(sp.moves, shape, tool, false);
          const label = `${shape.name}, cutter ${tool}, allowance ${allowance}`;
          expect(
            regionProblems(rep, sp.moves, shape.contour.points, tool, allowance, s.safeZ),
            label,
          ).toEqual([]);
          expect(reachProblems(rep, shape.contour.points, tool, 6), label).toEqual([]);
        }
      }
    }
  });
});
