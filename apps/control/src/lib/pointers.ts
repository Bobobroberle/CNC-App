/**
 * Which pointers (fingers, a pen, the mouse button) are down right now, and where they came down – for the one
 * question the panel's scroll asks before it moves (`lib/camReveal.ts`, R3 and R6): is a finger on the panel, is a
 * gesture still down on the table, is a second finger down somewhere else. Only watched, never acted on.
 *
 * The up of a pointer is listened for on the window, in the capture phase: `.panel-body` has `touch-action: pan-y`, so
 * a finger that scrolls it ends in `pointercancel`, never in `pointerup` – a flag that waited for the up alone would
 * stick and no reveal would ever fire again. Pointers are counted by their id, not as a flag. A pointer whose end the
 * page never heard of (the app went to the background, a release outside the window) is dropped when the page is
 * hidden or loses the focus, and – the last safety – is no finger any more after `STALE_MS`.
 */

/** Where a pointer came down */
export type PointerWhere = 'table' | 'panel' | 'other';

/** A pointer that has been down this long without an end is a lost event, not a finger, ms */
export const STALE_MS = 30_000;

const down = new Map<number, { where: PointerWhere; at: number }>();
let clock: () => number = () => performance.now();

/** Where a thing on the page lies: in the panel (column or sheet), on the table's picture, or elsewhere */
export function whereIs(target: EventTarget | null): PointerWhere {
  if (!(target instanceof Element)) return 'other';
  if (target.closest('.panel')) return 'panel';
  if (target.closest('.table-view')) return 'table';
  return 'other';
}

/** How many pointers are down in `where` now (those that have not outlived `STALE_MS`) */
export function pointersDown(where: PointerWhere): number {
  const now = clock();
  let n = 0;
  for (const p of down.values()) if (p.where === where && now - p.at <= STALE_MS) n += 1;
  return n;
}

/** Forgets every pointer (the page lost the operator, or a test starts afresh) */
export function forgetPointers(): void {
  down.clear();
}

/**
 * Starts watching `win`; returns the function that stops. `now` is the clock (milliseconds, any origin) – the page's
 * own unless a test gives another.
 */
export function watchPointers(
  win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
  now: () => number = () => performance.now(),
): () => void {
  clock = now;
  const press = (e: Event) => {
    const p = e as PointerEvent;
    down.set(p.pointerId, { where: whereIs(p.target), at: clock() });
  };
  const lift = (e: Event) => void down.delete((e as PointerEvent).pointerId);
  const lost = () => forgetPointers();
  const hidden = () => {
    if (document.visibilityState !== 'visible') forgetPointers();
  };
  win.addEventListener('pointerdown', press, true);
  win.addEventListener('pointerup', lift, true);
  win.addEventListener('pointercancel', lift, true);
  win.addEventListener('blur', lost);
  win.addEventListener('pagehide', lost);
  document.addEventListener('visibilitychange', hidden);
  return () => {
    win.removeEventListener('pointerdown', press, true);
    win.removeEventListener('pointerup', lift, true);
    win.removeEventListener('pointercancel', lift, true);
    win.removeEventListener('blur', lost);
    win.removeEventListener('pagehide', lost);
    document.removeEventListener('visibilitychange', hidden);
    forgetPointers();
    clock = () => performance.now();
  };
}
