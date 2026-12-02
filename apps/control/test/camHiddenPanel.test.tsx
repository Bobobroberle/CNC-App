// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { COMMANDS } from '../src/lib/commands';
import { useCam } from '../src/store/cam';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import {
  closeWindows,
  inWindow,
  renderCam,
  resetChrome,
  showDrawer,
  stubObservers,
} from './camHarness';
import { openAlignNotes } from './alignNotes';

/**
 * The eye of a part is in its row, and the list is the window "Teile" (`renderCam('parts')`): what the eyes have hidden
 * is said below the list there, and "Alle einblenden" with it. Aligning works on the parts in sight – the align panel is in
 * the tab "Teil" of the properties; the hand-over is the strip's, which is always there. (This file keeps its own scene.)
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const rows = () => inWindow('parts').getAllByRole('listitem');
const eye = (n: number) =>
  inWindow('parts').getByRole('button', { name: new RegExp(`^(Teil ${n} (aus|ein)blenden)$`) });

describe('the eye of a part in the list', () => {
  let a = 0;
  let b = 0;
  let c = 0;
  beforeEach(() => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
    stubObservers();
    closeWindows();
    resetChrome();
    cam().add([rectangle(0, 0, 10, 10)]);
    cam().add([rectangle(30, 20, 20, 10)]);
    cam().add([rectangle(100, 5, 30, 40)]);
    [a, b, c] = items().map((i) => i.group) as [number, number, number];
    cam().select(null);
  });
  afterEach(cleanup);

  it('hides and shows a part: the row is set apart and says so in a word, the eye changes its name', () => {
    renderCam('parts');
    expect(rows()).toHaveLength(3);
    const controls = (row: Element) =>
      row.querySelectorAll('select, input, button, textarea, a').length;
    const before = controls(rows()[1]!);
    expect(eye(2).getAttribute('aria-label')).toBe(t('cam.hide.hideOf', { n: 2 }));
    expect(rows()[1]!.classList.contains('hidden-part')).toBe(false);
    expect(within(rows()[1]!).queryByText(t('cam.hide.state'))).toBeNull();
    fireEvent.click(eye(2));
    expect(items()[1]!.hidden).toBe(true);
    // still in the list, in its place, with every control it had (a lean row: the box, the name, the words, the eye, the ×)
    expect(rows()).toHaveLength(3);
    expect(rows()[1]!.classList.contains('hidden-part')).toBe(true);
    expect(within(rows()[1]!).getByText(t('cam.hide.state'))).not.toBeNull();
    expect(eye(2).getAttribute('aria-label')).toBe(t('cam.hide.showOf', { n: 2 }));
    expect(controls(rows()[1]!)).toBe(before);
    expect(before).toBeGreaterThanOrEqual(5);
    // the options a part has beyond kind and depth are in the properties, and a hidden part keeps them: its cutter, its
    // direction – only the tabs' panel cannot open for it (it has no tabs on the table), and says why
    act(() => cam().select(b));
    showDrawer('props');
    const options = inWindow('props');
    expect(options.getAllByRole('combobox').length).toBeGreaterThan(0);
    expect(options.getByRole('combobox', { name: t('cam.direction', { n: 2 }) })).not.toBeNull();
    const tabs = options.getByTestId('cam-tabs-open') as HTMLButtonElement;
    expect(tabs.disabled).toBe(true);
    expect(tabs.getAttribute('data-reason')).toBe(t('cam.hide.noTabs'));
    showDrawer('parts');
    // the other rows are as they were
    expect(rows()[0]!.classList.contains('hidden-part')).toBe(false);
    expect(eye(1).getAttribute('aria-label')).toBe(t('cam.hide.hideOf', { n: 1 }));
    fireEvent.click(eye(2));
    expect('hidden' in items()[1]!).toBe(false);
    expect(rows()[1]!.classList.contains('hidden-part')).toBe(false);
  });

  it('can be selected in the list while it is hidden', () => {
    renderCam('parts');
    fireEvent.click(eye(2));
    fireEvent.click(within(rows()[1]!).getByRole('checkbox', { name: t('cam.pick', { n: 2 }) }));
    expect(cam().selected).toBe(b);
    fireEvent.click(inWindow('parts').getByRole('button', { name: /^3\. / }));
    expect(cam().selected).toBe(c);
    fireEvent.click(inWindow('parts').getByRole('button', { name: /^2\. / }));
    expect(cam().selected).toBe(b);
  });

  it('offers "Alle einblenden" below the list while a part is hidden – never above it', () => {
    renderCam('parts');
    expect(inWindow('parts').queryByTestId('cam-hidden')).toBeNull();
    fireEvent.click(eye(1));
    const note = inWindow('parts').getByTestId('cam-hidden');
    const list = inWindow('parts').getByTestId('cam-contours');
    // after the list in the document, so what the eye just tapped does not move away from the finger
    expect(list.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(note).getByText(t('cam.hide.note'))).not.toBeNull();
    fireEvent.click(eye(3));
    fireEvent.click(within(note).getByRole('button', { name: t('cam.hide.showAll') }));
    expect(items().some((i) => i.hidden)).toBe(false);
    expect(inWindow('parts').queryByTestId('cam-hidden')).toBeNull();
  });

  it('says so when every part is hidden, and keeps the hand-over closed with the reason', () => {
    renderCam('parts');
    // (the hand-over is the strip's: it is there whatever window is open)
    const handOver = () => within(screen.getByTestId('cam-strip')).getByTestId('cam-hand-over');
    expect(handOver().hasAttribute('disabled')).toBe(false);
    for (const n of [1, 2, 3]) fireEvent.click(eye(n));
    expect(
      within(inWindow('parts').getByTestId('cam-hidden')).getByText(t('cam.hide.allHidden')),
    ).not.toBeNull();
    expect(handOver().hasAttribute('disabled')).toBe(true);
    expect(handOver().getAttribute('data-reason')).toBe(t('cam.hide.allHidden'));
    fireEvent.click(inWindow('parts').getByRole('button', { name: t('cam.hide.showAll') }));
    expect(handOver().hasAttribute('disabled')).toBe(false);
  });

  it('aligns by the parts in sight: a hidden part ticked beside one is no pair', () => {
    renderCam('props');
    act(() => cam().setHidden(items()[1]!.id, true));
    // a part in sight and a hidden one: nothing to align
    act(() => cam().select([a, b]));
    expect(inWindow('props').queryByTestId('cam-align')).toBeNull();
    // two in sight and a hidden one: the hint counts two, and spreading needs three
    act(() => cam().select([a, b, c]));
    expect(openAlignNotes(inWindow('props').getByTestId('cam-align')).textContent).toContain(
      t('cam.align.hint', { n: 2 }),
    );
    const spread = within(inWindow('props').getByTestId('cam-align')).getByRole('button', {
      name: t('cam.align.spread.h.gapsLabel'),
    });
    expect(spread.hasAttribute('disabled')).toBe(true);
  });

  it('leads the quick search to something that is there – with nothing drawn, with parts, with one hidden', () => {
    const chain = (id: string) => COMMANDS.find((cmd) => cmd.id === id)!.anchor;
    const first = (id: string) =>
      chain(id).find((anchor) => document.querySelector(`[data-find~="${anchor}"]`) !== null) ??
      `${id}: nothing`;
    // an empty drawing: the window "Teile" (it holds the note on nothing drawn) is the place of the eye, and the hint line is
    // where the sentence of how to choose several parts lies
    cam().close();
    openCam();
    const view = renderCam(null);
    expect(first('camHide')).toBe('cam-how');
    expect(first('camShowAll')).toBe('cam-how');
    expect(first('camFrame')).toBe('cam-frame');
    view.unmount();
    cleanup();
    // parts: the list is mounted only while its window is open, so with the window closed the eye is not on the page and the
    // chain ends at the window itself – the search opens it – and with the window open the eye of the first row is there
    cam().add([rectangle(0, 0, 10, 10)]);
    cam().add([rectangle(30, 20, 20, 10)]);
    renderCam(null);
    expect(first('camHide')).toBe('cam-how');
    expect(first('camShowAll')).toBe('cam-how');
    expect(first('camFrame')).toBe('cam-frame');
    showDrawer('parts');
    expect(first('camHide')).toBe('cam-hide');
    expect(first('camShowAll')).toBe('cam-hide');
    expect(first('camFrame')).toBe('cam-frame');
    // one hidden: "Alle einblenden" has its own button – in the open window only
    act(() => cam().setHidden(items()[0]!.id, true));
    expect(first('camShowAll')).toBe('cam-show-all');
    showDrawer(null);
    expect(first('camShowAll')).toBe('cam-how');
  });
});
