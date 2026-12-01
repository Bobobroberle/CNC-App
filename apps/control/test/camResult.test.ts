import {
  circle,
  finishedPart,
  flipContours,
  flipFor,
  flipPoint,
  rectangle,
  type Contour,
  type Point,
} from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CamItem } from '../src/lib/camItems';
import {
  candidates,
  ResultCache,
  resultCache,
  resultLegend,
  RESULT_INLINE_POINTS,
  RESULT_SLICE_MS,
  stretchesLength,
} from '../src/lib/camResult';
import { planCutters, type CutterPlan } from '../src/lib/camTools';
import { itemOperation } from '../src/store/cam';
import { useWorkshop } from '../src/store/workshop';
import { cam, items, LIST, scene } from './camToolsFixtures';

/**
 * The line of the result for the table (`lib/camResult.ts`): which contours have one, what the library is handed (the
 * contours as `generate()` hands them to `toolpaths`), when it is made anew, and that nothing is made while a finger holds
 * the selection. The geometry itself is the library's (`packages/cam/test/result*.test.ts`); the numbers here are the
 * hand-checked ones of a rectangle: a 40 × 30 hole cut with a 6 mm cutter has an arc of radius 3 at each corner.
 */

/**
 * A cache that works out everything at once: no slice budget and no cap on what a call may take. The default one stops after
 * 8 ms of the real clock, and a loaded machine – a test run beside other jobs – then leaves parts to the next slice that the
 * test expects to see (a 46-case file failed 1 to 3 cases at random with six busy loops on four cores). The tests of the
 * slices themselves make their own, with a clock they control.
 */
const fresh = () => new ResultCache({ sliceMs: Infinity, inlinePoints: Infinity });

const cutters = (): CutterPlan => {
  const { tools, settings } = useWorkshop.getState();
  return planCutters(items(), cam().settings, tools, settings.spindle, cam().project?.colors);
};
const input = (over: Partial<Parameters<ResultCache['plan']>[0]> = {}) => ({
  items: items(),
  plan: cutters(),
  twoSided: cam().project!.twoSided,
  selected: new Set<number>(),
  held: false,
  ...over,
});
const lines = (cache: ResultCache, over = {}) => cache.plan(input(over)).results();
const ids = () => items().map((i) => i.id);

const rect = (x: number, y: number, w: number, h: number) => rectangle(x, y, w, h);
const moved = (item: CamItem, dx: number): CamItem => ({
  ...item,
  contours: item.contours.map((c) => ({
    ...c,
    points: c.points.map((p) => ({ x: p.x + dx, y: p.y })),
  })),
});
const near = (p: Point, c: Point, r: number, tolerance = 0.03) =>
  expect(Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - r), `${p.x},${p.y}`).toBeLessThanOrEqual(
    tolerance,
  );
/** An L: the 40 × 40 square less its upper right quarter – a reflex corner at (20, 20) */
const ELL: Contour = {
  closed: true,
  points: [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: 40 },
    { x: 0, y: 40 },
  ],
};

beforeEach(scene);
afterEach(() => vi.restoreAllMocks());

describe('the line of a hole: an arc of the cutter’s radius at each corner', () => {
  it('a 40 × 30 hole with the 6 mm cutter: four arcs of radius 3 round the centres (3,3), (37,3), (37,27), (3,27)', () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
    const [result] = lines(fresh());
    expect(result).toBeDefined();
    expect(result!.kind).toBe('inside');
    expect(result!.diameter).toBe(6);
    expect(result!.stretches).toHaveLength(4);
    const centres = [
      { x: 3, y: 3 },
      { x: 37, y: 3 },
      { x: 37, y: 27 },
      { x: 3, y: 27 },
    ];
    for (const s of result!.stretches) {
      expect(s.closed).toBe(false);
      const centre = centres.find((c) => near2(s.points[Math.floor(s.points.length / 2)]!, c, 3))!;
      expect(centre).toBeDefined();
      for (const p of s.points) near(p, centre, 3);
    }
    // the four quarter arcs together: 2 π r
    expect(Math.abs(result!.length - 2 * Math.PI * 3)).toBeLessThan(0.2);
    // where the first begins is one of the four arcs' ends
    expect(
      centres.some(
        (c) => Math.abs(Math.hypot(result!.first.x - c.x, result!.first.y - c.y) - 3) < 0.03,
      ),
    ).toBe(true);
    expect(result!.item).toBe(ids()[0]);
    expect(result!.contour).toBe(0);
  });

  it('a pocket of the same rectangle leaves the same arcs; its own key', () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { kind: 'pocket' });
    const [result] = lines(fresh());
    expect(result!.kind).toBe('pocket');
    expect(result!.stretches).toHaveLength(4);
    expect(Math.abs(result!.length - 2 * Math.PI * 3)).toBeLessThan(0.2);
  });

  it('the rectangle cut outside is itself: it has a line to ask for (the legend names it) but no stretch to show', () => {
    cam().add([rect(0, 0, 40, 30)]);
    const cache = fresh();
    const plan = cache.plan(input());
    expect(plan.results()).toEqual([]);
    expect(plan.pending()).toBe(0);
    expect(cache.computed).toBe(1);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'one', diameter: 6 });
  });

  it('a notched part cut outside is filled: the reflex corner of an L gets its fillet', () => {
    cam().add([ELL]);
    const [result] = lines(fresh());
    expect(result!.stretches).toHaveLength(1);
    // centre (23, 23), tangent points (20, 23) and (23, 20): a quarter circle of radius 3, 4.712 mm
    for (const p of result!.stretches[0]!.points) near(p, { x: 23, y: 23 }, 3);
    expect(Math.abs(result!.length - (Math.PI * 3) / 2)).toBeLessThan(0.1);
  });

  it('every contour of a part: its own result with its index', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30)], { single: true });
    cam().setItem(ids()[0]!, { kind: 'inside' });
    const results = lines(fresh());
    expect(results.map((r) => r.contour)).toEqual([0, 1]);
    expect(results.every((r) => r.item === ids()[0])).toBe(true);
  });
});

