import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { drawTable, PHANTOM, type Colors, type Scene, type Viewport } from '../src/render/draw';

/**
 * The line of the result on the table (`drawShapes`): the part as the cutter leaves it, where that is not the drawn line.
 * 2 px per mm, so a dash of n px is n / 2 mm in the log below.
 */

const vp: Viewport = { width: 200, height: 200, dpr: 1, scale: 2, originX: 0, originY: 200 };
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

/** A path told by its name in the log; it takes the calls that `drawTable` makes on one it builds itself */
class Named {
  constructor(public name = 'built') {}
  moveTo() {}
  lineTo() {}
  closePath() {}
  arc() {}
  toString() {
    return this.name;
  }
}
const path = (name: string) => new Named(name) as unknown as Path2D;

function recorder() {
  const log: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'measureText') return () => ({ width: 40 });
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

const draw = (scene: Partial<Scene>) => {
  const { ctx, log } = recorder();
  drawTable(ctx, vp, { workspace: null, ...scene }, colors, false);
  return log;
};
const strokes = (log: string[], name: string) =>
  log.flatMap((l, i) => (l === `stroke(${name})` ? [i] : []));
const last = (log: string[], at: number, prefix: string) =>
  log
    .slice(0, at)
    .filter((l) => l.startsWith(prefix))
    .pop();
/** The dash a pattern of the table is told as, at 2 px per mm */
const told = (pattern: readonly number[]) => `setLineDash(${pattern.map((n) => n / 2).join(',')})`;

const box = { minU: 0, maxU: 10, minV: 0, maxV: 10 };
const selected = {
  outline: path('selected'),
  box,
  frame: {
    m: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    box: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
    own: true,
  },
  handles: false,
};
const statics = (result: Path2D | null) => ({
  shapes: {
    id: 1,
    outline: path('rest'),
    back: null,
    hidden: null,
    colored: [],
    result,
  },
  tabs: { id: 1, bars: [] },
  heavy: false,
});

const saved = (globalThis as { Path2D?: unknown }).Path2D;
beforeEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = Named;
});
afterEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = saved;
});

