/**
 * The probe that measures the scale of the surface before a scan by stops (`lib/scanScale.ts` says where it stops and what
 * the answer means, `lib/scaleMeasure.ts` measures): it drives to two or three stops, takes a PAIR of pictures at each – the
 * stop counts only if the two are the same picture – and measures the shift of the content between the stops along X and Y.
 *
 * A driver with injected dependencies: no store, no canvas, no timer of its own – the scan hands in the machine's moves, the
 * camera's looks, `turn()` (a pause for the screen between slices: the search is sliced finely, a picture's preparation and the
 * steadiness check are blocks of a few tens of ms each, with a turn between them – the machine stands at rest during every one of
 * them) and `cancelled()`. The probe pictures are never laid on the map. The three (or two) stops are always all visited: the estimate of
 * the scan's time counts them, and a half-finished probe would only be a different probe.
 */
import type { CameraCalibration, Point } from './camera';
import type { Frame } from './mosaic';
import {
  expectedShift,
  measureSteps,
  scalePicture,
  steadyPair,
  type ScaleFit,
  type ScalePicture,
} from './scaleMeasure';
import { probePlan, type ProbePlan, type ScaleReason, type AxisReading } from './scanScale';

/** A picture of the camera at a stop, read as pixels (shrunk by `k`), with where the machine reported itself */
export interface Look {
  read: { frame: Frame; k: number };
  spindle: Point;
}

export interface ProbeDeps {
  /** Drives the spindle there (machine XY) and waits for rest; false where that failed (not carried out, no rest reported) */
  move(spindle: Point): Promise<boolean>;
  /**
   * A picture at the stop. `first`: after the settle time and the picture's own lag; later: a steadiness wait further on, a
   * fresh frame. Null where the picture cannot be read.
   */
  look(first: boolean): Promise<Look | null>;
  cancelled(): boolean;
  /** Gives the screen and the buttons their turn */
  turn(): Promise<void>;
  /** Keeps the picture that stands for a stop (the recording); returns its name there, or null */
  keep?(look: Look, stop: number): string | null;
  /** Says what happened (the recording's events) */
  note?(kind: string, data: Record<string, unknown>): void;
  /** The calibration of the camera as it is, for the picture at its full size (px/mm · k is the read picture's) */
  cal: CameraCalibration;
}

export interface ProbeInput {
  /** The points the scan will drive over (crosshair positions) */
  points: readonly Point[];
  /** The camera's picture is a `<video>`: not probed – the browser's own camera is waited for by its next frame, not by a time */
  video: boolean;
  /** The picture can be read as pixels (a stream that does not allow it can be drawn, not measured) */
  readable: boolean;
  /** Size of the picture as it will be read and the shrink factor `k` (what `readFrame` makes of it) */
  frame: { width: number; height: number; k: number };
}

export type SteadyState = 'steady' | 'blank' | 'unsteady' | 'noframe';

export interface StopRecord {
  /** The stop asked for (crosshair position) */
  at: Point;
  /** Where the machine reported itself with the picture that stands for it */
  spindle: Point | null;
  state: SteadyState;
  /** Pictures taken here (2 to 4) */
  looks: number;
  /** The picture's name in the recording, if one is made */
  trace: string | null;
}

export interface AxisOutcome {
  reading: AxisReading;
  fit: ScaleFit | null;
  answerable: [number, number] | null;
}

export type ProbeEnd = 'done' | 'failed' | 'cancelled' | 'skipped';

export interface ProbeResult {
  end: ProbeEnd;
  plan: ProbePlan | null;
  /** Why the probe did not run (`skipped`) */
  skipped: ScaleReason | null;
  stops: StopRecord[];
  axes: { x: AxisOutcome; y: AxisOutcome };
}

/** Looks beyond the first two at a stop that has not come to rest yet (4 pictures at most) */
export const MAX_EXTRA_LOOKS = 2;

const none = (reason: ScaleReason): AxisOutcome => ({
  reading: { s: null, reason },
  fit: null,
  answerable: null,
});

function result(
  end: ProbeEnd,
  plan: ProbePlan | null,
  stops: StopRecord[],
  skipped: ScaleReason | null,
  x: AxisOutcome,
  y: AxisOutcome,
): ProbeResult {
  return { end, plan, skipped, stops, axes: { x, y } };
}

/**
 * Runs the probe. `skipped` (nothing moved): a `<video>`, a picture that cannot be read, no room in the plan; `failed`: a move
 * did not end at rest (the scan fails as a failed first stop would); `cancelled`: wherever the cancel was seen.
 */
