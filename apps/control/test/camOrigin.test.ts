import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IDENTITY, circle, rectangle, rotation, type Contour, type Matrix } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { itemsBounds, partsOf, place, type CamItem } from '../src/lib/camItems';
import {
  formatOrigin,
  originKey,
  originOfKey,
  originReading,
  originSaid,
} from '../src/lib/camOrigin';

/*
 * "Bezugspunkt der Zeichnung": where the parts lie from the zero, in the drawing's own numbers. Every expectation below is a
 * box worked out by hand from the rectangles and circles written into the test, never from the module under test.
 */

const make = (
  id: number,
  group: number,
  source: Contour[],
  extra: Partial<CamItem> = {},
  placement: Matrix = IDENTITY,
): CamItem => ({
  id,
  group,
  source,
  placement,
  contours: place(source, placement),
  kind: extra.registration ? 'drill' : 'outside',
  tabs: false,
  relief: null,
  side: 'front',
  ...extra,
});

/** Two plates: 1 at X 10…50 · Y 5…35 and 2 at X 60…90 · Y 20…30 */
const plates: CamItem[] = [
  make(1, 1, [rectangle(10, 5, 40, 30)]),
  make(2, 2, [rectangle(60, 20, 30, 10)]),
];

describe('the box of the parts from the zero', () => {
  it('is the box of all parts where nothing is selected – X 10…90 · Y 5…35', () => {
    expect(originReading(plates, null)).toEqual({ subject: 'all', x0: 10, x1: 90, y0: 5, y1: 35 });
  });

  it('is the box of the selected parts where something is selected – a group, several groups, everything', () => {
    expect(originReading(plates, 2)).toEqual({
      subject: 'selection',
      x0: 60,
      x1: 90,
      y0: 20,
      y1: 30,
    });
    expect(originReading(plates, 1)).toEqual({
      subject: 'selection',
      x0: 10,
      x1: 50,
      y0: 5,
      y1: 35,
    });
    // two groups (a list) and "everything" are selections too: the words say "Auswahl", the numbers are those of all of them
    expect(originReading(plates, [1, 2])).toEqual({
      subject: 'selection',
      x0: 10,
      x1: 90,
      y0: 5,
      y1: 35,
    });
    expect(originReading(plates, 'all')).toEqual({
      subject: 'selection',
      x0: 10,
      x1: 90,
      y0: 5,
      y1: 35,
    });
  });

  it('keeps a part that lies left of or under the zero as a negative number – the minus is a real minus sign in the words', () => {
    // X −20.5…−10.5 · Y −5…3
    const left = [make(1, 1, [rectangle(-20.5, -5, 10, 8)])];
    const r = originReading(left, null)!;
    expect(r).toEqual({ subject: 'all', x0: -20.5, x1: -10.5, y0: -5, y1: 3 });
    const said = originSaid(r);
    expect(said.params).toEqual({ x0: '−20,5', x1: '−10,5', y0: '−5', y1: '3' });
    expect(said.params!.x0!.toString().charCodeAt(0)).toBe(0x2212);
  });

  it('says 0 for a hair beside the zero – never "−0" – and rounds to a hundredth of a millimetre', () => {
    // x from −0.004 (a hair left of the zero) to 9.996; y from 0.004 to 10.01
    const r = originReading([make(1, 1, [rectangle(-0.004, 0.004, 10, 10.006)])], null)!;
    expect(r).toEqual({ subject: 'all', x0: 0, x1: 10, y0: 0, y1: 10.01 });
    expect(Object.is(r.x0, -0)).toBe(false);
    expect(originSaid(r).params).toEqual({ x0: '0', x1: '10', y0: '0', y1: '10,01' });
  });

  it('measures a circle by its true radius – the middle (30, 20), Ø 10 – and not by the corners of its polygon', () => {
    const r = originReading([make(1, 1, [circle(30, 20, 10)])], null)!;
    expect(r).toMatchObject({ x0: 25, x1: 35, y0: 15, y1: 25 });
  });

  it('measures a turned part by its turned outline – a plate 40 × 10 turned a quarter about the zero is X −10…0 · Y 0…40', () => {
    const quarter = make(1, 1, [rectangle(0, 0, 40, 10)], {}, rotation(90));
    expect(originReading([quarter], null)).toEqual({
      subject: 'all',
      x0: -10,
      x1: 0,
      y0: 0,
      y1: 40,
    });
    // an eighth of a turn: the square 10 × 10 about the zero has its corners at (0,0), (7.07,7.07), (0,14.14), (−7.07,7.07)
    const eighth = make(1, 1, [rectangle(0, 0, 10, 10)], {}, rotation(45));
    expect(originReading([eighth], null)).toEqual({
      subject: 'all',
      x0: -7.07,
      x1: 7.07,
      y0: 0,
      y1: 14.14,
    });
  });

  it('leaves out a hidden part and a registration hole – and a selection of nothing in sight falls back to all parts in sight', () => {
    const items: CamItem[] = [
      ...plates,
      make(3, 3, [rectangle(200, 200, 10, 10)], { hidden: true }),
      make(4, 8, [circle(-50, -50, 6)], { registration: 1 }),
    ];
    expect(originReading(items, null)).toEqual({ subject: 'all', x0: 10, x1: 90, y0: 5, y1: 35 });
    // the hidden group and the hole selected: nothing of the selection is in sight – the sentence is about all parts
    expect(originReading(items, 3)).toEqual({ subject: 'all', x0: 10, x1: 90, y0: 5, y1: 35 });
    expect(originReading(items, 8)).toEqual({ subject: 'all', x0: 10, x1: 90, y0: 5, y1: 35 });
    // a hidden part inside a selected group is not in the box
    const mixed: CamItem[] = [
      make(1, 1, [rectangle(0, 0, 10, 10)]),
      make(2, 1, [rectangle(100, 100, 10, 10)], { hidden: true }),
    ];
    expect(originReading(mixed, 1)).toEqual({
      subject: 'selection',
      x0: 0,
      x1: 10,
      y0: 0,
      y1: 10,
    });
  });

  it('has nothing to say where nothing is in sight: no drawing, no part, every part hidden, only holes', () => {
    expect(originReading(undefined, null)).toBeNull();
    expect(originReading([], null)).toBeNull();
    expect(originReading([make(1, 1, [rectangle(0, 0, 5, 5)], { hidden: true })], null)).toBeNull();
    expect(originReading([make(1, 8, [circle(0, 0, 6)], { registration: 1 })], 8)).toBeNull();
    // a part without a single point has no box
    expect(originReading([make(1, 1, [{ closed: true, points: [] }])], null)).toBeNull();
    expect(originKey(undefined, null)).toBe('');
    expect(originKey([], null)).toBe('');
  });

  it('equals the box of `itemsBounds` of the parts in sight for any drawing – 300 made-up ones, sizes, places, turns, circles, hidden parts', () => {
    // a small generator with a fixed seed: the same drawings on every run
    let seed = 20261202;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const span = (a: number, b: number) => a + (b - a) * next();
    for (let run = 0; run < 300; run++) {
      const count = 1 + Math.floor(next() * 6);
      const items: CamItem[] = [];
      for (let i = 0; i < count; i++) {
        const source =
          next() < 0.3
            ? [circle(span(-50, 50), span(-50, 50), span(1, 40))]
            : [rectangle(span(-80, 80), span(-80, 80), span(1, 60), span(1, 60))];
        const placement =
          next() < 0.5 ? rotation(span(0, 360), { x: span(-20, 20), y: 0 }) : IDENTITY;
        items.push(
          make(i + 1, 1 + Math.floor(next() * 3), source, { hidden: next() < 0.2 }, placement),
        );
      }
      const seen = partsOf(items).filter((p) => !p.hidden);
      const r = originReading(items, null);
      if (seen.length === 0) {
        expect(r).toBeNull();
        continue;
      }
      const box = itemsBounds(seen)!;
      const hundredth = (v: number) => Number(v.toFixed(2)) + 0;
      expect(r, `run ${run}`).toEqual({
        subject: 'all',
        x0: hundredth(box.minX),
        x1: hundredth(box.maxX),
        y0: hundredth(box.minY),
        y1: hundredth(box.maxY),
      });
    }
  });
});

