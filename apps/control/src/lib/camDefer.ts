import type { CamItem } from './camItems';

/**
 * What makes a drawing "large": the weight of what is cut above which making its program takes noticeably longer than a
 * frame, so that – with the scheduler installed (`setProgramScheduler`) – it is made after the input event and not in it.
 * Below it the program is made in the event, as ever: a few parts or a line of text need no scheduling and cannot be
 * seen to lag.
 *
 * The weight of a contour is its points and a cost of its own (`CONTOUR_COST`: the cuts, the passes and the moves between
 * them are made per contour, whatever its points – a rectangle of four points makes as long a program as a slot of
 * fifty). Measured on a development machine, making the program of slots, circles and rectangles in any number
 * (1–100 of each) took 22–26 ms for every thousand of it, so `DEFER_WEIGHT` is about 45 ms there – a tablet is slower.
 */
export const DEFER_WEIGHT = 2000;
export const CONTOUR_COST = 40;

/** How long the program waits after the last edit of a number that is being typed, ms */
export const TYPING_MS = 250;

/** The longest it is kept waiting while edits go on (a number typed slowly, a slider held), ms */
export const MAX_WAIT_MS = 1000;

/**
 * Whether the drawing is large enough for its program to be made after the event: the contours that are cut count
 * (a hidden part and a part that is not cut put nothing in the program, a registration hole is two small circles).
 */
export function isLargeDrawing(items: readonly CamItem[]): boolean {
  let weight = 0;
  for (const item of items) {
    if (item.hidden === true || item.kind === 'none' || item.registration !== undefined) continue;
    for (const c of item.contours) {
      weight += CONTOUR_COST + c.points.length;
      if (weight > DEFER_WEIGHT) return true;
    }
  }
  return false;
}
