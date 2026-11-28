import type { OperationKind } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import {
  DEPTH_NAME,
  depthInfo,
  depthResetReason,
  depthSourceKey,
  depthSourceText,
  depthText,
  depthWord,
} from '../src/lib/camDepth';
import { BAR_WORD_CAPTION } from '../src/lib/camBar';
import type { ColorTable, EffectiveItem } from '../src/lib/camGroups';

/** The drawing: 6 mm deep, 1 mm engraved (the numbers of the other tests of the colour groups) */
const drawing = {
  depth: 6,
  engraveDepth: 1,
  climb: true,
  toolId: 't3',
  tabs: { count: 4, width: 6, height: 2, avoidCorners: true },
};
/** Colour A sets a cut to 3 mm and an engraving to 0.5 mm; colour B sets nothing for a depth */
const table: ColorTable = { a: { depth: 3, engraveDepth: 0.5 }, b: { climb: false } };

const part = (own: Partial<EffectiveItem> = {}): EffectiveItem => ({ kind: 'outside', ...own });

describe('the word for the depth of a cut', () => {
  it('is the cut for the three that cut around or out, the drilling for a hole, the engraving for a line', () => {
    const word = (kind: OperationKind) => depthWord(kind);
    expect(['outside', 'inside', 'pocket'].map((k) => word(k as OperationKind))).toEqual([
      'mill',
      'mill',
      'mill',
    ]);
    expect(word('drill')).toBe('drill');
    expect(word('on')).toBe('engrave');
  });

  it('is none for a part that is not cut – it has no depth', () => {
    expect(depthWord('none')).toBeNull();
    expect(depthInfo(part({ kind: 'none', depth: 4 }), undefined, drawing)).toBeNull();
  });

  it('is said in German and English for each word: the caption, and the name of the field of part n that holds it', () => {
    for (const words of ['mill', 'drill', 'engrave'] as const) {
      for (const dict of [de, en] as const) {
        const get = (key: string) =>
          key
            .split('.')
            .reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], dict) as string;
        const caption = get(BAR_WORD_CAPTION[words]);
        const name = get(DEPTH_NAME[words]);
        expect(caption.length, words).toBeGreaterThan(0);
        expect(name, words).toContain('{n}');
        expect(name, words).toContain('(mm)');
      }
    }
    // the name of the field holds the visible caption (label in name) – in the order the operator reads it
    expect(de.cam.depthOf).toBe('Frästiefe Kontur {n} (mm)');
    expect(de.cam.depthDrillOf).toBe('Bohrtiefe Kontur {n} (mm)');
    expect(de.cam.depthEngraveOf).toBe('Gravurtiefe Kontur {n} (mm)');
    // (the three words of a part, and – for a set of parts, see `lib/camBar.ts` – cuts and drills together, an engraving beside
    // cuts, parts that are not cut: every one of them holds the word "tiefe" and is as long as the caption has room for)
    expect(de.cam.depthWord).toEqual({
      mill: 'Frästiefe',
      drill: 'Bohrtiefe',
      engrave: 'Gravurtiefe',
      cut: 'Fräs-/Bohrtiefe',
      mixed: 'Fräs-/Gravurtiefe',
      none: 'Tiefe',
    });
    for (const w of ['mill', 'drill', 'engrave'] as const) {
      expect(de.cam[DEPTH_NAME[w].replace('cam.', '') as 'depthOf']).toContain(de.cam.depthWord[w]);
    }
  });
});