describe('the key – the one string the hint line subscribes to', () => {
  it('names the subject and the rounded box, and is empty where there is nothing to say', () => {
    expect(originKey(plates, null)).toBe('all|10|90|5|35');
    expect(originKey(plates, 2)).toBe('selection|60|90|20|30');
    expect(originKey([make(1, 1, [rectangle(-20.5, -5, 10, 8)])], null)).toBe(
      'all|-20.5|-10.5|-5|3',
    );
  });

  it('is kept per `items` array with the selection it was made for: a second ask of the same drawing is a lookup, another selection or another array is worked out', () => {
    const items: CamItem[] = [make(1, 1, [rectangle(0, 0, 10, 10)])];
    expect(originKey(items, null)).toBe('all|0|10|0|10');
    // a drawing's items are never changed in place; the test does it to see whether the answer comes from the memo
    items[0] = make(1, 1, [rectangle(0, 0, 20, 10)]);
    expect(originKey(items, null)).toBe('all|0|10|0|10');
    // another selection: worked out again, from the array as it stands now
    expect(originKey(items, 1)).toBe('selection|0|20|0|10');
    // a list is the same selection as an equal list (the store makes a new array for it): still a lookup
    const both: CamItem[] = [
      make(1, 1, [rectangle(0, 0, 5, 5)]),
      make(2, 2, [rectangle(10, 0, 5, 5)]),
    ];
    expect(originKey(both, [1, 2])).toBe('selection|0|15|0|5');
    both[1] = make(2, 2, [rectangle(10, 0, 50, 5)]);
    expect(originKey(both, [1, 2])).toBe('selection|0|15|0|5');
    expect(originKey(both, [1])).toBe('selection|0|5|0|5');
    // a new array – what every edit of the drawing makes – is worked out
    expect(originKey([...items], null)).toBe('all|0|20|0|10');
  });

  it('is read back to the same numbers, and a string that is no key is no reading', () => {
    const r = originReading(plates, 2)!;
    expect(originOfKey(originKey(plates, 2))).toEqual(r);
    expect(originOfKey('all|-20.5|-10.5|-5|3')).toEqual({
      subject: 'all',
      x0: -20.5,
      x1: -10.5,
      y0: -5,
      y1: 3,
    });
    for (const bad of [
      '',
      'all',
      'all|1|2|3',
      'all|1|2|3|4|5',
      'zone|1|2|3|4',
      'all|1|2|x|4',
      'all|1||3|4',
    ]) {
      expect(originOfKey(bad), bad).toBeNull();
    }
  });
});

