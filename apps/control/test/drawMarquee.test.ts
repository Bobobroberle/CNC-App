import { IDENTITY } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { drawOverlay, drawTable, type Colors, type Scene, type Viewport } from '../src/render/draw';

/** 2 px per mm, the origin of the table at the lower left of a 200 × 200 view */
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

class FakePath {
  moveTo() {}
  lineTo() {}
  arc() {}
  closePath() {}
}

/** A canvas that writes down what it is told, and measures every text 40 px wide */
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

const paths = {
  project: () => [0, 0] as [number, number],
  rapid: new FakePath(),
  depth: [],
  chunks: [],
  chunkSize: 256,
  extent: null,
};
const overlay = (own: Partial<Scene>) =>
  ({
    paths,
    segments: [],
    done: 0,
    current: null,
    showRapids: true,
    surfaceZ: 0,
    tool: null,
    live: null,
    toolDiameter: 6,
    workspace: null,
    ...own,
  }) as unknown as Scene;

describe('what the table draws while a frame is drawn across it', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  /** In mm on the table: x 20…70, y 30…80 – on screen x 40…140, y 40…140 at 2 px per mm */
  const frame = { minU: 20, maxU: 70, minV: 30, maxV: 80 };

  it('draws the frame as a light wash and a dashed line in the selection colour – as it always did', () => {
    const { ctx, log } = recorder();
    drawTable(ctx, vp, { workspace: null, drawingMarquee: frame }, colors, false);
    expect(log).toContain('fillRect(20,30,50,50)');
    expect(log).toContain('strokeRect(20,30,50,50)');
    expect(log.filter((l) => l.startsWith('fillStyle=')).pop()).toBe('fillStyle=SELECT');
    expect(log.filter((l) => l.startsWith('strokeStyle=')).pop()).toBe('strokeStyle=SELECT');
  });

  /** A path the recorder can name: `stroke(HITS)` says which was stroked */
  class Named extends FakePath {
    override toString() {
      return 'HITS';
    }
  }

  it('draws the outline of what it would take solid, in the selection colour, over the frame – and only when there is one', () => {
    const hits = new Named() as unknown as Path2D;
    const { ctx, log } = recorder();
    drawTable(
      ctx,
      vp,
      { workspace: null, drawingMarquee: frame, drawingMarqueeHits: hits },
      colors,
      false,
    );
    const at = log.indexOf('stroke(HITS)');
    expect(at).toBeGreaterThan(log.indexOf('strokeRect(20,30,50,50)'));
    const before = log.slice(0, at);
    expect(before.filter((l) => l.startsWith('strokeStyle=')).pop()).toBe('strokeStyle=SELECT');
    // solid (the dashes of the frame are reset before) and bolder than the part's own line – 2.5 px in world units
    expect(before.filter((l) => l.startsWith('setLineDash(')).pop()).toBe('setLineDash()');
    expect(before.filter((l) => l.startsWith('lineWidth=')).pop()).toBe('lineWidth=1.25');
    // none: nothing but the frame
    const none = recorder();
    drawTable(none.ctx, vp, { workspace: null, drawingMarquee: frame }, colors, false);
    expect(none.log).not.toContain('stroke(HITS)');
    // and without the frame itself nothing is drawn of them either (a frame that is gone takes its hits with it)
    const gone = recorder();
    drawTable(
      gone.ctx,
      vp,
      { workspace: null, drawingMarquee: null, drawingMarqueeHits: hits },
      colors,
      false,
    );
    expect(gone.log).not.toContain('stroke(HITS)');
  });

  it('says how many it would take, above the middle of the frame’s upper side, in the text colour', () => {
    const { ctx, log } = recorder();
    drawOverlay(
      ctx,
      vp,
      overlay({ drawingMarquee: frame, drawingMarqueeLabel: '3 Teile' }),
      colors,
    );
    const text = log.find((l) => l.startsWith('fillText(3 Teile'))!;
    expect(text).toBeDefined();
    const [, x, y] = /fillText\(3 Teile,([\d.]+),([\d.]+)\)/.exec(text)!.map(Number);
    // the middle of the upper side is x = 2 · 45 = 90, y = 200 − 2 · 80 = 40: the words (40 px wide, in a 52 px tag) start
    // 6 px inside the tag's left edge, and the tag stands above the side
    expect(x!).toBeCloseTo(90 - 52 / 2 + 6, 5);
    expect(y!).toBeLessThan(40);
    expect(log.filter((l) => l.startsWith('font=')).pop()).toContain('JetBrains Mono');
    expect(log.filter((l) => l.startsWith('fillStyle=')).pop()).toBe('fillStyle=TOOL');
  });

  it('keeps the count in the picture, and says nothing where there is no frame or no words', () => {
    const edge = recorder();
    drawOverlay(
      edge.ctx,
      vp,
      overlay({
        drawingMarquee: { minU: -50, maxU: -10, minV: 90, maxV: 130 },
        drawingMarqueeLabel: 'Kein Teil',
      }),
      colors,
    );
    const at = /fillText\(Kein Teil,([\d.]+),([\d.]+)\)/.exec(
      edge.log.find((l) => l.startsWith('fillText(Kein Teil'))!,
    )!;
    expect(Number(at[1])).toBeGreaterThanOrEqual(4);
    expect(Number(at[2])).toBeGreaterThanOrEqual(4);
    for (const own of [{ drawingMarqueeLabel: '1 Teil' }, { drawingMarquee: frame }]) {
      const { ctx, log } = recorder();
      drawOverlay(ctx, vp, overlay(own), colors);
      expect(log.some((l) => l.startsWith('fillText('))).toBe(false);
    }
  });
});
