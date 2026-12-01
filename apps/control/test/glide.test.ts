import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATUS_INTERVAL_MS } from '@lowrider/fluidnc-client';
import {
  Glider,
  GLIDE_STATES,
  glidePoint,
  JUMP_INTERVALS,
  MAX_RATE_MM_S,
  maxJumpMm,
  snapReason,
  travelled,
  type GlideContext,
} from '../src/lib/glide';
import { LIMIT_RANGE } from '../src/lib/limits';

// The glide of the cross between two status reports (`lib/glide.ts`): pure, display only. The numbers are worked out by hand
// for an interval of 100 ms (the one `STATUS_INTERVAL_MS` says) – what the glide promises, and what it must never do:
//  · the drawn point lies on the segment from what was drawn when the report came to the report, so it is never beyond it
//    (it is not extrapolated) and waits at the report where the next one is late;
//  · it arrives exactly one interval after the report, linear (an ease would pulse the speed ten times a second);
//  · it does not glide at all where the machine does not move, where the step is more than a machine can make, where the
//    operator asked for less motion, where the view follows the cross, or where there is nothing to glide from.

const I = 100;
const p = (x: number, y = 0, z = 0, a = 0) => ({ x, y, z, a });
const ctx = (own: Partial<GlideContext> = {}): GlideContext => ({
  state: 'Run',
  now: 0,
  reduce: false,
  follow: false,
  ...own,
});

describe('the point to draw on the way to a report', () => {
  const from = p(0, 0, 0, 0);
  const to = p(10, -4, 2, 90);

  it('is where the cross was before the report, a quarter and half way along, and the report itself from one interval on', () => {
    expect(glidePoint(from, to, 0, I)).toBe(from);
    expect(glidePoint(from, to, 25, I)).toEqual(p(2.5, -1, 0.5, 90));
    expect(glidePoint(from, to, 50, I)).toEqual(p(5, -2, 1, 90));
    expect(glidePoint(from, to, 99, I)).toEqual(p(9.9, -3.96, 1.98, 90));
    // the very object of the report: what is at rest equals what was reported, bit for bit
    expect(glidePoint(from, to, 100, I)).toBe(to);
  });

  it('waits at the report where the next one is late – never beyond it', () => {
    expect(glidePoint(from, to, 101, I)).toBe(to);
    expect(glidePoint(from, to, 250, I)).toBe(to);
    expect(glidePoint(from, to, 60_000, I)).toBe(to);
  });

  it('is the old place for a time before the report, a time that is no number, and no interval to glide in is the report', () => {
    expect(glidePoint(from, to, -5, I)).toBe(from);
    expect(glidePoint(from, to, Number.NaN, I)).toBe(from);
    expect(glidePoint(from, to, 50, 0)).toBe(to);
    expect(glidePoint(from, to, 50, Number.NaN)).toBe(to);
  });

  it('is linear: equal steps of time are equal steps of the way, so a steady speed is a steady speed', () => {
    const xs = [10, 20, 30, 40, 50].map((ms) => glidePoint(from, to, ms, I).x);
    const steps = xs.map((x, i) => x - (xs[i - 1] ?? 1));
    expect(steps.slice(1).every((s) => Math.abs(s - 1) < 1e-12)).toBe(true);
  });

  it('keeps the rotary axis A at the report: it is prepared only and steps with the reports', () => {
    expect(glidePoint(from, to, 10, I).a).toBe(90);
    expect(glidePoint(to, from, 10, I).a).toBe(0);
  });

  it('never leaves the box of the two points on any axis, whatever the numbers and the time (not even by a rounding error)', () => {
    // a deterministic stand-in for random numbers
    let seed = 7;
    const next = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 2000;
    for (let n = 0; n < 500; n++) {
      const a = p(next(), next(), next());
      const b = p(next(), next(), next());
      for (let ms = 0; ms <= 100; ms += 1) {
        const at = glidePoint(a, b, ms, I);
        for (const axis of ['x', 'y', 'z'] as const) {
          expect(at[axis]).toBeGreaterThanOrEqual(Math.min(a[axis], b[axis]));
          expect(at[axis]).toBeLessThanOrEqual(Math.max(a[axis], b[axis]));
        }
      }
    }
  });

  it('moves one way only along the travel: never back, never ahead of the report', () => {
    let last = -Infinity;
    for (let ms = 0; ms <= 130; ms += 3) {
      const x = glidePoint(p(3), p(13), ms, I).x;
      expect(x).toBeGreaterThanOrEqual(last);
      expect(x).toBeLessThanOrEqual(13);
      last = x;
    }
  });
});

