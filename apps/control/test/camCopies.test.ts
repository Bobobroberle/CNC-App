import { circle, rectangle } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import {
  arrayPlan,
  arraySource,
  CIRCLE_VERTICES,
  defaultPitch,
  DEFAULT_GAP,
  ghostParts,
  ghostShape,
  ghostVertices,
  GHOST_VERTICES,
  MAX_ELEMENTS,
  MAX_EXTENT,
  MAX_FIELD,
  SLOW_FROM,
  whole,
  type ArrayPlan,
  type ArraySource,
} from '../src/lib/camCopies';
import type { CamItem } from '../src/lib/camItems';
import { MAX_ITEMS, MAX_POINTS } from '../src/lib/camProject';

/** A part with the given contours, as far as the raster looks at one */
const part = (
  id: number,
  contours: ReturnType<typeof rectangle>[],
  own: Partial<CamItem> = {},
): CamItem =>
  ({
    id,
    group: id,
    source: contours,
    contours,
    placement: [1, 0, 0, 1, 0, 0],
    ...own,
  }) as unknown as CamItem;

/** A part of 40 × 20 mm at the origin: the box every hand-checked number below starts from */
const plate = () => part(1, [rectangle(0, 0, 40, 20)]);

const source = (own: Partial<ArraySource> = {}): ArraySource => ({
  box: { minX: 0, minY: 0, maxX: 40, maxY: 20 },
  parts: 1,
  points: 4,
  seen: 1,
  items: 1,
  drawnPoints: 4,
  ...own,
});

const ready = (plan: ArrayPlan) => {
  expect(plan.kind).toBe('ready');
  return plan as Extract<ArrayPlan, { kind: 'ready' }>;
};

