// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamTabs } from '../src/components/CamTabs';
import { t } from '../src/i18n';
import { useCam } from '../src/store/cam';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';
import {
  closeWindows,
  inWindow,
  renderCam,
  resetChrome,
  showDrawer,
  stubObservers,
} from './camHarness';
import { openPartsSingly } from './camPartsSingly';

/**
 * The panel of a part's holding tabs, in the layout of the chrome: its button "Stege einstellen", the box "Haltestege" and the
 * panel itself (`CamTabs`) are in the OPTIONS BLOCK of the tab "Teil" of the window "Eigenschaften" (`PartOptions`), for the
 * part that is selected – or, for one group of several contours, in the blocks of the fold "Konturen einzeln" of the card
 * "Auswahl" (closed until opened once: `openPartsSingly`) – the rows of the list (window "Teile") have no button for it any
 * more, so a test that drives the panel selects the part first. The window's body is the scroller (`.panel-body`).
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
/** The options blocks of the properties: one per contour of the group that is selected */
const blocks = () => inWindow('props').queryAllByTestId('cam-part-options-of');
/** (the id query counts what lies in a closed window too: a "no panel" is stricter for it) */
const panels = () => screen.queryAllByTestId('cam-tabs');

describe('the tab panel of a part, in the options of the properties', () => {
  beforeEach(() => {
    cam().close();
    cam().setPlacing(null);
    cam().closeTabs();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
    stubObservers();
    closeWindows();
    resetChrome();
    // (the fold "Konturen einzeln" is closed until opened once, and the app remembers: so does the store, between tests)
    useUi.setState({ depth: {} });
  });
  afterEach(cleanup);

  it('opens only on demand: the button of the part opens it, its own button closes it', () => {
    cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
    renderCam('props');
    expect(blocks()).toHaveLength(1);
    // the part is selected and has tabs – and still there is no panel: nothing opens by itself
    expect(cam().selected).toBe(items()[0]!.group);
    expect(panels()).toHaveLength(0);
    const open = within(blocks()[0]!).getByTestId('cam-tabs-open');
    expect(open.getAttribute('aria-label')).toBe(t('cam.tabsOpenOf', { n: 1 }));
    fireEvent.click(open);
    expect(panels()).toHaveLength(1);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    // the panel has the part's name and closes with its own button; the button to open it is back then
    expect(within(panels()[0]!).getByText(t('cam.tabPanel', { n: 1 }))).not.toBeNull();
    expect(screen.queryByTestId('cam-tabs-open')).toBeNull();
    fireEvent.click(within(panels()[0]!).getByTestId('cam-tabs-close'));
    expect(panels()).toHaveLength(0);
    expect(cam().tabsOpen).toBeNull();
    expect(inWindow('props').queryByTestId('cam-tabs-open')).not.toBeNull();
  });

  it('has the button for every contour of the one group that is selected – and for nothing else: not with nothing or several selected, not in a row of the list', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30), rectangle(120, 0, 40, 30)]);
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    expect(items().every((i) => i.tabs)).toBe(true);
    renderCam('props');
    const buttons = () => screen.queryAllByTestId('cam-tabs-open');
    // the group of the file is selected: the card "Auswahl" – its switch for the tabs has no button (tabs by hand are one
    // part's) and the fold "Konturen einzeln" is closed, so there is no block, no button and no panel
    expect(blocks()).toHaveLength(0);
    expect(buttons()).toHaveLength(0);
    // …open it: one block and one button per contour, no panel
    openPartsSingly();
    expect(blocks()).toHaveLength(3);
    expect(buttons()).toHaveLength(3);
    expect(panels()).toHaveLength(0);
    // the same group picked again: the same three. Nothing selected: none. "Everything" of a drawing that is one group is
    // that group (the fold stays as it was left); with a second group it is several, and what differs between several
    // groups is the card's, or one part at a time – no block
    act(() => cam().select(items()[0]!.group));
    expect(buttons()).toHaveLength(3);
    act(() => cam().select(null));
    expect(buttons()).toHaveLength(0);
    expect(panels()).toHaveLength(0);
    act(() => cam().select('all'));
    expect(buttons()).toHaveLength(3);
    act(() => {
      cam().add([rectangle(200, 0, 40, 30)]);
      cam().select('all');
    });
    expect(buttons()).toHaveLength(0);
    expect(panels()).toHaveLength(0);
    act(() => cam().select(items()[0]!.group));
    // one contour asks for its panel: there it is, in that block only
    fireEvent.click(within(blocks()[2]!).getByTestId('cam-tabs-open'));
    expect(panels()).toHaveLength(1);
    expect(within(blocks()[2]!).queryByTestId('cam-tabs')).not.toBeNull();
    expect(within(blocks()[2]!).queryByTestId('cam-tabs-open')).toBeNull();
    expect(buttons()).toHaveLength(2);
    // the panel belongs to part 3 (its group says so); its fields are named by their words, as the browser always said them
    expect(panels()[0]!.getAttribute('aria-label')).toBe(t('cam.tabPanel', { n: 3 }));
    expect(within(panels()[0]!).getByLabelText(t('cam.tabCountField'))).not.toBeNull();
    // and it moves on demand to the first block
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-open'));
    expect(panels()).toHaveLength(1);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    expect(within(blocks()[2]!).queryByTestId('cam-tabs-open')).not.toBeNull();
    // the rows of the list – window "Teile" – have no button for it, whatever is selected
    showDrawer('parts');
    for (const row of inWindow('parts').getAllByRole('listitem')) {
      expect(within(row).queryByTestId('cam-tabs-open')).toBeNull();
      expect(within(row).queryByTestId('cam-tabs')).toBeNull();
      expect(within(row).queryByRole('checkbox', { name: t('cam.tabs') })).toBeNull();
    }
  });

  it('opens the panel with the button, and for the box of the tabs ticked on', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30)]);
    cam().ungroup();
    const [one, two] = items();
    act(() => cam().select(two!.group));
    renderCam('props');
    expect(panels()).toHaveLength(0);
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-open'));
    expect(cam().selected).toBe(two!.group);
    expect(cam().tabsOpen).toBe(two!.id);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    // the tabs off: the panel goes with them, and so does the button
    fireEvent.click(within(blocks()[0]!).getByRole('checkbox', { name: t('cam.tabs') }));
    expect(items().find((i) => i.id === two!.id)!.tabs).toBe(false);
    expect(panels()).toHaveLength(0);
    expect(cam().tabsOpen).toBeNull();
    expect(within(blocks()[0]!).queryByTestId('cam-tabs-open')).toBeNull();
    // ticked on again: that part is selected alone and its panel opens
    fireEvent.click(within(blocks()[0]!).getByRole('checkbox', { name: t('cam.tabs') }));
    expect(items().find((i) => i.id === two!.id)!.tabs).toBe(true);
    expect(cam().selected).toBe(two!.group);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    expect(one).toBeDefined();
  });

  it('ends the panel by itself when the part is no longer the selected one, is gone, or an undo takes it away', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30)]);
    cam().ungroup();
    const [one, two] = items();
    act(() => cam().select(one!.group));
    renderCam('props');
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-open'));
    expect(panels()).toHaveLength(1);
    // another part picked, several, everything, nothing: no panel in any of them
    for (const select of [two!.group, [one!.group, two!.group], 'all', null] as const) {
      act(() => cam().openTabs(one!.id));
      expect(panels()).toHaveLength(1);
      act(() => cam().select(select));
      expect(panels()).toHaveLength(0);
      expect(cam().tabsOpen).toBeNull();
    }
    // the part removed
    act(() => cam().openTabs(two!.id));
    expect(panels()).toHaveLength(1);
    act(() => cam().removeItem(two!.id));
    expect(panels()).toHaveLength(0);
    expect(cam().tabsOpen).toBeNull();
    // an undo that brings the part back does not bring the panel back
    act(() => cam().undo());
    expect(panels()).toHaveLength(0);
    // a project that is closed
    act(() => cam().openTabs(one!.id));
    act(() => cam().close());
    expect(cam().tabsOpen).toBeNull();
  });

  it('ends the putting of tabs with the panel that held it – and opens the panel when it starts', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30)]);
    cam().ungroup();
    const [one, two] = items();
    cam().select(one!.group);
    cam().manualTabs(one!.id);
    // putting tabs by hand is done in the panel: starting it opens it
    cam().setPlacing(one!.id);
    renderCam('props');
    expect(cam().tabsOpen).toBe(one!.id);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    // the panel closed by its own button: the mode ends with it
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-close'));
    expect(cam().placing).toBeNull();
    expect(panels()).toHaveLength(0);
    // another part picked while putting tabs on the first one: the mode ends, the panel goes (it is the selected part's)
    act(() => cam().setPlacing(one!.id));
    expect(panels()).toHaveLength(1);
    act(() => cam().select(two!.group));
    expect(cam().placing).toBeNull();
    expect(cam().tabsOpen).toBeNull();
    expect(panels()).toHaveLength(0);
    // and the panel of that other part opens with its own button
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-open'));
    expect(cam().tabsOpen).toBe(two!.id);
    expect(within(blocks()[0]!).queryByTestId('cam-tabs')).not.toBeNull();
    expect(panels()).toHaveLength(1);
  });

  it('shows no panel with nothing, or everything, selected', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30)]);
    cam().ungroup();
    act(() => cam().select(items()[0]!.group));
    renderCam('props');
    fireEvent.click(within(blocks()[0]!).getByTestId('cam-tabs-open'));
    expect(panels()).toHaveLength(1);
    act(() => cam().select(null));
    expect(screen.queryAllByTestId('cam-tabs')).toHaveLength(0);
    act(() => cam().select('all'));
    expect(screen.queryAllByTestId('cam-tabs')).toHaveLength(0);
  });

  it('says which contours of a part have no tab, where only some of them have', () => {
    cam().addSketch({ type: 'grid', d: 5, nx: 3, ny: 1, px: 30, py: 20 });
    const id = items()[0]!.id;
    cam().manualTabs(id);
    cam().openTabs(id);
    renderCam('props');
    expect(inWindow('props').queryByTestId('cam-tabs-warning')).toBeNull();
    // the places of the first hole go: one of three is cut free
    act(() => {
      while (items()[0]!.tabSpec!.at!.some((p) => p.c === 0)) {
        cam().removeTab(
          id,
          items()[0]!.tabSpec!.at!.findIndex((p) => p.c === 0),
        );
      }
    });
    expect(inWindow('props').getByTestId('cam-tabs-warning').textContent).toBe(
      t('cam.tabSome', { n: 1, m: 3 }),
    );
    // and when none has: the part is not held at all
    act(() => {
      while (items()[0]!.tabSpec!.at!.length > 0) cam().removeTab(id, 0);
    });
    expect(inWindow('props').getByTestId('cam-tabs-warning').textContent).toBe(t('cam.tabNone'));
    act(() => {
      cam().addTab(id, 0, 0.1);
      cam().addTab(id, 1, 0.1);
      cam().addTab(id, 2, 0.1);
    });
    expect(inWindow('props').queryByTestId('cam-tabs-warning')).toBeNull();
  });

  describe('is brought into view when it opens', () => {
    const into = vi.fn();
    let headTop = 100;
    const rect = (top: number, height: number) =>
      ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top }) as DOMRect;
    beforeEach(() => {
      into.mockClear();
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value: into,
      });
      // The window's body is the scroller (`.panel-body`) and shows 0 … 300; the head of the panel is where the test says
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        if (this.classList.contains('panel-body')) return rect(0, 300);
        if (this.classList.contains('cam-tabs-head')) return rect(headTop, 48);
        return rect(0, 0);
      });
    });
    afterEach(() => {
      vi.restoreAllMocks();
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    });

    it('only where its head – the name and the way to close it – lies out of sight', () => {
      cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
      renderCam('props');
      const open = () => fireEvent.click(inWindow('props').getByTestId('cam-tabs-open'));
      const close = () => fireEvent.click(inWindow('props').getByTestId('cam-tabs-close'));
      // in the visible part: nothing moves (a tap on the box of the tabs is not taken from under the finger)
      headTop = 100;
      open();
      expect(panels()).toHaveLength(1);
      expect(into).not.toHaveBeenCalled();
      close();
      // below the fold (280 … 328 of 300): the panel itself is brought in, by the least that does it
      headTop = 280;
      open();
      expect(into).toHaveBeenCalledTimes(1);
      expect(into).toHaveBeenCalledWith({ block: 'nearest' });
      expect(into.mock.contexts[0]).toBe(panels()[0]);
      close();
      // the box of the tabs ticked off and on again is the same way in
      headTop = 290;
      const box = within(blocks()[0]!).getByRole('checkbox', { name: t('cam.tabs') });
      fireEvent.click(box);
      fireEvent.click(box);
      expect(panels()).toHaveLength(1);
      expect(into).toHaveBeenCalledTimes(2);
    });

    it('counts the tab strip that is pinned at the top of the properties window as a cover – what lies under it is out of sight', () => {
      // The tabs of the window are `.subnav`, sticky at the top of the scroller (`shell.css`). Here they cover 0 … 50 and
      // the head of the panel lies at 20 … 68: not to be seen, so the panel is to be brought in.
      const sticky = document.createElement('style');
      sticky.textContent = '.subnav { position: sticky; }';
      document.head.append(sticky);
      const box = vi.mocked(Element.prototype.getBoundingClientRect);
      const was = box.getMockImplementation()!;
      box.mockImplementation(function (this: Element) {
        return this.classList.contains('subnav') ? rect(0, 50) : was.call(this);
      });
      try {
        cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
        renderCam('props');
        headTop = 20;
        fireEvent.click(inWindow('props').getByTestId('cam-tabs-open'));
        expect(panels()).toHaveLength(1);
        expect(into).toHaveBeenCalledTimes(1);
      } finally {
        sticky.remove();
      }
    });

    it('and not at all without a scroll box around it, or a browser that can scroll to it', () => {
      cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
      // no scroll box around the panel (the panel alone, in no window): nothing to bring it into
      headTop = 290;
      const bare = render(<CamTabs item={items()[0]!} n={1} />);
      expect(panels()).toHaveLength(1);
      expect(into).not.toHaveBeenCalled();
      bare.unmount();
      // a browser without `scrollIntoView` on elements is not asked for it
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      renderCam('props');
      fireEvent.click(inWindow('props').getByTestId('cam-tabs-open'));
      expect(panels()).toHaveLength(1);
    });
  });
});
