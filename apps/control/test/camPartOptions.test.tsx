// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { cleanupCam, inWindow, renderCam, resetCam } from './camHarness';
import { openPartsSingly } from './camPartsSingly';
import { cam, items } from './camToolsFixtures';

/**
 * `PartOptions` – what a part has beyond kind and depth (its side, holding tabs and the way to set them, the way round, the
 * relief of corners the cutter cannot reach, a cutter of its own) – is a block of the tab "Teil" of the window
 * "Eigenschaften": the block of the ONE part that is selected; for two parts or more the card "Auswahl" (`camSelectionCard
 * .test.tsx`), whose fold "Konturen einzeln" holds the block of each contour of ONE group (opened here by `openPartsSingly`).
 * These cases hold the rule (one part: its block; two or more: the card; `selectedParts` is in `camBarFields.test.ts`, the
 * questions a block asks in `camOptions.test.ts`) as the window shows it, and what each control of a contour's block writes. The panel of a part's tabs inside it is `camTabsPanel.test.tsx`; the lean row of the list in
 * `camChrome.test.tsx`.
 */

const L = {
  closed: true,
  points: [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 10 },
    { x: 10, y: 10 },
    { x: 10, y: 40 },
    { x: 0, y: 40 },
  ],
};

const block = () => inWindow('props').queryByTestId('cam-part-options');
const blocks = () => inWindow('props').queryAllByTestId('cam-part-options-of');

beforeEach(resetCam);
afterEach(cleanupCam);

describe('the block of a part shows for the one part that is selected; several parts have the card instead', () => {
  beforeEach(() => {
    // three groups of their own: a plate, a second plate and a hole
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    cam().add([circle(150, 15, 4)]);
  });

  it('nothing for no selection', () => {
    cam().select(null);
    renderCam('props');
    expect(block()).toBeNull();
    expect(blocks()).toHaveLength(0);
  });

  it('the block of a part for one part, with no name over it – there is nobody to tell it from', () => {
    cam().select(items()[0]!.group);
    renderCam('props');
    expect(block()).not.toBeNull();
    expect(blocks()).toHaveLength(1);
    expect(blocks()[0]!.getAttribute('aria-label')).toBeNull();
    expect(within(blocks()[0]!).queryByText(/^Optionen:/)).toBeNull();
  });

  it('no block of a part for several groups – a frame over two parts, a ticked pair, everything over several parts: the card "Auswahl" instead, with no fold', () => {
    renderCam('props');
    const [a, b, c] = items().map((i) => i.group) as [number, number, number];
    for (const several of [[a, b], [a, c], [b, c], [a, b, c], 'all'] as const) {
      act(() => cam().select(several));
      expect(block(), JSON.stringify(several)).toBeNull();
      expect(
        inWindow('props').getByTestId('cam-selection-options'),
        JSON.stringify(several),
      ).toBeTruthy();
      // (several groups: the way to single contours is to ungroup, said in a sentence – not a fold)
      expect(inWindow('props').queryByTestId('cam-parts-singly')).toBeNull();
    }
    // …and the block is back with the one part
    act(() => cam().select(b));
    expect(blocks()).toHaveLength(1);
  });

  it('"everything" is one part where there is one part (and its registration holes are no part)', () => {
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().select('all');
    renderCam('props');
    expect(blocks()).toHaveLength(1);
    // a second part: "everything" is two, so the card instead of the block
    act(() => {
      cam().add([rectangle(60, 0, 100, 30)]);
      cam().select('all');
    });
    expect(block()).toBeNull();
    expect(inWindow('props').getByTestId('cam-selection-options').getAttribute('data-count')).toBe(
      '2',
    );
    // a two-sided drawing of one part has two registration holes: "everything" is still that one part, with its options
    act(() => {
      cam().clear();
      cam().add([rectangle(0, 0, 40, 30)]);
      cam().setTwoSided({ thickness: 12 });
      cam().select('all');
    });
    expect(items().some((i) => i.registration !== undefined)).toBe(true);
    expect(blocks()).toHaveLength(1);
    expect(
      within(blocks()[0]!).getByRole('combobox', { name: t('flip.sideOf', { n: 1 }) }),
    ).not.toBeNull();
  });

  it('nothing for a registration hole alone – it has no options of its own', () => {
    cam().setTwoSided({ thickness: 12 });
    cam().select(items().find((i) => i.registration === 1)!.group);
    renderCam('props');
    expect(block()).toBeNull();
  });

  it('nothing for the part of a drawing that is not cut at all – a part with kind "Nicht fräsen" has no block, and no empty one', () => {
    cam().setItem(items()[0]!.id, { kind: 'none' });
    cam().select(items()[0]!.group);
    renderCam('props');
    expect(blocks()).toHaveLength(0);
  });
});

