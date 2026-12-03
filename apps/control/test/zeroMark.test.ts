import { afterEach, describe, expect, it } from 'vitest';
import { setDictionary } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import {
  axesOf,
  directionOf,
  placeZeroMark,
  planZero,
  textWidth,
  ZERO_FONT,
  ZERO_FONT_REGULAR,
  ZeroMarkPlanner,
  zeroFactsOf,
  zeroLabel,
  type Box,
  type ZeroState,
  type ZeroInput,
} from '../src/lib/zeroMark';

// The zero mark's decisions, held against numbers worked out by hand (the sizes: a label's box is its text and 6 px on each
// side – 26 px high; 10 px from the arrows; the first quadrant's label stands 34 px above the zero, beside the upper part of the Y
// arrow; the picture's room is 4 px from its edge, 28 px from the left (the Y scale's numbers) and 18 px from the foot (the X's)).

afterEach(() => setDictionary(de));

describe('which words stand at the zero', () => {
  it('say only "Nullpunkt" without a connection – the system the app kept after a disconnect may be stale', () => {
    expect(zeroLabel({ connected: false, wcs: 'G54', allZero: false })).toEqual({
      text: 'Nullpunkt',
      wcs: null,
    });
    // (and an offset of zero without a status is no news either)
    expect(zeroLabel({ connected: false, wcs: 'G55', allZero: true })).toEqual({
      text: 'Nullpunkt',
      wcs: null,
    });
  });

  it('name the active system while a status exists', () => {
    expect(zeroLabel({ connected: true, wcs: 'G54', allZero: false })).toEqual({
      text: 'Nullpunkt G54',
      wcs: 'G54',
    });
    expect(zeroLabel({ connected: true, wcs: 'G57', allZero: false }).text).toBe('Nullpunkt G57');
  });

  it('say "Nullpunkt" where the system is not known yet (right after connecting)', () => {
    expect(zeroLabel({ connected: true, wcs: null, allZero: false })).toEqual({
      text: 'Nullpunkt',
      wcs: null,
    });
    expect(zeroLabel({ connected: true, wcs: '', allZero: false }).wcs).toBeNull();
  });

  it('are ONE label for the one point where the offset is all zero (the zero lies in the machine zero)', () => {
    expect(zeroLabel({ connected: true, wcs: 'G54', allZero: true })).toEqual({
      text: 'Nullpunkt G54 = Maschinen-Nullpunkt',
      wcs: 'G54',
    });
    expect(zeroLabel({ connected: true, wcs: null, allZero: true })).toEqual({
      text: 'Nullpunkt = Maschinen-Nullpunkt',
      wcs: null,
    });
  });

  it('are English words in the English dictionary', () => {
    setDictionary(en);
    expect(zeroLabel({ connected: false, wcs: 'G54', allZero: false }).text).toBe('Zero');
    expect(zeroLabel({ connected: true, wcs: 'G54', allZero: false }).text).toBe('Zero G54');
    expect(zeroLabel({ connected: true, wcs: 'G54', allZero: true }).text).toBe(
      'Zero G54 = machine zero',
    );
    expect(zeroLabel({ connected: true, wcs: null, allZero: true }).text).toBe(
      'Zero = machine zero',
    );
  });
});

describe('the axes of the picture', () => {
  it('are X and Y from above, X and Z from the side, none unwrapped (the plain cross)', () => {
    expect(axesOf('top')).toBe('xy');
    expect(axesOf('side')).toBe('xz');
    expect(axesOf('unwrapped')).toBe('plain');
  });
});

describe('the arrow of the edge chip', () => {
  it('is one of eight, each 45° sector round its direction (screen px, y down)', () => {
    const glyphs = (
      [
        [1, 0, '→'],
        [1, -1, '↗'],
        [0, -1, '↑'],
        [-1, -1, '↖'],
        [-1, 0, '←'],
        [-1, 1, '↙'],
        [0, 1, '↓'],
        [1, 1, '↘'],
      ] as const
    ).map(([dx, dy]) => directionOf(dx, dy).glyph);
    expect(glyphs).toEqual(['→', '↗', '↑', '↖', '←', '↙', '↓', '↘']);
  });

  it('hands back the direction it points in, for the painter', () => {
    expect(directionOf(5, 5)).toEqual({ glyph: '↘', dx: 1, dy: 1 });
    expect(directionOf(-30, 0)).toEqual({ glyph: '←', dx: -1, dy: 0 });
  });

  it('keeps a slightly slanted vector in the sector of its axis: the sector ends at 22.5°', () => {
    expect(directionOf(1, -0.4).glyph).toBe('→'); // 21.8°
    expect(directionOf(1, -0.42).glyph).toBe('↗'); // 22.8°
    expect(directionOf(2, -1).glyph).toBe('↗'); // 26.6°
    expect(directionOf(-0.4, -1).glyph).toBe('↑'); // 111.8°: "up" reaches to 112.5°
    expect(directionOf(-1, -2).glyph).toBe('↖'); // 116.6°: past it
  });

  it('points right where there is no direction – a vector of 0, or one that is no number', () => {
    expect(directionOf(0, 0).glyph).toBe('→');
    expect(directionOf(NaN, 1).glyph).toBe('→');
    expect(directionOf(1, NaN).glyph).toBe('→');
  });

  it('is told for an infinite vector too (a zero that lies 1e300 mm away)', () => {
    expect(directionOf(-Infinity, 0).glyph).toBe('←');
    expect(directionOf(Infinity, Infinity).glyph).toBe('↘');
  });
});

