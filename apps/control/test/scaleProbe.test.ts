import { describe, expect, it, vi } from 'vitest';
import type { CameraCalibration, Point } from '../src/lib/camera';
import {
  MAX_EXTRA_LOOKS,
  scaleProbe,
  type Look,
  type ProbeDeps,
  type ProbeInput,
  type ProbeResult,
} from '../src/lib/scaleProbe';
import { decideScale } from '../src/lib/scanScale';
import { plainTable, renderFrame, world, type Table } from './synthetic';

// the synthetic renders and the searches are slow under the coverage run (several workers, instrumented): the default 5 s is not enough
vi.setConfig({ testTimeout: 120_000 });

/** The camera of the operator's recording: 1920 × 1080 read at k = 1/3 */
const CAL: CameraCalibration = {
  offsetX: -69.98079299594573,
  offsetY: -21.79763792060897,
  pxPerMm: 18.290823325462103,
  rotation: -179.57922726173365,
};
const K = 1 / 3;
const READ = { width: 640, height: 360 };
const INPUT: ProbeInput = {
  points: [
    { x: 60, y: 60 },
    { x: 260, y: 60 },
    { x: 260, y: 200 },
    { x: 60, y: 200 },
  ],
  video: false,
  readable: true,
  frame: { ...READ, k: K },
};

interface Env {
  /** real px/mm of the surface over the calibrated one */
  scale?: number;
  table?: Table;
  /**
   * What the machine really does against what it REPORTS (the report is the commanded place): kx, ky are travel ratios from
   * where it started (a steps/mm that is off), play a constant offset of the real place
   */
  mech?: { kx?: number; ky?: number; play?: Point };
  /** The machine ends at the stop number `i` this far (mm) from where it was sent – and REPORTS where it really is */
  err?: (stop: number) => Point;
  moveOk?: (n: number) => boolean;
  /** replaces what look number `j` at stop `i` sees: an offset (mm, along X) of the place it shows, or null for no picture, or 'plain' */
  script?: (stop: number, j: number) => number | null | 'plain' | undefined;
  /** cancel after this many calls of any dependency have completed */
  cancelAfter?: number;
  input?: Partial<ProbeInput>;
  /** Noise on every picture (grey levels) – each look its own */
  noise?: number;
}

/** noise-free pictures by place: the same place is the same picture (the cancel runs repeat the same stops) */
const cache = new Map<string, ReturnType<typeof renderFrame>>();

function run(env: Env = {}) {
  const calls = {
    moves: [] as Point[],
    looks: 0,
    turns: 0,
    deps: 0,
    keeps: [] as number[],
    notes: [] as string[],
    /** the dependency calls in the order they were made */
    log: [] as string[],
  };
  let pos: Point = { x: 0, y: 0 };
  let reported: Point = { x: 0, y: 0 };
  let origin: Point | null = null;
  let stop = -1;
  let look = 0;
  let cancelFlag = false;
  const tick = () => {
    calls.deps++;
    if (env.cancelAfter !== undefined && calls.deps >= env.cancelAfter) cancelFlag = true;
  };
  const truth = { ...CAL, pxPerMm: CAL.pxPerMm * K * (env.scale ?? 1) };
  const deps: ProbeDeps = {
    cal: CAL,
    async move(spindle) {
      calls.moves.push(spindle);
      calls.log.push('move');
      stop++;
      look = 0;
      const ok = env.moveOk ? env.moveOk(calls.moves.length - 1) : true;
      tick();
      if (!ok) return false;
      origin ??= spindle;
      const m = env.mech ?? {};
      const e = env.err?.(stop) ?? { x: 0, y: 0 };
      reported = { x: spindle.x + e.x, y: spindle.y + e.y };
      pos = {
        x: origin.x + (reported.x - origin.x) * (m.kx ?? 1) + (m.play?.x ?? 0),
        y: origin.y + (reported.y - origin.y) * (m.ky ?? 1) + (m.play?.y ?? 0),
      };
      return true;
    },
    async look(first): Promise<Look | null> {
      const j = look++;
      calls.looks++;
      calls.log.push('look');
      tick();
      const s = env.script?.(stop, j);
      if (s === null) return null;
      const at = { x: pos.x + (typeof s === 'number' ? s : 0), y: pos.y };
      const table = s === 'plain' ? plainTable : (env.table ?? world);
      const cached = env.noise ? undefined : cache.get(`${truth.pxPerMm}|${at.x}|${at.y}|${s}`);
      const frame =
        cached ??
        renderFrame(
          truth,
          at,
          READ,
          { vignette: 0.3, noise: env.noise, seed: 100 + calls.looks },
          table,
        );
      if (!env.noise && !cached) cache.set(`${truth.pxPerMm}|${at.x}|${at.y}|${s}`, frame);
      void first;
      return { read: { frame, k: K }, spindle: reported };
    },
    cancelled: () => cancelFlag,
    async turn() {
      calls.turns++;
      calls.log.push('turn');
      tick();
    },
    keep(_look, i) {
      calls.keeps.push(i);
      return `probe/${i}.jpg`;
    },
    note(kind) {
      calls.notes.push(kind);
    },
  };
  return scaleProbe({ ...INPUT, ...env.input }, deps).then((r) => ({ r, calls }));
}

