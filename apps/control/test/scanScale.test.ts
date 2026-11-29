import { describe, expect, it } from 'vitest';
import type { CameraCalibration } from '../src/lib/camera';
import {
  calibratedResult,
  decideScale,
  deviationWords,
  HEIGHT_TOL,
  layMismatch,
  planFactor,
  probePlan,
  probeSeconds,
  reasonGroup,
  reconcile,
  scaleLine,
  scaleNote,
  SCALE_REASONS,
  SCALE_RULES,
  sameHeight,
  scaled,
  type AxisReading,
  type MapScale,
  type ScaleReason,
  type ScaleResult,
} from '../src/lib/scanScale';
import { answerableUpTo, coarseFactor, expectedShift } from '../src/lib/scaleMeasure';
import { visibleSize } from '../src/lib/photomap';
import { moveSeconds } from '../src/lib/strips';

const CALK: CameraCalibration = {
  offsetX: -69.98079299594573,
  offsetY: -21.79763792060897,
  pxPerMm: 18.290823325462103 / 3,
  rotation: -179.57922726173365,
};
const SIZE = { width: 640, height: 360 };
const SIM: CameraCalibration = { offsetX: 0, offsetY: 0, pxPerMm: 16 / 3, rotation: 0 };
const SIM_SIZE = { width: 640, height: 480 };

/** a big plan: the hull is far wider than any hop */
const BIG = [
  { x: 60, y: 60 },
  { x: 260, y: 60 },
  { x: 260, y: 200 },
  { x: 60, y: 200 },
];

