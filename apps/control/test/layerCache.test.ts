// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Viewport } from '../src/render/draw';
import {
  LayerCache,
  MAX_LAYER_PIXELS,
  MIN_MARGIN,
  SLOW_WINDOW,
  SLOW_FRAME_MS,
  ZOOM_PAUSE_MS,
  zoomFrames,
} from '../src/render/layer';

// The bitmap cache of the table's layers: when a bitmap is drawn, when it is only moved or scaled over the view, and
// what is added to it. A canvas that writes down what it is told stands for the real one (jsdom has none).

/** What each canvas of the test was told, by the canvas */
let logs: Map<HTMLCanvasElement, string[]>;
/** The destination: what was drawn onto it */
let dest: string[];

function recorder(log: string[], target?: HTMLCanvasElement) {
  const state: Record<string, unknown> = { imageSmoothingEnabled: true };
  return new Proxy(state, {
    get: (s, name) => {
      if (name in s) return s[name as string];
      if (name === 'canvas') return target;
      return (...args: unknown[]) => log.push(`${String(name)}(${args.join(',')})`);
    },
    set: (s, name, value) => {
      s[name as string] = value;
      log.push(`${String(name)}=${value}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const vp = (own: Partial<Viewport> = {}): Viewport => ({
  width: 200,
  height: 100,
  dpr: 1,
  scale: 2,
  originX: 10,
  originY: 90,
  ...own,
});

/** The bitmap's own canvas: the one the cache made */
const bitmap = () => [...logs.keys()][0]!;
const rendersOf = () => (logs.get(bitmap()) ?? []).filter((l) => l.startsWith('clearRect('));
const blits = () => dest.filter((l) => l.startsWith('drawImage('));

beforeEach(() => {
  logs = new Map();
  dest = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    const log: string[] = logs.get(this) ?? [];
    logs.set(this, log);
    return recorder(log, this) as never;
  } as never);
});
afterEach(() => vi.restoreAllMocks());

const paint = (
  cache: LayerCache,
  view: Viewport,
  options: { key?: string; moving?: boolean; draw?: () => void } = {},
  more?: Parameters<LayerCache['paint']>[5],
) => {
  const ctx = recorder(dest);
  return cache.paint(
    ctx,
    view,
    options.key ?? 'k',
    options.moving ?? false,
    () => options.draw?.(),
    more,
  );
};

describe('a layer without a margin (the job’s, as it was)', () => {
  it('draws once, and again when what it is made from changes', () => {
    const cache = new LayerCache();
    expect(paint(cache, vp())).toBe(true);
    expect(paint(cache, vp())).toBe(false);
    expect(paint(cache, vp(), { key: 'other' })).toBe(true);
    expect(cache.renders).toBe(2);
    // the bitmap is the size of the view and lands on the corner
    expect(bitmap().width).toBe(200);
    expect(blits().at(-1)).toBe('drawImage([object HTMLCanvasElement],0,0,200,100)');
  });

  it('shows a bare strip while it moves and draws again at a third of the view, and again when the view rests', () => {
    const cache = new LayerCache();
    paint(cache, vp());
    // 30 px of 200: moved, not drawn again – and the strip it leaves is bare
    expect(paint(cache, vp({ originX: 40 }), { moving: true })).toBe(false);
    // 70 px: past a third
    expect(paint(cache, vp({ originX: 80 }), { moving: true })).toBe(true);
    // at rest after a shift: drawn again on the exact place
    paint(cache, vp({ originX: 80 }), { moving: true });
    expect(paint(cache, vp({ originX: 81 }), { moving: false })).toBe(true);
  });

  it('is drawn again at once when the bitmap would have to be scaled too far', () => {
    const cache = new LayerCache();
    paint(cache, vp());
    expect(paint(cache, vp({ scale: 2 * 5 }), { moving: true })).toBe(true);
  });
});

describe('a layer with a margin', () => {
  const margin = { margin: 0.25, strict: true, scale: [0.5, 2] as const };

  it('covers the view and a quarter of it on each side, in whole device pixels', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp({ dpr: 2.25 }), {
      draw: () => undefined,
    });
    // 200 × 2.25 = 450 device px wide, 225 high: a quarter is 112.5 → 113 and 56.25 → 56
    expect(bitmap().width).toBe(450 + 2 * 113);
    expect(bitmap().height).toBe(225 + 2 * 56);
    // it lands with its margin outside the view, on whole pixels
    expect(blits().at(-1)).toContain(',-113,-56,676,337)');
  });

  it('draws what it is given in the viewport of the bitmap: the view with its margin around it', () => {
    const cache = new LayerCache(margin);
    const seen: Viewport[] = [];
    cache.paint(recorder(dest), vp(), 'k', false, (_layer, own) => seen.push(own));
    expect(seen[0]).toMatchObject({ width: 300, height: 150, originX: 60, originY: 115, scale: 2 });
  });

  it('is moved over the view with no bare strip, and not drawn again when the view rests', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    // 40 px to the right: inside the 50 px of margin
    expect(paint(cache, vp({ originX: 50 }), { moving: true })).toBe(false);
    // … on whole device pixels (the bitmap's corner is at −50 + 40 = −10 px across, −25 down)
    expect(blits().at(-1)).toBe('drawImage([object HTMLCanvasElement],-10,-25,300,150)');
    // lifted: the view rests, the bitmap is what is shown – no drawing
    expect(paint(cache, vp({ originX: 50 }), { moving: false })).toBe(false);
    expect(cache.renders).toBe(1);
  });

  it('rounds a move to whole device pixels – a copy, not a picture laid across them', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    paint(cache, vp({ originX: 10.4, originY: 90.6 }), { moving: true });
    // the corner would lie at −49.6 across and −24.4 down
    expect(blits().at(-1)).toBe('drawImage([object HTMLCanvasElement],-50,-24,300,150)');
  });

  it('is drawn again at once when the view leaves it – a strict layer never shows a bare strip', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    // 60 px: beyond the 50 of the margin
    expect(paint(cache, vp({ originX: 70 }), { moving: true })).toBe(true);
    expect(cache.renders).toBe(2);
  });

  it('that is not strict shows the strip, as the layer without a margin does, beyond its margin', () => {
    const cache = new LayerCache({ margin: 0.25 });
    paint(cache, vp());
    // 55 px: past the margin (a strip of 5 px is bare) but under a third of the view
    expect(paint(cache, vp({ originX: 65 }), { moving: true })).toBe(false);
    // … and at rest there it is drawn again
    expect(paint(cache, vp({ originX: 65 }), { moving: false })).toBe(true);
  });

  it('is scaled while the view zooms and drawn again when it rests', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    // zooming out by 30 % about a point: the bitmap (300 × 150, origin 60, 115) still covers the 200 × 100 view
    const zoomed = vp({ scale: 1.4, originX: 37, originY: 78 });
    expect(paint(cache, zoomed, { moving: true })).toBe(false);
    expect(blits().at(-1)).toBe('drawImage([object HTMLCanvasElement],-5,-2.5,210,105)');
    expect(paint(cache, zoomed, { moving: false })).toBe(true);
  });

  it('is drawn again beyond the range of zoom it is scaled over', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    expect(paint(cache, vp({ scale: 2 * 2.5 }), { moving: true })).toBe(true);
  });

  it('gets the margin that fits where the bitmap would be larger than a canvas may be – a view too big for any gets none', () => {
    // 3 400 × 2 200 device px is 7.5 M: with a quarter on each side 16.8 M – over the limit. A margin of 18 % fits
    const cache = new LayerCache(margin);
    paint(cache, vp({ width: 3400, height: 2200 }));
    expect(bitmap().width).toBeGreaterThan(3400);
    // (a pixel more or less on each side by rounding)
    expect(bitmap().width * bitmap().height).toBeLessThan(MAX_LAYER_PIXELS * 1.001);
    expect(bitmap().width * bitmap().height).toBeGreaterThan(MAX_LAYER_PIXELS * 0.98);
    // 4 000 × 3 000 is 12 M: no room for a margin worth having
    expect(MAX_LAYER_PIXELS / (4000 * 3000)).toBeLessThan((1 + 2 * MIN_MARGIN) ** 2);
    logs.clear();
    paint(new LayerCache(margin), vp({ width: 4000, height: 3000 }));
    expect(bitmap().width).toBe(4000);
    expect(bitmap().height).toBe(3000);
  });

  it('that has no margin – the view is too big – moves like the job’s layer: shifted, not drawn again at every step', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp({ width: 4000, height: 3000 }));
    // 10 px to the side while the view moves: the strip it leaves is bare, the layer is not drawn again
    expect(paint(cache, vp({ width: 4000, height: 3000, originX: 20 }), { moving: true })).toBe(
      false,
    );
    expect(cache.renders).toBe(1);
    // … and at rest it is drawn on the exact place
    expect(paint(cache, vp({ width: 4000, height: 3000, originX: 20 }), { moving: false })).toBe(
      true,
    );
  });

  it('does nothing for a stage without room', () => {
    const cache = new LayerCache(margin);
    expect(paint(cache, vp({ width: 0 }))).toBe(false);
    expect(logs.size).toBe(0);
  });

  it('is drawn anew when it is asked for with another margin (another size)', () => {
    const cache = new LayerCache();
    paint(cache, vp());
    expect(paint(cache, vp(), {}, { margin: 0.25 })).toBe(true);
    expect(bitmap().width).toBe(300);
    expect(paint(cache, vp(), {}, { margin: 0.25 })).toBe(false);
  });

  it('starts every drawing from the defaults of a canvas: what the last one set is not the next one’s', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    paint(cache, vp(), { key: 'other' });
    const log = logs.get(bitmap())!;
    const calls = log.filter((l) => /^(save|restore)\(/.test(l));
    expect(calls).toEqual(['save()', 'restore()', 'save()', 'restore()']);
    // and the bitmap is cleared, not reallocated, when it is the same size
    expect(log.filter((l) => l.startsWith('clearRect(')).length).toBe(2);
  });
});

describe('what is added to a layer', () => {
  const margin = { margin: 0.25, strict: true } as const;
  const piece =
    (log: string[]) => (_l: CanvasRenderingContext2D, own: Viewport, from: number, to: number) =>
      log.push(`${from}-${to}@${own.originX}`);

  it('is drawn with the layer the first time, and only the new pieces after that – on the bitmap, in its own viewport', () => {
    const added: string[] = [];
    const cache = new LayerCache(margin);
    paint(cache, vp(), {}, { appended: { count: 3, draw: piece(added) } });
    expect(added).toEqual(['0-3@60']);
    // two more pieces come: the layer is not drawn again, even though the view has moved (inside the margin)
    paint(
      cache,
      vp({ originX: 30 }),
      { moving: true },
      { appended: { count: 5, draw: piece(added) } },
    );
    expect(added).toEqual(['0-3@60', '3-5@60']);
    expect(cache.renders).toBe(1);
    // the same count again adds nothing
    paint(
      cache,
      vp({ originX: 30 }),
      { moving: true },
      { appended: { count: 5, draw: piece(added) } },
    );
    expect(added).toHaveLength(2);
  });

  it('is drawn anew, all of it, when there are fewer pieces than the bitmap holds – the job started over', () => {
    const added: string[] = [];
    const cache = new LayerCache(margin);
    paint(cache, vp(), {}, { appended: { count: 4, draw: piece(added) } });
    paint(cache, vp(), {}, { appended: { count: 2, draw: piece(added) } });
    expect(added).toEqual(['0-4@60', '0-2@60']);
    expect(cache.renders).toBe(2);
  });

  it('adds nothing where there is nothing to add, and the layer works without it', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp(), {}, { appended: { count: 0, draw: () => expect.unreachable() } });
    paint(cache, vp());
    expect(cache.renders).toBe(1);
  });
});

describe('a scaled copy', () => {
  const margin = { margin: 0.25, strict: true, scale: [0.5, 2] as const };
  let now = 1000;
  /** The browser's frames, waiting: callbacks of requestAnimationFrame */
  let frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    now = 1000;
    frames = [];
    zoomFrames.reset();
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  });
  afterEach(() => {
    zoomFrames.reset();
    vi.unstubAllGlobals();
  });

  const runFrame = () => {
    const due = frames;
    frames = [];
    for (const cb of due) cb(now);
  };
  /** One scaled copy: a wheel's notch, a finger's move */
  const copy = (cache: LayerCache, step: number) =>
    paint(cache, vp({ scale: 2 * (1 + step * 0.01), originX: 10, originY: 90 }), { moving: true });

  /** The page's frames, one after the other `gaps` ms apart; a scaled copy at each when `every` says so */
  const runGaps = (
    cache: LayerCache,
    gaps: number[],
    copyAt: (frame: number) => boolean = () => true,
  ) => {
    gaps.forEach((gap, i) => {
      now += gap;
      if (copyAt(i)) copy(cache, i + 1);
      runFrame();
    });
  };
  const steady = (n: number, gap = 16.7) => Array.from({ length: n }, () => gap);
  const smoothing = () => dest.filter((l) => l.startsWith('imageSmoothingEnabled='));

  it('is smoothed – at a frame rate that holds', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    runGaps(cache, steady(40));
    expect(smoothing()).toEqual([]);
    expect(zoomFrames.slow).toBe(false);
    expect(zoomFrames.frames).toBeGreaterThan(30);
  });

  it('is smoothed when a frame took two, or a pause of the page took long, among the ones that hold – no reason to stop', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    const gaps = steady(60);
    gaps[12] = 33.3;
    gaps[40] = 120;
    gaps[41] = 50;
    runGaps(cache, gaps);
    expect(zoomFrames.slow).toBe(false);
    expect(smoothing()).toEqual([]);
  });

  it('is not smoothed at the notches of a mouse wheel, however far apart they are – the page’s frames are what count', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    // a copy every 100 ms (every 6th frame), the frames in between come at 60 Hz
    runGaps(cache, steady(60), (i) => i % 6 === 0);
    expect(smoothing()).toEqual([]);
    expect(zoomFrames.slow).toBe(false);
    // (the same at a notch every 30 ms)
    runGaps(cache, steady(40), (i) => i % 2 === 0);
    expect(smoothing()).toEqual([]);
  });

  it('is not smoothed any more once the page’s frames average more than the budget – for the rest of that zoom', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    // a canvas drawn in software: every frame takes two
    runGaps(cache, steady(30, 33.3));
    expect(zoomFrames.slow).toBe(true);
    const log = smoothing();
    expect(log.length).toBeGreaterThan(0);
    expect(log.slice(0, 2)).toEqual(['imageSmoothingEnabled=false', 'imageSmoothingEnabled=true']);
    // not before it had looked at a window of frames
    const firstFalse = dest.findIndex((l) => l === 'imageSmoothingEnabled=false');
    const copiesBefore = dest.slice(0, firstFalse).filter((l) => l.startsWith('drawImage(')).length;
    expect(copiesBefore).toBeGreaterThanOrEqual(SLOW_WINDOW - 1);
    expect(SLOW_FRAME_MS).toBeLessThan(33);
    // and a frame that holds in between does not bring it back inside this zoom
    runGaps(cache, steady(4));
    expect(zoomFrames.slow).toBe(true);
  });

  it('is not smoothed where every second frame takes two – the average is over the budget', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    runGaps(
      cache,
      Array.from({ length: 30 }, (_, i) => (i % 2 ? 33.3 : 16.7)),
    );
    expect(zoomFrames.slow).toBe(true);
  });

  it('is judged anew at the next zoom', () => {
    const cache = new LayerCache(margin);
    paint(cache, vp());
    runGaps(cache, steady(30, 33.3));
    expect(zoomFrames.slow).toBe(true);
    // the zoom is over: a pause longer than a zoom's, the frames stop being watched
    runGaps(cache, steady(Math.ceil((ZOOM_PAUSE_MS + 100) / 16.7)), () => false);
    const before = smoothing().length;
    // another zoom, at 60 Hz
    runGaps(cache, steady(30));
    expect(zoomFrames.slow).toBe(false);
    expect(smoothing().length).toBe(before);
  });
});

describe('a layer that is given back', () => {
  it('frees its bitmap, and is drawn anew the next time', () => {
    const cache = new LayerCache({ margin: 0.25, strict: true });
    paint(cache, vp());
    const canvas = bitmap();
    cache.release();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    // nothing to free twice
    cache.release();
    expect(paint(cache, vp())).toBe(true);
    expect(cache.renders).toBe(2);
    // a layer that never drew has nothing to give back
    new LayerCache().release();
  });
});
