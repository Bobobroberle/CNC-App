import { circle, rectangle, toolpaths, type Contour, type CutSettings } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import type { CamItem } from '../src/lib/camItems';
import {
  CUT_KINDS,
  cutPlaces,
  groupPlaces,
  hasOrder,
  isCutKind,
  MAX_SEQ,
  movedGroupSeqs,
  movedSeqs,
  movedUnitSeqs,
  rankKey,
  rankOf,
  ranksOfGroup,
  splitRanks,
  unitsOfRank,
  wishedPlace,
  type CutPlace,
} from '../src/lib/camOrder';

const item = (id: number, over: Partial<CamItem> = {}): CamItem => ({
  id,
  group: id,
  source: [],
  placement: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
  contours: [],
  kind: 'drill',
  tabs: false,
  relief: null,
  side: 'front',
  ...over,
});

describe('the order the parts are cut in', () => {
  it('names the kinds in the order the library cuts them – checked against a program', () => {
    // one thing of each kind, put to the library in the reverse of the order it cuts them in
    const s: CutSettings = {
      toolDiameter: 2,
      depth: 1,
      stepdown: 1,
      stepover: 0.4,
      feed: 1000,
      plungeFeed: 300,
      rampAngle: 90,
      safeZ: 5,
      climb: true,
    };
    const contours: Contour[] = [
      rectangle(0, 0, 100, 100),
      rectangle(10, 10, 30, 30),
      rectangle(50, 50, 20, 20),
      rectangle(75, 75, 10, 10),
      circle(90, 20, 2),
    ];
    const kinds = ['outside', 'inside', 'on', 'pocket', 'drill'] as const;
    const path = toolpaths(
      contours,
      contours.map((_, i) => ({ contour: i, kind: kinds[i]! })),
      s,
    );
    expect(path.cuts.map((c) => kinds[c.op])).toEqual([...CUT_KINDS]);
    expect(CUT_KINDS.every(isCutKind)).toBe(true);
    expect(isCutKind('none')).toBe(false);
  });

  it('counts the parts of a kind among themselves, a part with several contours once', () => {
    const places = cutPlaces([
      { item: 7, kind: 'drill' },
      { item: 3, kind: 'outside' },
      { item: 9, kind: 'drill' },
      { item: 7, kind: 'drill' },
      { item: 5, kind: 'drill' },
      { item: 4, kind: 'none' },
      { item: 8, kind: 'pocket' },
    ]);
    expect(Object.fromEntries(places)).toEqual({
      7: { n: 1, of: 3, kind: 'drill' },
      9: { n: 2, of: 3, kind: 'drill' },
      5: { n: 3, of: 3, kind: 'drill' },
      3: { n: 1, of: 1, kind: 'outside' },
      8: { n: 1, of: 1, kind: 'pocket' },
    });
    expect(cutPlaces([]).size).toBe(0);
  });

  it('lists the rank of a part: its kind, its side, in the order cut – and only what is cut', () => {
    const items = [
      item(1),
      item(2),
      item(3, { side: 'back' }),
      item(4, { hidden: true }),
      item(5, { kind: 'pocket' }),
      item(6, { registration: 1 }),
      item(7),
    ];
    const places: Record<number, CutPlace> = {
      1: { n: 3, of: 3, kind: 'drill' },
      2: { n: 1, of: 3, kind: 'drill' },
      3: { n: 1, of: 1, kind: 'drill' },
      4: { n: 2, of: 3, kind: 'drill' },
      5: { n: 1, of: 1, kind: 'pocket' },
      6: { n: 1, of: 3, kind: 'drill' },
      // 7 is not cut: it has no place
    };
    expect(rankOf(items[0]!, items, places).map((i) => i.id)).toEqual([2, 1]);
    expect(rankOf(items[2]!, items, places).map((i) => i.id)).toEqual([3]);
    expect(rankOf(items[4]!, items, places).map((i) => i.id)).toEqual([5]);
  });

  it('moves a part one place and numbers the whole rank by place', () => {
    const rank = [item(10), item(11), item(12), item(13)];
    expect(movedSeqs(rank, 12, -1)).toEqual(
      new Map([
        [10, 0],
        [12, 1],
        [11, 2],
        [13, 3],
      ]),
    );
    expect(movedSeqs(rank, 11, 1)).toEqual(
      new Map([
        [10, 0],
        [12, 1],
        [11, 2],
        [13, 3],
      ]),
    );
    // the first cannot go earlier, the last not later, a stranger not at all
    expect(movedSeqs(rank, 10, -1)).toBeNull();
    expect(movedSeqs(rank, 13, 1)).toBeNull();
    expect(movedSeqs(rank, 99, 1)).toBeNull();
    expect(movedSeqs([], 1, 1)).toBeNull();
  });

  it('never numbers beyond what a project file may hold', () => {
    const rank = Array.from({ length: MAX_SEQ + 20 }, (_, i) => item(i + 1));
    const moved = movedSeqs(rank, MAX_SEQ + 19, -1)!;
    expect(Math.max(...moved.values())).toBe(MAX_SEQ);
    expect(moved.get(MAX_SEQ + 19)).toBe(MAX_SEQ);
  });

  it('says the place a number asks for – among the numbered parts of the rank, never the number as it stands', () => {
    // six holes numbered 0…5, then the one with the number 2 given back to the route: the numbers have a gap
    const items = [0, 1, undefined, 3, 4, 5].map((seq, i) =>
      item(i + 1, seq === undefined ? {} : { seq }),
    );
    const places: Record<number, CutPlace> = {
      1: { n: 1, of: 6, kind: 'drill' },
      2: { n: 2, of: 6, kind: 'drill' },
      3: { n: 6, of: 6, kind: 'drill' },
      4: { n: 3, of: 6, kind: 'drill' },
      5: { n: 4, of: 6, kind: 'drill' },
      6: { n: 5, of: 6, kind: 'drill' },
    };
    // the parts with the numbers 3, 4, 5 ask for places 3, 4, 5 – not 4, 5, 6 – and are cut there: nothing to say
    expect(items.map((i) => wishedPlace(i, items, places))).toEqual([1, 2, undefined, 3, 4, 5]);
    expect(items.map((i) => wishedPlace(i, items, places) === places[i.id]?.n)).toEqual([
      true,
      true,
      false,
      true,
      true,
      true,
    ]);
    // numbers that are shared ask for the same place: whichever the route puts second is not where it asked
    const tie = [item(1, { seq: 0 }), item(2, { seq: 0 }), item(3, { seq: 1 })];
    expect(tie.map((i) => wishedPlace(i, tie, {}))).toEqual([1, 1, 1]);
    const cut: Record<number, CutPlace> = {
      1: { n: 1, of: 3, kind: 'drill' },
      2: { n: 2, of: 3, kind: 'drill' },
      3: { n: 3, of: 3, kind: 'drill' },
    };
    expect(tie.map((i) => wishedPlace(i, tie, cut))).toEqual([1, 1, 3]);
  });

  it('counts only what is cut the same way: not another kind or side, not a hidden part, not one that is not cut', () => {
    const here = item(1, { seq: 5 });
    const items = [
      here,
      item(2, { seq: 0 }),
      item(3, { seq: 1, kind: 'pocket' }),
      item(4, { seq: 2, side: 'back' }),
      item(5, { seq: 3, hidden: true }),
      item(6, { seq: 4 }),
      item(7, { seq: 4, registration: 1 }),
    ];
    const places: Record<number, CutPlace> = {
      1: { n: 3, of: 3, kind: 'drill' },
      2: { n: 1, of: 3, kind: 'drill' },
      6: { n: 2, of: 3, kind: 'drill' },
    };
    // only parts 2 and 6 come before it – and when part 6 is not cut (no place), it is no part of the rank
    expect(wishedPlace(here, items, places)).toBe(3);
    delete places[6];
    expect(wishedPlace(here, items, places)).toBe(2);
    // a part without a number asks for nothing
    expect(wishedPlace(item(9), items, places)).toBeUndefined();
  });

  it('knows whether any part has a number', () => {
    expect(hasOrder([item(1), item(2)])).toBe(false);
    expect(hasOrder([item(1), item(2, { seq: 0 })])).toBe(true);
  });
});

