// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sameGroupRow } from '../src/components/cam/GroupRow';
import { t } from '../src/i18n';
import { groupRows, numberSpan } from '../src/lib/camGroupRows';
import { partsOf } from '../src/lib/camItems';
import { START } from '../src/lib/camStart';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';
import { cleanupCam, inWindow, renderCam, resetCam, windowOf } from './camHarness';
import { cam, items, scene } from './camToolsFixtures';

/**
 * The parts window has ONE row per group (Stage 3.3): the raster is one group and one row, unfolded to the rows of its parts
 * on request; a group of one part is the row it always was. The eye and the cross of a group row act on the whole group in one
 * step of undo, a tap on the row selects the group. (Drawn here with the real store: `renderCam('parts')`.)
 */

beforeEach(() => {
  resetCam();
  useUi.setState({ groupsOpen: new Set() });
});
afterEach(cleanupCam);

const list = () => inWindow('parts').getByTestId('cam-contours');
const groupRowsOf = () => within(list()).queryAllByTestId('cam-group-row');
/** The rows of the list itself – a group's own parts, unfolded, are no rows of the list */
const topRows = () =>
  [...list().children].filter((li) => li.classList.contains('cam-row')) as HTMLElement[];
/** The words of the names of a group row: how many contours, standing at `span` (`numberSpan`) of the list */
const words = (m: number, span: string) => ({ m, span });
const group = () => items()[0]!.group;
const hiddenCount = () => items().filter((i) => i.hidden === true).length;

/** A plate and its raster of 3 × 2: six parts, one group */
function raster() {
  cam().add([rectangle(0, 0, 40, 20)]);
  cam().select(group());
  expect(cam().array(3, 2, 10)).toBe(true);
}

describe('the raster is one row', () => {
  it('lists six parts of one group as ONE group row, folded: no part row, no rows of the parts', () => {
    raster();
    renderCam('parts');
    expect(items()).toHaveLength(6);
    expect(topRows()).toHaveLength(1);
    const row = groupRowsOf()[0]!;
    expect(row.getAttribute('data-count')).toBe('6');
    expect(
      within(row).getByRole('button', {
        name: new RegExp(t('cam.group.rowName', words(6, '1–6'))),
      }),
    ).not.toBeNull();
    expect(within(row).queryByTestId('cam-group-parts')).toBeNull();
    expect(within(list()).queryAllByTestId('cam-pick')).toHaveLength(0);
    const toggle = within(row).getByTestId('cam-group-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe(t('cam.group.unfold', words(6, '1–6')));
    // as every row it says how it is cut, in the words of its parts
    expect(within(row).getByTestId('cam-group-summary').textContent).toBe(
      t('cam.row.summary', { kind: t('cam.kinds.outside'), mm: '6' }),
    );
  });

  it('has the controls of a head, a target high and 8 px apart by the style sheet, each with its own name', () => {
    raster();
    renderCam('parts');
    const row = groupRowsOf()[0]!;
    const names = within(row)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent);
    // the name's text, the disclosure, the eye, the summary, the cross (the box is a checkbox)
    expect(names).toContain(t('cam.group.unfold', words(6, '1–6')));
    expect(names).toContain(t('cam.group.hideOf', words(6, '1–6')));
    expect(names).toContain(t('cam.group.removeOf', words(6, '1–6')));
    expect(
      within(row).getByRole('checkbox', { name: t('cam.group.pick', words(6, '1–6')) }),
    ).not.toBeNull();
    // no name twice in the window
    const all = within(windowOf('parts'))
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    expect(new Set(all).size).toBe(all.length);
    // the eye of a part is data-find="cam-hide"; the group's has none
    expect(within(row).getByTestId('cam-group-eye').hasAttribute('data-find')).toBe(false);
  });

  it('unfolds to the six rows of its parts – numbered by place among all parts – and folds again', () => {
    raster();
    renderCam('parts');
    const toggle = () => within(groupRowsOf()[0]!).getByTestId('cam-group-toggle');
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().getAttribute('aria-label')).toBe(t('cam.group.fold', words(6, '1–6')));
    const parts = within(groupRowsOf()[0]!).getByTestId('cam-group-parts');
    expect(within(parts).getAllByTestId('cam-pick')).toHaveLength(6);
    for (let n = 1; n <= 6; n++) {
      expect(within(parts).getByRole('checkbox', { name: t('cam.pick', { n }) })).not.toBeNull();
    }
    // a part's row is a part's row: its own eye, with its own name and anchor
    expect(within(parts).getAllByTestId('cam-eye')).toHaveLength(6);
    // the list itself still has the one row
    expect(topRows()).toHaveLength(1);
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(within(groupRowsOf()[0]!).queryByTestId('cam-group-parts')).toBeNull();
  });

  it("is closed by default for every group, and what is open is the group's own – another group stays folded", () => {
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().add([circle(100, 10, 5)]);
    cam().select(group());
    expect(cam().array(2, 1, 10)).toBe(true);
    cam().select(items()[1]!.group);
    expect(cam().array(2, 1, 10)).toBe(true);
    renderCam('parts');
    expect(groupRowsOf()).toHaveLength(2);
    fireEvent.click(within(groupRowsOf()[1]!).getByTestId('cam-group-toggle'));
    expect(within(groupRowsOf()[0]!).queryByTestId('cam-group-parts')).toBeNull();
    expect(within(groupRowsOf()[1]!).getByTestId('cam-group-parts')).not.toBeNull();
    expect(useUi.getState().groupsOpen.size).toBe(1);
  });
});