describe('the plan of a raster', () => {
  it('lays columns × rows with the room between the boxes, the original first, row by row', () => {
    // 3 columns, 2 rows, 10 mm apart: a part of 40 × 20 is 50 mm and 30 mm from the next one
    const plan = ready(arrayPlan({ columns: 3, rows: 2, mode: 'gap', value: 10 }, source()));
    expect([plan.columns, plan.rows, plan.count]).toEqual([3, 2, 6]);
    expect([plan.pitchX, plan.pitchY]).toEqual([50, 30]);
    expect(plan.offsets).toEqual([
      { x: 50, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 30 },
      { x: 50, y: 30 },
      { x: 100, y: 30 },
    ]);
    // the box of the whole result: the original's box and the last copy's
    expect(plan.box).toEqual({ minX: 0, minY: 0, maxX: 140, maxY: 50 });
    expect(plan.overlap).toBe(false);
  });

  it('takes a pitch as the distance of the middles – the same in both ways – and warns where parts then overlap', () => {
    const plan = ready(arrayPlan({ columns: 3, rows: 2, mode: 'pitch', value: 25 }, source()));
    expect([plan.pitchX, plan.pitchY]).toEqual([25, 25]);
    expect(plan.offsets).toEqual([
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 0, y: 25 },
      { x: 25, y: 25 },
      { x: 50, y: 25 },
    ]);
    // 25 is less than the 40 the part is wide, more than the 20 it is high: the neighbours of a row overlap
    expect(plan.overlap).toBe(true);
    expect(plan.box).toEqual({ minX: 0, minY: 0, maxX: 90, maxY: 45 });
    // only the way that has a neighbour counts: one column of parts 25 apart, each 20 high, is clear
    const column = ready(arrayPlan({ columns: 1, rows: 3, mode: 'pitch', value: 25 }, source()));
    expect(column.overlap).toBe(false);
    // …and a pitch of 15 across a column of parts 20 high is not
    expect(
      ready(arrayPlan({ columns: 1, rows: 3, mode: 'pitch', value: 15 }, source())).overlap,
    ).toBe(true);
    // a pitch of exactly the width touches, it does not overlap; a gap of 0 is the same thing
    expect(
      ready(arrayPlan({ columns: 4, rows: 1, mode: 'pitch', value: 40 }, source())).overlap,
    ).toBe(false);
    expect(ready(arrayPlan({ columns: 4, rows: 1, mode: 'gap', value: 0 }, source())).overlap).toBe(
      false,
    );
  });

  it('takes the default of a mode where nothing is typed: 10 mm of room, and a pitch that clears the larger side', () => {
    const gap = ready(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: undefined }, source()));
    expect(gap.pitchX).toBe(40 + DEFAULT_GAP);
    // a number that is none is the default too (a part of a gap is never silently nothing)
    expect(
      ready(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: NaN }, source())).pitchX,
    ).toBe(50);
    expect(defaultPitch(source().box)).toBe(50);
    const pitch = ready(
      arrayPlan({ columns: 2, rows: 2, mode: 'pitch', value: undefined }, source()),
    );
    expect([pitch.pitchX, pitch.pitchY]).toEqual([50, 50]);
    expect(pitch.overlap).toBe(false);
    // a box of 12.3 × 4: the larger side and 10 mm, rounded up
    expect(defaultPitch({ minX: 0, minY: 0, maxX: 12.3, maxY: 4 })).toBe(23);
  });

  it('is columns × rows and nothing else: the last row is never ragged, up to the limit', () => {
    // 21 × 20 was 401 pieces under the old cap of 400 copies – now 420, every cell of every row
    const plan = ready(arrayPlan({ columns: 21, rows: 20, mode: 'gap', value: 5 }, source()));
    expect(plan.count).toBe(420);
    expect(plan.offsets).toHaveLength(419);
    for (let rows = 1; rows <= 30; rows++) {
      const p = arrayPlan({ columns: 20, rows, mode: 'gap', value: 5 }, source());
      if (p.kind === 'ready') expect(p.offsets).toHaveLength(p.columns * p.rows - 1);
    }
    // exactly 600 is there, one more is not
    const top = ready(arrayPlan({ columns: 20, rows: 30, mode: 'gap', value: 5 }, source()));
    expect(top.count).toBe(MAX_ELEMENTS);
    expect(top.offsets).toHaveLength(MAX_ELEMENTS - 1);
    expect(top.offsets.at(-1)).toEqual({ x: 19 * 45, y: 29 * 25 });
  });

  it('refuses more than 600 pieces with the numbers it compared – and lists nothing for it', () => {
    expect(arrayPlan({ columns: 21, rows: 30, mode: 'gap', value: 5 }, source())).toEqual({
      kind: 'over',
      columns: 21,
      rows: 30,
      count: 630,
      limit: 600,
    });
    expect(arrayPlan({ columns: 601, rows: 1, mode: 'pitch', value: 5 }, source()).kind).toBe(
      'over',
    );
    // a number with too many digits is a count before it is anything else: nothing is listed, nothing is slow
    const started = performance.now();
    const huge = arrayPlan({ columns: 9999, rows: 9999, mode: 'gap', value: 5 }, source());
    expect(huge).toEqual({
      kind: 'over',
      columns: 9999,
      rows: 9999,
      count: 99_980_001,
      limit: 600,
    });
    // beyond what a field takes it is that number (a typed 1e12 reads as the largest the field allows)
    expect(arrayPlan({ columns: 1e12, rows: 1, mode: 'gap', value: 5 }, source())).toMatchObject({
      kind: 'over',
      columns: MAX_FIELD,
      count: MAX_FIELD,
    });
    expect(
      arrayPlan({ columns: Infinity, rows: 2, mode: 'gap', value: 5 }, source()),
    ).toMatchObject({ kind: 'over', columns: MAX_FIELD });
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('reads the numbers of columns and rows as whole numbers of at least one', () => {
    expect([whole(2.4), whole(2.5), whole(0), whole(-3), whole(undefined), whole(NaN)]).toEqual([
      2, 3, 1, 1, 1, 1,
    ]);
    expect(whole(MAX_FIELD + 1)).toBe(MAX_FIELD);
    // 1.5 columns are 2, a typed 0 is 1
    const plan = ready(arrayPlan({ columns: 1.5, rows: 0, mode: 'gap', value: 10 }, source()));
    expect([plan.columns, plan.rows, plan.count]).toEqual([2, 1, 2]);
  });

  it('is nothing to make for one piece, and nothing for a selection that has no part', () => {
    for (const [columns, rows] of [
      [1, 1],
      [undefined, undefined],
      [0, 0.2],
      [NaN, -1],
    ] as const) {
      expect(arrayPlan({ columns, rows, mode: 'gap', value: 10 }, source())).toEqual({
        kind: 'single',
        columns: 1,
        rows: 1,
      });
    }
    // only registration holes selected: nothing is copied of them (there are two)
    expect(
      arrayPlan({ columns: 3, rows: 3, mode: 'gap', value: 10 }, source({ parts: 0 })),
    ).toEqual({ kind: 'nothing' });
  });

  it('refuses a pitch that is no length', () => {
    for (const value of [0, -5, NaN, Infinity * -1]) {
      expect(
        arrayPlan({ columns: 2, rows: 2, mode: 'pitch', value }, source()),
        String(value),
      ).toEqual({ kind: 'pitch', columns: 2, rows: 2, value });
    }
    // a gap may be anything that is a number: a negative one lays the parts over each other, and the plan says so
    const over = ready(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: -10 }, source()));
    expect(over.pitchX).toBe(30);
    expect(over.overlap).toBe(true);
    // a gap beyond the width the other way round: the copies go to the left, the box of the result with them
    const back = ready(arrayPlan({ columns: 2, rows: 2, mode: 'gap', value: -50 }, source()));
    expect([back.pitchX, back.pitchY]).toEqual([-10, -30]);
    expect(back.box).toEqual({ minX: -10, minY: -30, maxX: 40, maxY: 20 });
  });

  it('refuses what a project file could not carry again – items and points', () => {
    // a group of 10 contours, 200 pieces, beside the 100 items held already: 100 + 199 × 10 = 2090 items
    const items = arrayPlan(
      { columns: 200, rows: 1, mode: 'gap', value: 5 },
      source({ parts: 10, items: 100 }),
    );
    expect(items).toEqual({
      kind: 'large',
      columns: 200,
      rows: 1,
      count: 200,
      what: 'items',
      each: 10,
      total: 100 + 199 * 10,
      limit: MAX_ITEMS,
    });
    // 600 pieces of one part is within the file's 2000 items; 600 pieces of four parts are not (in a grid: one row of
    // 600 would be longer than a raster may be)
    expect(
      arrayPlan({ columns: 30, rows: 20, mode: 'gap', value: 5 }, source({ parts: 1, items: 1 }))
        .kind,
    ).toBe('ready');
    expect(
      arrayPlan({ columns: 30, rows: 20, mode: 'gap', value: 5 }, source({ parts: 4, items: 4 })),
    ).toMatchObject({ kind: 'large', what: 'items', total: 4 + 599 * 4 });
    // exactly the limit of items is allowed (1401 + 599 = 2000), one more is not
    expect(
      arrayPlan(
        { columns: 30, rows: 20, mode: 'gap', value: 5 },
        source({ parts: 1, items: 1401 }),
      ),
    ).toMatchObject({ kind: 'ready' });
    expect(
      arrayPlan(
        { columns: 30, rows: 20, mode: 'gap', value: 5 },
        source({ parts: 1, items: 1402 }),
      ),
    ).toMatchObject({ kind: 'large', total: 2001 });
    // the points of the contours: 600 pieces of 800 points are 480 000 beside the 4 held
    expect(
      arrayPlan(
        { columns: 30, rows: 20, mode: 'gap', value: 5 },
        source({ points: 800, drawnPoints: 800 }),
      ),
    ).toEqual({
      kind: 'large',
      columns: 30,
      rows: 20,
      count: 600,
      what: 'points',
      each: 800,
      total: 800 + 599 * 800,
      limit: MAX_POINTS,
    });
    expect(
      arrayPlan(
        { columns: 25, rows: 20, mode: 'gap', value: 5 },
        source({ points: 800, drawnPoints: 800 }),
      ).kind,
    ).toBe('ready');
  });
});

