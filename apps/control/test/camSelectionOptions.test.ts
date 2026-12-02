import { circle, rectangle, type Matrix } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  commonValue,
  holdsGroupOfSeveral,
  likeDirection,
  selectionControls,
  selectionWords,
  singlyMode,
  toolControl,
  toolParts,
} from '../src/lib/camSelectionOptions';
import { place } from '../src/lib/camItems';
import { hasCorners, isSimilarity, oneGroup, PER_PART_MAX } from '../src/lib/camOptions';
import { useWorkshop } from '../src/store/workshop';
import { cam, items, resetTools, scene, SMALL, VBIT } from './camToolsFixtures';

/**
 * The pure rules of the card "Auswahl": where each control applies, what the parts have in common, the cutter of the set,
 * the words of the head, how the contours are offered one by one. The numbers are the ones a hand finds in the scene below:
 * five parts of five groups – a plate and an L cut outside (cut through, so they have tabs, a way round; the L has a notch,
 * so a relief), a hole drilled, a line engraved, a part that is not cut.
 */

/** An L with a notch the cutter cannot reach, its lower left corner at (x, 0) */
const lShape = (x: number) => ({
  closed: true,
  points: [
    { x, y: 0 },
    { x: x + 40, y: 0 },
    { x: x + 40, y: 10 },
    { x: x + 10, y: 10 },
    { x: x + 10, y: 40 },
    { x, y: 40 },
  ],
});

/** The five parts, in the order of the list: plate, L, hole, engraving, skipped */
function five() {
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([lShape(60)]);
  cam().add([circle(120, 15, 4)]);
  cam().add([rectangle(160, 0, 200, 30)]);
  cam().add([rectangle(220, 0, 260, 30)]);
  const [, , hole, engraving, skipped] = items();
  cam().setItem(hole!.id, { kind: 'drill' });
  cam().setItem(engraving!.id, { kind: 'on' });
  cam().setItem(skipped!.id, { kind: 'none' });
  return items();
}
const ids = (xs: readonly { id: number }[]) => xs.map((i) => i.id);

beforeEach(scene);
afterEach(resetTools);

describe('commonValue', () => {
  it('is the value all parts have – and null where they differ, or where there are none', () => {
    const [plate, ell] = (() => {
      cam().add([rectangle(0, 0, 40, 30)]);
      cam().add([lShape(60)]);
      return items();
    })();
    expect(commonValue([plate!, ell!], (i) => i.kind)).toBe('outside');
    expect(commonValue([plate!, ell!], (i) => i.id)).toBeNull();
    expect(commonValue([], (i) => i.kind)).toBeNull();
    // a falsy value is a value: both have no tabs switched on? both have them – and `false` stays false when all have it
    expect(commonValue([plate!, ell!], (i) => i.hidden === true)).toBe(false);
  });
});

