import { describe, expect, it, vi } from 'vitest';
import type { CameraCalibration } from '../src/lib/camera';
import { probePlan } from '../src/lib/scanScale';
import {
  answerableUpTo,
  COARSE_BLOCK,
  drain,
  expectedShift,
  measure,
  measureScale,
  measureSteps,
  scalePicture,
  steadyPair,
  type ScaleOptions,
  type ScaleOutcome,
} from '../src/lib/scaleMeasure';
import {
  latticeTable,
  plainTable,
  renderFrame,
  stripesTable,
  withContrast,
  world,
  type Shot,
  type Table,
} from './synthetic';

// the synthetic renders and the searches are slow under the coverage run (several workers, instrumented): the default 5 s is not enough
vi.setConfig({ testTimeout: 120_000 });

/** The camera of the operator's recording as the scan reads it (640 × 360, k = 1/3) */
const CALK: CameraCalibration = {
  offsetX: -69.98079299594573,
  offsetY: -21.79763792060897,
  pxPerMm: 18.290823325462103 / 3,
  rotation: -179.57922726173365,
};
const SIZE = { width: 640, height: 360 };

/** The hops the probe takes on that camera (`scanScale.probePlan`: about 30 mm along X, 16 mm along Y) */
const HOP_X = 31;
const HOP_Y = 17;

interface Trial {
  /** real px/mm of the surface over the calibrated one */
  scale: number;
  move: { x: number; y: number };
  /** what the app believes it moved (default: the move) */
  claim?: { x: number; y: number };
  shots?: [Shot, Shot];
  table?: Table;
  rotation?: number;
  width?: number;
  opts?: ScaleOptions;
  A?: { x: number; y: number };
}

function trial(t: Trial): ScaleOutcome {
  const width = t.width ?? 640;
  const size = { width, height: Math.round((width * 9) / 16) };
  const A = t.A ?? { x: 120, y: 90 };
  const B = { x: A.x + t.move.x, y: A.y + t.move.y };
  const assumed: CameraCalibration = {
    ...CALK,
    pxPerMm: (CALK.pxPerMm * width) / 640,
    rotation: t.rotation ?? CALK.rotation,
  };
  const truth: CameraCalibration = { ...assumed, pxPerMm: assumed.pxPerMm * t.scale };
  const shots = t.shots ?? [
    { vignette: 0.3, seed: 1 },
    { vignette: 0.3, seed: 2 },
  ];
  const table = t.table ?? world;
  const pa = scalePicture(renderFrame(truth, A, size, shots[0], table), assumed.pxPerMm);
  const pb = scalePicture(renderFrame(truth, B, size, shots[1], table), assumed.pxPerMm);
  const C = t.claim ? { x: A.x + t.claim.x, y: A.y + t.claim.y } : B;
  return measure(pa, pb, expectedShift(assumed, size, A, C), t.opts);
}

const along = (mm: number, axis: 'x' | 'y') => (axis === 'x' ? { x: mm, y: 0 } : { x: 0, y: mm });