/** A part of a group: the id is the part's, `group` the block it belongs to (a part alone is a group of its own) */
const member = (id: number, group: number, over: Partial<CamItem> = {}) =>
  item(id, { group, ...over });
const ids = (rank: readonly CamItem[]) => rank.map((i) => i.id);

describe('a group is one unit of the order', () => {
  // places 1…5 of a rank of holes: a part alone, two parts of the group 9 with another group's part between them, a part alone
  const interleaved = () => [member(1, 1), member(2, 9), member(3, 3), member(4, 9), member(5, 5)];

  it('makes units of a rank: by group, in the order of the first member, the members in the order they are cut', () => {
    expect(unitsOfRank(interleaved()).map(ids)).toEqual([[1], [2, 4], [3], [5]]);
    // a part alone is a unit; nothing is none
    expect(unitsOfRank([member(7, 7), member(8, 8)]).map(ids)).toEqual([[7], [8]]);
    expect(unitsOfRank([])).toEqual([]);
    // the order of the rank, not of the group number or the id, decides who is first
    expect(unitsOfRank([member(6, 2), member(5, 9), member(4, 2)]).map(ids)).toEqual([[6, 4], [5]]);
  });

  it('moves the block one place and numbers the rank so that its parts lie side by side – by hand', () => {
    // earlier: the block takes the place of the part before it, the part before comes after the block
    expect(movedUnitSeqs(interleaved(), 9, -1)).toEqual(
      new Map([
        [2, 0],
        [4, 1],
        [1, 2],
        [3, 3],
        [5, 4],
      ]),
    );
    // later: the part between its members goes in front of it – the block is closed up where it ends
    expect(movedUnitSeqs(interleaved(), 9, 1)).toEqual(
      new Map([
        [1, 0],
        [3, 1],
        [2, 2],
        [4, 3],
        [5, 4],
      ]),
    );
    // a part alone moves past a block as one step, not part by part
    expect(movedUnitSeqs(interleaved(), 3, -1)).toEqual(
      new Map([
        [1, 0],
        [3, 1],
        [2, 2],
        [4, 3],
        [5, 4],
      ]),
    );
  });

  it('cannot move before the first unit or after the last – even where its parts lie apart – nor where it is not in the rank', () => {
    const rank = [member(1, 9), member(2, 2), member(3, 9)];
    // (the block is the first unit: it does not go earlier, though a part of it is not the first cut)
    expect(movedUnitSeqs(rank, 9, -1)).toBeNull();
    expect(movedUnitSeqs(rank, 2, 1)).toBeNull();
    expect(movedUnitSeqs(rank, 9, 1)).toEqual(
      new Map([
        [2, 0],
        [1, 1],
        [3, 2],
      ]),
    );
    expect(movedUnitSeqs(rank, 2, -1)).toEqual(
      new Map([
        [2, 0],
        [1, 1],
        [3, 2],
      ]),
    );
    expect(movedUnitSeqs(rank, 99, 1)).toBeNull();
    expect(movedUnitSeqs([], 1, 1)).toBeNull();
  });

  it('is the old move of one part where every unit is a part alone', () => {
    const rank = [member(10, 10), member(11, 11), member(12, 12), member(13, 13)];
    // by hand: the third goes earlier, the numbers are the places 0…3
    expect(movedUnitSeqs(rank, 12, -1)).toEqual(
      new Map([
        [10, 0],
        [12, 1],
        [11, 2],
        [13, 3],
      ]),
    );
    for (const { id } of rank) {
      for (const by of [-1, 1] as const) {
        expect(movedUnitSeqs(rank, id, by), `part ${id} by ${by}`).toEqual(movedSeqs(rank, id, by));
      }
    }
  });

  it('never numbers beyond what a project file may hold', () => {
    const rank = Array.from({ length: MAX_SEQ + 20 }, (_, i) => member(i + 1, i + 1));
    const moved = movedUnitSeqs(rank, MAX_SEQ + 19, -1)!;
    expect(Math.max(...moved.values())).toBe(MAX_SEQ);
    expect(moved.get(MAX_SEQ + 19)).toBe(MAX_SEQ);
  });

  // front: holes 1 2 9 (and 5, hidden, 8, without a place, 6, not cut); pockets 10 3. back: holes 4 11. The group 7 has the parts
  // 2 3 4 5 6 8 and a registration hole 12 (a hole is no part: it is in no rank)
  const scene = () => {
    const items = [
      member(1, 1),
      member(2, 7),
      member(9, 9),
      member(3, 7, { kind: 'pocket' }),
      member(10, 10, { kind: 'pocket' }),
      member(4, 7, { side: 'back' }),
      member(11, 11, { side: 'back' }),
      member(5, 7, { hidden: true }),
      member(6, 7, { kind: 'none' }),
      member(8, 7),
      member(12, 7, { registration: 1 }),
    ];
    const places: Record<number, CutPlace> = {
      1: { n: 1, of: 3, kind: 'drill' },
      2: { n: 2, of: 3, kind: 'drill' },
      9: { n: 3, of: 3, kind: 'drill' },
      10: { n: 1, of: 2, kind: 'pocket' },
      3: { n: 2, of: 2, kind: 'pocket' },
      4: { n: 1, of: 2, kind: 'drill' },
      11: { n: 2, of: 2, kind: 'drill' },
      12: { n: 3, of: 3, kind: 'drill' },
    };
    return { items, places };
  };

  it('finds the ranks a group has parts in – the kinds in the order they are cut, the front before the back – and only those', () => {
    const { items, places } = scene();
    // (hidden 5, not cut 6, without a place 8 and the registration hole 12 are in none)
    expect(ranksOfGroup(7, items, places).map(ids)).toEqual([
      [1, 2, 9],
      [4, 11],
      [10, 3],
    ]);
    expect(ranksOfGroup(9, items, places).map(ids)).toEqual([[1, 2, 9]]);
    // nothing of it is cut: no rank
    expect(ranksOfGroup(5, items, places)).toEqual([]);
    expect(ranksOfGroup(99, items, places)).toEqual([]);
  });

  it('moves a group in every rank it has parts in – and only in those where it can – and numbers its hidden part behind the others', () => {
    const { items, places } = scene();
    // earlier: the holes of the front (the group is second), the pockets (second); the holes of the back – it is first there – stay.
    // In the front holes the group's hidden part 5 is numbered too, behind the part of it that is cut (2, 5 = 0, 1); the others
    // follow: 1 and 9 = 2, 3. The part 8 (no place: not cut, not hidden) and the part 6 (not cut at all) get no number.
    expect(movedGroupSeqs(items, places, 7, -1)).toEqual(
      new Map([
        [2, 0],
        [5, 1],
        [1, 2],
        [9, 3],
        [3, 0],
        [10, 1],
      ]),
    );
    // later: the front holes (second of three: 1 9 and then the block 2 5), the back holes (first of two); the pockets – it is last there – stay
    expect(movedGroupSeqs(items, places, 7, 1)).toEqual(
      new Map([
        [1, 0],
        [9, 1],
        [2, 2],
        [5, 3],
        [11, 0],
        [4, 1],
      ]),
    );
    // a group in one rank at its end: nowhere to go
    expect(movedGroupSeqs(items, places, 9, 1)).toBeNull();
    // (the hidden part of ANOTHER group goes behind its own group's cut part, never into 9's unit)
    expect(movedGroupSeqs(items, places, 9, -1)).toEqual(
      new Map([
        [1, 0],
        [9, 1],
        [2, 2],
        [5, 3],
      ]),
    );
    // nothing of it is cut, or no such group
    expect(movedGroupSeqs(items, places, 5, 1)).toBeNull();
    expect(movedGroupSeqs(items, places, 99, -1)).toBeNull();
    expect(movedGroupSeqs([], {}, 1, 1)).toBeNull();
  });

  it('says where a group is cut: the first and last place of its parts in every rank – read from the places, never counted again', () => {
    const { items, places } = scene();
    // (all that has the group, the registration hole too: it is no part and has no entry)
    const parts = items.filter((i) => i.group === 7);
    expect(groupPlaces(places, parts)).toEqual([
      { kind: 'drill', side: 'front', first: 2, last: 2, of: 3, count: 1 },
      { kind: 'drill', side: 'back', first: 1, last: 1, of: 2, count: 1 },
      { kind: 'pocket', side: 'front', first: 2, last: 2, of: 2, count: 1 },
    ]);
    // several parts in one rank: from the first to the last of them (apart as they are), the count of the parts;
    // the kinds in the order they are cut whatever the order of the parts
    const group = [
      member(21, 20, { kind: 'outside' }),
      member(22, 20),
      member(23, 20),
      member(24, 20),
      member(25, 20, { kind: 'none' }),
    ];
    const at: Record<number, CutPlace> = {
      21: { n: 7, of: 7, kind: 'outside' },
      22: { n: 3, of: 9, kind: 'drill' },
      23: { n: 5, of: 9, kind: 'drill' },
      24: { n: 4, of: 9, kind: 'drill' },
      25: { n: 1, of: 1, kind: 'drill' },
    };
    expect(groupPlaces(at, group)).toEqual([
      { kind: 'drill', side: 'front', first: 3, last: 5, of: 9, count: 3 },
      { kind: 'outside', side: 'front', first: 7, last: 7, of: 7, count: 1 },
    ]);
    // nothing cut: no entry
    expect(groupPlaces({}, group)).toEqual([]);
    expect(groupPlaces(at, [])).toEqual([]);
  });
});

