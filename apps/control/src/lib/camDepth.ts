import type { OperationKind } from '@lowrider/cam';
import { t, type MessageKey } from '../i18n';
import {
  colorOf,
  effective,
  type ColorId,
  type ColorTable,
  type EffectiveItem,
  type EffectiveSettings,
  type Source,
} from './camGroups';

/**
 * How deep a part is cut, and what the operator is told about it. One stored value – `CamItem.depth` – defines it;
 * what the part is cut to where it has none is its colour's or the drawing's (`effective`, the one function that
 * says so), and this file only puts that into words: which word names the depth for the kind of cut, where the
 * number in force comes from, what an own value overrides and whether there is an own value to take away. Pure: the
 * item, the colour table and the drawing's settings go in – nothing is invented here that `effective` does not say.
 */

/** The three words for a depth: how deep a part is cut (outside, inside, pocket), drilled, or engraved along a line */
export type DepthWord = 'mill' | 'drill' | 'engrave';

/** The word that names the depth of a cut of this kind – none for a part that is not cut at all */
export function depthWord(kind: OperationKind): DepthWord | null {
  switch (kind) {
    case 'none':
      return null;
    case 'drill':
      return 'drill';
    case 'on':
      return 'engrave';
    default:
      return 'mill';
  }
}

/** The visible caption of the field, by word ("Frästiefe", "Bohrtiefe", "Gravurtiefe") */
export const DEPTH_CAPTION = {
  mill: 'cam.depthWord.mill',
  drill: 'cam.depthWord.drill',
  engrave: 'cam.depthWord.engrave',
} as const satisfies Record<DepthWord, MessageKey>;

/** The name of the field of part n – it holds the visible caption: "Frästiefe Kontur 3 (mm)" */
export const DEPTH_NAME = {
  mill: 'cam.depthOf',
  drill: 'cam.depthDrillOf',
  engrave: 'cam.depthEngraveOf',
} as const satisfies Record<DepthWord, MessageKey>;

/** What is known of the depth of a part that is cut */
export interface DepthInfo {
  word: DepthWord;
  /** The depth the part is cut to, mm: its own, its colour's or the drawing's */
  value: number;
  /** What it would be cut to without a value of its own – the colour's or the drawing's – mm: what a reset gives */
  inherited: number;
  /** Where `value` comes from */
  source: Source;
  /** Where `inherited` comes from: the colour that sets it, or the drawing */
  base: 'color' | 'drawing';
  /** The colour (its letter) that sets a value for this part, if it has one – `base` says whether it is the one in force */
  color: ColorId | undefined;
  /** Whether the part has a depth of its own – the one thing a reset takes away */
  own: boolean;
}

/**
 * The depth of a part, read from `effective`. `null` for a part that is not cut ("Nicht fräsen" has no depth). The
 * value an own depth overrides is the one `effective` gives for the same part without it (so a colour's value is
 * named as the colour's, never as the drawing's).
 */
export function depthInfo(
  item: EffectiveItem,
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
): DepthInfo | null {
  const word = depthWord(item.kind);
  if (word === null) return null;
  const eff = effective(item, colors, settings);
  const { depth: _own, ...rest } = item;
  const base = effective(rest, colors, settings).from.depth === 'color' ? 'color' : 'drawing';
  return {
    word,
    value: eff.depth,
    inherited: eff.inherited,
    source: eff.from.depth,
    base,
    color: base === 'color' ? colorOf(item) : undefined,
    own: item.depth !== undefined,
  };
}

/** A depth as it is told: at most two decimals with a comma – the way the field itself writes its number */
export const depthText = (mm: number): string => String(Number(mm.toFixed(2))).replace('.', ',');

/** Which sentence tells where the depth comes from */
export type DepthSourceKey = 'drawing' | 'color' | 'ownDrawing' | 'ownColor';

export function depthSourceKey(info: DepthInfo): DepthSourceKey {
  if (info.source === 'part') return info.base === 'color' ? 'ownColor' : 'ownDrawing';
  return info.source === 'color' ? 'color' : 'drawing';
}

/** The letter of the colour that sets a value for the part, as it is written – none where no colour does */
const letterOf = (info: DepthInfo): string =>
  info.color === undefined ? '' : info.color.toUpperCase();

/**
 * The line under the field, in words: "Wie die Zeichnung: 6 mm", "Wie Farbe A: 8 mm", and for a value of its own what
 * it overrides – "Eigener Wert · die Zeichnung hat 6 mm" / "Eigener Wert · Farbe A hat 8 mm".
 */
export function depthSourceText(info: DepthInfo): string {
  const key = depthSourceKey(info);
  return t(`cam.depthSource.${key}` as 'cam.depthSource.drawing', {
    mm: depthText(key === 'ownDrawing' || key === 'ownColor' ? info.inherited : info.value),
    letter: letterOf(info),
  });
}

/**
 * Why the reset has nothing to do, in words – `null` where it has (the part has a depth of its own). The reset is
 * always there and closed with this reason, so no row changes its height with the state of its depth.
 */
export function depthResetReason(info: DepthInfo): string | null {
  if (info.own) return null;
  return info.source === 'color'
    ? t('cam.depthResetNot.color', { letter: letterOf(info) })
    : t('cam.depthResetNot.drawing');
}