describe('which contours have a line', () => {
  const none = () => candidates(items(), cutters(), cam().project!.twoSided).list;

  it('outside, inside and pocket – and nothing else: no engraving, no drill, no part that is not cut', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30), rect(200, 0, 40, 30), circle(300, 15, 8)]);
    const [a, b, c, d] = ids() as [number, number, number, number];
    cam().setItem(a, { kind: 'inside' });
    cam().setItem(b, { kind: 'pocket' });
    cam().setItem(c, { kind: 'on' });
    cam().setItem(d, { kind: 'drill' });
    expect(none().map((x) => x.item.id)).toEqual([a, b]);
    cam().setItem(a, { kind: 'none' });
    expect(none().map((x) => x.item.id)).toEqual([b]);
  });

  it('a hidden part and an open contour have none', () => {
    cam().add([
      rect(0, 0, 40, 30),
      {
        closed: false,
        points: [
          { x: 0, y: 50 },
          { x: 50, y: 50 },
        ],
      },
    ]);
    const [a, line] = ids() as [number, number];
    cam().setItem(line, { kind: 'outside' });
    expect(none().map((x) => x.item.id)).toEqual([a]);
    cam().setHidden(a, true);
    expect(none()).toEqual([]);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'none' });
  });

  it('a V-bit, a ball cutter or a probe as the drawing’s own cutter: none – the library models a flat cylinder', () => {
    cam().add([rect(0, 0, 40, 30)]);
    expect(none()).toHaveLength(1);
    for (const toolId of ['v1', 't2']) {
      cam().setSettings({ toolId });
      expect(none(), toolId).toEqual([]);
    }
    useWorkshop.setState({
      tools: [...LIST.map((t) => ({ ...t })), { ...LIST[0]!, id: 'p1', number: 9, probe: true }],
    });
    cam().setSettings({ toolId: 'p1' });
    expect(none()).toEqual([]);
    // a flat cutter again: back
    cam().setSettings({ toolId: 't3' });
    expect(none()).toHaveLength(1);
  });

  it('a gone cutter is cut with the default 6 mm: it has a line', () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setSettings({ toolId: 'nowhere' });
    expect(none().map((x) => x.diameter)).toEqual([6]);
  });

  it('a part’s own V-bit is turned away for a contour: it is cut with the drawing’s cutter, and so is the line', () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { toolId: 'v1' });
    expect(none().map((x) => x.diameter)).toEqual([6]);
  });

  it('a plan that makes no program has no line: a T number twice among cutters', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30)]);
    cam().setItem(ids()[1]!, { toolId: 'f2' });
    expect(none()).toHaveLength(2);
    useWorkshop.setState({
      tools: LIST.map((t) => ({ ...t, ...(t.id === 'f2' ? { number: 3 } : {}) })),
    });
    expect(cutters().refused).toBe(true);
    expect(none()).toEqual([]);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'none' });
  });

  it('a two-sided drawing with a cutter of its own on a part has none (no program is made)', () => {
    cam().add([rect(0, 0, 60, 40), rect(100, 0, 60, 40)]);
    cam().setTwoSided({ thickness: 12 });
    cam().setItem(ids()[1]!, { side: 'back' });
    expect(none().length).toBeGreaterThan(0);
    cam().setItem(ids()[0]!, { toolId: 'f2' });
    expect(cutters().other).toBe(true);
    expect(none()).toEqual([]);
  });

  it('a registration hole has none: a drilled circle on a two-sided drawing', () => {
    cam().add([rect(0, 0, 60, 40)]);
    cam().setTwoSided({ thickness: 12 });
    cam().setItem(ids()[0]!, { side: 'back' });
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    expect(none().every((x) => x.item.registration === undefined)).toBe(true);
  });

  it('a part that is cut from the back has one only where the part is turned over: two holes and a back part', () => {
    cam().add([rect(0, 0, 60, 40)]);
    cam().setTwoSided({ thickness: 12 });
    // (nothing on the back yet: the holes are not even proposed)
    expect(none().map((x) => x.side)).toEqual(['front']);
    cam().setItem(ids()[0]!, { side: 'back' });
    expect(none().map((x) => x.side)).toEqual(['back']);
    // the state off: one list, no sides
    cam().setTwoSided(null);
    expect(none().map((x) => x.side)).toEqual(['all']);
  });

  it('is told the relief the way the program is made: the same expression as `itemOperation`, over every kind and relief', () => {
    cam().add([rect(0, 0, 40, 30)]);
    const id = ids()[0]!;
    for (const kind of ['outside', 'inside', 'pocket'] as const) {
      for (const relief of [null, 'dogbone', 'tbone'] as const) {
        cam().setItem(id, { kind, relief });
        const item = items()[0]!;
        const [c] = none();
        expect(c!.relief, `${kind} ${relief}`).toBe(itemOperation(item, cam().settings).relief);
      }
    }
  });

  it('a diameter that is none leaves nothing to ask for (the library’s own key)', () => {
    cam().add([rect(0, 0, 40, 30)]);
    useWorkshop.setState({ tools: LIST.map((t) => (t.id === 't3' ? { ...t, diameter: 0 } : t)) });
    expect(none()).toEqual([]);
  });
});

