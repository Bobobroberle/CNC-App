// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { disabledAt } from '../src/lib/reason';

/**
 * The disabled control a tap lies on although the browser's hit test skipped it (`pointer-events: none`): found by its box,
 * and only where the tap really went to what lies behind it. jsdom has no layout – the boxes are the ones laid here.
 */

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
  width: right - left,
  height: bottom - top,
  x: left,
  y: top,
  toJSON: () => ({}),
});

/** Lays a box on an element */
function at<T extends Element>(el: T, left: number, top: number, right: number, bottom: number): T {
  el.getBoundingClientRect = () => box(left, top, right, bottom) as DOMRect;
  return el;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element = document.body) => {
  const el = document.createElement(tag);
  parent.append(el);
  return el;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('the disabled control under a tap', () => {
  it('is the one whose box holds the point, when the tap fell through to an ancestor of it', () => {
    const card = at(make('div'), 0, 0, 400, 300);
    const other = at(make('button', card), 0, 0, 100, 48);
    const reset = at(make('button', card), 120, 0, 220, 48);
    // (the hit test skipped the button: the tap went to the card)
    expect(disabledAt([other, reset], { x: 150, y: 20 }, card)).toBe(reset);
    expect(disabledAt([other, reset], { x: 50, y: 20 }, card)).toBe(other);
    // a box's edge is in it
    expect(disabledAt([reset], { x: 120, y: 48 }, card)).toBe(reset);
    // beside every box: none
    expect(disabledAt([other, reset], { x: 300, y: 20 }, card)).toBeNull();
    // nothing to look at: none
    expect(disabledAt([], { x: 150, y: 20 }, card)).toBeNull();
    // the tap itself is no node (a window, null): none
    expect(disabledAt([reset], { x: 150, y: 20 }, null)).toBeNull();
    expect(disabledAt([reset], { x: 150, y: 20 }, window)).toBeNull();
  });

  it('is none where something else lies over the control: a dialog, the sheet, a pinned head – the tap went elsewhere', () => {
    const card = at(make('div'), 0, 0, 400, 300);
    const reset = at(make('button', card), 120, 0, 220, 48);
    const dialog = at(make('div'), 0, 0, 800, 600);
    expect(disabledAt([reset], { x: 150, y: 20 }, dialog)).toBeNull();
    // …also a sibling in the very same parent: a sticky dock over a button that has scrolled under it takes the tap itself –
    // the finger is on the dock's action, not on the closed button behind it
    const dock = at(make('div', card), 100, 0, 300, 60);
    expect(disabledAt([reset], { x: 150, y: 20 }, dock)).toBeNull();
    expect(disabledAt([reset], { x: 150, y: 20 }, card)).toBe(reset);
    // …also a head that sits in the same panel but not in the card of the button
    const panel = at(make('div'), 0, 0, 400, 600);
    const head = at(make('div', panel), 0, 0, 400, 60);
    const part = at(make('div', panel), 0, 40, 400, 300);
    const under = at(make('button', part), 120, 40, 220, 88);
    expect(disabledAt([under], { x: 150, y: 50 }, head)).toBeNull();
    expect(disabledAt([under], { x: 150, y: 70 }, part)).toBe(under);
  });

  it('is none where the control is scrolled out of the panel that clips it: its box reaches over what is outside', () => {
    const scroller = make('div');
    scroller.style.overflowY = 'auto';
    at(scroller, 0, 100, 400, 400);
    const card = at(make('div', scroller), 0, 0, 400, 300);
    // (the button is above the top of the scroller; the point is over the bar that lies above – inside the card's box)
    const scrolled = at(make('button', card), 120, 20, 220, 68);
    expect(disabledAt([scrolled], { x: 150, y: 40 }, card)).toBeNull();
    // the same button, scrolled into the panel
    const shown = at(make('button', card), 120, 120, 220, 168);
    expect(disabledAt([shown], { x: 150, y: 140 }, card)).toBe(shown);
    // an ancestor that clips nothing says nothing
    const loose = at(make('div'), 0, 100, 400, 400);
    loose.style.overflow = 'visible';
    const inLoose = at(make('button', loose), 120, 20, 220, 68);
    expect(disabledAt([inLoose], { x: 150, y: 40 }, loose)).toBe(inLoose);
  });
});
