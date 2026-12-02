import { type AnySketch } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { measureRows, measures } from '../src/lib/camMeasures';

/**
 * `measureRows` lays the measures of a shape out as the rows of the properties window: most are a row of their own, and
 * the width and height, the length and width of a slot, the two radii of an ellipse share one row. A pair is a layout only –
 * every measure is in the rows once, in the order `measures` gives it, with its own label.
 */

const SKETCHES: Record<string, AnySketch> = {
  rect: { type: 'rect', w: 100, h: 60, r: 0 },
  rounded: { type: 'rect', w: 100, h: 60, r: 5, radii: [1, 2, 3, 4] },
  circle: { type: 'circle', d: 20 },
  slot: { type: 'slot', l: 40, w: 8 },
  grid: { type: 'grid', d: 4, nx: 3, ny: 2, px: 10, py: 10 },
  ellipse: { type: 'ellipse', rx: 20, ry: 10 },
  star: { type: 'star', points: 5, outer: 20, inner: 8 },
  gear: { type: 'gear', teeth: 12, outer: 20, root: 16 },
  spiral: { type: 'spiral', turns: 4, start: 2, end: 20 },
  text: { type: 'text', text: 'A', height: 10, spacing: 0, lineSpacing: 1.6, align: 'left' },
};

describe('the measures as rows', () => {
  for (const [name, sketch] of Object.entries(SKETCHES)) {
    it(`${name}: every measure is in the rows once, in the order of the measures`, () => {
      const flat = measureRows(sketch).flatMap((row) =>
        row.kind === 'one' ? [row.measure] : row.measures,
      );
      expect(flat).toEqual(measures(sketch));
    });
  }

  it('pairs the width and the height of a rectangle and leaves the radius a row of its own', () => {
    const rows = measureRows(SKETCHES.rect!);
    expect(rows.map((r) => r.kind)).toEqual(['pair', 'one']);
    const pair = rows[0]!;
    expect(pair.kind === 'pair' && pair.measures.map((m) => m.field)).toEqual(['w', 'h']);
    expect(pair.kind === 'pair' && pair.captions).toEqual([
      'camChrome.bar.sizeShort.w',
      'camChrome.bar.sizeShort.h',
    ]);
    expect(pair.kind === 'pair' && pair.word).toBe('camChrome.props.size');
    // a radius that is shown as "verschieden" keeps its row and its placeholder
    const mixed = measureRows(SKETCHES.rounded!)[1]!;
    expect(mixed.kind === 'one' && mixed.measure.value).toBeUndefined();
  });

  it('pairs the two measures of a slot, the two radii of an ellipse, a star, a gear and a spiral – and no other shape', () => {
    const slot = measureRows(SKETCHES.slot!);
    expect(slot.map((r) => r.kind)).toEqual(['pair']);
    expect(slot[0]!.kind === 'pair' && slot[0]!.captions).toEqual([
      'camChrome.bar.sizeShort.l',
      'camChrome.bar.sizeShort.w',
    ]);
    const ellipse = measureRows(SKETCHES.ellipse!);
    expect(ellipse.map((r) => r.kind)).toEqual(['pair']);
    expect(ellipse[0]!.kind === 'pair' && ellipse[0]!.word).toBe('camChrome.props.radii');
    // a star and a gear keep their count of points or teeth on a row of its own, then the two radii; a spiral its turns
    for (const [name, fields] of [
      ['star', ['outer', 'inner']],
      ['gear', ['outer', 'root']],
      ['spiral', ['start', 'end']],
    ] as const) {
      const rows = measureRows(SKETCHES[name]!);
      expect(
        rows.map((r) => r.kind),
        name,
      ).toEqual(['one', 'pair']);
      const pair = rows[1]!;
      expect(pair.kind === 'pair' && pair.measures.map((m) => m.field), name).toEqual([...fields]);
      expect(pair.kind === 'pair' && pair.word, name).toBe('camChrome.props.radii');
    }
    for (const alone of ['circle', 'grid']) {
      expect(
        measureRows(SKETCHES[alone]!).every((r) => r.kind === 'one'),
        alone,
      ).toBe(true);
    }
    // a text has none here: its height is in its own block
    expect(measureRows(SKETCHES.text!)).toEqual([]);
  });
});