describe('a group of one part and a group of several, side by side', () => {
  it('keeps the row of a lone part as it was, numbered among all parts, and puts the group at its first part', () => {
    // a plate, a circle, then the plate's raster: the plate (1) and its copy (3) are one group, the circle (2) alone
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().add([circle(100, 10, 5)]);
    cam().select(group());
    expect(cam().array(2, 1, 10)).toBe(true);
    renderCam('parts');
    const rows = topRows();
    expect(rows).toHaveLength(2);
    // the group first (it stands where its first part does), then the circle – the same row it always was: ItemRow.
    // The group's parts are 1 and 3 with the circle between them: the name says "1, 3", never the range "1–3" that would claim the 2
    expect(rows[0]!.getAttribute('data-testid')).toBe('cam-group-row');
    expect(
      within(rows[0]!).getByRole('button', {
        name: new RegExp(t('cam.group.rowName', words(2, '1, 3'))),
      }),
    ).not.toBeNull();
    expect(rows[1]!.getAttribute('data-testid')).toBeNull();
    expect(
      within(rows[1]!).getByRole('checkbox', { name: t('cam.pick', { n: 2 }) }),
    ).not.toBeNull();
    // unfolded, the group's parts keep their numbers in the list: 1 and 3
    fireEvent.click(within(rows[0]!).getByTestId('cam-group-toggle'));
    const parts = within(rows[0]!).getByTestId('cam-group-parts');
    expect(within(parts).getByRole('checkbox', { name: t('cam.pick', { n: 1 }) })).not.toBeNull();
    expect(within(parts).getByRole('checkbox', { name: t('cam.pick', { n: 3 }) })).not.toBeNull();
    expect(within(parts).queryByRole('checkbox', { name: t('cam.pick', { n: 2 }) })).toBeNull();
  });

  it('draws a group of one part as the plain row, with no group controls', () => {
    cam().add([rectangle(0, 0, 40, 20)]);
    renderCam('parts');
    expect(groupRowsOf()).toHaveLength(0);
    expect(within(list()).getAllByTestId('cam-pick')).toHaveLength(1);
    expect(within(list()).queryByTestId('cam-group-toggle')).toBeNull();
  });
});

