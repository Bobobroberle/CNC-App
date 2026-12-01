// @vitest-environment jsdom
import { cleanup, render, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePanZoom, type ViewGrab } from '../src/components/usePanZoom';
import { TAP_MS } from '../src/lib/gesture';

/** A view whose grabs are whatever the test hands out; what happens to them goes into `log`. */
function mount(make: (log: string[]) => ViewGrab | null) {
  const log: string[] = [];
  /** What the view was asked: the arguments of its `grab` and of its `tap` */
  const asked: unknown[][] = [];
  /** What was written to the view: where the gesture layer put it */
  const writes: { scale: number; x: number; y: number }[] = [];
  function Probe() {
    const [el, setEl] = useState<HTMLDivElement | null>(null);
    usePanZoom(el, {
      read: () => ({ scale: 1, x: 0, y: 0 }),
      write: (t) => void writes.push(t),
      limits: () => null,
      size: () => ({ width: 400, height: 300 }),
      grab: (...args: unknown[]) => {
        asked.push(['grab', ...args]);
        return make(log);
      },
      tap: (...args: unknown[]) => void asked.push(['tap', ...args]),
    });
    return (
      <div ref={setEl} data-testid="view">
        <button data-testid="control" />
      </div>
    );
  }
  // (of this mount only: a test may mount several views)
  const rendered = within(render(<Probe />).container);
  const view = rendered.getByTestId('view');
  const control = rendered.getByTestId('control');
  const fire = (
    type: string,
    id: number,
    x: number,
    y: number,
    keys: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {},
    /** What came: a finger by default; a mouse button (0 main, 1 middle, 2 right) */
    device: {
      pointerType?: 'touch' | 'mouse' | 'pen';
      button?: number;
      target?: Element;
      /** The event's own clock (ms), where a test needs a press that lasts */
      at?: number;
    } = {},
  ) => {
    const e = new MouseEvent(type, {
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
      button: device.button ?? 0,
      ...keys,
    });
    Object.defineProperty(e, 'pointerId', { value: id });
    Object.defineProperty(e, 'pointerType', { value: device.pointerType ?? 'touch' });
    if (device.at !== undefined) Object.defineProperty(e, 'timeStamp', { value: device.at });
    (device.target ?? view).dispatchEvent(e);
    return e;
  };
  return { log, fire, asked, writes, control };
}

const grab = (log: string[], over: Partial<ViewGrab> = {}): ViewGrab => ({
  move: (p) => log.push(`move ${p.x},${p.y}`),
  end: () => log.push('end'),
  tap: () => log.push('tap'),
  ...over,
});

