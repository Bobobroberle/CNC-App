// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { useSeries } from '../src/store/series';
import { useUi } from '../src/store/ui';
import {
  cleanupCam,
  inWindow,
  renderCam,
  resetCam,
  showDrawer,
  windowOf,
  type DrawerOf,
} from './camHarness';
import { cam, items } from './camToolsFixtures';

/**
 * What each window of the drawing workspace holds and when – the contract of `CamDrawers` as the DOM shows it, one window at a
 * time (`useUi.camDrawer`), the properties' tabs, what stays in the page while a window is closed (for the quick search) and what
 * does not (the list of the parts: 200 hidden rows cost the picture a frame). jsdom has no layout and no style sheet, so this
 * is what is MOUNTED and what the `hidden` attribute says; where a window lies is the browser's (`e2e`). The strip's buttons that
 * open the windows, the lean row and the options block are `camChrome.test.tsx` / `camPartOptions.test.tsx`.
 */

const WINDOWS = {
  parts: 'cam-parts-drawer',
  props: 'cam-props-window',
  problems: 'cam-problems-window',
} as const;
const shown = (id: string) => !screen.getByTestId(id).hasAttribute('hidden');

beforeEach(() => {
  resetCam();
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([rectangle(100, 0, 2, 2)]);
  cam().setItem(items()[1]!.id, { kind: 'inside' });
});
afterEach(cleanupCam);

describe('one window at a time', () => {
  it.each([[null], ['parts'], ['props'], ['problems']] as const)(
    'with the flag at %s exactly that window is shown, says so (data-open) and the others are hidden',
    (which) => {
      renderCam(null);
      act(() => useUi.getState().setCamDrawer(which));
      for (const [name, id] of Object.entries(WINDOWS)) {
        const el = screen.getByTestId(id);
        expect(shown(id), `${name} with the flag at ${String(which)}`).toBe(name === which);
        expect(el.hasAttribute('data-open'), name).toBe(name === which);
        // every window is in the page whatever the flag says – the quick search finds what lies in a closed one
        expect(el.isConnected).toBe(true);
      }
    },
  );

  it('opening one closes the one that was open – there is never a second', () => {
    renderCam(null);
    for (const which of ['parts', 'problems', 'props', 'parts'] as const) {
      showDrawer(which);
      expect(
        Object.entries(WINDOWS)
          .filter(([, id]) => shown(id))
          .map(([name]) => name),
      ).toEqual([which]);
    }
    showDrawer(null);
    expect(Object.values(WINDOWS).some(shown)).toBe(false);
  });

  it("every window has a close button of its own that shuts it – by the window's name", () => {
    renderCam(null);
    for (const [name, id] of Object.entries(WINDOWS)) {
      showDrawer(name as DrawerOf);
      const close = screen.getByTestId(`${id}-close`);
      expect(close.getAttribute('aria-label')).toBe(
        t('camChrome.windows.close', {
          name: t(`camChrome.windows.${name}` as 'camChrome.windows.parts'),
        }),
      );
    }
  });
});

describe('the tabs of the properties', () => {
  it.each([['part'], ['drawing']] as const)(
    'with the tab "%s" up its panel is shown and the other is hidden – both are in the page, both are filled',
    (tab) => {
      renderCam(null);
      showDrawer(tab === 'part' ? 'props' : 'drawing');
      const part = screen.getByTestId('cam-props-part');
      const drawing = screen.getByTestId('cam-props-drawing');
      expect(part.hasAttribute('hidden')).toBe(tab !== 'part');
      expect(drawing.hasAttribute('hidden')).toBe(tab !== 'drawing');
      // what the quick search needs from the one that is not up: it is there, with its fields
      expect(within(part).getByTestId('cam-arrange')).not.toBeNull();
      expect(within(drawing).getByTestId('cam-drawing-props')).not.toBeNull();
      expect(drawing.querySelector('[data-find="cam-default-depth"]')).not.toBeNull();
      // the tab strip says which is up as a state of its button, not by a colour alone
      const pressed = (name: string) =>
        within(windowOfProps()).getByRole('button', { name }).getAttribute('aria-pressed');
      expect(pressed(t('camChrome.windows.tabPart'))).toBe(String(tab === 'part'));
      expect(pressed(t('camChrome.windows.tabDrawing'))).toBe(String(tab === 'drawing'));
    },
  );
});

/** The window itself, shown (the content of a tab is `windowOf`) */
const windowOfProps = () => {
  const el = screen.getByTestId('cam-props-window');
  expect(el.hasAttribute('hidden')).toBe(false);
  return el;
};

