import { TAP_MS, TAP_SLOP, type PointerKind } from './gesture';

/**
 * The long press on a symbol button (Layout M, DESIGN.md §7/§8): a symbol has no word, so a press of at least
 * `LONG_PRESS_MS` – a finger or the mouse, the same time for both – shows the button's NAME and does nothing else. The
 * press is no tap any more (a tap is shorter than `TAP_MS`, `lib/gesture.ts`: it is the same number on purpose), and the
 * click that follows the lift is swallowed, so a name that has just been read never puts a rectangle on the table.
 *
 * Pure: the state machine of one button and the place the name is shown at. `ui/name-hint.tsx` drives it with the
 * events and the two timers. **A long press is no "hold"**: it does not register in `lib/holds.ts` – a hold there means
 * "held to move or confirm something" (`holdCount()` refuses to move the bottom sheet, `releaseAllHolds()` is for the
 * machine), and this one moves and confirms nothing.
 *
 * What takes the name away without any effect: the press slides further than the slop of its pointer, a second
 * finger comes down anywhere, the browser cancels the pointer (`pointercancel`: a scroll or the context menu took the
 * touch), the window loses the focus or the page is hidden.
 */

/** A press this long is a long press (ms) – the tap's own limit */
export const LONG_PRESS_MS = TAP_MS;
/** The name stays this long after the lift (ms) – a finger lifted must still be able to read it */
export const NAME_LINGER_MS = 1500;

/** What is going on with the one button: nothing, a press that may become long, or a press whose name is shown */
export interface LongPressState {
  /** The pointer that is down on the button, or null */
  press: { id: number; kind: PointerKind; x: number; y: number } | null;
  /** The name is on show (the press became long) */
  named: boolean;
  /** The next click, if it comes with a pointer (`detail > 0`), is the lift of a long press and is to be swallowed */
  swallow: boolean;
}

export const IDLE: LongPressState = { press: null, named: false, swallow: false };

/** What the driver does besides keeping the new state */
export type Effect =
  /** start the timer of `LONG_PRESS_MS` (and take a name that still lingers from the press before away) */
  | 'arm'
  /** stop that timer */
  | 'disarm'
  /** show the name */
  | 'show'
  /** take the name away now */
  | 'hide'
  /** the finger lifted: stop the long-press timer, take the name away after `NAME_LINGER_MS` */
  | 'linger'
  | null;

export interface Step {
  state: LongPressState;
  effect: Effect;
}

export interface PointerFacts {
  id: number;
  kind: PointerKind;
  x: number;
  y: number;
}

/** The kind of a `PointerEvent.pointerType`; anything unknown is taken as a finger (the loosest slop is the safe side) */
export function kindOf(pointerType: string): PointerKind {
  return pointerType === 'mouse' || pointerType === 'pen' ? pointerType : 'touch';
}

/**
 * A pointer comes down on the button. Only the main button starts a press (a right or middle click is no press, and a
 * touch or pen contact counts as the main button). Any other pointer down while one is pressed is a second finger: the
 * press ends, the name goes, and nothing new starts.
 */
export function down(state: LongPressState, p: PointerFacts, mainButton = true): Step {
  if (state.press) {
    if (p.id === state.press.id) return { state, effect: null };
    return end(state);
  }
  // a new press forgets what the last one left for a click to swallow
  if (!mainButton) return { state: { ...IDLE }, effect: state.named ? 'hide' : null };
  return { state: { press: { ...p }, named: false, swallow: false }, effect: 'arm' };
}

/**
 * The pointer moved. Before the name is shown, further than the slop of its kind from where it came down is no long
 * press but a drag, and ends it. Once the name is shown the finger may rock on the button: it ends only when the pointer
 * is no longer on the button (`outside`, told by the driver from the button's box) – a slide-off.
 */
export function move(
  state: LongPressState,
  p: { id: number; x: number; y: number },
  outside = false,
): Step {
  const press = state.press;
  if (!press || p.id !== press.id) return { state, effect: null };
  if (state.named) return outside ? end(state) : { state, effect: null };
  if (Math.hypot(p.x - press.x, p.y - press.y) <= TAP_SLOP[press.kind]) {
    return { state, effect: null };
  }
  return end(state);
}

