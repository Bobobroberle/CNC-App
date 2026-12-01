import { gridOffsets, type Bounds, type Point } from '@lowrider/cam';
import { itemsBounds, partsOf, type CamItem } from './camItems';
import { MAX_ITEMS, MAX_POINTS } from './camProject';

/**
 * The raster ("Raster", `store/camArray.ts`, `components/CamRaster.tsx`): copies of the selection in columns and rows,
 * the original the first of them. Everything that says what a raster is – the ghosts on the table, the line that counts,
 * the reason a button is closed and the store's `array()` – asks `arrayPlan`, so what is shown is what is made.
 */

/** Most pieces one raster makes, the original included: columns × rows, never a ragged last row */
export const MAX_ELEMENTS = 600;
/** The most a field of columns or rows takes (a number typed above it is taken as this one) */
export const MAX_FIELD = 9999;
/**
 * From this many parts added by one raster the panel says that applying can take a moment. Measured, not chosen: in
 * headless Chromium with a software canvas (no GPU, no iPad), 1138 × 712, one "Anwenden" held the page for a longest single
 * task of 203 ms with 40 parts in the drawing after it, 209 ms with 50, 277 ms with 60, 431 ms with 100 and 2.3 s with 600
 * (circles; three circles in 20 copies, 60 parts, 232 ms – it follows the parts, not the copies). The drawing's own aim is
 * no task over 250 ms. The time is the rows of the list and the program made from them; `array()` repeats nothing.
 */
export const SLOW_FROM = 50;

/** The gap between two parts where none was typed – what "Duplizieren" leaves too */
export const DEFAULT_GAP = 10;
/**
 * The longest side the whole result may have, in mm (20 m – far beyond any table; a raster is of parts that lie on one).
 * A typed number is not bounded by a field, so this is the bound: without it a spacing of twenty digits is a raster whose
 * copies lie at 1e20 mm, which the table's view would be taken out to. Over it the plan refuses, with the numbers.
 */
export const MAX_EXTENT = 20_000;

/** What the number of the raster is: the room between two parts (their boxes) or the distance of their middles */
export type Spacing = 'gap' | 'pitch';

/** What was asked: whole numbers of columns and rows (a fraction rounds, below one is one), one spacing for both ways */
export interface ArrayRequest {
  columns: number | undefined;
  rows: number | undefined;
  mode: Spacing;
  /** The typed number of the mode; none takes the default of the mode (`defaultPitch`, `DEFAULT_GAP`) */
  value: number | undefined;
}

/** What is copied, and how much the drawing holds already (the project file has bounds on both) */
export interface ArraySource {
  /**
   * What the gap is measured from: the box of the parts in sight – no registration hole (a copy has none) and no hidden
   * part (the rule of aligning: a hidden part rides along, it is no edge). Where every part is hidden: the box of those.
   */
  box: Bounds;
  /** What one copy adds: the parts (no registration hole is copied) and their points */
  parts: number;
  points: number;
  /** How many of those parts are in sight: none is nothing to copy that anyone could see (the plan says so) */
  seen: number;
  /** What the drawing holds now: items and the points of their contours as drawn */
  items: number;
  drawnPoints: number;
}