describe('selectionControls: which parts each control applies to, and what they have in common', () => {
  it('tabs: the cuts through the material; the way round: closed contours cut around or cleared; relief: where a notch is', () => {
    const [plate, ell, hole, engraving, skipped] = five();
    const c = selectionControls([plate!, ell!, hole!, engraving!, skipped!], false);
    // plate and L (outside); not the drilled hole, the engraving or the skipped part
    expect(c.tabs).toEqual({
      ids: [plate!.id, ell!.id],
      of: 5,
      value: true,
      mixed: false,
    });
    expect(c.direction).toEqual({
      ids: [plate!.id, ell!.id],
      of: 5,
      value: 'job',
      mixed: false,
    });
    // only the L has a notch the cutter cannot reach: a plate's four corners are convex
    expect(c.relief).toEqual({ ids: [ell!.id], of: 5, value: 'none', mixed: false });
    // not a two-sided drawing: no side to choose
    expect(c.side).toBeNull();
  });

  it('a pocket has a way round and corners but no tabs; an engraving or a drill has none of the three', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    const [a, b] = items();
    cam().setItem(a!.id, { kind: 'pocket' });
    cam().setItem(b!.id, { kind: 'on' });
    const c = selectionControls(items(), false);
    expect(c.tabs).toBeNull();
    expect(c.direction?.ids).toEqual([a!.id]);
    // (a pocket's four corners are corners the cutter cannot reach)
    expect(c.relief?.ids).toEqual([a!.id]);
  });

  it('the side: every part that is cut, in a two-sided drawing – "Nicht fräsen" has none', () => {
    const parts = five();
    cam().setTwoSided({ thickness: 12 });
    const now = items().filter((i) => i.registration === undefined);
    const c = selectionControls(now, true);
    expect(c.side).toEqual({
      ids: ids(now.filter((i) => i.kind !== 'none')),
      of: 5,
      value: 'front',
      mixed: false,
    });
    expect(c.side!.ids).toHaveLength(4);
    expect(c.side!.ids).not.toContain(parts[4]!.id);
  });

  it('shows "verschieden" – no common value – where the parts it applies to differ, and only those count', () => {
    const [plate, ell, hole, engraving] = five();
    cam().setItem(ell!.id, { climb: false });
    cam().setItem(plate!.id, { tabs: false });
    cam().setItem(ell!.id, { relief: 'dogbone' });
    const now = items();
    const c = selectionControls(now, false);
    expect(c.direction).toMatchObject({ value: null, mixed: true });
    expect(c.tabs).toMatchObject({ value: null, mixed: true });
    // the relief applies to the L alone: its value is the common one, whatever the others have
    expect(c.relief).toMatchObject({ ids: [ell!.id], value: 'dogbone', mixed: false });
    // the way round of the plate alone: the same value for it
    const alone = selectionControls([now[0]!], false);
    expect(alone.direction).toMatchObject({ value: 'job', mixed: false });
    // the way round of an engraving and a hole does not count: no control
    expect(
      selectionControls(
        [hole!, engraving!].map((x) => items().find((i) => i.id === x.id)!),
        false,
      ).direction,
    ).toBeNull();
    // all climb → 'climb', all conventional → 'conventional'
    cam().setItem(plate!.id, { climb: true });
    cam().setItem(ell!.id, { climb: true });
    expect(selectionControls(items(), false).direction?.value).toBe('climb');
    cam().setItem(plate!.id, { climb: false });
    cam().setItem(ell!.id, { climb: false });
    expect(selectionControls(items(), false).direction?.value).toBe('conventional');
  });
});