describe('a thing taken by a finger on the view', () => {
  afterEach(cleanup);

  it('is tapped when the finger goes down and up on the spot: the grab ends, then it is a tap', () => {
    const { log, fire } = mount((l) => grab(l));
    fire('pointerdown', 1, 50, 50);
    fire('pointermove', 1, 52, 51);
    fire('pointerup', 1, 52, 51);
    expect(log).toEqual(['end', 'tap']);
  });

  it('is moved, and not tapped, once the finger leaves the slop – however it ends', () => {
    const { log, fire } = mount((l) => grab(l));
    fire('pointerdown', 1, 50, 50);
    fire('pointermove', 1, 80, 50);
    fire('pointermove', 1, 90, 60);
    fire('pointerup', 1, 90, 60);
    // The first move comes from where the finger left the slop: no jump
    expect(log).toEqual(['move 50,50', 'move 60,60', 'end']);
  });

  it('is not tapped when the touch is lost', () => {
    const { log, fire } = mount((l) => grab(l));
    fire('pointerdown', 1, 50, 50);
    fire('pointercancel', 1, 50, 50);
    expect(log).toEqual(['end']);
  });

  it('is not tapped when a second finger lets go of it – the two fingers go to the view', () => {
    const { log, fire } = mount((l) => grab(l, { yields: true }));
    fire('pointerdown', 1, 50, 50);
    fire('pointerdown', 2, 120, 50);
    expect(log).toEqual(['end']);
    // The first finger lifting later is the view's business, not a tap on the thing
    fire('pointerup', 1, 50, 50);
    fire('pointerup', 2, 120, 50);
    expect(log).toEqual(['end']);
  });

  it('ignores a second finger where it does not yield, and is tapped when the first lifts', () => {
    const { log, fire } = mount((l) => grab(l));
    fire('pointerdown', 1, 50, 50);
    fire('pointerdown', 2, 120, 50);
    fire('pointerup', 2, 120, 50);
    expect(log).toEqual([]);
    fire('pointerup', 1, 50, 50);
    expect(log).toEqual(['end', 'tap']);
  });

  it('is no tap when the finger rested for TAP_MS or more – as in the gesture layer, a press held while thinking selects nothing', () => {
    const { log, fire } = mount((l) => grab(l));
    fire('pointerdown', 1, 50, 50, {}, { at: 1000 });
    fire('pointerup', 1, 50, 50, {}, { at: 1000 + TAP_MS });
    // The grab still ends (a frame over nothing lets go on release – that is the grab's own end), but nothing is tapped
    expect(log).toEqual(['end']);
    fire('pointerdown', 1, 50, 50, {}, { at: 3000 });
    fire('pointerup', 1, 50, 50, {}, { at: 3000 + TAP_MS - 1 });
    expect(log).toEqual(['end', 'end', 'tap']);
  });

  it('is told when the finger lifted – by the event’s clock, as a double tap is told by it', () => {
    const times: unknown[] = [];
    const { fire } = mount((l) => grab(l, { tap: (time) => void times.push(time) }));
    fire('pointerdown', 1, 50, 50);
    const up = fire('pointerup', 1, 50, 50);
    expect(times).toEqual([up.timeStamp]);
    expect(typeof times[0]).toBe('number');
  });

  it('needs no tap: a grab without one just ends', () => {
    const { log, fire } = mount((l) => grab(l, { tap: undefined }));
    fire('pointerdown', 1, 50, 50);
    fire('pointerup', 1, 50, 50);
    expect(log).toEqual(['end']);
  });

  it('is not there where the host takes none: the finger is the view’s', () => {
    const { log, fire } = mount(() => null);
    fire('pointerdown', 1, 50, 50);
    fire('pointerup', 1, 50, 50);
    expect(log).toEqual([]);
  });
});

