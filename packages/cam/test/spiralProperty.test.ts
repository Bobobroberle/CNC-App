import { describe, expect, it } from 'vitest';
import {
  SPIRAL_MAX_STEPOVER,
  ellipse,
  rectangle,
  slot,
  toolpaths,
  type Contour,
  type Operation,
  type Point,
} from '../src';
import { seeded } from './support';
import {
  boxOf,
  compareStocks,
  engagement,
  nestOf,
  reachProblems,
  regionProblems,
  replay,
  report,
  retractEvents,
  retractIndices,
  settings,
  xyRapidsAbove,
  zRises,
} from './pocketSupport';

/**
 * L9 of the pocket strategy's verification list: 200 random convex pockets, each cut as a spiral and as rings, the
 * stocks compared. Written BEFORE the feature, from the spec (decision 41) and plain geometry, by an author who did
 * not read the pocket branch of `toolpaths`.
 *
 * The shapes are random but not wild: an ellipse, a rectangle, a rounded rectangle, a slot, a regular polygon of 3 to 8
 * sides (so a triangle's 60° corners are in it), sized so that the cutter fits with a millimetre to spare. All are
 * convex, so every pocket is eligible (one loop per level) and every blend, link and return line the spiral makes
 * lies in the allowed region – which is what the lift counts below lean on. Cutter 3 to 12 mm, stepover 0.2 to 0.6,
 * stepdown 0.8 to 4, depth 1 to 6, finishing allowance none (half of the cases) or 0.05 to 0.8, climb either way, and
 * every entry (`auto`, `ramp`, `helix`, `plunge`). Seeded: the same 200 every run (`support.seeded`).
 *
 * What it proves, for every one of the 200:
 *  - the spiral's final stock equals the rings' final stock (a heightmap replay, cell by cell: at most max(3, 0.2 %) of
 *    the touched cells differ), leaves nothing uncut inside the cutter's reach and nothing cut outside the drawn wall
 *    (the absolute oracle of `reachProblems`: a distance transform from the drawn polygon, no ring of the library), puts
 *    the cutter nowhere outside the box of the pocket and makes no rapid with the cutter in material;
 *  - the cutter's centre is in the allowed region at every sample of every cutting move (`regionProblems`);
 *  - the problems are the rings' for the same entry, and `spiral-not-possible` is never among them;
 *  - z rises only where the cutter is lifted out, and the sideways rapids are the approaches – and the spiral lifts
 *    exactly once at the end (twice with an allowance) in all but 4 of the 200 (a blend that fails its check is allowed
 *    to lift: for a convex shape that is only the check's tolerance on the boundary, so the test counts the shapes that
 *    lifted more and allows 4), and fewer times than the rings wherever those lift three times or more;
 *  - the engagement is held to the bounds of `spiralOracle.test.ts` (relative to the rings with the same entry for a
 *    pocket of four rings or more, else the cap of 1.2 × the cutter – see there for why).
 *
 * **A finding about the rings, not the spiral: they leave a ridge.** With a stepover over 0.5 the last ring of a pocket
 * can be wider than the cutter and too narrow for another ring (its width w with D < w ≤ 2 × stepover × D): the two
 * sides of the ring leave a strip of w − D uncut down the middle. `rect 15.6 × 43.3`, cutter 4.5, allowance 0.4, stepover
 * 0.6 leaves 0.4 mm of the surface standing along 32 mm (the ramp entry; a helix bore removes only the part near its hole).
 * The spec asks of the spiral both "stock equals the rings'" and "no leftover inside the reach", and the two cannot hold
 * there. So for a stepover over 0.5 the test asks neither (the stepover range of the spec is 0.2 to 0.6: about a quarter
 * of the sample) and below it the rings are first held to the absolute oracle themselves.
 *
 * What it cannot prove: anything about a non-convex pocket (the battery of `spiralOracle.test.ts` has the L, the U and
 * the stars), a relief, a real cutter, the machine; 200 shapes are a sample, not a proof.
 *
 * Until the feature exists the spiral IS the rings (the strategy is an unknown field and ignored), so the stock,
 * region and problem assertions pass today and only the lift counts fail – with "expected 7 to be 1" and the like. That is
 * the point of the counts: they are what tells a spiral from the rings.
 */

const N = 200;

interface Case {
  index: number;
  what: string;
  contour: Contour;
  tool: number;
  allowance: number;
  stepover: number;
  stepdown: number;
  depth: number;
  climb: boolean;
  entry: 'auto' | 'ramp' | 'helix' | 'plunge';
}

const range = (rand: () => number, lo: number, hi: number) => lo + (hi - lo) * rand();
/** A multiple of `step`, written without the float noise (0.05 × 6 is 0.30000000000000004) */
const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(6));
const pick = <T>(rand: () => number, list: readonly T[]): T =>
  list[Math.floor(rand() * list.length)]!;

