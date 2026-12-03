// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetZeroCard } from '../src/components/SetZeroCard';
import { ZeroPanel } from '../src/components/ZeroTool';
import { t } from '../src/i18n';
import { formatCoordinate } from '../src/lib/format';
import { useCamera } from '../src/store/camera';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useRecent } from '../src/store/recent';
import { useStageTools } from '../src/store/tools';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import {
  holdFor,
  holdFull,
  installHoldClock,
  pressAndLift,
  restoreHoldClock,
  settle,
  step,
} from './holdHelper';

/**
 * The card "Nullpunkt setzen" is the ONE writer of the zero: WHAT its docked hold writes is read from the commands the machine
 * store is asked for (`setZeroAt`, stubbed – the G10 line itself is `zeroWrites.test`'s), for each of the three references
 * (Fadenkreuz, Fräser, Ziel im Bild). The finding of Stage 4 – after "Ziel antippen" two holds on the screen wrote two different
 * points – is the last describe: ONE writing hold in the page, whatever is tapped – and the panel of the tool and the card name
 * their own subjects (the target; what the hold writes), so no two sentences about one zero disagree.
 */

// jsdom has neither a ResizeObserver (the segmented control watches its items) nor a canvas (the loupe of the zero tool)
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
HTMLCanvasElement.prototype.getContext = (() => null) as never;

const DEFAULT_CAMERA = useWorkshop.getState().settings.camera;
const TARGET = { x: 300, y: 200 };
/** Cutter at X 120 Y 80 (machine), zero at 100/50: the crosshair 5 mm right and 3 mm behind the spindle's axis */
const MPOS = [120, 80, -5];
const WCO = [100, 50, 0];
const OFFSET = { offsetX: 5, offsetY: -3 };

const setZeroAt = vi.fn(async (_zero: { x?: number; y?: number; z?: number }) => true);
const moveTo = vi.fn(async (_to: { x: number; y: number }, _lift?: boolean) => true);
const jog = vi.fn();
const rememberZero = vi.fn();

const status = (state = 'Idle') => ({ state, mpos: MPOS, wpos: [20, 30, -5], wco: WCO }) as never;

function machine(patch: Record<string, unknown> = {}) {
  useMachine.setState({
    connection: 'connected',
    homed: false,
    status: status(),
    parserState: { wcs: 'G54' } as never,
    setZeroAt,
    moveTo,
    jog,
    ...patch,
  });
}

/** A calibrated camera that is running: the card then offers the crosshair too */
function withCamera() {
  const camera = useWorkshop.getState().settings.camera;
  useWorkshop.getState().setSettings({
    camera: { ...camera, ...OFFSET, scaleCalibrated: true, focusHeight: 0 },
  });
  useCamera.setState({ source: 'sim' });
}

/** The zero tool with its target on the picture */
function targetTapped(point = TARGET) {
  useStageTools.setState({ active: 'zero', zeroStep: 'corner', points: [point] });
}