describe('the mapping from a hop to the shift of the content', () => {
  it('is the recorded camera at the scan steps (+X 56.86 mm, +Y 32.4 mm)', () => {
    const x = expectedShift(CALK, SIZE, { x: 156.18, y: 73.02 }, { x: 213.04, y: 73.02 });
    const y = expectedShift(CALK, SIZE, { x: 326.78, y: 73.02 }, { x: 326.78, y: 105.42 });
    expect(x.du).toBeCloseTo(-346.66, 1);
    expect(x.dv).toBeCloseTo(-2.55, 1);
    expect(y.du).toBeCloseTo(-1.45, 1);
    expect(y.dv).toBeCloseTo(197.54, 1);
  });

  it.each([0, 90, -90, 180, 37, -179.58])(
    'follows the camera turned by %s°: du = p(dx cosθ + dy sinθ), dv = -p(-dx sinθ + dy cosθ)',
    (rot) => {
      const cal = { ...CALK, rotation: rot };
      const th = (rot * Math.PI) / 180;
      for (const [dx, dy] of [
        [30, 0],
        [0, 20],
        [-12, 7],
      ] as const) {
        const e = expectedShift(cal, SIZE, { x: 100, y: 100 }, { x: 100 + dx, y: 100 + dy });
        expect(e.du).toBeCloseTo(cal.pxPerMm * (dx * Math.cos(th) + dy * Math.sin(th)), 6);
        expect(e.dv).toBeCloseTo(-cal.pxPerMm * (-dx * Math.sin(th) + dy * Math.cos(th)), 6);
      }
    },
  );

  it('is the shift the pictures really show: a +X hop moves the content by the expected sign and size', () => {
    // rendered with the placement's own transform: the content lies where the mapping says, at every rotation
    // a wrong sign or axis puts the content where the estimator does not look and refuses ('score'): the fit must be there
    for (const rotation of [0, 90, -90, 180, 37, -179.58]) {
      const o = trial({ scale: 1, move: { x: 20, y: 0 }, rotation, table: world });
      expect(o.fit, `rotation ${rotation}: ${o.reason}`).not.toBeNull();
      expect(o.fit!.scale).toBeCloseTo(1, 1);
    }
  });
});

describe('recovering the scale of a synthetic table', () => {
  const scales = [0.55, 0.68, 0.8, 1.0, 1.11, 1.3, 1.5];

  it.each(scales)('along X at the probe hop, s = %s (within 1 %)', (s) => {
    const o = trial({ scale: s, move: along(HOP_X, 'x') });
    expect(o.reason).toBeNull();
    expect(Math.abs(o.fit!.scale / s - 1)).toBeLessThan(0.01);
  });

  it.each(scales)('along Y at the probe hop, s = %s (within 1 %)', (s) => {
    const o = trial({ scale: s, move: along(HOP_Y, 'y') });
    expect(o.reason).toBeNull();
    expect(Math.abs(o.fit!.scale / s - 1)).toBeLessThan(0.01);
  });

  it("recovers every s from 0.55 to 1.5 within 1.5 % at the hops the probe really takes (`probePlan`'s, not the constants above)", () => {
    const plan = probePlan(
      [
        { x: 60, y: 60 },
        { x: 260, y: 60 },
        { x: 260, y: 200 },
        { x: 60, y: 200 },
      ],
      CALK,
      SIZE,
    )!;
    // the plan promises every s up to 1.5: the estimator's own refusal at the last answerable sample ('edge-high') must not
    // take a true 1.5 – the plan's hops keep two coarse steps beyond it
    for (const axis of ['x', 'y'] as const)
      for (const s of [0.55, 0.6, 0.68, 0.8, 1.0, 1.11, 1.3, 1.4, 1.45, 1.49, 1.5]) {
        const o = trial({ scale: s, move: along(plan.hops[axis]!, axis) });
        expect(
          o.fit,
          `${axis} hop ${plan.hops[axis]!.toFixed(2)} mm, s = ${s}: ${o.reason}`,
        ).not.toBeNull();
        expect(Math.abs(o.fit!.scale / s - 1)).toBeLessThan(0.015);
      }
  });

  it('does not mind a different vignette or a different exposure of the two pictures', () => {
    for (const shots of [
      [
        { vignette: 0.3, seed: 1 },
        { vignette: 0.1, seed: 2 },
      ],
      [
        { vignette: 0.3, exposure: 0.7, seed: 1 },
        { vignette: 0.3, exposure: 1.2, seed: 2 },
      ],
    ] as [Shot, Shot][]) {
      const o = trial({ scale: 0.7, move: along(HOP_X, 'x'), shots });
      expect(o.reason).toBeNull();
      expect(Math.abs(o.fit!.scale / 0.7 - 1)).toBeLessThan(0.01);
    }
  });

  it('holds with sensor noise on a faint table (sigma 20–30, contrast 0.3): within 3 % where it answers, and answers', () => {
    for (const noise of [20, 30]) {
      for (const s of [0.68, 1.0, 1.3]) {
        const o = trial({
          scale: s,
          move: along(HOP_X, 'x'),
          table: withContrast(world, 0.3),
          shots: [
            { vignette: 0.3, noise, seed: 11 },
            { vignette: 0.3, noise, seed: 12 },
          ],
        });
        // a refusal is allowed (never a wrong value) – for this noise it is the correlation that is too weak
        if (o.fit) expect(Math.abs(o.fit.scale / s - 1)).toBeLessThan(0.03);
        else expect(['score', 'margin']).toContain(o.reason);
      }
    }
    // …and at least the sigma-20 case answers at all (the gate is not a wall)
    const ok = trial({
      scale: 0.68,
      move: along(HOP_X, 'x'),
      table: withContrast(world, 0.3),
      shots: [
        { vignette: 0.3, noise: 20, seed: 11 },
        { vignette: 0.3, noise: 20, seed: 12 },
      ],
    });
    expect(ok.fit).not.toBeNull();
  });

  it.each([320, 480, 640])(
    'works on a frame %s px wide (thresholds scale with the width)',
    (width) => {
      const o = trial({ scale: 0.7, move: along(HOP_X, 'x'), width });
      expect(o.reason).toBeNull();
      expect(Math.abs(o.fit!.scale / 0.7 - 1)).toBeLessThan(0.015);
    },
  );

  it('finds no lateral drift where the camera is turned (a hop that runs diagonally in the picture)', () => {
    for (const rotation of [0, 37, 90]) {
      const o = trial({ scale: 0.8, move: along(HOP_X, 'x'), rotation });
      if (o.fit) {
        expect(Math.abs(o.fit.scale / 0.8 - 1)).toBeLessThan(0.015);
        expect(Math.abs(o.fit.lateral)).toBeLessThan(2);
      }
    }
  });
});

