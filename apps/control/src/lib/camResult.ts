import {
  finishedPart,
  finishKey,
  flipContours,
  flipFor,
  flipPoint,
  islandsOf,
  type Contour,
  type Flip,
  type Point,
  type Relief,
  type Stretch,
} from '@lowrider/cam';
import type { TwoSided } from '../store/cam';
import { diameterOfItem, type CutterPlan } from './camTools';
import { holeCentre, partsOf, type CamItem } from './camItems';
import type { LegendResult } from './legend';

/**
 * The line of the result – the part as the cutter leaves it – made for the table (`render/shapes.ts` draws it, `TableView`
 * asks for it). The geometry is the library's (`finishedPart`, made from the very loops the program walks); what is
 * decided HERE is which parts have one and what the library is handed – the contours exactly as `generate()` hands them to
 * `toolpaths`: one list per side of a two-sided drawing (islands of a pocket are the other parts of its side, whatever
 * is cut on them), the back mirrored as the program cuts it and the stretches mirrored back to where they lie on the table.
 *
 * **Nothing here may reach anything that measures or snaps.** The line can lie past the drawn one (a relief cuts beyond the
 * walls of a hole), so a box, a snap target or a measured corner made from it would be wrong: only `TableView` and
 * `render/shapes.ts` use this module (`test/resultGuard.test.ts` reads the sources).
 */

/** What of a drawing leaves a line of its own: the kinds the library takes */
type ResultKind = 'outside' | 'inside' | 'pocket';

const KINDS: readonly string[] = ['outside', 'inside', 'pocket'];

/** The finished line of one contour of one part – the stretches that differ from the drawn line, as they lie on the table */
export interface ContourResult {
  /** The part (`CamItem.id`) and which of its contours */
  item: number;
  contour: number;
  kind: ResultKind;
  /** The cutter's diameter, mm */
  diameter: number;
  stretches: readonly Stretch[];
  /** Their length together, mm (a closed stretch with its closing segment) */
  length: number;
  /** Where the first begins */
  first: Point;
}

/** How long one slice of the work may take on the main thread, ms: the rest waits for the next */
export const RESULT_SLICE_MS = 8;

/**
 * The most points (a contour's and its islands') a part may have to be worked out in `plan()` itself – the render of the
 * edit that gave it a new line. A part above it waits for the next slice (`fill`), which `TableView` runs in a timer: the
 * edit answers first, the line follows a frame later. The clock cannot cut one contour short, so a part is kept out by
 * what it is made of. Measured (node, one machine, compute only – a tablet is slower): a contour of 140 points – a gear
 * – 10 to 25 ms with the 3 mm cutter, 1 000 points about 30 ms, 5 000 points 0.25 to 0.4 s (a spiky outline 3 to 6 s, `RESULT_MAX_POINTS`
 * in the library); a typed digit that changes a part of 1 500 points waited 20 to 160 ms for its line before. Measured again on
 * the final build (headless Chromium, software raster, 12 digits typed into the width of one outline of 1 500 points, the handler
 * until React has flushed): median 77 ms outside and 106 ms inside with this cap, 138 and 203 without it – the program of that edit is
 * most of what is left.
 */
export const RESULT_INLINE_POINTS = 150;

/** What a `ResultCache` is made with: the tests that want every line at once give both `Infinity` */
export interface ResultCacheOptions {
  /** The first slice, made in `plan()`: how long it may take, ms (`RESULT_SLICE_MS`) */
  sliceMs?: number;
  /** The most points a part may have to be worked out in that first slice (`RESULT_INLINE_POINTS`) */
  inlinePoints?: number;
}

/** One contour that is to have a line: what it is cut as, with what, and where it lies */
interface Candidate {
  item: CamItem;
  index: number;
  kind: ResultKind;
  diameter: number;
  relief: Relief | undefined;
  /** The list of contours the program is made from that this one lies in */
  side: 'front' | 'back' | 'all';
  /** The part of the key that needs no islands: what the cut is, with what, and – on the back – how the part is turned */
  base: string;
}

/** The contours of one `toolpaths` call, in its order: each as the program has it and as the drawing has it */
interface SideList {
  laid: Contour[];
  drawn: Contour[];
  owner: number[];
  at: Map<Contour, number>;
  /** Where a contour of `laid` is, told by its points (what the finder hands back as an island) */
  byPoints: Map<readonly Point[], number>;
  islands: (index: number) => Point[][];
}

