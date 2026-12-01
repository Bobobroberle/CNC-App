import type { MessageKey } from '../i18n';
import { colorsInUse, type ColorId } from './camGroups';
import type { CamItem } from './camItems';
import { formatPlain } from './format';

/**
 * What the legend of the table says (`components/StageLegend.tsx` draws it; pure, so a table of states holds it).
 *
 * The legend names the lines of the picture that need a word. In the drawing workspace that is the drawn line, the
 * selection and – only where they are on the picture – the hidden parts, the back of a two-sided part, the colour
 * groups and the line of the finished contour (the part as the cutter leaves it: only where that differs from the
 * drawn line, so only where the picture has such a line); with a program it also names the colours of the toolpath –
 * `gefahren` and `aktuell` there only while a job's progress is on the picture, since in the drawing workspace nothing
 * else paints them. Every other place keeps the legend it always had: the five toolpath entries with a program, and the grid.
 */

/** How the swatch is drawn: the pattern of the line it stands for on the picture */
export type LegendLine = 'solid' | 'dash' | 'dotted' | 'phantom';

/** The colour of a swatch, by the token it reads: `--stage-<name>` – or a colour group's (`--stage-group-<letter>`) */
export type LegendColor =
  | ColorId
  | 'text'
  | 'select'
  | 'muted'
  | 'rapid'
  | 'air'
  | 'cut'
  | 'done'
  | 'current';

export type LegendId =
  | 'drawn'
  | 'selected'
  | 'hidden'
  | 'back'
  | 'groups'
  | 'result'
  | 'rapid'
  | 'air'
  | 'cut'
  | 'done'
  | 'current';

/**
 * The line of the finished contour, as far as the picture has it: no stretch is shown, the stretches are those of one
 * cutter's radius, or of the radius of each part's own cutter (parts cut with different cutters). Handed in – the legend
 * does not work it out; `legendResultOf` says it of the lines that are on the picture.
 */
export type LegendResult = { kind: 'none' } | { kind: 'one'; diameter: number } | { kind: 'many' };

export const NO_RESULT: LegendResult = { kind: 'none' };

/**
 * What the legend says of the lines that are on the picture (the stretches of the finished contour, each with the diameter of
 * the cutter it was made for): nothing where there is none, one cutter, or several. The count is of the lines shown, not of
 * the cuts the plan has – a part whose cut leaves no stretch (a plain rectangle outside) has no line and no word.
 */
export function legendResultOf(lines: readonly { diameter: number }[]): LegendResult {
  const diameters = new Set(lines.map((l) => l.diameter));
  if (diameters.size === 0) return NO_RESULT;
  return diameters.size === 1 ? { kind: 'one', diameter: [...diameters][0]! } : { kind: 'many' };
}

export interface LegendState {
  /** The drawing workspace is open and its table shows (`place === 'cam'`, a drawing, seen from above) */
  cam: boolean;
  /** A program lies on the table: its colours are named */
  program: boolean;
  /**
   * How far a job has come is on the picture (moves done, the move now): `gefahren` and `aktuell` are named in the drawing
   * workspace only then – with a program that nobody runs they colour nothing there. Every other place names all five.
   */
  progress: boolean;
  /**
   * A drawn line is on the picture: the drawing has a part in sight (a registration hole is one). It is a fact of the
   * drawing, never of the selection: a tap changes no legend, so what a double tap fits is the same before and after its
   * first tap.
   */
  drawn: boolean;
  /** A part is hidden */
  hidden: boolean;
  /** A part that is cut is cut from the back of a two-sided part */
  back: boolean;
  /**
   * The colour group every part that is cut from the back has, if they all have the same one: the picture draws their
   * dashed back line in it (a part without a colour in the text colour), so the swatch of the back is that colour. Null where
   * a back part has no colour or they differ – a line in the text colour is on the picture then.
   */
  backColor: ColorId | null;
  /** The colour groups some part that is cut carries, in the order of the groups */
  groups: readonly ColorId[];
  result: LegendResult;
}

export type LegendEntry =
  | {
      id: 'groups';
      key: MessageKey;
      /** One swatch and the letter of each: the letter is the carrier of the colour */
      groups: readonly ColorId[];
    }
  | {
      id: Exclude<LegendId, 'groups'>;
      key: MessageKey;
      params?: Record<string, string | number>;
      line: LegendLine;
      color: LegendColor;
      /** The picture draws this line thin (1 – 1.5 px): its swatch is 2 px, not 3 */
      thin?: true;
    };

/** Nothing of a drawing is on the picture: the state of every place but the drawing workspace */
export const NO_DRAWING: Omit<LegendState, 'program' | 'progress'> = {
  cam: false,
  drawn: false,
  hidden: false,
  back: false,
  backColor: null,
  groups: [],
  result: NO_RESULT,
};

/**
 * The state of the legend from the drawing's parts. The parts are read as the picture draws them (`render/shapes.ts`
 * `shapesOf`): a hidden part is drawn apart and never in a colour, the back and the colours are those of the parts
 * that are cut. Where the drawing workspace is not open nothing of the drawing is in it, whatever the store holds.
 */
