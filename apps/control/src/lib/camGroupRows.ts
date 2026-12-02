import { colorOf, type ColorId } from './camGroups';
import type { CamItem } from './camItems';

/**
 * The rows of the parts window, one per GROUP (Stage 3.3 of the CAM rebuild): the parts that came in together, were
 * copied in a raster or were grouped by hand are one row – picked, hidden and removed as one – and unfold to the parts
 * inside. A group of one part is a row of its own exactly as before. Pure; `PartsDrawer` draws the result.
 */

/** One row: the group, its parts in the list's order and where each stands among all parts (1-based, what a part's row says as "n.") */
export interface GroupRowData {
  group: number;
  items: readonly CamItem[];
  numbers: readonly number[];
}

/**
 * The parts of the drawing as rows, in list order: a group's row stands at the place of its FIRST part – where a group's
 * parts are not next to each other in the list (a raster's copies are appended after the originals; a group made by hand
 * of two parts with another between them) the later parts join that row, and the row of the part between them follows.
 * `parts` are the drawing's parts – registration holes are no row of this list.
 */
export function groupRows(parts: readonly CamItem[]): GroupRowData[] {
  const rows = new Map<number, { group: number; items: CamItem[]; numbers: number[] }>();
  parts.forEach((item, i) => {
    let row = rows.get(item.group);
    if (row === undefined) {
      row = { group: item.group, items: [], numbers: [] };
      rows.set(item.group, row);
    }
    row.items.push(item);
    row.numbers.push(i + 1);
  });
  // (a Map keeps the order its keys came in: the order of each group's first part)
  return [...rows.values()];
}

/** How much of a group the eye has hidden */
export type Hiding = 'none' | 'some' | 'all';

export function hidingOf(items: readonly CamItem[]): Hiding {
  const hidden = items.filter((i) => i.hidden === true).length;
  return hidden === 0 ? 'none' : hidden === items.length ? 'all' : 'some';
}

/** The colour group the parts share – none where they differ or any part has no colour */
export function sharedColor(items: readonly CamItem[]): ColorId | undefined {
  const first = colorOf(items[0]!);
  if (first === undefined) return undefined;
  return items.every((i) => colorOf(i) === first) ? first : undefined;
}

/**
 * What the row's line says of how the group is cut: the words every part's own line has in common – else `mixed`
 * ("verschieden"). `of` is the one line of a part (`rowSummary`); it stops at the first part that says something else.
 */
export function sharedSummary(
  items: readonly CamItem[],
  of: (item: CamItem) => string,
  mixed: string,
): string {
  const first = of(items[0]!);
  for (let i = 1; i < items.length; i++) if (of(items[i]!) !== first) return mixed;
  return first;
}
