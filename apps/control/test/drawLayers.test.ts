import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  drawDoneChunks,
  drawJobBase,
  drawJobLayer,
  drawTable,
  type Colors,
  type DrawingStatic,
  type Scene,
  type TabBar,
  type TableLayers,
  type Viewport,
} from '../src/render/draw';
import type { LayerCache } from '../src/render/layer';
import type { JobPaths } from '../src/render/paths';

// The table paints the rest of the drawing – the parts that are not selected, and their tabs – from bitmaps, and what a
// bitmap is drawn with is what the table draws directly where it has none: the same lines, in the same order.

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

/** A path that is told by its name – or, where it was built, by how it was built */
class Named {
  ops: string[] = [];
  constructor(public name = '') {}
  moveTo(x: number, y: number) {
    this.ops.push(`M${x},${y}`);
  }
  lineTo(x: number, y: number) {
    this.ops.push(`L${x},${y}`);
  }
  toString() {
    return this.name || this.ops.join(' ');
  }
}
const path = (name: string) => new Named(name) as unknown as Path2D;

function recorder(log: string[]) {
  return new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args: unknown[]) =>
          log.push(`${String(name)}(${args.join(',')})`),
      set: (_, name, value) => {
        log.push(`${String(name)}=${value}`);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
}

/** A cache that says how it was asked and draws what it is given onto a canvas of its own */
class FakeLayer {
  asked: { key: string; moving: boolean }[] = [];
  log: string[] = [];
  released = 0;
  release() {
    this.released++;
  }
  paint(
    ctx: CanvasRenderingContext2D,
    view: Viewport,
    key: string,
    moving: boolean,
    render: (layer: CanvasRenderingContext2D, vp: Viewport) => void,
  ) {
    this.asked.push({ key, moving });
    (ctx as unknown as { drawImage: (...a: unknown[]) => void }).drawImage(`bitmap ${key}`);
    render(recorder(this.log), view);
    return true;
  }
}

const bar = (x: number, selected: boolean): TabBar => ({
  span: [
    { x: x - 4, y: 10 },
    { x: x + 4, y: 10 },
  ],
  ends: [
    { x: 0, y: 1 },
    { x: 0, y: 1 },
  ],
  at: { x, y: 10 },
  selected,
});

const rest = (own: Partial<DrawingStatic> = {}): DrawingStatic => ({
  shapes: {
    id: 7,
    outline: path('rest-outline'),
    back: path('rest-back'),
    hidden: path('rest-hidden'),
    colored: [{ color: 'a', front: path('rest-a'), back: null }],
  },
  tabs: { id: 9, bars: [bar(40, false), bar(80, false)] },
  heavy: true,
  ...own,
});

const selection = {
  outline: path('selected-outline'),
  box: { minU: 0, maxU: 10, minV: 0, maxV: 10 },
  frame: {
    box: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
    m: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
  },
  handles: false,
} as unknown as NonNullable<Scene['drawingSelected']>;

const scene = (own: Partial<Scene> = {}): Parameters<typeof drawTable>[2] => ({
  workspace: null,
  drawing: path('own-outline'),
  drawingSelected: selection,
  drawingTabs: [bar(20, true)],
  drawingStatic: rest(),
  ...own,
});

