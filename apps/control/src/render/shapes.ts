import { colorOf, colorsInUse } from '../lib/camGroups';
import { itemsBounds, type CamItem } from '../lib/camItems';
import type { ContourResult } from '../lib/camResult';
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

/** The path of one result, made once: a result is the same object for as long as what it was made for is (`ResultCache`) */
const resultPaths = new WeakMap<ContourResult, Path2D>();

function pathOfResult(r: ContourResult): Path2D {
  const known = resultPaths.get(r);
  if (known) return known;
  const path = new Path2D();
  for (const s of r.stretches) {
    s.points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
    if (s.closed) path.closePath();
  }
  resultPaths.set(r, path);
  return path;
}

/**
 * The line of the result of a set of parts as one path: each stretch of what the cutter leaves that differs from the drawn
 * line, open as it is or closed where the whole loop differs. Null where there is none. Each result's own path is made once
 * and put together with `addPath`: a change of the selection builds the path of the rest of the drawing anew, and 600 gears
 * are 12 000 stretches – 100 000 points to walk and `lineTo` again (measured: it was most of what the line added to a tap).
 */
export function resultPath(results: readonly ContourResult[]): Path2D | null {
  if (results.length === 0) return null;
  const path = new Path2D();
  for (const r of results) path.addPath(pathOfResult(r));
  return path;
}

/** The shapes of a set of parts and the letters of the coloured ones (the table writes those upright, per frame) */
export interface PartShapes extends DrawingShapes {
  letters: readonly ColorLetter[];
  result: Path2D | null;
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
 * back of a two-sided part. `letters` is the letter of each coloured part that is cut, at its box. `results` are the lines of
 * what the cutter leaves of those parts (`lib/camResult.ts`): one path of its own, drawn over the others.
 */
export function shapesOf(
  items: readonly CamItem[],
  results: readonly ContourResult[] = [],
): PartShapes {
  const hidden = items.filter((i) => i.hidden === true);
  const cut = items.filter((i) => i.hidden !== true);
  const plain = (i: CamItem) => colorOf(i) === undefined;
  const plainFront = cut.filter((i) => i.side !== 'back' && plain(i));
  const plainBack = cut.filter((i) => i.side === 'back' && plain(i));
  return {
    outline: plainFront.length > 0 ? outlineOf(plainFront) : null,
    back: plainBack.length > 0 ? outlineOf(plainBack) : null,
    hidden: hidden.length > 0 ? outlineOf(hidden) : null,
    result: resultPath(results),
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
 * The rest of a drawing is painted from bitmaps from this many parts, tabs and stretches of the result line on (a tab counts
 * as much as a part: it is the one that is drawn many times – a stroke each, a part is one path; a stretch of the result
 * is a short dashed piece of a path of its own, as much work to stroke as a tab). Measured with slots of four tabs each,
 * 1280 × 720 at 2.25 pixels per px, software canvas: 50 slots (250) hold 60 frames a second straight, 200 (1 000) 45, 400 25.
 * **The stretches are counted because of 380 gear pockets** (a part each, no tabs: 380 – under the line – and 7 600 stretches):
 * panned with the middle button, 32 frames a second with 13 to 17 long tasks of 54 to 60 ms when only parts and tabs counted, 60 with
 * none when the stretches count too, and 60 with no result line at all (desktop project, headless Chromium, software raster, two runs
 * each; 200 gear pockets – 4 000 stretches – held 46 straight before).
 */
export const HEAVY_AT = 400;

/** How many stretches of the result line a set of results has: each is a piece of path of its own to stroke, dashed */
export const stretchesIn = (results: readonly ContourResult[]): number =>
  results.reduce((n, r) => n + r.stretches.length, 0);

/**
 * Keeps what the table draws of the parts that are NOT selected for as long as it is the same – so that moving one part
 * (a store change every move of the finger) neither builds those paths again nor makes their bitmaps be drawn again: an
 * unselected part keeps its identity through a move (`store/cam.ts` `drag`), as do the tab marks of an unchanged part
 * (`itemTabMarks` keeps them per part). A selection, an edit or another default gives another list, and a new result.
 */
export class StaticShapes {
  private items: readonly CamItem[] | null = null;
  private results: readonly ContourResult[] | null = null;
  private shapes: (PartShapes & { id: number }) | null = null;
  private marks: readonly TabMark[] | null = null;
  private tabs: { id: number; bars: readonly TabBar[] } | null = null;

  /**
   * The shapes of `items` (the parts that are not selected) with the lines of their results. They are the same for as long as
   * the parts are and each result is the same object – a result is (`ResultCache`) while what it was made for is: a cutter,
   * a relief, an island that changes gives another one, a plan that is made anew with the same numbers does not.
   */
  shapesOf(
    items: readonly CamItem[],
    results: readonly ContourResult[] = [],
  ): PartShapes & { id: number } {
    if (this.shapes === null || !same(this.items, items) || !same(this.results, results)) {
      this.items = items;
      this.results = results;
      this.shapes = { id: nextId++, ...shapesOf(items, results) };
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
    results: readonly ContourResult[] = [],
  ): DrawingStatic & { letters: readonly ColorLetter[] } {
    const shapes = this.shapesOf(items, results);
    return {
      shapes,
      tabs: this.tabsOf(marks),
      heavy: items.length + marks.length + stretchesIn(results) >= HEAVY_AT,
      letters: shapes.letters,
    };
  }
}
