import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  drawTable,
  luminanceOf,
  needsRim,
  PHANTOM,
  RIM,
  type Colors,
  type DrawingStatic,
  type Scene,
  type TableLayers,
  type Viewport,
} from '../src/render/draw';
import type { LayerCache } from '../src/render/layer';

/**
 * The rim of the drawn line and of the line of the result where a photo of the board lies under the table and the lines are light
 * (the dark theme): a stroke of the table's ground under the line, so the line reads over any wood. 2 px per mm, so n px is n / 2.
 */

const vp: Viewport = { width: 200, height: 200, dpr: 1, scale: 2, originX: 0, originY: 200 };
const groups = { a: '#a', b: '#b', c: '#c', d: '#d' };
/** The stage's two themes, plain hex as the tokens are */
const dark: Colors = {
  bg: '#12151b',
  grid: '#1',
  gridMajor: '#2',
  axis: '#3',
  rapid: '#4',
  air: '#5',
  danger: '#6',
  done: '#7',
  current: '#8',
  tool: '#e8eaed',
  live: '#9',
  text: '#10',
  axisX: 'AXISX',
  axisY: 'AXISY',
  axisZ: 'AXISZ',
  groups,
};
const light: Colors = { ...dark, bg: '#ffffff', tool: '#14171c' };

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

function recorder(log: string[]) {
  return new Proxy(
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
}

/** A cache that says the key it was asked for and draws what it is given into a log of its own */
class FakeLayer {
  asked: string[] = [];
  log: string[] = [];
  release() {}
  paint(
    ctx: CanvasRenderingContext2D,
    view: Viewport,
    key: string,
    _moving: boolean,
    render: (layer: CanvasRenderingContext2D, vp: Viewport) => void,
  ) {
    this.asked.push(key);
    render(recorder(this.log), view);
    return true;
  }
}

const PHOTOS = {} as NonNullable<Scene['photos']>;
const draw = (scene: Partial<Scene>, colors: Colors, layers?: TableLayers) => {
  const log: string[] = [];
  drawTable(recorder(log), vp, { workspace: null, ...scene }, colors, false, layers);
  return log;
};
const strokes = (log: string[], name: string) =>
  log.flatMap((l, i) => (l === `stroke(${name})` ? [i] : []));
const last = (log: string[], at: number, prefix: string) =>
  log
    .slice(0, at)
    .filter((l) => l.startsWith(prefix))
    .pop();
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
const statics = (heavy = false): DrawingStatic => ({
  shapes: {
    id: 7,
    outline: path('rest'),
    back: path('rest-back'),
    hidden: null,
    colored: [],
    result: path('rest-result'),
  },
  tabs: { id: 3, bars: [] },
  heavy,
});

const saved = (globalThis as { Path2D?: unknown }).Path2D;
beforeEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = Named;
});
afterEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = saved;
});

describe('which colours want a rim: the lines are lighter than the ground', () => {
  it('reads the luminance of plain hex, short or long, either case: white 1, black 0, the sRGB steps in between', () => {
    expect(luminanceOf('#ffffff')).toBeCloseTo(1, 12);
    expect(luminanceOf('#FFF')).toBeCloseTo(1, 12);
    expect(luminanceOf('#000')).toBe(0);
    expect(luminanceOf(' #000000 ')).toBe(0);
    // 0.2126 R + 0.7152 G + 0.0722 B of the linear values: one channel each
    expect(luminanceOf('#ff0000')).toBeCloseTo(0.2126, 6);
    expect(luminanceOf('#00ff00')).toBeCloseTo(0.7152, 6);
    expect(luminanceOf('#0000ff')).toBeCloseTo(0.0722, 6);
    // the two halves of the transfer curve: 0x0a / 255 = 0.039 is on the straight piece, 0x80 on the power
    expect(luminanceOf('#0a0a0a')).toBeCloseTo(10 / 255 / 12.92, 6);
    expect(luminanceOf('#808080')).toBeCloseTo(((128 / 255 + 0.055) / 1.055) ** 2.4, 6);
    // #abc is #aabbcc
    expect(luminanceOf('#abc')).toBeCloseTo(luminanceOf('#aabbcc'), 12);
  });

  it('is NaN for anything that is not plain hex – a canvas colour the code cannot read', () => {
    for (const color of [
      'TOOL',
      'rgb(1,2,3)',
      '#12',
      '#12345',
      '#1234567',
      '#ggg',
      '',
      'color-mix(in oklch, red, blue)',
    ]) {
      expect(luminanceOf(color), color).toBeNaN();
    }
  });

  it('wants one in the dark theme, none in the light one, none where the colours are the same or unknown', () => {
    expect(needsRim(dark)).toBe(true);
    expect(needsRim(light)).toBe(false);
    expect(needsRim({ tool: '#808080', bg: '#808080' })).toBe(false);
    expect(needsRim({ tool: 'TOOL', bg: 'BG' })).toBe(false);
    expect(needsRim({ tool: '#ffffff', bg: 'BG' })).toBe(false);
  });

  it('is the same pair of tokens that theme.css has: the dark ground and the light line', () => {
    // (the numbers of `--stage-bg` and `--stage-text` in both themes – a test that moves with them holds nothing)
    expect(needsRim({ tool: '#e8eaed', bg: '#12151b' })).toBe(true);
    expect(needsRim({ tool: '#14171c', bg: '#ffffff' })).toBe(false);
  });
});