describe('what a line is made from, and when it is made anew', () => {
  const hole = () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
  };

  it('the same drawing again gives the SAME objects and asks the library nothing', () => {
    hole();
    const cache = fresh();
    const first = lines(cache);
    expect(cache.computed).toBe(1);
    const again = lines(cache);
    expect(again[0]).toBe(first[0]);
    expect(cache.computed).toBe(1);
    // … also from a plan made of new objects with the same numbers
    cam().setSettings({ feed: 1234 });
    expect(lines(cache)[0]).toBe(first[0]);
    expect(cache.computed).toBe(1);
  });

  it('the kind: a pocket is another key – made anew, another object', () => {
    hole();
    const cache = fresh();
    const [before] = lines(cache);
    cam().setItem(ids()[0]!, { kind: 'pocket' });
    const [after] = lines(cache);
    expect(cache.computed).toBe(2);
    expect(after).not.toBe(before);
    expect(after!.kind).toBe('pocket');
  });

  it('the cutter: another diameter – made anew, with the radius of the new one', () => {
    hole();
    const cache = fresh();
    const [before] = lines(cache);
    cam().setSettings({ toolId: 't1' });
    const [after] = lines(cache);
    expect(cache.computed).toBe(2);
    expect(after).not.toBe(before);
    expect(after!.diameter).toBe(8);
    expect(Math.abs(after!.length - 2 * Math.PI * 4)).toBeLessThan(0.25);
    // … and the cutter of a part of its own
    cam().setSettings({ toolId: 't3' });
    cam().setItem(ids()[0]!, { toolId: 'f2' });
    const [own] = lines(cache);
    expect(own!.diameter).toBe(2);
    expect(Math.abs(own!.length - 2 * Math.PI * 1)).toBeLessThan(0.1);
    // … or an edit of the diameter in the tool list
    cam().setItem(ids()[0]!, { toolId: undefined });
    useWorkshop.setState({ tools: LIST.map((t) => (t.id === 't3' ? { ...t, diameter: 4 } : t)) });
    expect(lines(cache)[0]!.diameter).toBe(4);
  });

  it('the relief: a dogbone is another key', () => {
    hole();
    const cache = fresh();
    const [before] = lines(cache);
    cam().setItem(ids()[0]!, { relief: 'dogbone' });
    const [after] = lines(cache);
    expect(cache.computed).toBe(2);
    expect(after).not.toBe(before);
    // a dogbone cuts into the corners: the arcs are no longer all there is – the stretches differ
    expect(after!.length).not.toBeCloseTo(before!.length, 1);
    cam().setItem(ids()[0]!, { relief: 'tbone' });
    expect(lines(cache)[0]).not.toBe(after);
    expect(cache.computed).toBe(3);
  });

  it('the contour: a part that moves has new contours – made anew', () => {
    hole();
    const cache = fresh();
    const [before] = lines(cache);
    const [item] = items();
    const next = [moved(item!, 5)];
    const [after] = cache.plan(input({ items: next })).results();
    expect(cache.computed).toBe(2);
    expect(after).not.toBe(before);
    expect(after!.first.x).not.toBe(before!.first.x);
  });

  it('what the program is made of but the line is not leaves it alone: depth, direction, tabs, colour, a part beside it', () => {
    hole();
    cam().add([rect(100, 0, 40, 30)]);
    const [a, other] = ids() as [number, number];
    // (an engraving beside it has no line of its own, and is no island of anything that has one)
    cam().setItem(other, { kind: 'on' });
    const cache = fresh();
    const [before] = lines(cache);
    expect(cache.computed).toBe(1);
    cam().setItem(a, { depth: 3, climb: false, tabs: true });
    cam().setColor('a', [a]);
    cam().setHidden(other, true);
    expect(lines(cache)[0]).toBe(before);
    cam().setHidden(other, false);
    cam().setItem(other, { depth: 2, kind: 'none' });
    expect(lines(cache)[0]).toBe(before);
    expect(cache.computed).toBe(1);
  });

  it('a part and its neighbour: a change of one leaves the other’s object as it was', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30)]);
    const [a, b] = ids() as [number, number];
    cam().setItem(a, { kind: 'inside' });
    cam().setItem(b, { kind: 'inside' });
    const cache = fresh();
    const [ra, rb] = lines(cache);
    cam().setItem(b, { relief: 'dogbone' });
    const [ra2, rb2] = lines(cache);
    expect(ra2).toBe(ra);
    expect(rb2).not.toBe(rb);
    expect(cache.computed).toBe(3);
  });

  it('the list comes in the order of the drawing’s list', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30), rect(200, 0, 40, 30)]);
    for (const id of ids()) cam().setItem(id, { kind: 'inside' });
    expect(lines(fresh()).map((r) => r.item)).toEqual(ids());
  });
});