describe('the guards that no other gate stands in for (each refuses an input the rest would take)', () => {
  it('edge-high: the best sample at the end of what the overlap shows is no answer – the true s may lie beyond (1.52 along X, 1.55 along Y)', () => {
    const x = trial({ scale: 1.52, move: along(HOP_X, 'x') });
    expect(x.fit).toBeNull();
    expect(x.reason).toBe('edge-high');
    const y = trial({ scale: 1.55, move: along(HOP_Y, 'y') });
    expect(y.fit).toBeNull();
    expect(y.reason).toBe('edge-high');
  });

  it('edge-low: a value just under the range of the pair is "edge-low", not a fit of 0.52', () => {
    const o = trial({ scale: 0.52, move: along(HOP_Y, 'y') });
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('edge-low');
  });

  it('geometry: a hop so long that fewer than five shifts of the search can be answered', () => {
    const o = trial({ scale: 0.51, move: along(90, 'x') });
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('geometry');
  });

  it('a half of the picture that does not overlap enough at the shift found is no half (diagonal hop, camera turned 45°)', () => {
    for (const mm of [26, 28, 30]) {
      const o = trial({ scale: 1, move: along(mm, 'x'), rotation: 45 });
      expect(o.fit, `${mm} mm`).toBeNull();
      expect(o.reason).toBe('halves-none');
    }
  });

  it('thresholds in px follow the width of the frame: a 10–16 mm hop on a 320 px frame is not "short"', () => {
    for (const mm of [10, 13, 16]) {
      const o = trial({ scale: 1, move: along(mm, 'x'), width: 320 });
      expect(o.fit, `${mm} mm: ${o.reason}`).not.toBeNull();
      expect(o.fit!.scale).toBeCloseTo(1, 2);
    }
  });

  it('…and a sideways drift of 0.9 mm on a 1280 px frame is inside the 8 px of a 640 px one, doubled', () => {
    const o = trial({
      scale: 1,
      move: { x: HOP_X, y: 0.9 },
      claim: along(HOP_X, 'x'),
      width: 1280,
    });
    expect(o.fit, `${o.reason}`).not.toBeNull();
    expect(o.fit!.scale).toBeCloseTo(1, 2);
  });
});