export type ArrayPlan =
  /** What would be made: the offsets of every copy but the original, and the box of the whole result */
  | {
      kind: 'ready';
      columns: number;
      rows: number;
      /** columns × rows: the original and its copies */
      count: number;
      /** The parts it adds to the drawing: the copies, each of what is selected (`SLOW_FROM` looks at it) */
      made: number;
      pitchX: number;
      pitchY: number;
      offsets: Point[];
      box: Bounds;
      /** Neighbours that lie over each other (a pitch smaller than the part) – warned, not refused */
      overlap: boolean;
    }
  /** One column and one row: nothing to copy yet */
  | { kind: 'single'; columns: number; rows: number }
  /** Nothing that is copied (only registration holes are selected) */
  | { kind: 'nothing' }
  /** Nothing in sight to copy: every selected part is hidden – no ghosts, no raster (a hidden part is not cut) */
  | { kind: 'hidden' }
  /** A pitch that is no length */
  | { kind: 'pitch'; columns: number; rows: number; value: number }
  /**
   * The result would be longer than `MAX_EXTENT` in one direction – a huge spacing – or has no size at all (a number
   * beyond what a float holds): `size` is the longer side (Infinity where it has none), `axis` the direction it is in
   */
  | { kind: 'far'; columns: number; rows: number; size: number; axis: 'x' | 'y'; limit: number }
  /** More pieces than `MAX_ELEMENTS`: refused, with the numbers */
  | { kind: 'over'; columns: number; rows: number; count: number; limit: number }
  /** The drawing would hold more than a project file can carry again – items or points */
  | {
      kind: 'large';
      columns: number;
      rows: number;
      count: number;
      what: 'items' | 'points';
      /** What one copy adds of it, what the drawing would hold, what it may hold */
      each: number;
      total: number;
      limit: number;
    };

/** A number of columns or rows as the plan reads it: whole, at least one, at most what a field takes */
export const whole = (v: number | undefined): number =>
  v === undefined || Number.isNaN(v) ? 1 : Math.min(MAX_FIELD, Math.max(1, Math.round(v)));

/** The box of a part, 10 mm of air to the next one in a raster of the larger side: neighbours that do not touch */
export const defaultPitch = (box: Bounds): number =>
  Math.ceil(Math.max(box.maxX - box.minX, box.maxY - box.minY) + DEFAULT_GAP);

const pointsOf = (items: readonly CamItem[]) =>
  items.reduce((n, i) => n + i.source.reduce((m, c) => m + c.points.length, 0), 0);

/** What a raster of `chosen` among `all` starts from, or null where nothing is selected */
export function arraySource(
  all: readonly CamItem[],
  chosen: readonly CamItem[],
): ArraySource | null {
  const copied = partsOf(chosen);
  const seen = copied.filter((i) => i.hidden !== true);
  // (none selected at all is none; only registration holes selected is a box and no part: the plan says "nothing")
  const box = itemsBounds(seen.length > 0 ? seen : copied.length > 0 ? copied : chosen);
  if (!box) return null;
  return {
    box,
    parts: copied.length,
    points: pointsOf(copied),
    seen: seen.length,
    items: all.length,
    drawnPoints: pointsOf(all),
  };
}

/** Within float noise: a gap of 0 touches, it does not overlap */
const TOUCH = 1e-9;

/**
 * What a raster of the selection is: the places of the copies and the box of the result, or why there is none.
 * Counts first, then the places – a number typed with nine digits is refused before anything is listed.
 */
