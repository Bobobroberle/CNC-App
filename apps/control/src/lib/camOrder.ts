import type { OperationKind, Side } from '@lowrider/cam';
import { partsOf, type CamItem } from './camItems';

/**
 * The order the parts are cut in, as the operator can look at it and change it. The library cuts the
 * kinds in one fixed sequence – holes, pockets, engraving, inside cuts, outlines – and what lies inside a
 * contour before the contour; within a kind (a "rank") the operator's numbers (`CamItem.seq`) come first,
 * lowest first, then the rest as the route goes. Nothing here changes the sequence of the kinds or the rule
 * for what lies inside: a number that would break either is overridden by the library (`order-overridden`).
 * What the operator reads – "Schnitt 2 von 5" – is taken from the program that was made (`Toolpath.cuts`),
 * never worked out a second time: the route decides where the parts without a number come.
 *
 * A GROUP of several parts is one unit of the order (Stage 3.3): in a rank the units are the groups (a part alone is a
 * group of one), and moving a unit swaps it with the unit beside it and numbers the whole rank so that the members of
 * every unit lie side by side. `moveInOrder` of the store stays the move of ONE part – next to a block it still goes past
 * one part of it, and the block's own next move closes the group up again.
 */

/** The highest number a part may carry (what a project file may hold; far more than any drawing has parts) */
export const MAX_SEQ = 9999;

/** The kinds that are cut, in the order the library cuts them – each is a rank of its own. */
export const CUT_KINDS = ['drill', 'pocket', 'on', 'inside', 'outside'] as const;
export type CutKind = (typeof CUT_KINDS)[number];

export const isCutKind = (kind: OperationKind): kind is CutKind => kind !== 'none';

/** Where a part comes among the parts cut the same way: the `n`-th of `of` (counted from 1). */
export interface CutPlace {
  n: number;
  of: number;
  kind: CutKind;
}

/**
 * The places of the parts, from the order the operations were cut in: one entry per operation that was
 * really cut, with the part (`item`, whatever the caller names a part by) and its kind. A part with
 * several contours takes the place of the first of them; every kind is counted among itself.
 */
export function cutPlaces(
  cuts: readonly { item: number; kind: OperationKind }[],
): Map<number, CutPlace> {
  const byKind = new Map<CutKind, number[]>();
  for (const { item, kind } of cuts) {
    if (!isCutKind(kind)) continue;
    const list = byKind.get(kind) ?? [];
    if (!list.includes(item)) list.push(item);
    byKind.set(kind, list);
  }
  const places = new Map<number, CutPlace>();
  for (const [kind, list] of byKind) {
    list.forEach((item, i) => places.set(item, { n: i + 1, of: list.length, kind }));
  }
  return places;
}

/**
 * The parts cut the same way as `item` (its kind, from the same side), in the order they are cut in –
 * only those that are cut at all (a part that has no place was not cut: a cutter too large for it).
 */
export function rankOf(
  item: CamItem,
  items: readonly CamItem[],
  places: Readonly<Record<number, CutPlace>>,
): CamItem[] {
  return partsOf(items)
    .filter(
      (i) =>
        i.hidden !== true &&
        i.kind === item.kind &&
        i.side === item.side &&
        places[i.id] !== undefined,
    )
    .sort((a, b) => places[a.id]!.n - places[b.id]!.n);
}

/**
 * The numbers the parts of a rank get when `id` moves one place earlier (−1) or later (1) in the order
 * they are cut in: every part of the rank is numbered by its place (0, 1, 2 …), so what the operator
 * sees is what is asked of the library. Null where it cannot move – the first one cannot go earlier,
 * the last not later – or where the part is not in the rank.
 */
export function movedSeqs(
  rank: readonly CamItem[],
  id: number,
  by: -1 | 1,
): Map<number, number> | null {
  const from = rank.findIndex((i) => i.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= rank.length) return null;
  const order = rank.map((i) => i.id);
  [order[from], order[to]] = [order[to]!, order[from]!];
  // (a drawing of more parts than a file may number: the last ones share the last number)
  return new Map(order.map((item, i) => [item, Math.min(i, MAX_SEQ)]));
}

/**
 * The units of a rank, in the order they are cut in: a part alone is a unit, the parts of one group – in a rank
 * only those that are cut here – are one. A unit stands where its FIRST member is cut, its members keep the
 * order they are cut in. `rank` is a list as `rankOf` gives it (in the order cut).
 */