describe('the rest of the drawing on the table', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = Named;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  const strokes = (log: string[]) =>
    log
      // the frame round the selection is a stroke of the open path: no argument
      .filter((l) => (l.startsWith('stroke(') && l !== 'stroke()') || l.startsWith('drawImage('))
      .map((l) => (l.startsWith('drawImage(') ? l.slice(10, -1) : l.slice(7, -1)));

  it('is drawn straight where there are no bitmaps – under the selection’s own, its tabs over it, the selected tabs last', () => {
    const log: string[] = [];
    drawTable(recorder(log), vp, scene(), colors, false);
    expect(strokes(log)).toEqual([
      'rest-outline',
      'rest-hidden',
      'rest-a',
      'rest-a',
      'rest-back',
      'own-outline',
      'selected-outline',
      // the tabs of the rest (rim of the bars, rim of the ticks, the bars, the ticks), then the selected one's
      'M36,10 L44,10 M76,10 L84,10',
      'M36,6.5 L36,13.5 M44,6.5 L44,13.5 M76,6.5 L76,13.5 M84,6.5 L84,13.5',
      'M36,10 L44,10 M76,10 L84,10',
      'M36,6.5 L36,13.5 M44,6.5 L44,13.5 M76,6.5 L76,13.5 M84,6.5 L84,13.5',
      'M16,10 L24,10',
      'M16,5.5 L16,14.5 M24,5.5 L24,14.5',
      'M16,10 L24,10',
      'M16,5.5 L16,14.5 M24,5.5 L24,14.5',
    ]);
  });

  it('is drawn straight where the drawing is light, bitmaps or not', () => {
    const shapes = new FakeLayer();
    const tabs = new FakeLayer();
    const layers = { shapes, tabs, moving: false } as unknown as TableLayers;
    const log: string[] = [];
    drawTable(
      recorder(log),
      vp,
      scene({ drawingStatic: rest({ heavy: false }) }),
      colors,
      false,
      layers,
    );
    expect(shapes.asked).toEqual([]);
    expect(tabs.asked).toEqual([]);
    expect(strokes(log)).toContain('rest-outline');
    // (a drawing that goes light keeps its bitmaps: the next change of the selection would make them again)
    expect(shapes.released).toBe(0);
    expect(tabs.released).toBe(0);
  });

  describe('from bitmaps', () => {
    const run = (moving: boolean, own: Partial<Scene> = {}) => {
      const shapes = new FakeLayer();
      const tabs = new FakeLayer();
      const layers = { shapes, tabs, moving } as unknown as TableLayers;
      const log: string[] = [];
      drawTable(recorder(log), vp, scene(own), colors, false, layers);
      return { shapes, tabs, log };
    };

    it('is asked for with the number of what it is made from, and whether the view is moving', () => {
      const still = run(false);
      expect(still.shapes.asked).toEqual([{ key: '7', moving: false }]);
      expect(still.tabs.asked).toEqual([{ key: '9', moving: false }]);
      const moving = run(true);
      expect(moving.shapes.asked).toEqual([{ key: '7', moving: true }]);
      expect(moving.tabs.asked).toEqual([{ key: '9', moving: true }]);
    });

    it('lies in the order it was drawn in: its shapes, the selection’s own, the selection, the tabs of the rest, the selected tabs', () => {
      const { log } = run(false);
      expect(strokes(log)).toEqual([
        'bitmap 7',
        'own-outline',
        'selected-outline',
        'bitmap 9',
        'M16,10 L24,10',
        'M16,5.5 L16,14.5 M24,5.5 L24,14.5',
        'M16,10 L24,10',
        'M16,5.5 L16,14.5 M24,5.5 L24,14.5',
      ]);
      // the table is in its world again after each bitmap – what follows is drawn in mm
      const after = log.indexOf('drawImage(bitmap 7)') + 1;
      expect(log[after]).toBe('setTransform(2,0,0,-2,0,200)');
    });

    it('draws on the bitmap exactly what is drawn straight: the same lines in the same order', () => {
      const straight: string[] = [];
      drawTable(recorder(straight), vp, scene(), colors, false);
      const { shapes, tabs } = run(false);
      // what the straight table draws of the rest comes first: it is what the first bitmap was drawn with
      const direct = straight.filter((l) => !l.startsWith('setTransform'));
      const drawn = shapes.log.filter((l) => !l.startsWith('setTransform'));
      expect(drawn.length).toBeGreaterThan(10);
      expect(direct.slice(0, drawn.length)).toEqual(drawn);
      // and the tabs the same: the straight table's four strokes of the rest are the bitmap's
      const bars = tabs.log.filter((l) => l.startsWith('stroke('));
      expect(bars).toHaveLength(4);
      expect(straight.filter((l) => bars.includes(l))).toEqual(expect.arrayContaining(bars));
    });

    it('sets the line state itself – a bitmap starts from the defaults of a canvas', () => {
      const { shapes, tabs } = run(false);
      expect(shapes.log).toContain('lineJoin=round');
      expect(shapes.log).toContain('lineCap=butt');
      expect(tabs.log).toContain('lineJoin=round');
      expect(tabs.log).toContain('lineCap=butt');
    });

    it('has no tabs bitmap where the rest has no tabs, and none at all where there is no rest', () => {
      const noTabs = run(false, { drawingStatic: rest({ tabs: { id: 3, bars: [] } }) });
      expect(noTabs.tabs.asked).toEqual([]);
      expect(noTabs.tabs.released).toBe(0);
      expect(noTabs.shapes.asked).toHaveLength(1);
      expect(noTabs.shapes.released).toBe(0);
      const nothing = run(false, { drawingStatic: undefined });
      expect(nothing.shapes.asked).toEqual([]);
      expect(nothing.tabs.asked).toEqual([]);
      // … and with no drawing at all the bitmaps are given back
      expect(nothing.shapes.released).toBe(1);
      expect(nothing.tabs.released).toBe(1);
    });
  });
});

