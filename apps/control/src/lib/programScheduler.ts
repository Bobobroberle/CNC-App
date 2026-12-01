import type { ProgramScheduler } from '../store/cam';

/** How long the program of an edit waits for a frame to be painted at most, ms (a page that is not shown paints none) */
const PAINT_WAIT_MS = 200;

/**
 * The browser's scheduler for the program of a large drawing (`setProgramScheduler`): with no delay it runs once the
 * frame that shows the edit has been painted – the animation frame, then a timer, so the work starts after the paint and
 * not in front of it –, with a delay as a timer. Whichever comes first runs it, once; the answer cancels it.
 */
export const browserScheduler: ProgramScheduler = {
  after(run, delayMs) {
    let done = false;
    let frame = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => {
      done = true;
      cancelAnimationFrame(frame);
      for (const timer of timers) clearTimeout(timer);
    };
    const go = () => {
      if (done) return;
      stop();
      run();
    };
    if (delayMs > 0) {
      timers.push(setTimeout(go, delayMs));
    } else {
      frame = requestAnimationFrame(() => {
        if (!done) timers.push(setTimeout(go, 0));
      });
      // a page that is not shown has no frames: the timer is the way then
      timers.push(setTimeout(go, PAINT_WAIT_MS));
    }
    return stop;
  },
};
