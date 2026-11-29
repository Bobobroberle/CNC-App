import type { CameraCalibration } from '../src/lib/camera';
import type { Frame } from '../src/lib/mosaic';
import { applyTransform, imageTransform } from '../src/lib/photomap';

/**
 * A made-up table for the tests of the photo map: a texture with features of several sizes (wood-like), known at
 * every machine point, and a camera that photographs it with a vignette and a brightness of its own.
 */
function hash(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function valueNoise(x: number, y: number, scale: number, seed: number): number {
  const fx = x / scale;
  const fy = y / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const ax = smooth(fx - ix);
  const ay = smooth(fy - iy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a * (1 - ax) * (1 - ay) + b * ax * (1 - ay) + c * (1 - ax) * ay + d * ax * ay;
}

/** The table at machine point (x, y) mm: RGB. */
export function world(x: number, y: number): [number, number, number] {
  const n =
    0.45 * valueNoise(x, y, 14, 1) + 0.35 * valueNoise(x, y, 5, 2) + 0.2 * valueNoise(x, y, 2, 3);
  const lum = 70 + 140 * n;
  return [lum + 18, lum * 0.86 + 8, lum * 0.66];
}

export function lum([r, g, b]: [number, number, number]): number {
  return (r * 77 + g * 150 + b * 29) / 256;
}

export interface Shot {
  /** Darkening towards the corners: 0 none, 0.4 strong */
  vignette?: number;
  /** Brightness of this picture */
  exposure?: number;
  /** Sensor noise: standard deviation of a white noise added to every channel (grey levels); none by default */
  noise?: number;
  /** Seed of that noise: two pictures of one place differ in it (default 1) */
  seed?: number;
}

/** A seeded uniform random sequence in [0, 1) (mulberry32) – the same numbers on every machine */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adds seeded white noise of `sigma` grey levels (the same on all three channels) to a frame; the frame itself where sigma is 0 */
export function addNoise(f: Frame, sigma: number, seed = 1): Frame {
  if (!(sigma > 0)) return f;
  const r = rng(seed);
  const d = new Uint8ClampedArray(f.data);
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) * sigma;
    d[i] = d[i]! + g;
    d[i + 1] = d[i + 1]! + g;
    d[i + 2] = d[i + 2]! + g;
  }
  return { data: d, width: f.width, height: f.height };
}

export type Table = (x: number, y: number) => [number, number, number];

/** A table with nothing on it: one colour. The estimator must answer nothing. */
export const plainTable: Table = () => [150, 130, 100];

/** A lattice of dots with the given period (mm) in both directions: periodic, so a shift is ambiguous by a period */
export const latticeTable =
  (period: number): Table =>
  (x, y) => {
    const fx = (((x / period) % 1) + 1) % 1;
    const fy = (((y / period) % 1) + 1) % 1;
    const d = Math.hypot(fx - 0.5, fy - 0.5) * period;
    const v = d < period * 0.25 ? 60 : 200;
    return [v, v * 0.9, v * 0.8];
  };

/** Stripes across X with the given period (mm): the texture runs along Y, a shift along Y shows nothing */
export const stripesTable =
  (period: number): Table =>
  (x) => {
    const v = (((x / period) % 1) + 1) % 1 < 0.5 ? 70 : 200;
    return [v, v * 0.9, v * 0.8];
  };

/** The same table with its deviation from the mean colour scaled by `c` (0.3: a faint, low-contrast surface) */
export const withContrast =
  (table: Table, c: number): Table =>
  (x, y) => {
    const [r, g, b] = table(x, y);
    return [150 + (r - 150) * c, 130 + (g - 130) * c, 100 + (b - 100) * c];
  };

export function renderFrame(
  cal: CameraCalibration,
  spindle: { x: number; y: number },
  size: { width: number; height: number },
  shot: Shot = {},
  table: (x: number, y: number) => [number, number, number] = world,
): Frame {
  const { width: w, height: h } = size;
  const data = new Uint8ClampedArray(w * h * 4);
  const m = imageTransform(cal, spindle, size, { k: 1, left: 0, top: 0 });
  const v = shot.vignette ?? 0;
  const e = shot.exposure ?? 1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const p = applyTransform(m, { x: i + 0.5, y: j + 0.5 });
      // image transform with k = 1 and top = 0 gives (x, −y)
      const [r, g, b] = table(p.x, -p.y);
      const dx = i + 0.5 - w / 2;
      const dy = j + 0.5 - h / 2;
      const dark = 1 - v * ((dx * dx + dy * dy) / ((w * w + h * h) / 4));
      const k = dark * e;
      const o = (j * w + i) * 4;
      data[o] = r * k;
      data[o + 1] = g * k;
      data[o + 2] = b * k;
      data[o + 3] = 255;
    }
  }
  return shot.noise
    ? addNoise({ data, width: w, height: h }, shot.noise, shot.seed ?? 1)
    : { data, width: w, height: h };
}
