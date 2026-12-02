import { SKETCH_LIMITS, tidySketch, type AnySketch } from '@lowrider/cam';
import { t, type MessageKey } from '../i18n';

/** The measures of a drawn thing as fields: which value, its label, and the smallest it takes. */
export type Measure = {
  field: string;
  label: MessageKey;
  value: number | undefined;
  min?: number;
  hint?: string;
};

const { radius, starPoints, gearTeeth, spiralTurns } = SKETCH_LIMITS;

/**
 * The sketch as the fields show it: the curved shapes and a rectangle with a radius for each corner as they are
 * drawn (what was typed beyond a range is shown as the range holds it, so a star never says 99 tips and draws
 * 32); the older types as they are stored, as they always were.
 */
export function drawn(s: AnySketch): AnySketch {
  return (s.type === 'rect' && !s.radii) ||
    s.type === 'circle' ||
    s.type === 'slot' ||
    s.type === 'grid' ||
    s.type === 'text'
    ? s
    : tidySketch(s);
}

export function measures(s: AnySketch): Measure[] {
  switch (s.type) {
    case 'rect':
      return [
        { field: 'w', label: 'cam.fields.w', value: s.w },
        { field: 'h', label: 'cam.fields.h', value: s.h },
        // With a radius for each corner that differ, this one says "alle gleich" by being empty: typing sets all four
        {
          field: 'r',
          label: 'cam.fields.r',
          value: s.radii ? undefined : s.r,
          min: 0,
          hint: s.radii ? t('cam.radii.mixed') : undefined,
        },
      ];
    case 'circle':
      return [{ field: 'd', label: 'cam.fields.d', value: s.d }];
    case 'slot':
      return [
        { field: 'l', label: 'cam.fields.l', value: s.l },
        { field: 'w', label: 'cam.fields.slotW', value: s.w },
      ];
    case 'grid':
      return [
        { field: 'd', label: 'cam.fields.d', value: s.d },
        { field: 'nx', label: 'cam.fields.nx', value: s.nx, min: 1 },
        { field: 'ny', label: 'cam.fields.ny', value: s.ny, min: 1 },
        { field: 'px', label: 'cam.fields.px', value: s.px },
        { field: 'py', label: 'cam.fields.py', value: s.py },
      ];
    case 'text':
      // (the height of a text is in its own block, "Schrift", with the words and the face)
      return [];
    case 'ellipse':
      return [
        { field: 'rx', label: 'cam.fields.rx', value: s.rx, min: radius.min },
        { field: 'ry', label: 'cam.fields.ry', value: s.ry, min: radius.min },
      ];
    case 'star':
      return [
        { field: 'points', label: 'cam.fields.points', value: s.points, min: starPoints.min },
        { field: 'outer', label: 'cam.fields.outer', value: s.outer, min: radius.min },
        { field: 'inner', label: 'cam.fields.inner', value: s.inner, min: radius.min },
      ];
    case 'gear':
      return [
        { field: 'teeth', label: 'cam.fields.teeth', value: s.teeth, min: gearTeeth.min },
        { field: 'outer', label: 'cam.fields.outer', value: s.outer, min: radius.min },
        { field: 'root', label: 'cam.fields.root', value: s.root, min: radius.min },
      ];
    case 'spiral':
      return [
        { field: 'turns', label: 'cam.fields.turns', value: s.turns, min: spiralTurns.min },
        { field: 'start', label: 'cam.fields.start', value: s.start, min: 0 },
        { field: 'end', label: 'cam.fields.end', value: s.end, min: 0 },
      ];
  }
}

/**
 * The sketch with one measure typed. A radius for all corners of a rectangle is the one radius: it takes the
 * four of the corners with it (`radii` would otherwise say what `r` is ignored for).
 */
export function withMeasure(sketch: AnySketch, field: string, v: number): AnySketch {
  if (sketch.type === 'rect' && field === 'r') {
    const { radii: _single, ...rest } = sketch;
    return { ...rest, r: v };
  }
  return { ...sketch, [field]: v } as AnySketch;
}

/**
 * The measures as the rows of the properties window have them (Layout M): most are a row of their own, and two that belong
 * together – the width and the height, the length and the width of a slot, the two radii of an ellipse, a star, a gear, a spiral – share one row, because
 * the window is short of height. A pair says its row's word and a short caption for each field (`camChrome.props`,
 * `camChrome.bar.sizeShort`); every field keeps its own whole label as its accessible name, so a pair is only a layout.
 */
export type MeasureRow =
  | { kind: 'one'; measure: Measure }
  | {
      kind: 'pair';
      /** The row's word */
      word: MessageKey;
      /** The caption of each field */
      captions: [MessageKey, MessageKey];
      measures: [Measure, Measure];
    };

/** What is paired, by the field names of the shape: the first field, the second, and what they are called together */
const PAIRS: Partial<
  Record<
    AnySketch['type'],
    { fields: [string, string]; word: MessageKey; captions: [MessageKey, MessageKey] }
  >
> = {
  rect: {
    fields: ['w', 'h'],
    word: 'camChrome.props.size',
    captions: ['camChrome.bar.sizeShort.w', 'camChrome.bar.sizeShort.h'],
  },
  slot: {
    fields: ['l', 'w'],
    word: 'camChrome.props.size',
    captions: ['camChrome.bar.sizeShort.l', 'camChrome.bar.sizeShort.w'],
  },
  ellipse: {
    fields: ['rx', 'ry'],
    word: 'camChrome.props.radii',
    captions: ['camChrome.bar.sizeShort.rx', 'camChrome.bar.sizeShort.ry'],
  },
  // the two radii that make a star, a toothed wheel and a spiral
  star: {
    fields: ['outer', 'inner'],
    word: 'camChrome.props.radii',
    captions: ['camChrome.props.capOuter', 'camChrome.props.capInner'],
  },
  gear: {
    fields: ['outer', 'root'],
    word: 'camChrome.props.radii',
    captions: ['camChrome.props.capOuter', 'camChrome.props.capRoot'],
  },
  spiral: {
    fields: ['start', 'end'],
    word: 'camChrome.props.radii',
    captions: ['camChrome.props.capStart', 'camChrome.props.capEnd'],
  },
};

export function measureRows(s: AnySketch): MeasureRow[] {
  const all = measures(s);
  const pair = PAIRS[s.type];
  if (!pair) return all.map((measure) => ({ kind: 'one', measure }));
  const first = all.find((m) => m.field === pair.fields[0]);
  const second = all.find((m) => m.field === pair.fields[1]);
  const rows: MeasureRow[] = [];
  for (const m of all) {
    if (m === first && first && second) {
      rows.push({
        kind: 'pair',
        word: pair.word,
        captions: pair.captions,
        measures: [first, second],
      });
    } else if (m !== second || !first) {
      rows.push({ kind: 'one', measure: m });
    }
  }
  return rows;
}
