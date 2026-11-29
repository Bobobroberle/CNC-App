/**
 * The scale of the scanned surface from two pictures taken at stops: how many times as sharp (px/mm) the camera really
 * is on the surface as its calibration says. The calibration holds at the distance the plate lay at; a Z zero or a stock
 * that moves the surface away from the camera makes every shift between two pictures shorter than the placement expects
 * (measured on the operator's recording: 237 px where 347 were expected, 0.68), and every feature in an overlap is then
 * laid down twice.
 *
 * Pure arrays. Strict: no clear peak / too little overlap / texture that repeats / an answer that the inner 0.5 window or one
 * half of the picture does not share → no value (with a reason), never a guess. The rim check is the inner window and the
 * outer 0.9 window each against the answer of the whole 0.7 window: a scale that changes only in the ring beyond 0.7 cannot
 * change that answer and is NOT seen (pinned in `test/scaleMeasure.test.ts`; lens distortion is not corrected, docs/scan.md).
 * `measureSteps` is a generator that yields in small slices so a page can keep PAUSE and NOT-HALT answering while it runs
 * (`measureScale` drains it for the tests); the probe's picture preparation and steadiness check are blocks of their own.
 *
 * Why not `registerShift`: its defaults (score 0.6, texture floor 3 grey levels) refuse the real pairs, whose best
 * correlation is 0.29–0.51 – the surface is a plain board, and a picture of a surface that is not where the calibration
 * assumed is a little blurred. The thresholds below are set by the real pairs and by a set of wrong claims that must all
 * be refused (see `test/scaleMeasureReal.test.ts`); changing one means running both again.
 */
import type { CameraCalibration, Point } from './camera';
import { machineToImage } from './camera';
import { highPassFrame, type Frame } from './mosaic';

export interface ScalePicture {
  gray: Float32Array;
  width: number;
  height: number;
}

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export const SCALE_DEFAULTS = {
  /** answers searched for: the measured shift is s × the assumed one */
  sMin: 0.5,
  sMax: 1.6,
  /** the compared window of each picture, share of the frame: the app's trusted middle (CROP) */
  crop: 0.7,
  /** least share of the window that must lie on the other for a shift to be answerable */
  minOverlap: 0.25,
  /** the window of the rim check */
  inner: 0.5,
  outer: 0.9,
  /** least score of the winner (coarse, whole window) */
  minScore: 0.2,
  /** least distance of the winner above the best other shift outside `exclude` */
  minMargin: 0.1,
  /** shifts nearer than this (px of a 640 px frame) to the winner are its own slope */
  exclude: 20,
  /** least score of each half / each rim window */
  minPartScore: 0.1,
  /** least share of a half / rim window that must overlap at the shift found */
  minPartOverlap: 0.1,
  /** the two halves, and the inner/outer windows, may differ from the whole by this share of s */
  halfTol: 0.05,
  rimTol: 0.02,
  /** how far across the expected direction the peak may lie, px of a 640 px frame */
  lateral: 8,
  /** least expected shift for sMin, px of a 640 px frame: the correlation peak is ~12 px wide */
  minShift: 30,
  /** coarse picture = frame / coarse */
  coarse: 4,
  /** texture floor (grey levels of the prepared picture) */
  minStd: 0.4,
  /** the fine search is ±fine px around the coarse answer */
  fine: 6,
} as const;

export type ScaleOptions = Partial<{ -readonly [K in keyof typeof SCALE_DEFAULTS]: number }> & {
  /** do not refuse where the rim check cannot be made (not used by the app; for the experiments) */
  skipRim?: boolean;
  skipHalves?: boolean;
};

/** Why a pair gave no value */
export type EstimatorReason =
  | 'size'
  | 'short'
  | 'geometry'
  | 'score'
  | 'edge-high'
  | 'edge-low'
  | 'margin'
  | 'fine-edge'
  | 'lateral'
  | 'halves-none'
  | 'halves-differ'
  | 'rim-none'
  | 'rim-differs';

