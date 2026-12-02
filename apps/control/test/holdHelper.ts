import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * Drives a `HoldButton` in jsdom: it counts its hold on `performance.now()` and runs on animation frames, so the
 * test owns both. `installHoldClock()` takes over the two (and puts them back with `restoreHoldClock()`), then
 * `holdFor(button, ms)` presses, lets `ms` of the clock pass in one frame and lifts, `pressAndLift` presses and lifts at
 * once (the tap that must do nothing) – the hold's own rules (800 ms, letting go early) are the component's.
 *
 * A frame is run once per `step()`: the spring that drains the bar re-queues itself while the clock stands still, so
 * "run until the queue is empty" would never end.
 */
let now = 1000;
let queue = new Map<number, FrameRequestCallback>();
let next = 1;
let spy: ReturnType<typeof vi.spyOn> | null = null;

export function installHoldClock() {
  now = 1000;
  queue = new Map();
  next = 1;
  spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = next++;
    queue.set(id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void queue.delete(id));
}

export function restoreHoldClock() {
  spy?.mockRestore();
  spy = null;
  vi.unstubAllGlobals();
  queue.clear();
}

/** Lets `ms` pass and runs every frame that was waiting, once */
export function step(ms: number) {
  now += ms;
  const frames = [...queue.entries()];
  queue.clear();
  act(() => {
    for (const [, cb] of frames) cb(now);
  });
}

/** Press, let `ms` pass (one frame at the end), lift */
export function holdFor(button: HTMLElement, ms: number) {
  act(() => void fireEvent.pointerDown(button, { pointerId: 1, pointerType: 'touch' }));
  step(ms);
  act(() => void fireEvent.pointerUp(button, { pointerId: 1, pointerType: 'touch' }));
}

/** A tap: down and up with no time between */
export const pressAndLift = (button: HTMLElement) => holdFor(button, 0);

/** The full hold (the buttons' own 800 ms, with a margin) */
export const holdFull = (button: HTMLElement) => holdFor(button, 900);

/** Lets the promises of a confirmed hold run (the commands are stubbed and resolve at once) */
export async function settle() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}