describe('what it refuses', () => {
  it('a plain table: no texture', () => {
    const o = trial({ scale: 1, move: along(HOP_X, 'x'), table: plainTable });
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('score');
  });

  it.each([8, 10])(
    'a lattice with a period of %s mm: the answer is ambiguous by a period',
    (period) => {
      // the hop is three or four periods: every s that moves it by a whole number of periods fits as well
      const o = trial({ scale: 1, move: along(HOP_X, 'x'), table: latticeTable(period) });
      expect(o.fit).toBeNull();
    },
  );

  it('stripes across X when the hop runs along Y: nothing to see along it', () => {
    const o = trial({ scale: 1, move: along(HOP_Y, 'y'), table: stripesTable(6) });
    expect(o.fit).toBeNull();
    expect(['edge-low', 'margin', 'score']).toContain(o.reason);
  });

  it('the same picture twice: nothing moved, so a claim of 20 mm or more is no answer, and one under 9.8 mm is "short"', () => {
    const long = trial({ scale: 1, move: { x: 0, y: 0 }, claim: along(20, 'x') });
    expect(long.fit).toBeNull();
    const longer = trial({ scale: 1, move: { x: 0, y: 0 }, claim: along(31, 'x') });
    expect(longer.fit).toBeNull();
    const short = trial({ scale: 1, move: { x: 0, y: 0 }, claim: along(9.7, 'x') });
    expect(short.reason).toBe('short');
    expect(short.fit).toBeNull();
  });

  it('two places that do not overlap at all', () => {
    const o = trial({ scale: 1, move: { x: 180, y: 0 }, claim: along(HOP_X, 'x') });
    expect(o.fit).toBeNull();
  });

  it('two places that overlap by less than the pair can answer', () => {
    // 90 mm at 6.1 px/mm is 548 px of a 448 px window: nothing left to compare; the claim is the probe's hop
    const o = trial({ scale: 1, move: { x: 75, y: 0 }, claim: along(HOP_X, 'x') });
    expect(o.fit).toBeNull();
  });

  it('a move that drifted sideways: the peak lies across the claimed direction, so the length along it is no answer', () => {
    // 1.6 mm across at 6.1 px/mm is 9.8 px: beyond the 8 px the peak may lie off the line
    const o = trial({ scale: 1, move: { x: HOP_X, y: 1.6 }, claim: along(HOP_X, 'x') });
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('lateral');
    // a little drift is fine and is reported
    const ok = trial({ scale: 1, move: { x: HOP_X, y: 0.8 }, claim: along(HOP_X, 'x') });
    expect(ok.fit!.scale).toBeCloseTo(1, 2);
    expect(Math.abs(ok.fit!.lateral)).toBeGreaterThan(3);
  });

  it('pictures of different sizes', () => {
    const a = scalePicture(renderFrame(CALK, { x: 0, y: 0 }, SIZE), CALK.pxPerMm);
    const b = scalePicture(renderFrame(CALK, { x: 0, y: 0 }, { width: 320, height: 180 }), 3);
    expect(measure(a, b, { du: -190, dv: 0 }).reason).toBe('size');
  });
});

