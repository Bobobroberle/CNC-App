import { reliefCorners, type OperationKind, type Relief, type Side } from '@lowrider/cam';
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
 * Whether the item has corners the cutter cannot reach as it is cut now: the corners of a cut-out or pocket, the
 * notches of an outline. Only then is there anything to choose.
 */
export const hasCorners = (item: CamItem) =>
  (through(item.kind) || item.kind === 'pocket') &&
  item.contours.some(
    (c) =>
      c.closed &&
      !c.circle &&
      reliefCorners(c.points, item.kind === 'outside' ? 'outside' : 'inside', 1, 'dogbone').length >
        0,
  );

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
 * The parts whose options the properties window shows for a selection: the parts of the ONE group that is selected (a
 * file's contours are one group, and each has its own side, tabs, direction and cutter – "Gruppierung aufheben" is not
 * needed for them), or the one part that is selected among others as "everything". Several groups – a frame over two
 * parts, a ticked pair – have no options block: what differs between parts is edited one part at a time.
 */
export function optionParts(items: readonly CamItem[], selected: Selection): CamItem[] {
  if (selected === null) return [];
  const parts = partsOf(items.filter((i) => isSelected(i, selected)));
  // one group: every contour of it; everything or a set of groups: only where that comes to a single part
  return typeof selected === 'number' || parts.length === 1 ? parts : [];
}
