/**
 * The zero mark of the table picture (decision 5 of `docs/cam-umbau-entscheidungen.md`, Stage 4): two grey arrows with the
 * letters of their axes, a label that names the zero, and – where the machine is homed and the zero has been moved – a ring
 * with the machine's own zero. Everything that DECIDES is here, pure and in the picture's pixels: which words stand at the
 * mark (`zeroLabel`), where the label lies so that it stays clear of the scale labels, the legend and the other label
 * (`placeZeroMark`), and what stands in the picture's edge where the zero is not in the picture (the chip, `directionOf`).
 * `render/draw.ts` only paints the plan; `TableView` fills the input from the stores and the canvas.
 *
 * The table is drawn in WORK coordinates, so the zero is world (0, 0): where it is on the screen is the view's origin. The
 * machine zero is at (−wco) of the picture's two axes – the same arithmetic as the corners of the travel rectangle.
 */
import { t } from '../i18n';

/** What the picture's two axes are: X and Y from above (the table), X and Z from the side, nothing in the rotary case */
export type ZeroAxes = 'xy' | 'xz' | 'plain';

/** `useJob.projection` */
export type ZeroProjection = 'top' | 'side' | 'unwrapped';

export function axesOf(view: ZeroProjection): ZeroAxes {
  if (view === 'top') return 'xy';
  return view === 'side' ? 'xz' : 'plain';
}

/** A rectangle in the picture's pixels (y down) – the same shape as `Clear` of `lib/viewFit.ts` */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// Sizes, in CSS pixels of the picture
/** The two arrows: length, the head's length, the grey line and the rim of the ground under it */
export const ZERO_ARROW = 36;
export const ZERO_HEAD = 7;
export const ZERO_LINE_W = 2;
export const ZERO_RIM_W = 4;
/** The ring of the machine zero */
export const RING_R = 5;
/** The words (the label and the letters at the tips: 600; the machine's label: regular), 14 px – the app's smallest text */
export const ZERO_FONT = '600 14px system-ui, sans-serif';
export const ZERO_FONT_REGULAR = '14px system-ui, sans-serif';
/** A label's box is its text and this much of the rim on each side; its text is one line of 14 px */
export const ZERO_PAD = 6;
export const ZERO_TEXT_H = 14;
export const ZERO_LABEL_H = ZERO_TEXT_H + 2 * ZERO_PAD;
/** From the text's top to its baseline in a label's box – the painter and the plan agree on it */
export const ZERO_BASELINE = ZERO_PAD + 11;
/** The picture keeps a label this far from its edge, and out of the bands the scale's numbers use (X: the foot, Y: the left) */
export const ZERO_MARGIN = 4;
export const ZERO_BAND_X = 18;
export const ZERO_BAND_Y = 28;
/** A label lies this far from the nearest arrow */
export const ZERO_GAP = 10;
/**
 * The first quadrant's label stands beside the UPPER part of the Y arrow – its foot this far above the zero – not in the
 * corner between the arrows: a part cut with its corner at the zero has its corner rounding there (the cutter's radius is
 * about 30 px at a fitted drawing), and a pixel scan of the result line (`e2e/result.spec.ts`) looks at that very square.
 */
export const ZERO_LIFT = 34;
/** The edge chip: as high as a `tag` of the table, its arrow in a cell of its own in front of the words */
export const CHIP_H = 22;
export const CHIP_ARROW = 18;
export const CHIP_PAD = 6;
/** A machine zero this close to the work zero (in the picture) is the same point to the eye: one mark, no ring */
export const RING_MERGE_PX = 8;
/** What the arrows and their letters reach, beyond the zero, where a label must not be put */
const LETTER_REACH = 14;
const LETTER_H = 18;

/** What is known of the zero – the words follow it */
export interface ZeroKnown {
  /** A status report exists (the machine is connected) */
  connected: boolean;
  /** The active work coordinate system the controller named (`G54` …); null while it is not known */
  wcs: string | null;
  /** Every axis of the work offset is 0: the zero lies in the machine zero */
  allZero: boolean;
}