describe('the line of the result', () => {
  it('is the phantom line, 1.5 px in the colour of the drawn line – not a colour of its own, not solid', () => {
    const log = draw({ drawingResult: path('result') });
    const [at] = strokes(log, 'result');
    expect(at).toBeDefined();
    expect(last(log, at!, 'strokeStyle=')).toBe('strokeStyle=TOOL');
    // 1.5 px at 2 px per mm is 0.75 mm; the pattern is the phantom's, in px
    expect(last(log, at!, 'lineWidth=')).toBe('lineWidth=0.75');
    expect(last(log, at!, 'setLineDash(')).toBe(told(PHANTOM));
    expect(PHANTOM).toEqual([10, 3, 1.5, 3, 1.5, 3]);
    // and what comes after is not dashed by it
    expect(log[at! + 1]).toBe('setLineDash()');
  });

  it('is drawn for the rest of the drawing as well as for the selection – each from its own path', () => {
    const log = draw({
      drawingStatic: statics(path('rest-result')),
      drawingResult: path('own-result'),
    });
    expect(strokes(log, 'rest-result')).toHaveLength(1);
    expect(strokes(log, 'own-result')).toHaveLength(1);
    // the rest's first: the selection's own shapes lie over it
    expect(strokes(log, 'rest-result')[0]!).toBeLessThan(strokes(log, 'own-result')[0]!);
  });

  it('lies over the outlines of its parts – the drawn line, the back, a colour group and its back', () => {
    const log = draw({
      drawing: path('plain'),
      drawingBack: path('back'),
      drawingColored: [{ color: 'a', front: path('front-a'), back: path('back-a') }],
      drawingResult: path('result'),
    });
    const [result] = strokes(log, 'result');
    for (const name of ['plain', 'back', 'front-a', 'back-a']) {
      expect(Math.max(...strokes(log, name)), name).toBeLessThan(result!);
    }
  });

  it('of the selected parts lies over their selection line – a small cutter leaves it a pixel off the line, 2.5 px would hide it', () => {
    const log = draw({
      drawing: path('plain'),
      drawingResult: path('own-result'),
      drawingSelected: selected,
    });
    const [chosen] = strokes(log, 'selected');
    const [result] = strokes(log, 'own-result');
    expect(result).toBeGreaterThan(chosen!);
    // in the colour of the drawn line, not the selection's: it is the line of the part, not of the selection
    expect(last(log, result!, 'strokeStyle=')).toBe('strokeStyle=TOOL');
    expect(last(log, result!, 'setLineDash(')).toBe(told(PHANTOM));
    // the dashed frame of the selection is its own line: drawn before, the dash is put away before the result's
    expect(log.slice(chosen!, result!).filter((l) => l === 'setLineDash()').length).toBeGreaterThan(
      0,
    );
  });

  it('of the rest lies under the selection – it has none of its own over it: the selection is of other parts', () => {
    const log = draw({
      drawingStatic: statics(path('rest-result')),
      drawingSelected: selected,
    });
    expect(strokes(log, 'rest-result')[0]!).toBeLessThan(strokes(log, 'selected')[0]!);
  });

  it('lies under the flip line and the ghosts of a raster when it is the rest’s, over them when it is the selection’s: nothing else moves', () => {
    const log = draw({
      drawingStatic: statics(path('rest-result')),
      drawingResult: path('own-result'),
      flipLine: [0, 0, 10, 10],
      drawingPreview: { outline: path('ghost'), box, offsets: [{ x: 5, y: 5 }], extent: box },
      drawingSelected: selected,
    });
    const at = (name: string) => strokes(log, name)[0]!;
    expect(at('rest-result')).toBeLessThan(log.indexOf('stroke()'));
    expect(at('ghost')).toBeGreaterThan(at('rest-result'));
    expect(at('selected')).toBeGreaterThan(at('ghost'));
    expect(at('own-result')).toBeGreaterThan(at('selected'));
  });

  it('is not drawn where there is none: no stroke and no phantom dash told', () => {
    const log = draw({
      drawing: path('plain'),
      drawingStatic: statics(null),
      drawingSelected: selected,
    });
    expect(log.filter((l) => l === told(PHANTOM))).toEqual([]);
    expect(log).not.toContain('lineWidth=0.75');
  });

  it('puts the dash away after it: the dashes of what follows are their own', () => {
    const log = draw({ drawingResult: path('result'), drawingSelected: selected });
    const [result] = strokes(log, 'result');
    expect(log.slice(result! + 1).find((l) => l.startsWith('setLineDash('))).toBe('setLineDash()');
  });

  it('is the only stroke with that pattern: every dash the table draws, with every feature on, is another – none is the phantom', () => {
    const log = draw({
      workspace: { minU: 0, maxU: 100, minV: 0, maxV: 100 },
      stock: { minU: 0, maxU: 50, minV: 0, maxV: 50 },
      sections: {
        frame: [1, 0, 0, 1, 0, 0],
        done: [],
        coming: [],
        seams: [{ line: [0, 0, 10, 10], label: 'S' }],
        zone: { box, label: 'Z' },
        marks: [],
      },
      drawingStatic: statics(path('rest-result')),
      drawing: path('plain'),
      drawingHidden: path('hidden'),
      drawingBack: path('back'),
      drawingColored: [{ color: 'a', front: path('front-a'), back: path('back-a') }],
      drawingResult: path('result'),
      flipLine: [0, 0, 10, 10],
      drawingPreview: { outline: path('ghost'), box, offsets: [{ x: 5, y: 5 }], extent: box },
      drawingSelected: selected,
      drawingGuides: [{ axis: 'x', at: 5, from: 0, to: 10 }],
      drawingMarquee: box,
    });
    const dashes = log.filter((l) => l.startsWith('setLineDash(') && l !== 'setLineDash()');
    const phantom = dashes.filter((l) => l === told(PHANTOM));
    // two strokes carry it: the rest's result and the selection's
    expect(phantom).toHaveLength(2);
    for (const result of ['rest-result', 'result']) {
      const [at] = strokes(log, result);
      expect(last(log, at!, 'setLineDash('), result).toBe(told(PHANTOM));
    }
    // every other stroke that is dashed has another pattern (patterns of one meaning are shared: the back, the ghosts and the
    // guides are 5/4; the flip line and the seams of sections are the dash-dot)
    const others = new Set(dashes.filter((l) => l !== told(PHANTOM)));
    expect(others).toEqual(
      new Set([
        told([10, 6]),
        told([3, 4]),
        told([8, 5]),
        told([14, 4, 2, 4]),
        told([2, 4]),
        told([5, 4]),
        told([6, 5]),
        told([6, 4]),
      ]),
    );
    // no other line is as long a pattern as the phantom: it is the only one with six numbers
    expect([...others].filter((l) => l.split(',').length === PHANTOM.length)).toEqual([]);
  });
});
