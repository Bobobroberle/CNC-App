// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { PER_PART_MAX } from '../src/lib/camOptions';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import { cleanupCam, inWindow, renderCam, resetCam } from './camHarness';
import { openPartsSingly } from './camPartsSingly';
import { cam, items, SMALL, VBIT } from './camToolsFixtures';

/**
 * The card "Auswahl" (`SelectionOptions`) as the window shows it, with the real store: for two parts or more ONE card in
 * the place of the blocks – the way round, the tabs, the relief, the side and the cutter of all of them at once, "verschieden"
 * where they differ, written to the parts each control applies to and to no other, one step of undo. The pure rules are
 * `camSelectionOptions.test.ts`; the block of a single contour (now in the fold "Konturen einzeln") is `camPartOptions.test.tsx`.
 */

const L = (x: number) => ({
  closed: true,
  points: [
    { x, y: 0 },
    { x: x + 40, y: 0 },
    { x: x + 40, y: 10 },
    { x: x + 10, y: 10 },
    { x: x + 10, y: 40 },
    { x, y: 40 },
  ],
});

const card = () => inWindow('props').getByTestId('cam-selection-options');
const queryCard = () => inWindow('props').queryByTestId('cam-selection-options');
const blocks = () => inWindow('props').queryAllByTestId('cam-part-options-of');
const tool = () => within(card()).getByTestId('cam-selection-tool') as HTMLSelectElement;
const direction = () => within(card()).getByTestId('cam-selection-direction') as HTMLSelectElement;
const tabsBox = () =>
  within(card()).getByRole('checkbox', { name: t('camChrome.props.selectionTabs') });
const choose = (select: HTMLElement, value: string) =>
  act(() => void fireEvent.change(select, { target: { value } }));
const mixedWord = t('camChrome.props.selectionMixed');

beforeEach(resetCam);
afterEach(cleanupCam);

/** Three holes cut through, one group (as the contours of a file or the circles of a row are) */
function holes() {
  cam().add([circle(20, 15, 4), circle(50, 15, 4), circle(80, 15, 4)]);
  cam().setItems(
    items().map((i) => i.id),
    { kind: 'inside' },
  );
  cam().select(items()[0]!.group);
  return items();
}