describe('a group with several contours – the fold "Konturen einzeln" has one block each, with every option its kind has', () => {
  beforeEach(() => {
    // one group of four contours, as a file's contours are: a plate, an L (a notch the cutter cannot reach), a drilled hole
    // and a pocket – they are told apart by their numbers 1 … 4 in the list
    cam().add([rectangle(0, 0, 40, 30), L, circle(80, 15, 4), rectangle(120, 0, 160, 30)]);
    const [plate, ell, hole, pocket] = items();
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    cam().setItem(ell!.id, { kind: 'outside', tabs: true });
    cam().setItem(hole!.id, { kind: 'drill' });
    cam().setItem(pocket!.id, { kind: 'pocket' });
    expect(plate!.kind).toBe('outside');
    cam().select(plate!.group);
  });

  /** The controls of a contour's block, by the names the operator and the specs know them by */
  const controls = (el: HTMLElement) =>
    [...el.querySelectorAll('select, button, [role="checkbox"]')].map(
      (c) =>
        c.getAttribute('aria-label') ??
        // (the box of the tabs carries its own name; its row's word is the same words, as the label of the box)
        (c.getAttribute('role') === 'checkbox'
          ? c.closest('.prop-row')?.querySelector('label')?.textContent
          : c.textContent),
    );

  it('names each block by the number of its contour, and gives each the controls its kind has', () => {
    renderCam('props');
    // (the card "Auswahl" first, and the blocks of the contours only once the fold is open)
    expect(blocks()).toHaveLength(0);
    openPartsSingly();
    const [one, two, three, four] = blocks();
    expect(blocks()).toHaveLength(4);
    // each block says whose it is, with the number the list has
    expect(within(one!).getByText(/^Optionen: 1\./)).not.toBeNull();
    expect(within(four!).getByText(/^Optionen: 4\./)).not.toBeNull();
    // the plate: tabs (the box and the button to their panel), the way round, a cutter – a plain plate has no corner
    // the cutter cannot reach, so no relief
    expect(controls(one!)).toEqual([
      t('cam.tabs'),
      t('cam.tabsOpenOf', { n: 1 }),
      t('cam.direction', { n: 1 }),
      t('cam.partTool', { n: 1 }),
    ]);
    // the L: the same, and the relief of its notch
    expect(controls(two!)).toEqual([
      t('cam.tabs'),
      t('cam.tabsOpenOf', { n: 2 }),
      t('cam.direction', { n: 2 }),
      t('cam.relief', { n: 2 }),
      t('cam.partTool', { n: 2 }),
    ]);
    // the drilled hole: a cutter only (a drill has no tabs, no way round, no corners)
    expect(controls(three!)).toEqual([t('cam.partTool', { n: 3 })]);
    // the pocket: the way round, the relief of its four corners, a cutter – but no tabs (it is not cut through)
    expect(controls(four!)).toEqual([
      t('cam.direction', { n: 4 }),
      t('cam.relief', { n: 4 }),
      t('cam.partTool', { n: 4 }),
    ]);
  });

  it('shows the side of each contour in a two-sided drawing, first', () => {
    cam().setTwoSided({ thickness: 12 });
    cam().select(items()[0]!.group);
    renderCam('props');
    openPartsSingly();
    for (const [i, n] of [
      [0, 1],
      [3, 4],
    ] as const) {
      expect(controls(blocks()[i]!)[0], `contour ${n}`).toBe(t('flip.sideOf', { n }));
    }
  });

  it('each control writes to its own contour and to no other', () => {
    renderCam('props');
    openPartsSingly();
    const [plate, ell, , pocket] = items();
    const at = (n: number) => blocks()[n - 1]!;
    // the way round of the L, alone
    fireEvent.change(within(at(2)).getByRole('combobox', { name: t('cam.direction', { n: 2 }) }), {
      target: { value: 'conventional' },
    });
    expect(items().map((i) => i.climb)).toEqual([undefined, false, undefined, undefined]);
    // the relief of the pocket's corners
    fireEvent.change(within(at(4)).getByRole('combobox', { name: t('cam.relief', { n: 4 }) }), {
      target: { value: 'dogbone' },
    });
    expect(items().map((i) => i.relief)).toEqual([null, null, null, 'dogbone']);
    // the plate's holding tabs off: its box, its button goes with them – the L's are as they were
    const tabsWere = items().map((i) => i.tabs);
    fireEvent.click(within(at(1)).getByRole('checkbox', { name: t('cam.tabs') }));
    expect(items().map((i) => i.tabs)).toEqual([false, ...tabsWere.slice(1)]);
    expect(within(at(1)).queryByTestId('cam-tabs-open')).toBeNull();
    expect(within(at(2)).getByTestId('cam-tabs-open')).not.toBeNull();
    // a cutter of its own for the plate
    fireEvent.change(within(at(1)).getByRole('combobox', { name: t('cam.partTool', { n: 1 }) }), {
      target: { value: 't1' },
    });
    expect(items().map((i) => i.toolId)).toEqual(['t1', undefined, undefined, undefined]);
    expect([plate!.id, ell!.id, pocket!.id].every((id) => items().some((i) => i.id === id))).toBe(
      true,
    );
  });
});

