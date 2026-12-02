import type { AnySketch } from '@lowrider/cam';
import type { Tool } from '@lowrider/workshop';
import { t } from '../i18n';
import { frameSize, selectionFrame } from './camEdit';
import {
  colorOf,
  effective,
  type ColorId,
  type ColorTable,
  type EffectiveSettings,
} from './camGroups';
import { isSelected, partsOf, type CamItem, type Selection } from './camItems';
import { drawn, measures, withMeasure } from './camMeasures';
import { fitsKind } from './camTools';

/**
 * What the extended bar of the selection adds to kind and depth (Layout M, Stage 3.2: `components/CamBar.tsx`): the size
 * of what is selected – one or two number fields – and the cutter. This file says what each shows and what a number
 * typed into it means; the component only draws it. Pure: the items, the selection, the colour table, the settings and the
 * tool list go in.
 */

/** The words that name a size field – the measure it is (`measures()` of the sketch) or, for a box, "w" and "h" */
export type SizeWord = 'w' | 'h' | 'd' | 'l' | 'rx' | 'ry';

/**
 * Which measures of a drawn shape are its width and height in the bar, in the order of the fields: a rectangle's two sides,
 * a circle's diameter (one field), a slot's length and width, an ellipse's two radii. Every other sketch – a text, a star, a
 * gear, a spiral, a grid of holes – has none that is a width or a height (counts and radii of their own): it is sized by its
 * box, like a part of an imported file.
 */
const SHAPE_SIZE = {
  rect: ['w', 'h'],
  circle: ['d'],
  slot: ['l', 'w'],
  ellipse: ['rx', 'ry'],
} as const satisfies Partial<Record<AnySketch['type'], readonly SizeWord[]>>;

/** How a number typed into a size field is written to the drawing */
export type SizeWrite =
  /** The measure `field` of this one part's own sketch: `setSketch(id, withMeasure(sketch, field, v), field)` */
  | { via: 'sketch'; id: number; sketch: AnySketch; field: string }
  /**
   * The size of the whole selection, evenly (`useCam.scale(k)`): the number typed over the one that stands now – the size
   * of the selection's frame – is the factor. Width and height are one scale: typing either moves the other with it.
   */
  | { via: 'scale'; current: number };

export interface SizeField {
  word: SizeWord;
  /** The number the field shows, mm; undefined where there is no one number ("verschieden") */
  value: number | undefined;
  /** The smallest number the field takes */
  min: number;
  write: SizeWrite;
}

export type BarSize =
  /** Nothing the bar could size: nothing selected, or only registration holes */
  | null
  /** One or two fields to type into. `key` starts them anew with every other thing that is selected */
  | { mode: 'edit'; key: string; fields: SizeField[]; evenly: boolean }
  /**
   * Parts and registration holes are selected together: `scale` refuses a selection with a hole in it – the two holes
   * stay where they are in line – so the fields stand closed, with the reason, instead of taking numbers they do nothing
   * with. (The card of the selection shows live fields there that do nothing; that is the older behaviour.)
   */
  | { mode: 'closed'; key: string; fields: SizeField[]; evenly: boolean; reason: 'holes' };

/**
 * The size of what is selected. One part with a rectangle, circle, slot or ellipse is sized by that shape's own measures
 * (what the card of the selection shows as its first fields); everything else – a text, a star, a gear, a spiral, a part of
 * an imported file, a group, several parts – by the box of the selection, through `useCam.scale` as the card's width and
 * height fields do, with the same key (`i<id>` for one part, `g<selection>` else) so that what was typed stays in a field
 * while it is typed and starts anew with the next thing selected.
 */
export function sizeOf(items: readonly CamItem[], selected: Selection): BarSize {
  const chosen = items.filter((i) => isSelected(i, selected));
  if (chosen.length === 0 || chosen.every((i) => i.registration !== undefined)) return null;
  const one = chosen.length === 1 ? chosen[0]! : null;
  const key = one ? `i${one.id}` : `g${String(selected)}`;
  const sketch = one?.sketch;
  if (one && sketch && sketch.type in SHAPE_SIZE) {
    const shown = measures(drawn(sketch));
    const words: readonly SizeWord[] = SHAPE_SIZE[sketch.type as keyof typeof SHAPE_SIZE];
    const fields: SizeField[] = words.map((word) => {
      const m = shown.find((x) => x.field === word)!;
      return {
        word,
        value: m.value,
        min: m.min ?? 0.01,
        write: { via: 'sketch', id: one.id, sketch, field: m.field },
      };
    });
    return { mode: 'edit', key, fields, evenly: false };
  }
  const frame = selectionFrame(chosen);
  if (!frame) return null;
  const size = frameSize(frame);
  const field = (word: 'w' | 'h'): SizeField => {
    const value = size[word];
    return {
      word,
      // (a size that is no number – there is none for a drawing that can be made – is "verschieden"; a part of no width
      // has the number 0, which no factor turns into a size: `sizeChange` takes nothing for it)
      value: Number.isFinite(value) ? value : undefined,
      min: 0.01,
      write: { via: 'scale', current: value },
    };
  };
  const fields = [field('w'), field('h')];
  return chosen.some((i) => i.registration !== undefined)
    ? { mode: 'closed', key, fields, evenly: true, reason: 'holes' }
    : { mode: 'edit', key, fields, evenly: true };
}

/** What a number typed into a size field does to the drawing – or null where it does nothing */
export type SizeChange =
  | { via: 'sketch'; id: number; sketch: AnySketch; field: string }
  | { via: 'scale'; k: number };

