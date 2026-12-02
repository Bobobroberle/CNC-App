// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewCluster } from '../src/components/ViewCluster';
import { t } from '../src/i18n';
import { LONG_PRESS_MS } from '../src/lib/longPress';
import { provideViewControl } from '../src/lib/viewControl';
import { useCam } from '../src/store/cam';
import { useUi } from '../src/store/ui';
import { cleanupCam, renderCam, resetCam } from './camHarness';
import { cam, items } from './camToolsFixtures';

/**
 * A long press names EVERY symbol button of the drawing workspace – not only the tool column, the hint line's two buttons and
 * the grids of the properties window (the review found the top bar's buttons, the strip's symbol form, the view's four buttons
 * and the windows' close buttons with a `title` only, which a finger never sees): one button of each group is pressed for
 * `LONG_PRESS_MS` with a real pointer sequence, and the name appears beside it – and the tap that follows the lift triggers
 * nothing. A tap that is short still does what the button does.
 */

function pointer(type: string, x: number, y: number) {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
    button: 0,
  });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  Object.defineProperty(e, 'pointerType', { value: 'touch' });
  return e;
}
const fire = (target: Element | Window, type: string) =>
  act(() => void target.dispatchEvent(pointer(type, 60, 60)));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const bubble = () => screen.queryByTestId('name-hint');

/** Presses `button` for the long press, shows what the bubble says, lifts and clicks: returns the name that was shown */
function longPress(button: HTMLElement): string | undefined {
  fire(button, 'pointerdown');
  wait(LONG_PRESS_MS - 50);
  expect(bubble(), 'not before the time').toBeNull();
  wait(100);
  const shown = bubble()?.textContent ?? undefined;
  fire(window, 'pointerup');
  fireEvent.click(button, { detail: 1 });
  wait(2000);
  expect(bubble(), 'and gone after a while').toBeNull();
  return shown;
}

beforeEach(() => {
  vi.useFakeTimers();
  resetCam();
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([rectangle(100, 0, 40, 30)]);
});
afterEach(() => {
  cleanup();
  cleanupCam();
  vi.useRealTimers();
});

describe('the top bar', () => {
  it('names the way back, "…", undo and redo on a long press – and the lift triggers none of them', () => {
    renderCam(null);
    const place = useUi.getState().place;
    cam().undo(); // so that redo has something to do, and is not a closed button
    const before = items().length;
    for (const [id, name] of [
      ['cam-back', t('cam.back')],
      ['cam-top-props', t('camChrome.bar.more')],
    ] as const) {
      expect(longPress(screen.getByTestId(id)), id).toBe(name);
    }
    expect(useUi.getState().place, 'the way back was not taken').toBe(place);
    expect(useUi.getState().camDrawer, '"…" opened nothing').toBeNull();
    const redo = screen.getByRole('button', { name: t('cam.redo') });
    expect(longPress(redo)).toBe(t('cam.redo'));
    expect(items().length, 'redo did nothing').toBe(before);
    expect(longPress(screen.getByRole('button', { name: t('cam.undo') }))).toBe(t('cam.undo'));
    expect(items().length, 'undo did nothing').toBe(before);
  });

  it('names the bar’s copy button and its reset – the icons of the bar – and a short tap still copies', () => {
    renderCam(null);
    act(() => cam().select(items()[0]!.group));
    const copies = items().length;
    const duplicate = screen.getByTestId('cam-bar-duplicate');
    expect(longPress(duplicate)).toBe(t('camChrome.bar.duplicate'));
    expect(items().length, 'a long press copied nothing').toBe(copies);
    // a short tap is a tap
    fire(duplicate, 'pointerdown');
    wait(100);
    fire(window, 'pointerup');
    fireEvent.click(duplicate, { detail: 1 });
    expect(items().length).toBe(copies + 1);
  });
});

describe('the strip’s symbol buttons', () => {
  it('names Fangen, Anzeigen, Probleme and Teile – and the lift opens and switches nothing', () => {
    renderCam(null);
    const snap = useUi.getState().aids.snap;
    expect(longPress(screen.getByTestId('cam-snap'))).toBe(t('cam.arrange.snap'));
    expect(useUi.getState().aids.snap, 'Fangen was not switched').toBe(snap);
    expect(longPress(screen.getByTestId('cam-display-button'))).toBe(t('camChrome.tools.display'));
    expect(screen.getByTestId('cam-display').hasAttribute('hidden'), 'the menu did not open').toBe(
      true,
    );
    expect(longPress(screen.getByTestId('cam-problems-toggle'))).toBe(
      t('camChrome.strip.problems'),
    );
    expect(longPress(screen.getByTestId('cam-parts-toggle'))).toBe(t('camChrome.strip.parts'));
    expect(useUi.getState().camDrawer, 'no window opened').toBeNull();
  });
});

describe('a window’s close button', () => {
  it('names itself on a long press and the window stays open; a tap closes it', () => {
    renderCam('parts');
    const close = screen.getByTestId('cam-parts-drawer-close');
    expect(longPress(close)).toBe(
      t('camChrome.windows.close', { name: t('camChrome.windows.parts') }),
    );
    expect(useUi.getState().camDrawer).toBe('parts');
    fireEvent.click(close, { detail: 1 });
    expect(useUi.getState().camDrawer).toBeNull();
  });
});

describe('the view’s four buttons', () => {
  it('name themselves – Hand, Vergrößern, Verkleinern, Einpassen – and the lift zooms, fits and switches nothing', () => {
    const control = { zoomBy: vi.fn(), fit: vi.fn() };
    const takeBack = provideViewControl(control);
    render(<ViewCluster />);
    const cluster = within(screen.getByTestId('view-cluster'));
    const hand = useCam.getState().hand;
    for (const name of [
      t('stage.view.hand'),
      t('stage.view.zoomIn'),
      t('stage.view.zoomOut'),
      t('job.fit'),
    ]) {
      expect(longPress(cluster.getByRole('button', { name })), name).toBe(name);
    }
    expect(useCam.getState().hand, 'the Hand was not switched').toBe(hand);
    expect(control.zoomBy).not.toHaveBeenCalled();
    expect(control.fit).not.toHaveBeenCalled();
    // a plain click does what it did
    fireEvent.click(cluster.getByRole('button', { name: t('job.fit') }), { detail: 1 });
    expect(control.fit).toHaveBeenCalledTimes(1);
    takeBack();
  });

  it('keeps the Hand’s sentence as its title and its name as the accessible name', () => {
    render(<ViewCluster />);
    const hand = screen.getByTestId('view-hand');
    expect(hand.getAttribute('aria-label')).toBe(t('stage.view.hand'));
    expect(hand.getAttribute('title')).toBe(t('stage.view.handHint'));
  });
});
