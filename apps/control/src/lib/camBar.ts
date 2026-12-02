import type { OperationKind } from '@lowrider/cam';
import { t } from '../i18n';
import type { CamSettings } from '../store/cam';
import {
  depthInfo,
  depthResetReason,
  depthSourceText,
  depthText,
  type DepthInfo,
  type DepthWord,
} from './camDepth';
import type { ColorTable, EffectiveSettings } from './camGroups';
import { isSelected, partsOf, type CamItem, type Selection } from './camItems';

/**
 * The bar of the selection ("Auswahlleiste"): the two values that define how a part is cut – the kind of cut and how
 * deep – pinned at the top of the drawing's panel, for the part or the parts that are selected. This file is what the
 * bar says in every state it can be in; the component only draws it. Pure: the items, the selection, the colour table
 * and the drawing's settings go in – nothing is invented that `effective` (`lib/camGroups.ts`) does not say.
 */

/** The kinds of cut a part can have, in the order the select lists them */
export const BAR_KINDS: readonly OperationKind[] = [
  'outside',
  'inside',
  'on',
  'pocket',
  'drill',
  'none',
];

/**
 * Whether one number typed as the depth of parts of these kinds would mean two things: an engraving beside cuts – the
 * engraving has a default depth of its own (a fraction of a millimetre), and a cut's is the material. A part that is not
 * cut has no depth and is left out of the question.
 */
export function mixesEngraving(kinds: readonly OperationKind[]): boolean {
  const cut = kinds.filter((k) => k !== 'none');
  return cut.includes('on') && cut.some((k) => k !== 'on');
}

/**
 * Whether ONE group of these parts holds an engraving beside cuts (an imported file with an open line beside closed
 * contours): then ungrouping it is the way to a depth for one contour. Per group, not "some parts share a group": a group of
 * cuts selected together with an engraving of its own is mixed all the same, but ungrouping would change nothing there – the
 * way out is to select them apart, which the plain reason says.
 */
function groupMixesEngraving(parts: readonly CamItem[]): boolean {
  const kinds = new Map<number, OperationKind[]>();
  for (const i of parts) kinds.set(i.group, [...(kinds.get(i.group) ?? []), i.kind]);
  return [...kinds.values()].some((k) => k.length > 1 && mixesEngraving(k));
}

/**
 * Whether the selection holds a group the bar cannot give one depth: one group with an engraving beside cuts – `barState`
 * says `mixed` with `grouped` for exactly this. The way out is the properties window's "Gruppierung aufheben"; the hint
 * line says so while it stands. Lean (no texts, one pass over the items), because the hint line asks it at every change of
 * the store.
 */
export function depthLockedByGroup(
  items: readonly CamItem[] | undefined,
  selected: Selection,
): boolean {
  if (selected === null || !items) return false;
  const parts = partsOf(items.filter((i) => isSelected(i, selected)));
  return parts.length > 1 && groupMixesEngraving(parts);
}

/** The word for the depth of a set that is not one kind: cuts and drills together, or an engraving beside cuts */
export type BarWord = DepthWord | 'cut' | 'mixed' | 'none';

/** The visible caption of the depth, by word: "Frästiefe", "Bohrtiefe", "Gravurtiefe" … */
export const BAR_WORD_CAPTION = {
  mill: 'cam.depthWord.mill',
  drill: 'cam.depthWord.drill',
  engrave: 'cam.depthWord.engrave',
  cut: 'cam.depthWord.cut',
  mixed: 'cam.depthWord.mixed',
  none: 'cam.depthWord.none',
} as const;

/** Who the bar is for: the one part (its number in the list), a group of an imported file, several parts or contours */
export type BarWho =
  | { who: 'part'; n: number }
  | { who: 'group'; count: number }
  | { who: 'parts'; count: number }
  | { who: 'contours'; count: number };

/** What the depth field of a bar for parts shows and does */
export type BarDepth =
  /** Every part is "Nicht fräsen": there is no depth – the field is closed, with the reason */
  | { mode: 'none'; reason: string; reset: BarReset }
  /**
   * An engraving beside cuts: the depth is read-only "verschieden" – with the reason; the reset still works. `grouped`:
   * some of the selected parts are one group (an imported file with an open line beside closed contours) – the way to
   * one contour is "Gruppierung aufheben" in the properties window, and the reason and the short tag say so
   */
  | { mode: 'mixed'; reason: string; reset: BarReset; grouped: boolean }
  /** One depth to set for all (the parts of one word: cuts and drills, or engravings) */
  | {
      mode: 'edit';
      word: BarWord;
      /**
       * What every part has in common, where all of them agree: the one number and where it comes from. Null where they
       * do not – and then `value` says whether all of them have the same depth of their own all the same
       */
      info: DepthInfo | null;
      /** The own depth that all parts have, if they all have the same – the text of the field; else nothing */
      value: number | undefined;
      /** What the field says while it holds nothing: the number in force, or "verschieden" where the parts differ */
      placeholder: string;
      varies: boolean;
      /** The line under the field, in words: where the number comes from */
      source: string;
      reset: BarReset;
    };

/** The reset of the depth: always there, closed with its reason while no part has a depth of its own */
export interface BarReset {
  enabled: boolean;
  reason: string | null;
}

