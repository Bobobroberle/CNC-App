import { interpret } from '@lowrider/gcode-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  drawOverlay,
  drawToolMark,
  type Colors,
  type Scene,
  type Viewport,
} from '../src/render/draw';
import {
  drawLive,
  drawProgress,
  frameBox,
  LiveLayer,
  markerBox,
  type LiveScene,
} from '../src/render/live';

// The live layer (`render/live.ts`): the machine's marker and the camera's frame on a canvas of their own. What a status report
// makes the table do is this and nothing else – the tests hold what it paints (the marker is what the overlay of the table
// painted before it moved here), the rectangle it asks for and that the next paint clears that rectangle and no more.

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

/** A path that tells what was traced into it – `stroke(path)` shows in the log of the canvas as its commands */
class FakePath {
  private commands: string[] = [];
  moveTo(x: number, y: number) {
    this.commands.push(`M${x},${y}`);
  }
  lineTo(x: number, y: number) {
    this.commands.push(`L${x},${y}`);
  }
  arc() {}
  closePath() {}
  toString() {
    return `[${this.commands.join(' ')}]`;
  }
}
const had = (globalThis as { Path2D?: unknown }).Path2D;
beforeEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = FakePath;
});
afterEach(() => {
  (globalThis as { Path2D?: unknown }).Path2D = had;
});

