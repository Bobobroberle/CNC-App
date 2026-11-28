import type { MessageKey } from '../i18n';

/**
 * Why a control cannot be used (DESIGN.md §6.2: "Voraussetzung fehlt – mit
 * Angabe, welche"). A disabled button carries its reason as `data-reason`;
 * the app's `ReasonLayer` shows it on a tap.
 */

/** What the machine's state has against an action that needs it at rest – or null. */
export function machineReason(
  connection: string,
  state: string | undefined | null,
  viewer = false,
): MessageKey | null {
  if (connection === 'connecting') return 'reason.connecting';
  if (connection !== 'connected') return 'jog.reason.offline';
  if (viewer) return 'reason.viewer';
  if (!state) return 'reason.connecting';
  if (state === 'Alarm') return 'reason.alarm';
  if (state.startsWith('Hold')) return 'reason.hold';
  return state === 'Idle' ? null : 'jog.reason.busy';
}

/** What marks a disabled control that says why */
export const REASON_SELECTOR = '[data-reason]';

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Where the reason of a control lies: above it, or below where there is no room above; kept inside the page sideways.
 * `size` is the hint's own size. `page.top` is where the room begins – the bottom of the status bar: PAUSE and NOT-HALT
 * are never covered, so the hint of a control near the top of the screen lies below it, not over them.
 */
export function reasonPlace(
  control: Rect,
  size: { width: number; height: number },
  page: { width: number; height: number; top?: number },
  gap = 8,
): { left: number; top: number } {
  const floor = (page.top ?? 0) + gap;
  const above = control.top - gap - size.height;
  const top =
    above >= floor ? above : Math.min(control.bottom + gap, page.height - size.height - gap);
  const centred = (control.left + control.right) / 2 - size.width / 2;
  const left = Math.max(gap, Math.min(centred, page.width - size.width - gap));
  return { left, top: Math.max(floor, top) };
}

/**
 * The disabled control that a tap lies on although it took no pointer event: a disabled button has `pointer-events: none`,
 * so the browser's hit test skips it (`elementsFromPoint` does not list it) and the tap fell through to what lies behind it –
 * always one of the control's own ancestors (or the control's wrapper), never a sibling. It is the control only where the
 * point is inside its box, the element the tap went to contains it – a sibling laid over it (a dock, a pinned head, a
 * dialog, the sheet) took the tap itself, and the control under it is not the one the finger is on – and the point is inside
 * every ancestor that clips what it holds (a button scrolled out of its panel has a box that reaches out of it).
 * `candidates` are the disabled controls that say why.
 */
export function disabledAt(
  candidates: Iterable<Element>,
  point: { x: number; y: number },
  target: EventTarget | null,
): Element | null {
  if (!(target instanceof Node)) return null;
  const inside = (box: Rect) =>
    point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
  for (const el of candidates) {
    if (!inside(el.getBoundingClientRect())) continue;
    if (!target.contains(el)) continue;
    let clipped = false;
    for (let up: HTMLElement | null = el.parentElement; up && !clipped; up = up.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(up);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      clipped = !inside(up.getBoundingClientRect());
    }
    if (!clipped) return el;
  }
  return null;
}
