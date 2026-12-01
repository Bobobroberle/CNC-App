import { rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CamItem } from '../src/lib/camItems';
import { isSelected } from '../src/lib/camItems';
import type { TabMark } from '../src/lib/camTabs';
import { barsOf, HEAVY_AT, outlineOf, shapesOf, StaticShapes } from '../src/render/shapes';
import { useCam } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useWorkshop } from '../src/store/workshop';

// What the table draws of the parts, and what it keeps of the parts that are not selected while a finger moves one.

/** A path that writes down how it was made */
class FakePath {
  ops: string[] = [];
  moveTo(x: number, y: number) {
    this.ops.push(`M${x},${y}`);
  }
  lineTo(x: number, y: number) {
    this.ops.push(`L${x},${y}`);
  }
  arc(x: number, y: number, r: number) {
    this.ops.push(`A${x},${y},${r}`);
  }
  closePath() {
    this.ops.push('Z');
  }
}
const ops = (p: Path2D | null) => (p as unknown as FakePath | null)?.ops.join(' ') ?? null;

const saved = (globalThis as { Path2D?: unknown }).Path2D;
beforeEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = FakePath;
});
afterEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = saved;
});

/** A part of a closed square, by id, at x */
const part = (id: number, x: number, own: Partial<CamItem> = {}): CamItem =>
  ({
    id,
    group: id,
    contours: [
      {
        closed: true,
        points: [
          { x, y: 0 },
          { x: x + 10, y: 0 },
          { x: x + 10, y: 10 },
        ],
      },
    ],
    kind: 'outside',
    side: 'front',
    ...own,
  }) as unknown as CamItem;

describe('the outline of parts', () => {
  it('is every contour in one path, closed where it is closed', () => {
    expect(ops(outlineOf([part(1, 0), part(2, 20)]))).toBe(
      'M0,0 L10,0 L10,10 Z M20,0 L30,0 L30,10 Z',
    );
  });

  it('is a circle by its true radius – and a registration hole with a cross through it', () => {
    const circle = (own: Partial<CamItem>) =>
      ({
        id: 3,
        contours: [{ closed: true, points: [], circle: { cx: 5, cy: 6, r: 2 } }],
        ...own,
      }) as unknown as CamItem;
    expect(ops(outlineOf([circle({})]))).toBe('M7,6 A5,6,2');
    expect(ops(outlineOf([circle({ registration: 1 })]))).toBe('M7,6 A5,6,2 M1,6 L9,6 M5,2 L5,10');
  });
});

describe('the shapes of a set of parts', () => {
  it('keeps the plain ones, the back, the hidden and each colour apart – a coloured part is drawn in its colour only', () => {
    const shapes = shapesOf([
      part(1, 0),
      part(2, 20, { side: 'back' }),
      part(3, 40, { hidden: true }),
      part(4, 60, { color: 'b' }),
      part(5, 80, { color: 'b', side: 'back' }),
      part(6, 100, { color: 'a' }),
    ]);
    expect(ops(shapes.outline)).toBe('M0,0 L10,0 L10,10 Z');
    expect(ops(shapes.back)).toBe('M20,0 L30,0 L30,10 Z');
    expect(ops(shapes.hidden)).toBe('M40,0 L50,0 L50,10 Z');
    // colours in the order of the colours, each with its front and its back
    expect(shapes.colored.map((g) => [g.color, ops(g.front), ops(g.back)])).toEqual([
      ['a', 'M100,0 L110,0 L110,10 Z', null],
      ['b', 'M60,0 L70,0 L70,10 Z', 'M80,0 L90,0 L90,10 Z'],
    ]);
    // a letter at each coloured part that is cut, its box in work coordinates
    expect(shapes.letters.map((l) => [l.color, l.box.minU, l.box.maxU])).toEqual([
      ['b', 60, 70],
      ['b', 80, 90],
      ['a', 100, 110],
    ]);
  });

  it('has nothing where there is nothing of a kind – no empty paths to stroke', () => {
    const shapes = shapesOf([part(1, 0)]);
    expect(shapes.back).toBeNull();
    expect(shapes.hidden).toBeNull();
    expect(shapes.colored).toEqual([]);
    expect(shapes.letters).toEqual([]);
    expect(shapesOf([]).outline).toBeNull();
  });

  it('a hidden coloured part keeps no colour on the table: it stays grey and dashed', () => {
    const shapes = shapesOf([part(1, 0, { color: 'a', hidden: true })]);
    expect(ops(shapes.hidden)).toBe('M0,0 L10,0 L10,10 Z');
    expect(shapes.colored).toEqual([]);
    expect(shapes.letters).toEqual([]);
  });

  it('the selected and the rest together are the whole drawing: every contour once', () => {
    const all = [
      part(1, 0),
      part(2, 20),
      part(3, 40, { color: 'a' }),
      part(4, 60, { side: 'back' }),
    ];
    const chosen = [all[1]!, all[3]!];
    const rest = all.filter((i) => !chosen.includes(i));
    const lines = (set: CamItem[]) => {
      const s = shapesOf(set);
      return [s.outline, s.back, ...s.colored.flatMap((g) => [g.front, g.back])]
        .flatMap((p) => ops(p)?.match(/M[^Z]*Z/g) ?? [])
        .sort();
    };
    expect([...lines(chosen), ...lines(rest)].sort()).toEqual(lines(all));
  });
});