const W = 1060;
const H = 430;
/** Picture 1060 × 430 – the free picture of a tablet; the label's text is 94 px wide (a box of 106) */
const input = (own: Partial<ZeroInput> = {}): ZeroInput => ({
  width: W,
  height: H,
  x: 336,
  y: 398,
  axes: 'xy',
  label: 'Nullpunkt G54',
  labelW: 94,
  avoid: null,
  machine: null,
  ...own,
});
const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom,
});

describe('where the label lies – the zero in the picture', () => {
  it('is in the first quadrant, beside the upper part of the Y arrow, when a fitted part has its zero 32 px above the foot', () => {
    // the zero at (336, 398): the box 10 px right of it, its foot 34 px above it: 346…452 × 338…364
    const plan = placeZeroMark(input());
    expect(plan.place).toBe('q1');
    expect(plan.onScreen).toBe(true);
    expect(plan.box).toEqual(box(346, 338, 452, 364));
    expect(plan.chip).toBeNull();
    expect(plan.machine).toBeNull();
    expect(plan.label).toBe('Nullpunkt G54');
  });

  it('keeps the box clear of the square a part’s corner rounding lies in (first 34 px along both axes)', () => {
    // result.spec looks at the rounding of a pocket's corner at the zero: up to 29 px from both axes at 9.7 px/mm
    const plan = placeZeroMark(input());
    const { x, y } = plan;
    expect(plan.box.bottom).toBeLessThanOrEqual(y - 34);
    // …and clear of the X arrow with its letter and the Y arrow with its letter
    expect(plan.box.left).toBeGreaterThanOrEqual(x + 10);
  });

  it('is the same with the zero 32 px from the left AND the foot – the corner of a fit limited both ways', () => {
    const plan = placeZeroMark(input({ x: 32, y: 398 }));
    expect(plan.place).toBe('q1');
    expect(plan.box).toEqual(box(42, 338, 148, 364));
    // clear of the Y scale's numbers (the left 28 px) and the X scale's (the foot 18 px)
    expect(plan.box.left).toBeGreaterThanOrEqual(28);
    expect(plan.box.bottom).toBeLessThanOrEqual(H - 18);
  });

  it('goes below the X arrow (q4) where the first quadrant has no room above – the zero near the top', () => {
    // y = 40: the first quadrant's box would reach to −20
    const plan = placeZeroMark(input({ y: 40 }));
    expect(plan.place).toBe('q4');
    expect(plan.box).toEqual(box(346, 50, 452, 76));
  });

  it('goes above-left (q2) where the right side has no room – the zero at the right edge', () => {
    // x = 1040: both boxes on the right end at 1156, past the picture's 1056
    const plan = placeZeroMark(input({ x: 1040, y: 100 }));
    expect(plan.place).toBe('q2');
    expect(plan.box).toEqual(box(924, 64, 1030, 90));
  });

  it('goes below-left (q3) at the top right corner', () => {
    const plan = placeZeroMark(input({ x: 1040, y: 5 }));
    expect(plan.place).toBe('q3');
    expect(plan.box).toEqual(box(924, 15, 1030, 41));
  });

  it('keeps the picture’s right margin: a box that ends 4 px from the edge is free, one px more is not', () => {
    // the zero at x = 940: the first quadrant's box 950…1056 ends exactly on the room's edge (1060 − 4) – free
    const edge = placeZeroMark(input({ x: 940 }));
    expect(edge.place).toBe('q1');
    expect(edge.box.right).toBe(1056);
    // at x = 942 it would end at 1058, inside the picture but past the margin: it goes above-left, 942 − 10 − 106 = 826
    const past = placeZeroMark(input({ x: 942 }));
    expect(past.place).toBe('q2');
    expect(past.box).toEqual(box(826, 362, 932, 388));
  });

  it('keeps out of the legend: a box that would lie under it goes to the next free place', () => {
    // the first quadrant's box 110…216 × 60…86 meets a legend 8…520 × 8…100: below the arrow it is free
    const legend = box(8, 8, 520, 100);
    expect(placeZeroMark(input({ x: 100, y: 120 })).place).toBe('q1');
    const plan = placeZeroMark(input({ x: 100, y: 120, avoid: legend }));
    expect(plan.place).toBe('q4');
    expect(plan.box).toEqual(box(110, 130, 216, 156));
  });

  it('keeps out of the bands of the scale’s numbers: nothing below 18 px from the foot, nothing left of 28 px', () => {
    // the zero 6 px above the foot: below-the-arrow would end at 442; the first quadrant is free (y − 60 … y − 34)
    const low = placeZeroMark(input({ y: 424 }));
    expect(low.place).toBe('q1');
    // …and where only the left side has room, the box is not put under the Y numbers
    for (const plan of [
      placeZeroMark(input({ x: 1040, y: 100 })),
      placeZeroMark(input({ x: 600, y: 5 })),
    ]) {
      expect(plan.box.left).toBeGreaterThanOrEqual(28);
      expect(plan.box.bottom).toBeLessThanOrEqual(H - 18);
      expect(plan.box.right).toBeLessThanOrEqual(W - 4);
      expect(plan.box.top).toBeGreaterThanOrEqual(4);
    }
  });

  it('pins the first candidate into the room where none is free – a picture too small for the label', () => {
    // 100 × 100: the room is 28…96 × 4…82, 68 wide, the box 106
    const plan = placeZeroMark(input({ width: 100, height: 100, x: 50, y: 50 }));
    expect(plan.place).toBe('q1');
    expect(plan.box).toEqual(box(28, 4, 134, 30));
  });

  it('takes the room of the label from its measured text', () => {
    const wide = placeZeroMark(
      input({ labelW: 250, label: 'Nullpunkt G54 = Maschinen-Nullpunkt' }),
    );
    // 250 + 12 = 262 wide: right of the Y arrow from x + 10
    expect(wide.box).toEqual(box(346, 338, 608, 364));
  });

  it('is the same at the zero of the view from the side (the second arrow is Z): the places do not depend on the letter', () => {
    const side = placeZeroMark(input({ axes: 'xz' }));
    expect(side.axes).toBe('xz');
    expect(side.box).toEqual(placeZeroMark(input()).box);
  });
});

