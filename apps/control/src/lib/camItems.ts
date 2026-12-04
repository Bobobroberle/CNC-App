import {
  bounds,
  distanceToPath,
  pointInPolygon,
  signedArea,
  transformContour,
  type Bounds,
  type Contour,
  type Matrix,
  type OperationKind,
  type Point,
  type Relief,
  type Side,
  type AnySketch,
  type TextOptions,
} from '@lowrider/cam';
import type { ColorId } from './camGroups';

/**
 * How the holding tabs of one thing are made, where it differs from the drawing's defaults
 * (Einstellungen of the CAM): its own width, height and count, and – by hand – the places.
 * `CamItem.tabs` stays the switch; without a spec the defaults are spread evenly.
 */
export interface TabSpec {
  /** `auto`: `count` tabs evenly along every contour; `manual`: only the places in `at` */
  mode: 'auto' | 'manual';
  /** Own number of tabs per contour (automatic only); undefined takes the default */
  count?: number;
  /** Own width on the part, mm – the material that stays; undefined takes the default */
  width?: number;
  /** Own height above the bottom of the cut, mm; undefined takes the default */
  height?: number;
  /**
   * Own choice for keeping the evenly spread tabs off the corners (automatic only: a place put by hand is
   * never moved); undefined takes the drawing's default. A value that says what the default says is left
   * off (`setTabs`), so the part follows the default again.
   */
  avoidCorners?: boolean;
  /**
   * The places of a manual spec: `c` is the contour of the item (its index in `source` and
   * `contours`), `u` the fraction 0 ≤ u < 1 of that drawn contour's length from its first point –
   * so it names the same spot of the part when it is moved, turned, mirrored, copied or cut from the
   * back. When the measures of a drawn shape change the length changes with them: `carryTabs` takes
   * each place to the same share of the contour's box. In the order they were put.
   */
  at?: { c: number; u: number }[];
}

/**
 * One thing of the drawing: a shape, a text, a contour of an imported file.
 * It keeps what was added (`source`) and where that lies now (`placement`),
 * so moving, turning and mirroring never wear the geometry out.
 */
export interface CamItem {
  id: number;
  /** Items that came in together (a file, a copy of it) are picked and moved together */
  group: number;
  /** The words of an engraved text */
  text?: string;
  /**
   * How that text was set and where the middle of its block lies in
   * `source`: a series sets other words in its place on every blank.
   */
  textStyle?: { options: TextOptions; centre: Point };
  /**
   * What was drawn, by its own measures (a rectangle's width, a text's
   * words): `source` is made from it, around the sketch's own origin, and
   * made anew when a measure changes. A contour from a file has none.
   */
  sketch?: AnySketch;
  source: Contour[];
  placement: Matrix;
  /** `source` where it lies now, work mm */
  contours: Contour[];
  kind: OperationKind;
  /** Holding tabs (outside and inside cuts) */
  tabs: boolean;
  /** How they are made when that differs from the drawing's defaults: own values, the places by hand */
  tabSpec?: TabSpec;
  /** Relief of the inside corners (contours and pockets) */
  relief: Relief | null;
  /** Depth of this cut, mm; undefined takes the job's depth (engraving: the engraving depth) */
  depth?: number;
  /** Climb (true) or conventional (false) milling of this part; undefined takes the job's setting */
  climb?: boolean;
  /**
   * The colour group of this part (A–D, `lib/camGroups.ts`): the values it shares with the other parts of the colour –
   * depth, direction, cutter, defaults of the tabs – unless the part has its own. Absent: no colour (the key is left
   * off, so a project file stays as an older app wrote it). Never on a registration hole; a hidden part keeps it.
   */
  color?: ColorId;
  /**
   * The cutter of this part: a tool of the tool list (its id); undefined takes the drawing's (`settings.toolId`).
   * Where parts name more than one cutter the program is one program with a tool change between them. The key
   * is left off for "wie die Zeichnung", so a project file stays as an older app wrote it. Never on a
   * registration hole (it is drilled with the drawing's cutter).
   */
  toolId?: string;
  /**
   * How a pocket is entered: 'ramp' along the first ring, 'helix', or 'plunge' straight down. **ABSENT IS AUTOMATIC
   * since project version 4** – the helix where one fits, else the ramp, and no problem is recorded for the fall-back
   * (the library's own absent entry is still the ramp: `itemOperation` passes `'auto'` for a pocket that names none).
   * A new pocket has no key; a file older than version 4 is read with `'ramp'` on every pocket that names none, so its
   * program stays what it was. An explicit `'ramp'` IS stored (it used to be the absence of the key). Only for pockets.
   */
  entry?: 'ramp' | 'helix' | 'plunge';
  /** The width of the hole a helix entry bores, mm; absent takes the library's 1.5 × the cutter. Only with `entry: 'helix'` (an automatic entry ignores it). */
  helixDiameter?: number;
  /**
   * How a pocket is cleared: absent is in rings (the library's own default, innermost ring first, every ring through
   * all the depth passes); `'spiral'` cuts level after level from the inside outwards without lifting, entering each
   * level the way `entry` says – where the pocket cannot be spiralled (an island, a narrow neck, a stepover above half
   * the cutter) the library cuts rings and says so (`spiral-not-possible`). The key `'rings'` is never stored. Only for pockets.
   */
  strategy?: 'spiral';
  /** Peck drilling: the size of a step, mm; absent is the straight drill. Only for drills. */
  peck?: number;
  /** Chip breaking with `peck`: how far the cutter comes up between the steps, mm; absent comes up to the safe height */
  peckRetract?: number;
  /**
   * The place the operator gave this part among the parts cut the same way (`lib/camOrder.ts`): the lowest
   * number is cut first. Absent: by route. Whole numbers 0…`MAX_SEQ`; the way the kinds follow each other, and
   * that what lies inside a contour is cut before it, never change.
   */
  seq?: number;
  /**
   * The eye of the list: a hidden part is not cut (the program does not even mention it), is drawn
   * faint and dashed on the table, cannot be picked by a finger there and is left out of "everything"
   * – it stays in the list, where it can be selected and shown again. Only ever `true` (the key is
   * left off otherwise, so a project file stays as an older app wrote it); never on a registration hole.
   */
  hidden?: boolean;
  /**
   * The side it is cut from when the part is machined from both; the
   * drawing shows either as seen from the front.
   */
  side: Side;
  /** One of the two registration holes of a part machined from both sides (hole 1 or 2) */
  registration?: 1 | 2;
}

