/**
 * The scale of the scanned surface – the decisions around the measurement (`lib/scaleMeasure.ts`), pure: where the probe
 * stops are, what a measurement means (`decideScale`), and what the map does with it (`reconcile`).
 *
 * The factor is `s` = real px/mm of the scanned surface / calibrated px/mm. It is owned by the PHOTO MAP, keyed on the
 * nominal machine Z the map was made at, never written to the settings, never synced and never touches the calibration.
 */
import type { CameraCalibration, Point } from './camera';
import { moveSeconds } from './strips';
import {
  answerableUpTo,
  coarseFactor,
  expectedShift,
  SCALE_DEFAULTS,
  type EstimatorReason,
} from './scaleMeasure';
import { visibleSize } from './photomap';

/**
 * Every threshold of the decision, each with what it rests on. Changing one means running the real pairs, the null set and
 * the probe's tests again; the figures marked "synthetic" are NOT real-camera data.
 */
export const SCALE_RULES = {
  /**
   * The values taken at all (the estimator's own sMin/sMax). Evidence: the operator's board 0.68, the simulator rig 1.11
   * (its camera is given a scale the app does not know – not hardware).
   */
  RANGE: [SCALE_DEFAULTS.sMin, SCALE_DEFAULTS.sMax] as const,
  /**
   * Both axes measured: the two may differ by this share of their mean. Evidence: the recording's X and Y agree within 0.8 %
   * (0.6860 / 0.6805), the halves of one pair up to 2.5 %.
   */
  AGREE: 0.05,
  /**
   * Inside this (both axes: the mean) the calibration stays – the scale is "right enough" and the map is not changed.
   * Evidence: the recording's two axes are 0.7 % apart; the simulator's mechanics (SIM_ERRORS kx 1.0015, ky 0.9985 and the play
   * of about 0.15–0.25 %); synthetic probe-step fits at real-like noise were off by up to 1.95 % in one run (synthetic, not real data; the test holds them within 3 %).
   */
  DEAD_BAND: 0.03,
  /**
   * With two axes a correction needs EACH axis off by at least this, as well as the mean by `DEAD_BAND`: one outlier axis
   * cannot trigger it – the axes disagree about whether there is a deviation at all.
   */
  EACH_AXIS_MIN: 0.02,
  /**
   * One axis only (the other refused or skipped): there is no cross-check and the worst synthetic error seen was about 2 %, so a lone
   * fit inside ±5 % changes nothing.
   */
  ONE_AXIS_BAND: 0.05,
  /**
   * Where the warning adds its hint sentence ("calibrate on this surface"). A design choice; no measurement behind it.
   */
  CLEAR: 0.1,
} as const;

/** Two machine heights are the same height within this, mm (the status report's resolution is 0.001; a Z zero touched again is not the same height) */
export const HEIGHT_TOL = 0.05;

/** Why a scan has no measured scale: the estimator's reasons and the probe's own */
export type ScaleReason =
  | EstimatorReason
  | 'room'
  | 'video'
  | 'noframe'
  | 'unsteady'
  | 'disagree'
  | 'range';

/** What the panel and the log say a reason is, in words that are texts of their own */
export type ReasonGroup = 'texture' | 'range' | 'shift' | 'disagree' | 'room' | 'unreadable';

/** Every reason has a group: a new reason does not compile until it has one */
const GROUP_OF: Record<ScaleReason, ReasonGroup> = {
  score: 'texture',
  margin: 'texture',
  'halves-none': 'texture',
  'halves-differ': 'texture',
  'rim-none': 'texture',
  'rim-differs': 'texture',
  unsteady: 'texture',
  'edge-low': 'range',
  'edge-high': 'range',
  range: 'range',
  short: 'shift',
  geometry: 'shift',
  'fine-edge': 'shift',
  lateral: 'shift',
  disagree: 'disagree',
  room: 'room',
  video: 'unreadable',
  noframe: 'unreadable',
  size: 'unreadable',
};

export const reasonGroup = (reason: ScaleReason): ReasonGroup => GROUP_OF[reason];