describe('the islands of a pocket: the other parts of its side, whatever is cut on them', () => {
  /** A pocket 100 × 80 and an L on it (engraved: `on`) – the pocket goes round the L */
  function pocketWithIsland(kind: 'on' | 'outside' = 'on') {
    cam().add([
      rect(0, 0, 100, 80),
      { ...ELL, points: ELL.points.map((p) => ({ x: p.x + 30, y: p.y + 20 })) },
    ]);
    const [pocket, island] = ids() as [number, number];
    cam().setItem(pocket, { kind: 'pocket' });
    cam().setItem(island, { kind });
    return { pocket, island };
  }

  it('is what the library is given: the result of the pocket with the island’s points', () => {
    const { pocket } = pocketWithIsland();
    const [asked] = items().filter((i) => i.id === pocket);
    const results = lines(fresh());
    const mine = results.find((r) => r.item === pocket)!;
    const direct = finishedPart({
      contour: asked!.contours[0]!,
      kind: 'pocket',
      toolDiameter: 6,
      islands: [items()[1]!.contours[0]!.points],
    });
    expect(mine.stretches).toEqual(direct.stretches);
    // the island's reflex corner is filled round the island: more than the four outer corners
    expect(mine.stretches.length).toBeGreaterThan(4);
  });

  it('an engraving or a drill on it is an island too – whatever its operation is', () => {
    const { pocket } = pocketWithIsland('outside');
    const withIsland = lines(fresh()).find((r) => r.item === pocket)!;
    expect(withIsland.stretches.length).toBeGreaterThan(4);
    cam().setItem(items()[1]!.id, { kind: 'none' });
    expect(lines(fresh()).find((r) => r.item === pocket)!.stretches.length).toBeGreaterThan(4);
  });

  it('a part that is hidden is no island (the program does not mention it)', () => {
    const { pocket, island } = pocketWithIsland();
    cam().setHidden(island, true);
    const mine = lines(fresh()).find((r) => r.item === pocket)!;
    expect(mine.stretches).toHaveLength(4);
  });

  it('the islands are part of the key: another island, none, or a moved one makes the pocket anew; one elsewhere does not', () => {
    const { pocket, island } = pocketWithIsland();
    const cache = fresh();
    const before = lines(cache).find((r) => r.item === pocket)!;
    const computedBefore = cache.computed;
    // nothing changed: the same
    expect(lines(cache).find((r) => r.item === pocket)).toBe(before);
    expect(cache.computed).toBe(computedBefore);
    // the island moves (new contours): the pocket is made anew
    const shifted = items().map((i) => (i.id === island ? moved(i, 8) : i));
    const after = cache
      .plan(input({ items: shifted }))
      .results()
      .find((r) => r.item === pocket)!;
    expect(after).not.toBe(before);
    // a part far from the pocket – no island of it – changes nothing of it
    cam().add([rect(300, 0, 20, 20)]);
    const far = items().at(-1)!.id;
    cam().setItem(far, { kind: 'inside' });
    const [pocketNow] = lines(cache).filter((r) => r.item === pocket);
    const count = cache.computed;
    cam().setItem(far, { relief: 'dogbone' });
    expect(lines(cache).find((r) => r.item === pocket)).toBe(pocketNow);
    // (the far part itself was made anew: one more)
    expect(cache.computed).toBe(count + 1);
    // without the island: made anew again
    cam().removeItem(island);
    expect(lines(cache).find((r) => r.item === pocket)).not.toBe(pocketNow);
  });

  it('a pocket of an inner part: an island is only a smaller contour whose middle lies in it', () => {
    cam().add([rect(0, 0, 100, 80), rect(10, 10, 20, 20), rect(60, 10, 200, 20)]);
    const [pocket] = ids() as [number];
    cam().setItem(pocket, { kind: 'pocket' });
    const cache = fresh();
    const [asked] = candidates(items(), cutters(), null).list.filter((c) => c.item.id === pocket);
    expect(asked).toBeDefined();
    lines(cache);
    // the third plate is bigger than the pocket: no island – moving it does not touch the pocket
    const before = lines(cache).find((r) => r.item === pocket);
    const shifted = items().map((i, n) => (n === 2 ? moved(i, 3) : i));
    expect(
      cache
        .plan(input({ items: shifted }))
        .results()
        .find((r) => r.item === pocket),
    ).toBe(before);
  });
});