describe('probePlan', () => {
  it('the recorded camera: X about 30 mm, Y about 16 mm – the longest hop whose pair answers 1.5 and two coarse steps beyond', () => {
    const plan = probePlan(BIG, CALK, SIZE)!;
    expect(plan.axes).toEqual(['x', 'y']);
    // the bound alone is 288 / 1.5 = 192 px = 31.5 mm along X and 162 / 1.5 = 108 px = 17.7 mm along Y; the estimator refuses a
    // best sample at the LAST answerable one, so the pair must answer two coarse steps (4 px of 640, over the shift) further
    // than 1.5: the 1 mm steps down from half of what the picture shows land on 30.27 mm and 16.40 mm
    expect(plan.hops.x!).toBeGreaterThan(29);
    expect(plan.hops.x!).toBeLessThan(31);
    expect(plan.hops.y!).toBeGreaterThan(15.5);
    expect(plan.hops.y!).toBeLessThan(17.5);
    const at = (axis: 'x' | 'y', h: number) =>
      expectedShift(CALK, SIZE, { x: 0, y: 0 }, axis === 'x' ? { x: h, y: 0 } : { x: 0, y: h });
    const needs = (axis: 'x' | 'y', h: number) => {
      const e = at(axis, h);
      return 1.5 + (2 * coarseFactor(SIZE.width)) / Math.hypot(e.du, e.dv);
    };
    for (const axis of ['x', 'y'] as const) {
      const h = plan.hops[axis]!;
      // the chosen hop answers 1.5 + 2 steps, the next longer one does not
      expect(answerableUpTo(at(axis, h), SIZE)).toBeGreaterThanOrEqual(needs(axis, h));
      expect(answerableUpTo(at(axis, h + 1), SIZE)).toBeLessThan(needs(axis, h + 1));
    }
  });

  it('a hop is never longer than half of what the picture shows along its axis, at any turn of the camera', () => {
    for (const rotation of [-179.58, 0, 30, 45, 60, 90]) {
      const cal = { ...CALK, rotation };
      const plan = probePlan(BIG, cal, SIZE)!;
      const seen = visibleSize(cal, SIZE);
      expect(plan.hops.x!).toBeLessThanOrEqual(0.5 * seen.width + 1e-9);
      expect(plan.hops.y!).toBeLessThanOrEqual(0.5 * seen.height + 1e-9);
    }
    // where the cap is what decides (45°: the bound alone would allow about 22 mm), it is about 18.7 mm along X
    const turned = probePlan(BIG, { ...CALK, rotation: 45 }, SIZE)!;
    expect(turned.hops.x!).toBeLessThan(19.5);
  });

  it('three stops around the middle of the hull: A, B (A + X hop), C (B + Y hop); pairs X = (A, B) and Y = (B, C)', () => {
    const plan = probePlan(BIG, CALK, SIZE)!;
    const [a, b, c] = plan.stops as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    const hx = plan.hops.x!;
    const hy = plan.hops.y!;
    expect(a.x).toBeCloseTo(160 - hx / 2, 9);
    expect(a.y).toBeCloseTo(130 - hy / 2, 9);
    expect(b.x).toBeCloseTo(160 + hx / 2, 9);
    expect(b.y).toBeCloseTo(a.y, 9);
    expect(c.x).toBeCloseTo(b.x, 9);
    expect(c.y).toBeCloseTo(130 + hy / 2, 9);
    expect(plan.pairs).toEqual([
      { axis: 'x', from: 0, to: 1 },
      { axis: 'y', from: 1, to: 2 },
    ]);
    // inside the hull of the plan
    for (const p of plan.stops) {
      expect(p.x).toBeGreaterThanOrEqual(60);
      expect(p.x).toBeLessThanOrEqual(260);
      expect(p.y).toBeGreaterThanOrEqual(60);
      expect(p.y).toBeLessThanOrEqual(200);
    }
  });

  it("the simulator's camera (640 × 480, 5.333 px/mm): X 34 mm, Y 25.5 mm", () => {
    const plan = probePlan(BIG, SIM, SIM_SIZE)!;
    // the bound alone is 36 mm (192 px = 288 / 1.5); two coarse steps more take it down by 1–2 mm of the 1 mm steps from the cap
    expect(plan.hops.x!).toBeGreaterThan(33);
    expect(plan.hops.x!).toBeLessThan(35);
    expect(plan.hops.y!).toBeGreaterThan(25);
    expect(plan.hops.y!).toBeLessThan(26.5);
  });

  it('a camera turned 90° swaps what the two axes can take', () => {
    const turned = probePlan(BIG, { ...CALK, rotation: 90 }, SIZE)!;
    const plain = probePlan(BIG, { ...CALK, rotation: 0 }, SIZE)!;
    expect(turned.hops.x!).toBeLessThan(turned.hops.y!);
    expect(plain.hops.x!).toBeGreaterThan(plain.hops.y!);
    expect(Math.abs(turned.hops.x! - plain.hops.y!)).toBeLessThan(2.5);
    expect(Math.abs(turned.hops.y! - plain.hops.x!)).toBeLessThan(2.5);
  });

  it('a hull narrower than the hop takes the hull: 20 mm wide gives a 20 mm hop (and the 36 mm cap is not reached)', () => {
    const plan = probePlan(
      [
        { x: 100, y: 60 },
        { x: 120, y: 200 },
      ],
      CALK,
      SIZE,
    )!;
    expect(plan.hops.x!).toBeCloseTo(20, 9);
  });

  it('one axis only: the other has less than 8 mm of room – two stops centred on the hull', () => {
    const plan = probePlan(
      [
        { x: 60, y: 100 },
        { x: 260, y: 105 },
      ],
      CALK,
      SIZE,
    )!;
    expect(plan.axes).toEqual(['x']);
    expect(plan.hops.y).toBeNull();
    expect(plan.stops).toHaveLength(2);
    expect(plan.stops[0]!.y).toBeCloseTo(102.5, 9);
    expect(plan.stops[1]!.y).toBeCloseTo(102.5, 9);
    expect(plan.stops[1]!.x - plan.stops[0]!.x).toBeCloseTo(plan.hops.x!, 9);
    expect((plan.stops[0]!.x + plan.stops[1]!.x) / 2).toBeCloseTo(160, 9);
    expect(plan.pairs).toEqual([{ axis: 'x', from: 0, to: 1 }]);
    const alongY = probePlan(
      [
        { x: 100, y: 60 },
        { x: 104, y: 260 },
      ],
      CALK,
      SIZE,
    )!;
    expect(alongY.axes).toEqual(['y']);
    expect(alongY.hops.x).toBeNull();
    expect(alongY.stops[1]!.y - alongY.stops[0]!.y).toBeCloseTo(alongY.hops.y!, 9);
  });

  it('no room: one point, nothing at all, or a hull under 8 mm either way', () => {
    expect(probePlan([{ x: 100, y: 100 }], CALK, SIZE)).toBeNull();
    expect(probePlan([], CALK, SIZE)).toBeNull();
    expect(
      probePlan(
        [
          { x: 100, y: 100 },
          { x: 105, y: 104 },
        ],
        CALK,
        SIZE,
      ),
    ).toBeNull();
  });

  it('a calibration that makes even the shortest hop too long to answer has no room either', () => {
    // 60 px/mm: 8 mm is 480 px of shift, far beyond the 192 px the pair answers 1.5 at
    expect(probePlan(BIG, { ...CALK, pxPerMm: 60 }, SIZE)).toBeNull();
  });

  it('a calibration that makes every hop too short to measure takes the whole hull instead', () => {
    // 0.3 px/mm: the hull of 200 mm is 60 px of shift – long enough, and the picture shows 1400 mm, so the hull is the cap
    expect(probePlan(BIG, { ...CALK, pxPerMm: 0.3 }, SIZE)!.hops.x).toBe(200);
  });
});