/** Every reason there is (the keys of the table above) */
export const SCALE_REASONS = Object.keys(GROUP_OF) as ScaleReason[];

/** The estimator's reasons are the informative ones; the probe's own come after them */
const ESTIMATOR_REASONS: ReadonlySet<ScaleReason> = new Set<ScaleReason>([
  'size',
  'short',
  'geometry',
  'score',
  'edge-high',
  'edge-low',
  'margin',
  'fine-edge',
  'lateral',
  'halves-none',
  'halves-differ',
  'rim-none',
  'rim-differs',
]);

/** What a scan did about the scale of its surface (the scan's stats, the map's `lastScale`) */
export interface ScaleResult {
  /** What the scan planned and laid with: 1 is the calibration */
  factor: number;
  /** `measured`: this scan's probe; `map`: the factor the map already had at this height; `calibrated`: neither */
  source: 'measured' | 'map' | 'calibrated';
  /** Measured, and inside the dead band: the calibration stays */
  inBand: boolean;
  /** Why nothing was measured (or the pair of axes could not be used), null where a value was used or the scan did not probe */
  reason: ScaleReason | null;
  /** What each axis measured (the raw s), null where it gave nothing */
  x: number | null;
  y: number | null;
  scores: { x: number | null; y: number | null };
  /** The probe's hop along each axis, mm; null where that axis was not probed */
  hopsMm: { x: number | null; y: number | null };
  /** How many stops the probe drove to (0: it did not run) */
  probeStops: number;
  /** The nominal machine Z of the scan (null where no scan was made) */
  z: number | null;
  /** What the map was cleared for before this scan's first picture: another scale, another camera height */
  mapCleared: 'scale' | 'height' | null;
}

/** The result of a scan that measured nothing and changed nothing */
export function calibratedResult(z: number | null = null): ScaleResult {
  return {
    factor: 1,
    source: 'calibrated',
    inBand: false,
    reason: null,
    x: null,
    y: null,
    scores: { x: null, y: null },
    hopsMm: { x: null, y: null },
    probeStops: 0,
    z,
    mapCleared: null,
  };
}

// ---------- the camera at a factor ----------

/** The calibration at a factor of the scale. At 1 it is the same object – nothing else may change at 1. */
export function scaled<T extends { pxPerMm: number }>(cal: T, factor: number): T {
  return factor === 1 ? cal : { ...cal, pxPerMm: cal.pxPerMm * factor };
}

export const sameHeight = (a: number, b: number): boolean => Math.abs(a - b) <= HEIGHT_TOL;

/** What a map owns: its factor and the nominal machine Z it was made at */
export interface MapScale {
  factor: number;
  z: number;
}

/** The factor a plan is made with at height `z`: the map's where it has one for this height, else the calibration's 1 */
export function planFactor(map: { scale: MapScale | null }, z: number): number {
  return map.scale && sameHeight(map.scale.z, z) ? map.scale.factor : 1;
}

/** A map with a scale at another height than `z`: no picture may be laid at a scale known not to fit */
export const layMismatch = (scale: MapScale | null, z: number): boolean =>
  scale !== null && !sameHeight(scale.z, z);

// ---------- where the probe goes ----------

export interface ProbePlan {
  /** The crosshair positions to drive to, in order */
  stops: Point[];
  /** The pairs measured: stops `from` → `to` along `axis` */
  pairs: { axis: 'x' | 'y'; from: number; to: number }[];
  /** The hop along each axis, mm (null: that axis is skipped) */
  hops: { x: number | null; y: number | null };
  axes: ('x' | 'y')[];
}

/** Shortest hop worth taking, mm */
const MIN_HOP = 8;
/**
 * The pair must answer every s up to this: the estimator refuses a best sample at the last answerable one ("edge-high": the
 * true s may lie beyond what the overlap shows), so the last answerable sample must lie `HOP_MARGIN_STEPS` coarse steps
 * above it (see `hopFor`)
 */