describe('a block move numbers the parts that are hidden – behind the members of their own group', () => {
  // A (own group 1), the group 9 = a, b, c (b is hidden: not in the rank), B (own group 2): the places the program gave
  const rank = [member(1, 1), member(2, 9), member(4, 9), member(5, 5)];
  const hidden = [member(3, 9, { hidden: true })];

  it('puts the hidden part right behind the last member of its unit that is cut – by hand', () => {
    // the block goes earlier: units [A] [a c + b] [B] -> [a c b] [A] [B]: a 0, c 1, b 2, A 3, B 4
    expect(movedUnitSeqs(rank, 9, -1, hidden)).toEqual(
      new Map([
        [2, 0],
        [4, 1],
        [3, 2],
        [1, 3],
        [5, 4],
      ]),
    );
    // later: [A] [B] [a c b]: A 0, B 1, a 2, c 3, b 4
    expect(movedUnitSeqs(rank, 9, 1, hidden)).toEqual(
      new Map([
        [1, 0],
        [5, 1],
        [2, 2],
        [4, 3],
        [3, 4],
      ]),
    );
    // without it (the move of the parts that are cut alone, as before): no number for b
    expect(movedUnitSeqs(rank, 9, -1)).toEqual(
      new Map([
        [2, 0],
        [4, 1],
        [1, 2],
        [5, 3],
      ]),
    );
  });

  it('does it for every group of the rank, not only the one that moves – and not for a group none of whose parts is cut here', () => {
    // the group 7 (x, y) has y hidden; the group 9 moves later past it: units [x + y] [a c] -> [a c] [x y]
    const r = [member(10, 7), member(2, 9), member(4, 9)];
    const hiddenParts = [member(11, 7, { hidden: true }), member(30, 30, { hidden: true })];
    expect(movedUnitSeqs(r, 9, -1, hiddenParts)).toEqual(
      new Map([
        [2, 0],
        [4, 1],
        [10, 2],
        [11, 3],
      ]),
    );
    // (part 30 has a group of its own and no member cut here: no unit, no number – it is left as it is)
    expect(movedUnitSeqs(r, 9, -1, hiddenParts)!.has(30)).toBe(false);
  });

  it('is the move it was where nothing is hidden – one more argument changes no number', () => {
    for (const by of [-1, 1] as const) {
      expect(movedUnitSeqs(rank, 9, by, [])).toEqual(movedUnitSeqs(rank, 9, by));
    }
  });
});