describe('the cutter of a set', () => {
  it('applies to the parts that are cut: ids, the choice they have in common, the cutters that fit them all', () => {
    const [plate, ell, hole, engraving, skipped] = five();
    const all = [plate!, ell!, hole!, engraving!, skipped!];
    const tools = useWorkshop.getState().tools;
    expect(ids(toolParts(all, tools))).toEqual([plate!.id, ell!.id, hole!.id, engraving!.id]);
    const c = toolControl(all, tools, undefined, cam().settings)!;
    expect(c.ids).toEqual([plate!.id, ell!.id, hole!.id, engraving!.id]);
    expect(c.of).toBe(5);
    // none names a cutter: the empty choice, and the drawing's own (T3) is what they are cut with
    expect(c.tool.value).toBe('');
    expect(c.tool.like).toMatchObject({ same: true, from: 'drawing', toolId: 't3' });
    // a V-bit fits the hole and the engraving but not a cut-out: listed, closed – the small flat cutter fits all
    const byId = Object.fromEntries(c.tool.options.map((o) => [o.tool.id, o]));
    expect(byId[VBIT.id]).toMatchObject({ fits: false, enabled: false });
    expect(byId[SMALL.id]).toMatchObject({ fits: true, enabled: true });
    // no probe is offered
    expect(c.tool.options.some((o) => o.tool.probe === true)).toBe(false);
  });

  it('is "verschieden" where parts name different cutters, and a V-bit is open for a set it fits', () => {
    const [plate, ell, hole, engraving] = five();
    cam().setItem(plate!.id, { toolId: SMALL.id });
    const tools = useWorkshop.getState().tools;
    const now = items();
    expect(toolControl(now, tools, undefined, cam().settings)!.tool.value).toBe('mixed');
    // the hole and the engraving alone: a V-bit fits both
    const pair = now.filter((i) => [hole!.id, engraving!.id].includes(i.id));
    const onlyThose = toolControl(pair, tools, undefined, cam().settings)!;
    expect(onlyThose.tool.options.find((o) => o.tool.id === VBIT.id)).toMatchObject({
      fits: true,
      enabled: true,
    });
    expect(ell).toBeDefined();
  });

  it('has no control where the tool list has no choice and no part names a cutter; one that does keeps its row', () => {
    const [plate, ell] = five();
    // one cutter in the list: nothing to choose for a part that asks for none
    useWorkshop.setState({ tools: [SMALL] });
    let tools = useWorkshop.getState().tools;
    expect(toolControl([plate!, ell!], tools, undefined, cam().settings)).toBeNull();
    // …but a part that names a cutter keeps the row (it is what the part has), and only that part is its ids
    cam().setItem(plate!.id, { toolId: SMALL.id });
    tools = useWorkshop.getState().tools;
    const c = toolControl(items().slice(0, 2), tools, undefined, cam().settings)!;
    expect(c.ids).toEqual([plate!.id]);
    expect(c.of).toBe(2);
    // a set of parts that are not cut has none either
    const skipped = items()[4]!;
    expect(toolControl([skipped], tools, undefined, cam().settings)).toBeNull();
  });
});

describe('likeDirection: what the choice "wie der Job" gives the parts it is made for', () => {
  // The scene's drawing climbs (`climb: true`); colour A is set to conventional (climb false) below.
  const two = () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    return items();
  };
  const like = (parts = items()) => likeDirection(parts, cam().project!.colors, cam().settings);

  it('is the job’s where no colour sets the way round – and for no part', () => {
    two();
    expect(like()).toEqual({ kind: 'job' });
    expect(likeDirection([], undefined, cam().settings)).toEqual({ kind: 'job' });
  });

  it('names the colour when all parts have the same one and it sets the direction', () => {
    const [a, b] = two();
    cam().setColor('a', [a!.id, b!.id]);
    cam().setColorValue('a', { climb: false });
    expect(like()).toEqual({ kind: 'color', letter: 'a', climb: false });
    // a colour that sets nothing for the direction is no source: the job's
    cam().setColorValue('a', { climb: undefined });
    expect(like([items()[0]!])).toEqual({ kind: 'job' });
  });

  it('says "each" where the parts follow different things – another colour with the same value, or the job beside a colour (invariants:R8)', () => {
    const [a, b] = two();
    cam().setColor('a', [a!.id, b!.id]);
    cam().setColorValue('a', { climb: false });
    // B also sets conventional, but "Wie Farbe A" would be false for the part of B
    cam().setColor('b', [b!.id]);
    cam().setColorValue('b', { climb: false });
    expect(like()).toEqual({ kind: 'each' });
    // the part of A inherits conventional from its colour, the other the drawing's climb: no one name is true for both –
    // "wie der Job" was shown (and was false for A)
    cam().setColor(null, [b!.id]);
    expect(like()).toEqual({ kind: 'each' });
    // alone, each is as it is: A's part conventional by its colour, the other the job's
    expect(like([items()[0]!])).toEqual({ kind: 'color', letter: 'a', climb: false });
    expect(like([items()[1]!])).toEqual({ kind: 'job' });
  });

  it('two colours that set no way round both follow the job: the same thing, so "wie der Job"', () => {
    const [a, b] = two();
    cam().setColor('a', [a!.id]);
    cam().setColor('b', [b!.id]);
    cam().setColorValue('a', { depth: 4 });
    cam().setColorValue('b', { depth: 5 });
    expect(like()).toEqual({ kind: 'job' });
  });

  it('reads the part without its own way round: a part that has one of its own does not hide where "wie der Job" leads', () => {
    const [a, b] = two();
    cam().setColor('a', [a!.id, b!.id]);
    cam().setColorValue('a', { climb: false });
    // A's part climbs of its own – taking that away (the choice "wie der Job") gives the colour's conventional, as for the other
    cam().setItem(a!.id, { climb: true });
    expect(like()).toEqual({ kind: 'color', letter: 'a', climb: false });
  });
});