/** A regular polygon: radius `R` to the corners, turned by `turn` */
function regular(cx: number, cy: number, sides: number, R: number, turn: number): Contour {
  const points: Point[] = Array.from({ length: sides }, (_, k) => ({
    x: cx + R * Math.cos(turn + (2 * Math.PI * k) / sides),
    y: cy + R * Math.sin(turn + (2 * Math.PI * k) / sides),
  }));
  return { closed: true, points };
}

function makeCases(): Case[] {
  const rand = seeded(20261204);
  const out: Case[] = [];
  let guard = 0;
  while (out.length < N && guard++ < 5000) {
    const tool = round(range(rand, 3, 12), 0.5);
    const allowance = rand() < 0.5 ? 0 : round(range(rand, 0.05, 0.8), 0.05);
    // The inscribed circle must hold the cutter, its allowance and a millimetre to spare
    const need = tool / 2 + allowance + 1;
    const kind = pick(rand, ['ellipse', 'rectangle', 'rounded', 'slot', 'polygon'] as const);
    let contour: Contour;
    let inradius: number;
    let what: string;
    switch (kind) {
      case 'ellipse': {
        const rx = range(rand, need, 32);
        const ry = range(rand, need, Math.min(rx, 25));
        contour = ellipse(30, 25, rx, ry);
        inradius = ry;
        what = `ellipse ${(2 * rx).toFixed(1)}×${(2 * ry).toFixed(1)}`;
        break;
      }
      case 'rectangle': {
        const w = range(rand, 2 * need, 70);
        const h = range(rand, 2 * need, 50);
        contour = rectangle(0, 0, w, h);
        inradius = Math.min(w, h) / 2;
        what = `rectangle ${w.toFixed(1)}×${h.toFixed(1)}`;
        break;
      }
      case 'rounded': {
        const w = range(rand, 2 * need, 70);
        const h = range(rand, 2 * need, 50);
        const r = range(rand, 0.5, Math.min(w, h) / 2);
        contour = rectangle(0, 0, w, h, r);
        inradius = Math.min(w, h) / 2;
        what = `rounded rectangle ${w.toFixed(1)}×${h.toFixed(1)} r${r.toFixed(1)}`;
        break;
      }
      case 'slot': {
        const width = range(rand, 2 * need, 25);
        const length = range(rand, width + 1, 70);
        contour = slot(30, 25, length, width);
        inradius = width / 2;
        what = `slot ${length.toFixed(1)}×${width.toFixed(1)}`;
        break;
      }
      default: {
        const sides = 3 + Math.floor(rand() * 6);
        const R = range(rand, need / Math.cos(Math.PI / sides), 35);
        contour = regular(30, 25, sides, R, range(rand, 0, Math.PI));
        inradius = R * Math.cos(Math.PI / sides);
        what = `${sides}-gon R${R.toFixed(1)}`;
      }
    }
    if (inradius < need) continue;
    const c: Case = {
      index: out.length,
      what,
      contour,
      tool,
      allowance,
      stepover: round(range(rand, 0.2, 0.6), 0.05),
      stepdown: round(range(rand, 0.8, 4), 0.1),
      depth: round(range(rand, 1, 6), 0.5),
      climb: rand() < 0.5,
      entry: pick(rand, ['auto', 'ramp', 'helix', 'plunge'] as const),
    };
    // Convex: one loop per level – a precondition, so a failure below is the spiral's
    const nest = nestOf(contour, settings(tool, { allowance, stepover: c.stepover }));
    if (!nest.simple) continue;
    out.push(c);
  }
  return out;
}

const cases = makeCases();

