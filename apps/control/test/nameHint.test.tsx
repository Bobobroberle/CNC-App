// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdCount } from '../src/lib/holds';
import { LONG_PRESS_MS, NAME_LINGER_MS } from '../src/lib/longPress';
import { SymbolButton } from '../src/ui/name-hint';

/*
 * The long press on a symbol button: the name in a bubble beside it, nothing else. Driven with real pointer events and
 * fake timers; jsdom has no layout, so the button's box is told to it.
 */

/** A pointer event of jsdom, with the fields it lacks */
function pointer(
  type: string,
  id: number,
  x: number,
  y: number,
  device: { pointerType?: 'touch' | 'mouse' | 'pen'; button?: number } = {},
) {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
    button: device.button ?? 0,
  });
  Object.defineProperty(e, 'pointerId', { value: id });
  Object.defineProperty(e, 'pointerType', { value: device.pointerType ?? 'touch' });
  return e;
}
const fire = (target: Element | Window, ...args: Parameters<typeof pointer>) =>
  act(() => void target.dispatchEvent(pointer(...args)));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const bubble = () => screen.queryByTestId('name-hint');

let clicked: number;
function mount(names = ['Rechteck']) {
  clicked = 0;
  const view = render(
    <div>
      {names.map((name, i) => (
        <SymbolButton key={name} name={name} data-testid={`b${i}`} onClick={() => (clicked += 1)}>
          <svg />
        </SymbolButton>
      ))}
    </div>,
  );
  const buttons = names.map((_, i) => screen.getByTestId(`b${i}`));
  // every button is a 44 px box at 50, 50 + 60 i
  buttons.forEach((b, i) => {
    b.getBoundingClientRect = () =>
      ({
        left: 50,
        top: 50 + 60 * i,
        right: 94,
        bottom: 94 + 60 * i,
        width: 44,
        height: 44,
        x: 50,
        y: 50 + 60 * i,
        toJSON: () => ({}),
      }) as DOMRect;
  });
  return { view, buttons };
}