describe('what is too far to be motion', () => {
  it('is what the machine can cover in two report intervals at the highest rate the app allows – 66.7 mm at 10 Hz', () => {
    expect(STATUS_INTERVAL_MS).toBe(100);
    expect(JUMP_INTERVALS).toBe(2);
    expect(maxJumpMm()).toBeCloseTo(66.667, 3);
    expect(maxJumpMm(100)).toBe(maxJumpMm());
    // twice the interval, twice the room; half the interval, half
    expect(maxJumpMm(200)).toBeCloseTo(133.333, 3);
    expect(maxJumpMm(50)).toBeCloseTo(33.333, 3);
  });

  it("is tied to the fastest rate the machine's limits card lets through", () => {
    expect(MAX_RATE_MM_S * 60).toBeCloseTo(LIMIT_RANGE.maxRate.max, 9);
    // the stock LowRider (9000 mm/min) covers 15 mm in one interval: far below the threshold, so every real move glides
    expect(((9000 / 60) * I) / 1000).toBe(15);
    expect(maxJumpMm()).toBeGreaterThan(((9000 / 60) * I) / 1000);
  });

  it('measures a length in X, Y and Z – A is an angle', () => {
    expect(travelled(p(0, 0, 0), p(3, 4, 12))).toBe(13);
    expect(travelled(p(0, 0, 0, 0), p(0, 0, 0, 720))).toBe(0);
  });
});

describe('when a report is shown at once', () => {
  const shown = p(0);
  const to = p(10);

  it('glides where the machine runs, jogs or homes and the step is one it can make', () => {
    for (const state of ['Run', 'Jog', 'Home']) {
      expect(snapReason(shown, to, 0, ctx({ state, now: 100 }))).toBeNull();
    }
    expect([...GLIDE_STATES].sort()).toEqual(['Home', 'Jog', 'Run']);
  });

  it('has nothing to glide from at the first report – or the first after the position was lost', () => {
    expect(snapReason(null, to, null, ctx())).toBe('first');
    // before everything else: a reduced-motion operator's first report is the first
    expect(snapReason(null, to, null, ctx({ reduce: true, follow: true, state: 'Idle' }))).toBe(
      'first',
    );
  });

  it('does not glide where the machine does not move: Idle, Hold, Alarm, Door, Check, Sleep – or a state nobody told', () => {
    for (const state of ['Idle', 'Hold', 'Alarm', 'Door', 'Check', 'Sleep', 'Unknown', undefined]) {
      expect(snapReason(shown, to, 0, ctx({ state, now: 100 }))).toBe('not-moving');
    }
  });

  it('does not glide for an operator who asked for less motion, nor where the view follows the machine', () => {
    expect(snapReason(shown, to, 0, ctx({ reduce: true, now: 100 }))).toBe('reduced-motion');
    expect(snapReason(shown, to, 0, ctx({ follow: true, now: 100 }))).toBe('follow');
  });

  it('does not glide on a clock that went back – reports out of order – but takes two at the same moment', () => {
    expect(snapReason(shown, to, 100, ctx({ now: 99.9 }))).toBe('out-of-order');
    expect(snapReason(shown, to, 100, ctx({ now: 100 }))).toBeNull();
    expect(snapReason(shown, to, 100, ctx({ now: 101 }))).toBeNull();
    expect(snapReason(shown, to, null, ctx({ now: -5 }))).toBeNull();
  });

  it('does not glide over a step the machine cannot make in the time: just beyond 66.7 mm, in any direction of X, Y and Z', () => {
    expect(snapReason(p(0), p(66.6), 0, ctx({ now: 100 }))).toBeNull();
    expect(snapReason(p(0), p(66.7), 0, ctx({ now: 100 }))).toBe('jump');
    // a diagonal of 40 / 40 / 40 is 69.3 mm
    expect(snapReason(p(0, 0, 0), p(40, 40, 40), 0, ctx({ now: 100 }))).toBe('jump');
    expect(snapReason(p(0, 0, 0), p(-30, 30, -30), 0, ctx({ now: 100 }))).toBeNull();
    // a half turn of the rotary axis is no length
    expect(snapReason(p(0), p(0, 0, 0, 180), 0, ctx({ now: 100 }))).toBeNull();
    // the room follows the interval it is asked for
    expect(snapReason(p(0), p(40), 0, ctx({ now: 100 }), 50)).toBe('jump');
    expect(snapReason(p(0), p(40), 0, ctx({ now: 100 }), 100)).toBeNull();
  });
});