export interface ScaleFit {
  scale: number;
  /** correlation of the whole window at the fine peak */
  score: number;
  /** coarse winner above the best other shift */
  margin: number;
  /** px compared at the fine peak */
  overlap: number;
  /** the shift found, px (cur(x,y) ≈ ref(x+dx, y+dy)) */
  dx: number;
  dy: number;
  /** across the expected direction, px */
  lateral: number;
  /** the same from the two halves across the shift, from the inner and from the outer window */
  halves: [number, number] | null;
  rim: [number, number] | null;
  /** the interval of s that had enough overlap to be answered at all */
  answerable: [number, number];
}

export interface ScaleOutcome {
  fit: ScaleFit | null;
  reason: EstimatorReason | null;
  /** coarse profile: s, best score over the lateral choices, eligible */
  profile: { s: number; score: number; eligible: boolean }[];
  ms: number;
  coarse: { s: number; score: number; margin: number; edge: boolean } | null;
  /** the interval of s the overlap lets the pair answer (also on a null): a null with its upper end below sMax may be "s lies beyond", not "no texture" */
  answerable: [number, number] | null;
}

/** What one slice of `measureSteps` did before it yielded: coarse samples, or rows of the fine search (never both) */
export interface Slice {
  kind: 'coarse' | 'fine';
  /** coarse: shifts tried (at most `COARSE_BLOCK`); fine: always 1 (one row of the search) */
  samples: number;
}

/** Most coarse shifts tried between two yields (each is a correlation of the reduced picture) */
export const COARSE_BLOCK = 16;

// ---------- pictures ----------

function blur(gray: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (sigma <= 0) return gray;
  const r = Math.ceil(3 * sigma);
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-0.5 * (i / sigma) ** 2);
  for (let i = 0; i < k.length; i++) k[i]! /= sum;
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++)
        a += k[i + r]! * gray[y * w + Math.min(w - 1, Math.max(0, x + i))]!;
      tmp[y * w + x] = a;
    }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++)
        a += k[i + r]! * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x]!;
      out[y * w + x] = a;
    }
  return out;
}

/**
 * The texture of a frame: slow changes out (as `highPassFrame`, the same radius the strips use), fibre and noise smoothed.
 * `pxPerMm` is the CALIBRATED scale of the frame as it is read (the unknown real one is what is being measured).
 */
export function scalePicture(
  frame: Frame,
  pxPerMm: number,
  sigmaMm = 0.33,
  radiusMm = 3,
): ScalePicture {
  const hp = highPassFrame(frame, Math.max(2, Math.round(radiusMm * pxPerMm)));
  return {
    gray: blur(hp.gray!, frame.width, frame.height, sigmaMm * pxPerMm),
    width: frame.width,
    height: frame.height,
  };
}

export function downsample(p: ScalePicture, f: number): ScalePicture {
  if (f <= 1) return p;
  const w = Math.floor(p.width / f);
  const h = Math.floor(p.height / f);
  const gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) a += p.gray[(y * f + j) * p.width + x * f + i]!;
      gray[y * w + x] = a / (f * f);
    }
  return { gray, width: w, height: h };
}

/**
 * Where the content of `cur` lies in `ref` for a camera that is `s` times as sharp (px/mm) as the calibration says:
 * cur(x, y) ≈ ref(x + du, y + dv). From the same mapping the map is laid with (`machineToImage`), so sign and axis
 * (a camera turned 180°, 90° …) are the placement's own. `cal` is the calibration of the frame as it is read (pxPerMm · k).
 * `from` and `to` are spindle positions.
 */
export function expectedShift(
  cal: CameraCalibration,
  size: { width: number; height: number },
  from: Point,
  to: Point,
): { du: number; dv: number } {
  const p = machineToImage(cal, { x: to.x + cal.offsetX, y: to.y + cal.offsetY }, size, from);
  return { du: p.x - size.width / 2, dv: p.y - size.height / 2 };
}

// ---------- what a pair can answer ----------

