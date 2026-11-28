// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  forgetPointers,
  pointersDown,
  STALE_MS,
  watchPointers,
  whereIs,
} from '../src/lib/pointers';

/** A pointer event as jsdom can make it (it has no PointerEvent: the listeners read the id and the target) */
function fire(type: string, target: EventTarget, pointerId: number) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerId', { value: pointerId });
  target.dispatchEvent(e);
}

/** A page with the table's picture, the panel (and the panel's scroller) and the shell around them */
function page() {
  document.body.innerHTML = `
    <div id="shell"><button id="nav">Reiter</button></div>
    <div class="table-view"><canvas id="canvas"></canvas></div>
    <aside class="panel"><div class="panel-body"><button id="row">Zeile</button></div></aside>`;
  return {
    nav: document.getElementById('nav')!,
    canvas: document.getElementById('canvas')!,
    row: document.getElementById('row')!,
  };
}

let now = 0;
let stop: () => void;
beforeEach(() => {
  now = 1000;
  stop = watchPointers(window, () => now);
});
afterEach(() => {
  stop();
  document.body.innerHTML = '';
});

describe('which pointers are down, and where', () => {
  it('tells the panel from the table from the rest by where a pointer came down', () => {
    const { nav, canvas, row } = page();
    expect(whereIs(row)).toBe('panel');
    expect(whereIs(canvas)).toBe('table');
    expect(whereIs(nav)).toBe('other');
    expect(whereIs(null)).toBe('other');
    fire('pointerdown', row, 1);
    fire('pointerdown', canvas, 2);
    fire('pointerdown', nav, 3);
    expect([pointersDown('panel'), pointersDown('table'), pointersDown('other')]).toEqual([
      1, 1, 1,
    ]);
  });

  it('counts pointers by their id, not as a flag: two fingers on the panel, one lifted, one is still there', () => {
    const { row } = page();
    fire('pointerdown', row, 1);
    fire('pointerdown', row, 2);
    expect(pointersDown('panel')).toBe(2);
    fire('pointerup', row, 1);
    expect(pointersDown('panel')).toBe(1);
    fire('pointerup', row, 2);
    expect(pointersDown('panel')).toBe(0);
  });

  it('a finger that scrolls the panel ends in pointercancel (touch-action: pan-y) – and is gone', () => {
    const { row } = page();
    fire('pointerdown', row, 7);
    expect(pointersDown('panel')).toBe(1);
    fire('pointercancel', row, 7);
    expect(pointersDown('panel')).toBe(0);
  });

  it('hears the end of a pointer wherever it ends (the window, in the capture phase)', () => {
    const { row, canvas } = page();
    fire('pointerdown', row, 1);
    // the finger slid off the panel and lifted over the table
    fire('pointerup', canvas, 1);
    expect(pointersDown('panel')).toBe(0);
  });

  it('forgets every pointer when the page loses the operator – an end it never heard of', () => {
    const { row } = page();
    fire('pointerdown', row, 1);
    window.dispatchEvent(new Event('blur'));
    expect(pointersDown('panel')).toBe(0);
    fire('pointerdown', row, 2);
    window.dispatchEvent(new Event('pagehide'));
    expect(pointersDown('panel')).toBe(0);
    fire('pointerdown', row, 3);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pointersDown('panel')).toBe(0);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    // coming back visible forgets nothing that is down then
    fire('pointerdown', row, 4);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pointersDown('panel')).toBe(1);
  });

  it('a pointer that has been down half a minute without an end is a lost event, no longer a finger', () => {
    const { row } = page();
    fire('pointerdown', row, 1);
    now += STALE_MS - 1;
    expect(pointersDown('panel')).toBe(1);
    now += 2;
    expect(pointersDown('panel')).toBe(0);
  });

  it('stops watching and forgets what it knew', () => {
    const { row } = page();
    fire('pointerdown', row, 1);
    stop();
    expect(pointersDown('panel')).toBe(0);
    fire('pointerdown', row, 2);
    expect(pointersDown('panel')).toBe(0);
    forgetPointers();
    stop = watchPointers(window, () => now);
  });
});