describe('where the depth of a part comes from – read from `effective`, never invented', () => {
  it('is the drawing’s where neither the part nor a colour sets one: "Wie die Zeichnung: 6 mm", nothing to reset', () => {
    const info = depthInfo(part(), undefined, drawing)!;
    expect(info).toEqual({
      word: 'mill',
      value: 6,
      inherited: 6,
      source: 'drawing',
      base: 'drawing',
      color: undefined,
      own: false,
    });
    expect(depthSourceKey(info)).toBe('drawing');
    expect(depthSourceText(info)).toBe('Wie die Zeichnung: 6 mm');
    expect(depthResetReason(info)).toBe(
      'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
    );
  });

  it('is the colour’s where the part has none of its own: "Wie Farbe A: 3 mm" – a cut by its depth, an engraving by its engraving depth', () => {
    const cut = depthInfo(part({ color: 'a' }), table, drawing)!;
    expect(cut).toMatchObject({
      value: 3,
      inherited: 3,
      source: 'color',
      base: 'color',
      color: 'a',
    });
    expect(depthSourceText(cut)).toBe('Wie Farbe A: 3 mm');
    expect(depthResetReason(cut)).toBe(
      'Kein eigener Wert eingetragen – es gilt der Wert von Farbe A.',
    );
    const line = depthInfo(part({ kind: 'on', color: 'a' }), table, drawing)!;
    expect(line).toMatchObject({ word: 'engrave', value: 0.5, source: 'color', color: 'a' });
    expect(depthSourceText(line)).toBe('Wie Farbe A: 0,5 mm');
  });

  it('is the drawing’s for a part whose colour sets no depth – the colour is not named', () => {
    const info = depthInfo(part({ color: 'b' }), table, drawing)!;
    expect(info).toMatchObject({ value: 6, source: 'drawing', base: 'drawing', color: undefined });
    expect(depthSourceText(info)).toBe('Wie die Zeichnung: 6 mm');
  });

  it('says for an own value what it overrides: the drawing’s, or – with a colour that sets one – the colour’s', () => {
    const own = depthInfo(part({ depth: 4 }), table, drawing)!;
    expect(own).toMatchObject({
      value: 4,
      inherited: 6,
      source: 'part',
      base: 'drawing',
      own: true,
    });
    expect(depthSourceText(own)).toBe('Eigener Wert · die Zeichnung hat 6 mm');
    expect(depthResetReason(own)).toBeNull();
    const overColor = depthInfo(part({ depth: 4, color: 'a' }), table, drawing)!;
    expect(overColor).toMatchObject({
      value: 4,
      inherited: 3,
      base: 'color',
      color: 'a',
      own: true,
    });
    expect(depthSourceText(overColor)).toBe('Eigener Wert · Farbe A hat 3 mm');
    // a colour that sets no depth does not stand between the part and the drawing
    expect(depthSourceText(depthInfo(part({ depth: 4, color: 'b' }), table, drawing)!)).toBe(
      'Eigener Wert · die Zeichnung hat 6 mm',
    );
    // an own engraving depth overrides the engraving depth of the drawing, not the cut's
    const engraved = depthInfo(part({ kind: 'on', depth: 2 }), table, drawing)!;
    expect(engraved).toMatchObject({ value: 2, inherited: 1, base: 'drawing', own: true });
    expect(depthSourceText(engraved)).toBe('Eigener Wert · die Zeichnung hat 1 mm');
  });

  it('keeps an own depth when the kind changes – and then says it, in the word of the new kind', () => {
    // (the old behaviour of the store: an own 12 mm becomes the depth of the engraving)
    const info = depthInfo(part({ kind: 'on', depth: 12 }), undefined, drawing)!;
    expect(info).toMatchObject({ word: 'engrave', value: 12, inherited: 1, own: true });
    expect(depthSourceText(info)).toBe('Eigener Wert · die Zeichnung hat 1 mm');
  });

  it('knows no colour for a registration hole: it is drilled with the drawing’s depth', () => {
    const hole = depthInfo(part({ kind: 'drill', color: 'a', registration: 1 }), table, drawing)!;
    expect(hole).toMatchObject({ word: 'drill', value: 6, source: 'drawing', color: undefined });
  });

  it('agrees with `effective` for every combination – the value and the one it would have without an own one', () => {
    for (const kind of ['outside', 'inside', 'pocket', 'drill', 'on'] as const) {
      for (const own of [undefined, 2.5]) {
        for (const color of [undefined, 'a', 'b'] as const) {
          const item = part({ kind, depth: own, color });
          const info = depthInfo(item, table, drawing)!;
          const alone = depthInfo({ ...item, depth: undefined }, table, drawing)!;
          expect(info.value, `${kind} ${own} ${color}`).toBe(own ?? alone.value);
          expect(info.inherited, `${kind} ${own} ${color}`).toBe(alone.value);
          expect(info.own).toBe(own !== undefined);
        }
      }
    }
  });
});

describe('a depth as it is told', () => {
  it('has at most two decimals with a comma – the way the field writes its number', () => {
    expect(depthText(6)).toBe('6');
    expect(depthText(12.5)).toBe('12,5');
    expect(depthText(0.25)).toBe('0,25');
    expect(depthText(0.125)).toBe('0,13');
    expect(depthText(3.0004)).toBe('3');
  });

  it('is told the same in the sentence under the field and in the English one', () => {
    const info = depthInfo(part({ depth: 12.5 }), { a: { depth: 8 } }, drawing)!;
    expect(depthSourceText(info)).toBe('Eigener Wert · die Zeichnung hat 6 mm');
    const coloured = depthInfo(part({ depth: 12.5, color: 'a' }), { a: { depth: 8 } }, drawing)!;
    expect(depthSourceText(coloured)).toBe('Eigener Wert · Farbe A hat 8 mm');
    expect(en.cam.depthSource.ownColor).toBe('Own value · colour {letter} has {mm} mm');
  });
});
