// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZeroPanel } from '../src/components/ZeroTool';
import { setDictionary, t } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { useMachine } from '../src/store/machine';
import { useStageTools } from '../src/store/tools';
import { useUi } from '../src/store/ui';
import type { SheetLevel } from '../src/ui/sheet';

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
  useUi.setState({ sheet: {} });
  where();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setDictionary(de);
});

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

  it('still tells how far the zero would move and from where to where – the numbers of the TARGET, and it says so', () => {
    panel();
    // zero at 100/50, target at 300/200: +200 / +150, the zero's machine X from 100 to 300 and Y from 50 to 200
    expect(screen.getByTestId('zero-shift').textContent).toBe(
      t('stageTools.targetShift', { dx: '+200,0', dy: '+150,0' }),
    );
    expect(screen.getByTestId('zero-fromto').textContent).toBe(
      t('stageTools.targetFromTo', { x0: '100,0', y0: '50,0', x1: '300,0', y1: '200,0' }),
    );
    // the subject is the target: the words the card uses for what ITS hold writes are not these
    expect(screen.getByTestId('zero-shift').textContent).not.toBe(
      t('stageTools.zeroShift', { dx: '+200,0', dy: '+150,0' }),
    );
    expect(screen.getByTestId('zero-shift').textContent).toMatch(/^Ziel/);
    expect(screen.getByTestId('zero-fromto').textContent).toMatch(/^Ziel/);
  });

  it('the numbers are the target’s own, to a tenth of a millimetre – not rounded to the grid', () => {
    // zero at 100/50, target at 301.5/199.2: +201,5 / +149,2, the zero's machine X from 100 to 301,5
    panel([{ x: 301.5, y: 199.2 }]);
    expect(screen.getByTestId('zero-shift').textContent).toBe(
      t('stageTools.targetShift', { dx: '+201,5', dy: '+149,2' }),
    );
    expect(screen.getByTestId('zero-fromto').textContent).toBe(
      t('stageTools.targetFromTo', { x0: '100,0', y0: '50,0', x1: '301,5', y1: '199,2' }),
    );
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
  it('the button and the line name the same card with the same words – "Karte" and its title in quotes, in German and in English', () => {
    // one noun for one thing: the line says where to set it, the button leads there (the old button said "Ablauf")
    expect(t('stageTools.zeroToFlow')).toBe('Zur Karte „Nullpunkt setzen“');
    expect(t('stageTools.zeroInCard')).toBe('Setzen in der Karte „Nullpunkt setzen“.');
    expect(t('zeroFlow.title')).toBe('Nullpunkt setzen');
    setDictionary(en);
    expect(t('stageTools.zeroToFlow')).toBe('Go to the card "Set the zero"');
    expect(t('stageTools.zeroInCard')).toBe('Set it in the card "Set the zero".');
    expect(t('zeroFlow.title')).toBe('Set the zero');
  });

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
      zero: async () => ((asked += 1), true),
      command: async () => ((asked += 1), true),
    });
    where({ place: 'job' });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    expect(asked).toBe(0);
  });

  it('in the card (Einrichten, view Nullpunkt, the panel in sight) the line says where to set it – and which choice writes the target – and there is no button', () => {
    where({ place: 'setup' });
    // the card's default is the crosshair or the cutter: the line must not read as if the card wrote the tapped point
    useStageTools.setState({ zeroReference: null });
    panel();
    expect(screen.getByTestId('zero-in-card').textContent).toBe(t('stageTools.zeroInCardChoose'));
    expect(screen.getByTestId('zero-in-card').textContent).toContain(
      t('zeroFlow.references.target'),
    );
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
  });

  it('with "Ziel im Bild" already chosen the line only says where – there is nothing left to choose', () => {
    where({ place: 'setup' });
    useStageTools.setState({ zeroReference: 'target' });
    panel();
    expect(screen.getByTestId('zero-in-card').textContent).toBe(t('stageTools.zeroInCard'));
    expect(screen.getByTestId('zero-in-card').getAttribute('data-choose')).toBe('false');
  });

  it('the choose line names the card’s own word for the target, in German and in English', () => {
    expect(t('stageTools.zeroInCardChoose')).toBe(
      'Setzen in der Karte „Nullpunkt setzen“ – dort „Ziel im Bild“ wählen.',
    );
    expect(t('zeroFlow.references.target')).toBe('Ziel im Bild');
    setDictionary(en);
    expect(t('stageTools.zeroInCardChoose')).toBe(
      'Set it in the card "Set the zero" – choose "Target in the picture" there.',
    );
    expect(t('zeroFlow.references.target')).toBe('Target in the picture');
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

/** The layout the panel lies in: `sheet` is the bottom sheet of 600–1023 px and upright, else the panel stands beside the picture */
const layout = (sheet: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: sheet,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

describe('the hand-over line and the folded sheet (measured at 820 × 1180: the card is in the page and not on the screen)', () => {
  it('sheet layout, Einrichten → Nullpunkt, sheet folded to its handle: the card cannot be seen, so a button leads to it', () => {
    layout(true);
    where({ place: 'setup', sheet: { setup: 'peek' } });
    panel();
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
  });

  it('sheet layout with the sheet up (half or full – and the default, nothing stored): the line says where to set it', () => {
    layout(true);
    const rests: Record<string, SheetLevel>[] = [{ setup: 'half' }, { setup: 'full' }, {}];
    for (const sheet of rests) {
      where({ place: 'setup', sheet });
      const { unmount } = panel();
      expect(screen.getByTestId('zero-in-card')).toBeTruthy();
      expect(screen.queryByTestId('zero-to-flow')).toBeNull();
      unmount();
    }
  });

  it('beside the picture (no sheet) a rest stored from a narrow window means nothing: the card is on the screen', () => {
    layout(false);
    where({ place: 'setup', sheet: { setup: 'peek' } });
    panel();
    expect(screen.getByTestId('zero-in-card')).toBeTruthy();
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
  });

  it('only Einrichten’s own sheet counts: another place’s folded rest does not send the operator away', () => {
    layout(true);
    where({ place: 'setup', sheet: { job: 'peek', jog: 'peek', setup: 'half' } });
    panel();
    expect(screen.getByTestId('zero-in-card')).toBeTruthy();
  });

  it('follows the sheet: folding it swaps the line for the button, lifting it swaps it back', () => {
    layout(true);
    where({ place: 'setup' });
    panel();
    expect(screen.getByTestId('zero-in-card')).toBeTruthy();
    act(() => useUi.getState().setSheet('setup', 'peek'));
    expect(screen.getByTestId('zero-to-flow')).toBeTruthy();
    expect(screen.queryByTestId('zero-in-card')).toBeNull();
    act(() => useUi.getState().setSheet('setup', 'half'));
    expect(screen.getByTestId('zero-in-card')).toBeTruthy();
    expect(screen.queryByTestId('zero-to-flow')).toBeNull();
  });

  it('a tap on the button lifts the folded sheet – `go` to the view the operator is in changes nothing the shell would notice – and leaves target and reference as for any hand-over', () => {
    layout(true);
    where({ place: 'setup', sheet: { setup: 'peek' } });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    const ui = useUi.getState();
    expect(ui.sheet.setup).toBe('half');
    expect(ui.place).toBe('setup');
    expect(ui.views.setup).toBe('zero');
    expect(useStageTools.getState().zeroReference).toBe('target');
    expect(useStageTools.getState().points).toEqual([TARGET]);
    // … and the panel, the card now in sight, says where to set it
    expect(screen.getByTestId('zero-in-card')).toBeTruthy();
  });

  it('from another place the tap lifts a folded sheet of Einrichten too, and never lowers or moves one that is up', () => {
    layout(true);
    where({ place: 'job', sheet: { setup: 'peek' } });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    expect(useUi.getState().sheet.setup).toBe('half');
    cleanup();
    where({ place: 'job', sheet: { setup: 'full' } });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    expect(useUi.getState().sheet.setup).toBe('full');
    cleanup();
    where({ place: 'job', sheet: {} });
    panel();
    act(() => void fireEvent.click(screen.getByTestId('zero-to-flow')));
    expect(useUi.getState().sheet.setup).toBeUndefined();
  });
});