describe('scaled, planFactor, sameHeight', () => {
  it('scaled at 1 is the same object; otherwise only pxPerMm changes', () => {
    expect(scaled(CALK, 1)).toBe(CALK);
    const s = scaled(CALK, 0.5);
    expect(s).not.toBe(CALK);
    expect(s.pxPerMm).toBeCloseTo(CALK.pxPerMm / 2, 12);
    expect(s.offsetX).toBe(CALK.offsetX);
    expect(s.rotation).toBe(CALK.rotation);
  });

  it('the same height is within 0.05 mm, edges included', () => {
    expect(HEIGHT_TOL).toBe(0.05);
    expect(sameHeight(0, 0.05)).toBe(true);
    expect(sameHeight(0, -0.05)).toBe(true);
    expect(sameHeight(0, 0.051)).toBe(false);
    expect(sameHeight(0, -0.051)).toBe(false);
  });

  it('the plan factor is the map’s at its height, else 1; a mismatch is only a scale at another height', () => {
    const scale: MapScale = { factor: 0.68, z: 0 };
    expect(planFactor({ scale }, 0)).toBe(0.68);
    expect(planFactor({ scale }, 0.05)).toBe(0.68);
    expect(planFactor({ scale }, 0.06)).toBe(1);
    expect(planFactor({ scale: null }, 0)).toBe(1);
    expect(layMismatch(scale, 0)).toBe(false);
    expect(layMismatch(scale, 1)).toBe(true);
    expect(layMismatch(null, 1)).toBe(false);
  });
});

