import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  drawTable,
  drawZeroChip,
  type Colors,
  type Scene,
  type Viewport,
} from '../src/render/draw';
import type { ZeroPlan } from '../src/lib/zeroMark';

// What the table paints for the zero mark, held against the strokes worked out by hand: 2 px grey arrows of 36 px with a head of
// 7 px on a 4 px rim of the ground, the letters X / Y / Z at their tips in the colours of their axes, the label in the text colour,
// the machine zero's ring – and, for a zero out of the picture, the chip that `drawZeroChip` paints last.

/** 2 px per mm; the work zero (world 0, 0) is at the screen point (100, 200) of a 400 × 300 view */
const vp: Viewport = { width: 400, height: 300, dpr: 1, scale: 2, originX: 100, originY: 200 };
const colors: Colors = {
  bg: 'BG',
  grid: 'GRID',
  gridMajor: 'MAJOR',
  axis: 'MUTED',
  rapid: 'RAPID',
  air: 'AIR',
  danger: 'CUT',
  done: 'DONE',
  current: 'CURRENT',
  tool: 'TOOL',
  live: 'SELECT',
  text: 'TEXT',
  axisX: 'AXISX',
  axisY: 'AXISY',
  axisZ: 'AXISZ',
  groups: { a: 'GA', b: 'GB', c: 'GC', d: 'GD' },
};

/** A canvas that writes down what it is told – and what it is asked to measure */
function recorder() {
  const log: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'measureText') {
          return () => {
            log.push('measureText');
            return { width: 40 };
          };
        }
        return (...args: unknown[]) => log.push(`${String(name)}(${args.join(',')})`);
      },
      set: (_, name, value) => {
        log.push(`${String(name)}=${value}`);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, log };
}

class FakePath {
  moveTo() {}
  lineTo() {}
  arc() {}
  closePath() {}
}

/** Where the mark of a zero at the screen point (100, 200) lies: the label's box in the first quadrant, 26 px high */
const plan = (own: Partial<ZeroPlan> = {}): ZeroPlan => ({
  axes: 'xy',
  x: 100,
  y: 200,
  onScreen: true,
  label: 'Nullpunkt G54',
  place: 'q1',
  box: { left: 110, top: 140, right: 216, bottom: 166 },
  chip: null,
  machine: null,
  ...own,
});

const table = (zero: ZeroPlan | null | undefined, labels = true) => {
  const { ctx, log } = recorder();
  drawTable(
    ctx,
    vp,
    { workspace: null, zero } as unknown as Pick<Scene, 'workspace' | 'zero'>,
    colors,
    labels,
  );
  return log;
};

/** What the table does between its world transform and the first dashed line, the work area's frame: its state, then the stroke */
const DASHED_FRAME = [
  'setTransform(2,0,0,-2,100,200)',
  'lineCap=butt',
  'lineJoin=round',
  'strokeStyle=MUTED',
  'lineWidth=1',
  'setLineDash(5,3)',
  'strokeRect(0,0,100,50)',
];

/** A table with the work area's frame (0…100 × 0…50 mm), the stock's outline (10…60 × 10…40 mm) and a drawing (a path that names itself) */
const tableOf = (own: Record<string, unknown>, labels = true) => {
  const { ctx, log } = recorder();
  drawTable(
    ctx,
    vp,
    {
      workspace: { minU: 0, minV: 0, maxU: 100, maxV: 50 },
      stock: { minU: 10, minV: 10, maxU: 60, maxV: 40 },
      drawing: { toString: () => 'DRAWING' },
      ...own,
    } as unknown as Pick<Scene, 'workspace' | 'zero'>,
    colors,
    labels,
  );
  return log;
};

/** The calls of the log from the first one that starts with `from` (the mark's own) */
const from = (log: string[], start: string) => {
  const at = log.indexOf(start);
  expect(at, start).toBeGreaterThanOrEqual(0);
  return log.slice(at);
};

