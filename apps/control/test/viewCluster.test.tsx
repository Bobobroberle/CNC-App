// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ViewCluster, ZOOM_STEP } from '../src/components/ViewCluster';
import { t } from '../src/i18n';
import { provideViewControl, type ViewControl } from '../src/lib/viewControl';
import { useCam } from '../src/store/cam';
import { useSeries } from '../src/store/series';
import { useUi } from '../src/store/ui';

interface Spied extends ViewControl {
  zoomBy: Mock<(factor: number) => void>;
  fit: Mock<() => void>;
}
const control = (): Spied => ({ zoomBy: vi.fn(), fit: vi.fn() });

const hand = () => screen.getByRole('button', { name: t('stage.view.hand') });
const zoomIn = () => screen.getByRole('button', { name: t('stage.view.zoomIn') });
const zoomOut = () => screen.getByRole('button', { name: t('stage.view.zoomOut') });
const fit = () => screen.getByRole('button', { name: t('job.fit') });

describe('the fixed buttons of the table view', () => {
  let take: (() => void) | null = null;
  beforeEach(() => {
    take = null;
    useCam.getState().close();
    useSeries.setState({ open: false });
    useUi.setState({ follow: true });
  });
  afterEach(() => {
    take?.();
    cleanup();
    useCam.getState().close();
    useSeries.setState({ open: false });
  });

  it('are four icon buttons, each with a real name and a title, in one group', () => {
    take = provideViewControl(control());
    render(<ViewCluster />);
    const group = screen.getByRole('group', { name: t('stage.view.group') });
    expect(group.querySelectorAll('button')).toHaveLength(4);
    for (const [button, name] of [
      [hand(), t('stage.view.hand')],
      [zoomIn(), t('stage.view.zoomIn')],
      [zoomOut(), t('stage.view.zoomOut')],
      [fit(), t('job.fit')],
    ] as const) {
      expect(button.getAttribute('aria-label')).toBe(name);
      expect(button.getAttribute('title'), name).toBeTruthy();
      // an icon, no words: the name is for the eye on a long press and for assistive technology
      expect(button.textContent, name).toBe('');
      expect(button.querySelector('svg'), name).not.toBeNull();
    }
    // a gesture never starts from them, and the finder's anchor of "Einpassen" is on this one
    expect(group.hasAttribute('data-no-gesture')).toBe(true);
    expect(fit().getAttribute('data-find')).toBe('fit');
  });

  it('zoom about the middle by one step in, one step out', () => {
    const view = control();
    take = provideViewControl(view);
    render(<ViewCluster />);
    fireEvent.click(zoomIn());
    expect(view.zoomBy).toHaveBeenLastCalledWith(ZOOM_STEP);
    fireEvent.click(zoomOut());
    expect(view.zoomBy).toHaveBeenLastCalledWith(1 / ZOOM_STEP);
    expect(view.zoomBy).toHaveBeenCalledTimes(2);
    expect(ZOOM_STEP).toBe(1.5);
    expect(view.fit).not.toHaveBeenCalled();
  });

  it('fit the picture and end "Folgen", as the button of the stage head did', () => {
    const view = control();
    take = provideViewControl(view);
    render(<ViewCluster />);
    fireEvent.click(fit());
    expect(view.fit).toHaveBeenCalledTimes(1);
    expect(useUi.getState().follow).toBe(false);
    expect(view.zoomBy).not.toHaveBeenCalled();
  });

  it('switch the hand on and off: aria-pressed, the shape of the icon, the drawing workspace holds it', () => {
    take = provideViewControl(control());
    render(<ViewCluster />);
    expect(hand().getAttribute('aria-pressed')).toBe('false');
    expect(hand().hasAttribute('data-pressed')).toBe(false);
    fireEvent.click(hand());
    expect(useCam.getState().hand).toBe(true);
    expect(hand().getAttribute('aria-pressed')).toBe('true');
    expect(hand().hasAttribute('data-pressed')).toBe(true);
    // not by colour alone: the pressed icon is a filled one, the others stay outlines
    expect(hand().querySelector('svg')?.getAttribute('data-filled')).toBe('');
    for (const other of [zoomIn(), zoomOut(), fit()]) {
      expect(other.hasAttribute('aria-pressed')).toBe(false);
      expect(other.querySelector('svg')?.hasAttribute('data-filled')).toBe(false);
    }
    fireEvent.click(hand());
    expect(useCam.getState().hand).toBe(false);
    expect(hand().getAttribute('aria-pressed')).toBe('false');
    expect(hand().querySelector('svg')?.hasAttribute('data-filled')).toBe(false);
  });

  it('follow the state of the drawing: "Messen" takes the hand away, the hand ends "Messen"', () => {
    take = provideViewControl(control());
    render(<ViewCluster />);
    act(() => useCam.getState().setHand(true));
    expect(hand().getAttribute('aria-pressed')).toBe('true');
    act(() => useCam.getState().setMeasure(true));
    expect(hand().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(hand());
    expect(useCam.getState().hand).toBe(true);
    expect(useCam.getState().measure).toBe(false);
  });

  it('are closed with a reason without a table view, and open as soon as it is there (it registers after the mount)', () => {
    // nothing provided yet: the first render is what a mount before the table view's effect sees
    render(<ViewCluster />);
    for (const button of [zoomIn(), zoomOut(), fit()]) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
      expect(button.getAttribute('data-reason')).toBe(t('stage.view.noTable'));
    }
    // the hand is a switch of the drawing, it needs no view to be set
    expect((hand() as HTMLButtonElement).disabled).toBe(false);

    const view = control();
    act(() => {
      take = provideViewControl(view);
    });
    for (const button of [zoomIn(), zoomOut(), fit()]) {
      expect((button as HTMLButtonElement).disabled).toBe(false);
      expect(button.hasAttribute('data-reason')).toBe(false);
    }
    fireEvent.click(zoomIn());
    expect(view.zoomBy).toHaveBeenCalledTimes(1);

    // and closed again when the table view takes it back (another view on the stage)
    act(() => take?.());
    take = null;
    for (const button of [zoomIn(), zoomOut(), fit()]) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('a second table view that registers keeps the buttons on it, and the first one leaving takes nothing', () => {
    const first = control();
    const second = control();
    const takeFirst = provideViewControl(first);
    render(<ViewCluster />);
    let takeSecond = () => {};
    act(() => {
      takeSecond = provideViewControl(second);
    });
    fireEvent.click(zoomIn());
    expect(second.zoomBy).toHaveBeenCalledTimes(1);
    expect(first.zoomBy).not.toHaveBeenCalled();
    act(() => takeFirst());
    expect((zoomIn() as HTMLButtonElement).disabled).toBe(false);
    act(() => takeSecond());
    expect((zoomIn() as HTMLButtonElement).disabled).toBe(true);
  });

  it('leave the hand closed while the series flow is open (a finger moves the view there anyway)', () => {
    take = provideViewControl(control());
    useCam.getState().setHand(true);
    render(<ViewCluster />);
    expect(hand().getAttribute('aria-pressed')).toBe('true');
    act(() => useSeries.setState({ open: true }));
    expect((hand() as HTMLButtonElement).disabled).toBe(true);
    expect(hand().getAttribute('data-reason')).toBe(t('stage.view.handSeries'));
    // its state is not shown as on where it does nothing, and the zoom buttons work as ever
    expect(hand().getAttribute('aria-pressed')).toBe('false');
    expect((zoomIn() as HTMLButtonElement).disabled).toBe(false);
    act(() => useSeries.setState({ open: false }));
    expect((hand() as HTMLButtonElement).disabled).toBe(false);
    expect(hand().getAttribute('aria-pressed')).toBe('true');
  });
});