/** The share of a window of `w` × `h` that still lies on the other picture when the content moved by (du, dv) */
export function overlapShare(du: number, dv: number, w: number, h: number): number {
  return Math.max(0, 1 - Math.abs(du) / w) * Math.max(0, 1 - Math.abs(dv) / h);
}

interface Eligibility {
  crop: number;
  minOverlap: number;
  inner: number;
  minPartOverlap: number;
  skipRim?: boolean;
}

/**
 * Whether a shift of `s` times the expected one can be answered: the trusted windows still overlap by `minOverlap` and –
 * where the rim check is asked for, as it always is in the app – the inner windows by `minPartOverlap`. One source: the
 * search of `measureSteps` and the plan of the probe hops (`answerableUpTo`) both ask it.
 */
export function answerableAt(
  s: number,
  e: { du: number; dv: number },
  size: { width: number; height: number },
  o: Eligibility = SCALE_DEFAULTS,
): boolean {
  const { width: W, height: H } = size;
  const whole = overlapShare(s * e.du, s * e.dv, o.crop * W, o.crop * H);
  if (whole < o.minOverlap) return false;
  if (o.skipRim) return true;
  return overlapShare(s * e.du, s * e.dv, o.inner * W, o.inner * H) >= o.minPartOverlap;
}

/**
 * The largest s for which a pair with the expected shift `e` (at s = 1) still answers, by bisection (the overlap only
 * shrinks as s grows). Hand check on 640 × 360 along X (dv ≈ 0): s·Lx ≤ 0.75 · 448 = 336 for the whole window and
 * ≤ 0.9 · 320 = 288 for the inner one – 288 binds; along Y: s·Ly ≤ 189 and ≤ 0.9 · 180 = 162 – 162 binds.
 */
export function answerableUpTo(
  e: { du: number; dv: number },
  size: { width: number; height: number },
  options: ScaleOptions = {},
): number {
  const o = { ...SCALE_DEFAULTS, ...options };
  if (!answerableAt(0, e, size, o)) return 0;
  let lo = 0;
  let hi = 1;
  while (answerableAt(hi, e, size, o) && hi < 1e6) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (answerableAt(mid, e, size, o)) lo = mid;
    else hi = mid;
  }
  return lo;
}

// ---------- the correlation ----------

interface Cell {
  score: number;
  n: number;
}

/** cur(x, y) ≈ ref(x + dx, y + dy), compared over the pixels that lie in `rc` (cur) and in `rr` (ref) */
function ncc(
  ref: ScalePicture,
  cur: ScalePicture,
  dx: number,
  dy: number,
  rc: Rect,
  rr: Rect,
  minStd: number,
): Cell {
  const x0 = Math.max(rc.x0, rr.x0 - dx);
  const x1 = Math.min(rc.x1, rr.x1 - dx);
  const y0 = Math.max(rc.y0, rr.y0 - dy);
  const y1 = Math.min(rc.y1, rr.y1 - dy);
  if (x1 <= x0 || y1 <= y0) return { score: -1, n: 0 };
  const w = ref.width;
  let sa = 0,
    sb = 0,
    saa = 0,
    sbb = 0,
    sab = 0;
  for (let y = y0; y < y1; y++) {
    let i = y * w + x0;
    let j = (y + dy) * w + x0 + dx;
    for (let x = x0; x < x1; x++, i++, j++) {
      const a = cur.gray[i]!;
      const b = ref.gray[j]!;
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
    }
  }
  const n = (x1 - x0) * (y1 - y0);
  const va = saa - (sa * sa) / n;
  const vb = sbb - (sb * sb) / n;
  const floor = minStd * minStd * n;
  if (!(va > floor && vb > floor)) return { score: -1, n };
  return { score: (sab - (sa * sb) / n) / Math.sqrt(va * vb), n };
}

const rectOf = (w: number, h: number, c: number): Rect => ({
  x0: Math.round((w * (1 - c)) / 2),
  x1: Math.round((w * (1 + c)) / 2),
  y0: Math.round((h * (1 - c)) / 2),
  y1: Math.round((h * (1 + c)) / 2),
});