describe('the words', () => {
  it('formats a length in the language of the UI – no decimals that are zero, at most two, a thousands point – and a real minus', () => {
    expect(formatOrigin(12)).toBe('12');
    expect(formatOrigin(12.5)).toBe('12,5');
    expect(formatOrigin(12.346)).toBe('12,35');
    expect(formatOrigin(1234.5)).toBe('1.234,5');
    expect(formatOrigin(-3.25)).toBe('−3,25');
    expect(formatOrigin(0)).toBe('0');
    expect(formatOrigin(-0.004)).toBe('0');
    expect(formatOrigin(-0)).toBe('0');
  });

  it('says "Auswahl" for a selection and "Alle Teile" for all – two keys, the four numbers as parameters', () => {
    expect(originSaid({ subject: 'selection', x0: 12, x1: 62, y0: 5, y1: 35 })).toEqual({
      key: 'camChrome.hint.originSelection',
      params: { x0: '12', x1: '62', y0: '5', y1: '35' },
    });
    expect(originSaid({ subject: 'all', x0: 12, x1: 62, y0: 5, y1: 35 }).key).toBe(
      'camChrome.hint.originAll',
    );
  });
});

describe('what it does not touch – it only shows', () => {
  const src = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');
  /** The lines that import something (a docblock may talk about what is not imported) */
  const imports = (file: string) =>
    src(file)
      .split('\n')
      .filter((l) => /^import .* from /.test(l) || /^\} from /.test(l));

  /** The code of a file without its comments (a docblock may say what the code does not do) */
  const code = (file: string) =>
    src(file)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

  it('reads no store of the machine – and no store at all in the pure module: the drawing’s numbers are work coordinates', () => {
    expect(imports('lib/camOrigin.ts').filter((l) => /store/.test(l))).toEqual([]);
    expect(code('lib/camOrigin.ts')).not.toMatch(/useMachine|wco|setZeroAt|restoreZero|setWcs/);
    // …nor does the row of the menu or the pure hint decision
    for (const file of ['components/cam/CamStripAids.tsx', 'lib/camHint.ts']) {
      expect(
        imports(file).filter((l) => /machine|workspace|zero|probe/i.test(l)),
        file,
      ).toEqual([]);
    }
  });
});