describe('the head, and how the contours are offered one by one', () => {
  it('counts one group by its contours, several things as they are, groups of several as both', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
    expect(selectionWords(items())).toBe('Gruppe aus 3 Konturen');
    cam().add([rectangle(200, 0, 240, 30)]);
    // two groups, four contours
    expect(selectionWords(items())).toBe('2 Teile, 4 Konturen');
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().add([rectangle(120, 0, 160, 30)]);
    expect(selectionWords(items())).toBe('3 Teile');
  });

  it('is a fold for one group of up to 24 contours; beyond that, or for several groups, a sentence', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, k) => rectangle(k * 50, 0, k * 50 + 40, 30));
    cam().add(many(PER_PART_MAX));
    expect(items()).toHaveLength(24);
    expect(oneGroup(items())).toBe(true);
    expect(singlyMode(items())).toBe('fold');
    cam().clear();
    cam().add(many(PER_PART_MAX + 1));
    expect(singlyMode(items())).toBe('apart');
    cam().clear();
    cam().add(many(2));
    cam().add(many(2));
    expect(oneGroup(items())).toBe(false);
    expect(singlyMode(items())).toBe('apart');
  });
});

describe('oneGroup: whether the parts are one thing – what decides between the fold and the sentence', () => {
  it('is false for no part, true for one part or the contours of one group, false for parts of several groups', () => {
    expect(oneGroup([])).toBe(false);
    cam().add([rectangle(0, 0, 40, 30)]);
    expect(oneGroup(items())).toBe(true);
    cam().clear();
    // the contours added together are one group of two
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
    expect(oneGroup(items())).toBe(true);
    expect(items()[0]!.group).toBe(items()[1]!.group);
    // a third thing added on its own is a group of its own: the three are no longer one
    cam().add([rectangle(200, 0, 240, 30)]);
    expect(oneGroup(items())).toBe(false);
    // …but the two of the first group still are
    expect(oneGroup(items().slice(0, 2))).toBe(true);
    expect(oneGroup(items().slice(1, 3))).toBe(false);
  });
});

describe('holdsGroupOfSeveral: the one case "Gruppierung aufheben" can act – the card’s sentence and that button agree', () => {
  it('is true only where a selected group holds more than one part', () => {
    expect(holdsGroupOfSeveral([])).toBe(false);
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    // two single parts: nothing to take apart
    expect(holdsGroupOfSeveral(items())).toBe(false);
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
    expect(holdsGroupOfSeveral(items())).toBe(true);
    // a group of two beside a single plate: yes (the group)
    cam().add([rectangle(200, 0, 240, 30)]);
    expect(holdsGroupOfSeveral(items())).toBe(true);
    // the plate and one contour of the group: each group is one of the parts handed in – nothing in them to take apart
    expect(holdsGroupOfSeveral([items()[0]!, items()[2]!])).toBe(false);
  });

  it('follows the button: after "Gruppierung aufheben" no selected group holds several parts', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
    cam().select('all');
    expect(holdsGroupOfSeveral(items())).toBe(true);
    cam().ungroup();
    expect(new Set(items().map((i) => i.group)).size).toBe(3);
    expect(holdsGroupOfSeveral(items())).toBe(false);
  });
});