/** The timer of `LONG_PRESS_MS` ran out: the press is long if it still is one */
export function time(state: LongPressState): Step {
  if (!state.press || state.named) return { state, effect: null };
  return { state: { ...state, named: true, swallow: true }, effect: 'show' };
}

/** The pointer lifted on the button: a name that is shown lingers, a short press is a plain tap and leaves nothing */
export function up(state: LongPressState, id: number): Step {
  const press = state.press;
  if (!press || press.id !== id) return { state, effect: null };
  if (state.named) {
    // the click of this very lift comes next and is swallowed
    return { state: { press: null, named: true, swallow: state.swallow }, effect: 'linger' };
  }
  return { state: { ...IDLE }, effect: 'disarm' };
}

/**
 * The press is over without a lift on the button: the browser took the pointer (`pointercancel`), a second pointer
 * came, the window lost the focus, the page was hidden, the press slid off. The name goes. **A click that may still
 * come is swallowed where the press had become long** (a name that was read has done its work, whatever the finger
 * does next); a press that never became long leaves nothing to swallow.
 */
export function end(state: LongPressState): Step {
  if (!state.press && !state.named) return { state, effect: null };
  return {
    state: { press: null, named: false, swallow: state.named && state.swallow },
    effect: state.named ? 'hide' : 'disarm',
  };
}

/** The lingering name ran out */
export function lingered(state: LongPressState): Step {
  if (!state.named || state.press) return { state, effect: null };
  return { state: { ...state, named: false }, effect: 'hide' };
}

/**
 * A click reached the button. `detail` is the click count: 0 for a click made by the keyboard (Enter, Space), which is
 * never swallowed. Any click uses up what `swallow` held.
 */
export function click(
  state: LongPressState,
  detail: number,
): { state: LongPressState; swallow: boolean } {
  return {
    state: state.swallow ? { ...state, swallow: false } : state,
    swallow: state.swallow && detail > 0,
  };
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Where the name lies, relative to its button */
export type NameSide = 'right' | 'left' | 'top' | 'bottom';

/**
 * Where the name is shown: beside the button on `side`, centred on it along the other axis, kept inside the page and
 * never above `page.top` (the bottom of the status bar – PAUSE and NOT-HALT are never covered). Where there is no room
 * on that side it goes to the opposite one; where there is none there either it stays on the first and is pushed inside.
 */
export function namePlace(
  control: Rect,
  size: { width: number; height: number },
  page: { width: number; height: number; top?: number },
  side: NameSide = 'right',
  gap = 8,
): { left: number; top: number } {
  const floor = (page.top ?? 0) + gap;
  const room = {
    right: page.width - gap - control.right - gap,
    left: control.left - gap - gap,
    top: control.top - floor - gap,
    bottom: page.height - gap - control.bottom - gap,
  };
  const opposite: Record<NameSide, NameSide> = {
    right: 'left',
    left: 'right',
    top: 'bottom',
    bottom: 'top',
  };
  const need = side === 'left' || side === 'right' ? size.width : size.height;
  const use = room[side] >= need || room[opposite[side]] < need ? side : opposite[side];
  const centreX = (control.left + control.right) / 2 - size.width / 2;
  const centreY = (control.top + control.bottom) / 2 - size.height / 2;
  let left: number;
  let top: number;
  if (use === 'right') {
    left = control.right + gap;
    top = centreY;
  } else if (use === 'left') {
    left = control.left - gap - size.width;
    top = centreY;
  } else if (use === 'top') {
    left = centreX;
    top = control.top - gap - size.height;
  } else {
    left = centreX;
    top = control.bottom + gap;
  }
  return {
    left: Math.max(gap, Math.min(left, page.width - size.width - gap)),
    top: Math.max(floor, Math.min(top, page.height - size.height - gap)),
  };
}