function parabola(a: number, b: number, c: number): number {
  const d = a - 2 * b + c;
  return d >= 0 || a < -1 || c < -1 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d));
}

interface Fine {
  dx: number;
  dy: number;
  score: number;
  n: number;
}

/**
 * The best integer shift within ±r of (cx, cy), sub-pixel. `why` says what a null is: `novar` – nothing to correlate (a
 * picture without texture) – or `edge` – the best lies at the edge of the search (the content is further off than that).
 * One slice (a yield) per row of the search: the whole-window search is 13 × 13 correlations of about 110 000 px.
 */
function* fineFitDetail(
  ref: ScalePicture,
  cur: ScalePicture,
  cx: number,
  cy: number,
  r: number,
  rc: Rect,
  rr: Rect,
  minStd: number,
): Generator<Slice, { fit: Fine | null; why: 'novar' | 'edge' | null }> {
  const g = new Map<number, Cell>();
  const key = (x: number, y: number) => (y - cy + r) * (2 * r + 1) + (x - cx + r);
  let best = -2,
    bx = 0,
    by = 0;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const c = ncc(ref, cur, x, y, rc, rr, minStd);
      g.set(key(x, y), c);
      if (c.score > best) {
        best = c.score;
        bx = x;
        by = y;
      }
    }
    yield { kind: 'fine', samples: 1 };
  }
  if (best < -0.5) return { fit: null, why: 'novar' };
  if (Math.abs(bx - cx) === r || Math.abs(by - cy) === r) return { fit: null, why: 'edge' };
  const at = (x: number, y: number) => g.get(key(x, y))!.score;
  return {
    fit: {
      dx: bx + parabola(at(bx - 1, by), best, at(bx + 1, by)),
      dy: by + parabola(at(bx, by - 1), best, at(bx, by + 1)),
      score: best,
      n: g.get(key(bx, by))!.n,
    },
    why: null,
  };
}

function* fineFit(
  ref: ScalePicture,
  cur: ScalePicture,
  cx: number,
  cy: number,
  r: number,
  rc: Rect,
  rr: Rect,
  minStd: number,
): Generator<Slice, Fine | null> {
  return (yield* fineFitDetail(ref, cur, cx, cy, r, rc, rr, minStd)).fit;
}

// ---------- the measurement ----------

/** The shrink of the coarse search for a frame `width` px wide (the thresholds in px are for 640) */
export function coarseFactor(width: number, coarse: number = SCALE_DEFAULTS.coarse): number {
  return Math.max(1, Math.round((coarse * width) / 640));
}

/**
 * The measurement as a generator: it yields after every block of at most `COARSE_BLOCK` coarse shifts and after every row
 * of every fine search, and returns the outcome. `expected` is the shift of the content for the claimed move at the
 * calibrated scale (`expectedShift`); the answer is the factor by which the real shift is shorter (< 1) or longer (> 1).
 */
