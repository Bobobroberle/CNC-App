// @vitest-environment jsdom
import { rectangle, type Sketch } from '@lowrider/cam';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { findCommands } from '../src/lib/commandSearch';
import { COMMANDS } from '../src/lib/commands';
import { useJob } from '../src/store/job';
import { useWorkshop } from '../src/store/workshop';
import { cleanupCam, inWindow, renderCam, resetCam, showDrawer } from './camHarness';
import { cam, changes, items, program, SMALL, VBIT } from './camToolsFixtures';

/**
 * The cutter of a part and the cutters of the program, in the layout of the chrome: the cutter OF A PART is a select of the
 * options block of the tab "Teil" of the window "Eigenschaften" – shown for the ONE part (or one group) that is selected, so
 * `props(n)` selects part n alone first; the summary of the cutters the program uses, the list of what the tool list refuses
 * and of what is cut differently, and the notes of the two sides are in the window "Probleme"; the drawing's own cutter and the
 * entry to the series are on the tab "Zeichnung"; the hand-over and the line "Zeichnung auf den Tisch legen" are the strip's and
 * the hint line's, which are there whatever window is open. Windows are exclusive: a test that reads two switches
 * (`showDrawer`) and looks the elements up again; every lookup goes through `inWindow`, which refuses a window that is closed.
 */

const rows = () => inWindow('parts').getAllByRole('listitem');
/** The tab "Teil" of the properties with part n selected alone – the options of a part are shown for the one that is selected */
const props = (n: number) => {
  act(() => cam().select(items()[n - 1]!.group));
  showDrawer('props');
  return inWindow('props');
};
const field = (n: number) =>
  props(n).queryByRole<HTMLSelectElement>('combobox', { name: t('cam.partTool', { n }) });
/** What the program says of its cutters, and what it refuses or does differently (the window "Probleme") */
const problems = () => {
  showDrawer('problems');
  return inWindow('problems');
};
const options = (select: HTMLElement) =>
  [...select.querySelectorAll('option')].map((o) => ({
    value: o.value,
    text: o.textContent ?? '',
    disabled: o.disabled,
  }));

