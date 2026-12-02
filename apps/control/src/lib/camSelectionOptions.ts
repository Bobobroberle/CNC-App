import type { Relief, Side } from '@lowrider/cam';
import type { Tool } from '@lowrider/workshop';
import { t } from '../i18n';
import { toolOf, type BarTool } from './camBarFields';
import {
  colorOf,
  effective,
  type ColorId,
  type ColorTable,
  type EffectiveSettings,
} from './camGroups';
import type { CamItem } from './camItems';
import {
  hasCorners,
  hasDirection,
  oneGroup,
  PER_PART_MAX,
  through,
  type DIRECTIONS,
} from './camOptions';

/**
 * The card "Auswahl" (`components/cam/SelectionOptions.tsx`): what several parts selected together – one group of many
 * contours, a raster, several groups, "everything" – can be set at once beside kind and depth: their side, their holding
 * tabs, their way round, the relief of their corners and their cutter. One control each, one action, one step of undo
 * (`useCam.setItems`). Pure: the parts, the tool list, the colour table and the settings go in.
 *
 * A control applies only to the parts it means something for – the way round of an engraving is not touched, a relief only
 * where there are corners, tabs only where a cut goes through the material – and says so ("gilt für n von m Teilen"); it
 * shows the value they have in common, or is "verschieden" where they differ. The values compared are the ones the block of a
 * single part shows (the part's own, `climb` unset being "wie der Job"), never the value in force: the control writes what a
 * part owns.
 */

/** A choice of the way round: the job's own, climb, conventional */
export type Direction = (typeof DIRECTIONS)[number];

/** One control of the card: the parts it writes to, and what they have in common */
export interface ControlOf<T> {
  /** The parts the control applies to – the ones a choice is written to (`setItems(ids, …)`) */
  ids: number[];
  /** How many parts are selected in all – the "m" of "gilt für n von m Teilen" */
  of: number;
  /** What they all have; null where they differ */
  value: T | null;
  mixed: boolean;
}

/** The controls the card may show; null: no selected part has it, so the card has no row for it */
export interface SelectionControls {
  side: ControlOf<Side> | null;
  tabs: ControlOf<boolean> | null;
  direction: ControlOf<Direction> | null;
  relief: ControlOf<Relief | 'none'> | null;
}

/** The value `pick` gives for all parts, or null where it differs (an empty set has none: null too) */
export function commonValue<T>(parts: readonly CamItem[], pick: (item: CamItem) => T): T | null {
  if (parts.length === 0) return null;
  const first = pick(parts[0]!);
  return parts.every((i) => pick(i) === first) ? first : null;
}

/** A control for the parts it applies to, of `of` selected; null where it applies to none */
function control<T>(
  applies: readonly CamItem[],
  of: number,
  pick: (item: CamItem) => T,
): ControlOf<T> | null {
  if (applies.length === 0) return null;
  const value = commonValue(applies, pick);
  return { ids: applies.map((i) => i.id), of, value, mixed: value === null };
}

/**
 * The switches and choices of the card for these parts (the parts of a selection, no registration holes). `twoSided` is the
 * drawing's two-sided state: only then has a part that is cut a side to choose.
 *
 * Where each applies is what the block of a single part shows it for (`PartOptions`): the side – a part that is cut, in a
 * two-sided drawing –, the tabs – a cut through the material (`through`, hidden parts too) –, the way round and the relief
 * (`hasDirection`, `hasCorners`: a closed contour that is cut around or cleared; corners the cutter cannot reach).
 */
export function selectionControls(parts: readonly CamItem[], twoSided: boolean): SelectionControls {
  const of = parts.length;
  return {
    side: control(twoSided ? parts.filter((i) => i.kind !== 'none') : [], of, (i) => i.side),
    tabs: control(
      parts.filter((i) => through(i.kind)),
      of,
      (i) => i.tabs,
    ),
    direction: control(
      parts.filter(hasDirection),
      of,
      (i): Direction => (i.climb === undefined ? 'job' : i.climb ? 'climb' : 'conventional'),
    ),
    relief: control(parts.filter(hasCorners), of, (i) => i.relief ?? 'none'),
  };
}

/**
 * The parts the cutter select of the card writes to: the parts that are cut – and, as the field of a single part has it, only
 * where the tool list has a choice (more than one tool that is no probe) or the part already names a cutter, so a list with
 * one cutter has no field for a part that asks for none.
 */
export function toolParts(parts: readonly CamItem[], tools: readonly Tool[]): CamItem[] {
  const choosable = tools.filter((x) => x.probe !== true).length;
  return parts.filter((i) => i.kind !== 'none' && (choosable > 1 || i.toolId !== undefined));
}

/** The cutter control of the card: what the bar's select knows (`toolOf`: its options, the choice they have in common) – null where no part has one */
export interface ToolControl {
  ids: number[];
  of: number;
  tool: Extract<BarTool, { mode: 'edit' }>;
}

export function toolControl(
  parts: readonly CamItem[],
  tools: readonly Tool[],
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
): ToolControl | null {
  const mine = toolParts(parts, tools);
  if (mine.length === 0) return null;
  const tool = toolOf(mine, tools, colors, settings);
  // (parts that are cut: `toolOf` is never closed for them)
  return tool.mode === 'edit' ? { ids: tool.ids, of: parts.length, tool } : null;
}

/**
 * Where the parts' way round "wie der Job" comes from, when it comes from one colour for all of them: the choice then says
 * "Wie Farbe A (Gleichlauf)" as the select of a single part does. Null: it is the job's (or the colours differ).
 */
export function likeDirection(
  parts: readonly CamItem[],
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
): { letter: ColorId; climb: boolean } | null {
  const seen = parts.map((i) => ({ color: colorOf(i), eff: effective(i, colors, settings) }));
  const first = seen[0];
  if (!first || first.color === undefined || first.eff.from.climb !== 'color') return null;
  return seen.every(
    (s) =>
      s.color === first.color && s.eff.from.climb === 'color' && s.eff.climb === first.eff.climb,
  )
    ? { letter: first.color, climb: first.eff.climb }
    : null;
}

/**
 * The words that head the card, as the window's own head counts what is selected (`CamArrange`): a group is one – and says how
 * many contours it is –, several things count as they are ("12 Teile"), and where groups hold several contours both numbers.
 */
export function selectionWords(parts: readonly CamItem[]): string {
  const groups = new Set(parts.map((i) => i.group)).size;
  if (groups === 1) return t('cam.arrange.groupOf', { m: parts.length });
  return parts.length > groups
    ? t('cam.arrange.partsOf', { n: groups, m: parts.length })
    : t('cam.arrange.parts', { n: groups });
}

/**
 * How the card offers the contours one by one. `fold`: one group of 2…`PER_PART_MAX` contours – the fold "Konturen einzeln"
 * holds one block each (their own tabs panel, their own way round …). `apart`: more contours than that, or several groups –
 * a sentence says the way (Gruppierung aufheben); a wall of blocks is no way. (One part has no card: its own block.)
 */
export function singlyMode(parts: readonly CamItem[]): 'fold' | 'apart' {
  return oneGroup(parts) && parts.length <= PER_PART_MAX ? 'fold' : 'apart';
}
