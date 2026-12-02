import {
  reliefCorners,
  type Contour,
  type Matrix,
  type OperationKind,
  type Relief,
  type Side,
} from '@lowrider/cam';
import { isSelected, partsOf, type CamItem, type Selection } from './camItems';

/**
 * What a part's options block (`components/cam/PartOptions.tsx`) asks about a part – pure, so the block, the list's
 * rows and the tests all ask the same: which kinds of cut have tabs, which have corners the cutter cannot reach, which
 * have a way round to choose, and for which parts the options are shown at all.
 */

/** The ways a corner the cutter cannot reach is relieved: none, a dog bone, a T bone (the select's order) */
export const RELIEFS: readonly (Relief | 'none')[] = ['none', 'dogbone', 'tbone'];

/** The sides of a two-sided part, in the order of the select */
export const SIDES: readonly Side[] = ['front', 'back'];

/** The choices of the direction: the job's own, climb, conventional (the select's order) */
export const DIRECTIONS = ['job', 'climb', 'conventional'] as const;

/** A cut right through the material – an outline or a hole: the kinds that have holding tabs */
export const through = (kind: OperationKind) => kind === 'outside' || kind === 'inside';

/**
 * Whether a matrix is a similarity (a turn, a mirror, a uniform scale and a shift – no stretch along one axis, no shear):
 * the angles of a contour stay what they are. A corner of a drawing is as sharp after it was moved, turned, mirrored or
 * scaled evenly, so the answer about its corners can be kept for as long as the contour's `source` is the same.
 */
export function isSimilarity(m: Matrix): boolean {
  const sx = Math.hypot(m.a, m.b);
  const sy = Math.hypot(m.c, m.d);
  const scale = Math.max(sx, sy);
  return (
    Math.abs(sx - sy) <= 1e-9 * scale && Math.abs(m.a * m.c + m.b * m.d) <= 1e-9 * sx * sy + 1e-12
  );
}

/** The answers of `hasCorners`, by what they were asked of: the contours as they lie (or, for a similarity, as they were drawn) */
const cornerAnswers = new WeakMap<readonly Contour[], { outside?: boolean; inside?: boolean }>();

/**
 * Whether the item has corners the cutter cannot reach as it is cut now: the corners of a cut-out or pocket, the
 * notches of an outline. Only then is there anything to choose.
 *
 * It looks at every point of every contour, and the card of a selection asks it for every part selected – a raster of 600
 * gears is 600 asks on every step of a drag – so the answer is kept per contours (`WeakMap`, a contour is never changed and a
 * moved part has new ones) and, where the placement only moves, turns, mirrors or scales evenly (`isSimilarity`), per
 * `source`: the drag then asks the same question again and again. (`reliefCorners` orients the outline itself and takes a fixed
 * radius, so mirror and scale do not change what it finds.)
 */
export function hasCorners(item: CamItem): boolean {
  if (!(through(item.kind) || item.kind === 'pocket')) return false;
  const side = item.kind === 'outside' ? 'outside' : 'inside';
  const key = isSimilarity(item.placement) ? item.source : item.contours;
  const kept = cornerAnswers.get(key);
  if (kept?.[side] !== undefined) return kept[side];
  const answer = item.contours.some(
    (c) => c.closed && !c.circle && reliefCorners(c.points, side, 1, 'dogbone').length > 0,
  );
  cornerAnswers.set(key, { ...kept, [side]: answer });
  return answer;
}

/** Whether the item has a way round to choose: a closed contour that is cut around or cleared. */
export const hasDirection = (item: CamItem) =>
  (through(item.kind) || item.kind === 'pocket') && item.contours.some((c) => c.closed);

/**
 * Whether a part has anything to show in its options block: the side of a two-sided part, the tabs of a cut-out, the
 * direction, the relief of its corners, a cutter of its own. `sided` is the drawing's two-sided state, `showTool` the
 * answer of "has the tool list a choice for it" (the caller knows the list).
 */
export const hasOptions = (item: CamItem, sided: boolean, showTool: boolean) =>
  through(item.kind) || hasCorners(item) || hasDirection(item) || sided || showTool;

/**
 * The most contours of one group whose options are offered contour by contour (the fold "Konturen einzeln" of the card of the
 * selection): one block each is a wall of controls beyond that, and the way to single contours is "Gruppierung aufheben".
 */
export const PER_PART_MAX = 24;

/** Whether the parts are all of one group – a file's contours, a raster, "everything" of a drawing that is one thing */
export const oneGroup = (parts: readonly CamItem[]): boolean =>
  parts.length > 0 && parts.every((i) => i.group === parts[0]!.group);

/**
 * The parts that have a block of their own in the properties window – the contour-by-contour blocks of `PartOptions`: the
 * one part that is selected (alone, or the only part of "everything"), or every contour of the ONE group that is selected in
 * whatever way it is selected (a group, or "everything" of a drawing that is one group – a file's contours each have their own
 * side, tabs, direction and cutter; "Gruppierung aufheben" is not needed for them). Several groups – a frame over two parts,
 * a ticked pair – have none: what they have in common is the card "Auswahl" (`SelectionOptions`, `lib/camSelectionOptions.ts`),
 * and what differs between them is edited one part at a time. Registration holes are no part.
 */
export function optionParts(items: readonly CamItem[], selected: Selection): CamItem[] {
  if (selected === null) return [];
  const parts = partsOf(items.filter((i) => isSelected(i, selected)));
  return parts.length === 1 || oneGroup(parts) ? parts : [];
}