const ANSWER_TO = 1.5;
/** …and the answerable range must reach this many coarse steps (one step is `coarse px / shift` in s) beyond `ANSWER_TO` */
const HOP_MARGIN_STEPS = 2;
/** …and the shift at the smallest s of interest (0.6) must be at least the estimator's `minShift` */
const SHORTEST_S = 0.6;

/**
 * Where to stop for the three (or two) pictures, from the points the scan will drive over. The hull is the bounding box
 * of the plan; the stops lie inside it around its centre. Per machine axis the hop is the LONGEST one – from half of what the
 * calibrated picture shows along that axis (or the hull, if that is shorter) down to 8 mm in steps of 1 mm – whose shift
 * (the placement's own mapping at s = 1, rotation included) is long enough for the smallest s and short enough that the pair
 * answers every s up to 1.5 (`answerableUpTo`). An axis that has no such hop is skipped; with none left there is no room.
 *
 * `cal` is the calibration of the picture as it is READ (px/mm · k), `size` that picture's size.
 * Hand check on the recorded camera (640 × 360, 6.0969 px/mm): along X the bound for 1.5 alone is 288 / 1.5 = 192 px = 31.5 mm; the
 * coarse step is 4 px, so the pair must answer 1.5 + 2 · 4 / L: at 30 mm (L = 183 px) 1.5 + 0.044. The 1 mm steps down from half
 * of what the picture shows (36.2 mm) land on 30.27 mm. Along Y the bound is 162 / 1.5 = 108 px = 17.7 mm and the step 4 px of
 * about 100 px, so 16.40 mm. The simulator's camera (640 × 480, 5.333 px/mm): X 34 mm, Y 25.5 mm (values from `probePlan`, held by
 * `test/scanScale.test.ts`; the recovery of every s to 1.5 at these hops by `test/scaleMeasure.test.ts`).
 */