/**
 * A typed number as the change it asks for. A measure of a sketch: the sketch with that measure (`withMeasure`), which
 * `setSketch` then holds to what the shape can be. The size of a selection: the factor over the size that stands now;
 * nothing for a size that is not there (a box with no width) or a number that is no size.
 */
export function sizeChange(field: SizeField, typed: number | undefined): SizeChange | null {
  if (typed === undefined || !Number.isFinite(typed)) return null;
  const { write } = field;
  if (write.via === 'sketch') {
    return {
      via: 'sketch',
      id: write.id,
      sketch: withMeasure(write.sketch, write.field, typed),
      field: write.field,
    };
  }
  if (!(write.current > 0) || !(typed > 0)) return null;
  return { via: 'scale', k: typed / write.current };
}

// ---------------------------------------------------------------------------------------------------------------------
// The cutter
// ---------------------------------------------------------------------------------------------------------------------

/** One cutter of the select: a tool of the list (no probe) and whether the cut of every selected part can be made with it */
export interface ToolOption {
  tool: Tool;
  /** `fitsKind` for every part that is cut; false: listed closed, with its reason – unless it is what all of them ask for */
  enabled: boolean;
  fits: boolean;
}

/** What a part cut with no cutter of its own is cut with – the thing the empty choice says */
export type ToolLike =
  /** every selected part inherits the same cutter, from the same place */
  | {
      same: true;
      from: 'drawing' | 'color';
      /** The colour the cutter comes from, where it comes from one */
      letter: ColorId | null;
      toolId: string;
      tool: Tool | undefined;
    }
  /** they inherit different ones (a colour on one part): said without a name */
  | { same: false };

export type BarTool =
  /** Every selected part is "Nicht fräsen": there is no cutter – the select is closed with the reason */
  | { mode: 'closed'; reason: string }
  | {
      mode: 'edit';
      /** The parts that are cut – the ones a choice is written to (a part that is not cut has no cutter) */
      ids: number[];
      /** `''`: none of them names a cutter; a tool id: all of them name it; `'mixed'`: they differ */
      value: string;
      /** The cutter all parts ask for where it is no longer in the tool list: it stays in the select, so it is never mis-said */
      gone: string | null;
      like: ToolLike;
      options: ToolOption[];
    };

/**
 * The cutter of the parts selected, as the field in a part's row had it – one part's own cutter – and for a set. The same
 * decisions: every tool of the list that is no probe, a V-bit, ball cutter or drill only where the cut can be made with it
 * (the others stay listed, closed, with their reason – unless it is the one the parts have), the empty choice "like the
 * drawing" (or the colour's), a cutter that is gone stays named. For a set: only the parts that are cut count (a part that
 * is "Nicht fräsen" has none and is left out), a tool is open only where it fits every one of them.
 */
export function toolOf(
  parts: readonly CamItem[],
  tools: readonly Tool[],
  colors: ColorTable | undefined,
  settings: EffectiveSettings,
): BarTool {
  const cut = parts.filter((i) => i.kind !== 'none');
  if (cut.length === 0) {
    return {
      mode: 'closed',
      reason: t(parts.length > 1 ? 'camChrome.bar.toolNoneMany' : 'camChrome.bar.toolNone'),
    };
  }
  const asked = new Set(cut.map((i) => i.toolId));
  const value = asked.size === 1 ? ([...asked][0] ?? '') : 'mixed';
  const choosable = tools.filter((x) => x.probe !== true);
  const gone =
    value !== '' && value !== 'mixed' && !choosable.some((x) => x.id === value) ? value : null;
  // What the EMPTY choice gives – the thing `like` names – is what a part is cut with once its own cutter is taken away: its
  // colour's, else the drawing's. So it is read from the part WITHOUT its own `toolId` (not from `effective(i)`, which is part >
  // colour > drawing: once every part names a cutter that would name the parts' own one, "Wie die Zeichnung (T3 …)", and the
  // first option would apply another cutter than the one it says – the review's finding eyes:F1). `value`, `gone` and
  // `options` stay on what the parts own.
  const effs = cut.map((i) => ({
    eff: effective({ ...i, toolId: undefined }, colors, settings),
    color: colorOf(i),
  }));
  const first = effs[0]!;
  // (the same cutter from the same place; where it is a colour's it is the same colour too – "Wie Farbe A" is false for a part of B
  // – while two parts of other colours that both inherit the drawing's inherit the same thing)
  const alike = effs.every(
    (e) =>
      e.eff.toolId === first.eff.toolId &&
      e.eff.from.toolId === first.eff.from.toolId &&
      (first.eff.from.toolId !== 'color' || e.color === first.color),
  );
  const fromColor = first.color !== undefined && first.eff.from.toolId === 'color';
  const like: ToolLike = alike
    ? {
        same: true,
        from: fromColor ? 'color' : 'drawing',
        letter: fromColor ? first.color! : null,
        toolId: first.eff.toolId,
        tool: tools.find((x) => x.id === first.eff.toolId),
      }
    : { same: false };
  return {
    mode: 'edit',
    ids: cut.map((i) => i.id),
    value,
    gone,
    like,
    options: choosable.map((tool) => {
      const fits = cut.every((i) => fitsKind(tool, i.kind));
      return { tool, fits, enabled: fits || tool.id === value };
    }),
  };
}

/** The parts the bar edits, from the whole drawing and the selection – the registration holes are none */
export const selectedParts = (items: readonly CamItem[], selected: Selection): CamItem[] =>
  partsOf(items.filter((i) => isSelected(i, selected)));