/** The sentence the `Reason` around a closed control says on a tap (it is in the page all the time) */
const reasonOf = (control: HTMLElement) =>
  within(control.closest('[data-slot="reason"]') as HTMLElement).getByRole('tooltip').textContent;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const holdNamed = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${escape(name)}`) });
const setHold = (reference: 'camera' | 'tool' | 'target') =>
  holdNamed(t(`zeroFlow.set.${reference}`));
/** The drive exists for the cutter and the crosshair only – with the zero on the target there is no drive hold at all */
const driveHold = (reference: 'camera' | 'tool') => holdNamed(t(`zeroFlow.drive.${reference}`));
const choose = (reference: 'camera' | 'tool' | 'target') =>
  act(
    () =>
      void fireEvent.click(
        screen.getByRole('button', { name: t(`zeroFlow.references.${reference}`) }),
      ),
  );
const referencesOffered = () =>
  within(screen.getByRole('group', { name: t('zeroFlow.reference') }))
    .getAllByRole('button')
    .map((b) => b.textContent);

beforeEach(() => {
  installHoldClock();
  setZeroAt.mockClear().mockImplementation(async () => true);
  moveTo.mockClear().mockImplementation(async () => true);
  jog.mockClear();
  rememberZero.mockClear();
  useRecent.setState({ rememberZero });
  useStageTools.setState({
    active: 'goto',
    points: [],
    tappedLow: false,
    zeroStep: 'corner',
    zeroReference: null,
  });
  useCamera.setState({ source: null });
  useWorkshop.getState().setSettings({ camera: DEFAULT_CAMERA });
  useJob.getState().unload();
  machine();
});
afterEach(() => {
  cleanup();
  restoreHoldClock();
});

describe('the hold that writes: the cutter', () => {
  it('without a camera the card offers the cutter only and the hold writes where it stands – X and Y, nothing else', async () => {
    render(<SetZeroCard />);
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    await act(async () => void holdFull(setHold('tool')));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 120, y: 80 });
  });

  it('says where the zero will go BEFORE it is held, and how far it moves', () => {
    render(<SetZeroCard />);
    expect(screen.getByTestId('zero-at').textContent).toBe(
      t('zeroFlow.at.tool', { x: formatCoordinate(20, 2), y: formatCoordinate(30, 2) }),
    );
    // zero at 100/50 now, the cutter at 120/80: the zero moves by +20 / +30 and goes from (100, 50) to (120, 80)
    expect(screen.getByTestId('zero-preview-shift').textContent).toContain('+20');
    expect(screen.getByTestId('zero-preview-shift').textContent).toContain('+30');
    expect(screen.getByTestId('zero-preview-fromto').textContent).toContain('120');
  });

  it('a tap, and a hold that is let go too early, write nothing – the negative control of the helper', async () => {
    render(<SetZeroCard />);
    await act(async () => void pressAndLift(setHold('tool')));
    await act(async () => void holdFor(setHold('tool'), 400));
    await act(async () => void holdFor(setHold('tool'), 700));
    await settle();
    expect(setZeroAt).not.toHaveBeenCalled();
    // and the same helper does hold it for the full time
    await act(async () => void holdFor(setHold('tool'), 800));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
  });

  it('is closed while the machine is not at rest or not connected, with the reason, and a full hold writes nothing', async () => {
    machine({ status: status('Run') });
    render(<SetZeroCard />);
    const hold = setHold('tool');
    expect((hold as HTMLButtonElement).disabled).toBe(true);
    // the card's own reason (the wrapper that says it on a tap), not the machine's general one
    expect(reasonOf(hold)).toBe(t('ready.busy'));
    await act(async () => void holdFull(hold));
    expect(setZeroAt).not.toHaveBeenCalled();
    cleanup();
    machine({ connection: 'disconnected', status: null });
    render(<SetZeroCard />);
    expect(reasonOf(setHold('tool'))).toBe(t('ready.offline'));
  });

  it('a write that is refused says nothing is set: no "done", no step to the edge, no history entry', async () => {
    setZeroAt.mockImplementation(async () => false);
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    await act(async () => void holdFull(setHold('target')));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('zero-set-done')).toBeNull();
    expect(rememberZero).not.toHaveBeenCalled();
    expect(useStageTools.getState().zeroStep).toBe('corner');
  });
});

describe('the hold that writes: the crosshair', () => {
  it("with a calibrated camera the crosshair is the card's own choice and the hold writes where it lies – the cutter plus the camera's offset", async () => {
    withCamera();
    render(<SetZeroCard />);
    expect(referencesOffered()).toEqual([
      t('zeroFlow.references.camera'),
      t('zeroFlow.references.tool'),
    ]);
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('camera');
    await act(async () => void holdFull(setHold('camera')));
    await settle();
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 125, y: 77 });
    // the history entry gets the very point the write had, the crosshair's, not the cutter's
    expect(rememberZero.mock.calls).toEqual([[{ x: 125, y: 77 }]]);
  });

  it("choosing the cutter writes the cutter's place, and the label of the hold follows the choice", async () => {
    withCamera();
    render(<SetZeroCard />);
    choose('tool');
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    await act(async () => void holdFull(setHold('tool')));
    await settle();
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 120, y: 80 });
    // the old label is gone: one hold writes, and it says what it writes
    expect(
      screen.queryByRole('button', { name: new RegExp(`^${escape(t('zeroFlow.set.camera'))}`) }),
    ).toBeNull();
  });

  it('without the calibration the crosshair is not offered, even with a picture', () => {
    useCamera.setState({ source: 'sim' });
    render(<SetZeroCard />);
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
  });
});

describe('the hold that writes: the target in the picture', () => {
  it('"Ziel im Bild" is offered once a target is tapped – and not before, not for another tool, not on the edge step', () => {
    render(<SetZeroCard />);
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    act(() => useStageTools.setState({ active: 'goto', points: [TARGET] }));
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    act(() =>
      useStageTools.setState({ active: 'zero', zeroStep: 'edge', points: [TARGET, TARGET] }),
    );
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    act(() => useStageTools.setState({ active: 'zero', zeroStep: 'corner', points: [TARGET] }));
    expect(referencesOffered()).toEqual([
      t('zeroFlow.references.tool'),
      t('zeroFlow.references.target'),
    ]);
  });

  it('the one hold writes the TARGET, with no drive: setZeroAt gets exactly the tapped point and nothing moves', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('target');
    await act(async () => void holdFull(setHold('target')));
    await settle();
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual(TARGET);
    expect(moveTo).not.toHaveBeenCalled();
    expect(jog).not.toHaveBeenCalled();
  });

  it('the zero is taken from the target as it was MOVED: the loupe and the numbers refine the point the hold writes', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    act(() => useStageTools.getState().movePoint(0, { x: 301.5, y: 199.2 }));
    expect(screen.getByTestId('zero-at').textContent).toBe(
      t('zeroFlow.at.target', { x: formatCoordinate(201.5, 2), y: formatCoordinate(149.2, 2) }),
    );
    await act(async () => void holdFull(setHold('target')));
    await settle();
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 301.5, y: 199.2 });
  });

  it('after the write the zero tool goes on to the edge step, the history is told and the card says so', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    await act(async () => void holdFull(setHold('target')));
    await settle();
    // … and for the target: the tapped point, not the cutter's place the status report still has
    expect(rememberZero.mock.calls).toEqual([[{ x: 300, y: 200 }]]);
    expect(useStageTools.getState().zeroStep).toBe('edge');
    expect(useStageTools.getState().points).toEqual([]);
    expect(screen.getByTestId('zero-set-done').textContent).toBe(
      `${t('zeroFlow.done')} ${t('zeroFlow.doneEdge')}`,
    );
    // the target is gone, so the card falls back to its own default and the hold writes where the cutter stands
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
  });

  it('a write on the cutter does not touch the tool: no edge step, the plain "done" line', async () => {
    useStageTools.setState({ active: 'zero', zeroStep: 'corner', points: [] });
    render(<SetZeroCard />);
    await act(async () => void holdFull(setHold('tool')));
    await settle();
    // the history entry is told what was written (the status report that carries it comes later): the cutter's place
    expect(rememberZero.mock.calls).toEqual([[{ x: 120, y: 80 }]]);
    expect(useStageTools.getState().zeroStep).toBe('corner');
    expect(screen.getByTestId('zero-set-done').textContent).toBe(t('zeroFlow.done'));
  });

  it('any write of the card with the zero tool on its corner step – the cutter chosen, a target standing – goes on to the edge (the spec: after ANY successful write)', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('tool');
    await act(async () => void holdFull(setHold('tool')));
    await settle();
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 120, y: 80 });
    expect(useStageTools.getState().zeroStep).toBe('edge');
    expect(useStageTools.getState().points).toEqual([]);
    expect(screen.getByTestId('zero-set-done').textContent).toContain(t('zeroFlow.doneEdge'));
  });

  it('the hand-over of the picture preselects the target; without a target the card falls back to its own default', () => {
    act(() => useStageTools.getState().setZeroReference('target'));
    render(<SetZeroCard />);
    // preselected, but there is no target: the cutter
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    expect(screen.queryByRole('group', { name: t('zeroFlow.reference') })).toBeNull();
    // the target comes (the operator taps the picture): the preselection is the card's choice
    act(() => useStageTools.setState({ active: 'zero', zeroStep: 'corner', points: [TARGET] }));
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('target');
  });

  it('with the zero on the target there is no drive hold at all: the sentence is the only content of step 2, and the lift box and the jog pad are gone too', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    // not a closed hold above the real one: nothing is named "Hinfahren …", nothing is named for a drive
    expect(screen.queryByRole('button', { name: /^Hinfahren/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /hinfahren/i })).toBeNull();
    expect(screen.getByTestId('zero-drive-skipped').textContent).toBe(t('zeroFlow.driveSkipped'));
    expect(screen.queryByRole('checkbox', { name: t('goto.liftNeedsHoming') })).toBeNull();
    expect(screen.queryByRole('button', { name: 'X+' })).toBeNull();
    expect(screen.getByTestId('zero-fine-target').textContent).toBe(t('zeroFlow.fineTarget'));
    // the card holds ONE hold in all: the docked one that writes
    const holds = [...screen.getByTestId('zero-flow').querySelectorAll<HTMLElement>('button.hold')];
    expect(holds.map((b) => b.querySelector('.hold-label')?.textContent)).toEqual([
      t('zeroFlow.set.target'),
    ]);
    expect(holds[0]!.closest('.dock')).not.toBeNull();
    await act(async () => void holdFull(holds[0]!));
    await settle();
    expect(moveTo).not.toHaveBeenCalled();
    expect(jog).not.toHaveBeenCalled();
  });

  it('with the cutter or the crosshair the drive is a hold to the target and the fine steps are there; the camera drives its crosshair, not its axis', async () => {
    withCamera();
    targetTapped();
    render(<SetZeroCard />);
    expect(screen.queryByTestId('zero-drive-skipped')).toBeNull();
    expect(screen.queryByTestId('zero-fine-target')).toBeNull();
    expect(screen.getByRole('button', { name: 'X+' })).toBeTruthy();
    // crosshair: the axis goes to the target less the camera's offset
    await act(async () => void holdFull(driveHold('camera')));
    await settle();
    expect(moveTo).toHaveBeenCalledTimes(1);
    expect(moveTo.mock.calls[0]![0]).toStrictEqual({ x: TARGET.x - 5, y: TARGET.y + 3 });
    expect(setZeroAt).not.toHaveBeenCalled();
  });
});

describe('ONE zero-writing hold on the screen after a target is tapped (the finding as a regression test)', () => {
  /** The card and the tool's own panel, as the Einrichten screen shows them side by side */
  function screenWithBoth() {
    return render(
      <>
        <div data-testid="tool-panel">
          <ZeroPanel points={useStageTools.getState().points} />
        </div>
        <SetZeroCard />
      </>,
    );
  }

  it("the tool's panel has no hold at all; the card has the drive and ONE docked hold for the write", () => {
    targetTapped();
    screenWithBoth();
    const holds = (root: HTMLElement) => root.querySelectorAll('button.hold');
    expect(holds(screen.getByTestId('tool-panel')).length).toBe(0);
    const card = screen.getByTestId('zero-flow');
    const names = [...holds(card)].map((b) => b.textContent ?? '');
    expect(names.length).toBe(2);
    const writing = names.filter((n) =>
      (['camera', 'tool', 'target'] as const).some((r) => n.startsWith(t(`zeroFlow.set.${r}`))),
    );
    expect(writing.length).toBe(1);
    // and the writer is in the dock
    expect(card.querySelector('.dock')?.querySelectorAll('button.hold').length).toBe(1);
  });

  it('holding EVERY hold of the page – on the target – writes the zero exactly once, and onto the target', async () => {
    targetTapped();
    screenWithBoth();
    choose('target');
    for (const hold of [...document.querySelectorAll<HTMLElement>('button.hold')]) {
      await act(async () => void holdFull(hold));
      await settle();
    }
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual(TARGET);
    expect(moveTo).not.toHaveBeenCalled();
  });

  it('the same with the cutter: every hold held writes once, at the cutter – not at the tapped point the tool shows', async () => {
    targetTapped();
    screenWithBoth();
    choose('tool');
    for (const hold of [...document.querySelectorAll<HTMLElement>('button.hold')]) {
      await act(async () => void holdFull(hold));
      await settle();
    }
    expect(setZeroAt).toHaveBeenCalledTimes(1);
    expect(setZeroAt.mock.calls[0]![0]).toStrictEqual({ x: 120, y: 80 });
  });

  /** The two numbers of a line "… X +200,0 · Y +150,0 mm …" */
  const numbersIn = (text: string) => [
    /X ([+−\d,]+)/.exec(text)![1],
    /Y ([+−\d,]+)/.exec(text)![1],
  ];

  it('with the target chosen the panel and the card show the same numbers for it – the panel says whose they are', () => {
    targetTapped();
    screenWithBoth();
    choose('target');
    const tool = within(screen.getByTestId('tool-panel')).getByTestId('zero-shift').textContent!;
    const card = screen.getByTestId('zero-preview-shift').textContent!;
    // zero at 100/50, target at 300/200: +200 / +150 – in the panel and in the card
    expect(numbersIn(tool)).toEqual(['+200,0', '+150,0']);
    expect(numbersIn(card)).toEqual(['+200,0', '+150,0']);
    // the words differ: the panel speaks for the target, the card for what its hold writes
    expect(tool).toBe(t('stageTools.targetShift', { dx: '+200,0', dy: '+150,0' }));
    expect(card).toBe(t('stageTools.zeroShift', { dx: '+200,0', dy: '+150,0' }));
  });

  it('with NO choice made (the default: the cutter) the panel speaks for the target and the card for the cutter – two subjects, two sets of numbers, never one sentence that says two things', () => {
    targetTapped();
    screenWithBoth();
    const panel = within(screen.getByTestId('tool-panel'));
    // the card's own default, the hold's word and the preview say it writes where the cutter stands
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    expect(useStageTools.getState().zeroReference).toBeNull();
    // the panel: the TAPPED target, 300/200, from the zero at 100/50 – and a subject, the target
    expect(panel.getByTestId('zero-shift').textContent).toBe(
      t('stageTools.targetShift', { dx: '+200,0', dy: '+150,0' }),
    );
    expect(panel.getByTestId('zero-fromto').textContent).toBe(
      t('stageTools.targetFromTo', { x0: '100,0', y0: '50,0', x1: '300,0', y1: '200,0' }),
    );
    // the card: the cutter at 120/80, +20 / +30 from the same zero
    expect(screen.getByTestId('zero-preview-shift').textContent).toBe(
      t('stageTools.zeroShift', { dx: '+20,0', dy: '+30,0' }),
    );
    expect(screen.getByTestId('zero-preview-fromto').textContent).toBe(
      t('stageTools.zeroFromTo', { x0: '100,0', y0: '50,0', x1: '120,0', y1: '80,0' }),
    );
    // so the two sentences are never the same one with other numbers: the panel's names the target
    expect(panel.getByTestId('zero-shift').textContent).not.toBe(
      screen.getByTestId('zero-preview-shift').textContent,
    );
    expect(panel.getByTestId('zero-shift').textContent!.startsWith('Ziel')).toBe(true);
    expect(panel.getByTestId('zero-fromto').textContent!.startsWith('Ziel')).toBe(true);
    expect(screen.getByTestId('zero-preview-shift').textContent!.startsWith('Ziel')).toBe(false);
  });

  it('with the target chosen the page holds ONE hold in all – the drive is gone, not closed', () => {
    targetTapped();
    screenWithBoth();
    choose('target');
    expect(document.querySelectorAll('button.hold').length).toBe(1);
    expect(
      [...document.querySelectorAll('button.hold')].map(
        (b) => b.querySelector('.hold-label')?.textContent,
      ),
    ).toEqual([t('zeroFlow.set.target')]);
  });
});

describe('the choice of the reference', () => {
  it('is named on the screen: a visible caption directly above the group, which is its accessible name – the words once, not as an aria-label as well', () => {
    targetTapped();
    render(<SetZeroCard />);
    const group = screen.getByRole('group', { name: t('zeroFlow.reference') });
    const caption = group.previousElementSibling as HTMLElement;
    expect(caption.tagName).toBe('P');
    expect(caption.textContent).toBe(t('zeroFlow.reference'));
    expect(caption.hasAttribute('aria-hidden')).toBe(false);
    expect(caption.className).toContain('text-muted-foreground');
    expect(caption.id).not.toBe('');
    expect(group.getAttribute('aria-labelledby')).toBe(caption.id);
    expect(group.hasAttribute('aria-label')).toBe(false);
    expect(screen.getAllByText(t('zeroFlow.reference')).length).toBe(1);
  });

  it('has no caption where there is nothing to choose between', () => {
    render(<SetZeroCard />);
    expect(screen.queryByText(t('zeroFlow.reference'))).toBeNull();
  });
});

describe('a hold that is under way never comes true with another meaning (`key={reference}` of the docked hold)', () => {
  /**
   * What matters here is a change that is NOT a pointer: a second finger, a click elsewhere or a blur already ends a hold
   * (`HoldButton`), so the reference can only flip under a running hold when the store takes the target or the picture away.
   * The hold is pressed and never let go (`holdFor` lifts, and a lift cancels – a test built on it passes without the key).
   */
  const press = (hold: HTMLElement) =>
    act(() => void fireEvent.pointerDown(hold, { pointerId: 1, pointerType: 'touch' }));

  it('the target is taken away while "Nullpunkt aufs Ziel setzen" is held: the reference falls back to the cutter and the hold that was running writes NOTHING', async () => {
    targetTapped();
    render(<SetZeroCard />);
    choose('target');
    press(setHold('target'));
    step(400);
    act(() => useStageTools.getState().clear());
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    step(500);
    step(500);
    await settle();
    expect(setZeroAt).not.toHaveBeenCalled();
    // a fresh full hold writes the new meaning, at the cutter
    await act(async () => void holdFull(setHold('tool')));
    await settle();
    expect(setZeroAt.mock.calls).toEqual([[{ x: 120, y: 80 }]]);
  });

  it('the camera is switched off while "Nullpunkt hier setzen (Fadenkreuz)" is held: the crosshair becomes the cutter and the hold that was running writes NOTHING', async () => {
    withCamera();
    render(<SetZeroCard />);
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('camera');
    press(setHold('camera'));
    step(400);
    act(() => useCamera.setState({ source: null }));
    expect(screen.getByTestId('zero-preview').getAttribute('data-reference')).toBe('tool');
    step(500);
    step(500);
    await settle();
    expect(setZeroAt).not.toHaveBeenCalled();
  });
});

describe('what the card keeps', () => {
  it('names its parts for the search and the specs', () => {
    render(<SetZeroCard />);
    const card = screen.getByTestId('zero-flow');
    expect(card.getAttribute('data-find')).toBe('setup-zero');
    expect(card.querySelector('[data-find="crosshair"]')).not.toBeNull();
    expect(screen.getByTestId('zero-now').getAttribute('data-set')).toBe('true');
  });

  it('the place of the card is Einrichten – the hand-over line of the picture needs no store of the card', () => {
    act(() => useUi.getState().go('setup', 'zero'));
    expect(useUi.getState().place).toBe('setup');
  });
});
