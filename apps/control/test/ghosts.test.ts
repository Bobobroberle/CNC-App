import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GHOST_VERTICES } from '../src/lib/camCopies';
import type { CamItem } from '../src/lib/camItems';
import { GhostMaker } from '../src/render/ghosts';

/** A canvas path that counts what is put into it, and how many there are */
let made = 0;
class FakePath {
  moves = 0;
  constructor() {
    made++;
  }
  moveTo() {
    this.moves++;
  }
  lineTo() {}
  arc() {}
  closePath() {}
}

const part = (id: number, contours: ReturnType<typeof rectangle>[], own: Partial<CamItem> = {}) =>
  ({
    id,
    group: id,
    source: contours,
    contours,
    placement: [1, 0, 0, 1, 0, 0],
    ...own,
  }) as unknown as CamItem;

const plate = () => part(1, [rectangle(10, 20, 40, 20)]);
const ask = (
  columns: number | undefined,
  rows: number | undefined,
  value: number | undefined = 10,
) => ({
  columns,
  rows,
  mode: 'gap' as const,
  value,
});

beforeEach(() => {
  made = 0;
  vi.stubGlobal('Path2D', FakePath);
});
afterEach(() => vi.unstubAllGlobals());

describe('the ghosts of a raster', () => {
  it('are the copies of the selection: the offsets of the plan, the box of one copy and of the whole raster', () => {
    const ghosts = new GhostMaker().make([plate()], 1, ask(3, 2))!;
    expect(ghosts.offsets).toEqual([
      { x: 50, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 30 },
      { x: 50, y: 30 },
      { x: 100, y: 30 },
    ]);
    expect(ghosts.box).toEqual({ minU: 10, maxU: 50, minV: 20, maxV: 40 });
    expect(ghosts.extent).toEqual({ minU: 10, maxU: 150, minV: 20, maxV: 70 });
    expect(ghosts.outline).toBeInstanceOf(FakePath);
  });

  it('go the other way where the copies do', () => {
    // a gap of −50 puts each copy to the left of and below the one before
    const ghosts = new GhostMaker().make([plate()], 1, ask(2, 2, -50))!;
    expect(ghosts.extent).toEqual({ minU: 0, maxU: 50, minV: -10, maxV: 40 });
  });

  it('are none where there is nothing to draw', () => {
    const maker = new GhostMaker();
    const hole = part(2, [circle(5, 5, 3)], { registration: 1 });
    const hidden = part(3, [rectangle(0, 0, 5, 5)], { hidden: true });
    // nothing selected, or what is selected is no part, or no part in sight
    expect(maker.make([plate()], null, ask(3, 3))).toBeNull();
    expect(maker.make([plate(), hole], 2, ask(3, 3))).toBeNull();
    expect(maker.make([plate(), hidden], 3, ask(3, 3))).toBeNull();
    expect(maker.summary).toBe('');
    // one piece, a pitch that is none, more than 600
    expect(maker.make([plate()], 1, ask(1, 1))).toBeNull();
    expect(maker.make([plate()], 1, { columns: 2, rows: 2, mode: 'pitch', value: 0 })).toBeNull();
    expect(maker.make([plate()], 1, ask(21, 30))).toBeNull();
    expect(maker.summary).toBe('');
  });

  it('are the same objects while nothing changes – a keystroke that changes nothing paints nothing', () => {
    const maker = new GhostMaker();
    const items = [plate()];
    const first = maker.make(items, 1, ask(3, 2))!;
    expect(maker.make(items, 1, ask(3, 2))).toBe(first);
    // (a new list of the same objects is the same drawing)
    expect(maker.make([...items], 1, ask(3, 2))).toBe(first);
    // another number is another plan – and the path of the outline is not made again for it
    const more = maker.make(items, 1, ask(4, 2))!;
    expect(more).not.toBe(first);
    expect(more.offsets).toHaveLength(7);
    expect(more.outline).toBe(first.outline);
    expect(made).toBe(1);
    // the same count with other columns and rows is another plan too
    expect(maker.make(items, 1, ask(2, 4))).not.toBe(more);
    // a part that moved is another path, and the ghosts follow it
    const moved = [part(1, [rectangle(110, 20, 40, 20)])];
    const after = maker.make(moved, 1, ask(4, 2))!;
    expect(after.box).toEqual({ minU: 110, maxU: 150, minV: 20, maxV: 40 });
    expect(after.outline).not.toBe(first.outline);
  });

  it('leave out the registration holes and the hidden parts – a copy has none of the one, the table shows the other apart', () => {
    const items = [
      part(1, [rectangle(0, 0, 40, 20), rectangle(5, 5, 10, 10)]),
      part(2, [circle(5, 5, 3)], { registration: 1 }),
      part(3, [rectangle(100, 0, 10, 10)], { hidden: true }),
    ];
    const ghosts = new GhostMaker().make(items, 'all', ask(2, 1))!;
    // the outline holds the two contours of the first part, nothing of the hole or the hidden one
    expect((ghosts.outline as unknown as FakePath).moves).toBe(2);
    expect(ghosts.box).toEqual({ minU: 0, maxU: 40, minV: 0, maxV: 20 });
    // (the gap is measured from the parts in sight, as the copies are made: no hole, no hidden part is an edge)
    expect(ghosts.offsets).toEqual([{ x: 40 + 10, y: 0 }]);
  });

  it('are boxes where the outlines would be too many lines – the same plan, no path made', () => {
    const maker = new GhostMaker();
    // 120 vertices: 300 copies (a raster of 301) are 36 000 – the budget – and 301 copies are not (laid in a grid: a
    // single row of 300 parts 119 wide would be longer than a raster may be)
    const wide = part(1, [
      { points: Array.from({ length: 120 }, (_, i) => ({ x: i, y: i % 2 })), closed: true },
    ]);
    expect(120 * 300).toBe(GHOST_VERTICES);
    const outlines = maker.make([wide], 1, ask(7, 43))!;
    expect(outlines.offsets).toHaveLength(300);
    expect(outlines.outline).not.toBeNull();
    made = 0;
    const boxes = maker.make([wide], 1, ask(2, 151))!;
    expect(boxes.outline).toBeNull();
    expect(boxes.offsets).toHaveLength(301);
    expect(boxes.box).toEqual(outlines.box);
    expect(JSON.parse(maker.summary).shape).toBe('boxes');
    // back to outlines: the path made before is used again
    expect(maker.make([wide], 1, ask(7, 43))!.outline).toBe(outlines.outline);
    expect(made).toBe(0);
  });

  it('are told to the tests as a summary: the numbers, the shape and the shifts', () => {
    const maker = new GhostMaker();
    maker.make([plate()], 1, ask(3, 2));
    expect(JSON.parse(maker.summary)).toEqual({
      columns: 3,
      rows: 2,
      count: 6,
      pitch: [50, 30],
      shape: 'outline',
      first: { x: 50, y: 0 },
      last: { x: 100, y: 30 },
      offsets: [
        [50, 0],
        [100, 0],
        [0, 30],
        [50, 30],
        [100, 30],
      ],
    });
    // many copies: the first and the last, not every one
    maker.make([plate()], 1, ask(20, 30));
    const big = JSON.parse(maker.summary);
    expect(big.count).toBe(600);
    expect(big.offsets).toBeUndefined();
    expect(big.last).toEqual({ x: 19 * 50, y: 29 * 30 });
  });

  it('costs next to nothing to make again at every keystroke – 600 copies of a part of 60 vertices', () => {
    const star = part(1, [
      {
        points: Array.from({ length: 60 }, (_, i) => ({ x: i % 2 ? 3 : 8, y: i })),
        closed: true,
      },
    ]);
    const maker = new GhostMaker();
    const items = [star];
    expect(maker.make(items, 1, ask(30, 20, 4))!.offsets).toHaveLength(599);
    // alternating 29 and 30 columns: every call makes a new plan of ~600 places (the path of the part is kept)
    const started = performance.now();
    for (let i = 0; i < 200; i++) maker.make(items, 1, ask(i % 2 ? 30 : 29, 20, 4));
    const each = (performance.now() - started) / 200;
    // (measured at 0.025 ms a call, the plan alone 0.006 ms, on the development machine; the bound only catches a plan that grows with its square)
    expect(each).toBeLessThan(5);
    expect(made).toBe(1);
  });
});