/**
 * The words of the label: "Nullpunkt G54" where a status exists and the system is known; "Nullpunkt" without a connection – the
 * app keeps the last system's name after a disconnect and it may be stale, so it is never said then; "Nullpunkt G54 =
 * Maschinen-Nullpunkt" where the offset is all zero (one label for one point). `wcs` is the name the words carry, null where
 * they carry none.
 */
export function zeroLabel(known: ZeroKnown): { text: string; wcs: string | null } {
  if (!known.connected) return { text: t('stage.zero.label'), wcs: null };
  const wcs = known.wcs ? known.wcs : null;
  if (known.allZero) {
    return wcs
      ? { text: t('stage.zero.labelSame', { wcs }), wcs }
      : { text: t('stage.zero.labelSameNoWcs'), wcs };
  }
  return wcs
    ? { text: t('stage.zero.labelWcs', { wcs }), wcs }
    : { text: t('stage.zero.label'), wcs };
}

export type ZeroPlace = 'q1' | 'q4' | 'q2' | 'q3' | 'edge';

/** Where the label stands, and the edge chip's arrow where the zero is out of the picture */
export interface ZeroPlan {
  axes: 'xy' | 'xz';
  /** The work zero in the picture (the arrows' root) */
  x: number;
  y: number;
  /** The zero is in the picture: its label is beside it; otherwise `place` is `'edge'` and the label stands in the chip */
  onScreen: boolean;
  label: string;
  place: ZeroPlace;
  /** The label's box (rim included) – or, for `'edge'`, the chip's */
  box: Box;
  /** The chip's arrow glyph and the direction it points in (screen px: dx, dy ∈ −1…1, y down); null unless `place` is `'edge'` */
  chip: { glyph: string; dx: number; dy: number } | null;
  /** The machine's own zero, only where it is in the picture and apart from the work zero */
  machine: { x: number; y: number; label: string; box: Box } | null;
}

export interface ZeroInput {
  /** The picture, CSS px */
  width: number;
  height: number;
  /** Where the work zero lies in it */
  x: number;
  y: number;
  axes: 'xy' | 'xz';
  label: string;
  /** The label's text width at `ZERO_FONT` */
  labelW: number;
  /** The legend's box (it is over the picture); null where it is not laid out */
  avoid: Box | null;
  /** The machine zero in the picture and its label with the width at `ZERO_FONT_REGULAR`; null where it is not marked at all */
  machine: { x: number; y: number; label: string; labelW: number } | null;
}

const hits = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const inside = (outer: Box, b: Box) =>
  b.left >= outer.left && b.top >= outer.top && b.right <= outer.right && b.bottom <= outer.bottom;

const boxAt = (left: number, top: number, w: number, h: number): Box => ({
  left,
  top,
  right: left + w,
  bottom: top + h,
});

/** The box of size `w` × `h` with its corner at `left`, `top`, moved into `outer` – pinned to its left and top edge where it is larger */
function clampBox(outer: Box, left: number, top: number, w: number, h: number): Box {
  return boxAt(
    Math.max(outer.left, Math.min(left, outer.right - w)),
    Math.max(outer.top, Math.min(top, outer.bottom - h)),
    w,
    h,
  );
}

/** Where the arrows with their letters lie – nothing else is put there */
function markBoxes(x: number, y: number): Box[] {
  return [
    { left: x - 6, top: y - 6, right: x + ZERO_ARROW + 4 + LETTER_REACH, bottom: y + 6 },
    {
      left: x - 7,
      top: y - ZERO_ARROW - 4 - LETTER_H,
      right: x + 7,
      bottom: y + 6,
    },
  ];
}

/** The eight directions of the chip's arrow, counter-clockwise from "right"; dx/dy in screen px (y down) */
const DIRECTIONS = [
  { glyph: '→', dx: 1, dy: 0 },
  { glyph: '↗', dx: 1, dy: -1 },
  { glyph: '↑', dx: 0, dy: -1 },
  { glyph: '↖', dx: -1, dy: -1 },
  { glyph: '←', dx: -1, dy: 0 },
  { glyph: '↙', dx: -1, dy: 1 },
  { glyph: '↓', dx: 0, dy: 1 },
  { glyph: '↘', dx: 1, dy: 1 },
] as const;

