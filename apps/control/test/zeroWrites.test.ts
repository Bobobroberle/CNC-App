import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulator } from '../src/sim';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useRecent } from '../src/store/recent';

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
      // true: the controller took it – the hold shows "done" only for that
      expect(await useMachine.getState().zero(axes)).toBe(true);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(sent).toHaveBeenCalledWith(line);
    }
  });

  it('zero(axes) says false for a refused G10 L20 – the hold then shows "not possible" – and logs no "Nullpunkt gesetzt"', async () => {
    sent.mockImplementation(async () => false);
    const before = useMachine.getState().log.length;
    expect(await useMachine.getState().zero('XY')).toBe(false);
    expect(sent).toHaveBeenCalledWith('G10 L20 P0 X0 Y0');
    expect(
      useMachine
        .getState()
        .log.slice(before)
        .some((l) => l.text.includes('Nullpunkt')),
    ).toBe(false);
  });

  /**
   * The rest runs the REAL `command` over the simulator (the stub above is put back for the cases before): what a
   * `parserState` or a history entry is made of is only seen with the controller's own answers.
   */
  describe('over the simulator, with the real command', () => {
    const realRefresh = useMachine.getState().refreshState;
    beforeEach(() => useMachine.setState({ command: realCommand, refreshState: realRefresh }));
    afterEach(async () => {
      simulator().state = 'Idle';
      useMachine.setState({ command: realCommand, refreshState: realRefresh });
      // the simulated machine goes on between the cases: system and zero as they were
      await useMachine.getState().command('G54');
      await useMachine.getState().setZeroAt({ x: 0, y: 0 });
    });

    const seeded = () => {
      useJob.setState({ fileName: 'probe.nc' } as never);
      useRecent.setState({
        jobs: [
          { name: 'probe.nc', size: null, seconds: 0, preview: '', usedAt: 0, zeros: [] },
        ] as never,
      });
    };
    /** The report that is the newest when the card's write is done: the zero BEFORE it (the one with the new zero comes later) */
    const lastReport = (wco: number[]) =>
      useMachine.setState({ status: { ...useMachine.getState().status!, wco } as never });
    const head = () => useRecent.getState().jobs[0]!.zeros[0]!;

    it('the history entry made right after a write holds the point that was WRITTEN – the controller has it, the last report does not yet', async () => {
      seeded();
      expect(await useMachine.getState().setZeroAt({ x: 100, y: 200 })).toBe(true);
      // the controller holds the written zero: the entry must equal this
      expect(useMachine.getState().offsets?.wcs.G54).toMatchObject({ x: 100, y: 200 });
      // the report that is in the store is the one before the write: zero at 0/0, Z at −4
      lastReport([0, 0, -4]);
      useRecent.getState().rememberZero({ x: 100, y: 200 });
      // X and Y are the written ones, Z is the report's (an X/Y write does not move it), the system the controller named
      expect({ x: head().x, y: head().y, z: head().z, wcs: head().wcs }).toEqual({
        x: 100,
        y: 200,
        z: -4,
        wcs: 'G54',
      });
      // the next write: its entry is its own and the one before stays behind it – not one write behind, not the same zero twice
      expect(await useMachine.getState().setZeroAt({ x: 150, y: 210 })).toBe(true);
      lastReport([100, 200, -4]);
      useRecent.getState().rememberZero({ x: 150, y: 210 });
      expect(useRecent.getState().jobs[0]!.zeros.map((z) => [z.x, z.y])).toEqual([
        [150, 210],
        [100, 200],
      ]);
    });

    it('a job’s start passes nothing and the entry is the last report as before: X, Y and Z of the status', () => {
      seeded();
      lastReport([11, 22, -3]);
      useRecent.getState().rememberZero();
      expect([head().x, head().y, head().z]).toEqual([11, 22, -3]);
    });

    it('a line that selects a system is followed by a re-read: parserState names the active one – in either case, glued to other words', async () => {
      for (const [line, wcs] of [
        ['G55', 'G55'],
        ['g56', 'G56'],
        // no word boundary between "G59" and "G90": `\bG59\b` would miss it
        ['G59G90', 'G59'],
        ['G54', 'G54'],
      ] as const) {
        expect(await useMachine.getState().command(line), line).toBe(true);
        expect(useMachine.getState().parserState?.wcs, line).toBe(wcs);
      }
    });

    it('exactly one re-read for a line that selects a system, none for any other – and the zero writers keep the one they have', async () => {
      const refresh = vi.fn(async () => undefined);
      useMachine.setState({ refreshState: refresh as never });
      const reread = async (line: string) => {
        refresh.mockClear();
        await useMachine.getState().command(line);
        return refresh.mock.calls.length;
      };
      for (const line of ['G54', 'g55', 'G56 G90', 'G59G90', 'G59.1', '(G57 for the vice) G90'])
        expect(await reread(line), line).toBe(1);
      // G53 is the machine system, G540 is no system, "G5" and "G50" neither; the others carry no system word at all
      for (const line of ['G53 G90', 'G540', 'G90', 'G21', 'G94 G17'])
        expect(await reread(line), line).toBe(0);
      // the WcsCard's tap: once (the re-read belongs to `command`, `setWcs` has none of its own)
      refresh.mockClear();
      await useMachine.getState().setWcs('G56');
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(useMachine.getState().log.at(-1)?.text).toContain('G56');
      // the zero writers read once after their write, and `G10 L20 P0` is no system word
      refresh.mockClear();
      await useMachine.getState().zero('X');
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('a refused line selects nothing and re-reads nothing: the name stays as it was', async () => {
      await useMachine.getState().command('G56');
      const refresh = vi.fn(async () => undefined);
      useMachine.setState({ refreshState: refresh as never });
      simulator().state = 'Alarm';
      expect(await useMachine.getState().command('G57')).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
      expect(useMachine.getState().parserState?.wcs).toBe('G56');
    });
  });
});