/** The islands a pocket was made with: who they are (for the key and for a held finger) and what the library is given */
interface Islands {
  key: string;
  parts: number[];
  points: Point[][];
}

/** One contour that is to have a line, and what is known of it so far */
interface Slot {
  candidate: Candidate;
  contour: Contour;
  islands: Islands;
  value: ContourResult | null;
}

const NO_ISLANDS: Islands = { key: '', parts: [], points: [] };

/** A number for a contour that stays the same for as long as the contour is: the key of an island */
const ids = new WeakMap<Contour, number>();
let nextId = 1;
const idOf = (c: Contour): number => {
  let id = ids.get(c);
  if (id === undefined) ids.set(c, (id = nextId++));
  return id;
};

/** What the cache keeps of one contour – the last answer: what it was made for, and the answer */
interface Entry {
  base: string;
  /** The islands it was made with (their ids), '' for anything but a pocket */
  islands: string;
  /** The parts those islands belong to – a part that is being dragged changes them under it */
  islandParts: readonly number[];
  value: ContourResult;
}

export interface ResultInput {
  items: readonly CamItem[];
  /** The cutters of the program (`planCutters`): which part is cut with what */
  plan: CutterPlan;
  twoSided: TwoSided | null;
  /** The parts that are selected (their ids) – what a held finger is changing */
  selected: ReadonlySet<number>;
  /**
   * A finger holds the selection and moves it: nothing is worked out. What is kept for an unselected part is shown as it is,
   * unless one of its islands is a selected part; a selected part has no line until the finger lets go (the toolpath is
   * made then too).
   */
  held: boolean;
}

/** The work a call of `ResultCache.plan` leaves: what is ready, and what can still be done in slices */
export interface ResultPlan {
  /** The lines that are ready and have a stretch to show, in the order of the drawing's list; the same objects while nothing changed */
  results(): ContourResult[];
  /** How many contours still wait for their line */
  pending(): number;
  /**
   * Works out more of them for at most `budgetMs` (at least one – the slice always moves on); answers how many are left.
   * Safe to call after the drawing has changed again: what it works out is kept under the key it was asked for.
   */
  fill(budgetMs: number): number;
}

/**
 * Whether the cutter a part is cut with can be taken as the library models it – a flat cylinder. `planCutters` turns a
 * part's own V-bit away from a contour but never looks at the drawing's own cutter, and a probe must never turn.
 */
const flatCutter = (plan: CutterPlan, item: CamItem): boolean => {
  const tool = plan.cutters[plan.of.get(item.id) ?? -1]?.tool ?? null;
  return tool === null || (tool.kind === 'flat' && tool.probe !== true);
};

/**
 * The flip a back part is cut through – the one `generate()` makes: two registration holes, and a part cut from the back.
 * (Whether the thickness is known is not asked: the line says what the part will be like when it is cut.)
 */
function flipOf(items: readonly CamItem[], two: TwoSided | null): Flip | null {
  if (!two) return null;
  const holes = items.filter((i) => i.registration !== undefined);
  const back = items.some(
    (i) =>
      i.registration === undefined && i.hidden !== true && i.side === 'back' && i.kind !== 'none',
  );
  return holes.length === 2 && back
    ? flipFor(two.axis, { a: holeCentre(holes[0]!), b: holeCentre(holes[1]!) })
    : null;
}

/**
 * Which contours have a line, and what each is cut as – read from the same things `generate()` reads. None where no
 * program is made at all: a tool list that cannot be made into one, or a two-sided drawing with a cutter of its own on a part.
 */
export function candidates(
  items: readonly CamItem[],
  plan: CutterPlan,
  two: TwoSided | null,
): { list: Candidate[]; flip: Flip | null } {
  const flip = flipOf(items, two);
  if (plan.refused || (two && plan.other)) return { list: [], flip };
  const list: Candidate[] = [];
  const turned = flip ? `${flip.axis}@${flip.at}` : '';
  for (const item of partsOf(items)) {
    if (item.hidden === true || !KINDS.includes(item.kind)) continue;
    // a back part is cut only where the program turns the part over
    if (two && item.side === 'back' && !flip) continue;
    if (!flatCutter(plan, item)) continue;
    const diameter = diameterOfItem(plan, item);
    // (a relief goes with every kind that has a line, and with none other: `itemOperation`)
    const relief = item.relief ?? undefined;
    const side = two ? (item.side === 'back' ? 'back' : 'front') : 'all';
    item.contours.forEach((contour, index) => {
      const key = finishKey({ contour, kind: item.kind, toolDiameter: diameter, relief });
      if (key === null) return;
      list.push({
        item,
        index,
        kind: item.kind as ResultKind,
        diameter,
        relief,
        side,
        base: `${key}|${side === 'back' ? turned : ''}`,
      });
    });
  }
  return { list, flip };
}