describe('how far a raster may reach', () => {
  const far = (plan: ArrayPlan) => {
    expect(plan.kind).toBe('far');
    return plan as Extract<ArrayPlan, { kind: 'far' }>;
  };

  it('refuses a spacing that takes the copies beyond 20 m – gap or pitch – with the size it asked for and the limit', () => {
    expect(MAX_EXTENT).toBe(20_000);
    // 3 columns of a part 40 wide, 1e20 apart: 40 + 2 × (40 + 1e20)
    const gap = far(arrayPlan({ columns: 3, rows: 1, mode: 'gap', value: 1e20 }, source()));
    expect(gap).toEqual({
      kind: 'far',
      columns: 3,
      rows: 1,
      size: 40 + 2 * (40 + 1e20),
      axis: 'x',
      limit: MAX_EXTENT,
    });
    // the same for the pitch, and in the other direction when the rows are what is long (a part 20 high)
    expect(far(arrayPlan({ columns: 2, rows: 1, mode: 'pitch', value: 1e20 }, source())).size).toBe(
      40 + 1e20,
    );
    const high = far(arrayPlan({ columns: 1, rows: 3, mode: 'pitch', value: 15_000 }, source()));
    expect([high.axis, high.size]).toEqual(['y', 20 + 2 * 15_000]);
    // a negative gap is as far as a positive one: the copies go the other way
    expect(far(arrayPlan({ columns: 2, rows: 2, mode: 'gap', value: -1e20 }, source())).size).toBe(
      Math.abs(40 - 1e20 + 40 * 0) + 40,
    );
  });

  it('refuses where a float has no size any more – 1e308 times a count, Infinity – and lists nothing for it', () => {
    const started = performance.now();
    for (const mode of ['gap', 'pitch'] as const) {
      for (const value of [1e300, 1e308, Number.MAX_VALUE, Infinity]) {
        const plan = far(arrayPlan({ columns: 9, rows: 9, mode, value }, source()));
        // (a size the page can show: the panel says "über …" for what is not a length)
        expect(plan.size >= 1e300, `${mode} ${value}`).toBe(true);
      }
    }
    expect(
      far(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: -Infinity }, source())).size,
    ).toBe(Infinity);
    // one column has no reach to the side, whatever the spacing: only the rows are what is far
    const column = far(arrayPlan({ columns: 1, rows: 2, mode: 'gap', value: Infinity }, source()));
    expect([column.axis, column.size]).toEqual(['y', Infinity]);
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('allows what is exactly 20 m and refuses a hair more – the size is the part and the reach of its copies', () => {
    // 40 wide, pitch 19 960: 40 + 19 960 = 20 000
    expect(
      ready(arrayPlan({ columns: 2, rows: 1, mode: 'pitch', value: 19_960 }, source())).count,
    ).toBe(2);
    const over = far(arrayPlan({ columns: 2, rows: 1, mode: 'pitch', value: 19_960.5 }, source()));
    expect(over.size).toBe(20_000.5);
    // the longer side is the one told: both are over, the larger is named
    const both = far(arrayPlan({ columns: 2, rows: 2, mode: 'pitch', value: 30_000 }, source()));
    expect([both.axis, both.size]).toEqual(['x', 30_040]);
    // the count is checked first (nothing is multiplied for 9999 × 9999), then the spacing, then the project file
    expect(arrayPlan({ columns: 9999, rows: 9999, mode: 'gap', value: 1e20 }, source()).kind).toBe(
      'over',
    );
    expect(
      arrayPlan(
        { columns: 30, rows: 20, mode: 'gap', value: 1e20 },
        source({ parts: 10, items: 100 }),
      ).kind,
    ).toBe('far');
  });

  it('keeps a number that is none the default of the gap, and a pitch of Infinity is far, not "no length"', () => {
    expect(
      ready(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: NaN }, source())).pitchX,
    ).toBe(50);
    expect(arrayPlan({ columns: 2, rows: 1, mode: 'pitch', value: NaN }, source()).kind).toBe(
      'pitch',
    );
    expect(arrayPlan({ columns: 2, rows: 1, mode: 'pitch', value: Infinity }, source()).kind).toBe(
      'far',
    );
  });
});