describe('a picture that does not hold one scale (lens, tilt): refused by the halves and by the rim', () => {
  /** B made of two renders at different scales: the part of the frame where `second(x, y)` holds is from the second */
  function mixed(s1: number, s2: number, second: (x: number, y: number) => boolean) {
    const A = { x: 120, y: 90 };
    const B = { x: 151, y: 90 };
    const at = (k: number) => ({ ...CALK, pxPerMm: CALK.pxPerMm * k });
    const one = renderFrame(at(s1), B, SIZE, { vignette: 0.3, seed: 2 });
    const two = renderFrame(at(s2), B, SIZE, { vignette: 0.3, seed: 2 });
    const data = new Uint8ClampedArray(one.data);
    for (let y = 0; y < SIZE.height; y++)
      for (let x = 0; x < SIZE.width; x++)
        if (second(x, y))
          for (let c = 0; c < 4; c++)
            data[(y * 640 + x) * 4 + c] = two.data[(y * 640 + x) * 4 + c]!;
    const pa = scalePicture(renderFrame(at(0.68), A, SIZE, { vignette: 0.3 }), CALK.pxPerMm);
    const pb = scalePicture({ data, width: 640, height: 360 }, CALK.pxPerMm);
    return measure(pa, pb, expectedShift(CALK, SIZE, A, B));
  }

  it('the lower half at another scale than the upper: no half-by-half agreement', () => {
    const o = mixed(0.68, 0.75, (_x, y) => y >= 180);
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('halves-none');
  });

  /** B with the part where `second(x, y)` holds shown the camera `d` mm further along the hop – a half that shifts by another amount */
  function shifted(
    d: number,
    second: (x: number, y: number) => boolean,
    axis: 'x' | 'y',
    hop: number,
  ) {
    const A = { x: 120, y: 90 };
    const B = { x: A.x + (axis === 'x' ? hop : 0), y: A.y + (axis === 'y' ? hop : 0) };
    const truth = { ...CALK, pxPerMm: CALK.pxPerMm * 0.68 };
    const one = renderFrame(truth, B, SIZE, { vignette: 0.3, seed: 2 });
    const two = renderFrame(
      truth,
      { x: B.x + (axis === 'x' ? d : 0), y: B.y + (axis === 'y' ? d : 0) },
      SIZE,
      { vignette: 0.3, seed: 2 },
    );
    const data = new Uint8ClampedArray(one.data);
    for (let y = 0; y < SIZE.height; y++)
      for (let x = 0; x < SIZE.width; x++)
        if (second(x, y))
          for (let c = 0; c < 4; c++)
            data[(y * 640 + x) * 4 + c] = two.data[(y * 640 + x) * 4 + c]!;
    const pa = scalePicture(renderFrame(truth, A, SIZE, { vignette: 0.3 }), CALK.pxPerMm);
    const pb = scalePicture({ data, width: 640, height: 360 }, CALK.pxPerMm);
    return measure(pa, pb, expectedShift(CALK, SIZE, A, B));
  }

  it('both halves find a shift but they differ by more than 5 %: refused as halves-differ (along Y 0.9 mm = 5.5 %, where 5 % is 3.6 px – inside the search of a half); 0.5 mm is taken', () => {
    // the right half shown further along the hop: its content shifts by 3.7 px more than the left half's 68 px
    const differ = shifted(0.9, (x) => x >= 320, 'y', 16.4);
    expect(differ.fit).toBeNull();
    expect(differ.reason).toBe('halves-differ');
    const near = shifted(0.5, (x) => x >= 320, 'y', 16.4);
    expect(near.reason).toBeNull();
    expect(near.fit!.halves![1] / near.fit!.halves![0]).toBeGreaterThan(1.02);
    expect(near.fit!.halves![1] / near.fit!.halves![0]).toBeLessThan(1.05);
  });

  it('…the same along X: the lower half 2 mm further along refuses, 1.5 mm is taken', () => {
    expect(shifted(2, (_x, y) => y >= 180, 'x', 30.27).reason).toBe('halves-differ');
    expect(shifted(1.5, (_x, y) => y >= 180, 'x', 30.27).reason).toBeNull();
  });

  it('the middle (the inner 0.5 window) at another scale than the rest: the rim check refuses (inner against the whole 0.7 window, rimTol 2 %)', () => {
    const o = mixed(0.68, 0.76, (x, y) => Math.abs(x - 320) < 160 && Math.abs(y - 180) < 90);
    expect(o.fit).toBeNull();
    expect(o.reason).toBe('rim-differs');
    // a small difference of the two (0.68 against 0.70) is inside what is allowed
    expect(
      mixed(0.68, 0.7, (x, y) => Math.abs(x - 320) < 160 && Math.abs(y - 180) < 90).fit,
    ).not.toBeNull();
  });
});

