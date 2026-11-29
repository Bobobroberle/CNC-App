/**
 * The scale estimator on REAL pictures: five consecutive stops of the operator's recording of the table "Mit Halt (genau)"
 * (an MDF board with one screw head and hand-written numbers, no people). 640 × 360, read at k = 1/3 of the camera's
 * 1920 × 1080: the calibration there was 18.2908 px/mm (6.0969 px/mm on this frame), rotation -179.579°, offset
 * (-69.981, -21.798). 5→6, 6→7 and 7→8 are X neighbours (56.88 mm apart at the scan's stops, 56.86 as laid out here), 8→9 are
 * Y neighbours (32.4 mm). The content shifts by 236–238 px between X neighbours where the calibration expects 346.7: the
 * real px/mm of the board is 0.68–0.70 of the calibrated one.
 *
 * The fixtures are the pictures as 8-bit luminance (`pic<n>.gray.z`, zlib level 9, 640 × 360 bytes inflated), made from the
 * JPEGs of the recording (the operator's own pictures of his own table, frames rest/00002–00006 of his scan recording, kept
 * here as the .z files only) with this exact script (PIL 12.3.0; the grey floor differs from the app's float
 * luminance by less than one level, which the high-pass removes – the test below holds the colour-run numbers to 0.002).
 * THE JPEGs ARE NOT KEPT IN THE REPO: the `.z` files are the source of record, and the script below documents how they were made
 * (SRC was a session-local folder of those JPEGs), it cannot be re-run from the tree; the files are pinned by their sha-256
 * below (`FIXTURE_SHA`), so a changed fixture is a decision and not an accident:
 *
 *   python3 -I - <<'PY'
 *   from PIL import Image; import zlib
 *   SRC='<folder with the five JPEGs>'
 *   for i in (5,6,7,8,9):
 *       im=Image.open(f'{SRC}/{i}.jpg').convert('RGB'); assert im.size==(640,360)
 *       px=im.tobytes()
 *       g=bytes((px[j]*77+px[j+1]*150+px[j+2]*29)>>8 for j in range(0,len(px),3))
 *       open(f'apps/control/test/fixtures/scale/pic{i}.gray.z','wb').write(zlib.compress(g,9))
 *   PY
 *
 * What this shows and what it does not: the three clear pairs give 0.681–0.686 at the scan's own steps (the estimator was set
 * on exactly these – the thresholds are fitted to five pictures of one board, not validated on a second table), and every
 * wrong claim on the five pictures is refused. It says nothing of the precision at the short hops of the probe on a real camera.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { CameraCalibration } from '../src/lib/camera';
import type { Frame } from '../src/lib/mosaic';
import { expectedShift, measure, scalePicture, type ScalePicture } from '../src/lib/scaleMeasure';

const CAL: CameraCalibration = {
  offsetX: -69.98079299594573,
  offsetY: -21.79763792060897,
  pxPerMm: 18.290823325462103 / 3,
  rotation: -179.57922726173365,
};
const SIZE = { width: 640, height: 360 };

function load(i: number): Frame {
  const g = inflateSync(readFileSync(new URL(`./fixtures/scale/pic${i}.gray.z`, import.meta.url)));
  expect(g.length).toBe(640 * 360);
  const data = new Uint8ClampedArray(640 * 360 * 4);
  for (let j = 0; j < g.length; j++) {
    data[j * 4] = data[j * 4 + 1] = data[j * 4 + 2] = g[j]!;
    data[j * 4 + 3] = 255;
  }
  return { data, width: 640, height: 360 };
}

/** The first 16 hex digits of the sha-256 of each fixture file as it was made from the recording */
const FIXTURE_SHA: Record<number, string> = {
  5: '21a0785bb6e5e6ac',
  6: 'aa8f61d9e382bf33',
  7: '810f5744b81adca3',
  8: '3751639973e099eb',
  9: 'ba9325d0db1fdca8',
};

