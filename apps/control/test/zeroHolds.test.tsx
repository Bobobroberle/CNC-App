// @vitest-environment jsdom
import { flipFor, IDENTITY } from '@lowrider/cam';
import type { ProbeRoutine } from '@lowrider/workshop';
import { act, cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlipCard } from '../src/components/FlipCard';
import { ProbeWizard } from '../src/components/ProbeWizard';
import { ZeroCard } from '../src/components/ZeroCard';
import { ZeroHistoryCard } from '../src/components/SetZeroCard';
import { t } from '../src/i18n';
import type { FlipPlan } from '../src/lib/flip';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useRecent } from '../src/store/recent';
import { useUi } from '../src/store/ui';
import {
  holdFor,
  holdFull,
  installHoldClock,
  pressAndLift,
  restoreHoldClock,
  settle,
} from './holdHelper';

/**
 * Every tap that writes the zero is a hold (DESIGN.md §6.4 – Stage 4): the five "X = 0 … XYZ = 0" of the card "Nullpunkt" (Einrichten → Nullpunkt, under "Mehr Optionen"), the
 * probe cycle's "Nullpunkt übernehmen" (its "Verwerfen" writes nothing and stays a tap), the pins' "Teil sitzt auf den Stiften
 * und ist fest" of the flip flow (the camera method writes nothing there and stays a tap) and the history's "X/Y wiederherstellen".
 * A press that is let go too soon writes nothing – the helper's own negative control is in `setZeroCard.test`.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const holdNamed = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${escape(name)}`) });

const command = vi.fn(async (_line: string) => true);
const refreshState = vi.fn(async () => undefined);
const setZeroAt = vi.fn(async (_zero: Record<string, number>) => true);
const report = (wco = [0, 0, 0], state = 'Idle') =>
  ({ state, mpos: [10, 20, -3], wpos: [10, 20, -3], wco }) as never;

beforeEach(() => {
  installHoldClock();
  command.mockClear().mockImplementation(async () => true);
  refreshState.mockClear();
  setZeroAt.mockClear().mockImplementation(async () => true);
  useMachine.setState({
    connection: 'connected',
    status: report(),
    parserState: { wcs: 'G54' } as never,
    command,
    refreshState,
    setZeroAt,
  });
});
afterEach(() => {
  cleanup();
  restoreHoldClock();
});

describe('ZeroCard – "X = 0 … XYZ = 0" of Einrichten → Nullpunkt', () => {
  const ALL = ['X', 'Y', 'Z', 'XY', 'XYZ'] as const;

  it('are five holds, none a tap – each is a HoldButton with its words "X = 0 …"', () => {
    render(<ZeroCard />);
    const holds = document.querySelectorAll('button.hold');
    expect(holds.length).toBe(5);
    expect([...holds].map((b) => b.querySelector('.hold-label')?.textContent)).toEqual(
      ALL.map((a) => `${a} = 0`),
    );
    // and the card says what a hold does
    expect(screen.getByText(t('drive.zeroHint'))).toBeTruthy();
  });

  it.each(ALL)(
    '"%s = 0": a tap and a short press send nothing; the full hold sends G10 L20 for exactly those axes',
    async (axes) => {
      render(<ZeroCard />);
      const hold = holdNamed(`${axes} = 0`);
      await act(async () => void pressAndLift(hold));
      await act(async () => void holdFor(hold, 500));
      await settle();
      expect(command).not.toHaveBeenCalled();
      await act(async () => void holdFull(hold));
      await settle();
      expect(command).toHaveBeenCalledTimes(1);
      expect(command).toHaveBeenCalledWith(`G10 L20 P0 ${[...axes].map((a) => `${a}0`).join(' ')}`);
      expect(refreshState).toHaveBeenCalled();
      // the controller took it: the mark on the hold says "done"
      expect(hold.querySelector('[data-ack="ok"]')).not.toBeNull();
      expect(hold.querySelector('[data-ack="failed"]')).toBeNull();
    },
  );

  it('a G10 L20 the controller REFUSES ends in "not possible" on the hold – never "done" – and the state is not read again', async () => {
    command.mockImplementation(async () => false);
    render(<ZeroCard />);
    const hold = holdNamed('XY = 0');
    await act(async () => void holdFull(hold));
    await settle();
    expect(command).toHaveBeenCalledWith('G10 L20 P0 X0 Y0');
    expect(hold.querySelector('[data-ack="failed"]')).not.toBeNull();
    expect(hold.querySelector('[data-ack="ok"]')).toBeNull();
    expect(refreshState).not.toHaveBeenCalled();
  });

  it('are closed while the machine runs or is away – a full hold sends nothing', async () => {
    useMachine.setState({ status: report([0, 0, 0], 'Run') });
    render(<ZeroCard />);
    const hold = holdNamed('XY = 0') as HTMLButtonElement;
    expect(hold.disabled).toBe(true);
    await act(async () => void holdFull(hold));
    await settle();
    expect(command).not.toHaveBeenCalled();
  });
});

describe('ProbeWizard – taking the measured zero over', () => {
  /** The routine the cycle ran – what it measures is what it hands over */
  let ran: ProbeRoutine | null = null;

  /** Runs the cycle (the start is a hold of its own) so that its result stands there */
  async function cycle(kind: 'edge' | 'corner' = 'edge') {
    ran = null;
    useMachine.setState({
      runProbeRoutine: vi.fn(async (routine: ProbeRoutine) => {
        ran = routine;
        return { x: 40, y: 12, z: -3 };
      }) as never,
    });
    render(<ProbeWizard kind={kind} />);
    await act(async () => void holdFull(holdNamed(t('probeWizard.start'))));
    await settle();
    return screen.getByTestId('probe-result');
  }

  it('"Nullpunkt übernehmen" is a hold and "Verwerfen" stays a tap – side by side, not touching', async () => {
    const result = await cycle();
    const apply = within(result).getByRole('button', {
      name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
    });
    const discard = within(result).getByRole('button', { name: t('probeWizard.discard') });
    expect(apply.classList.contains('hold')).toBe(true);
    expect(discard.classList.contains('hold')).toBe(false);
    // the two stand in one row: the tap that discards is not next to the hold that writes without a gap
    expect(apply.closest('.flex')).toBe(discard.closest('.flex'));
    expect(apply.closest('.flex')!.className).toContain('gap-6');
  });

  it('a tap and a short press write nothing; the full hold writes the measured zero – exactly what the cycle measured', async () => {
    const result = await cycle();
    const apply = within(result).getByRole('button', {
      name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
    });
    await act(async () => void pressAndLift(apply));
    await act(async () => void holdFor(apply, 400));
    await settle();
    expect(setZeroAt).not.toHaveBeenCalled();
    expect(screen.queryByTestId('probe-outcome')).toBeNull();
    await act(async () => void holdFull(apply));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    const written = setZeroAt.mock.calls[0]![0];
    // an edge gives X alone, and it is what the routine's own `finish` makes of the contact – no second calculation in the card
    expect(Object.keys(written)).toEqual(['x']);
    expect(written).toStrictEqual(ran!.finish({ x: 40, y: 12, z: -3 }));
    // the outcome replaces the buttons – the hold is not offered twice
    expect(screen.getByTestId('probe-outcome').textContent).toBe(t('probeWizard.zeroApplied'));
    expect(
      screen.queryByRole('button', { name: new RegExp(`^${escape(t('probeWizard.apply'))}`) }),
    ).toBeNull();
  });

  it('"Verwerfen" writes nothing: one tap, the outcome says so, no hold anywhere has written', async () => {
    const result = await cycle();
    act(
      () =>
        void fireEvent.click(
          within(result).getByRole('button', { name: t('probeWizard.discard') }),
        ),
    );
    expect(screen.getByTestId('probe-outcome').textContent).toBe(t('probeWizard.discarded'));
    expect(setZeroAt).not.toHaveBeenCalled();
  });

  it('a write the machine refuses is not "applied": the buttons stay, so the operator can hold again', async () => {
    const result = await cycle();
    setZeroAt.mockImplementation(async () => false);
    const apply = within(result).getByRole('button', {
      name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
    });
    await act(async () => void holdFull(apply));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('probe-outcome')).toBeNull();
    expect(
      within(screen.getByTestId('probe-result')).getByRole('button', {
        name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
      }),
    ).toBeTruthy();
  });

  it('"Nullpunkt übernehmen" is closed while the machine does not stand still – a full hold writes nothing (the guard is the only protection: `command` and `setZeroAt` do not look at the state)', async () => {
    const result = await cycle();
    act(() => useMachine.setState({ status: report([0, 0, 0], 'Run') }));
    const apply = within(result).getByRole('button', {
      name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
    }) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    await act(async () => void holdFull(apply));
    await settle();
    expect(setZeroAt).not.toHaveBeenCalled();
    expect(screen.queryByTestId('probe-outcome')).toBeNull();
  });

  it('a write the machine refuses shows "not possible" on the hold – the mark is `data-ack="failed"`, never "ok"', async () => {
    const result = await cycle();
    setZeroAt.mockImplementation(async () => false);
    const apply = within(result).getByRole('button', {
      name: new RegExp(`^${escape(t('probeWizard.apply'))}`),
    });
    await act(async () => void holdFull(apply));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(apply.querySelector('[data-ack="failed"]')).not.toBeNull();
    expect(apply.querySelector('[data-ack="ok"]')).toBeNull();
  });

  it('the cycle itself writes no zero: starting it sends only the probe (the result is taken over later)', async () => {
    await cycle('corner');
    expect(setZeroAt).not.toHaveBeenCalled();
    expect(command).not.toHaveBeenCalled();
  });
});