describe('limits, pinned as limits', () => {
  it('a scale that changes only in the ring beyond the 0.7 window is NOT seen: the outer 0.9 window cannot disagree with an answer the ring does not make (lens distortion at the rim is not corrected)', () => {
    // B rendered at 0.68; the ring between the 0.7 and the 0.9 window (|x − 320| ≥ 224 or |y − 180| ≥ 126, inside 0.9) at another scale
    const A = { x: 120, y: 90 };
    const B = { x: 151, y: 90 };
    const at = (k: number) => ({ ...CALK, pxPerMm: CALK.pxPerMm * k });
    for (const other of [0.72, 0.8, 0.9]) {
      const one = renderFrame(at(0.68), B, SIZE, { vignette: 0.3, seed: 2 });
      const two = renderFrame(at(other), B, SIZE, { vignette: 0.3, seed: 2 });
      const data = new Uint8ClampedArray(one.data);
      for (let y = 0; y < SIZE.height; y++)
        for (let x = 0; x < SIZE.width; x++) {
          const inner = Math.abs(x - 320) < 224 && Math.abs(y - 180) < 126;
          const outer = Math.abs(x - 320) < 288 && Math.abs(y - 180) < 162;
          if (outer && !inner)
            for (let c = 0; c < 4; c++)
              data[(y * 640 + x) * 4 + c] = two.data[(y * 640 + x) * 4 + c]!;
        }
      const pa = scalePicture(renderFrame(at(0.68), A, SIZE, { vignette: 0.3 }), CALK.pxPerMm);
      const pb = scalePicture({ data, width: 640, height: 360 }, CALK.pxPerMm);
      const o = measure(pa, pb, expectedShift(CALK, SIZE, A, B));
      expect(o.reason, `ring at ${other}`).toBeNull();
      expect(o.fit!.scale).toBeCloseTo(0.68, 2);
    }
  });

  it('the floor of the correlation: a pair that correlates at 0.18 (sensor noise 40 on a faint table) is refused although its value would be right', () => {
    const A = { x: 120, y: 90 };
    const B = { x: 151, y: 90 };
    const truth = { ...CALK, pxPerMm: CALK.pxPerMm * 0.68 };
    const faint = withContrast(world, 0.3);
    const pair = (noise: number) => {
      const pa = scalePicture(
        renderFrame(truth, A, SIZE, { vignette: 0.3, noise, seed: 11 }, faint),
        CALK.pxPerMm,
      );
      const pb = scalePicture(
        renderFrame(truth, B, SIZE, { vignette: 0.3, noise, seed: 12 }, faint),
        CALK.pxPerMm,
      );
      const e = expectedShift(CALK, SIZE, A, B);
      return { weak: measure(pa, pb, e), free: measure(pa, pb, e, { minScore: 0 }) };
    };
    const refused = pair(40);
    expect(refused.weak.reason).toBe('score');
    expect(refused.weak.coarse!.score).toBeGreaterThan(0.1);
    expect(refused.weak.coarse!.score).toBeLessThan(0.2);
    // without the floor it gives a value, and a right one: the floor is a choice, not a necessity
    expect(refused.free.fit!.scale).toBeCloseTo(0.68, 1);
    // a little less noise correlates at 0.26 and is taken
    const taken = pair(30);
    expect(taken.weak.reason).toBeNull();
    expect(taken.weak.coarse!.score).toBeGreaterThan(0.2);
  });

  it('a wrong claim inside the range is accepted: 39 mm moved where 40 are believed reads as a scale of 0.975', () => {
    // the estimator cannot tell the camera's magnification from the machine's real travel
    const o = trial({ scale: 1, move: along(39, 'x'), claim: along(40, 'x') });
    expect(o.reason).toBeNull();
    expect(o.fit!.scale).toBeCloseTo(0.975, 2);
  });

  it('at the scan step the answerable range ends near 0.82: a true scale above 0.9 is no value', () => {
    const o = trial({ scale: 0.95, move: along(56.88, 'x') });
    expect(o.fit).toBeNull();
    expect(o.answerable![1]).toBeLessThan(0.85);
  });
});