describe('the cutter of a part in the options of the properties', () => {
  let plate = 0;
  let text = 0;
  beforeEach(() => {
    resetCam();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().addText('Hi', { height: 8 });
    [plate, text] = items().map((i) => i.id) as [number, number];
    cam().select(null);
  });
  afterEach(cleanupCam);

  it('is a field in the options of every part that is cut, not of one that is not – "wie die Zeichnung" first', () => {
    renderCam('props');
    // nothing selected: no options block, so no field – the options are for the one part that is selected
    expect(inWindow('props').queryByTestId('cam-part-options')).toBeNull();
    for (const n of [1, 2]) {
      const select = field(n)!;
      expect(select).not.toBeNull();
      expect(select.value).toBe('');
      expect(options(select)[0]).toMatchObject({
        value: '',
        text: t('cam.tools.likeDrawing', { tool: 'T3 Schaftfräser 6 mm, Ø 6,0' }),
      });
    }
    // a part that is not cut has none: there is nothing to choose
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(field(1)).toBeNull();
    expect(field(2)).not.toBeNull();
    // (it is the tool list that offers: one with a single cutter has nothing to choose)
    act(() => useWorkshop.setState({ tools: [VBIT] }));
    expect(field(2)).toBeNull();
  });

  it('offers a V-bit, ball cutter and drill for engraving and drilling only – the others are listed, closed, with the reason in their label', () => {
    renderCam('props');
    const outline = options(field(1)!);
    const engraving = options(field(2)!);
    const closed = (o: { value: string; text: string; disabled: boolean }) => o.disabled;
    // the outline takes the flat cutters; the V-bit (T4) and the ball cutter (T2) are closed and say why
    expect(outline.filter(closed).map((o) => o.value)).toEqual(['t2', 'v1']);
    for (const o of outline.filter(closed)) expect(o.text).toContain(t('cam.tools.kindOnly'));
    expect(outline.find((o) => o.value === 't1')!.disabled).toBe(false);
    // the engraving takes every one
    expect(engraving.filter(closed)).toEqual([]);
    expect(engraving.map((o) => o.value)).toEqual(['', 't1', 't2', 't3', 'v1', 'f2']);
    // a probe is no cutter and is not listed at all
    act(() =>
      useWorkshop
        .getState()
        .saveTool({ ...SMALL, id: 'probe1', number: 9, probe: true, name: 'Taster' }),
    );
    expect(options(field(2)!).some((o) => o.value === 'probe1')).toBe(false);
  });

  it('choosing one is a step of the drawing, makes the summary appear – and no row changes: the same controls before and after, and none of them the cutter', () => {
    renderCam('parts');
    const controls = () => rows().map((r) => r.querySelectorAll('select, input, button').length);
    const heads = () => rows().map((r) => r.querySelector('.cam-head')!.textContent);
    const before = controls();
    const head = heads();
    const summaryWords = () => rows().map((r) => r.querySelector('.cam-summary')!.textContent);
    const words = summaryWords();
    expect(screen.queryByTestId('cam-tools-summary')).toBeNull();
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    expect(items().find((i) => i.id === text)!.toolId).toBe('v1');
    expect(changes()).toEqual(['T4 M6', 'T3 M6']);
    // the field stays where it was, with what was chosen
    expect(field(2)!.value).toBe('v1');
    // the rows of the list are as they were: nothing came or went in any of them, and none holds the cutter (it is no
    // control of a row any more – the list's rows are lean and as tall as the next)
    showDrawer('parts');
    expect(controls()).toEqual(before);
    expect(heads()).toEqual(head);
    expect(summaryWords()).toEqual(words);
    for (const row of rows()) expect(row.querySelector('[data-find="cam-part-tool"]')).toBeNull();
    // the summary says which cutters the program has – in the order the program uses them (read from it: the engraving
    // comes before the outline that frees the part, whatever order the list is in)
    const summary = problems().getByTestId('cam-tools-summary');
    expect(summary.textContent).toContain(
      t('cam.tools.several', { count: 2, list: 'T4 V-Fräser 60° · T3 Schaftfräser 6 mm' }),
    );
    expect(summary.textContent).toContain(t('cam.tools.changeHint'));
    // the V-bit has values of its own: nothing to say of values
    expect(problems().queryByTestId('cam-tools-values')).toBeNull();
    // and back to "wie die Zeichnung": no summary, the plain program
    fireEvent.change(field(2)!, { target: { value: '' } });
    expect(screen.queryByTestId('cam-tools-summary')).toBeNull();
    expect(changes()).toEqual([]);
  });

  it('a cutter without values of its own says so: it cuts with the drawing’s feed, speed and stepdown', () => {
    renderCam('props');
    fireEvent.change(field(2)!, { target: { value: 'f2' } });
    const said = problems().getAllByTestId('cam-tools-values');
    expect(said).toHaveLength(1);
    expect(said[0]!.textContent).toBe(t('cam.tools.noValues', { tool: 'T5 Schaftfräser 2 mm' }));
  });

  it('one cutter that is not the drawing’s is said too: the program cuts with it', () => {
    renderCam('props');
    act(() => cam().setItem(plate, { kind: 'none' }));
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    expect(problems().getByTestId('cam-tools-summary').textContent).toContain(
      t('cam.tools.one', { tool: 'T4 V-Fräser 60°' }),
    );
    expect(changes()).toEqual([]);
  });

  it('does not offer a probe as the drawing’s cutter – one that is it already stays in the field, closed and named, and a program is still made', () => {
    renderCam('drawing');
    act(() =>
      useWorkshop
        .getState()
        .saveTool({ ...SMALL, id: 'probe1', number: 9, probe: true, name: 'Taster' }),
    );
    const drawing = () =>
      inWindow('drawing')
        .getByTestId('cam-drawing-props')
        .querySelector<HTMLSelectElement>('[data-find="cam-tool"] select')!;
    expect(options(drawing()).some((o) => o.value === 'probe1')).toBe(false);
    // the choices are the tools of the list that are no probe (the drawing's own among them, open)
    expect(options(drawing()).map((o) => o.value)).toEqual(['t1', 't2', 't3', 'v1', 'f2']);
    expect(options(drawing()).some((o) => o.disabled)).toBe(false);
    // a probe that is the drawing's cutter already (a stored setting, a project file): still cut with, no note – the
    // refusal is not built (cam-path26) – but visible, named as a probe and closed
    act(() => cam().setSettings({ toolId: 'probe1' }));
    cam().remake();
    expect(drawing().value).toBe('probe1');
    const chosen = options(drawing()).find((o) => o.value === 'probe1')!;
    expect(chosen.disabled).toBe(true);
    expect(chosen.text).toContain('Taster');
    expect(chosen.text).toContain(t('tools.probeShort'));
    expect(options(drawing()).filter((o) => o.disabled)).toHaveLength(1);
    expect(cam().toolNotes).toEqual([]);
    // a program is made and cut with it: the spindle on, no tool change, no T word
    expect(program()).toContain('M3');
    expect(changes()).toEqual([]);
    expect(program()).not.toMatch(/(^|\s)T\d/m);
    // leaving it is a choice like any other
    fireEvent.change(drawing(), { target: { value: 't3' } });
    expect(cam().settings.toolId).toBe('t3');
    expect(options(drawing()).some((o) => o.value === 'probe1')).toBe(false);
  });

  it('describes the program, not the plan: a cutter whose only part cannot be cut is no second tool', () => {
    renderCam('props');
    // the plate is cut with the small T5; a 1 mm circle is drilled with the drawing's T3 (6 mm), which the library
    // cannot do (hole-too-small), and the text that was cut with T3 is off – so T3 cuts nothing
    act(() => cam().setItem(text, { kind: 'none' }));
    act(() => cam().addSketch({ type: 'circle', d: 1 } as Sketch));
    const hole = items()[2]!;
    act(() => cam().setItem(hole.id, { kind: 'drill' }));
    fireEvent.change(field(1)!, { target: { value: 'f2' } });
    expect(cam().problems.map((p) => p.code)).toContain('hole-too-small');
    // one cutter in the program: no change of tool in it
    expect(changes()).toEqual([]);
    const summary = problems().getByTestId('cam-tools-summary');
    expect(summary.textContent).toContain(t('cam.tools.one', { tool: 'T5 Schaftfräser 2 mm' }));
    expect(summary.textContent).not.toContain(t('cam.tools.changeHint'));
    expect(summary.textContent).not.toContain('T3');
    // the cutter that cuts something and has no values of its own says so – the one that cuts nothing does not
    expect(problems().getAllByTestId('cam-tools-values')).toHaveLength(1);
    // …and with the hole off and the text cut again, T3 cuts again: two tools, a change between them
    act(() => cam().setItem(hole.id, { kind: 'none' }));
    act(() => cam().setItem(text, { kind: 'on' }));
    expect(changes()).toHaveLength(2);
    expect(problems().getByTestId('cam-tools-summary').textContent).toContain(
      t('cam.tools.changeHint'),
    );
  });

  it('a choice that is no longer in the list stays visible in the field, with a word for it – never "wie die Zeichnung"', () => {
    renderCam('props');
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    act(() => useWorkshop.getState().removeTool('v1'));
    const select = field(2)!;
    expect(select.value).toBe('v1');
    expect(options(select).find((o) => o.value === 'v1')!.text).toBe(
      t('cam.tools.gone', { id: 'v1' }),
    );
    // the window of the problems says what the program does about it
    const differences = problems().getByTestId('cam-differences');
    expect(within(differences).getAllByTestId('cam-difference')[0]!.textContent).toContain(
      'Das gewählte Werkzeug „v1“ gibt es in der Werkzeugliste nicht mehr',
    );
    expect(within(differences).getAllByTestId('cam-difference')[0]!.getAttribute('data-code')).toBe(
      'tool-missing',
    );
    // …and the drawing is cut with its own, so the hand-over is not locked
    expect(screen.getByTestId('cam-hand-over').hasAttribute('disabled')).toBe(false);
  });

  it('a tool list that no program can be made from: the red list says it, the hand-over is closed with the reason', () => {
    renderCam('props');
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    act(() => useWorkshop.getState().saveTool({ ...SMALL, number: 4 }));
    const refused = problems().getByTestId('cam-tool-notes');
    expect(refused.textContent).toContain(
      'Die Nummer T4 haben „V-Fräser 60°“ und „Schaftfräser 2 mm“',
    );
    expect(refused.textContent).toContain('Es wird kein Programm gemacht');
    expect(refused.querySelector('li')!.className).toBe('error');
    expect(screen.queryByTestId('cam-tools-summary')).toBeNull();
    const handOver = screen.getByTestId('cam-hand-over');
    expect(
      handOver.hasAttribute('disabled') || handOver.getAttribute('aria-disabled') === 'true',
    ).toBe(true);
    expect(handOver.getAttribute('data-reason')).toBe(t('cam.tools.noProgram'));
  });

  it('closes the series with the reason where a part has a cutter of its own', () => {
    renderCam('props');
    expect(screen.queryByTestId('series-own-tools')).toBeNull();
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    // (the entry to the series is on the tab "Zeichnung")
    showDrawer('drawing');
    expect(inWindow('drawing').getByTestId('series-own-tools').textContent).toBe(
      t('series.ownTools', { rows: '2' }),
    );
    const open = inWindow('drawing').getByRole('button', { name: t('series.open') });
    expect(open.hasAttribute('disabled') || open.getAttribute('aria-disabled') === 'true').toBe(
      true,
    );
  });

  it('a two-sided drawing says in the window of the problems why there is no program', () => {
    act(() => cam().setTwoSided({ thickness: 12 }));
    renderCam('props');
    fireEvent.change(field(2)!, { target: { value: 'v1' } });
    const notes = problems().getByTestId('cam-flip-notes');
    expect(notes.textContent).toContain(t('flip.notes.tools', { rows: '2' }));
    expect(notes.querySelector('li')!.className).toBe('error');
    expect(screen.getByTestId('cam-hand-over').hasAttribute('disabled')).toBe(true);
    // no summary of "2 Werkzeuge in einem Programm" above a note that says no program is made
    expect(screen.queryByTestId('cam-tools-summary')).toBeNull();
    // and "Zeichnung auf den Tisch legen" – the program of another drawing lies there – is closed with the reason
    act(() => useJob.getState().load('other.nc', 'G0 X1\n'));
    const show = screen.getByTestId('cam-show-drawing');
    expect(show.hasAttribute('disabled')).toBe(true);
    expect(show.getAttribute('data-reason')).toBe(t('cam.tools.noProgram'));
  });

  it('is found by the words an operator uses for several tools – in either language', () => {
    for (const query of [
      'mehrere werkzeuge',
      'werkzeug pro teil',
      'gravurfräser',
      'v-fräser',
      'vbit',
      'bohrer',
      'several tools',
      'tool per part',
      'm6',
    ]) {
      expect(
        findCommands(query)
          .slice(0, 5)
          .map((c) => c.id),
        query,
      ).toContain('camPartTool');
    }
  });

  it('is found by the quick search: an entry with an anchor on the field, a chain that ends in a place that is always there', () => {
    const entry = COMMANDS.find((c) => c.id === 'camPartTool')!;
    expect(entry).toBeDefined();
    expect(entry.anchor).toEqual(['cam-part-tool', 'cam-props']);
    renderCam(null);
    // the field is in the options of the part that is selected; with nothing selected the chain ends in the properties
    expect(document.querySelector('[data-find="cam-part-tool"]')).toBeNull();
    expect(document.querySelector('[data-find="cam-props"]')).not.toBeNull();
    act(() => cam().select(items()[0]!.group));
    expect(document.querySelector('[data-find="cam-part-tool"]')).not.toBeNull();
    // with nothing drawn the field is not there either, the window it ends in is
    act(() => cam().clear());
    expect(document.querySelector('[data-find="cam-part-tool"]')).toBeNull();
    expect(document.querySelector('[data-find="cam-props"]')).not.toBeNull();
  });
});