describe('several parts selected: one card, not one block each', () => {
  it('a group of three holes has ONE card named by the count in words, no block of a contour, the fold closed', () => {
    holes();
    renderCam('props');
    expect(card().getAttribute('data-count')).toBe('3');
    // the head says what the window's head says: a group of three contours
    expect(
      within(card()).getByText(
        t('camChrome.props.selectionOptions', { what: 'Gruppe aus 3 Konturen' }),
      ),
    ).toBeTruthy();
    expect(inWindow('props').getByRole('region', { name: 'Auswahl: Gruppe aus 3 Konturen' })).toBe(
      card(),
    );
    expect(blocks()).toHaveLength(0);
    expect(inWindow('props').queryByTestId('cam-part-options')).toBeNull();
    // the rows a hole has: tabs, way round, a cutter – a circle has no corner the cutter cannot reach, and nothing is two-sided
    expect(tabsBox()).toBeTruthy();
    expect(direction()).toBeTruthy();
    expect(tool()).toBeTruthy();
    expect(within(card()).queryByTestId('cam-selection-relief')).toBeNull();
    expect(within(card()).queryByTestId('cam-selection-side')).toBeNull();
    // none says "n of m": every row applies to all three
    expect(direction().title).toBe('');
    // the fold is there, closed: its blocks are not made
    const fold = within(card()).getByTestId('cam-parts-singly');
    expect(
      within(fold)
        .getByRole('button', { name: t('camChrome.props.selectionSingly') })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('a cutter chosen is the cutter of all three – one step of undo takes it back', () => {
    holes();
    renderCam('props');
    expect(tool().value).toBe('');
    choose(tool(), SMALL.id);
    expect(items().map((i) => i.toolId)).toEqual([SMALL.id, SMALL.id, SMALL.id]);
    expect(tool().value).toBe(SMALL.id);
    act(() => cam().undo());
    expect(items().map((i) => i.toolId)).toEqual([undefined, undefined, undefined]);
    expect(tool().value).toBe('');
    // the first option says what they are cut with where they name none
    expect(tool().options[0]!.textContent).toBe(
      t('cam.tools.likeDrawing', { tool: 'T3 Schaftfräser 6 mm, Ø 6,0' }),
    );
  });

  it('shows "verschieden" where the parts differ – a closed choice of its own – and a pick makes them all alike', () => {
    holes();
    cam().setItem(items()[1]!.id, { climb: true });
    renderCam('props');
    expect(direction().value).toBe('mixed');
    const shown = direction().options[direction().selectedIndex]!;
    expect(shown.textContent).toBe(mixedWord);
    expect(shown.disabled).toBe(true);
    choose(direction(), 'conventional');
    expect(items().map((i) => i.climb)).toEqual([false, false, false]);
    expect(direction().value).toBe('conventional');
    // "wie der Job" takes the own value away from all of them again
    choose(direction(), 'job');
    expect(items().map((i) => i.climb)).toEqual([undefined, undefined, undefined]);
    expect(direction().value).toBe('job');
    // (the "verschieden" option is gone with the difference)
    expect([...direction().options].some((o) => o.textContent === mixedWord)).toBe(false);
    // two picks of one control in a row are ONE step of undo (the same ids, the same field: `setItems` coalesces them), so
    // one undo goes back to what the parts were before the first – one own value among three
    act(() => cam().undo());
    expect(items().map((i) => i.climb)).toEqual([undefined, true, undefined]);
    expect(direction().value).toBe('mixed');
  });

  it('an engraving beside cuts: the way round applies to the cuts only, says so, and leaves the engraving alone', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
    const [a, b, c] = items();
    cam().setItem(c!.id, { kind: 'on' });
    cam().select(a!.group);
    renderCam('props');
    // two of three parts have a way round to choose
    expect(direction().title).toBe(t('camChrome.props.selectionSome', { n: 2, m: 3 }));
    expect(direction().getAttribute('aria-description')).toBe(direction().title);
    choose(direction(), 'conventional');
    expect(items().map((i) => i.climb)).toEqual([false, false, undefined]);
    // the tabs: the cuts, too – the engraving's switch is whatever it was
    const tabsOfEngraving = items()[2]!.tabs;
    fireEvent.click(tabsBox());
    expect(items()[2]!.tabs).toBe(tabsOfEngraving);
    expect(items()[0]!.tabs).toBe(false);
    expect(items()[1]!.tabs).toBe(false);
    expect(tabsBox().getAttribute('title')).toBe(
      t('camChrome.props.selectionSome', { n: 2, m: 3 }),
    );
    // the cutter applies to all three (an engraving is cut with one)
    expect(tool().title).toBe('');
    expect(b).toBeDefined();
  });

  it('the tabs are a switch with a third state: "verschieden" is indeterminate, a tap switches all on, the next all off', () => {
    holes();
    cam().setItem(items()[0]!.id, { tabs: false });
    renderCam('props');
    expect(tabsBox().getAttribute('aria-checked')).toBe('mixed');
    // a line under the switch says where tabs are set by hand – there is no "Stege einstellen" in the card
    expect(within(card()).getByTestId('cam-selection-tabs-note').textContent).toBe(
      t('camChrome.props.selectionTabsNote'),
    );
    expect(within(card()).queryByTestId('cam-tabs-open')).toBeNull();
    // a tap on the third state: all on – and no panel opens
    fireEvent.click(tabsBox());
    expect(items().map((i) => i.tabs)).toEqual([true, true, true]);
    expect(tabsBox().getAttribute('aria-checked')).toBe('true');
    expect(cam().tabsOpen).toBeNull();
    expect(inWindow('props').queryByTestId('cam-tabs')).toBeNull();
    // the next: all off, and the line goes with the tabs
    fireEvent.click(tabsBox());
    expect(items().map((i) => i.tabs)).toEqual([false, false, false]);
    expect(tabsBox().getAttribute('aria-checked')).toBe('false');
    expect(within(card()).queryByTestId('cam-selection-tabs-note')).toBeNull();
    // (two taps on one switch in a row are one step: the undo goes back to the three that differed)
    act(() => cam().undo());
    expect(items().map((i) => i.tabs)).toEqual([false, true, true]);
    expect(tabsBox().getAttribute('aria-checked')).toBe('mixed');
  });

  it('the relief goes to the parts that have corners, and to no other', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([L(60)]);
    cam().add([L(120)]);
    cam().select('all');
    renderCam('props');
    const relief = within(card()).getByTestId('cam-selection-relief') as HTMLSelectElement;
    // two of three have a notch
    expect(relief.title).toBe(t('camChrome.props.selectionSome', { n: 2, m: 3 }));
    choose(relief, 'dogbone');
    expect(items().map((i) => i.relief)).toEqual([null, 'dogbone', 'dogbone']);
    expect(relief.value).toBe('dogbone');
  });

  it('the side – a two-sided drawing – is chosen for the parts that are cut: "verschieden" where they differ', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().add([rectangle(120, 0, 160, 30)]);
    cam().setItem(items()[2]!.id, { kind: 'none' });
    cam().setTwoSided({ thickness: 12 });
    cam().select('all');
    renderCam('props');
    const side = within(card()).getByTestId('cam-selection-side') as HTMLSelectElement;
    expect(side.title).toBe(t('camChrome.props.selectionSome', { n: 2, m: 3 }));
    expect(side.value).toBe('front');
    choose(side, 'back');
    const parts = items().filter((i) => i.registration === undefined);
    expect(parts.map((i) => i.side)).toEqual(['back', 'back', 'front']);
    // "verschieden" needs a difference between the two that are cut: make one
    act(() => cam().setItem(parts[0]!.id, { side: 'front' }));
    expect(side.value).toBe('mixed');
    expect(side.options[side.selectedIndex]!.textContent).toBe(mixedWord);
  });

  it('the cutter of a set lists the cutters that fit every part – a V-bit only where it fits all – and says "verschieden" for different ones', () => {
    holes();
    renderCam('props');
    const option = (id: string) => [...tool().options].find((o) => o.value === id)!;
    // a hole cut through is cut with a flat cutter only: the V-bit is listed, closed, with its reason
    expect(option(VBIT.id).disabled).toBe(true);
    expect(option(VBIT.id).textContent).toContain(t('cam.tools.kindOnly'));
    expect(option(SMALL.id).disabled).toBe(false);
    // different cutters on the parts: "verschieden"
    act(() => cam().setItem(items()[0]!.id, { toolId: SMALL.id }));
    expect(tool().value).toBe('mixed');
    expect(tool().options[tool().selectedIndex]!.textContent).toBe(mixedWord);
  });
});

