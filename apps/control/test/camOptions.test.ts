import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasCorners, hasDirection, hasOptions, through } from '../src/lib/camOptions';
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
