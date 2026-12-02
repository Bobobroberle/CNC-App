import { IDENTITY } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  copySeen,
  drawGhosts,
  drawTable,
  ghostsInside,
  ghostsSeen,
  viewRect,
  type Colors,
  type Ghosts,
  type Viewport,
} from '../src/render/draw';

/** 2 px per mm, the origin of the table at the lower left of a 200 × 200 view: the table in view is 0…100 × 0…100 mm */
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
  rect(...a: number[]) {
    log.push(`path.rect(${a.join(',')})`);
  }
}

/** What the canvas was told, in order – the paths' own rects too */
let log: string[] = [];
function recorder() {
  log = [];
  return new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args: unknown[]) =>
          log.push(
            `${String(name)}(${args.map((a) => (a instanceof FakePath ? 'PATH' : a)).join(',')})`,
          ),
      set: (_, name, value) => {
        log.push(`${String(name)}=${value}`);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
}

const outline = new FakePath() as unknown as Path2D;
const ghosts = (offsets: { x: number; y: number }[], own: Partial<Ghosts> = {}): Ghosts => ({
  outline,
  box: { minU: 0, maxU: 10, minV: 0, maxV: 10 },
  offsets,
  extent: { minU: 0, maxU: 300, minV: 0, maxV: 10 },
  ...own,
});

describe('the ghosts of a raster on the table', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  it('strokes the one outline at each copy – dashed, thin, in the selection colour – and moves by the step between them', () => {
    const ctx = recorder();
    drawGhosts(
      ctx,
      vp,
      ghosts([
        { x: 30, y: 0 },
        { x: 60, y: 20 },
        { x: 60, y: 50 },
      ]),
      colors,
    );
    const strokes = log.filter((l) => l.startsWith('stroke(')).length;
    expect(strokes).toBe(3);
    expect(log.filter((l) => l.startsWith('translate('))).toEqual([
      'translate(30,0)',
      'translate(30,20)',
      'translate(0,30)',
    ]);
    // the colour of the selection – never the cut's – dashed 5 px on, 4 px off in world units at 2 px per mm, 1.25 px wide
    expect(log).toContain('strokeStyle=SELECT');
    expect(log).toContain('setLineDash(2.5,2)');
    expect(log).toContain('lineWidth=0.625');
    // the dash is taken off again and the world is set again for what comes after
    const lastDash = log.map((l) => l.startsWith('setLineDash(')).lastIndexOf(true);
    expect(log[lastDash]).toBe('setLineDash()');
    expect(log.at(-1)).toBe('setTransform(2,0,0,-2,0,200)');
  });

  it('leaves out a copy that lies wholly out of view, and keeps one that reaches in – with the width of the line as margin', () => {
    const ctx = recorder();
    drawGhosts(
      ctx,
      vp,
      ghosts([
        { x: 300, y: 0 }, // far right
        { x: -50, y: 0 }, // left of the view: the box ends at −40
        { x: 95, y: 0 }, // reaches in
        { x: 101, y: 0 }, // 1 mm beyond the edge: inside the margin of 1.5 mm
        { x: 103, y: 0 }, // beyond it
        { x: 0, y: 150 }, // above
        { x: 0, y: -20 }, // below the view: the box ends at −10
        { x: 20, y: 95 }, // reaches in at the top
      ]),
      colors,
    );
    expect(log.filter((l) => l.startsWith('stroke(')).length).toBe(3);
    expect(log.filter((l) => l.startsWith('translate('))).toEqual([
      'translate(95,0)',
      'translate(6,0)',
      'translate(-81,95)',
    ]);
  });

  it('draws the boxes of the copies in view as one path where there is no outline', () => {
    const ctx = recorder();
    drawGhosts(
      ctx,
      vp,
      ghosts(
        [
          { x: 30, y: 0 },
          { x: 300, y: 0 },
          { x: 60, y: 40 },
        ],
        { outline: null },
      ),
      colors,
    );
    expect(log.filter((l) => l.startsWith('path.rect('))).toEqual([
      'path.rect(30,0,10,10)',
      'path.rect(60,40,10,10)',
    ]);
    // one stroke for all of them, no moving about
    expect(log.filter((l) => l.startsWith('stroke(')).length).toBe(1);
    expect(log.some((l) => l.startsWith('translate('))).toBe(false);
    expect(log).toContain('strokeStyle=SELECT');
  });

  it('strokes nothing for copies that are all out of view', () => {
    const ctx = recorder();
    drawGhosts(ctx, vp, ghosts([{ x: 500, y: 500 }]), colors);
    expect(log.some((l) => l.startsWith('stroke('))).toBe(false);
    const boxes = recorder();
    drawGhosts(boxes, vp, ghosts([{ x: 500, y: 500 }], { outline: null }), colors);
    expect(log.some((l) => l.startsWith('path.rect('))).toBe(false);
  });

  it('is drawn with the table, under the selection: the original’s line is the one that reads first', () => {
    const ctx = recorder();
    drawTable(
      ctx,
      vp,
      {
        workspace: null,
        drawingPreview: ghosts([{ x: 30, y: 0 }]),
        drawingSelected: {
          outline: new FakePath() as unknown as Path2D,
          box: { minU: 0, maxU: 10, minV: 0, maxV: 10 },
          frame: { m: IDENTITY, box: { minX: 0, minY: 0, maxX: 10, maxY: 10 }, own: true },
          handles: false,
        },
      },
      colors,
      false,
    );
    const ghost = log.indexOf('translate(30,0)');
    // the selection's line: the selection colour at 2.5 px
    const selected = log.indexOf('lineWidth=1.25');
    expect(ghost).toBeGreaterThan(0);
    expect(selected).toBeGreaterThan(ghost);
    // and without ghosts nothing of it is drawn
    const bare = recorder();
    drawTable(bare, vp, { workspace: null, drawingPreview: null }, colors, false);
    expect(log.some((l) => l.startsWith('translate('))).toBe(false);
  });
});