describe('while a finger holds the selection: nothing is worked out', () => {
  function drawing() {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30), rect(200, 0, 40, 30)]);
    for (const id of ids()) cam().setItem(id, { kind: 'inside' });
    const cache = fresh();
    const ready = lines(cache);
    expect(ready).toHaveLength(3);
    return { cache, ready };
  }

  it('shows what is kept for the parts nobody holds, as it is, and nothing for the selected', () => {
    const { cache, ready } = drawing();
    const [a, b, c] = ids() as [number, number, number];
    const held = cache.plan(input({ held: true, selected: new Set([b]) }));
    expect(held.results()).toEqual([ready[0], ready[2]]);
    expect(held.results()[0]).toBe(ready[0]);
    expect(held.pending()).toBe(0);
    expect(held.fill(1000)).toBe(0);
    expect(cache.computed).toBe(3);
    expect([a, c]).toEqual(held.results().map((r) => r.item));
  });

  it('a selected part that moves under the finger (new contours every step) is not worked out, and has no line', () => {
    const { cache, ready } = drawing();
    const [, b] = ids() as [number, number];
    let now = items();
    for (let step = 1; step <= 5; step++) {
      now = now.map((i) => (i.id === b ? moved(i, 1) : i));
      const held = cache.plan(input({ items: now, held: true, selected: new Set([b]) }));
      expect(held.results().map((r) => r.item)).toEqual([ids()[0], ids()[2]]);
    }
    expect(cache.computed).toBe(3);
    // let go: the moved part is worked out, the others are as they were
    const released = cache.plan(input({ items: now })).results();
    expect(cache.computed).toBe(4);
    expect(released[0]).toBe(ready[0]);
    expect(released[2]).toBe(ready[2]);
    expect(released[1]).not.toBe(ready[1]);
    expect(released[1]!.first.x).toBeCloseTo(ready[1]!.first.x + 5, 1);
  });

  it('everything selected: no line at all while it is held, none worked out', () => {
    const { cache } = drawing();
    const held = cache.plan(input({ held: true, selected: new Set(ids()) }));
    expect(held.results()).toEqual([]);
    expect(cache.computed).toBe(3);
  });

  it('a part never worked out stays without a line, and is not worked out', () => {
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
    const cache = fresh();
    expect(cache.plan(input({ held: true })).results()).toEqual([]);
    expect(cache.computed).toBe(0);
  });

  it('a pocket whose island is the part being held has no line; one that has other islands, or none, keeps it', () => {
    cam().add([
      rect(0, 0, 100, 80),
      { ...ELL, points: ELL.points.map((p) => ({ x: p.x + 30, y: p.y + 20 })) },
      rect(300, 0, 100, 80),
    ]);
    const [pocket, island, other] = ids() as [number, number, number];
    cam().setItem(pocket, { kind: 'pocket' });
    cam().setItem(island, { kind: 'on' });
    cam().setItem(other, { kind: 'pocket' });
    const cache = fresh();
    const ready = lines(cache);
    expect(ready.map((r) => r.item)).toEqual([pocket, other]);
    const count = cache.computed;
    const held = cache.plan(input({ held: true, selected: new Set([island]) }));
    // the pocket round the held island is not what it was; the other pocket is
    expect(held.results()).toEqual([ready[1]]);
    expect(cache.computed).toBe(count);
    // another part held: the pocket with its island is as it was
    expect(cache.plan(input({ held: true, selected: new Set([other]) })).results()).toEqual([
      ready[0],
    ]);
  });

  it('the key is checked all the same: a cutter that changed under a held finger is not shown as it was', () => {
    const { cache } = drawing();
    cam().setSettings({ toolId: 't1' });
    expect(cache.plan(input({ held: true })).results()).toEqual([]);
  });
});