/**
 * The arrow that points from one place to another, of the eight (45° sectors, "right" is the sector round 0°): `dx`, `dy` are
 * the vector in screen pixels (y down). A vector of 0, or one that is no number, has no direction and points right.
 */
export function directionOf(dx: number, dy: number): { glyph: string; dx: number; dy: number } {
  const turns = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
  // (no vector – 0, 0 – or one that is no number has no direction either)
  if (!Number.isFinite(turns)) return DIRECTIONS[0];
  return DIRECTIONS[((turns % 8) + 8) % 8]!;
}

/**
 * Where the mark's label lies, and what the picture shows of a zero that is out of it.
 *
 * In the picture (the zero's point inside it): the label's box – the text and `ZERO_PAD` of rim on each side – is put at the
 * first free place of: the first quadrant, right of the Y arrow and above the X arrow (`q1`, beside the arrow's upper part:
 * `ZERO_LIFT`) · below the X arrow, right of the zero (`q4`) · above-left (`q2`) · below-left (`q3`). Free is: inside the picture
 * with `ZERO_MARGIN` to its edge, out of the bands of the scale's numbers (the foot `ZERO_BAND_X`, the left `ZERO_BAND_Y`), clear
 * of the legend and of the machine zero's ring. Where none is free the first one is pinned into that room. The letters at the
 * arrows' tips are never moved. The machine zero's label (a ring in the picture, apart from the work zero) is put the same way
 * – right of the ring, left, above, below – and clear of the work label, the arrows and the legend as well.
 *
 * Out of the picture: a chip with the label and an arrow towards the zero, pinned `ZERO_MARGIN` inside the picture on the edge
 * nearest the zero (a corner for a zero out at a corner) – moved along the edge, or below, where the legend lies over that
 * place. Pure: no clock, no canvas.
 */
export function placeZeroMark(i: ZeroInput): ZeroPlan {
  const { width: W, height: H } = i;
  const x = i.x;
  const y = i.y;
  const onScreen = x >= 0 && x <= W && y >= 0 && y <= H;
  const picture: Box = { left: 0, top: 0, right: W, bottom: H };
  const room: Box = {
    left: ZERO_BAND_Y,
    top: ZERO_MARGIN,
    right: W - ZERO_MARGIN,
    bottom: H - ZERO_BAND_X,
  };

  // The machine zero: in the picture, and not on the work zero (the same point to the eye)
  const m = i.machine;
  const ringAt =
    m !== null &&
    m.x >= 0 &&
    m.x <= W &&
    m.y >= 0 &&
    m.y <= H &&
    !(onScreen && Math.hypot(m.x - x, m.y - y) < RING_MERGE_PX);
  const ring: Box | null = ringAt ? ringBox(m.x, m.y) : null;

  if (!onScreen) {
    const chip = placeChip(i, picture);
    return {
      axes: i.axes,
      x,
      y,
      onScreen,
      label: i.label,
      place: 'edge',
      box: chip.box,
      chip: chip.arrow,
      machine: ringAt ? placeMachine(i, room, null) : null,
    };
  }

  const lw = i.labelW + 2 * ZERO_PAD;
  const lh = ZERO_LABEL_H;
  const candidates: [ZeroPlace, Box][] = [
    ['q1', boxAt(x + ZERO_GAP, y - ZERO_LIFT - lh, lw, lh)],
    ['q4', boxAt(x + ZERO_GAP, y + ZERO_GAP, lw, lh)],
    ['q2', boxAt(x - ZERO_GAP - lw, y - ZERO_GAP - lh, lw, lh)],
    ['q3', boxAt(x - ZERO_GAP - lw, y + ZERO_GAP, lw, lh)],
  ];
  const free = (b: Box) =>
    inside(room, b) && !(i.avoid && hits(b, i.avoid)) && !(ring && hits(b, ring));
  const found = candidates.find(([, b]) => free(b));
  const [place, box] = found ?? ['q1', clampBox(room, x + ZERO_GAP, y - ZERO_LIFT - lh, lw, lh)];
  return {
    axes: i.axes,
    x,
    y,
    onScreen,
    label: i.label,
    place,
    box,
    chip: null,
    machine: ringAt ? placeMachine(i, room, box) : null,
  };
}