export function probePlan(
  points: readonly Point[],
  cal: CameraCalibration,
  size: { width: number; height: number },
): ProbePlan | null {
  if (points.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const visible = visibleSize(cal, size);
  const unit = size.width / 640;
  const hopFor = (axis: 'x' | 'y'): number | null => {
    const span = axis === 'x' ? maxX - minX : maxY - minY;
    const seen = axis === 'x' ? visible.width : visible.height;
    for (let h = Math.min(span, 0.5 * seen); h >= MIN_HOP; h -= 1) {
      const e = expectedShift(
        cal,
        size,
        { x: 0, y: 0 },
        axis === 'x' ? { x: h, y: 0 } : { x: 0, y: h },
      );
      const L = Math.hypot(e.du, e.dv);
      // the coarse samples lie one step apart in s: the one nearest a true ANSWER_TO must not be the last eligible one
      const step = coarseFactor(size.width) / L;
      if (
        L * SHORTEST_S >= SCALE_DEFAULTS.minShift * unit &&
        answerableUpTo(e, size) >= ANSWER_TO + HOP_MARGIN_STEPS * step
      )
        return h;
    }
    return null;
  };
  const hx = hopFor('x');
  const hy = hopFor('y');
  if (hx === null && hy === null) return null;
  if (hx !== null && hy !== null) {
    return {
      stops: [
        { x: cx - hx / 2, y: cy - hy / 2 },
        { x: cx + hx / 2, y: cy - hy / 2 },
        { x: cx + hx / 2, y: cy + hy / 2 },
      ],
      pairs: [
        { axis: 'x', from: 0, to: 1 },
        { axis: 'y', from: 1, to: 2 },
      ],
      hops: { x: hx, y: hy },
      axes: ['x', 'y'],
    };
  }
  const axis = hx !== null ? 'x' : 'y';
  const h = (hx ?? hy)!;
  return {
    stops:
      axis === 'x'
        ? [
            { x: cx - h / 2, y: cy },
            { x: cx + h / 2, y: cy },
          ]
        : [
            { x: cx, y: cy - h / 2 },
            { x: cx, y: cy + h / 2 },
          ],
    pairs: [{ axis, from: 0, to: 1 }],
    hops: { x: hx, y: hy },
    axes: [axis],
  };
}

/**
 * The seconds the probe adds to a scan by stops: the way over its stops instead of straight to the first point, and one
 * picture pair at rest per stop (settle, the picture's lag, the steadiness wait, another lag, the report that says
 * "stopped") – plus `estimatorSeconds`, a constant that is SET, not measured on its own (see docs/scan.md: only the estimate
 * as a whole was held to the scan's time on the simulator). No retries are counted.
 */
export function probeSeconds(
  plan: ProbePlan,
  start: Point | null,
  first: Point,
  o: { speed: number; accel: number; pauseSeconds: number; estimatorSeconds: number },
): number {
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  let at = start ?? plan.stops[0]!;
  let s = 0;
  for (const p of plan.stops) {
    s += moveSeconds(dist(at, p), o.speed, o.accel);
    at = p;
  }
  s += moveSeconds(dist(at, first), o.speed, o.accel);
  s -= moveSeconds(dist(start ?? first, first), o.speed, o.accel);
  return s + plan.stops.length * o.pauseSeconds + o.estimatorSeconds;
}

// ---------- what a measurement means ----------

export interface AxisReading {
  /** The fit's scale, or null where the axis gave nothing */
  s: number | null;
  /** Why it gave nothing */
  reason: ScaleReason | null;
}

export interface Decision {
  /** The raw value measured (the mean of two axes, or the one) – null where nothing usable */
  measured: number | null;
  /** What the scan uses: exactly 1 inside the band, the measured value outside, null where nothing was measured */
  target: number | null;
  /** Why not (or the axes' disagreement) */
  reason: ScaleReason | null;
  inBand: boolean;
}

const NOTHING = (reason: ScaleReason | null): Decision => ({
  measured: null,
  target: null,
  reason,
  inBand: false,
});

const inRange = (s: number) => s >= SCALE_RULES.RANGE[0] && s <= SCALE_RULES.RANGE[1];

/**
 * What the two axes' readings come to. Both: they must agree (`AGREE`), lie in `RANGE`, and a correction needs both axes and
 * their mean off by their limits; one: it must lie in `RANGE` and outside `ONE_AXIS_BAND`; none: the first informative reason.
 */
export function decideScale(x: AxisReading, y: AxisReading): Decision {
  const fits = [x.s, y.s].filter((s): s is number => s !== null);
  if (fits.length === 2) {
    const [sx, sy] = [x.s!, y.s!];
    const mean = (sx + sy) / 2;
    if (Math.abs(sx - sy) / mean > SCALE_RULES.AGREE) return NOTHING('disagree');
    if (!inRange(mean)) return NOTHING('range');
    if (Math.abs(mean - 1) < SCALE_RULES.DEAD_BAND)
      return { measured: mean, target: 1, reason: null, inBand: true };
    // the mean says "deviation": both axes must say so too, else they disagree about whether there is one
    if (
      Math.abs(sx - 1) < SCALE_RULES.EACH_AXIS_MIN ||
      Math.abs(sy - 1) < SCALE_RULES.EACH_AXIS_MIN
    )
      return { measured: mean, target: null, reason: 'disagree', inBand: false };
    return { measured: mean, target: mean, reason: null, inBand: false };
  }
  if (fits.length === 1) {
    const s = fits[0]!;
    if (!inRange(s)) return NOTHING('range');
    if (Math.abs(s - 1) < SCALE_RULES.ONE_AXIS_BAND)
      return { measured: s, target: 1, reason: null, inBand: true };
    return { measured: s, target: s, reason: null, inBand: false };
  }
  const reasons = [x.reason, y.reason].filter((r): r is ScaleReason => r !== null);
  return NOTHING(reasons.find((r) => ESTIMATOR_REASONS.has(r)) ?? reasons[0] ?? 'room');
}

// ---------- what the map does with it ----------

export interface Reconciled {
  /** What this scan plans and lays with */
  factor: number;
  source: ScaleResult['source'];
  /** Clear the map before the first picture, and why (`scale`: this scan's factor is not the map's; `height`: the map was made at another height) */
  clear: 'scale' | 'height' | null;
  /** What the map owns afterwards (null: the calibration) */
  owns: MapScale | null;
}

/**
 * The table of the map's state against the scan's outcome. `t` is the decision's target: null – nothing was measured (or the
 * probe did not run); exactly 1 – measured inside the band; else the measured value. `zRun` is the nominal machine Z of the
 * scan. M0 empty map (a stale scale is ignored and overwritten) · M1 pictures at the calibration · M2 pictures with a scale at
 * this height · M3 pictures with a scale made at another height.
 */
export function reconcile(
  map: { tiles: number; scale: MapScale | null },
  zRun: number,
  t: number | null,
  band: number = SCALE_RULES.DEAD_BAND,
): Reconciled {
  const fresh = (clear: Reconciled['clear']): Reconciled => {
    const factor = t ?? 1;
    return {
      factor,
      source: t !== null ? 'measured' : 'calibrated',
      clear,
      owns: factor !== 1 ? { factor, z: zRun } : null,
    };
  };
  if (map.tiles === 0) return fresh(null);
  if (map.scale === null) {
    if (t === null) return { factor: 1, source: 'calibrated', clear: null, owns: null };
    if (t === 1) return { factor: 1, source: 'measured', clear: null, owns: null };
    return fresh('scale');
  }
  if (!sameHeight(map.scale.z, zRun)) return fresh('height');
  const f = map.scale.factor;
  if (t === null || Math.abs(t / f - 1) < band)
    return { factor: f, source: 'map', clear: null, owns: map.scale };
  return fresh('scale');
}

/**
 * Which log line a scan's scale decision gets once the scan is laying pictures: `applied` – the measured factor was used (a
 * warning); `unclear` – nothing was measured and the scan went on with the calibration (information); `kept` – nothing was
 * measured but the map already had a factor for this height and the scan lays at THAT one (its own words: the line must not say
 * "the calibration"); null – nothing to say (measured and in the band, or no probe).
 */
export function scaleNote(
  source: ScaleResult['source'],
  factor: number,
  reason: ScaleReason | null,
): 'applied' | 'unclear' | 'kept' | null {
  if (source === 'measured' && factor !== 1) return 'applied';
  if (reason === null) return null;
  return source === 'map' ? 'kept' : 'unclear';
}

/** The words of an applied deviation: percent and direction (`smaller`: the surface lies further away, so the picture shows less of it per px) */
export function deviationWords(factor: number): { percent: number; smaller: boolean } {
  return { percent: Math.round(Math.abs(1 - factor) * 100), smaller: factor < 1 };
}

// ---------- what the panel says ----------

/** The one line the panel shows of the last scan's scale (null: nothing to say – the scan did not probe and the map has no factor) */
export type ScaleLine =
  | { kind: 'applied'; factor: number; percent: number; smaller: boolean }
  | { kind: 'checked'; percent: number; band: number }
  | { kind: 'map'; factor: number }
  | { kind: 'unclear'; group: ReasonGroup }
  | null;

/**
 * Which line says it: the map's own factor (this scan took it over) first, then a reason why nothing was measured, then what
 * was measured – applied, or checked and inside the band (`band`: in percent, the two-axis band or the one-axis one).
 */
export function scaleLine(r: ScaleResult | null): ScaleLine {
  if (!r) return null;
  if (r.source === 'map') return { kind: 'map', factor: r.factor };
  if (r.reason !== null) return { kind: 'unclear', group: reasonGroup(r.reason) };
  if (r.source !== 'measured') return null;
  if (!r.inBand) return { kind: 'applied', ...deviationWords(r.factor), factor: r.factor };
  const fits = [r.x, r.y].filter((s): s is number => s !== null);
  const mean = fits.reduce((a, b) => a + b, 0) / fits.length;
  return {
    kind: 'checked',
    // rounded DOWN: what was measured is inside the band, so the number shown is under the band's, never "3 % … under 3 %"
    percent: Math.floor(Math.abs(mean - 1) * 100 + 1e-9),
    band: Math.round((fits.length === 2 ? SCALE_RULES.DEAD_BAND : SCALE_RULES.ONE_AXIS_BAND) * 100),
  };
}
