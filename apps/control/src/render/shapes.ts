import { colorOf, colorsInUse } from '../lib/camGroups';
import { itemsBounds, type CamItem } from '../lib/camItems';
import type { TabMark } from '../lib/camTabs';
import type { ColorLetter, DrawingShapes, DrawingStatic, TabBar } from './draw';
import type { Extent } from './paths';

/** The outline of parts as one path: circles by their true radius, a registration hole with a cross through it */
export function outlineOf(items: readonly CamItem[]): Path2D {
  const path = new Path2D();
  for (const item of items) {
    for (const c of item.contours) {
      if (c.circle) {
        const { cx, cy, r } = c.circle;
        path.moveTo(cx + r, cy);
        path.arc(cx, cy, r, 0, Math.PI * 2);
        if (item.registration !== undefined) {
          // A registration hole: a cross through it, so it is not taken for a part's hole.
          path.moveTo(cx - 2 * r, cy);
          path.lineTo(cx + 2 * r, cy);
          path.moveTo(cx, cy - 2 * r);
          path.lineTo(cx, cy + 2 * r);
        }
        continue;
      }
      c.points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
      if (c.closed) path.closePath();
    }
  }
  return path;
}

/** The shapes of a set of parts and the letters of the coloured ones (the table writes those upright, per frame) */
export interface PartShapes extends DrawingShapes {
  letters: readonly ColorLetter[];
}

const extentOf = (b: { minX: number; minY: number; maxX: number; maxY: number }): Extent => ({
  minU: b.minX,
  maxU: b.maxX,
  minV: b.minY,
  maxV: b.maxY,
});

/**
 * What the table draws of a set of parts, each kind in one path: the outline of those that are cut and have no colour, the
 * hidden ones apart (they are not cut), each colour group's own – a part with a colour is drawn in it, never twice – and the
 * back of a two-sided part. `letters` is the letter of each coloured part that is cut, at its box.
 */
export function shapesOf(items: readonly CamItem[]): PartShapes {
  const hidden = items.filter((i) => i.hidden === true);
  const cut = items.filter((i) => i.hidden !== true);
  const plain = (i: CamItem) => colorOf(i) === undefined;
  const plainFront = cut.filter((i) => i.side !== 'back' && plain(i));
  const plainBack = cut.filter((i) => i.side === 'back' && plain(i));
  return {
    outline: plainFront.length > 0 ? outlineOf(plainFront) : null,
    back: plainBack.length > 0 ? outlineOf(plainBack) : null,
    hidden: hidden.length > 0 ? outlineOf(hidden) : null,
    colored: colorsInUse(cut).map((color) => {
      const mine = cut.filter((i) => colorOf(i) === color);
      const front = mine.filter((i) => i.side !== 'back');
      const back = mine.filter((i) => i.side === 'back');
      return {
        color,
        front: front.length > 0 ? outlineOf(front) : null,
        back: back.length > 0 ? outlineOf(back) : null,
      };
    }),
    letters: cut.flatMap((i) => {
      const color = colorOf(i);
      const b = color === undefined ? null : itemsBounds([i]);
      return color && b ? [{ color, box: extentOf(b) }] : [];
    }),
  };
}

/** The bars of tabs as the table draws them */
export const barsOf = (marks: readonly TabMark[], selected: boolean): TabBar[] =>
  marks.map((m) => ({ span: m.span, ends: m.ends, at: { x: m.x, y: m.y }, selected }));

/** The same objects in the same order */
function same<T>(a: readonly T[] | null, b: readonly T[]): boolean {
  if (a === null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

let nextId = 1;

/**
 * The rest of a drawing is painted from bitmaps from this many parts and tabs on (a tab counts as much as a part: it is
 * the one that is drawn many times – a stroke each, a part is one path). Measured with slots of four tabs each, 1280 × 720
 * at 2.25 pixels per px, software canvas: 50 slots (250) hold 60 frames a second straight, 200 (1 000) 45, 400 25.
 */
export const HEAVY_AT = 400;

/**
 * Keeps what the table draws of the parts that are NOT selected for as long as it is the same – so that moving one part
 * (a store change every move of the finger) neither builds those paths again nor makes their bitmaps be drawn again: an
 * unselected part keeps its identity through a move (`store/cam.ts` `drag`), as do the tab marks of an unchanged part
 * (`itemTabMarks` keeps them per part). A selection, an edit or another default gives another list, and a new result.
 */
export class StaticShapes {
  private items: readonly CamItem[] | null = null;
  private shapes: (PartShapes & { id: number }) | null = null;
  private marks: readonly TabMark[] | null = null;
  private tabs: { id: number; bars: readonly TabBar[] } | null = null;

  /** The shapes of `items` (the parts that are not selected) */
  shapesOf(items: readonly CamItem[]): PartShapes & { id: number } {
    if (this.shapes === null || !same(this.items, items)) {
      this.items = items;
      this.shapes = { id: nextId++, ...shapesOf(items) };
    }
    return this.shapes;
  }

  /** The tabs of those parts: their marks, as `drawnTabMarks` made them */
  tabsOf(marks: readonly TabMark[]): { id: number; bars: readonly TabBar[] } {
    if (this.tabs === null || !same(this.marks, marks)) {
      this.marks = marks;
      this.tabs = { id: nextId++, bars: barsOf(marks, false) };
    }
    return this.tabs;
  }

  /** What `drawTable` takes: the one for the parts that are not selected */
  staticOf(
    items: readonly CamItem[],
    marks: readonly TabMark[],
  ): DrawingStatic & { letters: readonly ColorLetter[] } {
    const shapes = this.shapesOf(items);
    return {
      shapes,
      tabs: this.tabsOf(marks),
      heavy: items.length + marks.length >= HEAVY_AT,
      letters: shapes.letters,
    };
  }
}