describe('in slices', () => {
  /** A clock that moves on 10 ms every time it is read: a slice of 8 ms does exactly one part */
  function slow() {
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 10));
  }
  function many(n: number) {
    cam().add(Array.from({ length: n }, (_, i) => rect(i * 60, 0, 40, 30)));
    for (const id of ids()) cam().setItem(id, { kind: 'inside' });
  }

  it('the first slice is made in the call; the rest waits and is made by `fill`, one slice at a time', () => {
    many(5);
    slow();
    const cache = new ResultCache();
    const plan = cache.plan(input());
    expect(RESULT_SLICE_MS).toBe(8);
    // one part in the call (the first always is), four left
    expect(cache.computed).toBe(1);
    expect(plan.pending()).toBe(4);
    expect(plan.results()).toHaveLength(1);
    expect(plan.fill(8)).toBe(3);
    expect(plan.pending()).toBe(3);
    expect(plan.results()).toHaveLength(2);
    // no budget at all: still moves on by one
    expect(plan.fill(0)).toBe(2);
    vi.restoreAllMocks();
    expect(plan.fill(1000)).toBe(0);
    expect(plan.pending()).toBe(0);
    expect(plan.results().map((r) => r.item)).toEqual(ids());
    expect(cache.computed).toBe(5);
  });

  it('what a slice made is found by the next plan: the same objects, nothing worked out twice', () => {
    many(4);
    slow();
    const cache = new ResultCache();
    const plan = cache.plan(input());
    vi.restoreAllMocks();
    plan.fill(1000);
    const made = plan.results();
    const next = cache.plan(input());
    expect(next.pending()).toBe(0);
    expect(next.results()).toHaveLength(4);
    next.results().forEach((r, i) => expect(r).toBe(made[i]));
    expect(cache.computed).toBe(4);
  });

  it('a plan the drawing has left behind still works out what it was asked, under its own key', () => {
    many(3);
    slow();
    const cache = new ResultCache();
    const old = cache.plan(input());
    vi.restoreAllMocks();
    // the cutter changes meanwhile
    cam().setSettings({ toolId: 't1' });
    const current = cache.plan(input());
    old.fill(1000);
    // the old plan's lines are the 6 mm ones: the current plan, asking for 8 mm, does not take them
    expect(current.results().every((r) => r.diameter === 8)).toBe(true);
    current.fill(1000);
    expect(
      cache
        .plan(input())
        .results()
        .every((r) => r.diameter === 8),
    ).toBe(true);
  });
});