describe('where the rim is drawn', () => {
  it('is 1.5 px beyond the line on each side: the line is 1 px, the rim 4 px – the colour groups’ own', () => {
    expect(RIM).toBe(1.5);
    const log = draw({ photos: PHOTOS, drawing: path('plain') }, dark);
    const [rim, line] = strokes(log, 'plain');
    expect(strokes(log, 'plain')).toHaveLength(2);
    expect(last(log, rim!, 'strokeStyle=')).toBe(`strokeStyle=${dark.bg}`);
    expect(last(log, rim!, 'lineWidth=')).toBe('lineWidth=2'); // 4 px at 2 px per mm
    expect(last(log, line!, 'strokeStyle=')).toBe(`strokeStyle=${dark.tool}`);
    expect(last(log, line!, 'lineWidth=')).toBe('lineWidth=0.5'); // 1 px
  });

  it('has none without a photo, nor in the light theme: the line is the one stroke it was', () => {
    expect(strokes(draw({ drawing: path('plain') }, dark), 'plain')).toHaveLength(1);
    expect(strokes(draw({ photos: PHOTOS, drawing: path('plain') }, light), 'plain')).toHaveLength(
      1,
    );
    expect(strokes(draw({ photos: null, drawing: path('plain') }, dark), 'plain')).toHaveLength(1);
    // … and the whole log is what it was with no photo: a photo in the light theme changes nothing at all
    const scene = {
      drawing: path('plain'),
      drawingBack: path('back'),
      drawingResult: path('result'),
      drawingStatic: statics(),
      drawingSelected: selected,
    };
    expect(draw({ ...scene, photos: PHOTOS }, light)).toEqual(draw(scene, light));
  });

  it('is under the dashed back too, with the back’s pattern made wider at both ends', () => {
    const log = draw({ photos: PHOTOS, drawingBack: path('back') }, dark);
    const [rim, line] = strokes(log, 'back');
    // 5 and 4 px: the dash 3 px longer and the gap 3 px shorter, but never closed: 8 and 1 – and started 1.5 px early
    expect(last(log, rim!, 'setLineDash(')).toBe(told([8, 1]));
    expect(last(log, rim!, 'lineDashOffset=')).toBe('lineDashOffset=0.75');
    expect(last(log, line!, 'setLineDash(')).toBe(told([5, 4]));
    // the dash and its offset are put away after the rim
    expect(log.slice(rim! + 1, line!)).toContain('setLineDash()');
    expect(log.slice(rim! + 1, line!)).toContain('lineDashOffset=0');
  });

  it('is under the line of the result: the phantom pattern widened – the dashes 3 px longer, the gaps at most 0.5 px', () => {
    const log = draw({ photos: PHOTOS, drawingStatic: statics() }, dark);
    const [rim, line] = strokes(log, 'rest-result');
    expect(last(log, rim!, 'strokeStyle=')).toBe(`strokeStyle=${dark.bg}`);
    expect(last(log, rim!, 'lineWidth=')).toBe('lineWidth=2.25'); // 1.5 + 2 × 1.5 px
    expect(last(log, rim!, 'setLineDash(')).toBe(told([13, 0.5, 4.5, 0.5, 4.5, 0.5]));
    expect(last(log, rim!, 'lineDashOffset=')).toBe('lineDashOffset=0.75');
    expect(last(log, line!, 'setLineDash(')).toBe(told(PHANTOM));
    expect(last(log, line!, 'strokeStyle=')).toBe(`strokeStyle=${dark.tool}`);
    // the pattern of every other line is not the rim's: the widened phantom has the phantom's six numbers and is under it alone
    expect(log.filter((l) => l === told([13, 0.5, 4.5, 0.5, 4.5, 0.5]))).toHaveLength(1);
  });

  it('is stroked with bevels and puts the round join back: the lines after it are round as they were', () => {
    const log = draw({ photos: PHOTOS, drawingStatic: statics() }, dark);
    for (const name of ['rest', 'rest-back', 'rest-result']) {
      const [rim, line] = strokes(log, name);
      expect(last(log, rim!, 'lineJoin='), name).toBe('lineJoin=bevel');
      expect(last(log, line!, 'lineJoin='), name).toBe('lineJoin=round');
    }
  });

  it('lies under every line of its set: no rim is drawn over a line of the same parts', () => {
    const log = draw({ photos: PHOTOS, drawingStatic: statics() }, dark);
    const rims = ['rest', 'rest-back', 'rest-result'].map((n) => strokes(log, n)[0]!);
    const lines = ['rest', 'rest-back', 'rest-result'].map((n) => strokes(log, n)[1]!);
    expect(Math.max(...rims)).toBeLessThan(Math.min(...lines));
  });

  it('the selected parts’ result: the rim lies under their selection line, the line over it – the rim never wipes the violet', () => {
    const log = draw(
      {
        photos: PHOTOS,
        drawing: path('plain'),
        drawingResult: path('own'),
        drawingSelected: selected,
      },
      dark,
    );
    const [rim, line] = strokes(log, 'own');
    const [chosen] = strokes(log, 'selected');
    expect(strokes(log, 'own')).toHaveLength(2);
    expect(rim).toBeLessThan(chosen!);
    expect(line).toBeGreaterThan(chosen!);
    expect(last(log, rim!, 'strokeStyle=')).toBe(`strokeStyle=${dark.bg}`);
    expect(last(log, rim!, 'lineWidth=')).toBe('lineWidth=2.25');
    expect(last(log, line!, 'strokeStyle=')).toBe(`strokeStyle=${dark.tool}`);
    // the selection's own line is not rimmed: it is violet and 2.5 px
    expect(strokes(log, 'selected')).toHaveLength(1);
  });

  it('is not drawn for hidden parts, which are faint by design, nor under a part with a colour: it has its own', () => {
    const log = draw(
      {
        photos: PHOTOS,
        drawingHidden: path('hidden'),
        drawingColored: [{ color: 'a', front: path('front-a'), back: null }],
      },
      dark,
    );
    expect(strokes(log, 'hidden')).toHaveLength(1);
    // the colour group's rim is the one it always had: 5 px of the ground under 2 px of the colour
    expect(strokes(log, 'front-a')).toHaveLength(2);
    expect(log).toContain('lineWidth=2.5');
  });

  it('puts no dash or offset behind: what is drawn next starts from none', () => {
    const log = draw({ photos: PHOTOS, drawingStatic: statics(), drawingSelected: selected }, dark);
    const lastDash = log
      .map((l, i) => [l, i] as const)
      .filter(([l]) => l.startsWith('setLineDash(') && l !== 'setLineDash()');
    expect(lastDash.length).toBeGreaterThan(0);
    // after each dash that is set, it is cleared before the next stroke that is not dashed
    for (const [, i] of lastDash) {
      const next = log.slice(i).findIndex((l) => l === 'setLineDash()');
      expect(next, `after ${log[i]}`).toBeGreaterThan(0);
    }
    const offsets = log.filter((l) => l.startsWith('lineDashOffset='));
    expect(offsets.filter((l) => l !== 'lineDashOffset=0').length).toBe(
      offsets.filter((l) => l === 'lineDashOffset=0').length,
    );
  });
});