export function* measureSteps(
  ref: ScalePicture,
  cur: ScalePicture,
  expected: { du: number; dv: number },
  options: ScaleOptions = {},
): Generator<Slice, ScaleOutcome> {
  const t0 = performance.now();
  const o = { ...SCALE_DEFAULTS, ...options };
  let coarse: ScaleOutcome['coarse'] = null;
  let answerable: ScaleOutcome['answerable'] = null;
  const out = (
    fit: ScaleFit | null,
    reason: EstimatorReason | null,
    profile: ScaleOutcome['profile'] = [],
  ): ScaleOutcome => ({
    fit,
    reason,
    profile,
    ms: performance.now() - t0,
    coarse,
    answerable,
  });
  if (ref.width !== cur.width || ref.height !== cur.height) return out(null, 'size');
  const W = ref.width,
    H = ref.height;
  const unit = W / 640; // thresholds in px are for a 640 px wide frame
  const L = Math.hypot(expected.du, expected.dv);
  if (!(L > 0) || L * o.sMin < o.minShift * unit) return out(null, 'short');
  const ux = expected.du / L,
    uy = expected.dv / L;
  const nx = -uy,
    ny = ux;

  // --- coarse: a line of shifts s·e (and a little to either side) on the reduced picture
  const f = coarseFactor(W, o.coarse);
  const cr = downsample(ref, f),
    cc = downsample(cur, f);
  const rect = rectOf(cc.width, cc.height, o.crop);
  const step = f / L; // one coarse pixel along the line
  const steps = Math.floor((o.sMax - o.sMin) / step);
  const profile: ScaleOutcome['profile'] = [];
  const sc: number[] = [],
    sx: number[] = [],
    sy: number[] = [],
    elig: boolean[] = [];
  const tmax = Math.max(1, Math.round((o.lateral * unit) / f / 2));
  for (let i = 0; i <= steps; i++) {
    const s = o.sMin + i * step;
    // an answer exists only where the windows overlap enough at the shift the line gives (and, where the rim check is
    // asked for, the inner windows too)
    const eligible = answerableAt(s, expected, { width: W, height: H }, o);
    let best = -2,
      bdx = Math.round((s * expected.du) / f),
      bdy = Math.round((s * expected.dv) / f);
    if (eligible)
      for (let t = -tmax; t <= tmax; t++) {
        const dx = Math.round((s * expected.du) / f + t * nx);
        const dy = Math.round((s * expected.dv) / f + t * ny);
        const c = ncc(cr, cc, dx, dy, rect, rect, o.minStd);
        if (c.score > best) {
          best = c.score;
          bdx = dx;
          bdy = dy;
        }
      }
    sc.push(best);
    sx.push(bdx);
    sy.push(bdy);
    elig.push(eligible);
    profile.push({ s, score: best, eligible });
    if ((i + 1) % COARSE_BLOCK === 0) yield { kind: 'coarse', samples: COARSE_BLOCK };
  }
  if ((steps + 1) % COARSE_BLOCK !== 0)
    yield { kind: 'coarse', samples: (steps + 1) % COARSE_BLOCK };
  const first = elig.indexOf(true);
  const last = elig.lastIndexOf(true);
  if (first < 0 || last - first < 4) return out(null, 'geometry', profile);
  answerable = [o.sMin + first * step, o.sMin + last * step];
  let ib = first;
  for (let i = first; i <= last; i++) if (elig[i] && sc[i]! > sc[ib]!) ib = i;
  const excl = (o.exclude * unit) / f; // coarse px
  let second = -1;
  for (let i = first; i <= last; i++)
    if (elig[i] && Math.abs(i - ib) > excl) second = Math.max(second, sc[i]!);
  const margin = sc[ib]! - second;
  coarse = { s: o.sMin + ib * step, score: sc[ib]!, margin, edge: ib === first || ib === last };
  if (sc[ib]! < o.minScore) return out(null, 'score', profile);
  if (ib === last) return out(null, 'edge-high', profile); // the true s may lie beyond what the overlap lets us see: a shorter step
  if (ib === first) return out(null, 'edge-low', profile); // below sMin, or the machine did not move as far as claimed
  if (margin < o.minMargin) return out(null, 'margin', profile);

  // --- fine: the whole window, then the parts
  const rf = rectOf(W, H, o.crop);
  const R = Math.round(o.fine * unit);
  const g = yield* fineFit(ref, cur, sx[ib]! * f, sy[ib]! * f, R, rf, rf, o.minStd);
  if (!g) return out(null, 'fine-edge', profile);
  const along = (g.dx * ux + g.dy * uy) / L;
  const across = -g.dx * uy + g.dy * ux;
  if (Math.abs(across) > o.lateral * unit) return out(null, 'lateral', profile);
  const part = function* (rc: Rect, rr: Rect = rc): Generator<Slice, number | null> {
    const p = yield* fineFit(
      ref,
      cur,
      Math.round(g.dx),
      Math.round(g.dy),
      Math.max(2, Math.round(unit * 6)),
      rc,
      rr,
      o.minStd,
    );
    if (!p || p.score < o.minPartScore) return null;
    if (p.n < o.minPartOverlap * (rc.x1 - rc.x0) * (rc.y1 - rc.y0)) return null;
    return (p.dx * ux + p.dy * uy) / L;
  };
  let halves: [number, number] | null = null;
  if (!o.skipHalves) {
    // split across the shift: by rows where it runs along x, by columns where it runs along y
    const horizontal = Math.abs(ux) >= Math.abs(uy);
    const mx = (rf.x0 + rf.x1) >> 1,
      my = (rf.y0 + rf.y1) >> 1;
    const a = horizontal ? { ...rf, y1: my } : { ...rf, x1: mx };
    const b = horizontal ? { ...rf, y0: my } : { ...rf, x0: mx };
    const s1 = yield* part(a),
      s2 = yield* part(b);
    if (s1 === null || s2 === null) return out(null, 'halves-none', profile);
    if (Math.abs(s1 - s2) > o.halfTol * along) return out(null, 'halves-differ', profile);
    halves = [s1, s2];
  }
  let rim: [number, number] | null = null;
  if (!o.skipRim) {
    const si = yield* part(rectOf(W, H, o.inner)),
      so = yield* part(rectOf(W, H, o.outer));
    if (si === null || so === null) return out(null, 'rim-none', profile);
    if (Math.abs(si - along) > o.rimTol * along || Math.abs(so - along) > o.rimTol * along)
      return out(null, 'rim-differs', profile);
    rim = [si, so];
  }
  return out(
    {
      scale: along,
      score: g.score,
      margin,
      overlap: g.n,
      dx: g.dx,
      dy: g.dy,
      lateral: across,
      halves,
      rim,
      answerable: answerable!,
    },
    null,
    profile,
  );
}