describe('what stays in the page while a window is closed, and what does not', () => {
  it('the problems are all there in a closed window (the search lands on them) – and shown once it is open', () => {
    renderCam(null);
    const window = screen.getByTestId('cam-problems-window');
    expect(window.hasAttribute('hidden')).toBe(true);
    // the 2 mm hole cannot be cut with the 6 mm cutter: the list is in the page, whole
    const list = within(window).getByTestId('cam-problems');
    expect(list.textContent).toBe(t('cam.problems.tool-too-large', { n: 2, min: '0,05' }));
    expect(within(window).queryByTestId('cam-problems-none')).toBeNull();
    // …and "no problems" is said when there are none – also in a closed window
    act(() => cam().setItem(items()[1]!.id, { kind: 'on' }));
    expect(within(window).queryByTestId('cam-problems')).toBeNull();
    expect(within(window).getByTestId('cam-problems-none')).not.toBeNull();
    showDrawer('problems');
    expect(windowOf('problems').contains(within(window).getByTestId('cam-problems-none'))).toBe(
      true,
    );
  });

  it('the list of the parts is not: a closed window holds no row and no sentence, an open one the rows – or says there is nothing', () => {
    renderCam(null);
    const parts = screen.getByTestId('cam-parts-drawer');
    expect(parts.querySelectorAll('li')).toHaveLength(0);
    expect(within(parts).queryByTestId('cam-contours')).toBeNull();
    expect(within(parts).queryByText(t('cam.empty'))).toBeNull();
    showDrawer('parts');
    expect(inWindow('parts').getAllByRole('listitem')).toHaveLength(2);
    // nothing drawn: the open window says so, in the sentence the card of the list had – and still has no list
    act(() => cam().clear());
    expect(inWindow('parts').getByText(t('cam.empty'))).not.toBeNull();
    expect(inWindow('parts').queryByTestId('cam-contours')).toBeNull();
    showDrawer(null);
    expect(within(parts).queryByText(t('cam.empty'))).toBeNull();
  });

  it('the harness refuses to look into a window that is closed – a lookup that cannot see what the operator sees must not pass', () => {
    renderCam(null);
    expect(() => windowOf('parts')).toThrow(/closed/);
    expect(() => windowOf('props')).toThrow(/closed/);
    expect(() => windowOf('problems')).toThrow(/closed/);
    showDrawer('props');
    expect(windowOf('props').getAttribute('data-testid')).toBe('cam-props-part');
    // the tab of the drawing is hidden while the part's is up, though its window is open
    expect(() => windowOf('drawing')).toThrow(/closed/);
    showDrawer('drawing');
    expect(windowOf('drawing').getAttribute('data-testid')).toBe('cam-props-drawing');
    expect(() => windowOf('props')).toThrow(/closed/);
  });

  it('renderCam(null) closes a window an earlier test left open, and renderCam(which) opens that one', () => {
    useUi.setState({ camDrawer: 'parts', propsTab: 'drawing' });
    renderCam(null);
    expect(useUi.getState().camDrawer).toBe(null);
    expect(Object.values(WINDOWS).some(shown)).toBe(false);
    cleanup();
    renderCam('problems');
    expect(shown('cam-problems-window')).toBe(true);
    expect(shown('cam-parts-drawer')).toBe(false);
  });
});

describe("the series flow takes the panel's place", () => {
  it('the tool column, the strip and the windows are not mounted while it is open – the grid of the chrome stays, marked', () => {
    renderCam('props');
    expect(screen.getByTestId('cam-strip')).not.toBeNull();
    expect(screen.getByTestId('cam-add')).not.toBeNull();
    act(() => useSeries.setState({ open: true }));
    const card = screen.getByTestId('cam-card');
    expect(card.hasAttribute('data-series')).toBe(true);
    expect(screen.getAllByTestId('cam-card')).toHaveLength(1);
    expect(screen.getByTestId('cam-top')).not.toBeNull();
    for (const id of ['cam-strip', 'cam-add', ...Object.values(WINDOWS)]) {
      expect(screen.queryByTestId(id), id).toBeNull();
    }
    // "Großbild" is the panel's: it is there only now
    expect(screen.getByTestId('stage-wide')).not.toBeNull();
    // back: everything is where it was
    act(() => useSeries.setState({ open: false }));
    expect(screen.getByTestId('cam-card').hasAttribute('data-series')).toBe(false);
    expect(screen.queryByTestId('stage-wide')).toBeNull();
    expect(screen.getByTestId('cam-strip')).not.toBeNull();
    expect(screen.getByTestId('cam-add')).not.toBeNull();
    expect(shown('cam-props-window')).toBe(true);
  });
});
