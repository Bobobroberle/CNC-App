// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rectangle } from '@lowrider/cam';
import { useCam } from '../src/store/cam';
import { FloatWindow, Flyout } from '../src/ui/float';
import { cleanupCam, renderCam, resetCam, stubObservers } from './camHarness';

/**
 * `data-no-gesture` is what keeps a press on a window or a flyout away from the table's gesture layer (`usePanZoom`
 * leaves `button, a, input, [data-no-gesture]` alone, `ui/float.tsx`): a window lies over the picture, and a press on it that
 * the layer took would draw a frame or pan the view under the window. It is read from the code in the comments of both files, and it
 * was the one hand mutation of the review of Stage 3.2 that no test killed (taking the attribute from `FloatWindow` left every
 * case green: the window lies over the canvas, so the case "a press on a window draws no frame" holds without it in the
 * browser). So it is pinned here, as a property of the markup: the root of every window and the host of every flyout.
 */

describe('what keeps a press on a window or a flyout from the gesture layer', () => {
  beforeEach(() => stubObservers());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('the root of a FloatWindow carries data-no-gesture, open or closed', () => {
    const { rerender } = render(
      <FloatWindow
        open
        onOpen={() => {}}
        onClose={() => {}}
        title="Fenster"
        closeLabel="Fenster schließen"
        testId="a-window"
      >
        <p>Inhalt</p>
      </FloatWindow>,
    );
    const root = screen.getByTestId('a-window');
    expect(root.hasAttribute('data-no-gesture')).toBe(true);
    // it is the root itself – the header and the body are inside it, so a press anywhere in the window is covered
    expect(root.contains(screen.getByText('Inhalt'))).toBe(true);
    expect(root.contains(screen.getByTestId('a-window-close'))).toBe(true);
    rerender(
      <FloatWindow
        open={false}
        onOpen={() => {}}
        onClose={() => {}}
        title="Fenster"
        closeLabel="Fenster schließen"
        testId="a-window"
      >
        <p>Inhalt</p>
      </FloatWindow>,
    );
    expect(screen.getByTestId('a-window').hasAttribute('data-no-gesture')).toBe(true);
  });

  it('the host of a Flyout carries it too, around its button and its popup', () => {
    render(
      <Flyout
        open
        onOpenChange={() => {}}
        label="Mehr"
        testId="a-flyout"
        trigger={({ ref }) => (
          <button ref={ref} type="button">
            Auf
          </button>
        )}
      >
        <button type="button">Wahl</button>
      </Flyout>,
    );
    const host = screen.getByText('Auf').closest('[data-no-gesture]');
    expect(host).not.toBeNull();
    expect(host!.contains(screen.getByText('Wahl'))).toBe(true);
  });
});

describe('the three windows of the drawing workspace', () => {
  beforeEach(() => {
    resetCam();
    useCam.getState().add([rectangle(0, 0, 40, 20)]);
  });
  afterEach(() => {
    cleanupCam();
  });

  it('are FloatWindows and every one carries data-no-gesture', () => {
    renderCam('props');
    for (const id of ['cam-parts-drawer', 'cam-props-window', 'cam-problems-window']) {
      const root = screen.getByTestId(id);
      expect(root.hasAttribute('data-no-gesture'), id).toBe(true);
      expect(root.classList.contains('float-window'), id).toBe(true);
    }
  });
});
