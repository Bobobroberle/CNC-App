import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useMachine } from '../src/store/machine';

// The strip scan on the Pi's clock wants more reports while the camera runs: the status is asked for faster, only for the run.
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How many reports come in `ms` */
async function reportsIn(ms: number): Promise<number> {
  let n = 0;
  const off = useMachine.subscribe((s, prev) => {
    if (s.status && s.status !== prev.status) n++;
  });
  await wait(ms);
  off();
  return n;
}

describe('asking for the status faster', () => {
  it('does nothing, and throws nothing, while there is no connection', async () => {
    expect(useMachine.getState().connection).toBe('disconnected');
    const stop = useMachine.getState().pollStatus(10);
    await wait(60);
    stop();
  });

  describe('on a connection', () => {
    beforeAll(async () => {
      useMachine.getState().setUrl('simulator');
      await useMachine.getState().connect();
      await new Promise<void>((resolve) => {
        const check = () => (useMachine.getState().status ? resolve() : setTimeout(check, 20));
        check();
      });
    });
    afterAll(() => useMachine.getState().disconnect());

    it('brings more reports than the regular poll (10 a second) until it is stopped, and then no more', async () => {
      const regular = await reportsIn(600);
      // the regular poll: every STATUS_INTERVAL_MS (100 ms) – six in 600 ms; the window cuts a timer and a busy machine runs
      // them late or in a bunch, so the bounds are wide – what they tell apart is 10 a second from the fast poll below
      expect(regular).toBeGreaterThanOrEqual(3);
      expect(regular).toBeLessThanOrEqual(9);
      const stop = useMachine.getState().pollStatus(25);
      const fast = await reportsIn(600);
      expect(fast).toBeGreaterThanOrEqual(18);
      stop();
      // let the last answers in, then count again
      await wait(100);
      const after = await reportsIn(600);
      expect(after).toBeLessThanOrEqual(9);
      // stopping twice is no harm
      stop();
    });
  });
});