describe('decideScale', () => {
  const fit = (s: number): AxisReading => ({ s, reason: null });
  const no = (reason: ScaleReason): AxisReading => ({ s: null, reason });

  it.each([1.003, 0.997, 1.0015, 0.9985])(
    'both axes at %s: inside the band – the target is exactly 1',
    (s) => {
      const d = decideScale(fit(s), fit(s));
      expect(d.inBand).toBe(true);
      expect(d.target).toBe(1);
      expect(d.measured).toBeCloseTo(s, 12);
      expect(d.reason).toBeNull();
    },
  );

  it('the recorded board (0.69 / 0.68) is applied as the mean', () => {
    const d = decideScale(fit(0.69), fit(0.68));
    expect(d.inBand).toBe(false);
    expect(d.target).toBeCloseTo(0.685, 12);
    expect(d.measured).toBeCloseTo(0.685, 12);
  });

  it('X 0.68 and Y 0.75 disagree (more than 5 % of their mean apart)', () => {
    const d = decideScale(fit(0.68), fit(0.75));
    expect(d).toEqual({ measured: null, target: null, reason: 'disagree', inBand: false });
  });

  it('the edge of the agreement: 5 % of the mean is still one answer, a little more is not', () => {
    // |x - y| / mean = 0.05  ->  x = 0.975 m, y = 1.025 m
    expect(decideScale(fit(0.7 * 0.975), fit(0.7 * 1.025)).reason).toBeNull();
    expect(decideScale(fit(0.7 * 0.97), fit(0.7 * 1.03)).reason).toBe('disagree');
  });

  it('EACH_AXIS_MIN: 1.01 and 1.055 (mean 1.0325, 4.4 % apart) is no correction – the axes disagree about whether there is a deviation', () => {
    const d = decideScale(fit(1.01), fit(1.055));
    expect(d.target).toBeNull();
    expect(d.reason).toBe('disagree');
    expect(d.measured).toBeCloseTo(1.0325, 12);
    // …and 1.02 / 1.05 (each axis ≥ 2 %, mean 3.5 %) is
    const e = decideScale(fit(1.02), fit(1.05));
    expect(e.target).toBeCloseTo(1.035, 12);
    expect(e.reason).toBeNull();
  });

  it('the mean in the band but one axis outside it still counts as the band (nothing changes)', () => {
    const d = decideScale(fit(1.0), fit(1.05));
    expect(d.inBand).toBe(true);
    expect(d.target).toBe(1);
  });

  it('the edge of the dead band: a mean of 3 % is applied, 2.9 % is not', () => {
    expect(decideScale(fit(1.03), fit(1.03)).target).toBeCloseTo(1.03, 12);
    expect(decideScale(fit(1.029), fit(1.029)).target).toBe(1);
    expect(decideScale(fit(0.97), fit(0.97)).target).toBeCloseTo(0.97, 12);
    expect(decideScale(fit(0.971), fit(0.971)).target).toBe(1);
  });

  it('one axis: 1.04 is in the band (nothing changes), 1.06 is applied; X or Y alike', () => {
    expect(decideScale(fit(1.04), no('room'))).toEqual({
      measured: 1.04,
      target: 1,
      reason: null,
      inBand: true,
    });
    expect(decideScale(no('score'), fit(1.04)).target).toBe(1);
    expect(decideScale(fit(1.06), no('margin')).target).toBeCloseTo(1.06, 12);
    expect(decideScale(no('margin'), fit(0.94)).target).toBeCloseTo(0.94, 12);
    expect(decideScale(fit(0.951), no('room')).target).toBe(1);
  });

  it('the range 0.5–1.6 holds at its edges: both axes and one axis', () => {
    expect(decideScale(fit(0.5), fit(0.5)).target).toBe(0.5);
    expect(decideScale(fit(1.6), fit(1.6)).target).toBe(1.6);
    expect(decideScale(fit(0.49), fit(0.49))).toEqual({
      measured: null,
      target: null,
      reason: 'range',
      inBand: false,
    });
    expect(decideScale(fit(1.61), fit(1.61)).reason).toBe('range');
    expect(decideScale(fit(0.49), no('room')).reason).toBe('range');
    expect(decideScale(no('room'), fit(1.7)).reason).toBe('range');
  });

  it('nothing: the first informative reason – the estimator’s before the probe’s own, X before Y', () => {
    expect(decideScale(no('margin'), no('score')).reason).toBe('margin');
    expect(decideScale(no('room'), no('score')).reason).toBe('score');
    expect(decideScale(no('unsteady'), no('video')).reason).toBe('unsteady');
    expect(decideScale(no('room'), no('room')).reason).toBe('room');
    expect(decideScale({ s: null, reason: null }, { s: null, reason: null }).reason).toBe('room');
    const d = decideScale(no('margin'), no('score'));
    expect(d.target).toBeNull();
    expect(d.measured).toBeNull();
    expect(d.inBand).toBe(false);
  });

  it('the rules say what the tests above pin', () => {
    expect(SCALE_RULES.RANGE).toEqual([0.5, 1.6]);
    expect(SCALE_RULES.AGREE).toBe(0.05);
    expect(SCALE_RULES.DEAD_BAND).toBe(0.03);
    expect(SCALE_RULES.EACH_AXIS_MIN).toBe(0.02);
    expect(SCALE_RULES.ONE_AXIS_BAND).toBe(0.05);
    expect(SCALE_RULES.CLEAR).toBe(0.1);
  });
});