/** The ring of the machine zero – the square its rim and the cutter's marker leave free, 16 px */
const ringBox = (x: number, y: number): Box => ({
  left: x - 8,
  top: y - 8,
  right: x + 8,
  bottom: y + 8,
});

/** The area two boxes share, px² – 0 where they only touch */
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** The eight places round a ring, nearest first: right, left, above, below, then the four diagonals (the sign of each axis' step) */
const AROUND = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
] as const;
/** How far beyond `ZERO_GAP` the search moves the eight places outward, tier by tier (px) */
const AROUND_EXTRA = [0, 20, 40, 70] as const;
/** The rows the last search tries above and below the ring's own: each a label's height and 4 px apart, this many each way */
const ROWS = 12;
/** The rows' two directions – up (−1) first – and the ring's own row, which has one */
const ROW_SIGNS = [-1, 1] as const;
const ROW_ZERO = [1] as const;
/** What a covered ring costs against the same area of another mark, where nothing is free (the ring is what the word names) */
const RING_WEIGHT = 4;

/**
 * The machine zero's label: where it is free of the work zero's label, its arrows with their letters, the legend and its own
 * ring. Searched outward from the ring, the first free place wins:
 *
 * 1. the four boxes beside the ring – right, left, above, below, `ZERO_GAP` away – and then the four diagonals, inside the room;
 * 2. the same eight, `AROUND_EXTRA` further out (20, 40, 70 px), inside the room;
 * 3. rows: the label's own row, then up and down by a row's height and 4 px, at the ring's right, left and middle – each pinned
 *    into the room (a ring in the foot band has no box of its own height inside it) and clear of the ring's square as well;
 * 4. only where nothing at all is free (a picture too small for the label): of everything tried, pinned into the room, the one
 *    that covers the least area – the ring's square counted `RING_WEIGHT` times, the first of equals – never "the first".
 *
 * The label has no leader line, so a far place is the price of a free one; with a work mark beside the ring the first free
 * place is mostly one of the first two tiers (at most `ZERO_GAP` + 70 px away) – a limit, not a promise.
 */
function placeMachine(
  i: ZeroInput,
  room: Box,
  workLabel: Box | null,
): { x: number; y: number; label: string; box: Box } {
  const m = i.machine!;
  const w = m.labelW + 2 * ZERO_PAD;
  const h = ZERO_LABEL_H;
  const ring = ringBox(m.x, m.y);
  // out of the legend, the work zero's label and its arrows with their letters
  const keep: Box[] = markBoxes(i.x, i.y);
  if (i.avoid) keep.push(i.avoid);
  if (workLabel) keep.push(workLabel);
  const clear = (b: Box) => !hits(b, ring) && !keep.some((k) => hits(b, k));
  const done = (box: Box) => ({ x: m.x, y: m.y, label: m.label, box });

  // What covers least of the rest, over every box the search saw (pinned into the room): the fallback of a room with nothing free
  const least: { box: Box | null; cost: number } = { box: null, cost: Infinity };
  const consider = (b: Box) => {
    const cost = keep.reduce((sum, k) => sum + overlap(b, k), RING_WEIGHT * overlap(b, ring));
    if (cost < least.cost) {
      least.box = b;
      least.cost = cost;
    }
  };

  for (const extra of AROUND_EXTRA) {
    for (const [sx, sy] of AROUND) {
      const left =
        sx > 0 ? m.x + ZERO_GAP + extra : sx < 0 ? m.x - ZERO_GAP - w - extra : m.x - w / 2;
      const top =
        sy > 0 ? m.y + ZERO_GAP + extra : sy < 0 ? m.y - ZERO_GAP - h - extra : m.y - h / 2;
      const b = boxAt(left, top, w, h);
      if (inside(room, b) && clear(b)) return done(b);
      consider(clampBox(room, left, top, w, h));
    }
  }
  const lefts = [m.x + ZERO_GAP, m.x - ZERO_GAP - w, m.x - w / 2];
  for (let step = 0; step <= ROWS; step++) {
    for (const sign of step === 0 ? ROW_ZERO : ROW_SIGNS) {
      const top = m.y - h / 2 + sign * step * (h + 4);
      for (const left of lefts) {
        const b = clampBox(room, left, top, w, h);
        if (clear(b)) return done(b);
        consider(b);
      }
    }
  }
  return done(least.box ?? clampBox(room, m.x + ZERO_GAP, m.y - h / 2, w, h));
}