describe('the machine zero', () => {
  const m = (x: number, y: number, labelW = 120) => ({
    x,
    y,
    label: 'Maschinen-Nullpunkt',
    labelW,
  });

  it('is marked apart from the work zero and its label stands right of the ring, clear of the work label', () => {
    // ring at (400, 360): its rect 392…408 × 352…368 is in the way of the first quadrant's box (346…452 × 338…364), which goes
    // above-left (220…326 × 362…388); the machine's label: 132 × 26, 10 px right of the ring, centred on it: 410…542 × 347…373
    const plan = placeZeroMark(input({ machine: m(400, 360) }));
    expect(plan.place).toBe('q2');
    expect(plan.box).toEqual(box(220, 362, 326, 388));
    expect(plan.machine).toEqual({
      x: 400,
      y: 360,
      label: 'Maschinen-Nullpunkt',
      box: box(410, 347, 542, 373),
    });
  });

  it('is no second mark where it lies on the work zero – within 8 px in the picture', () => {
    expect(placeZeroMark(input({ machine: m(340, 400) })).machine).toBeNull();
    expect(placeZeroMark(input({ machine: m(336, 398) })).machine).toBeNull();
    // 8 px and more is a ring of its own
    expect(placeZeroMark(input({ machine: m(344, 398) })).machine).not.toBeNull();
  });

  it('is none where it lies out of the picture – no chip for it', () => {
    for (const out of [m(-5, 200), m(500, 431), m(1061, 200), m(500, -1)]) {
      const plan = placeZeroMark(input({ machine: out }));
      expect(plan.machine, JSON.stringify(out)).toBeNull();
      expect(plan.place).not.toBe('edge');
    }
  });

  it('puts its label on the left of the ring where the right has no room', () => {
    // at (1000, 200): the right box would end at 1142; left: 1000 − 10 − 132 = 858 … 990
    const plan = placeZeroMark(input({ machine: m(1000, 200) }));
    expect(plan.machine!.box).toEqual(box(858, 187, 990, 213));
  });

  it('puts its label above the ring where the right and the left have no room, below where the top has none either', () => {
    // a picture 280 wide (the room ends at 276): the right box (132 wide) from 160 reaches 292, the left one starts at 8 (< 28);
    // above, centred on the ring with its foot 10 px above it: 84…216 × 164…190
    const above = placeZeroMark(input({ width: 280, x: 60, y: 60, machine: m(150, 200) }));
    expect(above.machine!.box).toEqual(box(84, 164, 216, 190));
    // a ring 20 px from the top: above would start at −16 – below it, 10 px under: 84…216 × 30…56
    const below = placeZeroMark(input({ width: 280, x: 60, y: 300, machine: m(150, 20) }));
    expect(below.machine!.box).toEqual(box(84, 30, 216, 56));
  });

  it('stays clear of the arrows and of the work zero’s label: the right box meets both here, the left one is free', () => {
    // work zero (200, 200), ring (170, 150): the first quadrant's label 210…316 × 140…166 stands (the ring's rect 162…178 is not in
    // its way); right of the ring a box 180…312 × 137…163 would cover the label and the Y arrow's letter – left of it is free
    const plan = placeZeroMark(input({ x: 200, y: 200, machine: m(170, 150) }));
    expect(plan.place).toBe('q1');
    expect(plan.box).toEqual(box(210, 140, 316, 166));
    expect(plan.machine!.box).toEqual(box(28, 137, 160, 163));
  });

  it('stays clear of the work zero’s LABEL alone: the right box meets the label but not the arrows', () => {
    // work zero (200, 200): its label 210…316 × 140…166, the arrows' boxes 194…254 × 194…206 and 193…207 × 142…206. The ring at
    // (200, 153): the right box 210…342 × 140…166 touches the label (and not the vertical arrow, which ends at x 207) – left of the
    // ring, 200 − 10 − 132 = 58, it is free
    const plan = placeZeroMark(input({ x: 200, y: 200, machine: m(200, 153) }));
    expect(plan.place).toBe('q1');
    expect(plan.box).toEqual(box(210, 140, 316, 166));
    expect(plan.machine!.box).toEqual(box(58, 140, 190, 166));
  });

  it('stays clear of the work zero’s ARROWS alone: the right box meets the arrows but not the label', () => {
    // the same work zero, the ring at (170, 190): the right box 180…312 × 177…203 lies on the horizontal arrow (194…254 × 194…206)
    // and starts 11 px below the label's foot (166), so the label is not in its way. Left of the ring, 170 − 10 − 132 = 28:
    // 28…160 × 177…203 is free
    const plan = placeZeroMark(input({ x: 200, y: 200, machine: m(170, 190) }));
    expect(plan.place).toBe('q1');
    expect(plan.machine!.box).toEqual(box(28, 177, 160, 203));
  });

  it('keeps the work label off the ring’s own square (16 px): a ring 4 px under the first quadrant’s box moves the label', () => {
    // the zero (336, 398): the first quadrant's box 346…452 × 338…364. A ring at (400, 368) has its square 392…408 × 360…376 –
    // it reaches 4 px into the box (360 < 364) – so the label goes above-left, 220…326 × 362…388, and the ring's own label stands
    // right of it: 410…542 × 355…381
    const plan = placeZeroMark(input({ machine: m(400, 368) }));
    expect(plan.place).toBe('q2');
    expect(plan.box).toEqual(box(220, 362, 326, 388));
    expect(plan.machine!.box).toEqual(box(410, 355, 542, 381));
  });

  it('stays clear of the legend', () => {
    // the work zero far to the left (100, 398), so its arrows and label are out of the way: the right box 410…542 × 347…373 of the
    // ring at (400, 360) meets a legend over it – the left one, 258…390, is free
    const plan = placeZeroMark(
      input({ x: 100, machine: m(400, 360), avoid: box(400, 340, 700, 380) }),
    );
    expect(plan.machine!.box).toEqual(box(258, 347, 390, 373));
    // (the same ring with no legend takes the right box)
    expect(placeZeroMark(input({ x: 100, machine: m(400, 360) })).machine!.box).toEqual(
      box(410, 347, 542, 373),
    );
  });

  it('is pinned into the room where nothing is free – the box that covers least', () => {
    // 100 × 100: the room is 28…96 × 4…82, 68 wide, the label 132: every box is pinned to x 28…160. The work label is pinned too
    // (28…134 × 4…30), the arrows' boxes are 44…104 × 44…56 and 43…57 × −8…56, the ring's square 72…88 × 72…88. The boxes below
    // the arrows are the only ones off them – and the room ends at 82, so that box is 56…82, on the ring only: 16 × 10 px² (the
    // ring's part of it, x 72…88 of 28…160, y 72…82) = 160, four times that: 640. Any box above lies on the arrows or the label
    // (888 and more)
    const plan = placeZeroMark(
      input({ width: 100, height: 100, x: 50, y: 50, machine: m(80, 80) }),
    );
    expect(plan.machine!.box).toEqual(box(28, 56, 160, 82));
  });
});