describe('where the cutters keep a group apart', () => {
  const cutter = (map: Record<number, number>) => (i: CamItem) => map[i.id];
  const places: Record<number, CutPlace> = {
    1: { n: 1, of: 6, kind: 'drill' },
    2: { n: 2, of: 6, kind: 'drill' },
    4: { n: 3, of: 6, kind: 'drill' },
    5: { n: 4, of: 6, kind: 'drill' },
    6: { n: 5, of: 6, kind: 'drill' },
    3: { n: 6, of: 6, kind: 'drill' },
  };
  const group = [member(2, 9), member(3, 9), member(4, 9)];

  it('names a rank in which the group is cut with two cutters – and no other', () => {
    // part 3 is cut with the second cutter (index 1), the others with the first
    expect([...splitRanks(group, places, cutter({ 2: 0, 3: 1, 4: 0 }))]).toEqual(['drill/front']);
    // one cutter for all of it: none
    expect(splitRanks(group, places, cutter({ 2: 0, 3: 0, 4: 0 })).size).toBe(0);
    // a part of the group on the back with its own cutter is another rank: each rank has one cutter
    const both = [member(2, 9), member(3, 9, { side: 'back' })];
    expect(
      splitRanks(both, { ...places, 3: { n: 1, of: 1, kind: 'drill' } }, cutter({ 2: 0, 3: 1 }))
        .size,
    ).toBe(0);
  });

  it('leaves out what is not cut: a part without a place, without a cutter, a kind that is not cut', () => {
    // part 3 has no place, part 4 no cutter, part 2 is cut: one cutter in all
    const some = { 2: places[2]!, 4: places[4]! };
    expect(splitRanks(group, some, cutter({ 2: 0, 3: 1 })).size).toBe(0);
    expect(
      splitRanks([member(2, 9, { kind: 'none' }), member(4, 9)], places, cutter({ 2: 0, 4: 1 }))
        .size,
    ).toBe(0);
    expect(splitRanks([], places, cutter({})).size).toBe(0);
  });

  it('reads the rank key as the panel does: kind and side', () => {
    expect(rankKey({ kind: 'drill', side: 'front' })).toBe('drill/front');
    expect(rankKey(member(3, 9, { kind: 'pocket', side: 'back' }))).toBe('pocket/back');
  });
});
