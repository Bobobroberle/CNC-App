// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { describeItem } from '../src/components/camParts';
import { t } from '../src/i18n';
import { COMMANDS } from '../src/lib/commands';
import { itemsBounds, partsOf } from '../src/lib/camItems';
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
import { openAlignNotes } from './alignNotes';

/**
 * The arranging tools of the drawing, in the layout of the chrome: the BOXES of the list are in the window "Teile"
 * (`renderCam('parts')`); the selection's own card – its header, "Alles auswählen", "Auswahl umkehren", grouping, the align
 * panel – is the tab "Teil" of the window "Eigenschaften" (`renderCam('props')`). One window is open at a time, so a test that
 * reads both switches (`showDrawer`) and looks the elements up again. Every lookup of a window goes through `inWindow`, which
 * refuses a window that is closed – the id and label queries see into one (`hidden` is only read by the role queries).
 * (This file keeps its own scene: three plates of its own sizes, the cutter it was written with.)
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const picks = () => inWindow('parts').getAllByRole('checkbox', { name: /zur Auswahl/ });
/** A button of the selection's card (the tab "Teil" of the properties) */
const button = (name: string) => inWindow('props').getByRole('button', { name });
const lefts = () => items().map((i) => itemsBounds([i])!.minX);

describe('the arranging tools of the drawing', () => {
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

  it('puts a box before every part of the list that takes it into the selection or out of it', () => {
    renderCam('parts');
    expect(picks()).toHaveLength(3);
    expect(picks().map((p) => p.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    fireEvent.click(picks()[1]!);
    expect(cam().selected).toBe(b);
    fireEvent.click(picks()[2]!);
    expect(cam().selected).toEqual([b, c]);
    expect(picks().map((p) => p.getAttribute('aria-checked'))).toEqual(['false', 'true', 'true']);
    // the name of the row still picks that part alone
    fireEvent.click(inWindow('parts').getByRole('button', { name: /^1\. / }));
    expect(cam().selected).toBe(a);
    fireEvent.click(picks()[0]!);
    expect(cam().selected).toBeNull();
    // every box is a target of a finger: its label is the target
    expect(picks()[0]!.closest('label')).not.toBeNull();
  });

  it("has no chips, no sentence about the frame and no switches of dragging any more – they are the column's, the hint line's and the strip's now", () => {
    renderCam('props');
    act(() => cam().select(a));
    // what the card of the selection carried before Layout M: the chip "Messen", the sentence, the fold "Fangen und Abstände"
    const card = inWindow('props').getByTestId('cam-arrange');
    expect(card.querySelector('[data-testid="cam-modes"]')).toBeNull();
    expect(card.querySelector('[data-testid="cam-frame-hint"]')).toBeNull();
    expect(card.querySelector('[data-testid="cam-aids"]')).toBeNull();
    expect(card.querySelector('[data-find="cam-snap"], [data-find="cam-gaps"]')).toBeNull();
    expect(card.querySelector('[data-find="cam-measure"], [data-find="cam-frame"]')).toBeNull();
    // …and each has its home: the column (Messen), the hint line (the sentence), the strip (Fangen, Abstände zeigen)
    expect(
      screen.getByTestId('cam-add').querySelector('[data-testid="cam-measure"]'),
    ).not.toBeNull();
    const strip = within(screen.getByTestId('cam-strip'));
    expect(strip.getByTestId('cam-frame-hint')).not.toBeNull();
    expect(strip.getByTestId('cam-snap')).not.toBeNull();
    expect(strip.getByTestId('cam-gaps')).not.toBeNull();
    // nothing of it is a mode of the screen that was switched by looking at the card
    expect(cam().measure).toBe(false);
  });

  it('selects everything and inverts, from the state with a selection', () => {
    renderCam('props');
    act(() => cam().select(b));
    fireEvent.click(button(t('cam.arrange.invert')));
    expect(cam().selected).toEqual([a, c]);
    fireEvent.click(button(t('cam.arrange.all')));
    expect(cam().selected).toBe('all');
    expect(inWindow('props').getByTestId('cam-selected').textContent).toContain(
      t('cam.arrange.parts', { n: 3 }),
    );
  });

  it('offers to align with two things selected, and to distribute with three', () => {
    renderCam('props');
    act(() => cam().select(a));
    expect(inWindow('props').queryByTestId('cam-align')).toBeNull();
    act(() => cam().select([a, c]));
    const panel = inWindow('props').getByTestId('cam-align');
    for (const edge of ['left', 'centre', 'right', 'top', 'middle', 'bottom']) {
      expect(
        within(panel).getByRole('button', { name: t(`cam.align.${edge}Label` as never) }),
      ).not.toBeNull();
    }
    // distributing needs three: shown, disabled, with the reason said
    const spread = within(panel).getByRole('button', {
      name: t('cam.align.spread.h.gapsLabel'),
    });
    expect(spread.hasAttribute('disabled')).toBe(true);
    expect(spread.getAttribute('aria-description')).toBe(t('cam.align.needThree'));
    expect(spread.getAttribute('data-reason')).toBe(t('cam.align.needThree'));
    act(() => cam().select([a, b, c]));
    expect(spread.hasAttribute('disabled')).toBe(false);
    expect(spread.getAttribute('data-reason')).toBeNull();
  });

  it('aligns and distributes with the buttons – each one step', () => {
    renderCam('props');
    act(() => cam().select([a, b, c]));
    const was = cam().past.length;
    fireEvent.click(button(t('cam.align.leftLabel')));
    expect(lefts()).toEqual([0, 0, 0]);
    fireEvent.click(button(t('cam.align.rightLabel')));
    // 0…30 (the big one) is the furthest right now
    expect(lefts()).toEqual([20, 10, 0]);
    expect(cam().past.length).toBe(was + 2);
    act(() => cam().undo());
    act(() => cam().undo());
    expect(lefts()).toEqual([0, 30, 100]);
    fireEvent.click(button(t('cam.align.spread.h.gapsLabel')));
    expect(lefts()).toEqual([0, 45, 100]);
    fireEvent.click(button(t('cam.align.spread.h.centresLabel')));
    expect(lefts()).toEqual([0, 50, 100]);
    // a vertical middle: all on 22.5
    fireEvent.click(button(t('cam.align.middleLabel')));
    expect(items().map((i) => itemsBounds([i])!.minY)).toEqual([17.5, 17.5, 2.5]);
    expect(cam().selected).toEqual([a, b, c]);
  });

  it('groups and ungroups with their buttons, each only where it can act', () => {
    renderCam('props');
    // one plain part has nothing to group with and nothing to take apart: no pair of buttons that cannot act
    act(() => cam().select(a));
    expect(inWindow('props').queryByRole('button', { name: t('cam.group.group') })).toBeNull();
    expect(inWindow('props').queryByRole('button', { name: t('cam.group.ungroup') })).toBeNull();
    act(() => cam().select([a, b]));
    expect(button(t('cam.group.group')).hasAttribute('disabled')).toBe(false);
    // two single things: nothing to take apart yet
    expect(button(t('cam.group.ungroup')).hasAttribute('disabled')).toBe(true);
    fireEvent.click(button(t('cam.group.group')));
    expect(
      new Set(
        items()
          .slice(0, 2)
          .map((i) => i.group),
      ).size,
    ).toBe(1);
    // one group now: one unit – no alignment, but it can be taken apart (and not grouped again: said why)
    expect(inWindow('props').queryByTestId('cam-align')).toBeNull();
    expect(button(t('cam.group.group')).hasAttribute('disabled')).toBe(true);
    expect(button(t('cam.group.group')).getAttribute('data-reason')).toBe(t('cam.group.needTwo'));
    expect(button(t('cam.group.ungroup')).hasAttribute('disabled')).toBe(false);
    fireEvent.click(button(t('cam.group.ungroup')));
    expect(
      new Set(
        items()
          .slice(0, 2)
          .map((i) => i.group),
      ).size,
    ).toBe(2);
    expect(Array.isArray(cam().selected)).toBe(true);
    // a registration hole is only moved: nothing of this for it
    expect(inWindow('props').getByTestId('cam-align')).not.toBeNull();
  });

  it('counts the same things in the header as the buttons do: the units, and the contours where a group has several', () => {
    renderCam('props');
    const header = () => inWindow('props').getByTestId('cam-selected').textContent ?? '';
    // three single parts: three units
    act(() => cam().select('all'));
    expect(header()).toContain(t('cam.arrange.parts', { n: 3 }));
    expect(header()).not.toContain(t('cam.arrange.partsOf', { n: 3, m: 3 }));
    // two of them as a group: two units of three contours – the align hint says two, so does the header
    act(() => cam().select([a, b]));
    fireEvent.click(button(t('cam.group.group')));
    act(() => cam().select('all'));
    expect(header()).toContain(t('cam.arrange.partsOf', { n: 2, m: 3 }));
    // (the count is in the sentence under "Hinweise": opened, it is what the operator reads – the one line under the buttons has none)
    expect(openAlignNotes(inWindow('props').getByTestId('cam-align')).textContent).toContain(
      t('cam.align.hint', { n: 2 }),
    );
    // the group alone: one thing made of two contours – never "2 Teile" next to a Gruppieren that needs two
    act(() => cam().select(items()[0]!.group));
    expect(header()).toContain(t('cam.arrange.groupOf', { m: 2 }));
    expect(header()).not.toContain(t('cam.arrange.parts', { n: 2 }));
  });

  it('says in one line under each grid what its buttons do, and keeps the whole sentences in a fold "Hinweise" that starts closed', () => {
    useUi.setState({ depth: {} });
    renderCam('props');
    act(() => cam().select('all'));
    const align = inWindow('props').getByTestId('cam-align');
    // one line each: what the buttons do (the sentences were permanent paragraphs of 3, 3 and 10 lines)
    expect(within(align).getByTestId('cam-align-short').textContent).toBe(t('cam.align.short'));
    expect(within(align).getByTestId('cam-spread-short').textContent).toBe(
      t('cam.align.spreadShort'),
    );
    expect(within(align).getByTestId('cam-nest-short').textContent).toBe(t('cam.nest.short'));
    for (const key of ['cam.align.short', 'cam.align.spreadShort', 'cam.nest.short'] as const) {
      expect(t(key).length, key).toBeLessThanOrEqual(60);
    }
    // the whole sentences are there, but the fold is closed: they are hidden, and the fold says so
    const trigger = within(align).getByRole('button', { name: t('cam.align.notes') });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    for (const id of ['cam-align-hint', 'cam-spread-hint', 'cam-nest-hint']) {
      expect(within(align).getByTestId(id).closest('[hidden]'), id).not.toBeNull();
    }
    // opened it shows them in full, and what it was left as is remembered (it comes back as it was, with the next selection)
    const fold = openAlignNotes(align);
    expect(within(fold).getByTestId('cam-align-hint').textContent).toBe(
      t('cam.align.hint', { n: 3 }),
    );
    expect(within(fold).getByTestId('cam-spread-hint').textContent).toBe(t('cam.align.spreadHint'));
    expect(within(fold).getByTestId('cam-nest-hint').textContent).toBe(t('cam.nest.hint'));
    expect(useUi.getState().depth.camAlignNotes).toBe('more');
    act(() => cam().select([a, b]));
    expect(
      within(inWindow('props').getByTestId('cam-align'))
        .getByRole('button', { name: t('cam.align.notes') })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('remembers whether the align panel was folded: it does not open again with every new selection', () => {
    useUi.getState().setDepth('camAlign', 'more');
    renderCam('props');
    act(() => cam().select([a, b]));
    const panel = () => inWindow('props').getByTestId('cam-align');
    const open = () => within(panel()).getByRole('button', { name: t('cam.align.leftLabel') });
    expect(open()).not.toBeNull();
    // fold it with its heading
    fireEvent.click(within(panel()).getByText(t('cam.align.title')));
    expect(useUi.getState().depth.camAlign).toBe('simple');
    // the selection goes down to one part and comes back with two others: still folded
    act(() => cam().select(c));
    expect(inWindow('props').queryByTestId('cam-align')).toBeNull();
    act(() => cam().select([a, c]));
    expect(within(panel()).queryByRole('button', { name: t('cam.align.leftLabel') })).toBeNull();
    // and open again when it is asked for
    fireEvent.click(within(panel()).getByText(t('cam.align.title')));
    expect(useUi.getState().depth.camAlign).toBe('more');
    expect(open()).not.toBeNull();
  });

  it('leads the quick search to something that is there – with nothing drawn, with one part, with several', () => {
    const chains = (ids: string[]) =>
      ids.map((id) => [id, COMMANDS.find((c) => c.id === id)!.anchor] as const);
    const ids = [
      'camFrame',
      'camSelectAll',
      'camInvert',
      'camAlign',
      'camDistribute',
      'camGroup',
      'camUngroup',
      'camSnap',
      'camGaps',
      'camMeasure',
    ];
    const first = (id: string, anchors: readonly string[]) =>
      anchors.find((anchor) => document.querySelector(`[data-find~="${anchor}"]`) !== null) ??
      `${id}: nothing`;
    // an empty drawing: the arranging card is not there at all; what is there is the hint line (the sentence of how to
    // choose several – it says what a tap on a tool does while nothing is drawn) and, for the three that are switches of
    // the strip and the column, the switch itself
    cam().close();
    openCam();
    const view = renderCam('props');
    for (const [id, anchors] of chains(ids)) {
      expect(first(id, anchors), id).toBe(
        id === 'camSnap' || id === 'camGaps' || id === 'camMeasure' ? anchors[0] : 'cam-frame',
      );
    }
    view.unmount();
    cleanup();
    // parts, nothing picked: select all is its own button, the rest is at the sentence of how to choose several
    cam().add([rectangle(0, 0, 10, 10)]);
    cam().add([rectangle(30, 20, 20, 10)]);
    cam().select(null);
    renderCam('props');
    expect(first('camSelectAll', COMMANDS.find((c) => c.id === 'camSelectAll')!.anchor)).toBe(
      'cam-select-all',
    );
    expect(first('camInvert', COMMANDS.find((c) => c.id === 'camInvert')!.anchor)).toBe(
      'cam-frame',
    );
    expect(first('camAlign', COMMANDS.find((c) => c.id === 'camAlign')!.anchor)).toBe('cam-frame');
    // the switches of dragging and measuring are there with parts, picked or not
    for (const [id, anchor] of [
      ['camSnap', 'cam-snap'],
      ['camGaps', 'cam-gaps'],
      ['camMeasure', 'cam-measure'],
    ] as const) {
      expect(first(id, COMMANDS.find((c) => c.id === id)!.anchor), id).toBe(anchor);
    }
    // one part: invert has its button, grouping and aligning still lead to the switch (their rows are not there)
    act(() => cam().select(cam().project!.items[0]!.group));
    expect(first('camInvert', COMMANDS.find((c) => c.id === 'camInvert')!.anchor)).toBe(
      'cam-invert',
    );
    expect(first('camGroup', COMMANDS.find((c) => c.id === 'camGroup')!.anchor)).toBe('cam-frame');
    // two: each has its own place
    act(() => cam().select('all'));
    expect(first('camAlign', COMMANDS.find((c) => c.id === 'camAlign')!.anchor)).toBe('cam-align');
    expect(first('camDistribute', COMMANDS.find((c) => c.id === 'camDistribute')!.anchor)).toBe(
      'cam-align',
    );
    expect(first('camGroup', COMMANDS.find((c) => c.id === 'camGroup')!.anchor)).toBe('cam-group');
    expect(first('camUngroup', COMMANDS.find((c) => c.id === 'camUngroup')!.anchor)).toBe(
      'cam-group',
    );
  });

  it('names a selection with registration holes by its parts, and says nothing of the holes as parts', () => {
    cam().setTwoSided({});
    renderCam('props');
    const header = () => inWindow('props').getByTestId('cam-selected').textContent ?? '';
    // everything of a two-sided drawing: three parts and two holes – three, as the buttons count them
    act(() => cam().select('all'));
    expect(header()).toContain(t('cam.arrange.parts', { n: 3 }));
    expect(header()).not.toContain(t('cam.arrange.parts', { n: 5 }));
    expect(openAlignNotes(inWindow('props').getByTestId('cam-align')).textContent).toContain(
      t('cam.align.hint', { n: 3 }),
    );
    // one part with its holes ("everything" of a two-sided plate): the part, not "1 Teile"
    const [b1, c1] = [b, c];
    act(() => cam().select([b1, c1]));
    act(() => cam().removeSelection());
    act(() => cam().select('all'));
    expect(partsOf(items())).toHaveLength(1);
    expect(header()).toContain(describeItem(partsOf(items())[0]!));
    expect(header()).not.toContain(t('cam.arrange.parts', { n: 1 }));
    // nothing but the holes (the part is gone, they stay where they are): counted as they are, never "0 Teile"
    act(() =>
      useCam.setState((s) => ({
        project: {
          ...s.project!,
          items: s.project!.items.filter((i) => i.registration !== undefined),
        },
        selected: 'all',
      })),
    );
    expect(header()).toContain(t('cam.arrange.parts', { n: 2 }));
  });
});