/** The things to be made, without the registration holes that help to make them. */
export const partsOf = (items: readonly CamItem[]): CamItem[] =>
  items.filter((i) => i.registration === undefined);

/** Where a registration hole is drilled (work XY). */
export const holeCentre = (item: CamItem): Point => {
  const c = item.contours[0]!.circle!;
  return { x: c.cx, y: c.cy };
};

/**
 * What is selected for arranging: a group, several groups (two or more – `lib/camSelect.ts` keeps one
 * of them a plain number), everything, or nothing.
 */
export type Selection = number | 'all' | readonly number[] | null;

export const place = (source: readonly Contour[], placement: Matrix): Contour[] =>
  source.map((c) => transformContour(c, placement));

export const isSelected = (item: CamItem, selected: Selection): boolean =>
  selected === 'all' ||
  (typeof selected === 'number'
    ? item.group === selected
    : selected?.includes(item.group) === true);

/** The box around contours, or null when they hold no point. */
export function contoursBox(contours: readonly Contour[]): Bounds | null {
  const b = bounds(
    contours.flatMap((c) => {
      if (!c.circle) return c.points;
      // A circle is as wide as it is, not as its polygon happens to be.
      const { cx, cy, r } = c.circle;
      return [...c.points, { x: cx - r, y: cy - r }, { x: cx + r, y: cy + r }];
    }),
  );
  return Number.isFinite(b.minX) ? b : null;
}

/** The box around items, or null when they hold no point. */
export const itemsBounds = (items: readonly CamItem[]): Bounds | null =>
  contoursBox(items.flatMap((i) => i.contours));

const inBox = (p: Point, b: Bounds, grow: number) =>
  p.x >= b.minX - grow && p.x <= b.maxX + grow && p.y >= b.minY - grow && p.y <= b.maxY + grow;

/**
 * What a hit test asks of a contour again and again while the finger moves over a drawing, kept per contour (a contour is
 * never changed, a moved or turned part has new ones): the box around its points – null for one with none – and the
 * size of the area it encloses.
 */
const pointBoxes = new WeakMap<Contour, Bounds | null>();
function pointBox(c: Contour): Bounds | null {
  let box = pointBoxes.get(c);
  if (box === undefined) {
    const b = bounds(c.points);
    box = Number.isFinite(b.minX) ? b : null;
    pointBoxes.set(c, box);
  }
  return box;
}
const areas = new WeakMap<Contour, number>();
function areaOf(c: Contour): number {
  let area = areas.get(c);
  if (area === undefined) {
    area = Math.abs(signedArea(c.points));
    areas.set(c, area);
  }
  return area;
}
/** Whether `p` is further than `reach` from the box – in x or in y, which is the least it can be from anything in it */
const farFrom = (p: Point, b: Bounds, reach: number) =>
  Math.max(b.minX - p.x, p.x - b.maxX, b.minY - p.y, p.y - b.maxY) > reach;

/**
 * What a finger at `p` means: the item whose line is nearest within the
 * finger's radius; else a text whose box it is in (letters are mostly gaps);
 * else – for a tap, not for taking hold (`inside`) – the smallest closed
 * shape it is inside of. Taking hold needs a line: the inside of a large
 * part stays free for moving the view. Hidden parts are never found.
 */
export function itemAt(
  all: readonly CamItem[],
  p: Point,
  tolerance: number,
  inside = true,
): CamItem | null {
  // A hidden part is out of a finger's reach: it can only be selected in the list
  const items = all.some((i) => i.hidden) ? all.filter((i) => !i.hidden) : all;
  let best: CamItem | null = null;
  let bestDistance = tolerance;
  for (const item of items) {
    for (const c of item.contours) {
      // A contour whose box lies further off than the best so far has no line nearer than that
      const box = pointBox(c);
      if (!box || farFrom(p, box, bestDistance)) continue;
      const d = distanceToPath(p, c.points, c.closed);
      if (d <= bestDistance) {
        best = item;
        bestDistance = d;
      }
    }
  }
  if (best) return best;
  for (const item of items) {
    const b = item.text === undefined ? null : itemsBounds([item]);
    if (b && inBox(p, b, tolerance / 2)) return item;
  }
  if (!inside) return null;
  let bestArea = Infinity;
  for (const item of items) {
    for (const c of item.contours) {
      if (!c.closed) continue;
      const area = areaOf(c);
      const box = pointBox(c);
      if (area < bestArea && box && inBox(p, box, 0) && pointInPolygon(p, c.points)) {
        best = item;
        bestArea = area;
      }
    }
  }
  return best;
}