describe('the machine zero – where the four boxes beside its ring are not free', () => {
  const m = (x: number, y: number, labelW = 120) => ({
    x,
    y,
    label: 'Maschinen-Nullpunkt',
    labelW,
  });

  // What is drawn, worked out apart from the planner's own boxes (those are generous): the arrows' rims (the grey 2 px line, its
  // round caps and the 4 px rim: ±2), the letters at their tips (14 px, bold: about 10 × 10 px with the rim 1.5 px more), a label's
  // text (the box less its 6 px of rim: 4.5 px in, 14 px of text high from 6 px under the top, rim and descenders: 4.5…21.5), the
  // ring's square (±8) and the legend's box
  const area = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const inkOfMark = (x: number, y: number): Box[] => [
    box(x - 2, y - 2, x + 38, y + 2), // the X arrow (36 px and the cap)
    box(x + 39.5, y - 6.5, x + 52.5, y + 6.5), // the letter X, left of it at x + 41, baseline y + 5
    box(x - 2, y - 38, x + 2, y + 2), // the second arrow
    box(x - 6.5, y - 53.5, x + 6.5, y - 40.5), // its letter, centred at x, baseline y − 42
  ];
  const inkOfLabel = (b: Box): Box => box(b.left + 4.5, b.top + 4.5, b.right - 4.5, b.top + 21.5);
  const square = (x: number, y: number) => box(x - 8, y - 8, x + 8, y + 8);

  /** How much of the machine label's text lies on what else is drawn: the work mark, the work label, the ring, a legend */
  function covered(i: ZeroInput) {
    const plan = placeZeroMark(i);
    const mine = inkOfLabel(plan.machine!.box);
    const others = [
      ...inkOfMark(i.x, i.y),
      inkOfLabel(plan.box),
      square(i.machine!.x, i.machine!.y),
      ...(i.avoid ? [i.avoid] : []),
    ];
    return others.reduce((sum, o) => sum + area(mine, o), 0);
  }
  /** How far the label's box lies from its ring, px */
  const apart = (i: ZeroInput) => {
    const b = placeZeroMark(i).machine!.box;
    const { x, y } = i.machine!;
    return Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
  };

  it('searches rows where the ring is in the foot band – a ring 8 px above the picture’s foot, the work zero 30 px right of it and 21 px up', () => {
    // the ring (100, 422): its square 92…108 × 414…430 is below the room (it ends at 412), so no box of its own height lies beside
    // it; the work zero (130, 401): label 140…246 × 341…367 (first quadrant), arrows 124…184 × 395…407 and 123…137 × 343…407.
    // Tier 0 and the extra tiers 20, 40, 70: the boxes above (34…166) and right (110…) lie on the arrows or the label (the box
    // 316…342 above the ring at tier 70 reaches 1 px into the label's top edge, 341). Rows, 30 px apart, from the ring's own row
    // 409 (pinned to 386…412): up 3 rows (379, 349, 319) all lie on the arrows or the label – the 4th, 289…315, is free, at the
    // ring's right (x 110…242)
    const plan = placeZeroMark(input({ x: 130, y: 401, machine: m(100, 422) }));
    expect(plan.place).toBe('q1');
    expect(plan.box).toEqual(box(140, 341, 246, 367));
    expect(plan.machine!.box).toEqual(box(110, 289, 242, 315));
    expect(covered(input({ x: 130, y: 401, machine: m(100, 422) }))).toBe(0);
  });

  it('takes the ring’s own row first: the picture of a tablet, the zero (204, 307) and a ring in its foot band at (174, 328)', () => {
    // a picture 674 × 335: the room ends at 317 and the ring (square 166…182 × 320…336) is under it. The boxes of tiers 0…70
    // above it lie on the Y arrow (197…211 × 249…313) or on the label (214…320 × 247…273); the ring's row, pinned to 291…317,
    // left of the ring (174 − 10 − 132 = 32): 32…164 – 2 px short of the ring's square, clear of both arrows
    const i = input({ width: 674, height: 335, x: 204, y: 307, machine: m(174, 328) });
    const plan = placeZeroMark(i);
    expect(plan.box).toEqual(box(214, 247, 320, 273));
    expect(plan.machine!.box).toEqual(box(32, 291, 164, 317));
    expect(covered(i)).toBe(0);
  });

  it('goes up a tier, diagonally, where the ring is in the corner of the room and the work zero on its row', () => {
    // the ring (32, 398) at the fit corner, the work zero (100, 398) on its row: label 110…216 × 338…364, arrows 94…154 × 392…404
    // and 93…107 × 340…404. Right of the ring 42…174 lies on the arrow – so do the tiers 20, 40 and 70 of it; right and up, 70 px
    // out: 112…244 × 292…318, clear of the label (338) and the arrows – the first free box
    const i = input({ x: 100, y: 398, machine: m(32, 398) });
    expect(placeZeroMark(i).machine!.box).toEqual(box(112, 292, 244, 318));
    expect(covered(i)).toBe(0);
  });

  it('goes right of the work mark, one tier out, where the ring lies on the work zero’s row', () => {
    // the work zero (36, 398), the ring (46, 398) on its X arrow: label 46…152 × 338…364, arrows 30…90 × 392…404 and 29…43 ×
    // 340…404. Right of the ring: 56…188 on the arrow, with 20 more 76…208 still on it (the box ends at 90) – 40 more:
    // 96…228 × 385…411, 6 px past the arrow's box
    const i = input({ x: 36, y: 398, machine: m(46, 398) });
    expect(placeZeroMark(i).machine!.box).toEqual(box(96, 385, 228, 411));
    expect(covered(i)).toBe(0);
  });

  it('is one tier out, to the right, for a ring beside the arrows in the middle of the picture', () => {
    // the work zero (530, 215), the ring (560, 200): label 540…646 × 155…181, arrows 524…584 × 209…221 and 523…537 × 157…221.
    // Right of the ring 570…702 × 187…213 lies on the horizontal arrow (it reaches 584), with 20 more, 590…722, it is clear
    const i = input({ x: 530, y: 215, machine: m(560, 200) });
    expect(placeZeroMark(i).machine!.box).toEqual(box(590, 187, 722, 213));
    expect(covered(i)).toBe(0);
  });

  it('keeps out of the ring’s own square when it pins a row: the label goes to the row that is free of it', () => {
    // a picture 100 × 140 (room 28…96 × 4…122, the label pinned to x 28…160), the zero (50, 50) and the ring (80, 80): the ring's
    // own row, 67…93, lies on its square (72…88 × 72…88) and on nothing else; the row above, 37…63, lies on the arrow. The first
    // box that is clear of all, the ring's square included, is the row below, pinned to 96…122
    const plan = placeZeroMark(
      input({ width: 100, height: 140, x: 50, y: 50, machine: m(80, 80) }),
    );
    expect(plan.machine!.box).toEqual(box(28, 96, 160, 122));
  });

  it('tries the row above before the row below', () => {
    // a picture 100 × 200, the zero (50, 20), the ring (80, 100): the label's own row 87…113 lies on the ring's square (92…108 on
    // y), the rows 57…83 above and 117…143 below are both free – above comes first
    const plan = placeZeroMark(
      input({ width: 100, height: 200, x: 50, y: 20, machine: m(80, 100) }),
    );
    expect(plan.machine!.box).toEqual(box(28, 57, 160, 83));
  });

  it('weighs a covered ring four times as much as another mark where nothing is free – and never takes the first box seen', () => {
    // a picture 92 × 110 (room 28…88 × 4…92; every box is pinned to x 28…160), the zero (45, 49), the ring (78, 86): work label
    // 28…134 × 4…30 (pinned), arrows 39…99 × 43…55 and 38…52 × −9…55, ring square 70…86 × 78…94. The boxes seen, by their top:
    //   66…92 (the first: beside the ring) – the ring only: 16 × 14 = 224, ×4 = 896
    //   50…76 (above the ring) – the arrows only: 60 × 5 + 14 × 5 = 370
    //   43…69: 60 × 12 + 14 × 12 = 888 · 30…56: 720 + 14 × 25 = 1070 · 13…39: 14 × 26 + 106 × 17 = 2166 · 4…30: 3120
    // the least is 370 – with the ring counted once (224) the box at 66 would win
    const plan = placeZeroMark(input({ width: 92, height: 110, x: 45, y: 49, machine: m(78, 86) }));
    expect(plan.machine!.box).toEqual(box(28, 50, 160, 76));
  });

  it('puts the label clear of the work mark, the work label, the ring and the legend – a sweep of rings round the zero', () => {
    // the work zero (36, 398) at the corner of a fitted part and the ring 0…100 px right of it and up to 60 px above, the zero of
    // the table's corner with the ring at (32, 398) and the zero up and right of it, the reviewers' tablet picture and its legend
    let n = 0;
    let farthest = 0;
    for (let dx = 0; dx <= 100; dx += 10) {
      for (let dy = 0; dy <= 60; dy += 10) {
        const i = input({ x: 36, y: 398, machine: m(36 + dx, 398 - dy) });
        if (placeZeroMark(i).machine === null) continue;
        n++;
        expect(covered(i), `ring ${dx}, ${dy}`).toBe(0);
        farthest = Math.max(farthest, apart(i));
      }
    }
    for (let dx = 0; dx <= 120; dx += 12) {
      for (let dy = 0; dy <= 120; dy += 12) {
        const i = input({ x: 32 + dx, y: 398 - dy, machine: m(32, 398) });
        if (placeZeroMark(i).machine === null) continue;
        n++;
        expect(covered(i), `zero ${dx}, ${dy}`).toBe(0);
        farthest = Math.max(farthest, apart(i));
      }
    }
    // the picture of the review (674 × 335), the ring low on the left, the zero anywhere on a grid of 24 px
    for (const [rx, ry] of [
      [32, 326],
      [100, 326],
      [174, 328],
    ]) {
      for (let zx = 0; zx <= 674; zx += 24) {
        for (let zy = 0; zy <= 335; zy += 24) {
          const i = input({ width: 674, height: 335, x: zx, y: zy, machine: m(rx!, ry!) });
          if (placeZeroMark(i).machine === null) continue;
          n++;
          expect(covered(i), `zero ${zx}, ${zy} ring ${rx}, ${ry}`).toBe(0);
          farthest = Math.max(farthest, apart(i));
        }
      }
    }
    // with the legend of the tablet picture (84 px, three rows) over the left of it
    const legend = box(8, 8, 520, 84);
    for (let zx = 0; zx <= W; zx += 80) {
      for (let zy = 0; zy <= H; zy += 40) {
        for (let rx = 0; rx <= W; rx += 80) {
          for (let ry = 0; ry <= H; ry += 40) {
            const i = input({ x: zx, y: zy, avoid: legend, machine: m(rx, ry) });
            if (placeZeroMark(i).machine === null) continue;
            n++;
            expect(covered(i), `zero ${zx}, ${zy} ring ${rx}, ${ry} legend`).toBe(0);
          }
        }
      }
    }
    expect(n).toBeGreaterThan(3000);
    // the label has no leader line, so how far it lies from its ring is a limit – 113 px at most in these sweeps (without the legend)
    expect(farthest).toBeLessThanOrEqual(120);
  });

  it('gives the SAME plan again for the same input – the search runs for a new input only', () => {
    const planner = new ZeroMarkPlanner();
    const make = () => input({ x: 130, y: 401, machine: m(100, 422) });
    const first = planner.at(make());
    expect(first.machine!.box).toEqual(box(110, 289, 242, 315));
    expect(planner.at(make())).toBe(first);
    expect(planner.at(make())).toBe(first);
  });
});