describe('selecting a group', () => {
  it('the box takes the whole group in and out of the selection; the row says it is selected', () => {
    raster();
    cam().select(null);
    renderCam('parts');
    const box = () =>
      within(groupRowsOf()[0]!).getByRole('checkbox', {
        name: t('cam.group.pick', words(6, '1–6')),
      });
    expect(groupRowsOf()[0]!.classList.contains('selected')).toBe(false);
    fireEvent.click(box());
    expect(cam().selected).toBe(group());
    expect(groupRowsOf()[0]!.classList.contains('selected')).toBe(true);
    expect(box().getAttribute('aria-checked')).toBe('true');
    fireEvent.click(box());
    expect(cam().selected).toBeNull();
    expect(groupRowsOf()[0]!.classList.contains('selected')).toBe(false);
  });

  it('the name and the words select the group, and let go of it where it is the one selected', () => {
    raster();
    cam().select(null);
    renderCam('parts');
    const name = () => within(groupRowsOf()[0]!).getByRole('button', { pressed: false });
    fireEvent.click(within(groupRowsOf()[0]!).getByTestId('cam-group-summary'));
    expect(cam().selected).toBe(group());
    expect(within(groupRowsOf()[0]!).getByRole('button', { pressed: true }).className).toContain(
      'cam-name',
    );
    fireEvent.click(within(groupRowsOf()[0]!).getByRole('button', { pressed: true }));
    expect(cam().selected).toBeNull();
    expect(name().className).toContain('cam-name');
    // from "everything" a tap on the name picks this group alone
    act(() => cam().select('all'));
    expect(groupRowsOf()[0]!.classList.contains('selected')).toBe(true);
    fireEvent.click(within(groupRowsOf()[0]!).getByRole('button', { pressed: true }));
    expect(cam().selected).toBe(group());
  });

  it('is selected in every form a selection takes: a number, several groups, everything', () => {
    raster();
    cam().add([circle(300, 10, 5)]);
    const [g, other] = [...new Set(items().map((i) => i.group))] as [number, number];
    cam().select(null);
    renderCam('parts');
    const selected = () => groupRowsOf()[0]!.classList.contains('selected');
    act(() => cam().select([g, other]));
    expect(selected()).toBe(true);
    act(() => cam().select(other));
    expect(selected()).toBe(false);
    act(() => cam().select('all'));
    expect(selected()).toBe(true);
    act(() => cam().select(g));
    expect(selected()).toBe(true);
  });

  it('a part of an unfolded group acts on the group, as a part does today', () => {
    raster();
    cam().select(null);
    renderCam('parts');
    fireEvent.click(within(groupRowsOf()[0]!).getByTestId('cam-group-toggle'));
    const parts = within(groupRowsOf()[0]!).getByTestId('cam-group-parts');
    fireEvent.click(within(parts).getByRole('checkbox', { name: t('cam.pick', { n: 4 }) }));
    expect(cam().selected).toBe(group());
    expect(groupRowsOf()[0]!.classList.contains('selected')).toBe(true);
  });
});

