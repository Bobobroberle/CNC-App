import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  hasCorners,
  hasDirection,
  hasOptions,
  oneGroup,
  optionParts,
  through,
} from '../src/lib/camOptions';
import { cam, items, resetTools, scene } from './camToolsFixtures';

beforeEach(() => {
  scene();
});
afterEach(resetTools);

describe('through: the kinds of cut that go right through the material', () => {
  it('is the outline and the hole, nothing else', () => {
    expect(through('outside')).toBe(true);
    expect(through('inside')).toBe(true);
    expect(through('pocket')).toBe(false);
    expect(through('on')).toBe(false);
    expect(through('drill')).toBe(false);
    expect(through('none')).toBe(false);
  });
});

describe('the options a part has', () => {
  it('corners the cutter cannot reach: the corners of a pocket and the notch of an outline – not a plain plate', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    // an L: its inner corner at (10, 10) is a notch the cutter, cutting around the outside, cannot get into
    cam().add([
      {
        closed: true,
        points: [
          { x: 0, y: 0 },
          { x: 40, y: 0 },
          { x: 40, y: 10 },
          { x: 10, y: 10 },
          { x: 10, y: 40 },
          { x: 0, y: 40 },
        ],
      },
    ]);
    const [plate, ell] = items();
    expect(plate!.kind).toBe('outside');
    // a plain rectangle has four convex corners and no notch: the outline reaches all of it
    expect(hasCorners(plate!)).toBe(false);
    expect(hasCorners(ell!)).toBe(true);
    // the same rectangle as a pocket: the cutter rounds all four corners
    cam().setItem(plate!.id, { kind: 'pocket' });
    expect(hasCorners(items()[0]!)).toBe(true);
    // the way round: any closed contour that is cut around or cleared
    expect(hasDirection(items()[0]!)).toBe(true);
    expect(hasDirection(ell!)).toBe(true);
  });

  it('a circle has no corner, but a closed contour is cut around', () => {
    cam().add([circle(60, 15, 8)]);
    const round = items()[0]!;
    expect(hasCorners(round)).toBe(false);
    expect(hasDirection(round)).toBe(true);
  });

  it('an engraving on the line and a part that is not cut have no way round to choose', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const id = items()[0]!.id;
    cam().setItem(id, { kind: 'on' });
    expect(hasDirection(items()[0]!)).toBe(false);
    expect(hasCorners(items()[0]!)).toBe(false);
    cam().setItem(id, { kind: 'none' });
    expect(hasDirection(items()[0]!)).toBe(false);
  });

  it('hasOptions: tabs, corners, direction, the sides of a two-sided part or a cutter to choose make a block', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const id = items()[0]!.id;
    expect(hasOptions(items()[0]!, false, false)).toBe(true);
    cam().setItem(id, { kind: 'drill' });
    expect(hasOptions(items()[0]!, false, false)).toBe(false);
    expect(hasOptions(items()[0]!, true, false)).toBe(true);
    expect(hasOptions(items()[0]!, false, true)).toBe(true);
  });
});

describe('optionParts: whose options the window shows', () => {
  it('nothing for no selection, the part for one part, every contour for one group', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
    const all = items();
    expect(optionParts(all, null)).toEqual([]);
    // the first thing added: group of its own; the two contours added together: a group of two
    const first = all[0]!;
    expect(optionParts(all, first.group).map((i) => i.id)).toEqual([first.id]);
    const grouped = all[1]!;
    expect(all[2]!.group).toBe(grouped.group);
    expect(optionParts(all, grouped.group).map((i) => i.id)).toEqual([all[1]!.id, all[2]!.id]);
  });

  it('several groups, or everything over several parts, have no block; "everything" over one part has it', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const one = items();
    expect(optionParts(one, 'all').map((i) => i.id)).toEqual([one[0]!.id]);
    cam().add([rectangle(60, 0, 100, 30)]);
    const two = items();
    expect(optionParts(two, 'all')).toEqual([]);
    expect(optionParts(two, [two[0]!.group, two[1]!.group])).toEqual([]);
  });

  it('"everything" of a drawing that is ONE group of several contours has all of them – whatever way the group is selected; over two groups none', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
    const one = items();
    expect(optionParts(one, 'all').map((i) => i.id)).toEqual(one.map((i) => i.id));
    expect(optionParts(one, one[0]!.group).map((i) => i.id)).toEqual(one.map((i) => i.id));
    expect(oneGroup(one)).toBe(true);
    cam().add([rectangle(200, 0, 240, 30)]);
    const two = items();
    expect(oneGroup(two)).toBe(false);
    expect(optionParts(two, 'all')).toEqual([]);
    // a registration hole is no part: it never makes a group of two
    expect(optionParts(two, [two[0]!.group, two[2]!.group])).toEqual([]);
  });
});