describe('the zero mark on the table', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    // a Path2D made while the mark is painted would be an allocation per frame – the arrows are drawn on the context's own path
    (globalThis as { Path2D?: unknown }).Path2D = class {
      constructor() {
        throw new Error('the zero mark made a Path2D');
      }
    };
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  it('draws two arrows of 36 px with a head of 7 px, along +X (right) and +Y (up, so smaller y on the screen)', () => {
    const log = table(plan());
    const at = log.indexOf('beginPath()', log.indexOf('lineCap=round'));
    expect(log.slice(at, at + 13)).toEqual([
      'beginPath()',
      // X: the shaft to where the head starts (136 − 7), the head – tip, the two corners 3.5 px to each side, back to the tip
      'moveTo(100,200)',
      'lineTo(129,200)',
      'moveTo(136,200)',
      'lineTo(129,203.5)',
      'lineTo(129,196.5)',
      'lineTo(136,200)',
      // Y: up the screen – the tip at y = 200 − 36
      'moveTo(100,200)',
      'lineTo(100,171)',
      'moveTo(100,164)',
      'lineTo(103.5,171)',
      'lineTo(96.5,171)',
      'lineTo(100,164)',
    ]);
  });

  it('strokes them 2 px in the axis colour on a rim of 4 px in the ground’s, and fills the heads', () => {
    const log = from(table(plan()), 'lineTo(100,164)');
    expect(log.slice(1, 9)).toEqual([
      'strokeStyle=BG',
      'lineWidth=4',
      'stroke()',
      'strokeStyle=MUTED',
      'lineWidth=2',
      'stroke()',
      'fillStyle=MUTED',
      'fill()',
    ]);
  });

  it('puts the letters at the tips – X right of its arrow, Y above its own – in the colours of the axes, each on a rim', () => {
    const log = from(table(plan()), 'fill()');
    const x = log.indexOf('fillStyle=AXISX');
    expect(log.slice(x - 3, x)).toEqual([
      'font=600 14px system-ui, sans-serif',
      'textAlign=left',
      'textBaseline=alphabetic',
    ]);
    expect(log.slice(x, x + 6)).toEqual([
      'fillStyle=AXISX',
      'lineJoin=round',
      'lineWidth=3',
      'strokeStyle=BG',
      'strokeText(X,141,205)',
      'fillText(X,141,205)',
    ]);
    const y = log.indexOf('fillStyle=AXISY');
    expect(log[y + 1]).toBe('textAlign=center');
    expect(log).toContain('strokeText(Y,100,158)');
    expect(log).toContain('fillText(Y,100,158)');
    expect(log).not.toContain('fillStyle=AXISZ');
  });

  it('names the second axis Z in the view from the side', () => {
    const log = table(plan({ axes: 'xz' }));
    expect(log).toContain('fillStyle=AXISZ');
    expect(log).toContain('strokeText(Z,100,158)');
    expect(log).not.toContain('fillStyle=AXISY');
    expect(log).not.toContain('strokeText(Y,100,158)');
  });

  it('writes the label in the text colour (the words rule, not the arrows’ grey) at its box, on a rim', () => {
    const log = table(plan());
    const at = log.indexOf('strokeText(Nullpunkt G54,116,157)');
    // the box's left edge and 6 px of rim; the baseline 17 px below its top
    expect(at).toBeGreaterThan(0);
    expect(log.slice(at - 5, at)).toEqual([
      'font=600 14px system-ui, sans-serif',
      'fillStyle=TOOL',
      'lineJoin=round',
      'lineWidth=3',
      'strokeStyle=BG',
    ]);
    expect(log[at + 1]).toBe('fillText(Nullpunkt G54,116,157)');
  });

  it('paints after the work area’s frame and the stock’s outline – and still under the drawing', () => {
    const log = tableOf({
      zero: plan({
        machine: {
          x: 250,
          y: 100,
          label: 'Maschinen-Nullpunkt',
          box: { left: 260, top: 87, right: 392, bottom: 113 },
        },
      }),
    });
    const scale = log.indexOf('strokeText(0,103,294)'); // the scale's "0" along the foot: it stays first
    const frame = log.indexOf('strokeRect(0,0,100,50)');
    const stock = log.indexOf('strokeRect(10,10,50,30)');
    const arrows = log.indexOf('moveTo(100,200)');
    const lastWord = log.lastIndexOf('fillText(Maschinen-Nullpunkt,266,104)');
    const drawing = log.indexOf('stroke(DRAWING)');
    // the scale's numbers, then the two dashed lines, then the mark's arrows … its last word, then the drawing
    expect(scale).toBeGreaterThan(0);
    expect(frame).toBeGreaterThan(scale);
    expect(stock).toBeGreaterThan(frame);
    expect(arrows).toBeGreaterThan(stock);
    expect(lastWord).toBeGreaterThan(arrows);
    expect(drawing).toBeGreaterThan(lastWord);
    // every piece of the mark is after the stock: no arrow, letter, label or ring before it
    expect(
      log.slice(0, stock).some((l) => l.includes('Nullpunkt') || l.includes('strokeText(X')),
    ).toBe(false);
    expect(log.slice(0, stock).some((l) => l.startsWith('arc('))).toBe(false);
    // it paints in the picture's pixels (back to the screen's transform after the stock) …
    expect(log.lastIndexOf('setTransform(1,0,0,1,0,0)', arrows)).toBeGreaterThan(stock);
    // … and the table's world is back, in the same step, before the drawing
    const world = log.indexOf('setTransform(2,0,0,-2,100,200)', lastWord);
    expect(world).toBeGreaterThan(lastWord);
    expect(world).toBeLessThan(drawing);
  });

  it('puts the line state of the two dashed lines itself: butt caps and round joins – the scale no longer leaves it', () => {
    // (with a plan the scale ends on a rim text's join and no cap at all)
    const log = tableOf({ zero: plan() });
    const world = log.indexOf('setTransform(2,0,0,-2,100,200)');
    const frame = log.indexOf('strokeRect(0,0,100,50)');
    expect(log.slice(world, frame + 1)).toEqual(DASHED_FRAME);
  });

  it('adds no state call where there are neither a frame nor a stock outline', () => {
    const log = tableOf({ workspace: null, stock: null, zero: plan() });
    const world = log.indexOf('setTransform(2,0,0,-2,100,200)');
    // the next thing the table does is the mark, in the picture's pixels
    expect(log[world + 1]).toBe('setTransform(1,0,0,1,0,0)');
  });

  it('gives the table its world back after the mark – for what follows it and does not set the transform itself', () => {
    // the sections' band (a zone only) is painted in work millimetres right after the clamps, with no transform of its own
    const log = tableOf({
      zero: plan(),
      sections: {
        zone: { box: { minU: 0, minV: 0, maxU: 10, maxV: 10 }, label: 'Z' },
        frame: [1, 0, 0, 1, 0, 0],
        done: [],
        coming: [],
        seams: [],
        marks: [],
      },
    });
    const lastWord = log.lastIndexOf('fillText(Nullpunkt G54,116,157)');
    const band = log.indexOf('fillRect(0,0,10,10)');
    expect(band).toBeGreaterThan(lastWord);
    expect(log.lastIndexOf('setTransform(2,0,0,-2,100,200)', band)).toBeGreaterThan(lastWord);
  });

  it('measures no text and makes no Path2D – the plan holds the places', () => {
    expect(table(plan())).not.toContain('measureText');
    expect(
      table(
        plan({
          machine: {
            x: 250,
            y: 100,
            label: 'M',
            box: { left: 260, top: 87, right: 392, bottom: 113 },
          },
        }),
      ),
    ).not.toContain('measureText');
  });

  it('keeps the scale’s numbers as they were (12 px, the text colour, on their rim)', () => {
    const log = table(plan());
    // the major grid at 10 mm × 10 = 100 mm of a 2 px/mm view: a number at x = 100 (0) and at 300 (100) along the foot
    expect(log).toContain('fillStyle=TEXT');
    expect(log).toContain('font=12px system-ui, sans-serif');
    expect(log).toContain('strokeText(0,103,294)');
    expect(log).toContain('strokeText(100,303,294)');
  });
});