const s = (r: ProbeResult, axis: 'x' | 'y') => r.axes[axis].reading.s;

describe('the probe on a synthetic table', () => {
  it('both axes: three stops, X and Y measured, 0.68 within 1 %', async () => {
    const { r, calls } = await run({ scale: 0.68 });
    expect(r.end).toBe('done');
    expect(calls.moves).toHaveLength(3);
    expect(r.stops.map((x) => x.state)).toEqual(['steady', 'steady', 'steady']);
    expect(Math.abs(s(r, 'x')! / 0.68 - 1)).toBeLessThan(0.01);
    expect(Math.abs(s(r, 'y')! / 0.68 - 1)).toBeLessThan(0.01);
    // the stops are the plan's, and the spindle goes to the stop minus the camera's offset
    expect(calls.moves[0]!.x).toBeCloseTo(r.plan!.stops[0]!.x - CAL.offsetX, 9);
    expect(calls.moves[0]!.y).toBeCloseTo(r.plan!.stops[0]!.y - CAL.offsetY, 9);
    // the picture that stands for each stop is kept for the recording, and nothing else
    expect(calls.keeps).toEqual([0, 1, 2]);
    expect(r.stops.map((x) => x.trace)).toEqual(['probe/0.jpg', 'probe/1.jpg', 'probe/2.jpg']);
    expect(r.stops.every((x) => x.looks === 2)).toBe(true);
    expect(r.axes.x.answerable![1]).toBeGreaterThan(1.4);
    expect(calls.notes).toEqual(['probe-stop', 'probe-stop', 'probe-stop']);
  });

  it('X only: a plan with no room along Y has two stops', async () => {
    const { r, calls } = await run({
      scale: 0.68,
      input: {
        points: [
          { x: 60, y: 100 },
          { x: 260, y: 103 },
        ],
      },
    });
    expect(r.end).toBe('done');
    expect(calls.moves).toHaveLength(2);
    expect(Math.abs(s(r, 'x')! / 0.68 - 1)).toBeLessThan(0.01);
    expect(r.axes.y.reading).toEqual({ s: null, reason: 'room' });
  });

  it('Y only', async () => {
    const { r, calls } = await run({
      scale: 1.11,
      input: {
        points: [
          { x: 100, y: 60 },
          { x: 103, y: 260 },
        ],
      },
    });
    expect(calls.moves).toHaveLength(2);
    expect(Math.abs(s(r, 'y')! / 1.11 - 1)).toBeLessThan(0.01);
    expect(r.axes.x.reading).toEqual({ s: null, reason: 'room' });
  });

  it('axes that disagree about the scale give no factor (a machine that travels another distance along Y)', async () => {
    // true px/mm 0.68, but the machine's Y travel is 10 % longer than it reports (it reports the commanded place): Y reads 0.75
    const { r } = await run({ scale: 0.68, mech: { ky: 1.1 } });
    expect(s(r, 'x')!).toBeCloseTo(0.68, 1);
    expect(s(r, 'y')!).toBeGreaterThan(0.72);
    expect(decideScale(r.axes.x.reading, r.axes.y.reading).reason).toBe('disagree');
  });

  it('a picture still on its way: the later look becomes the earlier and one more is taken', async () => {
    const { r, calls } = await run({
      scale: 0.7,
      // at the first stop the first look still shows a place 3 mm off (the picture is on its way), the next two are right
      script: (stop, j) => (stop === 0 && j === 0 ? 3 : undefined),
    });
    expect(r.stops[0]!.state).toBe('steady');
    expect(r.stops[0]!.looks).toBe(3);
    expect(calls.looks).toBe(7);
    expect(Math.abs(s(r, 'x')! / 0.7 - 1)).toBeLessThan(0.01);
  });

  it('a picture that never comes to rest: unsteady after four looks, every pair using the stop says so, the stops are all visited', async () => {
    const { r, calls } = await run({
      scale: 0.7,
      script: (stop, j) => (stop === 1 ? 2 + 2 * j : undefined),
    });
    expect(r.end).toBe('done');
    expect(calls.moves).toHaveLength(3);
    expect(r.stops[1]!.state).toBe('unsteady');
    // four pictures at most: the two and two more – the number itself is pinned here, the constant only names it
    expect(MAX_EXTRA_LOOKS).toBe(2);
    expect(r.stops[1]!.looks).toBe(4);
    expect(r.stops[1]!.spindle).toBeNull();
    expect(r.axes.x.reading).toEqual({ s: null, reason: 'unsteady' });
    expect(r.axes.y.reading).toEqual({ s: null, reason: 'unsteady' });
    // an unsteady picture is not kept
    expect(calls.keeps).toEqual([0, 2]);
  });

  it('a stop with nothing on the table is blank – accepted, and the pair refuses on its own', async () => {
    const { r, calls } = await run({
      scale: 0.7,
      script: (stop) => (stop === 0 ? 'plain' : undefined),
    });
    expect(r.stops[0]!.state).toBe('blank');
    expect(calls.moves).toHaveLength(3);
    expect(r.axes.x.reading.s).toBeNull();
    expect(r.axes.x.reading.reason).not.toBeNull();
    expect(r.axes.x.reading.reason).not.toBe('unsteady');
  });

  it('a look that gives no picture is "noframe" for the pairs that use it – the other stops are still visited', async () => {
    const { r, calls } = await run({
      script: (stop, j) => (stop === 1 && j === 0 ? null : undefined),
    });
    expect(calls.moves).toHaveLength(3);
    expect(r.stops[1]!.state).toBe('noframe');
    expect(r.axes.x.reading).toEqual({ s: null, reason: 'noframe' });
    expect(r.axes.y.reading).toEqual({ s: null, reason: 'noframe' });
    const second = await run({ script: (stop, j) => (stop === 2 && j === 1 ? null : undefined) });
    expect(second.r.stops[2]!.state).toBe('noframe');
    expect(second.r.axes.x.reading.s).not.toBeNull();
    expect(second.r.axes.y.reading.reason).toBe('noframe');
  });

  it('what the machine reported, not what was commanded, is the displacement', async () => {
    // true scale 1; the machine ends 0.3 mm beyond where it was sent at the second stop and REPORTS where it is: s = 1.
    // Worked out from the commanded hop (31.25 mm) it would read 1.0096 – the probe does not do that.
    const { r } = await run({
      scale: 1,
      err: (i) => (i === 1 ? { x: 0.3, y: 0 } : { x: 0, y: 0 }),
    });
    expect(Math.abs(s(r, 'x')! - 1)).toBeLessThan(0.004);
    // …and a machine that travels 1 % too far without saying so IS a scale of 1.01 (it cannot be told from one)
    const long = await run({ scale: 1, mech: { kx: 1.01 } });
    expect(s(long.r, 'x')!).toBeGreaterThan(1.004);
    expect(s(long.r, 'x')!).toBeLessThan(1.016);
  });

  it('the factor is exactly 1 for a true scale of 1 with the simulator’s mechanics errors and play', async () => {
    const { r } = await run({
      scale: 1,
      mech: { kx: 1.0015, ky: 0.9985, play: { x: 0.1, y: -0.1 } },
    });
    const d = decideScale(r.axes.x.reading, r.axes.y.reading);
    expect(d.inBand).toBe(true);
    expect(d.target).toBe(1);
    expect(Math.abs(d.measured! - 1)).toBeLessThan(0.02);
  });

  it('a camera late by almost a second at true scale 1: the factor is exactly 1', async () => {
    // the first look of each stop shows a place 2.5 mm off, the second 0.8 mm (the picture still arriving), then it is right:
    // two looks that differ are no pair, so a fourth look is taken and the last two are the same picture
    const { r } = await run({
      scale: 1,
      script: (_stop, j) => (j === 0 ? 2.5 : j === 1 ? 0.8 : undefined),
    });
    const d = decideScale(r.axes.x.reading, r.axes.y.reading);
    expect(r.stops.every((x) => x.state === 'steady' && x.looks === 4)).toBe(true);
    expect(d.target).toBe(1);
  });

  it('calls turn() between the slices of the estimator', async () => {
    const { calls } = await run({ scale: 0.7 });
    // a few hundred slices for two pairs, and one after every steadiness check
    expect(calls.turns).toBeGreaterThan(100);
  });

  it('gives the screen its turn after each picture is prepared and after the steadiness check – three turns between the last look of a stop and the next move', async () => {
    const { calls } = await run({ scale: 0.7 });
    // move, look, look, then the preparation of the first picture, of the second, and the check, each followed by a turn
    expect(calls.log.slice(0, 6)).toEqual(['move', 'look', 'look', 'turn', 'turn', 'turn']);
    const stops = calls.log.flatMap((e, i) => (e === 'move' ? [i] : []));
    for (const m of stops.slice(1))
      expect(calls.log.slice(m - 3, m)).toEqual(['turn', 'turn', 'turn']);
  });

  it('works on a noisy camera (sigma 4 grey levels: two looks of the same place are the same picture)', async () => {
    const { r } = await run({ scale: 0.7, noise: 4 });
    expect(r.stops.map((x) => x.state)).toEqual(['steady', 'steady', 'steady']);
    expect(Math.abs(s(r, 'x')! / 0.7 - 1)).toBeLessThan(0.02);
  });
});