describe('what changes the block, and what does not', () => {
  it('follows the selection: another group, another block – and the open panel of the tabs goes with the part', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([circle(80, 15, 4)]);
    cam().setItem(items()[1]!.id, { kind: 'drill' });
    const [plate, hole] = items();
    cam().select(plate!.group);
    renderCam('props');
    expect(
      inWindow('props').getByRole('combobox', { name: t('cam.direction', { n: 1 }) }),
    ).not.toBeNull();
    act(() => cam().openTabs(plate!.id));
    expect(inWindow('props').queryByTestId('cam-tabs')).not.toBeNull();
    // the hole: only its cutter; the plate's block and its open panel are gone
    act(() => cam().select(hole!.group));
    expect(blocks()).toHaveLength(1);
    expect(inWindow('props').queryByTestId('cam-tabs')).toBeNull();
    expect(
      inWindow('props').queryByRole('combobox', { name: t('cam.direction', { n: 1 }) }),
    ).toBeNull();
    expect(
      inWindow('props').getByRole('combobox', { name: t('cam.partTool', { n: 2 }) }),
    ).not.toBeNull();
    cleanup();
  });
});

describe('the first choices say what they give – the colour’s value, else the drawing’s – not what the part has chosen (the label of eyes:F1, in the single block)', () => {
  const select = (name: string) =>
    inWindow('props').getByRole<HTMLSelectElement>('combobox', { name });
  const first = (el: HTMLSelectElement) => el.querySelector('option')!.textContent;

  it('a part with a way round and a cutter of its own, in a colour that sets both: "Wie Farbe A" – and a part with no colour: the drawing’s', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 100, 30)]);
    const [a, b] = items();
    cam().setColor('a', [a!.id]);
    // (the drawing climbs with the 6 mm cutter T3; colour A: conventional, the small flat cutter T5)
    cam().setColorValue('a', { climb: false, toolId: 'f2' });
    cam().setItem(a!.id, { climb: true, toolId: 't1' });
    cam().setItem(b!.id, { climb: false, toolId: 't1' });
    cam().select(a!.group);
    renderCam('props');
    // taking the part's own away gives the colour's: that is what the first choice says (it said "wie der Job" and the drawing's T3)
    expect(first(select(t('cam.direction', { n: 1 })))).toBe(
      t('cam.colors.likeColor', { letter: 'A', value: t('cam.directions.conventional') }),
    );
    expect(first(select(t('cam.partTool', { n: 1 })))).toBe(
      t('cam.colors.likeColor', { letter: 'A', value: 'T5 Schaftfräser 2 mm, Ø 2,0' }),
    );
    // the part without a colour: the job's way round and the drawing's cutter, whatever it has chosen
    act(() => cam().select(b!.group));
    expect(first(select(t('cam.direction', { n: 2 })))).toBe(t('cam.directions.job'));
    expect(first(select(t('cam.partTool', { n: 2 })))).toBe(
      t('cam.tools.likeDrawing', { tool: 'T3 Schaftfräser 6 mm, Ø 6,0' }),
    );
    // …and picking those first choices does give exactly that
    fireEvent.change(select(t('cam.partTool', { n: 2 })), { target: { value: '' } });
    expect(items()[1]!.toolId).toBeUndefined();
  });
});