describe('hasCorners keeps its answer per contour – and gives the one it always gave', () => {
  it('is the same for a part that was moved, turned, mirrored or scaled evenly (the stretched one: the next case)', () => {
    cam().add([lShape(0)]);
    expect(hasCorners(items()[0]!)).toBe(true);
    cam().select(items()[0]!.group);
    cam().moveTo(500, 500);
    expect(hasCorners(items()[0]!)).toBe(true);
    cam().setAngle(37);
    expect(hasCorners(items()[0]!)).toBe(true);
    cam().scale(2.5);
    expect(hasCorners(items()[0]!)).toBe(true);
    // the same part as a pocket: asked of the other side – the L's convex corners are the ones the cutter cannot reach
    cam().setItem(items()[0]!.id, { kind: 'pocket' });
    expect(hasCorners(items()[0]!)).toBe(true);
    // a plain plate has none, now and moved
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30)]);
    expect(hasCorners(items()[0]!)).toBe(false);
    cam().select(items()[0]!.group);
    cam().moveTo(10, 10);
    expect(hasCorners(items()[0]!)).toBe(false);
  });

  it('a stretched placement is its own question: items sharing ONE source answer by their own contours – in either order (tests:F4)', () => {
    // NOT reachable through the app today – every writer of a placement composes similarities, so a source and its stretched
    // copy never meet – but the cache is keyed by `source` only where the placement is a similarity, and this pins that guard
    // for a future non-uniform scale or a foreign file. A regular 13-gon: its corners turn 360 / 13 = 27.7° each, under the
    // 30° of `MIN_TURN` – a curve, no corner. Stretched 5 × along x, the corner at (5, 0) has its neighbours at
    // (4.426, ± 0.465): an interior angle of 2 · atan(0.465 / 0.574) = 78°, a turn of 102° – a corner.
    const gon = {
      closed: true,
      points: Array.from({ length: 13 }, (_, k) => ({
        x: Math.cos((2 * Math.PI * k) / 13),
        y: Math.sin((2 * Math.PI * k) / 13),
      })),
    };
    const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const STRETCH: Matrix = { a: 5, b: 0, c: 0, d: 1, e: 0, f: 0 };
    expect(isSimilarity(IDENTITY)).toBe(true);
    expect(isSimilarity(STRETCH)).toBe(false);
    cam().add([gon]);
    const base = items()[0]!;
    const made = (source: typeof base.source, placement: Matrix, kind: 'pocket' | 'inside') => ({
      ...base,
      kind,
      source,
      placement,
      contours: place(source, placement),
    });
    for (const kind of ['pocket', 'inside'] as const) {
      // each order on a fresh source (a source asked once keeps its answer for good: one order could pass by luck)
      const first = [gon];
      expect([
        hasCorners(made(first, IDENTITY, kind)),
        hasCorners(made(first, STRETCH, kind)),
      ]).toEqual([false, true]);
      const second = [gon];
      expect([
        hasCorners(made(second, STRETCH, kind)),
        hasCorners(made(second, IDENTITY, kind)),
      ]).toEqual([true, false]);
    }
  });

  it('isSimilarity: a turn, a mirror, an even scale and a shift are; a stretch along one axis and a shear are not', () => {
    const id: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    expect(isSimilarity(id)).toBe(true);
    expect(isSimilarity({ ...id, e: 12, f: -7 })).toBe(true);
    // 90° turn
    expect(isSimilarity({ a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 })).toBe(true);
    // 30° turn and an even scale of 2
    const k = 2;
    const c30 = Math.cos(Math.PI / 6) * k;
    const s30 = Math.sin(Math.PI / 6) * k;
    expect(isSimilarity({ a: c30, b: s30, c: -s30, d: c30, e: 0, f: 0 })).toBe(true);
    // mirror across the vertical line
    expect(isSimilarity({ ...id, a: -1 })).toBe(true);
    // x stretched by 2: not
    expect(isSimilarity({ ...id, a: 2 })).toBe(false);
    // a shear
    expect(isSimilarity({ ...id, c: 0.5 })).toBe(false);
  });
});