/** The chip of a zero out of the picture: the nearest place of the picture's edge, out of the legend */
function placeChip(
  i: ZeroInput,
  picture: Box,
): { box: Box; arrow: { glyph: string; dx: number; dy: number } } {
  const w = CHIP_ARROW + i.labelW + 2 * CHIP_PAD;
  const h = CHIP_H;
  const field: Box = {
    left: ZERO_MARGIN,
    top: ZERO_MARGIN,
    right: Math.max(ZERO_MARGIN, picture.right - ZERO_MARGIN),
    bottom: Math.max(ZERO_MARGIN, picture.bottom - ZERO_MARGIN),
  };
  // (a zero that is no number is nowhere in particular: the middle)
  const zx = Number.isNaN(i.x) ? picture.right / 2 : i.x;
  const zy = Number.isNaN(i.y) ? picture.bottom / 2 : i.y;
  const near = clampBox(field, zx - w / 2, zy - h / 2, w, h);
  const tries: Box[] = [near];
  const legend = i.avoid;
  if (legend && hits(near, legend)) {
    tries.push(
      clampBox(field, legend.right + 8, near.top, w, h),
      clampBox(field, near.left, legend.bottom + 8, w, h),
      clampBox(field, legend.left - 8 - w, near.top, w, h),
    );
  }
  const box = tries.find((b) => !(legend && hits(b, legend))) ?? near;
  const arrow = directionOf(zx - (box.left + w / 2), zy - (box.top + h / 2));
  return { box, arrow };
}

/**
 * Keeps the last plan: the same input gives the SAME plan (a view that stands still, a status report that moves nothing),
 * so a frame of an unmoved picture makes no new plan – and the page's data attribute is rewritten only for a new one.
 */
export class ZeroMarkPlanner {
  private input: ZeroInput | null = null;
  private plan: ZeroPlan | null = null;

  /** The plan for this input – the one made before where nothing in the input differs from it */
  at(input: ZeroInput): ZeroPlan {
    if (this.plan && this.input && same(this.input, input)) return this.plan;
    this.input = input;
    this.plan = placeZeroMark(input);
    return this.plan;
  }
}

function same(a: ZeroInput, b: ZeroInput): boolean {
  if (
    a.width !== b.width ||
    a.height !== b.height ||
    a.x !== b.x ||
    a.y !== b.y ||
    a.axes !== b.axes ||
    a.label !== b.label ||
    a.labelW !== b.labelW
  ) {
    return false;
  }
  const A = a.avoid;
  const B = b.avoid;
  if (A === null || B === null) {
    if (A !== B) return false;
  } else if (A.left !== B.left || A.top !== B.top || A.right !== B.right || A.bottom !== B.bottom) {
    return false;
  }
  const p = a.machine;
  const q = b.machine;
  if (p === null || q === null) return p === q;
  return p.x === q.x && p.y === q.y && p.label === q.label && p.labelW === q.labelW;
}

/**
 * What the table view knows of the zero, made from the stores (by primitives: the view renders only when one changes) and held
 * in a ref for the painter: the axes of the picture, the label with the system it names (`wcs`, null where it names none) and
 * the machine zero where it is marked – at (`u`, `v`) in work coordinates, the picture's two axes, with its label.
 */
export interface ZeroFacts {
  axes: 'xy' | 'xz';
  label: string;
  wcs: string | null;
  machine: { u: number; v: number; label: string } | null;
}