describe('reconcile – every cell of the table', () => {
  const Z = -20;
  const M0 = { tiles: 0, scale: null };
  const M0stale = { tiles: 0, scale: { factor: 0.5, z: -3 } };
  const M1 = { tiles: 5, scale: null };
  const M2 = { tiles: 5, scale: { factor: 0.68, z: Z } };
  const M2near = { tiles: 5, scale: { factor: 0.68, z: Z + 0.04 } };
  const M3 = { tiles: 5, scale: { factor: 0.68, z: Z + 1 } };

  it('M0 empty map: factor t ?? 1, measured or calibrated, the map owns it (null at 1), nothing cleared', () => {
    expect(reconcile(M0, Z, null)).toEqual({
      factor: 1,
      source: 'calibrated',
      clear: null,
      owns: null,
    });
    expect(reconcile(M0, Z, 1)).toEqual({ factor: 1, source: 'measured', clear: null, owns: null });
    expect(reconcile(M0, Z, 0.68)).toEqual({
      factor: 0.68,
      source: 'measured',
      clear: null,
      owns: { factor: 0.68, z: Z },
    });
  });

  it('M0 with a stale scale: ignored and overwritten (or dropped), nothing cleared', () => {
    expect(reconcile(M0stale, Z, 0.8).owns).toEqual({ factor: 0.8, z: Z });
    expect(reconcile(M0stale, Z, null)).toEqual({
      factor: 1,
      source: 'calibrated',
      clear: null,
      owns: null,
    });
    expect(reconcile(M0stale, Z, 1).owns).toBeNull();
    expect(reconcile(M0stale, Z, 0.5).clear).toBeNull();
  });

  it('M1 pictures at the calibration: O1/O3/O4 keep it (factor 1), O2 clears the map for the scale', () => {
    // O3 / O4: nothing measured
    expect(reconcile(M1, Z, null)).toEqual({
      factor: 1,
      source: 'calibrated',
      clear: null,
      owns: null,
    });
    // O1: measured inside the band
    expect(reconcile(M1, Z, 1)).toEqual({ factor: 1, source: 'measured', clear: null, owns: null });
    // O2: measured clear
    expect(reconcile(M1, Z, 0.68)).toEqual({
      factor: 0.68,
      source: 'measured',
      clear: 'scale',
      owns: { factor: 0.68, z: Z },
    });
    expect(reconcile(M1, Z, 1.11).clear).toBe('scale');
  });

  it('M2 pictures at this height with a scale: O3/O4 keep the map’s factor', () => {
    expect(reconcile(M2, Z, null)).toEqual({
      factor: 0.68,
      source: 'map',
      clear: null,
      owns: { factor: 0.68, z: Z },
    });
    // within the tolerance of the height too
    expect(reconcile(M2near, Z, null).factor).toBe(0.68);
  });

  it('M2: a measurement within the band of the map’s factor keeps it; outside it clears for the scale', () => {
    // O2 close to f: |0.69 / 0.68 − 1| = 1.5 % < 3 %
    expect(reconcile(M2, Z, 0.69)).toEqual({
      factor: 0.68,
      source: 'map',
      clear: null,
      owns: { factor: 0.68, z: Z },
    });
    // 3 % off or more: cleared, the new factor owned
    expect(reconcile(M2, Z, 0.68 * 1.03)).toEqual({
      factor: 0.68 * 1.03,
      source: 'measured',
      clear: 'scale',
      owns: { factor: 0.68 * 1.03, z: Z },
    });
    expect(reconcile(M2, Z, 0.68 * 1.029).clear).toBeNull();
    // O1 on a map that has 0.68: the surface is the calibration's now, the map is cleared and owns nothing
    expect(reconcile(M2, Z, 1)).toEqual({
      factor: 1,
      source: 'measured',
      clear: 'scale',
      owns: null,
    });
  });

  it('M3 a scale made at another height: always cleared (for the height), then as an empty map', () => {
    expect(reconcile(M3, Z, null)).toEqual({
      factor: 1,
      source: 'calibrated',
      clear: 'height',
      owns: null,
    });
    expect(reconcile(M3, Z, 1)).toEqual({
      factor: 1,
      source: 'measured',
      clear: 'height',
      owns: null,
    });
    expect(reconcile(M3, Z, 0.68)).toEqual({
      factor: 0.68,
      source: 'measured',
      clear: 'height',
      owns: { factor: 0.68, z: Z },
    });
    // the same value as the map had: still cleared – another height
    expect(reconcile(M3, Z, 0.69).clear).toBe('height');
    // the edge of the height tolerance
    expect(reconcile({ tiles: 5, scale: { factor: 0.68, z: Z + 0.06 } }, Z, null).clear).toBe(
      'height',
    );
  });

  it('a band of its own can be passed', () => {
    expect(reconcile(M2, Z, 0.7, 0.01).clear).toBe('scale');
    expect(reconcile(M2, Z, 0.7, 0.05).clear).toBeNull();
  });
});