describe('whether the copies of a raster can be seen', () => {
  it('reads what is in view from the viewport: world coordinates, y up', () => {
    expect(viewRect(vp)).toEqual({ left: 0, right: 100, top: 100, bottom: 0 });
    // zoomed in and moved: 4 px per mm, the lower left of the view at (20, 5) mm
    expect(
      viewRect({ width: 400, height: 200, dpr: 1, scale: 4, originX: -80, originY: 220 }),
    ).toEqual({ left: 20, right: 120, top: 55, bottom: 5 });
  });

  it('is a copy whose box reaches into the view, with the margin it is given', () => {
    const view = viewRect(vp);
    const box = { minU: 0, maxU: 10, minV: 0, maxV: 10 };
    expect(copySeen(box, { x: 50, y: 50 }, view, 0)).toBe(true);
    expect(copySeen(box, { x: 100, y: 0 }, view, 0)).toBe(true); // touching the edge
    expect(copySeen(box, { x: 100.5, y: 0 }, view, 0)).toBe(false);
    expect(copySeen(box, { x: 100.5, y: 0 }, view, 1)).toBe(true);
    expect(copySeen(box, { x: -10.5, y: 0 }, view, 0)).toBe(false);
    expect(copySeen(box, { x: 0, y: 100.5 }, view, 0)).toBe(false);
    expect(copySeen(box, { x: 0, y: -10.5 }, view, 0)).toBe(false);
    expect(copySeen(box, { x: -10, y: -10 }, view, 0)).toBe(true);
  });

  it('asks the copies only – the original is in view anyway – and none in view means the table goes out to them', () => {
    expect(
      ghostsSeen(
        ghosts([
          { x: 300, y: 0 },
          { x: 60, y: 20 },
        ]),
        vp,
      ),
    ).toBe(true);
    expect(
      ghostsSeen(
        ghosts([
          { x: 300, y: 0 },
          { x: 0, y: 500 },
        ]),
        vp,
      ),
    ).toBe(false);
    expect(ghostsSeen(ghosts([]), vp)).toBe(false);
    // the box of boxes-only ghosts is the same
    expect(ghostsSeen(ghosts([{ x: 95, y: 95 }], { outline: null }), vp)).toBe(true);
  });

  it('asks too whether the whole raster lies in view – the edges count as in', () => {
    const inside = (extent: { minU: number; maxU: number; minV: number; maxV: number }) =>
      ghostsInside(ghosts([{ x: 30, y: 0 }], { extent }), vp);
    expect(inside({ minU: 0, maxU: 100, minV: 0, maxV: 100 })).toBe(true);
    expect(inside({ minU: 10, maxU: 60, minV: 20, maxV: 30 })).toBe(true);
    expect(inside({ minU: -1, maxU: 60, minV: 20, maxV: 30 })).toBe(false);
    expect(inside({ minU: 10, maxU: 101, minV: 20, maxV: 30 })).toBe(false);
    expect(inside({ minU: 10, maxU: 60, minV: -1, maxV: 30 })).toBe(false);
    expect(inside({ minU: 10, maxU: 60, minV: 20, maxV: 101 })).toBe(false);
  });
});
