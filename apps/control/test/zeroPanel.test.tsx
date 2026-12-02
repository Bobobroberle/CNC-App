// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ZeroPanel } from '../src/components/ZeroTool';
import { t } from '../src/i18n';
import { useMachine } from '../src/store/machine';
import { useStageTools } from '../src/store/tools';
import { useUi } from '../src/store/ui';

/**
 * The panel of the zero tool over the picture places the target and writes NOTHING (Stage 4): it has no hold, and where the
 * card "Nullpunkt setzen" is not the thing on the screen a button leads there. The card's own side – what its one hold writes –
 * is `setZeroCard.test`, the regression that exactly one zero-writing hold stands in the page is there too.
 */

// jsdom has no canvas (the loupe paints into one)
HTMLCanvasElement.prototype.getContext = (() => null) as never;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const TARGET = { x: 300, y: 200 };

const where = (patch: Partial<ReturnType<typeof useUi.getState>> = {}) =>
  useUi.setState({
    place: 'job',
    jogOpen: false,
    panelHidden: false,
    views: { ...useUi.getState().views, setup: 'zero' },
    ...patch,
  });

function panel(points = [TARGET]) {
  useStageTools.setState({ active: 'zero', zeroStep: 'corner', points });
  return render(
    <div data-testid="tool-panel">
      <ZeroPanel points={points} />
    </div>,
  );
}

beforeEach(() => {
  useStageTools.setState({
    active: 'zero',
    points: [],
    zeroStep: 'corner',
    zeroReference: null,
    tappedLow: false,
  });
  useMachine.setState({ status: { state: 'Idle', mpos: [0, 0, 0], wco: [100, 50, 0] } as never });
  where();
});
afterEach(cleanup);

describe('the zero tool places the target and writes nothing', () => {
  it('has no hold anywhere in its panel – with a target, with none, on the edge step', () => {
    const { unmount } = panel();
    expect(screen.getByTestId('tool-panel').querySelectorAll('button.hold').length).toBe(0);
    unmount();
    panel([]);
    expect(screen.getByTestId('tool-panel').querySelectorAll('button.hold').length).toBe(0);
    cleanup();
    useStageTools.setState({ zeroStep: 'edge' });
    render(
      <div data-testid="tool-panel">
        <ZeroPanel points={[TARGET, { x: 310, y: 200 }]} />
      </div>,
    );
    expect(screen.getByTestId('tool-panel').querySelectorAll('button.hold').length).toBe(0);
  });

  it('no target yet: the hint, the two steps, no hand-over', () => {
    panel([]);
    expect(screen.getByText(t('stageTools.hints.zero'))).toBeTruthy();
    expect(screen.getByRole('group', { name: t('stageTools.zeroSteps.label') })).toBeTruthy();
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
  });

  it('still tells how far the zero would move and from where to where – the numbers of the target', () => {
    panel();
    // zero at 100/50, target at 300/200: +200 / +150
    const shift = screen.getByTestId('zero-shift').textContent!;
    expect(shift).toContain('+200');
    expect(shift).toContain('+150');
  });

  it('the edge step has no hand-over: it is no zero write, it turns the program', () => {
    useStageTools.setState({ zeroStep: 'edge' });
    render(<ZeroPanel points={[TARGET, { x: 310, y: 200 }]} />);
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
    expect(screen.getByTestId('edge-angle')).toBeTruthy();
  });
});

describe('the hand-over line, by where the operator is', () => {
  it('in the Job (any place but the card) a button leads to the card – it is no hold and is named for the flow', () => {
    where({ place: 'job' });
    panel();
    const button = screen.getByTestId('zero-to-flow') as HTMLButtonElement;
    expect(button.textContent).toBe(t('stageTools.zeroToFlow'));
    expect(button.classList.contains('hold')).toBe(false);
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
  });

  it('a tap on it goes to Einrichten → Nullpunkt, offers "Ziel im Bild" first and leaves the target exactly as it is', () => {
    where({ place: 'run' });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    const ui = useUi.getState();
    expect(ui.place).toBe('setup');
    expect(ui.views.setup).toBe('zero');
    const tools = useStageTools.getState();
    expect(tools.zeroReference).toBe('target');
    expect(tools.points).toEqual([TARGET]);
    expect(tools.active).toBe('zero');
    expect(tools.zeroStep).toBe('corner');
  });

  it('it writes nothing: the machine is not asked for anything', () => {
    let asked = 0;
    useMachine.setState({
      setZeroAt: async () => void (asked += 1) as never,
      zero: async () => void (asked += 1),
      command: async () => ((asked += 1), true),
    });
    where({ place: 'job' });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    expect(asked).toBe(0);
  });

  it('in the card (Einrichten, view Nullpunkt, the panel in sight) the line says where to set it and there is no button', () => {
    where({ place: 'setup' });
    panel();
    expect(screen.getByTestId('zero-in-card').textContent).toBe(t('stageTools.zeroInCard'));
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
  });

  it('where the card is NOT what the operator sees – the jog panel over it, "Großbild", another view of Einrichten – the button is back', () => {
    where({ place: 'setup', jogOpen: true });
    const first = panel();
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    first.unmount();
    where({ place: 'setup', panelHidden: true });
    const second = panel();
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    second.unmount();
    where({ place: 'setup', views: { ...useUi.getState().views, setup: 'probe' } });
    panel();
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
  });

  it('follows the screen: the same panel swaps the line for the button when the operator leaves the card', () => {
    where({ place: 'setup' });
    panel();
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
    act(() => where({ place: 'setup', jogOpen: true }));
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
  });
});