export function unitsOfRank(rank: readonly CamItem[]): CamItem[][] {
  const units = new Map<number, CamItem[]>();
  for (const item of rank) {
    const unit = units.get(item.group);
    if (unit) unit.push(item);
    else units.set(item.group, [item]);
  }
  // (a Map walks in the order the groups were first seen: the order of their first member)
  return [...units.values()];
}

/**
 * The numbers the parts of a rank get when the group's block moves one place earlier (−1) or later (1) among
 * the units of the rank: the block swaps with the unit next to it and the WHOLE rank is numbered by place
 * (0, 1, 2 …) so that the members of every unit lie side by side – a unit whose members lay apart is closed up
 * where it stands – and every member keeps its place among its own. Null where the block cannot move (the
 * first unit cannot go earlier, the last not later) or the group has no part in the rank.
 *
 * `hidden` are the parts of the same kind and side that the eye has hidden – no place in the program now: they are numbered
 * too, each as the last of its own group's unit, right behind the members that are cut (in the list's order; a part whose group
 * has no member cut here has no unit and keeps what it has). Left alone, a hidden part keeps an old number – or none, and a
 * part without a number is cut after every numbered one – so shown again it would be cut between other parts or at the end
 * of the rank, away from its group, and tear the block of a group the operator never touched. The numbers it gets here only
 * leave gaps among the places the others read (`wishedPlace` counts the parts in sight). A part that is not cut for another
 * reason (a cutter too large for it, an open contour) is no concern of the block and gets no number.
 */
export function movedUnitSeqs(
  rank: readonly CamItem[],
  group: number,
  by: -1 | 1,
  hidden: readonly CamItem[] = [],
): Map<number, number> | null {
  const units = unitsOfRank(rank);
  const from = units.findIndex((unit) => unit[0]!.group === group);
  const to = from + by;
  if (from < 0 || to < 0 || to >= units.length) return null;
  if (hidden.length > 0) {
    const unitOf = new Map(units.map((unit) => [unit[0]!.group, unit]));
    for (const item of hidden) unitOf.get(item.group)?.push(item);
  }
  [units[from], units[to]] = [units[to]!, units[from]!];
  // (a drawing of more parts than a file may number: the last ones share the last number)
  return new Map(units.flat().map((item, i) => [item.id, Math.min(i, MAX_SEQ)]));
}

/** The kind of cut and the side of the drawing: what a rank is (parts cut the same way, from the same side). */
export const rankKey = (of: Pick<CamItem, 'kind' | 'side'>) => `${of.kind}/${of.side}`;

/**
 * The ranks a group has parts in – each as `rankOf` lists it, with ALL the parts cut that way, not only the
 * group's – the kinds in the order the library cuts them, the front before the back. A part of the group
 * that is hidden or not cut (no place) is in none.
 */
export function ranksOfGroup(
  group: number,
  items: readonly CamItem[],
  places: Readonly<Record<number, CutPlace>>,
): CamItem[][] {
  const seen = new Map<string, CamItem>();
  for (const item of partsOf(items)) {
    if (item.group !== group || item.hidden === true || places[item.id] === undefined) continue;
    if (isCutKind(item.kind) && !seen.has(rankKey(item))) seen.set(rankKey(item), item);
  }
  const rank = (item: CamItem) =>
    CUT_KINDS.indexOf(item.kind as CutKind) * 2 + (item.side === 'back' ? 1 : 0);
  return [...seen.values()].sort((a, b) => rank(a) - rank(b)).map((i) => rankOf(i, items, places));
}

/**
 * The numbers that move a group's block one place earlier (−1) or later (1) in EVERY rank it has parts in
 * (the ranks do not share a part, so the numbers never clash) – only in those where it can move. Null where it
 * can move in none. This is what the store writes and what the panel's buttons ask whether they may be open:
 * the button and the action cannot disagree.
 */
export function movedGroupSeqs(
  items: readonly CamItem[],
  places: Readonly<Record<number, CutPlace>>,
  group: number,
  by: -1 | 1,
): Map<number, number> | null {
  const seqs = new Map<number, number>();
  for (const rank of ranksOfGroup(group, items, places)) {
    const moved = movedUnitSeqs(rank, group, by, hiddenOf(rank, items));
    if (moved) for (const [id, n] of moved) seqs.set(id, n);
  }
  return seqs.size > 0 ? seqs : null;
}