const P: Record<number, ScalePicture> = {};
for (const i of [5, 6, 7, 8, 9]) P[i] = scalePicture(load(i), CAL.pxPerMm);

// the spindle positions of the recording's stops (run1 of the prototype)
const X0 = { x: 156.18, y: 73.02 };
const X1 = { x: 213.04, y: 73.02 };
const Y0 = { x: 326.78, y: 73.02 };
const Y1 = { x: 326.78, y: 105.42 };
const claim = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  expectedShift(CAL, SIZE, from, to);
const EX = claim(X0, X1);
const EY = claim(Y0, Y1);

describe('the scale of the real board', () => {
  it('the fixtures are the files that were made from the recording (sha-256)', () => {
    for (const [i, sha] of Object.entries(FIXTURE_SHA)) {
      const bytes = readFileSync(new URL(`./fixtures/scale/pic${i}.gray.z`, import.meta.url));
      expect(createHash('sha256').update(bytes).digest('hex').slice(0, 16)).toBe(sha);
    }
  });

  it('maps the scan steps to the shifts the placement expects', () => {
    expect(EX.du).toBeCloseTo(-346.66, 1);
    expect(EX.dv).toBeCloseTo(-2.55, 1);
    expect(EY.du).toBeCloseTo(-1.45, 1);
    expect(EY.dv).toBeCloseTo(197.54, 1);
  });

  it('measures 0.686 / 0.681 / 0.681 on the three clear pairs', () => {
    const a = measure(P[5]!, P[6]!, EX);
    const b = measure(P[6]!, P[7]!, EX);
    const c = measure(P[8]!, P[9]!, EY);
    expect(a.reason).toBeNull();
    expect(b.reason).toBeNull();
    expect(c.reason).toBeNull();
    expect(a.fit!.scale).toBeCloseTo(0.686, 2);
    expect(b.fit!.scale).toBeCloseTo(0.681, 2);
    expect(c.fit!.scale).toBeCloseTo(0.681, 2);
    // the operator's own measurement of the content shift (0.68 ± 0.04)
    expect(Math.abs(a.fit!.scale - 0.68)).toBeLessThan(0.04);
    // the colour pictures gave 0.6861 / 0.6806 / 0.6808 – the grey fixture agrees to 0.002
    expect(Math.abs(a.fit!.scale - 0.6861)).toBeLessThan(0.002);
    expect(Math.abs(b.fit!.scale - 0.6806)).toBeLessThan(0.002);
    expect(Math.abs(c.fit!.scale - 0.6808)).toBeLessThan(0.002);
    for (const r of [a, b, c]) expect(Math.abs(r.fit!.lateral)).toBeLessThan(2);
  });

  it('never gives a wrong value for the marginal pair 7→8 (bland: pinned neither way)', () => {
    const r = measure(P[7]!, P[8]!, EX);
    if (r.fit) expect(Math.abs(r.fit.scale - 0.68)).toBeLessThan(0.04);
    else expect(r.reason).not.toBeNull();
  });

  it('refuses every wrong claim on the five pictures', () => {
    const claims = [claim(X0, X1), claim(X1, X0), claim(Y0, Y1), claim(Y1, Y0)];
    const truth = new Set(['5>6:0', '6>5:1', '6>7:0', '7>6:1', '7>8:0', '8>7:1', '8>9:2', '9>8:3']);
    let trials = 0;
    const accepted: string[] = [];
    for (const a of [5, 6, 7, 8, 9])
      for (const b of [5, 6, 7, 8, 9]) {
        if (a === b) continue;
        claims.forEach((e, ci) => {
          if (truth.has(`${a}>${b}:${ci}`)) return;
          trials++;
          const r = measure(P[a]!, P[b]!, e);
          if (r.fit) accepted.push(`${a}>${b}:${ci} s=${r.fit.scale.toFixed(3)}`);
        });
      }
    expect(trials).toBeGreaterThanOrEqual(40);
    expect(accepted).toEqual([]);
  });
});