describe('a zero out of the picture – the edge chip', () => {
  // chip: the arrow's cell (18) + the text (94) + 6 on each side = 124 × 22, kept 4 px inside the picture (field 4…1056 × 4…426)
  const out = (x: number, y: number, own: Partial<ZeroInput> = {}) =>
    placeZeroMark(input({ x, y, ...own }));

  it.each([
    ['left', -100, 215, box(4, 204, 128, 226), '←'],
    ['right', 1200, 215, box(932, 204, 1056, 226), '→'],
    ['above', 530, -50, box(468, 4, 592, 26), '↑'],
    ['below', 530, 600, box(468, 404, 592, 426), '↓'],
    ['above left', -100, -100, box(4, 4, 128, 26), '↖'],
    ['above right', 1200, -100, box(932, 4, 1056, 26), '↗'],
    ['below right', 1200, 600, box(932, 404, 1056, 426), '↘'],
    ['below left', -100, 600, box(4, 404, 128, 426), '↙'],
  ] as const)(
    'is at the edge nearest the zero, %s, with its arrow',
    (_name, x, y, where, glyph) => {
      const plan = out(x, y);
      expect(plan.place).toBe('edge');
      expect(plan.onScreen).toBe(false);
      expect(plan.box).toEqual(where);
      expect(plan.chip!.glyph).toBe(glyph);
      expect(plan.label).toBe('Nullpunkt G54');
    },
  );

  it('is not drawn where the zero is in the picture, at its very edge included', () => {
    for (const [x, y] of [
      [0, 0],
      [W, H],
      [0, H],
      [W, 0],
    ] as const) {
      const plan = out(x, y);
      expect(plan.onScreen, `${x},${y}`).toBe(true);
      expect(plan.chip).toBeNull();
      expect(plan.place).not.toBe('edge');
    }
    expect(out(-0.5, 100).place).toBe('edge');
    expect(out(100, H + 0.5).place).toBe('edge');
  });

  it('moves along the edge, right of the legend, where the legend lies over its place', () => {
    // the zero above the picture, the chip would be at 468…592 × 4…26 – under a legend 8…640 × 8…46: 8 px right of it
    const plan = out(530, -50, { avoid: box(8, 8, 640, 46) });
    expect(plan.box).toEqual(box(648, 4, 772, 26));
    // its arrow points from where it stands to the zero: left, a little up
    expect(plan.chip!.glyph).toBe('←');
  });

  it('goes below the legend where there is no room to its right', () => {
    // a legend that reaches to the picture's right edge: below it (8 px) is the next place
    const plan = out(530, -50, { avoid: box(8, 8, 1056, 46) });
    expect(plan.box).toEqual(box(468, 54, 592, 76));
  });

  it('goes left of the legend where it has neither room to its right nor below it – a synthetic boundary case', () => {
    // an artificial legend 200…1056 × 8…420 (a real one is 84 px high at most, so no frame reaches this): the zero at (1200, 215)
    // wants 932…1056 × 204…226 – under the legend; right of it there is no room (1064 + 124 > 1056), below it (428) the chip is
    // pinned to 404…426 and still under the legend's foot (420); left of it, 200 − 8 − 124 = 68: 68…192 × 204…226, clear
    const plan = out(1200, 215, { avoid: box(200, 8, 1056, 420) });
    expect(plan.place).toBe('edge');
    expect(plan.box).toEqual(box(68, 204, 192, 226));
  });

  it('tells a zero that is no number to the middle of the picture, and an infinite one to its edge', () => {
    const nowhere = out(NaN, NaN);
    expect(nowhere.onScreen).toBe(false);
    expect(nowhere.box).toEqual(box(468, 204, 592, 226));
    expect(nowhere.chip!.glyph).toBe('→');
    const far = out(Infinity, 215);
    expect(far.box).toEqual(box(932, 204, 1056, 226));
    expect(far.chip!.glyph).toBe('→');
    expect(out(-Infinity, -Infinity).box).toEqual(box(4, 4, 128, 26));
  });

  it('still marks the machine zero where that is in the picture while the work zero is out of it', () => {
    const plan = out(-100, 215, {
      machine: { x: 600, y: 200, label: 'Maschinen-Nullpunkt', labelW: 120 },
    });
    expect(plan.place).toBe('edge');
    expect(plan.machine!.box).toEqual(box(610, 187, 742, 213));
  });
});

