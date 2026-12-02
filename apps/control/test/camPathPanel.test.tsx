// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { DEFAULT_TOOLS } from '@lowrider/workshop';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { COMMANDS } from '../src/lib/commands';
import { useCam } from '../src/store/cam';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import {
  closeWindows,
  inWindow,
  renderCam,
  resetChrome,
  showDrawer,
  stubObservers,
} from './camHarness';
import { SMALL } from './camToolsFixtures';

/**
 * The panels of the toolpath options in the layout of the chrome: the way a pocket is entered, how a hole is drilled and the
 * place in the order are folds of the card of the selection – the tab "Teil" of the window "Eigenschaften", for the one part
 * that is selected (`renderCam('props')`); the mark of the place in the order is in the row of the part (window "Teile");
 * what is cut differently, or not at all, is in the window "Probleme"; the drawing's defaults of the corners and the route are
 * under "Erweitert" on the tab "Zeichnung". Windows are exclusive, so a test that reads two switches (`showDrawer`) and looks the
 * elements up again. (This file keeps its own scene.)
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
/** The tab "Teil" of the properties, switched to (a window of the list or the problems was open before) */
const props = () => {
  showDrawer('props');
  return inWindow('props');
};
/** The marks of the places in the order, in the rows of the list (window "Teile") */
const badges = () => {
  showDrawer('parts');
  return inWindow('parts').queryAllByTestId('cam-order-badge');
};
const field = (name: string) => props().getByRole('textbox', { name }) as HTMLInputElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe('the panels of the toolpath options', () => {
  beforeEach(() => {
    cam().close();
    cam().setPlacing(null);
    cam().closeTabs();
    useJob.getState().unload();
    useFlip.getState().cancel();
    cam().setSettings({
      toolId: 't2',
      depth: 6,
      stepdown: 3,
      rampAngle: 5,
      routeShort: true,
      tabs: { count: 4, width: 6, height: 2, avoidCorners: true },
    });
    useUi.getState().setDepth('camPath', 'simple');
    useUi.getState().setDepth('camOrder', 'simple');
    openCam();
    stubObservers();
    closeWindows();
    resetChrome();
  });
  afterEach(() => {
    cleanup();
    // (a case that gave the workshop a cutter of its own must not leave it to the next)
    useWorkshop.setState({ tools: DEFAULT_TOOLS.map((x) => ({ ...x })) });
  });

  it('"Eintauchen" is there for the one pocket that is selected: three ways, a hint for each, the hole of the helix', () => {
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam('props');
    const fold = props().getByTestId('cam-path');
    expect(fold.getAttribute('data-find')).toBe('cam-path-entry');
    // folded away until it is wanted – and open again as it was left
    expect(useUi.getState().depth.camPath).toBe('simple');
    fireEvent.click(within(fold).getByRole('button', { name: t('cam.path.entryTitle') }));
    expect(useUi.getState().depth.camPath).toBe('more');
    const ramp = props().getByTestId('cam-entry-ramp');
    expect(ramp.getAttribute('aria-pressed')).toBe('true');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(t('cam.path.rampNote'));
    expect(props().queryByTestId('cam-helix-note')).toBeNull();
    // the choice is the drawing's: one step, and the hint follows it
    fireEvent.click(props().getByTestId('cam-entry-helix'));
    expect(items()[0]!.entry).toBe('helix');
    expect(props().getByTestId('cam-entry-helix').getAttribute('aria-pressed')).toBe('true');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(t('cam.path.helixNote'));
    // the field shows what an empty one takes, and the range with the cutter's numbers (6 mm: 9, 6.5 … 12)
    const hole = field(t('cam.path.helixDiameter'));
    expect(hole.placeholder).toBe('9');
    expect(props().getByTestId('cam-helix-note').textContent).toBe(
      t('cam.path.helixDiameterNote', { usual: '9', least: '6,5', most: '12' }),
    );
    type(hole, '8');
    expect(items()[0]!.helixDiameter).toBe(8);
    type(hole, '');
    expect(items()[0]!.helixDiameter).toBeUndefined();
    // straight down says what it risks
    fireEvent.click(props().getByTestId('cam-entry-plunge'));
    expect(items()[0]!.entry).toBe('plunge');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(t('cam.path.plungeNote'));
    expect(props().queryByTestId('cam-helix-note')).toBeNull();
    // back to the ramp: no key
    fireEvent.click(props().getByTestId('cam-entry-ramp'));
    expect('entry' in items()[0]!).toBe(false);
  });

  it('"Bohren in Stufen" is there for a hole: the step, and the retract only with a step', () => {
    cam().add([circle(30, 20, 6)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'drill', tabs: false }));
    renderCam('props');
    const fold = props().getByTestId('cam-path');
    expect(fold.getAttribute('data-find')).toBe('cam-path-peck');
    fireEvent.click(within(fold).getByRole('button', { name: t('cam.path.peckTitle') }));
    const peck = field(t('cam.path.peck'));
    const retract = field(t('cam.path.peckRetract'));
    expect(peck.placeholder).toBe(t('cam.path.off'));
    expect(retract.placeholder).toBe(t('cam.path.fullRetract'));
    // no step: the retract cannot be typed, and says why on a tap
    expect(retract.disabled).toBe(true);
    expect(retract.closest('[data-reason]')!.getAttribute('data-reason')).toBe(
      t('cam.path.peckRetractNeedsPeck'),
    );
    expect(retract.getAttribute('aria-description')).toBe(t('cam.path.peckRetractNeedsPeck'));
    expect(props().getByTestId('cam-peck-note').textContent).toBe(
      t('cam.path.peckNote', { min: '0,05' }),
    );
    type(peck, '2');
    expect(items()[0]!.peck).toBe(2);
    expect(field(t('cam.path.peckRetract')).disabled).toBe(false);
    type(field(t('cam.path.peckRetract')), '1,5');
    expect(items()[0]!.peckRetract).toBe(1.5);
    // emptied: straight through again, and the retract goes with it
    type(field(t('cam.path.peck')), '');
    expect(items()[0]!.peck).toBeUndefined();
    expect(items()[0]!.peckRetract).toBeUndefined();
  });

  it('is not there for what has no choice, for several parts, or for a hole of the registration', () => {
    cam().add([rectangle(0, 0, 60, 40), rectangle(80, 0, 60, 40)]);
    act(() => cam().ungroup());
    renderCam('props');
    // outlines: nothing to choose
    act(() => cam().select(items()[0]!.group));
    expect(props().queryByTestId('cam-path')).toBeNull();
    // two pockets selected: no panel (it is for the one part)
    act(() => {
      for (const i of items()) cam().setItem(i.id, { kind: 'pocket', tabs: false });
      cam().select([items()[0]!.group, items()[1]!.group]);
    });
    expect(props().queryByTestId('cam-path')).toBeNull();
    act(() => cam().select(items()[1]!.group));
    expect(props().queryByTestId('cam-path')).not.toBeNull();
  });

  it('"Ecken meiden" is in the panel of the tabs – automatic only – with the hint, and a part\'s own choice is marked', () => {
    cam().addSketch({ type: 'rect', w: 100, h: 60, r: 0 });
    renderCam('props');
    fireEvent.click(props().getByTestId('cam-tabs-open'));
    const box = () =>
      within(props().getByTestId('cam-tabs')).getByRole('checkbox', {
        name: t('cam.tabAvoidOf', { n: 1 }),
      });
    expect(box().getAttribute('aria-checked')).toBe('true');
    expect(props().getByTestId('cam-tabs-avoid').textContent).toContain(t('cam.tabAvoidNote'));
    // off for this part: its own choice, said by the mark
    fireEvent.click(box());
    expect(items()[0]!.tabSpec).toEqual({ mode: 'auto', avoidCorners: false });
    expect(box().getAttribute('aria-checked')).toBe('false');
    expect(props().getByTestId('cam-tabs-avoid').textContent).toContain(
      t('depth.deviates', { value: t('cam.tabAvoidOn') }),
    );
    // on again: it is what the drawing says, no choice of its own
    fireEvent.click(box());
    expect(items()[0]!.tabSpec).toBeUndefined();
    // an explicit choice that says what the drawing's default says is no deviation (the default may have moved since)
    act(() => cam().setSettings({ tabs: { ...cam().settings.tabs, avoidCorners: false } }));
    fireEvent.click(box());
    expect(items()[0]!.tabSpec).toEqual({ mode: 'auto', avoidCorners: true });
    expect(props().getByTestId('cam-tabs-avoid').textContent).toContain(
      t('depth.deviates', { value: t('cam.tabAvoidOff') }),
    );
    act(() => cam().setSettings({ tabs: { ...cam().settings.tabs, avoidCorners: true } }));
    expect(box().getAttribute('aria-checked')).toBe('true');
    expect(props().getByTestId('cam-tabs-avoid').textContent).not.toContain(
      t('depth.deviates', { value: t('cam.tabAvoidOn') }),
    );
    act(() => cam().setTabs(items()[0]!.id, { avoidCorners: undefined }));
    // by hand there is nothing to move – the box stays (the buttons below it must not move between the two modes),
    // closed, with its reason, and the part keeps its value
    fireEvent.click(props().getByTestId('cam-tabs-manual'));
    expect(props().queryByTestId('cam-tabs-avoid')).not.toBeNull();
    expect(box().hasAttribute('data-disabled')).toBe(true);
    expect(props().getByTestId('cam-tabs-avoid').textContent).toContain(t('cam.tabAvoidByHand'));
    fireEvent.click(box());
    expect(items()[0]!.tabSpec!.avoidCorners).toBeUndefined();
    fireEvent.click(props().getByTestId('cam-tabs-auto'));
    expect(box().hasAttribute('data-disabled')).toBe(false);
  });

  it('leads the quick search to something that is there – with nothing drawn, with a pocket, with a hole', () => {
    const ids = [
      'tabsAvoid',
      'camRoute',
      'camEntry',
      'camHelix',
      'camPeck',
      'camOrder',
      'camOrderReset',
    ];
    const first = (id: string) =>
      COMMANDS.find((c) => c.id === id)!.anchor.find(
        (anchor) => document.querySelector(`[data-find~="${anchor}"]`) !== null,
      ) ?? `${id}: nothing`;
    // an empty drawing: the panels of a part are not there, the places that always are are – the drawing's tab (the defaults
    // under "Erweitert") and the hint line, which is mounted whatever is drawn: every chain ends in one
    cam().close();
    openCam();
    const view = renderCam(null);
    const there = (id: string) => first(id);
    expect(there('tabsAvoid')).toBe('cam-avoid-default');
    expect(there('camRoute')).toBe('cam-route');
    for (const id of ['camEntry', 'camHelix', 'camPeck', 'camOrder', 'camOrderReset']) {
      expect(there(id), id).toBe('cam-frame');
    }
    view.unmount();
    cleanup();
    // a pocket selected alone: its way in is there, the hole's is not (the chain ends at the sentence beside it), the order is
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam(null);
    expect(first('camEntry')).toBe('cam-path-entry');
    expect(first('camHelix')).toBe('cam-path-entry');
    expect(first('camPeck')).toBe('cam-frame');
    expect(first('camOrder')).toBe('cam-order');
    // (nothing is numbered: the number that takes every number away is the same card, which the chain leads to)
    expect(first('camOrderReset')).toBe('cam-order');
    // a hole: the other way round
    act(() => cam().setItem(items()[0]!.id, { kind: 'drill' }));
    expect(first('camPeck')).toBe('cam-path-peck');
    expect(first('camEntry')).toBe('cam-frame');
    // every entry of the table has the words it is found by, in both languages
    for (const id of ids) {
      expect(
        COMMANDS.find((c) => c.id === id),
        id,
      ).toBeDefined();
    }
  });

  it('has the drawing\'s defaults under "Erweitert": tabs off the corners, shorter travel', () => {
    cam().addSketch({ type: 'rect', w: 100, h: 60, r: 0 });
    renderCam('drawing');
    const avoid = inWindow('drawing').getByTestId('cam-avoid-default');
    const route = inWindow('drawing').getByTestId('cam-route');
    expect(avoid.getAttribute('aria-checked')).toBe('true');
    expect(route.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(avoid);
    expect(cam().settings.tabs.avoidCorners).toBe(false);
    fireEvent.click(route);
    expect(cam().settings.routeShort).toBe(false);
    expect(inWindow('drawing').getByText(t('cam.routeShortNote'))).not.toBeNull();
    fireEvent.click(route);
    expect(cam().settings.routeShort).toBe(true);
  });

  it('"Reihenfolge": where the part comes, earlier and later, automatic, and every number gone', () => {
    cam().add([circle(20, 20, 6), circle(80, 20, 6), circle(140, 20, 6)]);
    act(() => {
      cam().ungroup();
      for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
      cam().select(items()[1]!.group);
    });
    renderCam('props');
    const fold = props().getByTestId('cam-order');
    expect(fold.getAttribute('data-find')).toBe('cam-order');
    fireEvent.click(within(fold).getByRole('button', { name: t('cam.order.title') }));
    expect(props().getByTestId('cam-order-place').textContent).toBe(
      t('cam.order.place', { n: 2, m: 3, kind: t('cam.order.kinds.drill') }),
    );
    // no number yet: nothing to give back, and no badge in any row
    expect((props().getByTestId('cam-order-auto') as HTMLButtonElement).disabled).toBe(true);
    expect(badges()).toHaveLength(0);
    // (the card is as tall with the first number as without: the count and the way back are there, closed, with no number)
    expect(props().getByTestId('cam-order-counted').textContent).toBe(t('cam.order.countedNone'));
    expect((props().getByTestId('cam-order-reset') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(props().getByTestId('cam-order-earlier'));
    expect(props().getByTestId('cam-order-place').textContent).toBe(
      t('cam.order.place', { n: 1, m: 3, kind: t('cam.order.kinds.drill') }),
    );
    // the first cannot go earlier – and says why on a tap
    expect((props().getByTestId('cam-order-earlier') as HTMLButtonElement).disabled).toBe(true);
    // every part of the kind has its place now: a small number in its row, in the head of the row (no row grows)
    const shown = badges();
    expect(shown.map((b) => b.textContent)).toEqual([
      `${t('cam.order.badge', { n: 2 })}${t('cam.order.badgeLabel', { n: 2 })}`,
      `${t('cam.order.badge', { n: 1 })}${t('cam.order.badgeLabel', { n: 1 })}`,
      `${t('cam.order.badge', { n: 3 })}${t('cam.order.badgeLabel', { n: 3 })}`,
    ]);
    for (const b of shown) expect(b.closest('.cam-head')).not.toBeNull();
    expect(props().getByTestId('cam-order-counted').textContent).toBe(
      t('cam.order.counted', { n: 3 }),
    );
    // later; then the part back to the route
    fireEvent.click(props().getByTestId('cam-order-later'));
    expect(items()[1]!.seq).toBe(1);
    fireEvent.click(props().getByTestId('cam-order-auto'));
    expect(items()[1]!.seq).toBeUndefined();
    expect(badges()).toHaveLength(2);
    // every number gone, in one tap
    fireEvent.click(props().getByTestId('cam-order-reset'));
    expect(items().every((i) => i.seq === undefined)).toBe(true);
    expect(badges()).toHaveLength(0);
    expect((props().getByTestId('cam-order-reset') as HTMLButtonElement).disabled).toBe(true);
    expect(props().getByTestId('cam-order-counted').textContent).toBe(t('cam.order.countedNone'));
  });

  it('says in a row the place the program really cuts a part at – and the wish beside it where that is not met', () => {
    // an outer plate and one inside it: whatever is wished, the inner one is cut first
    cam().add([rectangle(0, 0, 100, 100), rectangle(30, 30, 20, 20)]);
    act(() => {
      cam().ungroup();
      for (const i of items()) cam().setItem(i.id, { kind: 'outside', tabs: false });
      expect(cam().moveInOrder(items()[0]!.id, -1)).toBe(true);
    });
    // the numbers written are the wishes: the outer plate 1, the inner one 2 – the program cuts them the other way round
    expect(items().map((i) => i.seq)).toEqual([0, 1]);
    expect(cam().cutOrder[items()[0]!.id]!.n).toBe(2);
    renderCam('parts');
    const text = (b: HTMLElement) => b.textContent;
    const shown = badges();
    // "Nr. 2 (Wunsch 1)" for the outer plate: where it is cut, and what was asked for – never the wish as its place
    expect(shown.map(text)).toEqual([
      `${t('cam.order.badgeWish', { n: 2, w: 1 })}${t('cam.order.badgeWishLabel', { n: 2, w: 1 })}`,
      `${t('cam.order.badgeWish', { n: 1, w: 2 })}${t('cam.order.badgeWishLabel', { n: 1, w: 2 })}`,
    ]);
    expect(shown[0]!.textContent).not.toContain(t('cam.order.badgeLabel', { n: 1 }));
    // a part that is not cut (hidden) has no place at all: the wish alone, and the words say it is not cut
    act(() => cam().setHidden(items()[0]!.id, true));
    const hidden = badges()[0]!;
    expect(hidden.textContent).toBe(
      `${t('cam.order.badgeIdle', { w: 1 })}${t('cam.order.badgeIdleLabel', { w: 1 })}`,
    );
    expect(hidden.getAttribute('title')).toBe(t('cam.order.badgeIdleLabel', { w: 1 }));
  });

  it('a gap in the numbers is no wish for a later place: the others read as they are cut, with no "Wunsch"', () => {
    cam().add([20, 60, 100, 140, 180, 220].map((x) => circle(x, 20, 6)));
    act(() => {
      cam().ungroup();
      for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
      // the whole rank numbered 0…5, one move; then the part with the number 2 given back to the route
      cam().moveInOrder(items()[2]!.id, -1);
      expect(items().map((i) => i.seq)).toEqual([0, 2, 1, 3, 4, 5]);
      cam().clearOrder(items()[1]!.id);
    });
    expect(items().map((i) => i.seq)).toEqual([0, undefined, 1, 3, 4, 5]);
    renderCam('parts');
    const shown = badges();
    // the numbers 3, 4, 5 are cut at the places 3, 4, 5 (the part without a number comes last): all as asked
    const cut = [1, 2, 3, 4, 5];
    expect(shown.map((b) => b.textContent)).toEqual(
      cut.map((n) => `${t('cam.order.badge', { n })}${t('cam.order.badgeLabel', { n })}`),
    );
    expect(cam().cutOrder[items()[1]!.id]!.n).toBe(6);
    // the same after the kind of a numbered part changed (its number is dropped): the rest still read as cut
    act(() => cam().setItem(items()[0]!.id, { kind: 'on' }));
    const after = badges().map((b) => b.textContent);
    expect(after).toEqual(
      [1, 2, 3, 4].map((n) => `${t('cam.order.badge', { n })}${t('cam.order.badgeLabel', { n })}`),
    );
    // and after a numbered part is hidden: not cut, so the wish alone – the others close up
    act(() => cam().setHidden(items()[2]!.id, true));
    const texts = badges().map((b) => b.textContent);
    expect(texts.filter((x) => x!.includes(t('cam.order.badgeIdleLabel', { w: 1 })))).toHaveLength(
      1,
    );
    expect(texts.filter((x) => x!.includes('Wunsch ') && !x!.startsWith('Wunsch'))).toEqual([]);
  });

  /** The lines "Schnitt a–b von m (…)" of the group block, one per kind of cut the group has parts in */
  const groupLines = () =>
    props()
      .queryAllByTestId('cam-order-group-place')
      .map((p) => p.textContent);
  const groupButton = (which: 'earlier' | 'later' | 'auto') =>
    props().getByTestId(`cam-order-group-${which}`) as HTMLButtonElement;
  const openOrder = () => {
    const fold = props().getByTestId('cam-order');
    if (useUi.getState().depth.camOrder !== 'more') {
      fireEvent.click(within(fold).getByRole('button', { name: t('cam.order.title') }));
    }
    return fold;
  };
  /** A part alone, a group of two parts, a part alone – all holes, cut in this order by route; the group is selected */
  const holesWithGroup = () => {
    cam().add([circle(20, 20, 6)]);
    cam().add([circle(80, 20, 6), circle(140, 20, 6)]);
    cam().add([circle(200, 20, 6)]);
    act(() => {
      for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
      cam().select(items()[1]!.group);
    });
  };

  it('a group of several parts is one block of the order: its places, earlier and later as a whole, automatic', () => {
    holesWithGroup();
    renderCam('props');
    // (nothing of the block is worked out while the fold is closed)
    expect(props().queryByTestId('cam-order-group-places')).toBeNull();
    const fold = openOrder();
    // the places of its two holes among the four, read from the program – no single part's place, no single part's buttons
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 2, b: 3, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(props().queryByTestId('cam-order-place')).toBeNull();
    expect(props().queryByTestId('cam-order-earlier')).toBeNull();
    expect(within(fold).getByText(t('cam.order.groupNote'))).not.toBeNull();
    // the names of the block's buttons are their own – the single part's are not in the page
    expect(groupButton('earlier').getAttribute('aria-label')).toBe(
      t('cam.order.groupEarlierLabel'),
    );
    expect(groupButton('later').getAttribute('aria-label')).toBe(t('cam.order.groupLaterLabel'));
    expect(groupButton('auto').getAttribute('aria-label')).toBe(t('cam.order.groupAutoLabel'));
    // no number yet: nothing to give back
    expect(groupButton('auto').disabled).toBe(true);
    expect(badges()).toHaveLength(0);
    // earlier: the block is first of the four now – the first cannot go earlier (closed, with its reason)
    fireEvent.click(groupButton('earlier'));
    expect(items().map((i) => i.seq)).toEqual([2, 0, 1, 3]);
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 1, b: 2, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(groupButton('earlier').disabled).toBe(true);
    expect(groupButton('earlier').getAttribute('data-reason')).toBe(t('cam.order.groupFirst'));
    expect(groupButton('later').disabled).toBe(false);
    expect(groupButton('later').getAttribute('data-reason')).toBeNull();
    expect(groupButton('auto').disabled).toBe(false);
    expect(props().getByTestId('cam-order-counted').textContent).toBe(
      t('cam.order.counted', { n: 4 }),
    );
    // later, twice: past the hole before it, past the one behind – one step each, then it is the last
    fireEvent.click(groupButton('later'));
    fireEvent.click(groupButton('later'));
    expect(items().map((i) => i.seq)).toEqual([0, 2, 3, 1]);
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 3, b: 4, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(groupButton('later').disabled).toBe(true);
    expect(groupButton('later').getAttribute('data-reason')).toBe(t('cam.order.groupLast'));
    // back to the route: the numbers of the block's parts go, the others keep theirs
    fireEvent.click(groupButton('auto'));
    expect(items().map((i) => i.seq)).toEqual([0, undefined, undefined, 1]);
    expect(groupButton('auto').disabled).toBe(true);
    expect(groupButton('auto').getAttribute('data-reason')).toBe(t('cam.order.groupNoNumber'));
    // the way back for every number is still the card's own
    fireEvent.click(props().getByTestId('cam-order-reset'));
    expect(items().every((i) => i.seq === undefined)).toBe(true);
  });

  it('says a group’s places once for every kind of cut it has parts in – one place where it has one cut part there', () => {
    // the group: a hole and a pocket; beside it a hole alone and a pocket alone
    cam().add([circle(20, 20, 6)]);
    cam().add([circle(80, 20, 6), rectangle(120, 0, 40, 30)]);
    cam().add([rectangle(180, 0, 40, 30)]);
    act(() => {
      const [a, g1, g2, p] = items();
      cam().setItem(a!.id, { kind: 'drill', tabs: false });
      cam().setItem(g1!.id, { kind: 'drill', tabs: false });
      cam().setItem(g2!.id, { kind: 'pocket', tabs: false });
      cam().setItem(p!.id, { kind: 'pocket', tabs: false });
      cam().select(g1!.group);
    });
    renderCam('props');
    openOrder();
    // the holes first, then the pockets (the kinds follow each other as ever); the group's hole is the second of two holes,
    // its pocket the first of two pockets
    expect(groupLines()).toEqual([
      t('cam.order.place', { n: 2, m: 2, kind: t('cam.order.kinds.drill') }),
      t('cam.order.place', { n: 1, m: 2, kind: t('cam.order.kinds.pocket') }),
    ]);
    // it can go earlier among the holes (and later among the pockets), so both buttons are open
    expect(groupButton('earlier').disabled).toBe(false);
    expect(groupButton('later').disabled).toBe(false);
    // one tap moves it in both: the hole is first of the holes now, the pocket still first (it could not go earlier there)
    fireEvent.click(groupButton('earlier'));
    expect(groupLines()).toEqual([
      t('cam.order.place', { n: 1, m: 2, kind: t('cam.order.kinds.drill') }),
      t('cam.order.place', { n: 1, m: 2, kind: t('cam.order.kinds.pocket') }),
    ]);
    // both are first now: earlier is closed with its reason
    expect(groupButton('earlier').disabled).toBe(true);
  });

  it('names the side where a group is cut on both sides in one kind of cut', () => {
    cam().add([rectangle(0, 0, 100, 60)]);
    act(() => cam().ungroup());
    cam().add([circle(20, 20, 6), circle(80, 20, 6)]);
    act(() => {
      cam().setTwoSided({ thickness: 12 });
      const [, h1, h2] = items();
      cam().setItem(h1!.id, { kind: 'drill', tabs: false });
      cam().setItem(h2!.id, { kind: 'drill', tabs: false, side: 'back' });
      cam().select(h1!.group);
    });
    renderCam('props');
    openOrder();
    const kind = t('cam.order.kinds.drill');
    expect(groupLines()).toEqual([
      t('cam.order.place', { n: 1, m: 1, kind: `${kind}, ${t('cam.order.sides.front')}` }),
      t('cam.order.place', { n: 1, m: 1, kind: `${kind}, ${t('cam.order.sides.back')}` }),
    ]);
    // each is alone on its side: the block cannot move
    expect(groupButton('earlier').disabled).toBe(true);
    expect(groupButton('later').disabled).toBe(true);
  });

  it('says so when no part of the group is cut – and its buttons are closed, with that reason', () => {
    holesWithGroup();
    act(() => {
      for (const i of items().filter((x) => x.group === items()[1]!.group)) {
        cam().setItem(i.id, { kind: 'none' });
      }
    });
    renderCam('props');
    openOrder();
    expect(groupLines()).toEqual([t('cam.order.groupNone')]);
    expect(groupButton('earlier').disabled).toBe(true);
    expect(groupButton('earlier').getAttribute('data-reason')).toBe(t('cam.order.groupNone'));
    expect(groupButton('later').disabled).toBe(true);
    expect(groupButton('later').getAttribute('data-reason')).toBe(t('cam.order.groupNone'));
    expect(groupButton('auto').disabled).toBe(true);
    expect(groupButton('auto').getAttribute('data-reason')).toBe(t('cam.order.groupNoNumber'));
  });

  it('says so where the parts of the group are cut apart – and the next move closes the block up', () => {
    holesWithGroup();
    // a hole alone goes past the first hole of the group: A is cut between the group's two holes
    act(() => cam().moveInOrder(items()[0]!.id, 1));
    renderCam('props');
    openOrder();
    // the group's places, first to last, hold three cuts for its two parts: said, below the buttons
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 1, b: 3, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(props().getByTestId('cam-order-group-apart').textContent).toBe(
      t('cam.order.groupApart'),
    );
    // it is the first unit: earlier is closed; later puts A in front of it and closes the group up
    expect(groupButton('earlier').disabled).toBe(true);
    fireEvent.click(groupButton('later'));
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 2, b: 3, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(props().queryByTestId('cam-order-group-apart')).toBeNull();
  });

  it('says what the cutters do to a group instead of promising a block – where its parts are cut with different cutters', () => {
    holesWithGroup();
    renderCam('props');
    const fold = openOrder();
    // one cutter for all: the promise of a block (and no word of cutters)
    expect(within(fold).getByText(t('cam.order.groupNote'))).not.toBeNull();
    expect(props().queryByTestId('cam-order-group-cutters')).toBeNull();
    // the group's first hole is cut with the 2 mm cutter T5, the drawing's is the ball cutter T2 (mounted first: A, the group's
    // other hole and B are its): the library cuts a kind cutter by cutter, so the T5 hole is cut last whatever the numbers
    useWorkshop.setState({ tools: [...DEFAULT_TOOLS, { ...SMALL }] });
    act(() => cam().setItem(items()[1]!.id, { toolId: 'f2' }));
    // by hand: A 1, the group's other hole 2, B 3, then the T5 hole 4 – the group is cut at 2 to 4 with two parts
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 2, b: 4, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(props().getByTestId('cam-order-group-cutters').textContent).toBe(
      t('cam.order.groupCutters', { kind: t('cam.order.kinds.drill') }),
    );
    // no promise: not "rückt als Block", and no "the next move closes it up" – though the places are apart
    expect(within(fold).queryByText(t('cam.order.groupNote'))).toBeNull();
    expect(props().queryByTestId('cam-order-group-apart')).toBeNull();
    // a move is still possible (the block goes before A) and does not change that: the T5 hole stays last
    expect(groupButton('earlier').disabled).toBe(false);
    fireEvent.click(groupButton('earlier'));
    expect(groupLines()).toEqual([
      t('cam.order.groupPlace', { a: 1, b: 4, m: 4, kind: t('cam.order.kinds.drill') }),
    ]);
    expect(props().getByTestId('cam-order-group-cutters')).not.toBeNull();
    expect(props().queryByTestId('cam-order-group-apart')).toBeNull();
    // the same cutter again for the whole group: the promise is true again
    act(() => cam().setItem(items()[1]!.id, { toolId: undefined }));
    expect(props().queryByTestId('cam-order-group-cutters')).toBeNull();
    expect(within(fold).getByText(t('cam.order.groupNote'))).not.toBeNull();
  });

  it('has no block for several groups – the way to take every number away is the card’s own', () => {
    holesWithGroup();
    act(() => {
      cam().moveGroupInOrder(items()[1]!.group, -1);
      cam().select([items()[0]!.group, items()[1]!.group]);
    });
    renderCam('props');
    openOrder();
    expect(props().queryByTestId('cam-order-group-place')).toBeNull();
    expect(props().queryByTestId('cam-order-group-earlier')).toBeNull();
    expect(props().queryByTestId('cam-order-place')).toBeNull();
    expect((props().getByTestId('cam-order-reset') as HTMLButtonElement).disabled).toBe(false);
  });

  it('is not there with nothing selected and no number in the drawing', () => {
    cam().add([circle(20, 20, 6), circle(80, 20, 6)]);
    act(() => cam().select(null));
    renderCam('props');
    expect(props().queryByTestId('cam-order')).toBeNull();
    // with a number somewhere the way to take all of them away is there with any selection
    act(() => {
      cam().ungroup();
      for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
      cam().moveInOrder(items()[0]!.id, 1);
      cam().select(null);
    });
    expect(props().queryByTestId('cam-order')).not.toBeNull();
    expect(props().queryByTestId('cam-order-earlier')).toBeNull();
  });

  it('shows what is cut but not as asked apart from what is not cut at all – a note, not a fault', () => {
    cam().add([rectangle(0, 0, 10, 10), circle(60, 20, 12), rectangle(80, 0, 2, 2)]);
    act(() => {
      cam().ungroup();
      cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false });
      cam().setItem(items()[1]!.id, { kind: 'drill', tabs: false });
      cam().setItem(items()[2]!.id, { kind: 'inside', tabs: false });
      cam().setPath(items()[0]!.id, { entry: 'helix' });
      cam().setPath(items()[1]!.id, { peck: 2 });
    });
    renderCam('problems');
    // not cut at all: the contour 3, a cutter too large for it – in the list of faults, as ever
    const faults = inWindow('problems').getByTestId('cam-problems');
    expect(
      within(faults)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([t('cam.problems.tool-too-large', { n: 3 })]);
    expect(within(faults).getAllByRole('listitem')[0]!.classList.contains('error')).toBe(true);
    // cut, but differently: the helix of 1, the peck of 2 – under a word of their own, without the fault's edge
    const notes = inWindow('problems').getByTestId('cam-differences');
    expect(within(notes).getByText(t('cam.differs'))).not.toBeNull();
    const list = within(notes).getAllByTestId('cam-difference');
    expect(list.map((li) => li.textContent).sort()).toEqual(
      [
        t('cam.problems.helix-too-big', { n: 1, min: '0,05' }),
        t('cam.problems.peck-not-possible', { n: 2, min: '0,05' }),
      ].sort(),
    );
    expect(list.map((li) => li.getAttribute('data-code')).sort()).toEqual([
      'helix-too-big',
      'peck-not-possible',
    ]);
    for (const li of list) expect(li.classList.contains('error')).toBe(false);
    // the text of the peck says what it takes – and the number it names is the library's
    expect(list.find((li) => li.dataset.code === 'peck-not-possible')!.textContent).toContain(
      '0,05',
    );
  });
});