describe('the machine zero', () => {
  const ring = {
    x: 250,
    y: 100,
    label: 'Maschinen-Nullpunkt',
    box: { left: 260, top: 87, right: 392, bottom: 113 },
  };

  it('is a ring of 5 px – 2 px in the axis colour on a rim of 4 px – with its label in the same grey, 14 px, regular', () => {
    const log = from(table(plan({ machine: ring })), 'arc(250,100,5,0,6.283185307179586)');
    expect(log.slice(0, 7)).toEqual([
      'arc(250,100,5,0,6.283185307179586)',
      'strokeStyle=BG',
      'lineWidth=4',
      'stroke()',
      'strokeStyle=MUTED',
      'lineWidth=2',
      'stroke()',
    ]);
    // the label: the regular face – the work zero's is the bold one –, in `c.axis`, 6 px in from its box
    expect(log.slice(7, 9)).toEqual(['font=14px system-ui, sans-serif', 'fillStyle=MUTED']);
    expect(log).toContain('strokeText(Maschinen-Nullpunkt,266,104)');
    expect(log).toContain('fillText(Maschinen-Nullpunkt,266,104)');
  });

  it('is not drawn where the plan has none – the machine is not homed, the offset is zero, or it is out of the picture', () => {
    const log = table(plan({ machine: null }));
    expect(log.some((l) => l.startsWith('arc('))).toBe(false);
    expect(log.some((l) => l.includes('Maschinen-Nullpunkt'))).toBe(false);
  });
});