describe('the tabs on the table', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = Named;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  it('are four strokes for all tabs of a kind – not four for each – and the same lines', () => {
    const log: string[] = [];
    const many = Array.from({ length: 50 }, (_, i) => bar(10 + i * 3, false));
    drawTable(recorder(log), vp, { workspace: null, drawingTabs: many }, colors, false);
    expect(log.filter((l) => l.startsWith('stroke('))).toHaveLength(4);
    // every bar is in the one path of bars, every end in the one of ticks, in the order of the tabs
    const [rimBars, rimTicks] = log
      .filter((l) => l.startsWith('stroke('))
      .map((l) => l.slice(7, -1));
    expect(rimBars!.split(' M')).toHaveLength(50);
    expect(rimBars!.startsWith('M6,10 L14,10 M9,10')).toBe(true);
    expect(rimTicks!.split(' M')).toHaveLength(100);
  });

  it('keep the selected on top: the muted ones are drawn first, each kind with its own widths', () => {
    const log: string[] = [];
    drawTable(
      recorder(log),
      vp,
      { workspace: null, drawingTabs: [bar(20, true), bar(40, false), bar(60, true)] },
      colors,
      false,
    );
    const styles = log.filter((l) => l.startsWith('strokeStyle=')).map((l) => l.split('=')[1]);
    expect(styles).toEqual(['BG', 'MUTED', 'BG', 'SELECT']);
    const widths = log.filter((l) => l.startsWith('lineWidth=')).map((l) => l.split('=')[1]);
    // muted: rim 7 and 5 px, line 4 and 2 px at 2 px per mm; selected: 9 and 6, 6 and 3
    expect(widths).toEqual(['3.5', '2.5', '2', '1', '4.5', '3', '3', '1.5']);
    // two selected tabs are one path
    const strokes = log.filter((l) => l.startsWith('stroke(')).map((l) => l.slice(7, -1));
    expect(strokes[4]).toBe('M16,10 L24,10 M56,10 L64,10');
  });
});

describe('the job’s layer', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = Named;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  const paths = {
    project: (p: { x: number; y: number }) => [p.x, p.y],
    rapid: path('rapid'),
    depth: ['d0', 'd1', 'd2', 'd3', 'd4'].map(path),
    chunks: ['c0', 'c1', 'c2', 'c3'].map(path),
    chunkSize: 256,
    extent: null,
  } as unknown as JobPaths;

  it('is the moves by depth and the chunks that are done: the cached layer draws them together or the chunks as they come', () => {
    // 600 moves done: two full chunks (512) in the layer, the rest is the live layer's
    const scene = { paths, done: 600, showRapids: true };
    const whole: string[] = [];
    drawJobLayer(recorder(whole), vp, scene, colors);
    const base: string[] = [];
    drawJobBase(recorder(base), vp, scene, colors);
    const chunks: string[] = [];
    drawDoneChunks(recorder(chunks), vp, paths, colors, 0, 2);
    const strokesOf = (log: string[]) =>
      log.filter((l) => l.startsWith('stroke(')).map((l) => l.slice(7, -1));
    expect(strokesOf(whole)).toEqual(['rapid', 'd0', 'd1', 'd2', 'd3', 'd4', 'c0', 'c1']);
    expect(strokesOf(base)).toEqual(['rapid', 'd0', 'd1', 'd2', 'd3', 'd4']);
    expect(strokesOf(chunks)).toEqual(['c0', 'c1']);
  });

  it('adds chunk by chunk what is done next – each at the width and colour of the done moves, from the defaults of a canvas', () => {
    const log: string[] = [];
    drawDoneChunks(recorder(log), vp, paths, colors, 1, 3);
    expect(log.filter((l) => l.startsWith('stroke(')).map((l) => l.slice(7, -1))).toEqual([
      'c1',
      'c2',
    ]);
    expect(log).toContain('strokeStyle=DONE');
    expect(log).toContain('lineWidth=1');
    expect(log).toContain('lineJoin=bevel');
    expect(log).toContain('lineCap=butt');
    expect(log).toContain('globalAlpha=1');
    // nothing to add: nothing drawn
    const none: string[] = [];
    drawDoneChunks(recorder(none), vp, paths, colors, 2, 2);
    expect(none).toEqual([]);
  });

  it('is nothing without a job', () => {
    const log: string[] = [];
    drawJobLayer(recorder(log), vp, { paths: null, done: 0, showRapids: false }, colors);
    drawJobBase(recorder(log), vp, { paths: null, showRapids: false }, colors);
    expect(log).toEqual([]);
  });

  it('keeps the rapids out unless they are shown', () => {
    const log: string[] = [];
    drawJobBase(recorder(log), vp, { paths, showRapids: false }, colors);
    expect(log.filter((l) => l.startsWith('stroke(')).map((l) => l.slice(7, -1))).toEqual([
      'd0',
      'd1',
      'd2',
      'd3',
      'd4',
    ]);
  });
});

// a cache that is not a LayerCache would not type-check as one; the table takes the real class
void (null as unknown as LayerCache);