describe('FlipCard – the pins confirm with the part on them', () => {
  const holes = { a: { x: -15, y: 40 }, b: { x: 215, y: 40 } };
  const plan = (method: 'pins' | 'camera'): FlipPlan => ({
    name: 'Schild',
    flip: flipFor('x', holes),
    holes,
    holeDiameter: 6,
    method,
    thickness: 18,
    front: { fileName: 'schild-vorne.nc', text: '' },
    back: { fileName: 'schild-hinten.nc', text: '' },
  });
  const turned = vi.fn(async () => true);

  beforeEach(() => {
    turned.mockClear().mockImplementation(async () => true);
    useJob.getState().unload();
    useUi.setState({ views: { ...useUi.getState().views, job: 'extras' } });
  });
  afterEach(() => useFlip.getState().setPlan(null));

  function turnStep(method: 'pins' | 'camera', wco = [500, 300, 0]) {
    useFlip.setState({
      plan: plan(method),
      phase: 'turn',
      cut: { zero: { x: 500, y: 300 }, pose: IDENTITY },
      turned,
    });
    useMachine.setState({ status: report(wco) });
    return render(<FlipCard />);
  }

  it('on pins "Teil sitzt auf den Stiften und ist fest" is a HOLD: a tap and a short press do not turn the flow', async () => {
    turnStep('pins');
    const hold = holdNamed(t('flip.turn.donePins'));
    expect(hold.classList.contains('hold')).toBe(true);
    await act(async () => void pressAndLift(hold));
    await act(async () => void holdFor(hold, 500));
    await settle();
    expect(turned).not.toHaveBeenCalled();
  });

  it('the full hold calls the write rule once and then leads the job to Vorbereiten for the back', async () => {
    turnStep('pins');
    await act(async () => void holdFull(holdNamed(t('flip.turn.donePins'))));
    await settle();
    expect(turned).toHaveBeenCalledTimes(1);
    expect(useUi.getState().views.job).toBe('prepare');
  });

  it('a write that is refused (a job under way, the machine away) does not lead anywhere', async () => {
    turned.mockImplementation(async () => false);
    turnStep('pins');
    await act(async () => void holdFull(holdNamed(t('flip.turn.donePins'))));
    await settle();
    expect(turned).toHaveBeenCalledTimes(1);
    expect(useUi.getState().views.job).toBe('extras');
  });

  it('is closed while the machine does not stand still', async () => {
    turnStep('pins');
    act(() => useMachine.setState({ status: report([0, 0, 0], 'Run') }));
    const hold = holdNamed(t('flip.turn.donePins')) as HTMLButtonElement;
    expect(hold.disabled).toBe(true);
    await act(async () => void holdFull(hold));
    await settle();
    expect(turned).not.toHaveBeenCalled();
  });

  it("says BEFORE the hold that it writes the front's zero back – only where the zero has moved since", () => {
    turnStep('pins', [500, 300, 0]);
    expect(screen.queryByTestId('flip-zero-back')).toBeNull();
    cleanup();
    turnStep('pins', [512, 300, 0]);
    const note = screen.getByTestId('flip-zero-back');
    expect(note.textContent).toBe(t('flip.turn.zeroBack', { x: '500.00', y: '300.00' }));
    // under the hold, not above it
    const hold = holdNamed(t('flip.turn.donePins'));
    expect(hold.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('with the camera nothing is written here, so the button stays a plain tap that turns the flow at once', async () => {
    turnStep('camera');
    const button = screen.getByRole('button', { name: t('flip.turn.done') });
    expect(button.classList.contains('hold')).toBe(false);
    expect(screen.queryByTestId('flip-zero-back')).toBeNull();
    act(() => void fireEvent.click(button));
    expect(turned).toHaveBeenCalledTimes(1);
  });
});

describe('the history – the zero of an earlier cut comes back with a hold', () => {
  it('"X/Y wiederherstellen" is a hold that writes X and Y of that entry and nothing else', async () => {
    useJob.setState({ fileName: 'schild.nc' } as never);
    useRecent.setState({
      jobs: [
        {
          name: 'schild.nc',
          zeros: [{ wcs: 'G54', x: 400, y: 250, z: -3, at: 1_700_000_000_000 }],
        },
      ] as never,
    });
    render(<ZeroHistoryCard />);
    const hold = holdNamed(t('zeroFlow.restore'));
    expect(hold.classList.contains('hold')).toBe(true);
    await act(async () => void pressAndLift(hold));
    expect(setZeroAt).not.toHaveBeenCalled();
    await act(async () => void holdFull(hold));
    await settle();
    expect(setZeroAt).toHaveBeenCalledWith({ x: 400, y: 250 });
    useJob.getState().unload();
  });
});