describe('the planner', () => {
  it('gives the SAME plan for an input that differs in nothing, a new one for any difference', () => {
    const planner = new ZeroMarkPlanner();
    const first = planner.at(input({ machine: { x: 400, y: 360, label: 'M', labelW: 20 } }));
    // (a fresh object with the same numbers: a frame of a view that stands still)
    expect(planner.at(input({ machine: { x: 400, y: 360, label: 'M', labelW: 20 } }))).toBe(first);
    const changes: Partial<ZeroInput>[] = [
      { width: W + 1 },
      { height: H + 1 },
      { x: 337 },
      { y: 399 },
      { axes: 'xz' },
      { label: 'Nullpunkt' },
      { labelW: 95 },
      { avoid: box(0, 0, 10, 10) },
      { machine: null },
      { machine: { x: 401, y: 360, label: 'M', labelW: 20 } },
      { machine: { x: 400, y: 361, label: 'M', labelW: 20 } },
      { machine: { x: 400, y: 360, label: 'N', labelW: 20 } },
      { machine: { x: 400, y: 360, label: 'M', labelW: 21 } },
    ];
    for (const change of changes) {
      const base = { machine: { x: 400, y: 360, label: 'M', labelW: 20 }, ...change };
      const planner2 = new ZeroMarkPlanner();
      const before = planner2.at(input({ machine: { x: 400, y: 360, label: 'M', labelW: 20 } }));
      expect(planner2.at(input(base)), JSON.stringify(change)).not.toBe(before);
    }
  });

  it('tells a legend that appears or goes, or moves by a pixel', () => {
    const planner = new ZeroMarkPlanner();
    const none = planner.at(input());
    const some = planner.at(input({ avoid: box(8, 8, 100, 40) }));
    expect(some).not.toBe(none);
    expect(planner.at(input({ avoid: box(8, 8, 100, 40) }))).toBe(some);
    for (const moved of [
      box(9, 8, 100, 40),
      box(8, 9, 100, 40),
      box(8, 8, 101, 40),
      box(8, 8, 100, 41),
    ]) {
      expect(planner.at(input({ avoid: moved }))).not.toBe(some);
      planner.at(input({ avoid: box(8, 8, 100, 40) }));
    }
    expect(planner.at(input())).not.toBe(some);
  });
});