describe('where the probe does not run, and where it ends', () => {
  it.each([
    ['a <video> picture', { video: true }, 'video'],
    ['a picture that cannot be read', { readable: false }, 'noframe'],
    ['a plan with nothing to measure over', { points: [{ x: 100, y: 100 }] }, 'room'],
    ['a plan that is empty', { points: [] }, 'room'],
  ] as const)('%s: nothing is moved, nothing is looked at', async (_n, input, reason) => {
    const { r, calls } = await run({ input });
    expect(r.end).toBe('skipped');
    expect(r.skipped).toBe(reason);
    expect(calls.moves).toHaveLength(0);
    expect(calls.looks).toBe(0);
    expect(calls.turns).toBe(0);
    expect(r.axes.x.reading).toEqual({ s: null, reason });
  });

  it.each([0, 1, 2])(
    'a move that fails at stop %i ends the probe as failed, with no further moves',
    async (n) => {
      const { r, calls } = await run({ moveOk: (i) => i !== n });
      expect(r.end).toBe('failed');
      expect(calls.moves).toHaveLength(n + 1);
      expect(r.stops).toHaveLength(n);
    },
  );

  it('the number of moves is the number of stops whatever the outcome', async () => {
    for (const env of [
      { scale: 0.7 },
      { scale: 1, table: plainTable },
      { scale: 0.7, script: () => 3 },
      { scale: 0.7, script: () => null },
    ] as Env[]) {
      const { r, calls } = await run(env);
      expect(r.end).toBe('done');
      expect(calls.moves).toHaveLength(3);
    }
  });

  it(
    'a cancel seen after any await ends it as cancelled (at every move and look, and across the slices)',
    { timeout: 120_000 },
    async () => {
      const clean = await run({ scale: 0.7 });
      const total = clean.calls.deps;
      expect(total).toBeGreaterThan(100);
      // every dependency call of the stops (3 moves, 6 looks, 9 turns around the preparation and the steadiness check) and a stride
      // across the slices
      const points = new Set<number>();
      for (let k = 1; k <= 18; k++) points.add(k);
      for (let k = 19; k < total; k += 17) points.add(k);
      points.add(total - 1);
      for (const k of points) {
        const { r, calls } = await run({ scale: 0.7, cancelAfter: k });
        expect(r.end, `cancel after dependency call ${k}`).toBe('cancelled');
        expect(calls.deps, `no dependency is called after the cancel was seen`).toBe(k);
      }
    },
  );
});
