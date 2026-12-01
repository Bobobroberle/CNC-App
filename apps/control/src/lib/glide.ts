import type { Vec4 } from '@lowrider/gcode-core';
import { STATUS_INTERVAL_MS } from '@lowrider/fluidnc-client';

/**
 * The glide of the machine's cross between two status reports – display only.
 *
 * The status comes ten times a second, so a cross that is drawn where the newest report says steps ten times a second. A
 * glide draws it on the way to that report instead: from where the cross was drawn when the report arrived, in a straight
 * line, so that it gets there exactly one report interval after the report came. **It is never extrapolated** – the drawn
 * point lies on the segment from the point shown before to the newest report, so it never passes the newest report and
 * never shows a place the machine has not reported; where a report is late it waits at the report. The price is a lag:
 * the cross runs one interval behind the newest report while the machine moves at a steady speed (100 ms at 10 Hz, 50 ms
 * more on average than the stepping cross had – derived from the interval, not measured on a machine).
 *
 * Nothing in here knows a store or a canvas, and nothing that reads the position for a decision – the DRO, a tap tool, the
 * deviation, the rest logic – ever asks it: those keep the reported values.
 */

/** The states in which the controller moves the machine under its own planner: the only ones a glide is shown for */
export const GLIDE_STATES: ReadonlySet<string> = new Set(['Run', 'Jog', 'Home']);

/**
 * The fastest the app lets a LowRider be set to, mm/s (`LIMIT_RANGE.maxRate.max` is 20 000 mm/min – the test ties them): the
 * most the machine can cover in one report interval is this × the interval, 33 mm at 10 Hz (the stock 9000 mm/min: 15 mm)
 */
export const MAX_RATE_MM_S = 20_000 / 60;

/** Report intervals of travel at that rate that still count as motion: one late or lost report does not turn a glide into a jump */
export const JUMP_INTERVALS = 2;

/**
 * The largest step between two reports that is shown as motion, mm: what the machine can cover in `JUMP_INTERVALS` report
 * intervals at its highest allowed rate – 67 mm at 10 Hz. A bigger step is no motion the glide could be hiding (the work zero
 * moved under a `G92`, the position was set by homing, the link was broken for a while): the cross is shown there at once.
 * mm, not screen px: how far the machine can move does not depend on the zoom.
 */
export function maxJumpMm(intervalMs: number = STATUS_INTERVAL_MS): number {
  return MAX_RATE_MM_S * ((JUMP_INTERVALS * intervalMs) / 1000);
}

/** Why a report is shown at once instead of being glided to */
export type SnapReason =
  | 'first'
  | 'follow'
  | 'reduced-motion'
  | 'not-moving'
  | 'out-of-order'
  | 'jump';

const clamp = (v: number, a: number, b: number): number =>
  Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));

/**
 * The point to draw `elapsedMs` after a report arrived: on the straight line from `from` (what was drawn when it arrived) to
 * `to` (the report), at the share of the interval that has passed – linear, because the machine's own speed changes only with
 * the reports and an ease would pulse the speed ten times a second. Never beyond `to` (clamped per axis, so not even a
 * rounding error passes it), `from` before the report's time and `to` itself – the same object – from one interval on.
 * The rotary axis A is prepared only and steps with the reports.
 */
export function glidePoint(from: Vec4, to: Vec4, elapsedMs: number, intervalMs: number): Vec4 {
  if (!(elapsedMs > 0)) return from;
  if (elapsedMs >= intervalMs || !(intervalMs > 0)) return to;
  const k = elapsedMs / intervalMs;
  const at = (a: number, b: number) => clamp(a + (b - a) * k, a, b);
  return { x: at(from.x, to.x), y: at(from.y, to.y), z: at(from.z, to.z), a: to.a };
}

/** The distance of two points in work XYZ, mm (A is not a length) */
export const travelled = (a: Vec4, b: Vec4): number => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

/** What the glide knows when a report arrives */
export interface GlideContext {
  /** The machine's state in the report (`undefined`: not known – no glide) */
  state: string | undefined;
  /** When the report arrived at the page, ms on one clock that never goes back (`performance.now()`) */
  now: number;
  /** The operator asked for less motion */
  reduce: boolean;
  /** The view follows the machine: it is centred on the reported position, so the cross must be there too */
  follow: boolean;
}

/**
 * The one decision: is the report shown at once, and why. `shown` is what is drawn now (null: nothing yet), `lastAt` when the
 * report before arrived. Pure; the order is the order of what is cheapest to say.
 */
export function snapReason(
  shown: Vec4 | null,
  to: Vec4,
  lastAt: number | null,
  ctx: GlideContext,
  intervalMs: number = STATUS_INTERVAL_MS,
): SnapReason | null {
  if (shown === null) return 'first';
  if (ctx.reduce) return 'reduced-motion';
  if (ctx.follow) return 'follow';
  if (ctx.state === undefined || !GLIDE_STATES.has(ctx.state)) return 'not-moving';
  if (lastAt !== null && !(ctx.now >= lastAt)) return 'out-of-order';
  if (travelled(shown, to) > maxJumpMm(intervalMs)) return 'jump';
  return null;
}

/**
 * The state of the glide: one straight piece from the point drawn when the newest report arrived to that report. A new
 * report starts the next piece from where the cross is drawn at that moment, so the cross never jumps and a burst of
 * reports only moves the target.
 */
export class Glider {
  private from: Vec4 | null = null;
  private to: Vec4 | null = null;
  private at: number | null = null;

  constructor(readonly intervalMs: number = STATUS_INTERVAL_MS) {}

  /** The newest report – the very object that was given – or null */
  get target(): Vec4 | null {
    return this.to;
  }

  /**
   * The newest report arrived (`to` null: the machine's position is gone – a lost connection, no machine). Returns why it is
   * shown at once, null where the cross glides to it.
   */
  retarget(to: Vec4 | null, ctx: GlideContext): SnapReason | null {
    if (to === null) {
      this.from = this.to = this.at = null;
      return null;
    }
    const shown = this.to === null ? null : this.draw(ctx.now);
    const reason = snapReason(shown, to, this.at, ctx, this.intervalMs);
    this.from = reason === null ? shown : to;
    this.to = to;
    // a clock that went back starts over at the new time
    this.at = ctx.now;
    return reason;
  }

  /** The point to draw at `now`; null where there is no position */
  draw(now: number): Vec4 | null {
    if (this.to === null || this.from === null || this.at === null) return null;
    return glidePoint(this.from, this.to, now - this.at, this.intervalMs);
  }

  /** The cross is still on its way to the newest report: a frame is due */
  moving(now: number): boolean {
    return (
      this.to !== null &&
      this.from !== this.to &&
      this.at !== null &&
      !(now - this.at >= this.intervalMs)
    );
  }
}