/** The bar in each state it can be in */
export type BarState =
  /** Nothing is drawn yet */
  | { state: 'empty' }
  /** Parts are drawn, none is selected: what the drawing cuts them with */
  | { state: 'none'; defaults: { depth: number; engraveDepth: number; toolId: string } }
  /** Nothing but registration holes is selected: they are drilled with the drawing's values */
  | { state: 'holes'; count: number }
  /** One or more parts: the bar edits all of them at once */
  | ({
      state: 'parts';
      /** The ones the bar changes: the parts of the selection (a registration hole is never one) */
      ids: number[];
      /** Their numbers in the list (1-based) */
      numbers: number[];
      /** The kind they all have – or `mixed` where they differ */
      kind: OperationKind | 'mixed';
      depth: BarDepth;
    } & BarWho);

/** Two infos that say the same: the same number from the same place (the word – cut or drill – is no part of it) */
const same = (a: DepthInfo, b: DepthInfo) =>
  a.source === b.source &&
  a.base === b.base &&
  a.color === b.color &&
  Math.abs(a.value - b.value) < 1e-9 &&
  Math.abs(a.inherited - b.inherited) < 1e-9;

/** What the depth field of these parts shows (the ones that are cut; the others have no depth) */
function depthOf(
  parts: readonly CamItem[],
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
  several: boolean,
  grouped: boolean,
): BarDepth {
  const cut = parts.filter((i) => i.kind !== 'none');
  if (cut.length === 0) {
    // (the reset is there all the same – closed with the same reason – so the bar has the same parts in every state)
    const reason = t(several ? 'cam.bar.depthNoneMany' : 'cam.depthNone');
    return { mode: 'none', reason, reset: { enabled: false, reason } };
  }
  const infos = cut.map((i) => depthInfo(i, colors, settings)!);
  const first = infos[0]!;
  const agree = infos.every((i) => same(i, first));
  const owns = infos.some((i) => i.own);
  const reset: BarReset = {
    enabled: owns,
    reason: owns ? null : agree ? depthResetReason(first) : t('cam.bar.resetNone'),
  };
  const words = new Set(infos.map((i) => i.word));
  if (words.has('engrave') && words.size > 1) {
    return {
      mode: 'mixed',
      reason: t(grouped ? 'cam.bar.depthMixedGroup' : 'cam.bar.depthMixed'),
      reset,
      grouped,
    };
  }
  const word: BarWord = words.size === 1 ? first.word : 'cut';
  // What all of them have of their own, where it is the same number
  const mine = cut.map((i) => i.depth);
  const alike =
    mine.every((d) => d !== undefined) && mine.every((d) => Math.abs(d! - mine[0]!) < 1e-9);
  const value = agree ? (first.own ? first.value : undefined) : alike ? mine[0] : undefined;
  return {
    mode: 'edit',
    word,
    info: agree ? first : null,
    value,
    placeholder: agree ? depthText(first.inherited) : t('cam.bar.varies'),
    varies: !agree && value === undefined,
    // (the same own number over different defaults – a colour on one part – is one value: only the defaults they
    // would fall back to differ, and that is not what the field shows)
    source: agree
      ? depthSourceText(first)
      : value !== undefined
        ? t('cam.bar.sourceOwnSame', { mm: depthText(value) })
        : t('cam.bar.sourceMixed'),
    reset,
  };
}

/**
 * What the bar says for the drawing as it stands: the items, the selection, the colour table and the drawing's
 * settings. The parts are counted like the rows of the list (a registration hole has no row).
 */
export function barState(
  items: readonly CamItem[] | undefined,
  selected: Selection,
  colors: ColorTable | undefined,
  settings: EffectiveSettings & Pick<CamSettings, 'engraveDepth'>,
): BarState {
  const all = partsOf(items ?? []);
  if (all.length === 0) return { state: 'empty' };
  const chosen = (items ?? []).filter((i) => isSelected(i, selected));
  const parts = partsOf(chosen);
  if (parts.length === 0) {
    return chosen.length === 0
      ? {
          state: 'none',
          defaults: {
            depth: settings.depth,
            engraveDepth: settings.engraveDepth,
            toolId: settings.toolId,
          },
        }
      : { state: 'holes', count: chosen.length };
  }
  const numbers = parts.map((i) => all.indexOf(i) + 1);
  const kinds = new Set(parts.map((i) => i.kind));
  const groups = new Set(parts.map((i) => i.group));
  const who: BarWho =
    parts.length === 1
      ? { who: 'part', n: numbers[0]! }
      : groups.size === 1
        ? { who: 'group', count: parts.length }
        : groups.size === parts.length
          ? { who: 'parts', count: parts.length }
          : { who: 'contours', count: parts.length };
  return {
    state: 'parts',
    ids: parts.map((i) => i.id),
    numbers,
    kind: kinds.size === 1 ? parts[0]!.kind : 'mixed',
    // (a group that holds the engraving beside its cuts is one unit for the bar: the way to the single contour is to ungroup)
    depth: depthOf(parts, colors, settings, parts.length > 1, groupMixesEngraving(parts)),
    ...who,
  };
}

/**
 * What a row of the list says of how its part is cut, in words and read-only: "Außen · 6 mm tief", "Linie gravieren ·
 * 1 mm tief", "Nicht fräsen". The kind and the depth are edited in the bar; the row only tells them.
 */
export function rowSummary(
  item: CamItem,
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
): string {
  const info = depthInfo(item, colors, settings);
  const kind = t(`cam.kinds.${item.kind}`);
  return info === null ? kind : t('cam.row.summary', { kind, mm: depthText(info.value) });
}
