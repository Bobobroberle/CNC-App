// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewCluster } from '../src/components/ViewCluster';
import { t, type MessageKey } from '../src/i18n';
import { commandById } from '../src/lib/commands';
import { provideViewControl } from '../src/lib/viewControl';
import { useCam } from '../src/store/cam';
import { runCommand } from '../src/store/find';
import { useSeries } from '../src/store/series';
import { useUi } from '../src/store/ui';

/**
 * The quick search and the buttons over the table (`ViewCluster`): the entries `camHand` and `camZoom` land on the
 * button that has their name, outline it, and press nothing – no click, no change of the hand, no zoom, no focus.
 * (`test/commands.test.ts` holds the table; this renders the real cluster and runs the real reveal.)
 */

const nameOf = (key: MessageKey) => screen.getByRole('button', { name: t(key) });

describe('the search shows the buttons over the table', () => {
  let take: (() => void) | null = null;
  let scrolled: Element[] = [];

  beforeEach(() => {
    take = null;
    scrolled = [];
    useCam.getState().close();
    useSeries.setState({ open: false });
    // jsdom has neither: the reveal asks for the reduced-motion setting and scrolls the place into view
    window.matchMedia = ((query: string) => ({ matches: true, media: query })) as never;
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value(this: Element) {
        scrolled.push(this);
      },
    });
  });
  afterEach(() => {
    take?.();
    cleanup();
    useCam.getState().close();
    useSeries.setState({ open: false });
    useUi.getState().go('start');
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it.each([
    ['camHand', 'stage.view.hand'],
    ['camZoom', 'stage.view.zoomIn'],
  ] as const)(
    '%s lands on the button of its name, outlines it, and presses nothing',
    async (id, key) => {
      const view = { zoomBy: vi.fn(), fit: vi.fn() };
      take = provideViewControl(view);
      render(<ViewCluster />);
      const button = nameOf(key);
      const anchor = commandById(id)!.anchor[0]!;
      // one element carries the anchor, and it is that button
      expect([...document.querySelectorAll(`[data-find~="${anchor}"]`)]).toEqual([button]);

      const focus = document.activeElement;
      const pressed = button.getAttribute('aria-pressed');
      runCommand(id);

      await waitFor(() => expect(button.classList.contains('found')).toBe(true));
      expect(scrolled).toEqual([button]);
      // nothing was pressed or focused for the operator
      expect(document.activeElement).toBe(focus);
      expect(document.activeElement).not.toBe(button);
      expect(button.getAttribute('aria-pressed')).toBe(pressed);
      expect(useCam.getState().hand).toBe(false);
      expect(view.zoomBy).not.toHaveBeenCalled();
      expect(view.fit).not.toHaveBeenCalled();
      expect(useUi.getState().place).toBe('cam');
      // and no other button of the cluster is outlined
      expect(document.querySelectorAll('.found')).toHaveLength(1);
    },
  );

  it('shows the Hand that is on as it is, and leaves it on', async () => {
    take = provideViewControl({ zoomBy: vi.fn(), fit: vi.fn() });
    useCam.getState().setHand(true);
    render(<ViewCluster />);
    const button = nameOf('stage.view.hand');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    runCommand('camHand');
    await waitFor(() => expect(button.classList.contains('found')).toBe(true));
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(useCam.getState().hand).toBe(true);
  });

  it('marks neither Verkleinern nor the group: the search shows Vergrößern, which Verkleinern lies next to', () => {
    take = provideViewControl({ zoomBy: vi.fn(), fit: vi.fn() });
    render(<ViewCluster />);
    expect(nameOf('stage.view.zoomOut').hasAttribute('data-find')).toBe(false);
    expect(
      screen.getByRole('group', { name: t('stage.view.group') }).hasAttribute('data-find'),
    ).toBe(false);
    // Einpassen keeps its own anchor – it is the entry `fit`
    expect(nameOf('job.fit').getAttribute('data-find')).toBe('fit');
  });
});