export function arrayPlan(request: ArrayRequest, source: ArraySource): ArrayPlan {
  if (source.parts === 0) return { kind: 'nothing' };
  if (source.seen === 0) return { kind: 'hidden' };
  const columns = whole(request.columns);
  const rows = whole(request.rows);
  const count = columns * rows;
  if (count === 1) return { kind: 'single', columns, rows };
  if (count > MAX_ELEMENTS) return { kind: 'over', columns, rows, count, limit: MAX_ELEMENTS };
  const { box } = source;
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  let pitchX: number;
  let pitchY: number;
  if (request.mode === 'gap') {
    // (no number – none typed, or not a number – is the default; a number beyond all, Infinity, is refused below)
    const gap =
      request.value !== undefined && !Number.isNaN(request.value) ? request.value : DEFAULT_GAP;
    pitchX = w + gap;
    pitchY = h + gap;
  } else {
    const pitch = request.value ?? defaultPitch(box);
    // (Infinity is a pitch, too far; anything else that is no length – 0, below, not a number – is none)
    if (pitch !== Infinity && !(pitch > 0)) {
      return { kind: 'pitch', columns, rows, value: pitch };
    }
    pitchX = pitch;
    pitchY = pitch;
  }
  // How long the whole result is in each direction – the part and the reach of its copies. A negative gap is as far as a
  // positive one, and 1e308 times a count is Infinity: refused here, before anything is listed. (A single column has no
  // reach – 0 times Infinity is no number.)
  const sizeX = w + (columns > 1 ? (columns - 1) * Math.abs(pitchX) : 0);
  const sizeY = h + (rows > 1 ? (rows - 1) * Math.abs(pitchY) : 0);
  if (!(sizeX <= MAX_EXTENT && sizeY <= MAX_EXTENT)) {
    const x = sizeX >= sizeY || Number.isNaN(sizeY);
    return {
      kind: 'far',
      columns,
      rows,
      size: x ? sizeX : sizeY,
      axis: x ? 'x' : 'y',
      limit: MAX_EXTENT,
    };
  }
  // What the project file keeps and reads again: items and points (a copy has the points of what it copies)
  const more = count - 1;
  const items = source.items + more * source.parts;
  if (items > MAX_ITEMS) {
    return {
      kind: 'large',
      columns,
      rows,
      count,
      what: 'items',
      each: source.parts,
      total: items,
      limit: MAX_ITEMS,
    };
  }
  const points = source.drawnPoints + more * source.points;
  if (points > MAX_POINTS) {
    return {
      kind: 'large',
      columns,
      rows,
      count,
      what: 'points',
      each: source.points,
      total: points,
      limit: MAX_POINTS,
    };
  }
  const reachX = (columns - 1) * pitchX;
  const reachY = (rows - 1) * pitchY;
  return {
    kind: 'ready',
    columns,
    rows,
    count,
    made: more * source.parts,
    pitchX,
    pitchY,
    offsets: gridOffsets(columns, rows, pitchX, pitchY, MAX_ELEMENTS),
    box: {
      minX: box.minX + Math.min(0, reachX),
      maxX: box.maxX + Math.max(0, reachX),
      minY: box.minY + Math.min(0, reachY),
      maxY: box.maxY + Math.max(0, reachY),
    },
    // (the neighbours of a row lie over each other where the pitch is shorter than the part is wide, those of a
    // column where it is shorter than the part is high – and a diagonal neighbour only where both are)
    overlap:
      (columns > 1 && Math.abs(pitchX) < w - TOUCH) || (rows > 1 && Math.abs(pitchY) < h - TOUCH),
  };
}

/** What a vertex of a circle's outline counts as in the cost of a ghost: an arc is a few dozen short lines to the painter */
export const CIRCLE_VERTICES = 32;

/** The parts that are drawn as ghosts: those in sight, no registration hole (a copy has none) */
export const ghostParts = (chosen: readonly CamItem[]): CamItem[] =>
  partsOf(chosen).filter((i) => i.hidden !== true);

/** What one ghost costs to stroke: the vertices of its outline */
export function ghostVertices(parts: readonly CamItem[]): number {
  let n = 0;
  for (const item of parts) {
    for (const c of item.contours) n += c.circle ? CIRCLE_VERTICES : c.points.length;
  }
  return n;
}

/**
 * Up to this many vertices in all the ghosts together the table draws them as outlines, above it as boxes – said in the
 * panel (the rule does not depend on the view). 600 copies of a part of 60 vertices are 36 000 and stay outlines. The
 * limit is the specification's example, not a measured need: in headless Chromium with a software canvas (no GPU),
 * 1138 × 712, with 599 copies of a star of 30 tips (60 vertices) all in view, the script of a frame was 0.3–0.5 ms and of
 * a keystroke 0.6–0.9 ms. The raster the canvas needs is not settled: the frame interval at 2× was 22.9 ms against 16.7
 * without the ghosts in one run, and 27.3 against 28.1 ms in a later one on a busier machine; the boxes of the same
 * copies cost the same as their outlines in both – boxes saved nothing in that measure. A machine with a GPU rasters on
 * another thread. What the raster follows is the length that is drawn, not the vertices: copies that lie over each other
 * on a large scale would cost more.
 */
export const GHOST_VERTICES = 36_000;

/** How the copies are drawn: their outlines, or – where those are too many lines for a frame – their boxes */
export const ghostShape = (vertices: number, copies: number): 'outline' | 'boxes' =>
  vertices * copies <= GHOST_VERTICES ? 'outline' : 'boxes';