describe('a large part waits for the next slice: the edit does not wait for the library', () => {
  /**
   * A 40 × 40 square made of `n` points along its edges: a part of many points that has corners to round (a circle cut inside
   * is itself and has no line to show), centred on x = `cx`
   */
  const ring = (n: number, cx = 0): Contour => ({
    closed: true,
    points: Array.from({ length: n }, (_, k) => {
      const t = (4 * k) / n; // 0…4 along the perimeter
      const side = Math.floor(t);
      const u = (t - side) * 40;
      const [x, y] = [
        [u, 0],
        [40, u],
        [40 - u, 40],
        [0, 40 - u],
      ][side]!;
      return { x: cx + x! - 20, y: y! - 20 };
    }),
  });
  /** No clock to run out – only the cap on what a call may take (`inlinePoints`) is left to see */
  const byPoints = () => new ResultCache({ sliceMs: Infinity });

  it('the most a call takes is RESULT_INLINE_POINTS points of a part: that many is made in plan(), one more is not', () => {
    expect(RESULT_INLINE_POINTS).toBe(150);
    cam().add([ring(RESULT_INLINE_POINTS), ring(RESULT_INLINE_POINTS + 1, 100)]);
    for (const id of ids()) cam().setItem(id, { kind: 'inside' });
    const cache = byPoints();
    const plan = cache.plan(input());
    expect(cache.computed).toBe(1);
    expect(plan.pending()).toBe(1);
    expect(plan.results().map((r) => r.item)).toEqual([ids()[0]]);
  });

  it('what is left is made by fill, which takes any part – the first of them, whatever the budget', () => {
    cam().add([ring(400), ring(60, 100)]);
    for (const id of ids()) cam().setItem(id, { kind: 'inside' });
    const cache = byPoints();
    const plan = cache.plan(input());
    // the small one is made, the large one waits
    expect(plan.results().map((r) => r.item)).toEqual([ids()[1]]);
    expect(plan.pending()).toBe(1);
    expect(plan.fill(0)).toBe(0);
    expect(plan.results().map((r) => r.item)).toEqual(ids());
    expect(cache.computed).toBe(2);
    // … and a plan made after that finds both
    const next = cache.plan(input());
    expect(next.pending()).toBe(0);
    expect(cache.computed).toBe(2);
  });

  it('the islands of a pocket count with it: a plain rectangle round a ring of points is as large as the ring', () => {
    cam().add([rect(-60, -60, 120, 120), ring(RESULT_INLINE_POINTS)]);
    const [pocket, island] = ids() as [number, number];
    cam().setItem(pocket, { kind: 'pocket' });
    cam().setItem(island, { kind: 'on' });
    const cache = byPoints();
    // (4 points of its own and 150 of the island's: over the cap)
    const plan = cache.plan(input());
    expect(plan.pending()).toBe(1);
    expect(cache.computed).toBe(0);
    plan.fill(1000);
    expect(plan.results().map((r) => r.item)).toEqual([pocket]);
    // … where the island has fewer the same pocket is made at once
    cam().removeItem(island);
    cam().add([ring(100)]);
    cam().setItem(ids().at(-1)!, { kind: 'on' });
    const small = byPoints();
    expect(small.plan(input()).pending()).toBe(0);
  });

  it('the default cache is the page’s own cap: the same 150, and the 8 ms of the clock besides', () => {
    cam().add([ring(RESULT_INLINE_POINTS + 1)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
    const plan = new ResultCache().plan(input());
    expect(plan.pending()).toBe(1);
  });
});

describe('the page keeps one cache: a view that is mounted anew finds what was worked out', () => {
  it('is a ResultCache, and the same lines come back from it for the same drawing', () => {
    expect(resultCache).toBeInstanceOf(ResultCache);
    cam().add([rect(0, 0, 40, 30)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
    const first = resultCache.plan(input());
    first.fill(1000);
    const lines1 = first.results();
    const count = resultCache.computed;
    // another view: the same cache, nothing asked of the library
    const again = resultCache.plan(input());
    expect(again.pending()).toBe(0);
    expect(resultCache.computed).toBe(count);
    expect(again.results()[0]).toBe(lines1[0]);
  });
});

describe('the length of stretches', () => {
  const square: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it('an open polyline is the sum of its segments, a closed one has its closing segment too', () => {
    expect(stretchesLength([{ points: square, closed: false }])).toBeCloseTo(30, 12);
    expect(stretchesLength([{ points: square, closed: true }])).toBeCloseTo(40, 12);
  });

  it('stretches together, a single point and none', () => {
    expect(
      stretchesLength([
        { points: square, closed: true },
        { points: square.slice(0, 2), closed: false },
      ]),
    ).toBeCloseTo(50, 12);
    expect(stretchesLength([{ points: [{ x: 5, y: 5 }], closed: true }])).toBe(0);
    expect(stretchesLength([])).toBe(0);
  });
});

describe('the back of a two-sided part: made from its mirror, put back where it lies', () => {
  function back(kind: 'inside' | 'pocket' = 'inside', relief: 'dogbone' | 'tbone' | null = null) {
    cam().add([ELL]);
    cam().setTwoSided({ thickness: 12 });
    cam().setItem(ids()[0]!, { side: 'back', kind, relief });
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    const [h0, h1] = holes.map((h) => ({
      x: h.contours[0]!.circle!.cx,
      y: h.contours[0]!.circle!.cy,
    })) as [Point, Point];
    return flipFor(cam().project!.twoSided!.axis, { a: h0, b: h1 });
  }

  it('is the library’s result of the flipped contour, its stretches mirrored back with the same flip', () => {
    const flip = back();
    const part = items().find((i) => i.registration === undefined)!;
    const mirrored = flipContours(part.contours, flip)[0]!;
    const direct = finishedPart({ contour: mirrored, kind: 'inside', toolDiameter: 6 });
    expect(direct.stretches.length).toBeGreaterThan(0);
    const expected = direct.stretches.map((s) => ({
      ...s,
      points: s.points.map((p) => flipPoint(flip, p)),
    }));
    const [mine] = lines(fresh());
    expect(mine!.stretches).toEqual(expected);
    // … and every point of it lies on the arc of a corner of the part as drawn: round the five convex corners of the L, centres (3,3), (37,3), (37,17), (17,37), (3,37) …
    const corners = [
      { x: 3, y: 3 },
      { x: 37, y: 3 },
      { x: 37, y: 17 },
      { x: 17, y: 37 },
      { x: 3, y: 37 },
    ];
    for (const s of mine!.stretches)
      for (const p of s.points) {
        expect(corners.some((c) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - 3) < 0.03)).toBe(
          true,
        );
      }
  });

  it('a T-bone at the corners of a square, on the back: what the library makes of the flipped contour, as the program cuts it', () => {
    cam().add([rect(0, 0, 40, 40)]);
    cam().setTwoSided({ thickness: 12 });
    const id = ids()[0]!;
    cam().setItem(id, { kind: 'inside', relief: 'tbone' });
    cam().setItem(id, { side: 'back' });
    const [h0, h1] = items()
      .filter((i) => i.registration !== undefined)
      .map((h) => ({ x: h.contours[0]!.circle!.cx, y: h.contours[0]!.circle!.cy })) as [
      Point,
      Point,
    ];
    const flip = flipFor(cam().project!.twoSided!.axis, { a: h0, b: h1 });
    const mine = lines(fresh())[0]!;
    const part = items().find((i) => i.registration === undefined)!;
    const fromMirror = finishedPart({
      contour: flipContours(part.contours, flip)[0]!,
      kind: 'inside',
      toolDiameter: 6,
      relief: 'tbone',
    }).stretches.map((s) => ({ ...s, points: s.points.map((p) => flipPoint(flip, p)) }));
    expect(mine.stretches).toEqual(fromMirror);
  });

  it('a pocket on the back: its islands are the back parts, laid as the program has them', () => {
    cam().add([
      rect(0, 0, 100, 80),
      { ...ELL, points: ELL.points.map((p) => ({ x: p.x + 30, y: p.y + 20 })) },
    ]);
    cam().setTwoSided({ thickness: 12 });
    const [pocket, island] = ids() as [number, number];
    cam().setItem(pocket, { kind: 'pocket', side: 'back' });
    cam().setItem(island, { kind: 'on', side: 'back' });
    const holes = items().filter((i) => i.registration !== undefined);
    const [h0, h1] = holes.map((h) => ({
      x: h.contours[0]!.circle!.cx,
      y: h.contours[0]!.circle!.cy,
    })) as [Point, Point];
    const flip = flipFor(cam().project!.twoSided!.axis, { a: h0, b: h1 });
    const parts = items().filter((i) => i.registration === undefined);
    const direct = finishedPart({
      contour: flipContours(parts[0]!.contours, flip)[0]!,
      kind: 'pocket',
      toolDiameter: 6,
      islands: [flipContours(parts[1]!.contours, flip)[0]!.points],
    });
    const cache = fresh();
    const mine = lines(cache).find((r) => r.item === pocket)!;
    expect(mine.stretches).toEqual(
      direct.stretches.map((s) => ({ ...s, points: s.points.map((p) => flipPoint(flip, p)) })),
    );
    expect(mine.stretches.length).toBeGreaterThan(4);
    // … and it is not worked out again: the back's contours are made anew by every list the program is made from, so
    // the key of an island must be the contour as it was DRAWN – asked twice, the same object and no more work
    const count = cache.computed;
    expect(lines(cache).find((r) => r.item === pocket)).toBe(mine);
    expect(lines(cache).find((r) => r.item === pocket)).toBe(mine);
    expect(cache.computed).toBe(count);
  });

  it('a front part is not made with the back’s parts for islands: the sides are two lists', () => {
    cam().add([
      rect(0, 0, 100, 80),
      { ...ELL, points: ELL.points.map((p) => ({ x: p.x + 30, y: p.y + 20 })) },
      rect(300, 0, 60, 40),
    ]);
    cam().setTwoSided({ thickness: 12 });
    const [pocket, small, away] = ids() as [number, number, number];
    cam().setItem(pocket, { kind: 'pocket' });
    cam().setItem(small, { kind: 'on', side: 'back' });
    cam().setItem(away, { side: 'back' });
    const cache = fresh();
    const mine = lines(cache).find((r) => r.item === pocket)!;
    // the L lies in the pocket but is on the other side: it is no island – the four corners only
    expect(mine.stretches).toHaveLength(4);
  });

  it('the way the part is turned is a key: another axis, or a hole that moved, is made anew', () => {
    back();
    const cache = fresh();
    const [before] = lines(cache);
    expect(cache.computed).toBe(1);
    expect(lines(cache)[0]).toBe(before);
    expect(cache.computed).toBe(1);
    cam().setTwoSided({ axis: 'y' });
    const [turned] = lines(cache);
    expect(cache.computed).toBe(2);
    expect(turned).not.toBe(before);
    // a hole that a finger moved changes where the line lies
    cam().setTwoSided({ axis: 'x' });
    const hole = items().find((i) => i.registration !== undefined)!;
    const shifted = items().map((i) =>
      i.id === hole.id
        ? {
            ...i,
            contours: [
              {
                ...i.contours[0]!,
                circle: { ...i.contours[0]!.circle!, cx: i.contours[0]!.circle!.cx + 4 },
              },
            ],
          }
        : i,
    );
    const before2 = lines(cache)[0];
    const after = cache.plan(input({ items: shifted })).results()[0];
    expect(after).not.toBe(before2);
  });

  it('a back part without the two holes is not cut: no line, front parts keep theirs', () => {
    cam().add([rect(0, 0, 60, 40), rect(100, 0, 60, 40)]);
    cam().setTwoSided({ thickness: 12 });
    const [a, b] = ids() as [number, number];
    cam().setItem(a, { kind: 'inside' });
    cam().setItem(b, { kind: 'inside', side: 'back' });
    expect(lines(fresh()).map((r) => r.item)).toEqual([a, b]);
    // (the holes are taken away: only the registration holes make a flip)
    const without = items().filter((i) => i.registration === undefined);
    const results = fresh()
      .plan(input({ items: without }))
      .results();
    expect(results.map((r) => r.item)).toEqual([a]);
  });
});

describe('what the legend says of it', () => {
  it('none, one cutter, or the cutters differ – the same candidates as the lines', () => {
    cam().add([rect(0, 0, 40, 30), rect(100, 0, 40, 30)]);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'one', diameter: 6 });
    cam().setItem(ids()[1]!, { toolId: 'f2' });
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'many' });
    // the one that differs is not cut (hidden): one again
    cam().setHidden(ids()[1]!, true);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'one', diameter: 6 });
  });

  it('a part that has no stretch is named all the same: the legend says what is cut, not what is drawn', () => {
    cam().add([rect(0, 0, 5, 5)]);
    cam().setItem(ids()[0]!, { kind: 'inside' });
    expect(lines(fresh())).toEqual([]);
    expect(resultLegend(items(), cutters(), null)).toEqual({ kind: 'one', diameter: 6 });
  });
});

/** (a point near a centre: for choosing which arc a stretch is) */
function near2(p: Point, c: Point, r: number) {
  return Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - r) < 0.05;
}