describe('the names, the quick search and the room', () => {
  it('every control of the card has a name that no other control of the workspace has – the bar keeps "Werkzeug der Auswahl"', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([L(60)]);
    cam().setTwoSided({ thickness: 12 });
    cam().select('all');
    renderCam('props');
    const mine = [
      t('camChrome.props.selectionSide'),
      t('camChrome.props.selectionTabs'),
      t('camChrome.props.selectionDirection'),
      t('camChrome.props.selectionRelief'),
      t('camChrome.props.selectionTool'),
    ];
    const controls = () => [
      ...screen.queryAllByRole('combobox'),
      ...screen.queryAllByRole('checkbox'),
    ];
    for (const name of mine) {
      expect(
        controls().filter((c) => c.getAttribute('aria-label') === name),
        name,
      ).toHaveLength(1);
    }
    // the bar's select of the same parts is another element with another name
    const bar = screen.getByRole('combobox', { name: t('camChrome.bar.toolOfSelection') });
    expect(bar).not.toBe(tool());
    expect(t('camChrome.props.selectionTool')).not.toBe(t('camChrome.bar.toolOfSelection'));
    // no two controls of the workspace share a name
    const names = controls()
      .map((c) => c.getAttribute('aria-label') ?? '')
      .filter((n) => n !== '');
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps the anchors of the quick search: the cutter select and, for the tabs, the switch (there is no button for them)', () => {
    holes();
    renderCam('props');
    expect(tool().getAttribute('data-find')).toBe('cam-part-tool');
    expect(tabsBox().closest('[data-find]')!.getAttribute('data-find')).toBe('cam-tabs-open');
  });

  it('one part selected: the block of the part, unchanged – no card', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().select(items()[1]!.group);
    renderCam('props');
    expect(queryCard()).toBeNull();
    expect(blocks()).toHaveLength(1);
    expect(
      inWindow('props').getByRole('combobox', { name: t('cam.direction', { n: 2 }) }),
    ).toBeTruthy();
    expect(inWindow('props').getByTestId('cam-tabs-open')).toBeTruthy();
    // …and the card appears with the second part, and the block goes
    act(() => cam().select([items()[0]!.group, items()[1]!.group]));
    expect(card().getAttribute('data-count')).toBe('2');
    expect(blocks()).toHaveLength(0);
    // nothing, or a registration hole alone: no card
    act(() => cam().select(null));
    expect(queryCard()).toBeNull();
  });

  it('shows no card where no control applies to any part – engravings, and a tool list that has no choice', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().setItems(
      items().map((i) => i.id),
      { kind: 'on' },
    );
    cam().select('all');
    // one cutter in the list: nothing to choose – and an engraving has no tabs, no way round, no corners
    useWorkshop.setState({ tools: [SMALL] });
    renderCam('props');
    expect(queryCard()).toBeNull();
    expect(inWindow('props').queryByTestId('cam-part-options')).toBeNull();
    // …with a second cutter in the list there is a choice, and the card is there for the cutter alone
    act(() => useWorkshop.setState({ tools: [SMALL, VBIT] }));
    expect(within(card()).getByTestId('cam-selection-tool')).toBeTruthy();
    expect(within(card()).queryByTestId('cam-selection-direction')).toBeNull();
    expect(within(card()).queryByRole('checkbox')).toBeNull();
  });
});

