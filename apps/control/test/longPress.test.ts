import { describe, expect, it } from 'vitest';
import { TAP_MS, TAP_SLOP } from '../src/lib/gesture';
import {
  click,
  down,
  end,
  IDLE,
  kindOf,
  lingered,
  LONG_PRESS_MS,
  move,
  namePlace,
  NAME_LINGER_MS,
  time,
  up,
  type LongPressState,
} from '../src/lib/longPress';

const finger = { id: 1, kind: 'touch' as const, x: 100, y: 200 };
const mouse = { id: 2, kind: 'mouse' as const, x: 10, y: 10 };

/** The state after a press that has become long and is still down */
const named = (): LongPressState => time(down(IDLE, finger).state).state;

describe("the long press: its time and its slop are the tap's own", () => {
  it('lasts as long as a tap may at most – one number for "a press that is no tap"', () => {
    expect(LONG_PRESS_MS).toBe(TAP_MS);
    expect(LONG_PRESS_MS).toBe(500);
    expect(NAME_LINGER_MS).toBe(1500);
  });

  it('reads the kind of a pointer: a finger unless it says mouse or pen', () => {
    expect(kindOf('mouse')).toBe('mouse');
    expect(kindOf('pen')).toBe('pen');
    expect(kindOf('touch')).toBe('touch');
    expect(kindOf('')).toBe('touch');
    expect(kindOf('something-new')).toBe('touch');
  });
});

describe('a press that stays short', () => {
  it('arms the timer at the main button and disarms it at the lift, leaving nothing to swallow', () => {
    const pressed = down(IDLE, finger);
    expect(pressed.effect).toBe('arm');
    expect(pressed.state).toEqual({
      press: { id: 1, kind: 'touch', x: 100, y: 200 },
      named: false,
      swallow: false,
    });
    const lifted = up(pressed.state, 1);
    expect(lifted).toEqual({ state: IDLE, effect: 'disarm' });
  });

  it('is no press at the right or the middle button', () => {
    expect(down(IDLE, mouse, false)).toEqual({ state: IDLE, effect: null });
  });

  it('forgets what the last press left to swallow when a new one starts', () => {
    const left: LongPressState = { press: null, named: false, swallow: true };
    expect(down(left, finger).state.swallow).toBe(false);
    expect(down(left, mouse, false).state.swallow).toBe(false);
  });

  it('takes a name that still lingers away when another button of the right kind is pressed with the wrong one', () => {
    const lingering: LongPressState = { press: null, named: true, swallow: true };
    expect(down(lingering, mouse, false)).toEqual({ state: IDLE, effect: 'hide' });
    // …and with the main button the new press arms (the driver takes the lingering name away with it)
    expect(down(lingering, mouse).effect).toBe('arm');
    expect(down(lingering, mouse).state.named).toBe(false);
  });

  it('ignores a second event of the same pointer and a lift of another one', () => {
    const pressed = down(IDLE, finger).state;
    expect(down(pressed, finger)).toEqual({ state: pressed, effect: null });
    expect(up(pressed, 9)).toEqual({ state: pressed, effect: null });
    expect(up(IDLE, 1)).toEqual({ state: IDLE, effect: null });
  });
});

describe('the press becomes long', () => {
  it('shows the name when the timer runs out, and the click that follows is to be swallowed', () => {
    const pressed = down(IDLE, finger).state;
    const long = time(pressed);
    expect(long.effect).toBe('show');
    expect(long.state).toEqual({ press: pressed.press, named: true, swallow: true });
    // a second run of the timer changes nothing
    expect(time(long.state)).toEqual({ state: long.state, effect: null });
    // no press, no long press
    expect(time(IDLE)).toEqual({ state: IDLE, effect: null });
  });

  it('lets the name linger after the lift, keeps the swallow for the click of that lift, then lets the name go', () => {
    const lifted = up(named(), 1);
    expect(lifted.effect).toBe('linger');
    expect(lifted.state).toEqual({ press: null, named: true, swallow: true });
    const gone = lingered(lifted.state);
    expect(gone.effect).toBe('hide');
    // the click may still come after the name went: it is still swallowed
    expect(gone.state).toEqual({ press: null, named: false, swallow: true });
    // a name that is not lingering, or a press that is still down, has nothing to let go
    expect(lingered(IDLE)).toEqual({ state: IDLE, effect: null });
    expect(lingered(named())).toEqual({ state: named(), effect: null });
  });
});

describe('what swallows the click, and what does not', () => {
  it('swallows exactly one click made with a pointer after a long press', () => {
    const lifted = up(named(), 1).state;
    const first = click(lifted, 1);
    expect(first.swallow).toBe(true);
    expect(first.state.swallow).toBe(false);
    // the next click is a plain one
    expect(click(first.state, 1).swallow).toBe(false);
  });

  it('never swallows a click made by the keyboard (detail 0) – and uses the swallow up all the same', () => {
    const lifted = up(named(), 1).state;
    const key = click(lifted, 0);
    expect(key.swallow).toBe(false);
    expect(key.state.swallow).toBe(false);
  });

  it('leaves an ordinary click alone, the very same object of state', () => {
    const answer = click(IDLE, 1);
    expect(answer.swallow).toBe(false);
    expect(answer.state).toBe(IDLE);
  });
});