describe('measuring the words', () => {
  function meter(widthOf: (text: string) => number) {
    const calls: string[] = [];
    return {
      calls,
      ctx: {
        font: '',
        measureText(text: string) {
          calls.push(`${this.font}|${text}`);
          return { width: widthOf(text) };
        },
      },
    };
  }

  it('measures a text once per face and keeps the answer', () => {
    const m = meter((s) => s.length * 7);
    expect(textWidth(m.ctx, ZERO_FONT, 'Nullpunkt G54')).toBe(91);
    expect(textWidth(m.ctx, ZERO_FONT, 'Nullpunkt G54')).toBe(91);
    expect(m.calls).toEqual([`${ZERO_FONT}|Nullpunkt G54`]);
    // the same words in the other face are another measure
    textWidth(m.ctx, ZERO_FONT_REGULAR, 'Nullpunkt G54');
    expect(m.calls).toHaveLength(2);
  });

  it('takes a width that is no number for eight pixels a letter', () => {
    const m = meter(() => NaN);
    expect(textWidth(m.ctx, ZERO_FONT, 'abcd')).toBe(32);
  });

  it('keeps a bounded number of words', () => {
    const m = meter((s) => s.length);
    for (let n = 0; n < 200; n++) textWidth(m.ctx, '700 14px test', `word ${n}`);
    expect(m.calls).toHaveLength(200);
    // an old one is measured again once the cache has been emptied, and is still right
    expect(textWidth(m.ctx, '700 14px test', 'word 0')).toBe(6);
  });
});