/** What the legend says of the line: no part has one, all share a cutter, or the cutters differ */
export function resultLegend(
  items: readonly CamItem[],
  plan: CutterPlan,
  two: TwoSided | null,
): LegendResult {
  const diameters = new Set(candidates(items, plan, two).list.map((c) => c.diameter));
  if (diameters.size === 0) return { kind: 'none' };
  return diameters.size === 1 ? { kind: 'one', diameter: [...diameters][0]! } : { kind: 'many' };
}

/** What the library has to chew on for a slot: its contour's points and its islands' */
const pointsOf = (slot: Slot): number =>
  slot.contour.points.length + slot.islands.points.reduce((n, p) => n + p.length, 0);

/** The length of stretches together, mm: a closed stretch with its closing segment */
export const stretchesLength = (stretches: readonly Stretch[]): number =>
  stretches.reduce((sum, s) => {
    const n = s.points.length;
    let length = 0;
    for (let i = 1; i < n; i++)
      length += Math.hypot(
        s.points[i]!.x - s.points[i - 1]!.x,
        s.points[i]!.y - s.points[i - 1]!.y,
      );
    if (s.closed && n > 1)
      length += Math.hypot(
        s.points[0]!.x - s.points[n - 1]!.x,
        s.points[0]!.y - s.points[n - 1]!.y,
      );
    return sum + length;
  }, 0);

/**
 * What is kept of the lines already worked out: per contour (by identity – a contour is never changed, a moved part has new
 * ones) the last answer with what it was made for. A kind, a cutter, a relief, a side, the way the part is turned or the
 * islands of a pocket that change leave the contour as it is and change the key, so the answer is made anew; the same key
 * gives the SAME object (the table's bitmaps are keyed by it). Memory is bounded: one answer per live contour.
 */
export class ResultCache {
  private entries = new WeakMap<Contour, Entry>();
  private readonly sliceMs: number;
  private readonly inlinePoints: number;
  /** How many lines were worked out (the library asked): for the tests – nothing else counts it */
  computed = 0;

  constructor(options: ResultCacheOptions = {}) {
    this.sliceMs = options.sliceMs ?? RESULT_SLICE_MS;
    this.inlinePoints = options.inlinePoints ?? RESULT_INLINE_POINTS;
  }

  plan(input: ResultInput): ResultPlan {
    const { items, twoSided, selected, held } = input;
    const { list, flip } = candidates(items, input.plan, twoSided);
    const slots: Slot[] = list.map((candidate) => ({
      candidate,
      contour: candidate.item.contours[candidate.index]!,
      islands: NO_ISLANDS,
      value: null,
    }));
    const lines = (): ContourResult[] =>
      slots.flatMap((s) => (s.value && s.value.stretches.length > 0 ? [s.value] : []));

    if (held) {
      // Nothing is worked out. What was made for a part nobody holds, with islands nobody holds, is as good as it was.
      for (const slot of slots) {
        const entry = this.entries.get(slot.contour);
        if (
          entry &&
          entry.base === slot.candidate.base &&
          !selected.has(slot.candidate.item.id) &&
          !entry.islandParts.some((part) => selected.has(part))
        ) {
          slot.value = entry.value;
        }
      }
      return { results: lines, pending: () => 0, fill: () => 0 };
    }

    // The lists the program is made from, for the islands of the pockets – made once, and only where there is a pocket
    const lists = new Map<Candidate['side'], SideList>();
    const listOf = (side: Candidate['side']): SideList => {
      let found = lists.get(side);
      if (!found) {
        found = sideList(items, side, flip);
        lists.set(side, found);
      }
      return found;
    };
    for (const slot of slots) {
      const { candidate } = slot;
      if (candidate.kind === 'pocket')
        slot.islands = islandsFor(listOf(candidate.side), slot.contour);
      const entry = this.entries.get(slot.contour);
      if (entry && entry.base === candidate.base && entry.islands === slot.islands.key) {
        slot.value = entry.value;
      }
    }
    const plan: ResultPlan = {
      results: lines,
      pending: () => slots.reduce((n, s) => n + (s.value === null ? 1 : 0), 0),
      fill: (budgetMs) => this.work(slots, flip, budgetMs, Infinity),
    };
    // The first slice is made here, so a small edit shows its line in the same picture – but only of parts that are
    // small: the render of an edit does not wait for a large contour (`RESULT_INLINE_POINTS`)
    this.work(slots, flip, this.sliceMs, this.inlinePoints);
    return plan;
  }