describe('the eye of a group', () => {
  const eye = () => within(groupRowsOf()[0]!).getByTestId('cam-group-eye');

  it('hides all six parts in ONE step of undo, sets the row apart in a word, and shows them again the same way', () => {
    raster();
    renderCam('parts');
    const steps = cam().past.length;
    expect(eye().getAttribute('aria-label')).toBe(t('cam.group.hideOf', words(6, '1–6')));
    fireEvent.click(eye());
    expect(hiddenCount()).toBe(6);
    expect(cam().past.length).toBe(steps + 1);
    expect(groupRowsOf()[0]!.classList.contains('hidden-part')).toBe(true);
    expect(within(groupRowsOf()[0]!).getByTestId('cam-group-state').textContent).toBe(
      t('cam.hide.state'),
    );
    expect(eye().getAttribute('aria-label')).toBe(t('cam.group.showOf', words(6, '1–6')));
    // one undo brings every part back, one redo hides them all
    act(() => cam().undo());
    expect(hiddenCount()).toBe(0);
    act(() => cam().redo());
    expect(hiddenCount()).toBe(6);
    // and the eye shows them all again, in one step
    const before = cam().past.length;
    fireEvent.click(eye());
    expect(hiddenCount()).toBe(0);
    expect(cam().past.length).toBe(before + 1);
    expect(groupRowsOf()[0]!.classList.contains('hidden-part')).toBe(false);
    expect(within(groupRowsOf()[0]!).queryByTestId('cam-group-state')).toBeNull();
  });

  it('says "teils ausgeblendet" where some are hidden – not set apart – and hides the rest at the next tap', () => {
    raster();
    cam().setHidden(items()[2]!.id, true);
    renderCam('parts');
    expect(hiddenCount()).toBe(1);
    expect(groupRowsOf()[0]!.classList.contains('hidden-part')).toBe(false);
    expect(within(groupRowsOf()[0]!).getByTestId('cam-group-state').textContent).toBe(
      t('cam.group.statePart'),
    );
    // any part in sight: the eye hides (all), and does not show the one that is hidden
    expect(eye().getAttribute('aria-label')).toBe(t('cam.group.hideOf', words(6, '1–6')));
    fireEvent.click(eye());
    expect(hiddenCount()).toBe(6);
    fireEvent.click(eye());
    expect(hiddenCount()).toBe(0);
  });

  it('does nothing to a group that is as asked already: no step of undo', () => {
    raster();
    const steps = cam().past.length;
    cam().setGroupHidden(group(), false);
    expect(cam().past.length).toBe(steps);
    cam().setGroupHidden(group(), true);
    expect(cam().past.length).toBe(steps + 1);
    cam().setGroupHidden(group(), true);
    expect(cam().past.length).toBe(steps + 1);
  });

  it('puts the notes of hidden parts below the list, counting PARTS: six hidden', () => {
    raster();
    cam().setGroupHidden(group(), true);
    renderCam('parts');
    const note = inWindow('parts').getByTestId('cam-hidden');
    expect(note.textContent).toContain(t('cam.hide.allHidden'));
    // below the list, never above it
    expect(list().compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the cross of a group', () => {
  it('removes every part of the group in ONE step of undo, and the selection with it', () => {
    raster();
    cam().add([circle(300, 10, 5)]);
    cam().select(group());
    renderCam('parts');
    const steps = cam().past.length;
    fireEvent.click(
      within(groupRowsOf()[0]!).getByRole('button', {
        name: t('cam.group.removeOf', words(6, '1–6')),
      }),
    );
    expect(items()).toHaveLength(1);
    expect(items()[0]!.hidden).toBeUndefined();
    expect(cam().past.length).toBe(steps + 1);
    expect(cam().selected).toBeNull();
    expect(groupRowsOf()).toHaveLength(0);
    act(() => cam().undo());
    expect(items()).toHaveLength(7);
    expect(groupRowsOf()).toHaveLength(1);
  });

  it('leaves what was selected beside the group selected', () => {
    raster();
    cam().add([circle(300, 10, 5)]);
    const [g, other] = [...new Set(items().map((i) => i.group))] as [number, number];
    cam().select([g, other]);
    cam().removeGroup(g);
    expect(cam().selected).toBe(other);
  });

  it('removes nothing for a group the drawing does not have, and never a registration hole', () => {
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().setTwoSided({});
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    const steps = cam().past.length;
    cam().removeGroup(123456);
    cam().removeGroup(holes[0]!.group);
    expect(items().filter((i) => i.registration !== undefined)).toHaveLength(2);
    expect(cam().past.length).toBe(steps);
  });
});

describe('what the row says of the parts', () => {
  it('"verschieden" where the parts are cut differently, the common words where they are not', () => {
    raster();
    renderCam('parts');
    const summary = () => within(groupRowsOf()[0]!).getByTestId('cam-group-summary').textContent;
    expect(summary()).toBe(t('cam.row.summary', { kind: t('cam.kinds.outside'), mm: '6' }));
    act(() => cam().setItem(items()[3]!.id, { kind: 'inside' }));
    expect(summary()).toBe(t('cam.group.mixed'));
    act(() =>
      cam().setItems(
        items().map((i) => i.id),
        { kind: 'inside' },
      ),
    );
    expect(summary()).toBe(t('cam.row.summary', { kind: t('cam.kinds.inside'), mm: '6' }));
  });

  it('the colour pill stands only where every part has the same colour', () => {
    raster();
    renderCam('parts');
    const pills = () => within(groupRowsOf()[0]!).queryAllByTestId('cam-color-pill');
    expect(pills()).toHaveLength(0);
    act(() => cam().select('all'));
    act(() => cam().setColor('a'));
    expect(pills()).toHaveLength(1);
    expect(pills()[0]!.getAttribute('data-color')).toBe('a');
    // one part of another colour: no pill – the group has no one colour
    act(() => cam().setColor('b', [items()[1]!.id]));
    expect(pills()).toHaveLength(0);
    // a part without a colour: none either
    act(() => cam().setColor(null, [items()[1]!.id]));
    expect(pills()).toHaveLength(0);
    // all of one colour again
    act(() =>
      cam().setColor(
        'b',
        items().map((i) => i.id),
      ),
    );
    expect(pills()).toHaveLength(1);
    expect(pills()[0]!.getAttribute('data-color')).toBe('b');
  });
});

describe('the memo of a group row', () => {
  const rowsOf = () => groupRows(partsOf(items()));

  it('draws again for a change of what the row says, never for where its parts lie', () => {
    scene();
    // (drawn parts – a row of a part named by its sketch is the row that need not be drawn for a move; an imported part's is)
    cam().addSketch(START.rect);
    cam().select(group());
    expect(cam().array(3, 2, 10)).toBe(true);
    const before = rowsOf()[0]!;
    // the same objects: the same
    expect(sameGroupRow(before, rowsOf()[0]!)).toBe(true);
    // a part that only moved – a rectangle's row reads its sketch, not where it lies
    cam().select(group());
    cam().rotate(30);
    const turned = rowsOf()[0]!;
    expect(turned.items[0]).not.toBe(before.items[0]);
    expect(sameGroupRow(before, turned)).toBe(true);
    // a kind, an eye, a colour change what the row says
    cam().setItem(items()[2]!.id, { kind: 'pocket' });
    expect(sameGroupRow(before, rowsOf()[0]!)).toBe(false);
    cam().undo();
    cam().undo();
    cam().setGroupHidden(group(), true);
    expect(sameGroupRow(before, rowsOf()[0]!)).toBe(false);
  });

  it('draws again for another group, another number or another count', () => {
    raster();
    const row = rowsOf()[0]!;
    expect(sameGroupRow(row, { ...row, group: row.group + 1 })).toBe(false);
    expect(
      sameGroupRow(row, { ...row, numbers: row.numbers.map((n, i) => (i === 3 ? n + 10 : n)) }),
    ).toBe(false);
    expect(
      sameGroupRow(row, { ...row, items: row.items.slice(1), numbers: row.numbers.slice(1) }),
    ).toBe(false);
  });
});

describe('the name and the state of a row – the head is the same in every state', () => {
  /** The head of the group's row: the box, the chevron, the name, the colour pill where there is one, the eye */
  const head = () => groupRowsOf()[0]!.querySelector('.cam-head')!;

  it('says the numbers first and the count after – what tells one group from another is not what gets cut off', () => {
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().select(group());
    expect(cam().array(2, 2, 10)).toBe(true);
    cam().select(items()[0]!.group);
    cam().add([circle(300, 10, 5)]);
    cam().select(items()[items().length - 1]!.group);
    expect(cam().array(3, 1, 10)).toBe(true);
    renderCam('parts');
    const names = [...list().querySelectorAll('.cam-group-row > .cam-head > .cam-name')].map(
      (n) => n.textContent,
    );
    // the first raster: parts 1 to 4; the second: 5 to 7 – the leading words differ, whatever is cut off at the end
    expect(names).toEqual([
      t('cam.group.rowName', words(4, '1–4')),
      t('cam.group.rowName', words(3, '5–7')),
    ]);
    expect(names[0]!.startsWith('1–4 · ')).toBe(true);
    expect(names[1]!.startsWith('5–7 · ')).toBe(true);
  });

  it('keeps the state word out of the head – in the line under it, in front of the words – in each of the three states', () => {
    raster();
    renderCam('parts');
    const children = () =>
      [...head().children].map((c) => c.getAttribute('data-testid') ?? c.className);
    const stateIn = () => [
      head().querySelector('.cam-state'),
      groupRowsOf()[0]!.querySelector('.cam-group-line > .cam-state'),
    ];
    // all in sight: no word anywhere
    const plain = children();
    expect(stateIn()).toEqual([null, null]);
    // partly hidden: the word is in the line, the head is the head it was
    act(() => cam().setHidden(items()[2]!.id, true));
    expect(children()).toEqual(plain);
    expect(stateIn()[0]).toBeNull();
    expect(stateIn()[1]!.textContent).toBe(t('cam.group.statePart'));
    // all hidden: the other word, the same head
    act(() => cam().setGroupHidden(group(), true));
    expect(children()).toEqual(plain);
    expect(stateIn()[0]).toBeNull();
    expect(stateIn()[1]!.textContent).toBe(t('cam.hide.state'));
    // the word stands in front of the words, on one line (the summary is the next sibling)
    const line = groupRowsOf()[0]!.querySelector('.cam-group-line')!;
    expect([...line.children].map((c) => c.getAttribute('data-testid'))).toEqual([
      'cam-group-state',
      'cam-group-summary',
    ]);
    // the line is the head's sibling under it – not a second head – and the row's one cross follows it
    expect(line.previousElementSibling).toBe(head());
    expect(line.nextElementSibling!.getAttribute('data-testid')).toBe('cam-group-remove');
  });

  it('puts the colour pill into the head as a child of its own, beside the same controls', () => {
    raster();
    act(() => cam().select('all'));
    act(() => cam().setColor('a'));
    renderCam('parts');
    const kids = [...head().children].map((c) => c.getAttribute('data-testid') ?? c.className);
    expect(kids).toHaveLength(5);
    expect(kids.some((k) => k.includes('cam-color-pill') || k === 'cam-color-pill')).toBe(true);
  });
});

describe('what is unfolded belongs to the drawing it was unfolded in', () => {
  const unfold = () => useUi.getState().toggleGroupOpen(group());

  it('is folded by a file that replaces the drawing – the same group number in another file stays folded', () => {
    raster();
    unfold();
    expect(useUi.getState().groupsOpen.has(group())).toBe(true);
    // the file of this very drawing carries the same group number: the case of a project from another session
    const text = cam().saveProject()!;
    expect(cam().openProject(text)).not.toHaveProperty('error');
    expect(useUi.getState().groupsOpen.size).toBe(0);
    renderCam('parts');
    const toggle = within(groupRowsOf()[0]!).getByTestId('cam-group-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(groupRowsOf()[0]!).queryByTestId('cam-group-parts')).toBeNull();
  });

  it('is kept by a file that is refused: the drawing is the one it was', () => {
    raster();
    unfold();
    const was = useUi.getState().groupsOpen;
    expect(cam().openProject('this is no project')).toEqual({ error: 'invalid-json' });
    expect(useUi.getState().groupsOpen).toBe(was);
    expect(was.has(group())).toBe(true);
  });

  it('is kept by a file that parses and then cannot be made into a program: nothing is half taken, the folds too', () => {
    raster();
    unfold();
    const was = useUi.getState().groupsOpen;
    const text = cam().saveProject()!;
    const load = useJob.getState().load;
    useJob.setState({
      load: () => {
        throw new Error('the drawing cannot be made');
      },
    });
    try {
      expect(cam().openProject(text)).toEqual({ error: 'invalid-project' });
    } finally {
      useJob.setState({ load });
    }
    expect(useUi.getState().groupsOpen).toBe(was);
    expect(was.has(group())).toBe(true);
  });

  it('is folded by "Zeichnung leeren" and by closing the drawing – and nothing is set where nothing is unfolded', () => {
    raster();
    unfold();
    cam().clear();
    expect(useUi.getState().groupsOpen.size).toBe(0);
    raster();
    unfold();
    cam().close();
    expect(useUi.getState().groupsOpen.size).toBe(0);
    // (the same set is kept where there is nothing to fold: no change for a subscriber)
    const none = useUi.getState().groupsOpen;
    cam().open();
    cam().clear();
    cam().close();
    expect(useUi.getState().groupsOpen).toBe(none);
  });
});