describe('the bars of tabs', () => {
  const mark = (item: number, x: number): TabMark => ({
    item,
    c: 0,
    u: 0.1,
    x,
    y: 2,
    w: 6,
    index: -1,
    span: [
      { x: x - 3, y: 2 },
      { x: x + 3, y: 2 },
    ],
    ends: [
      { x: 0, y: 1 },
      { x: 0, y: 1 },
    ],
  });

  it('are the bar, its two ends and its middle – selected or not as told', () => {
    const bars = barsOf([mark(1, 10), mark(2, 20)], true);
    expect(bars).toEqual([
      {
        span: [
          { x: 7, y: 2 },
          { x: 13, y: 2 },
        ],
        ends: [
          { x: 0, y: 1 },
          { x: 0, y: 1 },
        ],
        at: { x: 10, y: 2 },
        selected: true,
      },
      {
        span: [
          { x: 17, y: 2 },
          { x: 23, y: 2 },
        ],
        ends: [
          { x: 0, y: 1 },
          { x: 0, y: 1 },
        ],
        at: { x: 20, y: 2 },
        selected: true,
      },
    ]);
    expect(barsOf([mark(1, 10)], false)[0]!.selected).toBe(false);
  });
});

describe('what is kept of the parts that are not selected', () => {
  const items = [part(1, 0), part(2, 20), part(3, 40)];
  const marks = [mark(1, 5), mark(2, 25)];
  function mark(item: number, x: number): TabMark {
    return {
      item,
      c: 0,
      u: 0,
      x,
      y: 0,
      w: 6,
      index: -1,
      span: [
        { x, y: 0 },
        { x: x + 1, y: 0 },
      ],
      ends: [
        { x: 0, y: 1 },
        { x: 0, y: 1 },
      ],
    };
  }

  it('is the same, the same objects with the same number, while the parts are the same objects – a new array of them is no change', () => {
    const keep = new StaticShapes();
    const first = keep.staticOf([...items], marks);
    const again = keep.staticOf([...items], [...marks]);
    expect(again.shapes).toBe(first.shapes);
    expect(again.tabs).toBe(first.tabs);
    expect(again.shapes.id).toBe(first.shapes.id);
  });

  it('is made anew – with a new number – when a part is another object, one is left out or comes in', () => {
    const keep = new StaticShapes();
    const first = keep.staticOf(items, marks);
    // a part moved: another object
    const moved = keep.staticOf([items[0]!, { ...items[1]!, id: 2 }, items[2]!], marks);
    expect(moved.shapes.id).not.toBe(first.shapes.id);
    // the tabs did not change: they keep their number
    expect(moved.tabs.id).toBe(first.tabs.id);
    // one part selected: it is not among the rest
    const selected = keep.staticOf([items[0]!, items[2]!], marks);
    expect(selected.shapes.id).not.toBe(moved.shapes.id);
    // and another tab mark – a default changed – is another picture of the tabs
    const other = keep.staticOf([items[0]!, items[2]!], [mark(1, 5), mark(2, 26)]);
    expect(other.tabs.id).not.toBe(selected.tabs.id);
    expect(other.shapes.id).toBe(selected.shapes.id);
  });

  it('carries the letters apart from the shapes and says whether the rest is heavy enough for bitmaps', () => {
    const keep = new StaticShapes();
    const some = keep.staticOf([part(1, 0, { color: 'a' })], []);
    expect(some.letters).toHaveLength(1);
    expect(some.heavy).toBe(false);
    // parts and tabs count alike: a tab is a stroke of its own, a part one path
    const many = Array.from({ length: HEAVY_AT - 1 }, (_, i) => part(i + 1, i));
    expect(keep.staticOf(many, []).heavy).toBe(false);
    expect(keep.staticOf(many, [mark(1, 0)]).heavy).toBe(true);
    const tabs = Array.from({ length: HEAVY_AT }, (_, i) => mark(1, i));
    expect(keep.staticOf([], tabs).heavy).toBe(true);
  });
});

describe('moving one part of a drawing', () => {
  const cam = () => useCam.getState();

  /** Ten parts, one selected: what the table keeps of the other nine through a drag of the finger */
  it('leaves the rest of the drawing the same objects at every step: nothing of it is made or drawn again', () => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    useWorkshop.getState().setSetup({ stock: null, fixtures: [], fixtureFrame: 'machine' });
    for (let i = 0; i < 10; i++) cam().add([rectangle(i * 30, 0, 20, 10)]);
    const group = cam().project!.items[3]!.group;
    cam().select(group);
    const keep = new StaticShapes();
    const restOf = () => cam().project!.items.filter((i) => !isSelected(i, cam().selected));
    const first = keep.shapesOf(restOf());
    const drag = cam().drag()!;
    for (let step = 1; step <= 5; step++) {
      drag.move(step * 3, step, 0);
      expect(keep.shapesOf(restOf())).toBe(first);
    }
    drag.end();
    // the part that moved is another object, the rest are the ones they were
    expect(cam().project!.items.filter((i) => isSelected(i, cam().selected))).toHaveLength(1);
    expect(keep.shapesOf(restOf())).toBe(first);
    // another selection is another rest
    cam().select(cam().project!.items[5]!.group);
    expect(keep.shapesOf(restOf())).not.toBe(first);
  });
});