describe('the words and the rest', () => {
  it('every reason has a group; a new one does not compile without it', () => {
    const all: Record<ScaleReason, true> = {
      size: true,
      short: true,
      geometry: true,
      score: true,
      'edge-high': true,
      'edge-low': true,
      margin: true,
      'fine-edge': true,
      lateral: true,
      'halves-none': true,
      'halves-differ': true,
      'rim-none': true,
      'rim-differs': true,
      room: true,
      video: true,
      noframe: true,
      unsteady: true,
      disagree: true,
      range: true,
    };
    expect([...SCALE_REASONS].sort()).toEqual(Object.keys(all).sort());
    const groups = {
      texture: [
        'score',
        'margin',
        'halves-none',
        'halves-differ',
        'rim-none',
        'rim-differs',
        'unsteady',
      ],
      range: ['edge-low', 'edge-high', 'range'],
      shift: ['short', 'geometry', 'fine-edge', 'lateral'],
      disagree: ['disagree'],
      room: ['room'],
      unreadable: ['video', 'noframe', 'size'],
    } as const;
    for (const [group, reasons] of Object.entries(groups))
      for (const r of reasons) expect(reasonGroup(r as ScaleReason)).toBe(group);
  });

  it('deviationWords: percent and direction', () => {
    expect(deviationWords(0.68)).toEqual({ percent: 32, smaller: true });
    expect(deviationWords(1.11)).toEqual({ percent: 11, smaller: false });
  });

  it('a result that changed nothing', () => {
    expect(calibratedResult()).toEqual({
      factor: 1,
      source: 'calibrated',
      inBand: false,
      reason: null,
      x: null,
      y: null,
      scores: { x: null, y: null },
      hopsMm: { x: null, y: null },
      probeStops: 0,
      z: null,
      mapCleared: null,
    });
    expect(calibratedResult(-20).z).toBe(-20);
  });

  it('probeSeconds: the way over the stops instead of straight on, a pause per stop, the estimator', () => {
    const plan = probePlan(BIG, CALK, SIZE)!;
    const first = { x: 100, y: 100 };
    const start = { x: 100, y: 100 };
    const o = { speed: 33, accel: 200, pauseSeconds: 1.5, estimatorSeconds: 0.4 };
    const s = probeSeconds(plan, start, first, o);
    // three pauses, the estimator, and some travel
    expect(s).toBeGreaterThan(3 * 1.5 + 0.4);
    expect(s).toBeLessThan(3 * 1.5 + 0.4 + 12);
    // exactly: the way start → stops → first point, less the straight way start → first point (here none: they are one place),
    // plus a pause per stop plus the estimator's constant
    const d = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y);
    const [a, b, c] = plan.stops as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    const travel =
      moveSeconds(d(start, a), 33, 200) +
      moveSeconds(d(a, b), 33, 200) +
      moveSeconds(d(b, c), 33, 200) +
      moveSeconds(d(c, first), 33, 200) -
      moveSeconds(d(start, first), 33, 200);
    expect(s).toBeCloseTo(travel + 3 * 1.5 + 0.4, 9);
    // the constant is added once, whole
    const plus = probeSeconds(plan, start, first, { ...o, estimatorSeconds: 0.8 });
    const zero = probeSeconds(plan, start, first, { ...o, estimatorSeconds: 0 });
    expect(plus - zero).toBeCloseTo(0.8, 9);
    // from nowhere: the travel to the first stop is not counted against a straight line to the first point
    expect(probeSeconds(plan, null, first, o)).toBeGreaterThan(3 * 1.5 + 0.4);
    // a probe that costs no travel: the stops are on the way (start = first stop, first point = last stop)
    const flat = probeSeconds(plan, plan.stops[0]!, plan.stops[2]!, o);
    expect(flat).toBeGreaterThan(3 * 1.5 + 0.4);
  });
});