describe('a zero out of the picture', () => {
  it('shows no label on the table – its chip is the sign – and no arrows from far out', () => {
    const far = table(
      plan({
        x: -300,
        y: 200,
        onScreen: false,
        place: 'edge',
        chip: { glyph: '←', dx: -1, dy: 0 },
      }),
    );
    expect(far.some((l) => l.startsWith('moveTo(-300'))).toBe(false);
    expect(far.some((l) => l.includes('strokeText(X'))).toBe(false);
    expect(far.some((l) => l.includes('Nullpunkt G54'))).toBe(false);
    // (and the chip is no part of the table's own painting: it comes last, `drawZeroChip`)
    expect(far.some((l) => l.startsWith('fillRect'))).toBe(false);
  });

  it('still shows the arrow of a zero that lies a little out – its tips reach into the picture – but no label', () => {
    const near = table(
      plan({ x: -30, y: 200, onScreen: false, place: 'edge', chip: { glyph: '←', dx: -1, dy: 0 } }),
    );
    expect(near).toContain('moveTo(-30,200)');
    expect(near).toContain('strokeText(X,11,205)');
    expect(near.some((l) => l.includes('Nullpunkt G54'))).toBe(false);
  });

  it('is painted as a chip: a wash of the ground, a path arrow towards the zero, the label – and the state is put back', () => {
    const { ctx, log } = recorder();
    const edge = plan({
      x: -300,
      y: 215,
      onScreen: false,
      place: 'edge',
      box: { left: 4, top: 204, right: 128, bottom: 226 },
      chip: { glyph: '←', dx: -1, dy: 0 },
    });
    drawZeroChip(ctx, vp, edge, colors);
    expect(log).toEqual([
      'setTransform(1,0,0,1,0,0)',
      'globalAlpha=0.88',
      'fillStyle=BG',
      'fillRect(4,204,124,22)',
      'globalAlpha=1',
      // the arrow: 12 px long through the middle of its cell (17, 215), the head's tip at 11, its base 5 px back
      'beginPath()',
      'moveTo(23,215)',
      'lineTo(16,215)',
      'moveTo(11,215)',
      'lineTo(16,212)',
      'lineTo(16,218)',
      'lineTo(11,215)',
      'strokeStyle=TOOL',
      'fillStyle=TOOL',
      'lineWidth=2',
      'lineCap=round',
      'lineJoin=round',
      'stroke()',
      'fill()',
      'lineCap=butt',
      'font=600 14px system-ui, sans-serif',
      'textAlign=left',
      'textBaseline=middle',
      // the words after the arrow's 18 px cell, the middle of the chip (+ half a pixel: the glyphs sit a little low)
      'fillText(Nullpunkt G54,28,215.5)',
      'textBaseline=alphabetic',
    ]);
  });

  it('points its arrow along the diagonal for the corner directions (the chip says which of the eight)', () => {
    const { ctx, log } = recorder();
    drawZeroChip(
      ctx,
      vp,
      plan({
        onScreen: false,
        place: 'edge',
        box: { left: 4, top: 4, right: 128, bottom: 26 },
        chip: { glyph: '↖', dx: -1, dy: -1 },
      }),
      colors,
    );
    // the unit vector as the painter makes it (the same arithmetic, so the same bits)
    const length = Math.hypot(-1, -1);
    const ux = -1 / length;
    const uy = -1 / length;
    const [cx, cy] = [17, 15];
    // the shaft starts on the far side of the cell's middle; the head's tip lies 6 px beyond it, towards the zero
    expect(log).toContain(`moveTo(${cx - ux * 6},${cy - uy * 6})`);
    expect(log).toContain(`moveTo(${cx + ux * 6},${cy + uy * 6})`);
  });

  it('paints nothing for a zero in the picture, none at all, or a plan with no chip', () => {
    for (const z of [plan(), null, undefined, plan({ onScreen: false, chip: null })]) {
      const { ctx, log } = recorder();
      drawZeroChip(ctx, vp, z, colors);
      expect(log).toEqual([]);
    }
  });
});