describe('what ends a press without any effect', () => {
  it('a short press that slides further than the slop of its kind is a drag, not a long press – the finger 10 px, the pen 6, the mouse 4', () => {
    for (const [kind, slop] of Object.entries(TAP_SLOP) as [keyof typeof TAP_SLOP, number][]) {
      const pressed = down(IDLE, { id: 5, kind, x: 0, y: 0 }).state;
      // inside the slop (a 3-4-5 step scaled to the slop): still a press
      const inside = move(pressed, { id: 5, x: slop * 0.6, y: slop * 0.8 });
      expect(inside, kind).toEqual({ state: pressed, effect: null });
      // a hair beyond: ended, the timer disarmed, nothing to swallow
      const beyond = move(pressed, { id: 5, x: slop * 0.6 + 0.2, y: slop * 0.8 + 0.2 });
      expect(beyond, kind).toEqual({ state: IDLE, effect: 'disarm' });
    }
  });

  it('a move of another pointer, or with no press, changes nothing', () => {
    const pressed = down(IDLE, finger).state;
    expect(move(pressed, { id: 9, x: 999, y: 999 })).toEqual({ state: pressed, effect: null });
    expect(move(IDLE, { id: 1, x: 999, y: 999 })).toEqual({ state: IDLE, effect: null });
  });

  it('once the name is shown the finger may rock on the button; only a slide-off takes it away – and the click of that press stays swallowed', () => {
    const long = named();
    // 40 px away but still on the button: the name stays
    expect(move(long, { id: 1, x: 140, y: 200 }, false)).toEqual({ state: long, effect: null });
    const slid = move(long, { id: 1, x: 300, y: 200 }, true);
    expect(slid.effect).toBe('hide');
    expect(slid.state).toEqual({ press: null, named: false, swallow: true });
  });

  it('a second pointer ends the press: the name goes, a short press disarms', () => {
    const short = down(IDLE, finger).state;
    expect(down(short, { id: 2, kind: 'touch', x: 0, y: 0 })).toEqual({
      state: IDLE,
      effect: 'disarm',
    });
    const second = down(named(), { id: 2, kind: 'touch', x: 0, y: 0 });
    expect(second.effect).toBe('hide');
    expect(second.state).toEqual({ press: null, named: false, swallow: true });
  });

  it('a cancel – pointercancel, the window losing the focus, the page hidden – ends it the same way, and does nothing when nothing is going on', () => {
    expect(end(IDLE)).toEqual({ state: IDLE, effect: null });
    expect(end(down(IDLE, finger).state)).toEqual({ state: IDLE, effect: 'disarm' });
    const cancelled = end(named());
    expect(cancelled.effect).toBe('hide');
    expect(cancelled.state).toEqual({ press: null, named: false, swallow: true });
    // a lingering name is taken away too
    expect(end(up(named(), 1).state).effect).toBe('hide');
  });
});

describe('where the name lies', () => {
  const page = { width: 1138, height: 712, top: 60 };
  const size = { width: 120, height: 30 };
  // a 44 px button of the column: x 4…48, y 200…244
  const control = { left: 4, right: 48, top: 200, bottom: 244 };

  it('is beside the button on the right, 8 px from it, centred on it', () => {
    // left = 48 + 8, top = 222 − 15
    expect(namePlace(control, size, page)).toEqual({ left: 56, top: 207 });
  });

  it('goes to the other side where there is no room, and is pushed inside where there is none on either', () => {
    const edge = { left: 1000, right: 1044, top: 200, bottom: 244 };
    // right: 1138 − 8 − 1044 − 8 = 78 < 120; left has 1000 − 16 = 984: left = 1000 − 8 − 120
    expect(namePlace(edge, size, page)).toEqual({ left: 872, top: 207 });
    const narrow = { width: 150, height: 712, top: 60 };
    // neither side has 120 px: stays on the right and is pushed inside the page (150 − 120 − 8)
    expect(namePlace({ left: 60, right: 104, top: 200, bottom: 244 }, size, narrow)).toEqual({
      left: 22,
      top: 207,
    });
  });

  it('can lie above or below, centred along the button, and swaps where the room is short', () => {
    const strip = { left: 500, right: 544, top: 650, bottom: 694 };
    // top: 650 − 8 − 30 = 612, left = 522 − 60
    expect(namePlace(strip, size, page, 'top')).toEqual({ left: 462, top: 612 });
    // a button close under the status bar: above has 62 − 68 < 30 – below it is
    const high = { left: 500, right: 544, top: 70, bottom: 114 };
    expect(namePlace(high, size, page, 'top')).toEqual({ left: 462, top: 122 });
    expect(namePlace(strip, size, page, 'bottom')).toEqual({ left: 462, top: 612 });
    expect(namePlace(high, size, page, 'bottom')).toEqual({ left: 462, top: 122 });
    // to the left of a button of the column there is no room: it goes to the right
    expect(namePlace(control, size, page, 'left')).toEqual({ left: 56, top: 207 });
    expect(namePlace({ ...control, left: 400, right: 444 }, size, page, 'left')).toEqual({
      left: 272,
      top: 207,
    });
  });

  it('is never above the bottom of the status bar, nor outside the page', () => {
    const top = { left: 4, right: 48, top: 62, bottom: 106 };
    // centred it would start at 84 − 15 = 69… and the floor is 60 + 8 = 68: fine; at 40 px high it needs 64 → 68
    expect(namePlace(top, { width: 120, height: 40 }, page).top).toBe(68);
    const bottom = { left: 4, right: 48, top: 690, bottom: 710 };
    expect(namePlace(bottom, size, page).top).toBe(712 - 30 - 8);
    // with no page.top the floor is the gap alone
    expect(
      namePlace({ left: 4, right: 48, top: 0, bottom: 20 }, size, { width: 500, height: 500 }).top,
    ).toBe(8);
  });
});