describe('a symbol button', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is named: the accessible name and the tooltip are its word', () => {
    mount();
    const button = screen.getByRole('button', { name: 'Rechteck' });
    expect(button.getAttribute('title')).toBe('Rechteck');
  });

  it('is clicked as any button: a tap shows no name and does what a button does', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(200);
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(1);
    wait(2000);
    expect(bubble()).toBeNull();
  });

  it('shows its name after a long press – not before – and the click of the lift does nothing', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS - 1);
    expect(bubble()).toBeNull();
    wait(1);
    expect(bubble()!.textContent).toBe('Rechteck');
    // a press moves and confirms nothing: it is no hold of the machine's kind
    expect(holdCount()).toBe(0);
    // the name is on show while the finger is down, however long
    wait(3000);
    expect(bubble()).not.toBeNull();
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    expect(bubble()).not.toBeNull();
    // …and the click that follows the lift is swallowed
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(0);
    // it lingers after the lift, then goes
    wait(NAME_LINGER_MS - 1);
    expect(bubble()).not.toBeNull();
    wait(1);
    expect(bubble()).toBeNull();
    // the next click is a plain one again
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(1);
  });

  it('is clicked by the keyboard even after a long press: a click without a pointer (detail 0) is never swallowed', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    fireEvent.click(buttons[0]!, { detail: 0 });
    expect(clicked).toBe(1);
  });

  it('places the bubble beside the button, below the status bar, and takes no pointer', () => {
    const { buttons } = mount();
    const bar = document.createElement('div');
    bar.className = 'statusbar';
    bar.getBoundingClientRect = () => ({ bottom: 40 }) as DOMRect;
    document.body.append(bar);
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    const el = bubble()!;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    // jsdom measures 0 × 0: right of the button (94 + 8), centred on it (72), kept below the bar (40 + 8)
    expect(el.style.left).toBe('102px');
    expect(el.style.top).toBe('72px');
    expect(el.style.visibility).not.toBe('hidden');
    bar.remove();
  });

  it('shows nothing and clicks as usual when the press slides further than a finger rolls', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    fire(window, 'pointermove', 1, 71, 60); // 11 px: more than the 10 of a finger
    wait(2000);
    expect(bubble()).toBeNull();
    fire(window, 'pointerup', 1, 71, 60);
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(1);
  });

  it('allows the mouse only 4 px', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60, { pointerType: 'mouse' });
    fire(window, 'pointermove', 1, 62, 62, { pointerType: 'mouse' }); // 2.8 px
    wait(LONG_PRESS_MS);
    expect(bubble()).not.toBeNull();
    fire(window, 'pointerup', 1, 62, 62, { pointerType: 'mouse' });
    wait(NAME_LINGER_MS);
    // a second press: 5 px is too far for a mouse
    fire(buttons[0]!, 'pointerdown', 2, 60, 60, { pointerType: 'mouse' });
    fire(window, 'pointermove', 2, 65, 61, { pointerType: 'mouse' });
    wait(LONG_PRESS_MS);
    expect(bubble()).toBeNull();
  });

  it('takes the name away at a slide-off and still triggers nothing when the finger lifts on the button again', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    // rocking on the button: the name stays
    fire(window, 'pointermove', 1, 80, 80);
    expect(bubble()).not.toBeNull();
    // off the button (it spans 50…94): gone
    fire(window, 'pointermove', 1, 200, 80);
    expect(bubble()).toBeNull();
    fire(buttons[0]!, 'pointerup', 1, 200, 80);
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(0);
  });

  it('takes the name away for a second finger, anywhere, and for a short press one never shows', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    expect(bubble()).not.toBeNull();
    fire(window, 'pointerdown', 2, 600, 400);
    expect(bubble()).toBeNull();
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    fireEvent.click(buttons[0]!, { detail: 1 });
    expect(clicked).toBe(0);
    // before the time: the second finger ends the press, no name comes
    fire(buttons[0]!, 'pointerdown', 3, 60, 60);
    wait(100);
    fire(window, 'pointerdown', 4, 600, 400);
    wait(2000);
    expect(bubble()).toBeNull();
  });

  it('is ended without effect by a cancel, the window losing the focus and the page being hidden', () => {
    const { buttons } = mount();
    // a cancel – the browser took the touch for a scroll or the context menu
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    fire(window, 'pointercancel', 1, 60, 60);
    expect(bubble()).toBeNull();
    // the window loses the focus
    fire(buttons[0]!, 'pointerdown', 2, 60, 60);
    wait(LONG_PRESS_MS);
    act(() => void window.dispatchEvent(new Event('blur')));
    expect(bubble()).toBeNull();
    // the page is hidden (a visible page is left alone)
    fire(buttons[0]!, 'pointerdown', 3, 60, 60);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    wait(LONG_PRESS_MS);
    expect(bubble()).not.toBeNull();
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(bubble()).toBeNull();
    state.mockRestore();
    // nothing of it clicked anything
    expect(clicked).toBe(0);
  });

  it('is no press at the right or the middle mouse button', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60, { pointerType: 'mouse', button: 2 });
    wait(LONG_PRESS_MS * 2);
    expect(bubble()).toBeNull();
  });

  it('keeps the context menu away from the button (a long press on Android raises it)', () => {
    const { buttons } = mount();
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => void buttons[0]!.dispatchEvent(e));
    expect(e.defaultPrevented).toBe(true);
  });

  it('shows one name at a time, and none after the button goes', () => {
    const { buttons, view } = mount(['Rechteck', 'Kreis']);
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    expect(screen.getAllByTestId('name-hint').map((n) => n.textContent)).toEqual(['Rechteck']);
    // while the first name lingers the second button is pressed long: the first goes
    fire(buttons[1]!, 'pointerdown', 2, 60, 120);
    expect(bubble()).toBeNull();
    wait(LONG_PRESS_MS);
    expect(screen.getAllByTestId('name-hint').map((n) => n.textContent)).toEqual(['Kreis']);
    view.unmount();
    expect(bubble()).toBeNull();
  });

  it('shows its name again when it is pressed long a second time while the first name still lingers', () => {
    const { buttons } = mount();
    fire(buttons[0]!, 'pointerdown', 1, 60, 60);
    wait(LONG_PRESS_MS);
    fire(buttons[0]!, 'pointerup', 1, 60, 60);
    wait(300);
    expect(bubble()).not.toBeNull();
    // pressed again: the old name goes at once, the new one comes after the time
    fire(buttons[0]!, 'pointerdown', 2, 60, 60);
    expect(bubble()).toBeNull();
    wait(LONG_PRESS_MS);
    expect(bubble()!.textContent).toBe('Rechteck');
    // the old linger timer did not take the new name away
    wait(NAME_LINGER_MS);
    expect(bubble()).not.toBeNull();
  });

  it('hands a click, a press and a context menu of the caller on as they are', () => {
    const log: string[] = [];
    render(
      <SymbolButton
        name="X"
        onPointerDown={() => log.push('down')}
        onClickCapture={() => log.push('capture')}
        onContextMenu={() => log.push('menu')}
        onClick={() => log.push('click')}
      />,
    );
    const button = screen.getByRole('button', { name: 'X' });
    fire(button, 'pointerdown', 1, 0, 0);
    fire(window, 'pointerup', 1, 0, 0);
    fireEvent.click(button, { detail: 1 });
    fireEvent.contextMenu(button);
    expect(log).toEqual(['down', 'capture', 'click', 'menu']);
  });

  it('does not show or press a button that is disabled: it takes no pointer at all', () => {
    render(
      <SymbolButton name="Y" disabled>
        <svg />
      </SymbolButton>,
    );
    expect(screen.getByRole('button', { name: 'Y' })).toHaveProperty('disabled', true);
  });
});
