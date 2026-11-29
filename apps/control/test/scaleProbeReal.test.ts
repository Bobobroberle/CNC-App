/**
 * The scale probe on the REAL pictures of the operator's table (the fixtures of `scaleMeasureReal.test.ts`), through the whole
 * driver – the pictures as the app hands them over: 640 × 360 read at k = 1/3 of the camera's 1920 × 1080, the calibration the
 * FULL-size one. That is the path the app takes to the estimator on a real camera: the probe prepares each picture with the
 * calibrated px/mm of the picture AS READ (`pxPerMm · k`). Prepared with the full-size px/mm instead – the filter 3× too wide –
 * every true pair is refused (halves-none, margin, rim-none), which no synthetic test notices.
 *
 * The five recorded pictures cannot make one three-stop chain: the pair 5→6 is an X pair and 8→9 a Y pair, so each runs as a
 * probe with one axis (two stops). The deps report the spindle positions of the recording (what the machine reported then), not
 * the stops of the plan; the plan only has to have room for the axis.
 *
 * What this shows and what it does not: a real probe with real pictures at the SCAN's own steps (56.9 and 32.4 mm), not at the
 * probe's short hops of 30 and 16 mm – nothing here says how a real camera fares at those; the thresholds were set on these five.
 */
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { CameraCalibration, Point } from '../src/lib/camera';
import type { Frame } from '../src/lib/mosaic';
import { scaleProbe, type ProbeDeps, type ProbeInput } from '../src/lib/scaleProbe';
import { decideScale } from '../src/lib/scanScale';

/** The camera as the app holds it: the full-size picture's calibration (1920 px wide) */
const CAL: CameraCalibration = {
  offsetX: -69.98079299594573,
  offsetY: -21.79763792060897,
  pxPerMm: 18.290823325462103,
  rotation: -179.57922726173365,
};
const K = 1 / 3;

function load(i: number): Frame {
  const g = inflateSync(readFileSync(new URL(`./fixtures/scale/pic${i}.gray.z`, import.meta.url)));
  const data = new Uint8ClampedArray(640 * 360 * 4);
  for (let j = 0; j < g.length; j++) {
    data[j * 4] = data[j * 4 + 1] = data[j * 4 + 2] = g[j]!;
    data[j * 4 + 3] = 255;
  }
  return { data, width: 640, height: 360 };
}

// the spindle positions of the recording's stops
const X0 = { x: 156.18, y: 73.02 };
const X1 = { x: 213.04, y: 73.02 };
const Y0 = { x: 326.78, y: 73.02 };
const Y1 = { x: 326.78, y: 105.42 };

/** A probe of one axis: stop `i` shows picture `pics[i]` (both looks the same picture) and reports `at[i]` */
async function probe(points: Point[], pics: number[], at: Point[]) {
  const frames = pics.map(load);
  let stop = -1;
  const deps: ProbeDeps = {
    cal: CAL,
    async move() {
      stop++;
      return true;
    },
    async look() {
      return { read: { frame: frames[stop]!, k: K }, spindle: at[stop]! };
    },
    cancelled: () => false,
    async turn() {},
  };
  const input: ProbeInput = {
    points,
    video: false,
    readable: true,
    frame: { width: 640, height: 360, k: K },
  };
  return scaleProbe(input, deps);
}

// a hull with room along one axis only (less than 8 mm along the other)
const ALONG_X: Point[] = [
  { x: 60, y: 100 },
  { x: 260, y: 103 },
];
const ALONG_Y: Point[] = [
  { x: 100, y: 60 },
  { x: 103, y: 260 },
];

describe('the probe on the operator’s real pictures', () => {
  it('X: pictures 5 → 6 give 0.686 (the picture read at k = 1/3, prepared at the calibration of the picture as read)', async () => {
    const r = await probe(ALONG_X, [5, 6], [X0, X1]);
    expect(r.end).toBe('done');
    expect(r.plan!.axes).toEqual(['x']);
    expect(r.stops.map((x) => x.state)).toEqual(['steady', 'steady']);
    expect(r.axes.x.reading.reason).toBeNull();
    expect(r.axes.x.reading.s!).toBeCloseTo(0.686, 2);
    const d = decideScale(r.axes.x.reading, r.axes.y.reading);
    expect(d.target!).toBeCloseTo(0.686, 2);
    expect(d.inBand).toBe(false);
  });

  it('Y: pictures 8 → 9 give 0.681', async () => {
    const r = await probe(ALONG_Y, [8, 9], [Y0, Y1]);
    expect(r.end).toBe('done');
    expect(r.plan!.axes).toEqual(['y']);
    expect(r.axes.y.reading.reason).toBeNull();
    expect(r.axes.y.reading.s!).toBeCloseTo(0.681, 2);
  });

  it('6 → 7 gives 0.681 as well', async () => {
    const r = await probe(ALONG_X, [6, 7], [X0, X1]);
    expect(r.axes.x.reading.s!).toBeCloseTo(0.681, 2);
  });
});