describe('answerableUpTo', () => {
  it('is 288 px of shift along X and 162 along Y on the 640 × 360 frame (hand check: min of 0.75 · 448, 0.9 · 320)', () => {
    expect(answerableUpTo({ du: 192, dv: 0 }, SIZE) * 192).toBeCloseTo(288, 0);
    expect(answerableUpTo({ du: 0, dv: 108 }, SIZE) * 108).toBeCloseTo(162, 0);
    // the whole-window bound alone (no rim check) is 336 and 189
    expect(answerableUpTo({ du: 192, dv: 0 }, SIZE, { skipRim: true }) * 192).toBeCloseTo(336, 0);
    expect(answerableUpTo({ du: 0, dv: 108 }, SIZE, { skipRim: true }) * 108).toBeCloseTo(189, 0);
  });

  it('is next to 0 for a shift that is far beyond the picture', () => {
    expect(answerableUpTo({ du: 1e9, dv: 0 }, SIZE)).toBeLessThan(1e-3);
  });
});

describe('the sliced measurement', () => {
  it('measureScale is the fit of the drained generator, and the draining is the same outcome', () => {
    const A = { x: 120, y: 90 };
    const truth = { ...CALK, pxPerMm: CALK.pxPerMm * 0.7 };
    const pa = scalePicture(renderFrame(truth, A, SIZE, { vignette: 0.3 }), CALK.pxPerMm);
    const pb = scalePicture(
      renderFrame(truth, { x: 151, y: 90 }, SIZE, { vignette: 0.3, seed: 2 }),
      CALK.pxPerMm,
    );
    const e = expectedShift(CALK, SIZE, A, { x: 151, y: 90 });
    const drained = drain(measureSteps(pa, pb, e));
    expect(measureScale(pa, pb, e)).toEqual(drained.fit);
    expect(drained.fit).not.toBeNull();
  });

  it('yields in blocks: at most COARSE_BLOCK coarse shifts or one row of a fine search between two yields', () => {
    const truth = { ...CALK, pxPerMm: CALK.pxPerMm * 0.7 };
    const A = { x: 120, y: 90 };
    const pa = scalePicture(renderFrame(truth, A, SIZE, { vignette: 0.3 }), CALK.pxPerMm);
    const pb = scalePicture(
      renderFrame(truth, { x: 151, y: 90 }, SIZE, { vignette: 0.3, seed: 2 }),
      CALK.pxPerMm,
    );
    const steps = measureSteps(pa, pb, expectedShift(CALK, SIZE, A, { x: 151, y: 90 }));
    let coarse = 0;
    let fine = 0;
    let slices = 0;
    for (;;) {
      const n = steps.next();
      if (n.done) break;
      slices++;
      if (n.value.kind === 'coarse') {
        coarse++;
        expect(n.value.samples).toBeGreaterThan(0);
        expect(n.value.samples).toBeLessThanOrEqual(COARSE_BLOCK);
      } else {
        fine++;
        expect(n.value.samples).toBe(1);
      }
    }
    expect(coarse).toBeGreaterThan(3);
    // whole window, both halves, inner and outer rim: five searches of 13 rows (2 · 6 + 1)
    expect(fine).toBe(5 * 13);
    expect(slices).toBe(coarse + fine);
  });
});