describe('nothing in sight', () => {
  it('is nothing to copy where every selected part is hidden – no numbers are looked at', () => {
    expect(
      arrayPlan({ columns: 3, rows: 1, mode: 'gap', value: 10 }, source({ parts: 2, seen: 0 })),
    ).toEqual({ kind: 'hidden' });
    expect(
      arrayPlan({ columns: 9999, rows: 9999, mode: 'gap', value: 1e20 }, source({ seen: 0 })),
    ).toEqual({ kind: 'hidden' });
    // registration holes alone are still nothing, not hidden
    expect(
      arrayPlan({ columns: 3, rows: 1, mode: 'gap', value: 10 }, source({ parts: 0, seen: 0 })),
    ).toEqual({ kind: 'nothing' });
  });

  it('says how many parts the raster adds, and the slow notice starts where measured', () => {
    // 20 pieces of 3 parts: 19 copies of each of the 3 parts
    const plan = ready(
      arrayPlan({ columns: 5, rows: 4, mode: 'gap', value: 10 }, source({ parts: 3, seen: 3 })),
    );
    expect(plan.made).toBe(19 * 3);
    expect(SLOW_FROM).toBe(50);
    expect(ready(arrayPlan({ columns: 2, rows: 1, mode: 'gap', value: 10 }, source())).made).toBe(
      1,
    );
  });
});