describe('scaleLine – the one line the panel says', () => {
  const base = calibratedResult(0);
  const line = (o: Partial<ScaleResult>) => scaleLine({ ...base, ...o });

  it('nothing without a scan, and nothing where the scan did not probe and the map has no factor (strips, a plain map)', () => {
    expect(scaleLine(null)).toBeNull();
    expect(line({})).toBeNull();
  });

  it('applied: the factor, the percent and the direction', () => {
    expect(line({ source: 'measured', factor: 0.68, x: 0.69, y: 0.68 })).toEqual({
      kind: 'applied',
      factor: 0.68,
      percent: 32,
      smaller: true,
    });
    expect(line({ source: 'measured', factor: 1.11, x: 1.1, y: 1.12 })).toMatchObject({
      kind: 'applied',
      smaller: false,
      percent: 11,
    });
  });

  it('checked: the deviation that was found and the band it was under (3 % for two axes, 5 % for one)', () => {
    expect(line({ source: 'measured', inBand: true, x: 1.02, y: 1.02 })).toEqual({
      kind: 'checked',
      percent: 2,
      band: 3,
    });
    expect(line({ source: 'measured', inBand: true, x: 0.96, y: null })).toEqual({
      kind: 'checked',
      percent: 4,
      band: 5,
    });
  });

  it('checked: never a number that is not under its band – the deviation is rounded down', () => {
    // 2.99 % of two axes is inside the band of 3 % and says 2, not "3 % … under 3 %"
    expect(line({ source: 'measured', inBand: true, x: 1.0299, y: 1.0299 })).toEqual({
      kind: 'checked',
      percent: 2,
      band: 3,
    });
    expect(line({ source: 'measured', inBand: true, x: 0.9501, y: null })).toEqual({
      kind: 'checked',
      percent: 4,
      band: 5,
    });
  });

  it('the map’s own factor comes first, then a reason', () => {
    expect(line({ source: 'map', factor: 0.7, reason: 'score' })).toEqual({
      kind: 'map',
      factor: 0.7,
    });
    expect(line({ reason: 'score' })).toEqual({ kind: 'unclear', group: 'texture' });
    expect(line({ reason: 'video' })).toEqual({ kind: 'unclear', group: 'unreadable' });
    expect(line({ reason: 'disagree', source: 'measured', x: 0.68, y: 0.75 })).toEqual({
      kind: 'unclear',
      group: 'disagree',
    });
  });
});

describe('scaleNote – which log line a scan’s scale decision gets', () => {
  it('a measured factor that is not 1 is applied (the warning)', () => {
    expect(scaleNote('measured', 0.68, null)).toBe('applied');
    expect(scaleNote('measured', 1.11, null)).toBe('applied');
  });

  it('nothing measured and the scan went on with the calibration: unclear (information)', () => {
    expect(scaleNote('calibrated', 1, 'score')).toBe('unclear');
    expect(scaleNote('calibrated', 1, 'room')).toBe('unclear');
  });

  it('nothing measured, the scan lays at the MAP’s factor: its own line – never "the calibration"', () => {
    expect(scaleNote('map', 0.68, 'score')).toBe('kept');
  });

  it('measured and in the band, a map taken over without a reason, or no probe: nothing to say', () => {
    expect(scaleNote('measured', 1, null)).toBeNull();
    expect(scaleNote('map', 0.68, null)).toBeNull();
    expect(scaleNote('calibrated', 1, null)).toBeNull();
  });
});