export function legendStateOf(input: {
  cam: boolean;
  program: boolean;
  progress?: boolean;
  items: readonly Pick<CamItem, 'hidden' | 'side' | 'color' | 'registration'>[] | null;
  result?: LegendResult;
}): LegendState {
  const { cam, program, items } = input;
  const progress = input.progress ?? false;
  if (!cam || !items) return { ...NO_DRAWING, program, progress };
  let hidden = false;
  const backs: Pick<CamItem, 'color'>[] = [];
  const cut: Pick<CamItem, 'color' | 'registration'>[] = [];
  for (const item of items) {
    if (item.hidden === true) hidden = true;
    else {
      cut.push(item);
      if (item.side === 'back') backs.push(item);
    }
  }
  const first = backs[0]?.color;
  const backColor = first !== undefined && backs.every((i) => i.color === first) ? first : null;
  return {
    cam,
    program,
    progress,
    drawn: cut.length > 0,
    hidden,
    back: backs.length > 0,
    backColor,
    groups: colorsInUse(cut),
    result: input.result ?? NO_RESULT,
  };
}

/**
 * The room the view's fit keeps at the top of the picture for the legend, in px (`fitViewport`'s `top`): the box starts 8 px
 * below the top and a row is 21 px (14 px text), so two rows end 60 px down. It is the room of every place, and of the
 * drawing workspace for as long as its box is two rows – with the widest the grid's line can say, which `TableView` measures
 * it with. Measured (the fitted room after "Einpassen" with a tall part, headless Chromium): at 1280 px 64 in every state
 * (the fullest – a gear, four colour groups, a hidden part, the back of a two-sided part – is two rows); at 1138 px 64 up to
 * two colour groups, 88 from four on (two rows with "Raster 10 mm", the second only 9 px short of full: the room is
 * for the wider label) and with the back as well (three rows).
 */
export const LEGEND_ROOM = 64;

/**
 * The room for a legend whose box ends `bottom` px below the top of the picture: `LEGEND_ROOM` where it lies within it (one or
 * two rows – the same 64 px as ever, so nothing that was fitted before is fitted differently), else the box and 4 px, in steps
 * of 4 (three rows: 88). A function of the box and nothing else, so the fit and the double tap that compares with it ask
 * the same question.
 */
export function legendRoomFor(bottom: number): number {
  return bottom <= LEGEND_ROOM - 2 ? LEGEND_ROOM : Math.ceil((bottom + 4) / 4) * 4;
}

/** The five colours of the toolpath, named where a program lies on the table: the legend of old */
const TOOLPATH: readonly LegendEntry[] = [
  { id: 'rapid', key: 'job.legendRapid', line: 'dash', color: 'rapid' },
  { id: 'air', key: 'job.legendAir', line: 'solid', color: 'air' },
  { id: 'cut', key: 'job.legendCut', line: 'solid', color: 'cut' },
  { id: 'done', key: 'job.legendDone', line: 'solid', color: 'done' },
  { id: 'current', key: 'job.legendCurrent', line: 'solid', color: 'current' },
];

/** What the legend lists, in the order it lists it (the grid's size, which the table writes itself, comes last) */
export function legendEntries(state: LegendState): LegendEntry[] {
  const out: LegendEntry[] = [];
  if (state.cam) {
    if (state.drawn) {
      out.push(
        { id: 'drawn', key: 'stage.legendDrawn', line: 'solid', color: 'text', thin: true },
        { id: 'selected', key: 'stage.legendSelected', line: 'solid', color: 'select' },
      );
    }
    if (state.hidden) {
      out.push({ id: 'hidden', key: 'stage.legendHidden', line: 'dotted', color: 'muted' });
    }
    if (state.back) {
      out.push({
        id: 'back',
        key: 'stage.legendBack',
        line: 'dash',
        color: state.backColor ?? 'text',
      });
    }
    if (state.groups.length > 0) {
      out.push({ id: 'groups', key: 'stage.legendGroups', groups: state.groups });
    }
    const { result } = state;
    if (result.kind !== 'none') {
      out.push({
        id: 'result',
        key: result.kind === 'one' ? 'stage.legendResult' : 'stage.legendResultMany',
        params: result.kind === 'one' ? { d: formatPlain(result.diameter, 3) } : undefined,
        line: 'phantom',
        color: 'text',
        thin: true,
      });
    }
  }
  if (state.program) {
    // (the drawing workspace paints how far a job has come only while one has: `gefahren` and `aktuell` colour nothing there otherwise)
    out.push(...(state.cam && !state.progress ? TOOLPATH.slice(0, 3) : TOOLPATH));
  }
  return out;
}

/** Two states that give the same legend (the groups by their letters, the result by its numbers) */
export function legendKey(state: LegendState): string {
  const { result } = state;
  return [
    state.cam ? 1 : 0,
    state.program ? 1 : 0,
    state.progress ? 1 : 0,
    state.drawn ? 1 : 0,
    state.hidden ? 1 : 0,
    state.back ? 1 : 0,
    state.backColor ?? '',
    state.groups.join(''),
    result.kind === 'one' ? `one:${result.diameter}` : result.kind,
  ].join('|');
}