describe('the contours one by one', () => {
  it('the fold "Konturen einzeln" opens the blocks of the contours – and remembers it, mounted only while open', () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
    cam().select(items()[0]!.group);
    renderCam('props');
    expect(blocks()).toHaveLength(0);
    openPartsSingly();
    expect(blocks()).toHaveLength(3);
    // the contour's own controls keep their names; the card's are other ones
    expect(
      inWindow('props').getByRole('combobox', { name: t('cam.direction', { n: 2 }) }),
    ).toBeTruthy();
    expect(useUi.getState().depth.camPartsSingly).toBe('more');
    // a tap on its trigger closes it and the blocks are gone from the page
    const trigger = within(card()).getByRole('button', {
      name: t('camChrome.props.selectionSingly'),
    });
    act(() => void fireEvent.click(trigger));
    expect(useUi.getState().depth.camPartsSingly).toBe('simple');
    expect(blocks()).toHaveLength(0);
  });

  it("stays open while the panel of a contour's tabs is, and the tabs by hand: it would leave them with no way to end them", () => {
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
    cam().select(items()[0]!.group);
    renderCam('props');
    expect(blocks()).toHaveLength(0);
    // the fold is closed – and a panel opens (the strip's, the table's, a search): the fold opens for it
    act(() => cam().openTabs(items()[1]!.id));
    expect(blocks()).toHaveLength(2);
    expect(inWindow('props').getByTestId('cam-tabs')).toBeTruthy();
    // the panel's own button ends it – and the fold is as it was kept: closed
    act(() => void fireEvent.click(inWindow('props').getByTestId('cam-tabs-close')));
    expect(cam().tabsOpen).toBeNull();
    expect(blocks()).toHaveLength(0);
    // tabs by hand are the same
    act(() => cam().setPlacing(items()[0]!.id));
    expect(inWindow('props').getByTestId('cam-tabs')).toBeTruthy();
    act(() => cam().setPlacing(null));
    act(() => cam().closeTabs());
    expect(blocks()).toHaveLength(0);
  });

  it(`more than ${PER_PART_MAX} contours of one group have no fold – one sentence says the way`, () => {
    const many = Array.from({ length: PER_PART_MAX + 1 }, (_, k) =>
      rectangle(k * 50, 0, k * 50 + 40, 30),
    );
    cam().add(many);
    cam().select(items()[0]!.group);
    renderCam('props');
    expect(card().getAttribute('data-count')).toBe(String(PER_PART_MAX + 1));
    expect(within(card()).queryByTestId('cam-parts-singly')).toBeNull();
    expect(within(card()).getByTestId('cam-selection-apart').textContent).toBe(
      t('camChrome.props.selectionApart'),
    );
    expect(blocks()).toHaveLength(0);
    // the line under the tabs says "one part" – there is no fold to point to
    expect(within(card()).getByTestId('cam-selection-tabs-note').textContent).toBe(
      t('camChrome.props.selectionTabsNoteApart'),
    );
    // exactly PER_PART_MAX is the fold
    act(() => {
      cam().clear();
      cam().add(many.slice(0, PER_PART_MAX));
      cam().select(items()[0]!.group);
    });
    expect(within(card()).getByTestId('cam-parts-singly')).toBeTruthy();
    expect(within(card()).queryByTestId('cam-selection-apart')).toBeNull();
  });

  it('several groups: the card and the sentence – no fold, whatever the number', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().select('all');
    renderCam('props');
    expect(within(card()).queryByTestId('cam-parts-singly')).toBeNull();
    expect(within(card()).getByTestId('cam-selection-apart')).toBeTruthy();
  });
});