describe('what a raster starts from', () => {
  it('is the box of the parts in sight, what one copy adds and what the drawing holds', () => {
    const holes = part(9, [circle(5, 5, 3)], { registration: 1 });
    const a = plate();
    const b = part(2, [rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    const taken = arraySource([a, b, holes], [a, holes]);
    const rect = rectangle(0, 0, 40, 20).points.length;
    const round = circle(5, 5, 3).points.length;
    expect(taken).toEqual({
      box: { minX: 0, minY: 0, maxX: 40, maxY: 20 },
      // the registration hole is no part: it is not copied
      parts: 1,
      points: rect,
      seen: 1,
      items: 3,
      drawnPoints:
        rect + (rectangle(100, 0, 10, 10).points.length + circle(105, 5, 2).points.length) + round,
    });
    // nothing selected has no source
    expect(arraySource([a, b], [])).toBeNull();
  });

  it('measures from the parts only: a registration hole outside them is no edge, and neither is a part that is hidden', () => {
    // the holes of a two-sided drawing lie a little outside the part – the gap is the room between PARTS
    const outside = part(9, [circle(-22, 10, 3)], { registration: 1 });
    const other = part(8, [circle(62, 10, 3)], { registration: 2 });
    const a = plate();
    const withHoles = arraySource([a, outside, other], [a, outside, other])!;
    expect(withHoles.box).toEqual({ minX: 0, minY: 0, maxX: 40, maxY: 20 });
    expect([withHoles.parts, withHoles.seen]).toEqual([1, 1]);
    // the gap is then 10 mm between the parts: pitch 50, not 94
    expect(
      ready(arrayPlan({ columns: 2, rows: 2, mode: 'gap', value: 10 }, withHoles)).pitchX,
    ).toBe(50);
    // a hidden part rides along and is no edge (the rule of aligning); every part hidden: its own box, and none in sight
    const away = part(7, [rectangle(200, 0, 10, 10)], { hidden: true });
    const mixed = arraySource([a, away], [a, away])!;
    expect(mixed.box).toEqual({ minX: 0, minY: 0, maxX: 40, maxY: 20 });
    expect([mixed.parts, mixed.seen]).toEqual([2, 1]);
    const nothing = arraySource([a, away], [away])!;
    expect(nothing.box).toEqual({ minX: 200, minY: 0, maxX: 210, maxY: 10 });
    expect([nothing.parts, nothing.seen]).toEqual([1, 0]);
    // only registration holes selected: a box and no part – "nothing", as ever
    const holesOnly = arraySource([a, outside], [outside])!;
    expect([holesOnly.parts, holesOnly.seen]).toEqual([0, 0]);
    expect(holesOnly.box).toEqual({ minX: -23.5, minY: 8.5, maxX: -20.5, maxY: 11.5 });
  });
});

describe('what a ghost costs', () => {
  it('draws the parts in sight and no registration hole – a circle counts as an arc', () => {
    const shown = plate();
    const hidden = part(2, [rectangle(50, 0, 10, 10)], { hidden: true });
    const hole = part(3, [circle(5, 5, 3)], { registration: 2 });
    expect(ghostParts([shown, hidden, hole])).toEqual([shown]);
    expect(ghostVertices([shown])).toBe(rectangle(0, 0, 40, 20).points.length);
    expect(ghostVertices([shown, part(4, [circle(5, 5, 3), rectangle(0, 0, 1, 1)])])).toBe(
      rectangle(0, 0, 40, 20).points.length + CIRCLE_VERTICES + rectangle(0, 0, 1, 1).points.length,
    );
    expect(ghostVertices([])).toBe(0);
  });

  it('is boxes above the budget, outlines up to it – 600 copies of a part of 60 vertices stay outlines', () => {
    expect(ghostShape(60, 600)).toBe('outline');
    expect(GHOST_VERTICES).toBe(60 * 600);
    expect(ghostShape(60, 601)).toBe('boxes');
    expect(ghostShape(61, 600)).toBe('boxes');
    expect(ghostShape(4, 2)).toBe('outline');
    expect(ghostShape(0, 600)).toBe('outline');
  });
});