describe('how a thing taken by a finger ends – and what keys were held', () => {
  afterEach(cleanup);

  /** A grab that says how it ended: `end` is given `true` only for a finger that was lifted */
  const noting = (log: string[]): ViewGrab => ({
    move: () => undefined,
    end: (...args) => log.push(`end ${JSON.stringify(args)}`),
    tap: () => log.push('tap'),
    yields: true,
  });

  it('is told that the finger was lifted – and only then', () => {
    const lifted = mount((l) => noting(l));
    lifted.fire('pointerdown', 1, 50, 50);
    lifted.fire('pointermove', 1, 90, 60);
    lifted.fire('pointerup', 1, 90, 60);
    expect(lifted.log).toEqual(['end [true]']);
    // a touch the system took away, a second finger, the app being left: no word of it
    const lost = mount((l) => noting(l));
    lost.fire('pointerdown', 1, 50, 50);
    lost.fire('pointermove', 1, 90, 60);
    lost.fire('pointercancel', 1, 90, 60);
    expect(lost.log).toEqual(['end []']);
    const second = mount((l) => noting(l));
    second.fire('pointerdown', 1, 50, 50);
    second.fire('pointermove', 1, 90, 60);
    second.fire('pointerdown', 2, 200, 100);
    expect(second.log).toEqual(['end []']);
  });

  it('says where the finger really is, beside where the thing it carries goes', () => {
    const moves: unknown[][] = [];
    const { fire } = mount(() => ({ move: (...args) => moves.push(args), end: () => undefined }));
    fire('pointerdown', 1, 50, 50);
    fire('pointermove', 1, 80, 50);
    fire('pointermove', 1, 90, 60);
    // the thing starts from where the finger left the slop (50,50) – the finger itself is further on
    expect(moves).toEqual([
      [
        { x: 50, y: 50 },
        { x: 80, y: 50 },
      ],
      [
        { x: 60, y: 60 },
        { x: 90, y: 60 },
      ],
    ]);
  });

  it('hands Shift and Ctrl to the grab and to the tap – and nothing where none is held', () => {
    const held = mount((l) => noting(l));
    held.fire('pointerdown', 1, 50, 50, { shiftKey: true });
    expect(held.asked).toEqual([['grab', { x: 50, y: 50 }, 'touch', { shift: true, ctrl: false }]]);
    const cmd = mount(() => null);
    cmd.fire('pointerdown', 1, 50, 50, { metaKey: true });
    cmd.fire('pointerup', 1, 50, 50, { metaKey: true });
    // Cmd is Ctrl; the tap of the view, where no grab took the finger, says so as well
    expect(cmd.asked).toEqual([
      ['grab', { x: 50, y: 50 }, 'touch', { shift: false, ctrl: true }],
      ['tap', { x: 50, y: 50 }, 'touch', { shift: false, ctrl: true }],
    ]);
    // no key: called as ever – two arguments for the grab, two for the tap
    const bare = mount(() => null);
    bare.fire('pointerdown', 1, 50, 50);
    bare.fire('pointerup', 1, 50, 50);
    expect(bare.asked).toEqual([
      ['grab', { x: 50, y: 50 }, 'touch'],
      ['tap', { x: 50, y: 50 }, 'touch'],
    ]);
  });
  it('hands Alt to the grab and to a tap as `alt: true` – and to a move only where it is held at that move', () => {
    // Alt alone is a key like the others: asked with the three keys, `alt` only where it is held
    const alt = mount((l) => noting(l));
    alt.fire('pointerdown', 1, 50, 50, { altKey: true });
    expect(alt.asked).toEqual([
      ['grab', { x: 50, y: 50 }, 'touch', { shift: false, ctrl: false, alt: true }],
    ]);
    const both = mount(() => null);
    both.fire('pointerdown', 1, 50, 50, { altKey: true, shiftKey: true });
    both.fire('pointerup', 1, 50, 50, { altKey: true, shiftKey: true });
    expect(both.asked).toEqual([
      ['grab', { x: 50, y: 50 }, 'touch', { shift: true, ctrl: false, alt: true }],
      ['tap', { x: 50, y: 50 }, 'touch', { shift: true, ctrl: false, alt: true }],
    ]);
    // Shift without Alt keeps the shape it always had: no `alt` key at all
    const shift = mount(() => null);
    shift.fire('pointerdown', 1, 50, 50, { shiftKey: true });
    expect(shift.asked[0]![3]).toStrictEqual({ shift: true, ctrl: false });

    // A move hears of Alt where it is held then – pressed after the finger went down counts – and is called
    // with two arguments where it is not
    const moves: unknown[][] = [];
    const watch = mount(() => ({
      move: (...args: unknown[]) => void moves.push(args),
      end: () => undefined,
    }));
    watch.fire('pointerdown', 1, 50, 50);
    watch.fire('pointermove', 1, 80, 50);
    watch.fire('pointermove', 1, 90, 60, { altKey: true });
    watch.fire('pointermove', 1, 95, 60);
    expect(moves).toEqual([
      [
        { x: 50, y: 50 },
        { x: 80, y: 50 },
      ],
      [
        { x: 60, y: 60 },
        { x: 90, y: 60 },
        { shift: false, ctrl: false, alt: true },
      ],
      [
        { x: 65, y: 60 },
        { x: 95, y: 60 },
      ],
    ]);
  });
});