export async function scaleProbe(input: ProbeInput, deps: ProbeDeps): Promise<ProbeResult> {
  const skip = (reason: ScaleReason, plan: ProbePlan | null = null) =>
    result('skipped', plan, [], reason, none(reason), none(reason));
  if (input.video) return skip('video');
  if (!input.readable) return skip('noframe');
  const { cal } = deps;
  const read = { ...cal, pxPerMm: cal.pxPerMm * input.frame.k };
  const size = { width: input.frame.width, height: input.frame.height };
  const plan = probePlan(input.points, read, size);
  if (!plan) return skip('room');

  const stops: StopRecord[] = [];
  const chosen: (Look | null)[] = [];
  const prepared = new WeakMap<Frame, ScalePicture>();
  const prep = (look: Look): ScalePicture => {
    let p = prepared.get(look.read.frame);
    if (!p) {
      p = scalePicture(look.read.frame, cal.pxPerMm * look.read.k);
      prepared.set(look.read.frame, p);
    }
    return p;
  };
  const cancelled = () => result('cancelled', plan, stops, null, none('room'), none('room'));
  const bad = (state: SteadyState, at: Point, looks: number) => {
    stops.push({ at, spindle: null, state, looks, trace: null });
    chosen.push(null);
  };

  for (const [i, at] of plan.stops.entries()) {
    if (deps.cancelled()) return cancelled();
    const target = { x: at.x - cal.offsetX, y: at.y - cal.offsetY };
    if (!(await deps.move(target)))
      return result('failed', plan, stops, null, none('room'), none('room'));
    if (deps.cancelled()) return cancelled();
    let first = await deps.look(true);
    if (deps.cancelled()) return cancelled();
    if (!first) {
      bad('noframe', at, 1);
      continue;
    }
    let second = await deps.look(false);
    if (deps.cancelled()) return cancelled();
    let looks = 2;
    let state: SteadyState | null = null;
    for (let extra = 0; ; extra++) {
      if (!second) {
        state = 'noframe';
        break;
      }
      // preparing a picture is the longest block of the probe outside the search (about 20-40 ms of a 640 px frame in node):
      // the screen gets its turn after each, and after the check
      const pf = prep(first);
      await deps.turn();
      if (deps.cancelled()) return cancelled();
      const ps = prep(second);
      await deps.turn();
      if (deps.cancelled()) return cancelled();
      const verdict = steadyPair(pf, ps);
      await deps.turn();
      if (deps.cancelled()) return cancelled();
      if (verdict !== 'moving') {
        state = verdict;
        break;
      }
      if (extra === MAX_EXTRA_LOOKS) {
        state = 'unsteady';
        break;
      }
      // the picture was still on its way: the later one is the earlier now, and one more is taken
      first = second;
      second = await deps.look(false);
      looks++;
      if (deps.cancelled()) return cancelled();
    }
    if (state === 'noframe' || state === 'unsteady' || !second) {
      bad(state, at, looks);
      deps.note?.('probe-stop', { i, at, state, looks, spindle: null });
      continue;
    }
    const trace = deps.keep?.(second, i) ?? null;
    stops.push({ at, spindle: second.spindle, state, looks, trace });
    chosen.push(second);
    deps.note?.('probe-stop', { i, at, state, looks, spindle: second.spindle, trace });
  }

  const axes = { x: none('room'), y: none('room') };
  for (const pair of plan.pairs) {
    const a = stops[pair.from]!;
    const b = stops[pair.to]!;
    const la = chosen[pair.from];
    const lb = chosen[pair.to];
    if (!la || !lb) {
      // a stop that never gave a picture, or one that did not come to rest: nothing to measure
      const why: ScaleReason =
        a.state === 'noframe' || b.state === 'noframe' ? 'noframe' : 'unsteady';
      axes[pair.axis] = none(why);
      continue;
    }
    const calRead = { ...cal, pxPerMm: cal.pxPerMm * la.read.k };
    const pa = prep(la);
    const pb = prep(lb);
    // from where the machine REPORTED it stood, never from what was commanded
    const e = expectedShift(
      calRead,
      { width: pa.width, height: pa.height },
      a.spindle!,
      b.spindle!,
    );
    const steps = measureSteps(pa, pb, e);
    for (;;) {
      const next = steps.next();
      if (next.done) {
        const o = next.value;
        axes[pair.axis] = {
          reading: { s: o.fit ? o.fit.scale : null, reason: o.reason },
          fit: o.fit,
          answerable: o.fit ? o.fit.answerable : o.answerable,
        };
        break;
      }
      await deps.turn();
      if (deps.cancelled()) return cancelled();
    }
  }
  return result('done', plan, stops, null, axes.x, axes.y);
}