/** What the stores say, as the table view reads them: all primitives (and the offset by its numbers) */
export interface ZeroState {
  view: ZeroProjection;
  /** A status report exists */
  connected: boolean;
  /** The system the controller named in its last `$G`, null while it is not known */
  wcs: string | null;
  /** All three axes are homed (the machine position is trusted) */
  homed: boolean;
  /** The work offset (WCO) of the last report, undefined without one */
  wco: readonly number[] | undefined;
}

/**
 * The facts of the zero mark from the stores' state – the one place that decides what the picture says:
 *
 * - the rotary view (`unwrapped`) has no arrows: null, the plain cross;
 * - the label by `zeroLabel`; the offset is "all zero" only with a status AND an offset known, over ALL axes (what the readiness
 *   list asks too) – a Z offset alone makes it another zero, though seen from above the picture shows one point;
 * - the machine's zero is marked where the machine is connected and homed (the machine position is trusted then), the offset
 *   is known and not all zero, and it is a place of its own in THIS picture: at (−X, −Y) seen from above, (−X, −Z) from the side
 *   – an offset of (0, 0, −5) from above is the same point, one label, no ring.
 */
export function zeroFactsOf(state: ZeroState): ZeroFacts | null {
  const { view, connected, wcs, homed, wco } = state;
  const axes = axesOf(view);
  if (axes === 'plain') return null;
  const allZero = connected && wco !== undefined && wco.every((n) => n === 0);
  const words = zeroLabel({ connected, wcs, allZero });
  const [wx = 0, wy = 0, wz = 0] = wco ?? [];
  const u = -wx;
  const v = axes === 'xy' ? -wy : -wz;
  const apart = connected && homed && wco !== undefined && !allZero && (u !== 0 || v !== 0);
  return {
    axes,
    label: words.text,
    wcs: words.wcs,
    machine: apart ? { u, v, label: t('stage.zero.machine') } : null,
  };
}

/** What `planZero` needs of the view: its size, the screen place of the work origin and the scale (`Viewport` of `render/draw.ts`) */
export interface ZeroPicture {
  width: number;
  height: number;
  originX: number;
  originY: number;
  scale: number;
}

/**
 * The plan of the zero mark in this frame: the label (and the machine's) measured – once each, `textWidth` – the work and the
 * machine zero put on the screen the way `worldToScreen` does, then `placeZeroMark` by way of `planner`, which gives the same
 * plan back while nothing differs from the last frame.
 */
export function planZero(
  planner: ZeroMarkPlanner,
  ctx: { font: string; measureText(text: string): { width: number } },
  view: ZeroPicture,
  facts: ZeroFacts,
  avoid: Box | null,
): ZeroPlan {
  const m = facts.machine;
  return planner.at({
    width: view.width,
    height: view.height,
    x: view.originX,
    y: view.originY,
    axes: facts.axes,
    label: facts.label,
    labelW: textWidth(ctx, ZERO_FONT, facts.label),
    avoid,
    machine: m
      ? {
          x: view.originX + m.u * view.scale,
          y: view.originY - m.v * view.scale,
          label: m.label,
          labelW: textWidth(ctx, ZERO_FONT_REGULAR, m.label),
        }
      : null,
  });
}

const widths = new Map<string, Map<string, number>>();

/**
 * The width of `text` in `font`, measured once (`measureText` per frame is a cost the picture does not need: the words are a
 * handful of strings). `ctx.font` is set on a miss only.
 */
export function textWidth(
  ctx: { font: string; measureText(text: string): { width: number } },
  font: string,
  text: string,
): number {
  let byText = widths.get(font);
  if (!byText) {
    byText = new Map();
    widths.set(font, byText);
  }
  let w = byText.get(text);
  if (w === undefined) {
    ctx.font = font;
    const measured = ctx.measureText(text).width;
    w = Number.isFinite(measured) ? measured : text.length * 8;
    if (byText.size >= 64) byText.clear();
    byText.set(text, w);
  }
  return w;
}