describe('the glide over a run of reports', () => {
  /** A report at `now`: returns why it was shown at once */
  const report = (g: Glider, x: number, now: number, own: Partial<GlideContext> = {}) =>
    g.retarget(p(x), ctx({ now, ...own }));

  it('draws nothing before a report, and the first report at once', () => {
    const g = new Glider();
    expect(g.draw(0)).toBeNull();
    expect(g.target).toBeNull();
    expect(g.moving(0)).toBe(false);
    const first = p(7);
    expect(g.retarget(first, ctx({ now: 5 }))).toBe('first');
    expect(g.draw(5)).toBe(first);
    expect(g.draw(500)).toBe(first);
    expect(g.moving(5)).toBe(false);
    expect(g.target).toBe(first);
  });

  it('runs one interval behind the newest report at a steady speed – 100 mm/s, a report every 100 ms, 10 mm apart', () => {
    const g = new Glider();
    report(g, 0, 0);
    // the report at 100 ms says 10 mm: the cross was at 0 and is on its way
    expect(report(g, 10, 100)).toBeNull();
    expect(g.draw(100)!.x).toBe(0);
    expect(g.draw(125)!.x).toBeCloseTo(2.5, 12);
    expect(g.draw(150)!.x).toBeCloseTo(5, 12);
    expect(g.draw(199)!.x).toBeCloseTo(9.9, 12);
    expect(g.draw(200)!.x).toBe(10);
    // …and the next report finds it exactly where the last one was: the gap to the machine is 10 mm = 100 ms, always
    expect(report(g, 20, 200)).toBeNull();
    expect(g.draw(200)!.x).toBe(10);
    expect(g.draw(250)!.x).toBeCloseTo(15, 12);
    // between two reports the newest one says where the machine was 0..100 ms ago, and the cross is never ahead of it
    for (let ms = 200; ms <= 300; ms += 4) expect(g.draw(ms)!.x).toBeLessThanOrEqual(20);
  });

  it('is moving for one interval after a report, and not before it arrived at the report or once it has – a frame is due only then', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    expect(g.moving(100)).toBe(true);
    expect(g.moving(199.9)).toBe(true);
    expect(g.moving(200)).toBe(false);
    expect(g.moving(5000)).toBe(false);
    // a frame stamped a hair before the report came is no frame past the end
    expect(g.moving(99)).toBe(true);
    expect(g.draw(99)!.x).toBe(0);
  });

  it('waits at the report when the next one is late – and goes on from there', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    expect(g.draw(300)!.x).toBe(10);
    expect(g.moving(300)).toBe(false);
    // the report 200 ms late: the cross is at the old one (10) and glides to the new (20)
    expect(report(g, 20, 300)).toBeNull();
    expect(g.draw(300)!.x).toBe(10);
    expect(g.draw(350)!.x).toBeCloseTo(15, 12);
    expect(g.draw(400)!.x).toBe(20);
  });

  it('does not jump when a report comes before the glide is over: it goes on from where it is drawn', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    expect(g.draw(150)!.x).toBeCloseTo(5, 12);
    // a report at 150 ms (a second device on the relay): the cross is at 5 and goes to 30, arriving at 250
    expect(report(g, 30, 150)).toBeNull();
    expect(g.draw(150)!.x).toBeCloseTo(5, 12);
    expect(g.draw(200)!.x).toBeCloseTo(17.5, 12);
    expect(g.draw(250)!.x).toBe(30);
  });

  it('takes a burst as one: reports at the same moment only move the target, the cross has not moved', () => {
    const g = new Glider();
    report(g, 0, 0);
    for (let x = 1; x <= 30; x++) report(g, x, 100);
    expect(g.draw(100)!.x).toBe(0);
    expect(g.target!.x).toBe(30);
    expect(g.draw(150)!.x).toBeCloseTo(15, 12);
    expect(g.draw(200)!.x).toBe(30);
  });

  it('turns round at the report when the machine reverses: it never goes past the new report', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    expect(g.draw(200)!.x).toBe(10);
    // the machine turned back: 4 is the newest report
    expect(report(g, 4, 200)).toBeNull();
    let last = Infinity;
    for (let ms = 200; ms <= 320; ms += 5) {
      const x = g.draw(ms)!.x;
      expect(x).toBeLessThanOrEqual(last);
      expect(x).toBeGreaterThanOrEqual(4);
      last = x;
    }
    expect(g.draw(300)!.x).toBe(4);
  });

  it('shows the report at once where the machine stops: Idle is the end of the glide', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    // half way to 10 at 150 ms, and the report that says Idle at 12 mm
    expect(g.draw(150)!.x).toBeCloseTo(5, 12);
    expect(report(g, 12, 150, { state: 'Idle' })).toBe('not-moving');
    expect(g.draw(150)!.x).toBe(12);
    expect(g.moving(150)).toBe(false);
  });

  it('shows a report at once after a jump, with reduced motion, while the view follows, and when the clock went back', () => {
    for (const [own, reason] of [
      [{}, 'jump'],
      [{ reduce: true }, 'reduced-motion'],
      [{ follow: true }, 'follow'],
    ] as const) {
      const g = new Glider();
      report(g, 0, 0);
      report(g, 10, 100);
      const far = reason === 'jump' ? 200 : 20;
      expect(report(g, far, 200, own)).toBe(reason);
      expect(g.draw(200)!.x).toBe(far);
      expect(g.moving(200)).toBe(false);
    }
    const g = new Glider();
    report(g, 0, 1000);
    report(g, 10, 1100);
    // reports out of order: the clock says 300 ms before the last
    expect(report(g, 20, 800)).toBe('out-of-order');
    expect(g.draw(800)!.x).toBe(20);
    // and the clock starts over from there
    expect(report(g, 30, 900)).toBeNull();
    expect(g.draw(950)!.x).toBeCloseTo(25, 12);
  });

  it('forgets everything when the position is gone – the next report, a reconnection, is shown at once even while running', () => {
    const g = new Glider();
    report(g, 0, 0);
    report(g, 10, 100);
    expect(g.retarget(null, ctx({ now: 120 }))).toBeNull();
    expect(g.draw(120)).toBeNull();
    expect(g.target).toBeNull();
    expect(g.moving(120)).toBe(false);
    const back = p(55);
    expect(g.retarget(back, ctx({ now: 5000, state: 'Run' }))).toBe('first');
    expect(g.draw(5000)).toBe(back);
  });

  it('glides in every axis together, along the straight line between the two places', () => {
    const g = new Glider();
    g.retarget(p(0, 0, 0), ctx({ now: 0 }));
    g.retarget(p(8, -6, 4), ctx({ now: 100 }));
    const at = g.draw(150)!;
    expect([at.x, at.y, at.z]).toEqual([4, -3, 2]);
    expect(travelled(p(0, 0, 0), at)).toBeCloseTo(travelled(p(0, 0, 0), p(8, -6, 4)) / 2, 12);
  });

  it('does not know a store, a canvas or a frame: it is given the numbers and the time', () => {
    const source = readFileSync(new URL('../src/lib/glide.ts', import.meta.url), 'utf8');
    const imports = [...source.matchAll(/^import .* from '(.*)';$/gm)].map((m) => m[1]);
    expect(imports.sort()).toEqual(['@lowrider/fluidnc-client', '@lowrider/gcode-core']);
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/requestAnimationFrame|performance\.now|Date\.now|document|window/);
  });
});

describe('where the glide is used', () => {
  /** Every source file of the app, by path */
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? sources(join(dir, e.name))
        : /\.tsx?$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
    );

  it('only the live layer asks it: the DRO, the tap tools, the deviation, the rest logic and the 3D picture keep the reported position', () => {
    const root = new URL('../src', import.meta.url).pathname;
    const users = sources(root)
      .filter((f) => /from '(\.\.?\/)+(lib\/)?glide'/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(root.length + 1));
    expect(users).toEqual(['components/useLiveLayer.ts']);
  });
});
