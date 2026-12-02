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

/** How many runs of consecutive numbers `numberSpan` names one by one before it gives the rest up */
export const SPAN_RUNS = 4;

/**
 * The numbers of a group's parts as a person reads them – what tells one group's row from another's, so it leads the
 * row's name the way a part's number leads a part's row. `numbers` are strictly increasing (the places in the list). A run
 * of consecutive numbers is "a–b" – a group of parts 1 to 4 is "1–4" – and a part alone "a"; runs are joined by ", ":
 * parts 1, 3 and 4 are "1, 3–4", parts 1, 2 and 5 "1–2, 5". Said exactly, so a range never claims the part that stands
 * between two others: a raster of a part in the middle of the drawing has its copies appended at the end ("2, 7–9").
 * A group of many scattered parts would make a name of any length: beyond `SPAN_RUNS` runs the first three are named and
 * the last number follows an ellipsis ("1, 3, 5, … 604") – the first number is still the group's own, so the names of two
 * groups never read the same.
 */
export function numberSpan(numbers: readonly number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < numbers.length; ) {
    let j = i;
    while (j + 1 < numbers.length && numbers[j + 1] === numbers[j]! + 1) j++;
    runs.push(j === i ? `${numbers[i]}` : `${numbers[i]}–${numbers[j]}`);
    i = j + 1;
  }
  if (runs.length <= SPAN_RUNS) return runs.join(', ');
  return `${runs.slice(0, SPAN_RUNS - 1).join(', ')}, … ${numbers[numbers.length - 1]}`;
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