describe('the bitmap of the rest of the drawing', () => {
  const layers = () => {
    const shapes = new FakeLayer();
    const tabs = new FakeLayer();
    return {
      shapes,
      tabs,
      layers: { shapes, tabs, moving: false } as unknown as TableLayers & { shapes: LayerCache },
    };
  };

  it('is asked for by the number of what it is made from, and by that and the rim once a photo lies under it – a first picture makes it anew', () => {
    const plain = layers();
    draw({ drawingStatic: statics(true) }, dark, plain.layers);
    expect(plain.shapes.asked).toEqual(['7']);
    const photo = layers();
    draw({ photos: PHOTOS, drawingStatic: statics(true) }, dark, photo.layers);
    expect(photo.shapes.asked).toEqual(['7r']);
    // the tabs' bitmap has no rim: its key is the number
    expect(photo.tabs.asked).toEqual([]);
    // the light theme has no rim and so no new key: the bitmap is the one it was
    const bright = layers();
    draw({ photos: PHOTOS, drawingStatic: statics(true) }, light, bright.layers);
    expect(bright.shapes.asked).toEqual(['7']);
  });

  it('is drawn with the rim inside, like the straight table: the same strokes in the same order', () => {
    const { shapes, layers: cache } = layers();
    draw({ photos: PHOTOS, drawingStatic: statics(true) }, dark, cache);
    const straight = draw({ photos: PHOTOS, drawingStatic: statics(false) }, dark);
    // what the bitmap's own canvas was told is what the straight table's context was told for the rest's lines
    const rest = straight.filter((l) => l.startsWith('stroke(rest'));
    expect(shapes.log.filter((l) => l.startsWith('stroke(rest'))).toEqual(rest);
    expect(rest).toEqual([
      'stroke(rest)',
      'stroke(rest-back)',
      'stroke(rest-result)',
      'stroke(rest)',
      'stroke(rest-back)',
      'stroke(rest-result)',
    ]);
  });
});