describe('the middle mouse button moves the view – whatever else a press there means', () => {
  afterEach(cleanup);

  const mouse = (button: number) => ({ pointerType: 'mouse' as const, button });

  it('pans: no grab is asked, the view follows, nothing is a tap – and the browser is kept from its auto-scroll', () => {
    const { log, fire, asked, writes } = mount((l) => grab(l));
    const down = fire('pointerdown', 7, 50, 50, {}, mouse(1));
    expect(down.defaultPrevented).toBe(true);
    // (a second guard for an engine that takes the auto-scroll from the compatibility mouse event; the event is dispatched
    // by hand here – Chromium sent none in the one probe that looked – so this holds the code, not what an engine does)
    expect(fire('mousedown', 7, 50, 50, {}, mouse(1)).defaultPrevented).toBe(true);
    fire('pointermove', 7, 80, 50, {}, mouse(1));
    fire('pointermove', 7, 100, 60, {}, mouse(1));
    fire('pointerup', 7, 100, 60, {}, mouse(1));
    expect(asked).toEqual([]);
    expect(log).toEqual([]);
    // the view went with the pointer: 20 px right and 10 down since it left the slop at (80,50)
    expect(writes.length).toBeGreaterThan(0);
    expect(writes[0]).toMatchObject({ scale: 1, x: 20, y: 10 });
  });

  it('is no tap when it does not move: nothing is selected, no tool is given a point', () => {
    const { log, fire, asked } = mount((l) => grab(l));
    fire('pointerdown', 7, 50, 50, {}, mouse(1));
    fire('pointermove', 7, 52, 51, {}, mouse(1));
    fire('pointerup', 7, 52, 51, {}, mouse(1));
    expect(asked).toEqual([]);
    expect(log).toEqual([]);
    // … where the main button on the same spot is one (the control for the case above)
    const main = mount(() => null);
    main.fire('pointerdown', 1, 50, 50, {}, mouse(0));
    main.fire('pointerup', 1, 50, 50, {}, mouse(0));
    expect(main.asked.map((a) => a[0])).toEqual(['grab', 'tap']);
  });

  it('is no tap that moved and came back: the slop is the pointer’s, not the last position', () => {
    const { fire, asked, writes } = mount(() => null);
    fire('pointerdown', 7, 50, 50, {}, mouse(1));
    fire('pointermove', 7, 90, 50, {}, mouse(1));
    fire('pointermove', 7, 50, 50, {}, mouse(1));
    fire('pointerup', 7, 50, 50, {}, mouse(1));
    expect(asked).toEqual([]);
    expect(writes.length).toBeGreaterThan(0);
  });

  it('leaves the right button alone, and a control lying on the view keeps its press', () => {
    const { fire, asked, writes, control } = mount((l) => grab(l));
    expect(fire('pointerdown', 7, 50, 50, {}, mouse(2)).defaultPrevented).toBe(false);
    fire('pointermove', 7, 90, 50, {}, mouse(2));
    fire('pointerup', 7, 90, 50, {}, mouse(2));
    expect(asked).toEqual([]);
    expect(writes).toEqual([]);
    // a control on the view: the middle button is the control's business – not taken, not prevented
    const on = fire('pointerdown', 8, 50, 50, {}, { ...mouse(1), target: control });
    expect(on.defaultPrevented).toBe(false);
    expect(
      fire('mousedown', 8, 50, 50, {}, { ...mouse(1), target: control }).defaultPrevented,
    ).toBe(false);
    fire('pointermove', 8, 90, 50, {}, mouse(1));
    expect(writes).toEqual([]);
  });

  it('does not take the pointer away from a finger or a thing that is held, and a touch has no middle button', () => {
    // a touch is never "button 1": its button is 0 – and a pen's or touch's stray number is no middle press
    const touch = mount((l) => grab(l));
    expect(
      touch.fire('pointerdown', 1, 50, 50, {}, { pointerType: 'touch', button: 1 })
        .defaultPrevented,
    ).toBe(false);
    expect(touch.asked.map((a) => a[0])).toEqual(['grab']);
    // a thing is held by the main button: a press of the middle one meanwhile is not a second pointer – it moves nothing
    const held = mount((l) => grab(l));
    held.fire('pointerdown', 1, 50, 50, {}, mouse(0));
    held.fire('pointerdown', 2, 60, 60, {}, mouse(1));
    held.fire('pointermove', 2, 120, 60, {}, mouse(1));
    expect(held.writes).toEqual([]);
  });
});