describe('steadyPair', () => {
  const frame = (spindle: { x: number; y: number }, shot: Shot = {}, table: Table = world) =>
    scalePicture(renderFrame(CALK, spindle, SIZE, { vignette: 0.3, ...shot }, table), CALK.pxPerMm);

  it('the same place twice is steady, also with different sensor noise', () => {
    expect(steadyPair(frame({ x: 100, y: 100 }), frame({ x: 100, y: 100 }))).toBe('steady');
    expect(
      steadyPair(
        frame({ x: 100, y: 100 }, { noise: 4, seed: 1 }),
        frame({ x: 100, y: 100 }, { noise: 4, seed: 2 }),
      ),
    ).toBe('steady');
  });

  it('a picture a few mm away is moving – never taken for a pair with nothing to compare', () => {
    for (const mm of [0.3, 1, 3, 8, 25]) {
      expect(steadyPair(frame({ x: 100, y: 100 }), frame({ x: 100 + mm, y: 100 }))).toBe('moving');
    }
  });

  it('the same place with much sensor noise is no steady pair: the two looks must correlate (score 0.5)', () => {
    // at sigma 30 two looks of one place still correlate; at 60 they do not – the picture is not trusted for a stop
    expect(
      steadyPair(
        frame({ x: 100, y: 100 }, { noise: 30, seed: 1 }),
        frame({ x: 100, y: 100 }, { noise: 30, seed: 2 }),
      ),
    ).toBe('steady');
    expect(
      steadyPair(
        frame({ x: 100, y: 100 }, { noise: 60, seed: 1 }),
        frame({ x: 100, y: 100 }, { noise: 60, seed: 2 }),
      ),
    ).toBe('moving');
  });

  it('a second look dominated by another texture is moving; a fair mixture of the same one is steady', () => {
    // NOTE (measured, mutation check): the score floor STEADY_SCORE = 0.5 never decided alone in any construction tried – where the
    // correlation falls under 0.5 the peak has already left (0, 0) by more than 0.35 px – so deleting it is not caught by a test
    const a = frame({ x: 100, y: 100 });
    const other = frame({ x: 300, y: 40 });
    const mix = (k: number) => ({ ...a, gray: a.gray.map((v, i) => v + k * other.gray[i]!) });
    expect(steadyPair(a, mix(1))).toBe('steady');
    expect(steadyPair(a, mix(2))).toBe('moving');
  });

  it('0.3 px is still steady, 0.55 px and 1.8 px are not (STEADY_PX = 0.35 of a 640 px frame; 1 mm = 6.1 px here)', () => {
    // 0.03 mm = 0.18 px, 0.05 mm = 0.30 px: steady; 0.09 mm = 0.55 px, 0.3 mm = 1.8 px: moving
    const at = (dx: number) =>
      steadyPair(frame({ x: 100, y: 100 }), frame({ x: 100 + dx, y: 100 }));
    expect(at(0.03)).toBe('steady');
    expect(at(0.05)).toBe('steady');
    expect(at(0.09)).toBe('moving');
    expect(at(0.3)).toBe('moving');
    // across the shift as well
    const across = (dy: number) =>
      steadyPair(frame({ x: 100, y: 100 }), frame({ x: 100, y: 100 + dy }));
    expect(across(0.05)).toBe('steady');
    expect(across(0.09)).toBe('moving');
  });

  it('a surface with nothing on it is blank (no variance) – and one of pictures of different sizes is moving', () => {
    expect(
      steadyPair(frame({ x: 0, y: 0 }, {}, plainTable), frame({ x: 0, y: 0 }, {}, plainTable)),
    ).toBe('blank');
    const small = scalePicture(renderFrame(CALK, { x: 0, y: 0 }, { width: 320, height: 180 }), 3);
    expect(steadyPair(frame({ x: 0, y: 0 }), small)).toBe('moving');
  });
});