/** A canvas that writes down what it is told */
function recorder() {
  const log: string[] = [];
  const ctx = new Proxy(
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
  return { ctx, log };
}

const at = { x: 10, y: 20, z: 5, a: 0 };
const scene = (own: Partial<LiveScene> = {}): LiveScene => ({
  at,
  project: (p) => [p.x, p.y],
  toolDiameter: 6,
  surfaceZ: 0,
  footprint: null,
  progress: null,
  ...own,
});

describe('the marker of a tool position', () => {
  it('is a ring the size of the cutter with a cross through it – the world transform, round joins', () => {
    const { ctx, log } = recorder();
    drawToolMark(ctx, vp, (p) => [p.x, p.y], at, 6, 'RED', false);
    expect(log).toEqual([
      'setTransform(2,0,0,-2,0,200)',
      'lineJoin=round',
      'lineCap=round',
      'beginPath()',
      // the cutter is 6 mm: the ring is 3 mm round the point (10, 20)
      'arc(10,20,3,0,6.283185307179586)',
      'strokeStyle=RED',
      'lineWidth=1',
      'stroke()',
      'beginPath()',
      'moveTo(7,20)',
      'lineTo(13,20)',
      'moveTo(10,17)',
      'lineTo(10,23)',
      'stroke()',
    ]);
  });

  it('never goes under 4 px, however small the cutter, and a wash fills the simulated tool', () => {
    const { ctx, log } = recorder();
    drawToolMark(ctx, vp, (p) => [p.x, p.y], at, 1, 'BLUE', true);
    // 4 px at 2 px per mm are 2 mm
    expect(log).toContain('arc(10,20,2,0,6.283185307179586)');
    expect(
      log.slice(log.indexOf('arc(10,20,2,0,6.283185307179586)') + 1, log.indexOf('stroke()')),
    ).toEqual([
      'globalAlpha=0.18',
      'fillStyle=BLUE',
      'fill()',
      'globalAlpha=1',
      'strokeStyle=BLUE',
      'lineWidth=1',
    ]);
  });

  it("is what the table's overlay paints for the simulated tool, call for call", () => {
    const paths = {
      project: (p: { x: number; y: number }) => [p.x, p.y] as [number, number],
      rapid: {},
      depth: [],
      chunks: [],
      chunkSize: 256,
      extent: null,
    };
    const overlay = recorder();
    drawOverlay(
      overlay.ctx,
      vp,
      {
        paths,
        segments: [],
        done: 0,
        current: null,
        showRapids: true,
        surfaceZ: 0,
        tool: at,
        live: null,
        toolDiameter: 6,
        workspace: null,
      } as unknown as Scene,
      colors,
    );
    const mark = recorder();
    drawToolMark(mark.ctx, vp, (p) => [p.x, p.y], at, 6, 'TOOL', true);
    // the overlay paints the tool with exactly these calls, one after the other
    const joined = overlay.log.join('\n');
    expect(joined).toContain(mark.log.slice(3).join('\n'));
  });
});

describe('what the live layer paints', () => {
  it("the machine's marker in its colour, red as soon as it is in the material", () => {
    const above = recorder();
    drawLive(above.ctx, vp, scene(), colors);
    expect(above.log).toContain('strokeStyle=SELECT');
    expect(above.log).not.toContain('strokeStyle=CUT');
    const inside = recorder();
    drawLive(inside.ctx, vp, scene({ at: { ...at, z: -1 } }), colors);
    expect(inside.log).toContain('strokeStyle=CUT');
    expect(inside.log).not.toContain('strokeStyle=SELECT');
    // at the surface itself it is not in the material yet (a hair of tolerance)
    const level = recorder();
    drawLive(level.ctx, vp, scene({ at: { ...at, z: 0 } }), colors);
    expect(level.log).toContain('strokeStyle=SELECT');
  });

  it('the camera\'s frame after the marker: a closed polygon, 2 px, the colour of "now"', () => {
    const { ctx, log } = recorder();
    drawLive(
      ctx,
      vp,
      scene({
        footprint: [
          [0, 0],
          [40, 0],
          [40, 30],
          [0, 30],
        ],
      }),
      colors,
    );
    const frame = log.slice(log.lastIndexOf('beginPath()'));
    expect(frame).toEqual([
      'beginPath()',
      'moveTo(0,0)',
      'lineTo(40,0)',
      'lineTo(40,30)',
      'lineTo(0,30)',
      'closePath()',
      'strokeStyle=CURRENT',
      'lineWidth=1',
      'stroke()',
    ]);
    // the world transform is set before the polygon, also where there is no marker
    const alone = recorder();
    drawLive(
      alone.ctx,
      vp,
      scene({
        at: null,
        footprint: [
          [0, 0],
          [40, 0],
        ],
      }),
      colors,
    );
    expect(alone.log[0]).toBe('setTransform(2,0,0,-2,0,200)');
    expect(alone.log).not.toContain('arc(10,20,3,0,6.283185307179586)');
  });

  it('nothing at all without a machine and without a frame – and a frame of one corner is none', () => {
    const { ctx, log } = recorder();
    drawLive(ctx, vp, scene({ at: null, footprint: [[1, 1]] }), colors);
    expect(log).toEqual([]);
  });
});

describe('a marker that is drawn on the way to the reported place (the glide)', () => {
  const drawn = { x: 4, y: 20, z: 5, a: 0 };

  it('is painted at the drawn place, and nothing is left at the reported one', () => {
    const { ctx, log } = recorder();
    drawLive(ctx, vp, scene({ at: { ...at, x: 10 }, drawn }), colors);
    expect(log).toContain('arc(4,20,3,0,6.283185307179586)');
    expect(log.some((l) => l.startsWith('arc(10,'))).toBe(false);
    // without a drawn place, the reported one (every older caller)
    const plain = recorder();
    drawLive(plain.ctx, vp, scene({ at: { ...at, x: 10 } }), colors);
    expect(plain.log).toContain('arc(10,20,3,0,6.283185307179586)');
    const nulled = recorder();
    drawLive(nulled.ctx, vp, scene({ at: { ...at, x: 10 }, drawn: null }), colors);
    expect(nulled.log).toContain('arc(10,20,3,0,6.283185307179586)');
  });

  it('is red by the REPORTED height: the glide never holds the warning back, and never raises one the report does not make', () => {
    const into = recorder();
    // drawn still above the material, the report is in it
    drawLive(into.ctx, vp, scene({ at: { ...at, z: -1 }, drawn: { ...drawn, z: 5 } }), colors);
    expect(into.log).toContain('strokeStyle=CUT');
    expect(into.log).not.toContain('strokeStyle=SELECT');
    // drawn already below the surface on the way up, the report is above it
    const out = recorder();
    drawLive(out.ctx, vp, scene({ at: { ...at, z: 5 }, drawn: { ...drawn, z: -1 } }), colors);
    expect(out.log).toContain('strokeStyle=SELECT');
    expect(out.log).not.toContain('strokeStyle=CUT');
  });

  it('takes its room where it is drawn – and the room the layer says it took is that', () => {
    const where = markerBox(vp, scene({ at: { ...at, x: 90 }, drawn }))!;
    expect(where).toEqual(markerBox(vp, scene({ at: drawn }))!);
    const { ctx } = recorder();
    expect(drawLive(ctx, vp, scene({ at: { ...at, x: 90 }, drawn }), colors)).toEqual(where);
  });
});

describe('the room the layer takes', () => {
  it('the marker with its strokes: the ring or the cross, whichever reaches further, and a margin', () => {
    // a 6 mm cutter at 2 px per mm: the ring is 6 px round the point (20, 160) on the screen, the cross 6 px – plus the bleed
    const box = markerBox(vp, scene())!;
    expect(box).toEqual({ x0: 20 - 10, y0: 160 - 10, x1: 20 + 10, y1: 160 + 10 });
    // a big cutter at a high zoom: the ring is larger than the cross
    const zoomed = markerBox({ ...vp, scale: 10, originX: 0, originY: 200 }, scene())!;
    expect(zoomed.x1 - zoomed.x0).toBe(2 * (30 + 4));
  });

  it("the camera's frame: one rectangle round all its corners", () => {
    const box = frameBox(vp, [
      [0, 0],
      [80, 0],
      [80, 60],
      [0, 60],
    ])!;
    expect(box).toEqual({ x0: -4, y0: 200 - 120 - 4, x1: 160 + 4, y1: 204 });
  });

  it('none where nothing is painted', () => {
    expect(markerBox(vp, scene({ at: null }))).toBeNull();
    expect(frameBox(vp, null)).toBeNull();
    expect(frameBox(vp, [[3, 3]])).toBeNull();
  });

  it('what drawLive says it took is the union of what it painted', () => {
    const { ctx } = recorder();
    const frame: [number, number][] = [
      [0, 0],
      [80, 0],
    ];
    // the marker (10, 20) is at the screen's (20, 160), 10 px each way; the frame lies along the screen's y = 200, 4 px each way
    expect(drawLive(ctx, vp, scene({ footprint: frame }), colors)).toEqual({
      x0: -4,
      y0: 150,
      x1: 164,
      y1: 204,
    });
    expect(drawLive(ctx, vp, scene({ at: null }), colors)).toBeNull();
  });
});

describe('how far the job has come', () => {
  // five cut moves along X, one rapid, one more cut: the job of a part
  const { segments } = interpret(
    'G21 G90\nG0 X0 Y0 Z5\nG1 Z-1 F300\nG1 X10 F600\nG1 X20\nG1 X30\nG0 Z5\nG0 X40\nG1 Z-1\nG1 X50\n',
  );
  const cuts = segments.map((s, i) => [i, s.motion !== 'rapid' && !s.machineCoordinates] as const);

  const progress = (own: Partial<NonNullable<LiveScene['progress']>>) => ({
    segments,
    done: 0,
    chunkSize: 256,
    current: null,
    ...own,
  });
  const project = (p: { x: number; y: number }) => [p.x, p.y] as [number, number];

  it('the moves done in the colour of "done", the move it is on in the colour of "now" – as the table\'s overlay painted them', () => {
    const { ctx, log } = recorder();
    const upTo = 5;
    drawProgress(
      ctx,
      vp,
      project,
      progress({ done: upTo, current: { index: upTo, t: 0 } }),
      colors,
    );
    // setTransform + round joins, then the done moves (cuts only: the rapid at index 0 and the plunge are in it as they are cuts)
    expect(log.slice(0, 3)).toEqual([
      'setTransform(2,0,0,-2,0,200)',
      'lineJoin=round',
      'lineCap=round',
    ]);
    const strokes = log.filter((l) => l.startsWith('stroke('));
    expect(strokes).toHaveLength(2);
    expect(log).toContain('strokeStyle=DONE');
    expect(log).toContain('strokeStyle=CURRENT');
    // widths: 2 px and 3 px at 2 px per mm
    expect(log).toContain('lineWidth=1');
    expect(log).toContain('lineWidth=1.5');
    // the done path holds the moves 0…4 that are cut; the current one is the fifth, whole
    const doneIndexes = cuts.filter(([i, cut]) => i < upTo && cut).length;
    expect(strokes[0]!.split('M').length - 1).toBe(doneIndexes);
  });

  it('only what lies beyond the last full chunk – the layer of the table holds the chunks below', () => {
    const { ctx, log } = recorder();
    // a chunk of two moves: done = 5 means the layer holds 0…3 and this paints the move 4 only
    drawProgress(ctx, vp, project, progress({ done: 5, chunkSize: 2, current: null }), colors);
    const strokes = log.filter((l) => l.startsWith('stroke('));
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.split('M').length - 1).toBe(cuts[4]![1] ? 1 : 0);
    expect(log).not.toContain('strokeStyle=CURRENT');
  });

  it('the part of the current move that is behind the machine goes with the done ones, up to t', () => {
    const { ctx, log } = recorder();
    // the machine is on the move 3 (X10 → X20), half-way
    const i = segments.findIndex((s) => s.from.x === 10 && s.to.x === 20);
    drawProgress(ctx, vp, project, progress({ done: i, current: { index: i, t: 0.5 } }), colors);
    const first = log.find((l) => l.startsWith('stroke('))!;
    expect(first).toContain('M10,0');
    expect(first).toContain('L15,0');
    expect(first).not.toContain('L20,0');
  });

  it('a job that has not begun: only the first move is lit; with nothing cut yet there is no green', () => {
    const { ctx, log } = recorder();
    const box = drawProgress(ctx, vp, project, progress({ current: { index: 0, t: 0 } }), colors);
    expect(box).not.toBeNull();
    expect(log).not.toContain('strokeStyle=DONE');
    expect(log).toContain('strokeStyle=CURRENT');
  });

  it('paints nothing – and takes no room – without a move to be on and nothing done', () => {
    const { ctx, log } = recorder();
    expect(drawProgress(ctx, vp, project, progress({ current: null }), colors)).toBeNull();
    expect(log.some((l) => l.startsWith('stroke('))).toBe(false);
    // a move beyond the end of the job (the track is ahead of a job that was replaced) is none to be on
    expect(
      drawProgress(ctx, vp, project, progress({ done: 0, current: { index: 99, t: 0 } }), colors),
    ).toBeNull();
  });

  it('a move in machine coordinates is no part of the picture, a rapid is no cut', () => {
    const { segments: g53 } = interpret('G21 G90\nG53 G0 Z0\nG0 X5\nG1 X20 F100\n');
    const { ctx, log } = recorder();
    drawProgress(
      ctx,
      vp,
      project,
      { segments: g53, done: 3, chunkSize: 256, current: { index: 0, t: 0 } },
      colors,
    );
    // the move 0 is in machine coordinates (no highlight), the move 1 a rapid, the move 2 a cut: one green stroke
    expect(log).not.toContain('strokeStyle=CURRENT');
    expect(log.filter((l) => l.startsWith('stroke('))).toHaveLength(1);
    expect(log).toContain('strokeStyle=DONE');
  });

  it('is what the overlay of the table painted for it before the layer took it over, stroke for stroke', () => {
    const upTo = 5;
    const overlayLog = recorder();
    drawOverlay(
      overlayLog.ctx,
      vp,
      {
        paths: { project, rapid: {}, depth: [], chunks: [], chunkSize: 256, extent: null },
        segments,
        done: upTo,
        current: { index: upTo, t: 0.5 },
        showRapids: true,
        surfaceZ: 0,
        tool: null,
        live: null,
        toolDiameter: 6,
        workspace: null,
      } as unknown as Scene,
      colors,
    );
    const layerLog = recorder();
    drawProgress(
      layerLog.ctx,
      vp,
      project,
      progress({ done: upTo, current: { index: upTo, t: 0.5 } }),
      colors,
    );
    // what each of them strokes, and in which colour and width
    const drawn = (log: string[]) =>
      log.filter((l) => /^(stroke\(|strokeStyle=|lineWidth=)/.test(l)).join('\n');
    expect(drawn(layerLog.log)).toBe(drawn(overlayLog.log));
    expect(drawn(layerLog.log)).toContain('strokeStyle=DONE');
  });

  it('is painted first by the layer, under the marker, and the room it takes is in what the layer clears', () => {
    const { ctx, log } = recorder();
    const box = drawLive(
      ctx,
      vp,
      scene({ progress: progress({ done: 5, current: { index: 5, t: 0 } }) }),
      colors,
    )!;
    expect(log.indexOf('strokeStyle=DONE')).toBeLessThan(log.indexOf('strokeStyle=SELECT'));
    // the job runs from x = 0 to x = 30 at y = 0 (screen y 200): the box has all of it and the marker at (10, 20)
    expect(box.x0).toBeLessThanOrEqual(0);
    expect(box.x1).toBeGreaterThanOrEqual(60);
    expect(box.y1).toBeGreaterThanOrEqual(200);
  });
});

describe('the canvas of the layer', () => {
  /** A canvas element: the size, and the recorder as its 2D context (null: none) */
  function fakeCanvas(withContext = true) {
    const { ctx, log } = recorder();
    const canvas = {
      width: 0,
      height: 0,
      getContext: (kind: string) => (withContext && kind === '2d' ? ctx : null),
    } as unknown as HTMLCanvasElement;
    return { canvas, log };
  }

  it('sizes itself to the table picture (the pixels of the screen) and paints', () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    expect(layer.paint(canvas, { ...vp, dpr: 2 }, scene(), colors)).toBe(true);
    expect([canvas.width, canvas.height]).toEqual([400, 400]);
    // a fresh canvas is clear: nothing is cleared
    expect(log.some((l) => l.startsWith('clearRect'))).toBe(false);
    expect(log).toContain('strokeStyle=SELECT');
  });

  it('clears the rectangle it painted last time – that one and no more – and paints the new place', () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    layer.paint(canvas, vp, scene(), colors);
    log.length = 0;
    // the machine moved 50 mm along X: 100 px
    layer.paint(canvas, vp, scene({ at: { ...at, x: 60 } }), colors);
    // the first box was (10, 150)–(30, 170): the screen px are 1:1 here, one more at each side
    expect(log.slice(0, 2)).toEqual(['setTransform(1,0,0,1,0,0)', 'clearRect(9,149,22,22)']);
    expect(log).toContain('arc(60,20,3,0,6.283185307179586)');
    // the rectangle is a few hundred px², not the 200 × 200 of the picture
    const [, , w, h] = /clearRect\((\d+),(\d+),(\d+),(\d+)\)/
      .exec(log[1]!)!
      .slice(1)
      .map(Number) as number[];
    expect(w! * h!).toBeLessThan(0.02 * 200 * 200);
  });

  it("a frame that stays where it is is cleared as it is painted again – the camera's polygon is in the rectangle", () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    const frame: [number, number][] = [
      [0, 0],
      [80, 0],
      [80, 60],
      [0, 60],
    ];
    layer.paint(canvas, vp, scene({ footprint: frame }), colors);
    log.length = 0;
    layer.paint(canvas, vp, scene({ footprint: frame }), colors);
    // −4 … 164 across, 76 … 204 down, a pixel more each way
    expect(log[1]).toBe('clearRect(-5,75,170,130)');
  });

  it('with the machine gone: the marker is cleared and nothing is painted', () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    layer.paint(canvas, vp, scene(), colors);
    log.length = 0;
    expect(layer.paint(canvas, vp, null, colors)).toBe(true);
    expect(log.filter((l) => l.startsWith('clearRect'))).toHaveLength(1);
    expect(log.some((l) => l.startsWith('arc'))).toBe(false);
    // …and again: there is nothing left to clear
    log.length = 0;
    layer.paint(canvas, vp, null, colors);
    expect(log).toEqual([]);
  });

  it('a marker beyond the picture is painted like any – the canvas clips it – and cleared the next time', () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    layer.paint(canvas, vp, scene({ at: { ...at, x: 500 } }), colors);
    expect(log).toContain('arc(500,20,3,0,6.283185307179586)');
    log.length = 0;
    layer.paint(canvas, vp, scene(), colors);
    // the rectangle it stood in: 10 px round the screen's (1000, 160)
    expect(log.filter((l) => l.startsWith('clearRect'))).toEqual(['clearRect(989,149,22,22)']);
  });

  it('a resized picture reallocates the canvas, which clears it: nothing is cleared by hand', () => {
    const { canvas, log } = fakeCanvas();
    const layer = new LiveLayer();
    layer.paint(canvas, vp, scene(), colors);
    log.length = 0;
    layer.paint(canvas, { ...vp, width: 300 }, scene(), colors);
    expect(canvas.width).toBe(300);
    expect(log.some((l) => l.startsWith('clearRect'))).toBe(false);
    expect(log).toContain('strokeStyle=SELECT');
  });

  it('says so where the browser gives no 2D context', () => {
    const { canvas } = fakeCanvas(false);
    expect(new LiveLayer().paint(canvas, vp, scene(), colors)).toBe(false);
  });
});
