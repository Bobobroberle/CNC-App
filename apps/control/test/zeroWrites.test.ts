import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMachine } from '../src/store/machine';

/**
 * The lines the holds of the zero end in, as the machine store makes them (Stage 4: every write of the zero is a hold, and the
 * card "Nullpunkt setzen" is the one place that writes a point – `setZeroAt`; the five "X = 0 … XYZ = 0" are `zero`). The
 * components' side is `setZeroCard.test` / `zeroHolds.test`, which stub these two functions; here they are the real ones, over the
 * simulator's connection, with only `command` – the line that goes out – replaced.
 */
describe('what the store writes for the zero', () => {
  const realCommand = useMachine.getState().command;
  const sent = vi.fn(async (_line: string) => true);

  beforeAll(async () => {
    useMachine.getState().setUrl('simulator');
    await useMachine.getState().connect();
    await vi.waitFor(() => expect(useMachine.getState().status?.state).toBe('Idle'));
    // the simulator's greeting comes after the connection is up: let it be over
    await vi.waitFor(() =>
      expect(useMachine.getState().log.some((l) => l.text.startsWith('[OPT'))).toBe(true),
    );
  });
  afterAll(() => {
    useMachine.setState({ command: realCommand });
    useMachine.getState().disconnect();
  });
  beforeEach(() => {
    sent.mockReset();
    sent.mockImplementation(async () => true);
    useMachine.setState({ command: sent as never });
  });

  it('setZeroAt writes the point as G10 L2 – machine coordinates, X and Y only where only they are asked', async () => {
    expect(await useMachine.getState().setZeroAt({ x: 612.5, y: 1207 })).toBe(true);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith('G10 L2 P0 X612.5 Y1207');
  });

  it('rounds to a thousandth of a millimetre and leaves out the axis it was not given', async () => {
    await useMachine.getState().setZeroAt({ y: 80.123456 });
    expect(sent).toHaveBeenCalledWith('G10 L2 P0 Y80.123');
  });

  it('asked for no axis it writes nothing and says no', async () => {
    expect(await useMachine.getState().setZeroAt({})).toBe(false);
    expect(sent).not.toHaveBeenCalled();
  });

  it('a refused command is "not possible": the hold shows it, nothing is logged as set', async () => {
    sent.mockImplementation(async () => false);
    const before = useMachine.getState().log.length;
    expect(await useMachine.getState().setZeroAt({ x: 1, y: 2 })).toBe(false);
    expect(
      useMachine
        .getState()
        .log.slice(before)
        .some((l) => l.text.includes('Nullpunkt')),
    ).toBe(false);
  });

  it('zero(axes) writes G10 L20 at the position the machine is at – exactly the axes on the button', async () => {
    for (const [axes, line] of [
      ['X', 'G10 L20 P0 X0'],
      ['Y', 'G10 L20 P0 Y0'],
      ['Z', 'G10 L20 P0 Z0'],
      ['XY', 'G10 L20 P0 X0 Y0'],
      ['XYZ', 'G10 L20 P0 X0 Y0 Z0'],
    ] as const) {
      sent.mockClear();
      await useMachine.getState().zero(axes);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(sent).toHaveBeenCalledWith(line);
    }
  });
});