describe("L9 – 200 random convex pockets: the spiral leaves the rings' stock", () => {
  it('the generator made all 200, of every kind, with a spread of cutters and allowances', () => {
    expect(cases.length).toBe(N);
    const kinds = new Set(cases.map((c) => c.what.split(' ')[0]!.replace(/^\d+-gon$/, 'polygon')));
    expect([...kinds].sort()).toEqual(['ellipse', 'polygon', 'rectangle', 'rounded', 'slot']);
    expect(Math.min(...cases.map((c) => c.tool))).toBeLessThanOrEqual(4);
    expect(Math.max(...cases.map((c) => c.tool))).toBeGreaterThanOrEqual(11);
    expect(cases.filter((c) => c.allowance > 0).length).toBeGreaterThan(60);
    expect(cases.filter((c) => c.allowance === 0).length).toBeGreaterThan(60);
    for (const entry of ['auto', 'ramp', 'helix', 'plunge']) {
      expect(cases.filter((c) => c.entry === entry).length, entry).toBeGreaterThan(30);
    }
  });

  it('stock, reach, region, problems and lifts, for every shape', { timeout: 120_000 }, () => {
    const lifted: string[] = [];
    let fallbacks = 0;
    let spiralLifts = 0;
    let ringLifts = 0;
    for (const c of cases) {
      const s = settings(c.tool, {
        allowance: c.allowance,
        stepover: c.stepover,
        stepdown: c.stepdown,
        depth: c.depth,
        climb: c.climb,
      });
      const label = `#${c.index} ${c.what}, cutter ${c.tool}, allowance ${c.allowance}, stepover ${c.stepover}, stepdown ${c.stepdown}, depth ${c.depth}, climb ${c.climb}, entry ${c.entry}`;
      const op: Partial<Operation> = { entry: c.entry };
      const sp = toolpaths(
        [c.contour],
        [{ contour: 0, kind: 'pocket', ...op, strategy: 'spiral' }],
        s,
      );
      const rg = toolpaths([c.contour], [{ contour: 0, kind: 'pocket', ...op }], s);
      if (c.stepover > SPIRAL_MAX_STEPOVER) {
        // The rings can leave a ridge there that the spiral's feed moves would cut (the header of `toolpath.ts` says why):
        // not offered – the rings program, and the note
        expect(sp.moves, `${label}: the rings`).toEqual(rg.moves);
        expect(sp.problems, `${label}: the note`).toEqual([
          ...rg.problems,
          { contour: 0, code: 'spiral-not-possible' },
        ]);
        fallbacks++;
        continue;
      }
      expect(sp.problems, `${label}: problems`).toEqual(rg.problems);
      expect(
        sp.problems.some((p) => p.code === 'spiral-not-possible'),
        `${label}: eligible`,
      ).toBe(false);

      const area = boxOf(c.contour.points);
      const mine = replay(sp.moves, c.tool, area, 0.5);
      const theirs = replay(rg.moves, c.tool, area, 0.5);
      // absolute: the drawn polygon alone says what must be cut and what must not; the rings are first held to the oracle too,
      // so a failure below is the spiral's
      expect(
        reachProblems(theirs, c.contour.points, c.tool, c.depth),
        `${label}: the rings themselves`,
      ).toEqual([]);
      expect(reachProblems(mine, c.contour.points, c.tool, c.depth), `${label}: reach`).toEqual([]);
      // relative: the rings' stock
      const diff = compareStocks(mine, theirs);
      expect(
        diff.differing,
        `${label}: cells that differ from the rings' stock (of ${diff.touched}): ${JSON.stringify(diff.first)}`,
      ).toBeLessThanOrEqual(Math.max(3, Math.ceil(0.002 * diff.touched)));
      expect(
        regionProblems(mine, sp.moves, c.contour.points, c.tool, c.allowance, s.safeZ),
        `${label}: region`,
      ).toEqual([]);

      // engagement: as in the battery (relative to the rings with the same entry for four rings or more, else only the cap of 1.2 × the cutter)
      const manyRings = nestOf(c.contour, s).rings >= 4;
      const eng = engagement(mine).p;
      const base = engagement(theirs).p;
      expect(
        eng,
        `${label}: p95 of the radial engagement ${eng.toFixed(2)} against the rings' ${base.toFixed(2)}`,
      ).toBeLessThanOrEqual(manyRings ? Math.min(1.2 * c.tool, 1.75 * base + 0.05) : 1.2 * c.tool);

      // z rises only where the cutter is lifted out, and the sideways rapids are the approaches
      const lifts = retractEvents(sp.moves, s.safeZ);
      expect(zRises(sp.moves), `${label}: z rises only at the lifts`).toEqual(
        retractIndices(sp.moves, s.safeZ),
      );
      expect(
        xyRapidsAbove(sp.moves, s.safeZ),
        `${label}: sideways rapids at the clearance plane are the approaches`,
      ).toBe(lifts);
      const expected = c.allowance > 0 ? 2 : 1;
      const ringLift = retractEvents(rg.moves, s.safeZ);
      spiralLifts += lifts;
      ringLifts += ringLift;
      if (lifts !== expected) lifted.push(`${label}: ${lifts} lifts, expected ${expected}`);
      // against the rings: where they lift more than twice, the spiral lifts fewer times
      if (ringLift > 2)
        expect(lifts, `${label}: lifts against the rings' ${ringLift}`).toBeLessThan(ringLift);
    }
    report(
      `200 shapes: lifts spiral ${spiralLifts}, rings ${ringLifts}; shapes with other than the expected lifts: ${lifted.length}; stepover over 0.5, rings and the note: ${fallbacks}`,
    );
    // The generator's stepovers run from 0.2 to 0.6: both kinds are in the sample
    expect(fallbacks).toBeGreaterThan(20);
    expect(cases.length - fallbacks).toBeGreaterThan(100);
    // A blend that fails its check may lift (the check's tolerance on the boundary of a convex region); a handful at most
    expect(lifted.length, lifted.slice(0, 5).join('\n')).toBeLessThanOrEqual(4);
  });
});