/**
 * The parts of a rank that the eye has hidden – same kind, same side, in the list's order: what a block move numbers behind
 * the members of their groups that are cut (`movedUnitSeqs`).
 */
function hiddenOf(rank: readonly CamItem[], items: readonly CamItem[]): CamItem[] {
  const first = rank[0]!;
  return partsOf(items).filter(
    (i) => i.hidden === true && i.kind === first.kind && i.side === first.side,
  );
}

/**
 * The ranks in which the parts of a group that are cut are cut with more than one cutter – as keys (`rankKey`). The
 * library orders a rank by the cutter that is mounted first, then by the numbers: a part with another cutter comes after
 * every part of the cutter before it whatever its number, so a block cannot be closed up there and the panel must not
 * promise it. `cutterOf` is the cutter of a part that is cut (its place in `CutterPlan.cutters`, `plan.of`); one that
 * is not cut has none. `parts` are the group's parts.
 */
export function splitRanks(
  parts: readonly CamItem[],
  places: Readonly<Record<number, CutPlace>>,
  cutterOf: (item: CamItem) => number | undefined,
): Set<string> {
  const seen = new Map<string, number>();
  const split = new Set<string>();
  for (const item of parts) {
    if (!isCutKind(item.kind) || places[item.id] === undefined) continue;
    const cutter = cutterOf(item);
    if (cutter === undefined) continue;
    const key = rankKey(item);
    const was = seen.get(key);
    if (was === undefined) seen.set(key, cutter);
    else if (was !== cutter) split.add(key);
  }
  return split;
}

/** Where the parts of a group are cut in one rank: from the `first` to the `last` of the `of` cuts of that kind and side. */
export interface GroupPlace {
  kind: CutKind;
  side: Side;
  first: number;
  last: number;
  of: number;
  /** How many parts of the group are cut here */
  count: number;
}

/**
 * Where a group is cut, one entry per rank it has parts in (kinds in the order they are cut, front before back):
 * the first and the last place of its members, read from the places of the program that was made – never worked
 * out a second time. A part without a place (hidden, not cut) and a registration hole are left out; no entry where
 * none of them is cut.
 */
export function groupPlaces(
  places: Readonly<Record<number, CutPlace>>,
  parts: readonly CamItem[],
): GroupPlace[] {
  const ranks = new Map<string, GroupPlace>();
  for (const item of parts) {
    const place = places[item.id];
    if (!place || !isCutKind(item.kind) || item.registration !== undefined) continue;
    const key = rankKey(item);
    const here = ranks.get(key);
    if (here) {
      here.first = Math.min(here.first, place.n);
      here.last = Math.max(here.last, place.n);
      here.count++;
    } else {
      ranks.set(key, {
        kind: item.kind,
        side: item.side,
        first: place.n,
        last: place.n,
        of: place.of,
        count: 1,
      });
    }
  }
  const at = (p: GroupPlace) => CUT_KINDS.indexOf(p.kind) * 2 + (p.side === 'back' ? 1 : 0);
  return [...ranks.values()].sort((a, b) => at(a) - at(b));
}

/**
 * The place a part's number asks for among the parts cut the same way: one more than the numbered parts of its rank
 * (kind and side, in sight, really cut) that have a lower number – undefined for a part without a number. The number
 * itself is only a key to sort by (gaps are fine: "Automatisch" on one part leaves the others' numbers as they were),
 * so it is *this* place the library would give the part where nothing overrides it and no other part shares its number –
 * and what the row's badge compares the real place with.
 */
export function wishedPlace(
  item: CamItem,
  items: readonly CamItem[],
  places: Readonly<Record<number, CutPlace>>,
): number | undefined {
  if (item.seq === undefined) return undefined;
  let before = 0;
  for (const other of partsOf(items)) {
    if (
      other.id !== item.id &&
      other.seq !== undefined &&
      other.seq < item.seq &&
      other.hidden !== true &&
      other.kind === item.kind &&
      other.side === item.side &&
      places[other.id] !== undefined
    ) {
      before++;
    }
  }
  return before + 1;
}

/** Whether any part of the drawing has a number of its own. */
export const hasOrder = (items: readonly CamItem[]): boolean =>
  items.some((i) => i.seq !== undefined);