  /**
   * Works out the lines that are missing, in the order of the list, until the budget is used up; how many are left. A part
   * of more than `maxPoints` points is left for another call (`fill` takes any). At least one part is worked out a call
   * – so a slice always moves on – unless every one that is left is too large for this call.
   */
  private work(slots: Slot[], flip: Flip | null, budgetMs: number, maxPoints: number): number {
    const start = performance.now();
    let worked = 0;
    for (const slot of slots) {
      if (slot.value) continue;
      if (pointsOf(slot) > maxPoints) continue;
      // (at least one a call, so a slice always moves on)
      if (worked > 0 && performance.now() - start >= budgetMs) continue;
      worked++;
      const { candidate, contour, islands } = slot;
      const back = candidate.side === 'back' && flip !== null;
      // the contour as the program cuts it: the back of a two-sided part is cut from its mirror
      const laid = back ? flipContours([contour], flip)[0]! : contour;
      const done = finishedPart({
        contour: laid,
        kind: candidate.kind,
        toolDiameter: candidate.diameter,
        islands: candidate.kind === 'pocket' ? islands.points : undefined,
        relief: candidate.relief,
      });
      this.computed++;
      // … and what comes out is turned back to where the part lies on the table
      const stretches: readonly Stretch[] = back
        ? done.stretches.map((s) => ({ ...s, points: s.points.map((p) => flipPoint(flip, p)) }))
        : done.stretches;
      const value: ContourResult = {
        item: candidate.item.id,
        contour: candidate.index,
        kind: candidate.kind,
        diameter: candidate.diameter,
        stretches,
        length: stretchesLength(stretches),
        first: stretches[0]?.points[0] ?? { x: 0, y: 0 },
      };
      slot.value = value;
      this.entries.set(contour, {
        base: candidate.base,
        islands: islands.key,
        islandParts: islands.parts,
        value,
      });
    }
    return slots.reduce((n, s) => n + (s.value === null ? 1 : 0), 0);
  }
}

/**
 * The cache the table keeps – one for the page, not one per `TableView`: the table is mounted anew when the app is (a theme
 * change) and whenever its place goes and comes back, and a drawing of 600 gears needs about five seconds to be worked out
 * in slices. What it keeps hangs on the contours (a `WeakMap`), so it is as large as the drawing is and goes with it.
 */
export const resultCache = new ResultCache();

/** The contours of one `toolpaths` call, as `generate()`'s `side()` makes the list: the parts in sight, whatever is cut on them */
function sideList(items: readonly CamItem[], side: Candidate['side'], flip: Flip | null): SideList {
  const owner: number[] = [];
  const drawn: Contour[] = [];
  const laid: Contour[] = [];
  for (const item of partsOf(items)) {
    if (item.hidden === true) continue;
    if (side !== 'all' && (item.side === 'back') !== (side === 'back')) continue;
    const own = side === 'back' && flip ? flipContours(item.contours, flip) : item.contours;
    item.contours.forEach((c, k) => {
      drawn.push(c);
      laid.push(own[k]!);
      owner.push(item.id);
    });
  }
  return {
    laid,
    drawn,
    owner,
    at: new Map(drawn.map((c, j) => [c, j])),
    byPoints: new Map(laid.map((c, j) => [c.points, j])),
    islands: islandsOf(laid),
  };
}

/** The islands of the pocket `contour`: as the program has them, and whose they are */
function islandsFor(list: SideList, contour: Contour): Islands {
  const points = list.islands(list.at.get(contour)!);
  const found = points.map((p) => list.byPoints.get(p)!);
  return {
    // (told by the contour as it was drawn: the points of the back are made anew with every list, a contour's identity is not)
    key: found.map((j) => idOf(list.drawn[j]!)).join(','),
    parts: found.map((j) => list.owner[j]!),
    points,
  };
}