describe('the plan of a frame', () => {
  const ctx = {
    font: '',
    measureText: (s: string) => ({ width: s.length * 7 }),
  };
  const picture = { width: W, height: H, originX: 336, originY: 398, scale: 5 };

  it('puts the work zero at the view’s origin and the machine zero at (u, v) of work coordinates', () => {
    const plan = planZero(
      new ZeroMarkPlanner(),
      ctx,
      picture,
      {
        axes: 'xy',
        label: 'Nullpunkt G54',
        wcs: 'G54',
        machine: { u: 20, v: 10, label: 'Maschinen-Nullpunkt' },
      },
      null,
    );
    // (13 letters × 7 = 91, a box of 103; the ring: 336 + 20 × 5 = 436 across, 398 − 10 × 5 = 348 down)
    expect(plan.x).toBe(336);
    expect(plan.y).toBe(398);
    expect(plan.machine).toMatchObject({ x: 436, y: 348 });
    expect(plan.box.right - plan.box.left).toBe(91 + 12);
  });

  it('puts a machine zero below the picture out of it – no ring', () => {
    const plan = planZero(
      new ZeroMarkPlanner(),
      ctx,
      picture,
      { axes: 'xy', label: 'Nullpunkt', wcs: null, machine: { u: -30, v: -20, label: 'M' } },
      null,
    );
    // 398 + 20 × 5 = 498 > 430
    expect(plan.machine).toBeNull();
  });

  it('gives the same plan for the same frame, and measures each words once', () => {
    const planner = new ZeroMarkPlanner();
    const calls: string[] = [];
    const counting = {
      font: '',
      measureText(s: string) {
        calls.push(s);
        return { width: s.length * 7 };
      },
    };
    const facts = {
      axes: 'xy' as const,
      label: 'Nullpunkt G54 (frame test)',
      wcs: 'G54',
      machine: { u: 20, v: 10, label: 'Maschinen-Nullpunkt (frame test)' },
    };
    const a = planZero(planner, counting, picture, facts, null);
    const b = planZero(planner, counting, picture, facts, null);
    expect(b).toBe(a);
    expect(calls).toEqual(['Nullpunkt G54 (frame test)', 'Maschinen-Nullpunkt (frame test)']);
    // a pan is a new plan
    expect(planZero(planner, counting, { ...picture, originX: 340 }, facts, null)).not.toBe(a);
  });
});

describe('what the table view says of the zero – the decisions made from the stores’ state', () => {
  const state = (own: Partial<ZeroState> = {}): ZeroState => ({
    view: 'top',
    connected: true,
    wcs: 'G54',
    homed: true,
    wco: [30, 20, -5],
    ...own,
  });

  it('is the plain cross – no facts – in the rotary view, whatever the machine says', () => {
    expect(zeroFactsOf(state({ view: 'unwrapped' }))).toBeNull();
    expect(zeroFactsOf(state({ view: 'unwrapped', connected: false, wco: undefined }))).toBeNull();
  });

  it('says only "Nullpunkt" with no status, with no machine zero – a stale system name and an offset from before are not news', () => {
    expect(zeroFactsOf(state({ connected: false }))).toEqual({
      axes: 'xy',
      label: 'Nullpunkt',
      wcs: null,
      machine: null,
    });
    // (even homed, with an offset: without a status the machine position is not known either)
    expect(
      zeroFactsOf(state({ connected: false, homed: true, wco: [30, 20, -5] }))!.machine,
    ).toBeNull();
  });

  it('names the system and marks the machine zero at (−X, −Y) where connected, homed and the offset known and not zero', () => {
    expect(zeroFactsOf(state())).toEqual({
      axes: 'xy',
      label: 'Nullpunkt G54',
      wcs: 'G54',
      machine: { u: -30, v: -20, label: 'Maschinen-Nullpunkt' },
    });
  });

  it('marks no machine zero while the machine is not homed – its position is not trusted – but names the zero', () => {
    const facts = zeroFactsOf(state({ homed: false }))!;
    expect(facts.label).toBe('Nullpunkt G54');
    expect(facts.machine).toBeNull();
  });

  it('is ONE point and ONE label where the offset is zero on every axis – homed or not', () => {
    for (const homed of [true, false]) {
      expect(zeroFactsOf(state({ homed, wco: [0, 0, 0] }))).toEqual({
        axes: 'xy',
        label: 'Nullpunkt G54 = Maschinen-Nullpunkt',
        wcs: 'G54',
        machine: null,
      });
    }
  });

  it('keeps the plain label and no ring for an offset that is only in Z, seen from above – the same point in this picture', () => {
    // wco (0, 0, −5): the work zero is 5 mm lower than the machine zero – "all zero" is false, but the picture shows one point
    expect(zeroFactsOf(state({ wco: [0, 0, -5] }))).toEqual({
      axes: 'xy',
      label: 'Nullpunkt G54',
      wcs: 'G54',
      machine: null,
    });
  });

  it('reads the picture’s two axes: X and Z from the side – an offset only in Y has no ring there, one in Z does', () => {
    expect(zeroFactsOf(state({ view: 'side', wco: [0, 20, 0] }))).toEqual({
      axes: 'xz',
      label: 'Nullpunkt G54',
      wcs: 'G54',
      machine: null,
    });
    expect(zeroFactsOf(state({ view: 'side', wco: [10, 20, -5] }))!.machine).toEqual({
      u: -10,
      v: 5,
      label: 'Maschinen-Nullpunkt',
    });
  });

  it('marks nothing without an offset (no report yet: a status without WCO) and says "Nullpunkt" where the system is not known yet', () => {
    expect(zeroFactsOf(state({ wco: undefined, wcs: null }))).toEqual({
      axes: 'xy',
      label: 'Nullpunkt',
      wcs: null,
      machine: null,
    });
    // (and an offset that is not known is no "all zero" either: no "= Maschinen-Nullpunkt")
    expect(zeroFactsOf(state({ wco: undefined }))!.label).toBe('Nullpunkt G54');
  });

  it('writes the machine zero’s label in the language in force', () => {
    setDictionary(en);
    expect(zeroFactsOf(state())!.machine!.label).toBe('Machine zero');
    expect(zeroFactsOf(state())!.label).toBe('Zero G54');
  });
});