/** Runs a generator to its end and returns what it returned (the tests; the app takes its slices one by one) */
export function drain<T>(steps: Generator<unknown, T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

export function measure(
  ref: ScalePicture,
  cur: ScalePicture,
  expected: { du: number; dv: number },
  options?: ScaleOptions,
): ScaleOutcome {
  return drain(measureSteps(ref, cur, expected, options));
}

export function measureScale(
  ref: ScalePicture,
  cur: ScalePicture,
  expected: { du: number; dv: number },
  options?: ScaleOptions,
): ScaleFit | null {
  return measure(ref, cur, expected, options).fit;
}

// ---------- is the camera showing a picture that has come to rest? ----------

/** Largest shift between two looks at one stop that still counts as the same picture, px of a 640 px frame */
export const STEADY_PX = 0.35;
/** Least correlation of the two looks at that shift */
export const STEADY_SCORE = 0.5;

/**
 * Whether two looks at one stop, a moment apart, are the same picture: `steady` – at the same place to within
 * `STEADY_PX`, correlating at least `STEADY_SCORE`; `blank` – nothing to correlate (no texture: the pair of this stop will
 * refuse anyway, so waiting longer would not help); `moving` – texture, but the content has moved, is further off than
 * the ±2 px searched, or the two do not match (a picture still on its way, or a different one). A camera late by
 * more than the time between the two looks shows `steady` twice only once it has arrived; one that shows the SAME old
 * frame twice cannot be told from a steady picture (identical looks).
 */
export function steadyPair(
  a: ScalePicture,
  b: ScalePicture,
  options: ScaleOptions = {},
): 'steady' | 'moving' | 'blank' {
  const o = { ...SCALE_DEFAULTS, ...options };
  if (a.width !== b.width || a.height !== b.height) return 'moving';
  const unit = a.width / 640;
  const rf = rectOf(a.width, a.height, o.crop);
  const r = drain(fineFitDetail(a, b, 0, 0, 2, rf, rf, o.minStd));
  if (!r.fit) return r.why === 'novar' ? 'blank' : 'moving';
  const steady =
    Math.abs(r.fit.dx) <= STEADY_PX * unit &&
    Math.abs(r.fit.dy) <= STEADY_PX * unit &&
    r.fit.score >= STEADY_SCORE;
  return steady ? 'steady' : 'moving';
}