describe('without a plan – the rotary view, or a caller that gives none', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  it('is the cross of old: arms of 14 px, a rim of 4 px, a line of 1.5 px in the tool colour, no letters and no label', () => {
    for (const z of [null, undefined]) {
      const log = table(z);
      const at = log.indexOf('lineCap=round');
      expect(log.slice(at, at + 7)).toEqual([
        'lineCap=round',
        'strokeStyle=BG',
        'lineWidth=4',
        'stroke([object Object])',
        'strokeStyle=TOOL',
        'lineWidth=1.5',
        'stroke([object Object])',
      ]);
      expect(log.some((l) => l.includes('strokeText(X'))).toBe(false);
      expect(log.some((l) => l.includes('Nullpunkt'))).toBe(false);
      expect(log).not.toContain('measureText');
    }
  });

  it('puts the line state of the dashed lines itself here too – the cross ends on butt and round, and the dashes do not rely on it', () => {
    for (const z of [null, undefined]) {
      const log = tableOf({ zero: z });
      const world = log.indexOf('setTransform(2,0,0,-2,100,200)');
      const frame = log.indexOf('strokeRect(0,0,100,50)');
      expect(log.slice(world, frame + 1)).toEqual(DASHED_FRAME);
    }
  });

  it('paints no mark of any kind with the labels switched off (the loupe, the photo map)', () => {
    for (const z of [plan(), null]) {
      const log = table(z, false);
      expect(log.some((l) => l.includes('strokeStyle=AXIS') || l.includes('fillStyle=AXIS'))).toBe(
        false,
      );
      expect(log.some((l) => l.startsWith('strokeText'))).toBe(false);
      expect(log.some((l) => l === 'lineWidth=1.5')).toBe(false);
    }
  });
});
