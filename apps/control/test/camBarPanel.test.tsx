// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { START } from '../src/lib/camStart';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import { cleanupCam, renderCam, resetCam } from './camHarness';
import { cam, items, program, scene } from './camToolsFixtures';
import { NO_ROW_CONTROLS, rowControls } from './rowControls';

const bar = () => screen.getByTestId('cam-bar');
// (the bar holds more selects and fields than these two – the cutter, the size –: they are found by their names)
const kind = () =>
  within(bar()).getByRole<HTMLSelectElement>('combobox', {
    name: /^Bearbeitung (Kontur \d+|der Auswahl)$/,
  });
const depth = () => within(bar()).getByRole<HTMLInputElement>('textbox', { name: /tiefe/i });
const reset = () => within(bar()).getByTestId<HTMLButtonElement>('cam-bar-reset');
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const pick = (...n: number[]) =>
  act(() =>
    cam().select(n.length === 1 ? items()[n[0]! - 1]!.group : n.map((i) => items()[i - 1]!.group)),
  );
const rows = () => screen.getAllByRole('listitem').filter((li) => li.classList.contains('cam-row'));

let plate = 0;
let hole = 0;
let text = 0;

beforeEach(resetCam);
afterEach(cleanupCam);

/** A plate (outside), a small circle (a hole to drill) and a text "Hi" (engraved), nothing selected */
function parts() {
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([circle(20, 15, 4)]);
  cam().addText('Hi', { height: 8 });
  [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
  cam().select(null);
}

describe('where the bar is and what it says when there is no part to edit', () => {
  it('is one bar, in every state', () => {
    renderCam();
    for (const state of ['empty', 'none', 'parts', 'holes']) {
      if (state === 'none') act(() => parts());
      if (state === 'parts') pick(1);
      if (state === 'holes') {
        act(() => cam().setTwoSided({ thickness: 10 }));
        act(() => cam().select(items().find((i) => i.registration === 1)!.group));
      }
      expect(screen.getAllByTestId('cam-bar'), state).toHaveLength(1);
      expect(bar().getAttribute('data-state'), state).toBe(state);
      // (where the bar lies – once the sticky head of the panel, now the top bar of the chrome – is the layout's, not this test's)
      expect(bar().classList.contains('cam-bar')).toBe(true);
    }
  });

  it('says that nothing is drawn, with an empty drawing – no controls', () => {
    renderCam();
    expect(bar().getAttribute('data-state')).toBe('empty');
    // (the tools are the column's, and what to do is the hint line's sentence under the picture: the bar says what IT is for,
    // so the empty state does not say the same twice)
    expect(bar().textContent).toBe(
      'Noch nichts gezeichnet – hier steht, wie ein Teil gefräst wird.',
    );
    expect(bar().textContent).not.toContain('antippen');
    expect(bar().querySelector('select, input, button')).toBeNull();
  });

  it('says what the drawing cuts with while nothing is selected – and follows the settings', () => {
    parts();
    renderCam();
    expect(bar().getAttribute('data-state')).toBe('none');
    expect(bar().textContent).toContain('Nichts ausgewählt – ein Teil antippen.');
    expect(bar().textContent).toContain(
      'Standard der Zeichnung: Frästiefe 6 mm · Gravurtiefe 1 mm · T3 Schaftfräser 6 mm',
    );
    act(() => cam().setSettings({ depth: 4.5, engraveDepth: 0.25 }));
    expect(bar().textContent).toContain('Frästiefe 4,5 mm · Gravurtiefe 0,25 mm');
    expect(bar().querySelector('select, input, button')).toBeNull();
  });

  it('says that registration holes have no operation of their own – and edits nothing of them', () => {
    parts();
    cam().setTwoSided({ thickness: 10 });
    renderCam();
    act(() => cam().select(items().find((i) => i.registration === 1)!.group));
    expect(bar().getAttribute('data-state')).toBe('holes');
    expect(bar().textContent).toContain('Passlöcher haben keine eigene Bearbeitung');
    expect(bar().querySelector('select, input, button')).toBeNull();
  });
});

describe('the bar for the parts that are selected', () => {
  beforeEach(parts);

  it('sets the kind of one part – and of all the parts selected, in one step of undo', () => {
    renderCam();
    pick(1);
    expect(kind().value).toBe('outside');
    expect(kind().getAttribute('aria-label')).toBe('Bearbeitung Kontur 1');
    expect([...kind().options].map((o) => o.value)).toEqual([
      'outside',
      'inside',
      'on',
      'pocket',
      'drill',
      'none',
    ]);
    fireEvent.change(kind(), { target: { value: 'pocket' } });
    expect(items()[0]!.kind).toBe('pocket');
    // everything: the kinds differ – "verschieden", closed – and a kind picked is every part's
    act(() => cam().select('all'));
    expect(kind().value).toBe('mixed');
    expect(kind().getAttribute('aria-label')).toBe('Bearbeitung der Auswahl');
    const mixed = [...kind().options].find((o) => o.value === 'mixed')!;
    expect(mixed.disabled).toBe(true);
    expect(mixed.textContent).toBe('verschieden');
    const steps = cam().past.length;
    fireEvent.change(kind(), { target: { value: 'inside' } });
    expect(items().map((i) => i.kind)).toEqual(['inside', 'inside', 'inside']);
    expect(cam().past.length).toBe(steps + 1);
    expect([...kind().options].some((o) => o.value === 'mixed')).toBe(false);
    act(() => cam().undo());
    expect(items().map((i) => i.kind)).toEqual(['pocket', 'drill', 'on']);
  });

  it('sets the depth of one part and of all the selected ones: what is typed is the program’s depth, with the parts’ numbers in the name', () => {
    renderCam();
    pick(1);
    expect(depth().getAttribute('aria-label')).toBe('Frästiefe Kontur 1 (mm)');
    type(depth(), '4');
    expect(items()[0]!.depth).toBe(4);
    expect(program()).toContain('Z-4');
    // two parts that are cut the same way
    act(() => cam().setItem(text, { kind: 'inside' }));
    pick(1, 3);
    expect(depth().getAttribute('aria-label')).toBe('Frästiefe der Auswahl (mm)');
    expect(depth().placeholder).toBe('verschieden');
    type(depth(), '2,5');
    expect(items().map((i) => i.depth)).toEqual([2.5, undefined, 2.5]);
    // a cut and a hole to drill: one word for both
    pick(1, 2);
    expect(bar().querySelector('.cam-bar-dcap')!.textContent).toBe('Fräs-/Bohrtiefe (mm)');
    expect(depth().getAttribute('aria-label')).toBe('Fräs-/Bohrtiefe der Auswahl (mm)');
  });

  it('holds what is typed in the depth field to the range of a project file: the field shows the number that is kept – also for a second number beyond it', () => {
    renderCam();
    pick(1);
    type(depth(), '60');
    expect(items()[0]!.depth).toBe(60);
    // beyond the largest: that number is taken – and shown, at once
    type(depth(), '600');
    expect(items()[0]!.depth).toBe(500);
    expect(depth().value).toBe('500');
    // …and one digit more gives the same number again, which must not leave "5000" in the field beside the 500 that is kept
    type(depth(), '5000');
    expect(items()[0]!.depth).toBe(500);
    expect(depth().value).toBe('500');
    // hand-checked: the program is made from the 500, not from what was typed
    expect(program()).toContain('Z-500');
    expect(program()).not.toContain('Z-5000');
    // below the smallest: the field takes nothing, as ever – the text stays, nothing is written
    type(depth(), '0,005');
    expect(depth().value).toBe('0,005');
    expect(items()[0]!.depth).toBe(500);
    type(depth(), '0,01');
    expect(items()[0]!.depth).toBe(0.01);
    // several parts: the same number for all
    pick(1, 2);
    type(depth(), '1234');
    expect(items().map((i) => i.depth)).toEqual([500, 500, undefined]);
    expect(depth().value).toBe('500');
  });

  it('says "eigener Wert" – not "verschieden" – where every part has the same depth of its own over different defaults', () => {
    renderCam();
    // a colour that sets a depth on one of the two parts: what they would fall back to differs
    act(() => cam().setColor('a', [items()[0]!.id]));
    act(() => cam().setColorValue('a', { depth: 3 }));
    pick(1, 2);
    expect(depth().value).toBe('');
    expect(depth().placeholder).toBe('verschieden');
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('verschieden');
    expect(bar().querySelector('[data-testid="cam-bar-source"]')!.textContent).toBe(
      'Die Teile haben verschiedene Werte.',
    );
    // one number typed for both: it is the same number, and the bar says so
    type(depth(), '6');
    expect(items().map((i) => i.depth)).toEqual([6, 6, undefined]);
    expect(depth().value).toBe('6');
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('eigener Wert');
    expect(bar().querySelector('[data-testid="cam-bar-source"]')!.textContent).toBe(
      'Eigener Wert bei allen Teilen: 6 mm',
    );
  });

  it('keeps what was typed for one part from showing in the field of the next: the field is the selection’s', () => {
    renderCam();
    pick(1);
    // something that is no number stays in the field (nothing is written)
    type(depth(), 'abc');
    expect(depth().value).toBe('abc');
    expect(items()[0]!.depth).toBeUndefined();
    pick(2);
    expect(depth().value).toBe('');
    expect(depth().placeholder).toBe('6');
  });

  it('has a reset that is always there: closed with its reason, open with an own number – and it takes the own numbers of all the selected away', () => {
    renderCam();
    pick(1, 2);
    expect(reset().disabled).toBe(true);
    expect(reset().getAttribute('data-reason')).toBe(
      'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
    );
    type(depth(), '3');
    expect(reset().disabled).toBe(false);
    expect(reset().getAttribute('aria-label')).toBe('Fräs-/Bohrtiefe der Auswahl: zurücksetzen');
    fireEvent.click(reset());
    expect(items().map((i) => i.depth)).toEqual([undefined, undefined, undefined]);
    pick(1);
    expect(reset().getAttribute('aria-label')).toBe('Frästiefe, Kontur 1: zurücksetzen');
  });

  it('closes the field of a part that is not cut, with the reason – the reset too – and the kind can open it again', () => {
    renderCam();
    pick(1);
    fireEvent.change(kind(), { target: { value: 'none' } });
    expect(depth().disabled).toBe(true);
    expect(depth().getAttribute('aria-label')).toBe('Tiefe Kontur 1 (mm)');
    expect(reset().disabled).toBe(true);
    expect(bar().querySelector('[data-testid="cam-bar-source"]')!.textContent).toBe(
      'Nicht fräsen – dieses Teil hat keine Tiefe.',
    );
    // the reason is on what a tap lands on – the closed field takes none itself (`pointer-events: none`), its wrapper does;
    // the app's ReasonLayer shows it (e2e/bar.spec.ts, e2e/ipad.spec.ts). It is not said twice: the sentence under the field
    // already describes it.
    expect(depth().closest('[data-reason]')!.getAttribute('data-reason')).toBe(
      'Nicht fräsen – dieses Teil hat keine Tiefe.',
    );
    expect(depth().closest('[data-slot="input-control"]')!.className).toContain(
      'pointer-events-none',
    );
    expect(depth().getAttribute('aria-description')).toBeNull();
    expect(depth().getAttribute('aria-describedby')).toBe(
      bar().querySelector('[data-testid="cam-bar-source"]')!.id,
    );
    // …and the word beside the field says it without a tap, where there is no room for the sentence
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('nicht gefräst');
    fireEvent.change(kind(), { target: { value: 'outside' } });
    expect(depth().disabled).toBe(false);
    expect(depth().closest('[data-reason]')).toBeNull();
  });

  it('makes the depth of an engraving beside cuts read-only "verschieden", with the reason – the reset still opens where a part has a number', () => {
    renderCam();
    pick(1, 3);
    expect(depth().disabled).toBe(true);
    expect(depth().placeholder).toBe('verschieden');
    expect(bar().querySelector('.cam-bar-dcap')!.textContent).toBe('Fräs-/Gravurtiefe (mm)');
    expect(bar().querySelector('[data-testid="cam-bar-source"]')!.textContent).toContain(
      'eigene Standardtiefe',
    );
    expect(depth().closest('[data-reason]')!.getAttribute('data-reason')).toContain(
      'eigene Standardtiefe',
    );
    // the word that says what the field is, where the sentence is not (a wide sheet) – the slot is there in every state
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('nur lesbar');
    // nothing typed is written there – and a part with its own number can be taken back to the default
    expect(reset().disabled).toBe(true);
    act(() => cam().setItem(text, { depth: 0.4 }));
    expect(reset().disabled).toBe(false);
    fireEvent.click(reset());
    expect(items()[2]!.depth).toBeUndefined();
    expect(depth().disabled).toBe(true);
  });

  it('names the way out in words where the engraving and the cuts are ONE group (an imported file with an open line): the tag and the reason say "Gruppierung aufheben" – no new control', () => {
    act(() => {
      // (a drawing of its own: the file is the only thing in it)
      scene();
      cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
      cam().setItem(items()[1]!.id, { kind: 'on' });
    });
    renderCam();
    act(() => cam().select(items()[0]!.group));
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    expect(depth().disabled).toBe(true);
    // the short tag beside the field (it is not "nur lesbar" alone – that word gives no way out)
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('Gruppe aufheben');
    // the reason of the closed field, shown on a tap, names the window, the tab and the button
    const reason = depth().closest('[data-reason]')!.getAttribute('data-reason')!;
    expect(reason).toContain('Gruppierung aufheben');
    expect(reason).toContain('Eigenschaften');
    expect(reason).toContain('Teil');
    // …and the bar holds no button for it: the way is in the properties window
    expect(within(bar()).queryByRole('button', { name: /Gruppierung/ })).toBeNull();
    // ungrouped, the same parts are single contours: the plain "nur lesbar" and the plain reason
    act(() => cam().ungroup());
    act(() => cam().select([items()[0]!.group, items()[1]!.group]));
    expect(bar().querySelector('.cam-bar-tag')!.textContent).toBe('nur lesbar');
    expect(depth().closest('[data-reason]')!.getAttribute('data-reason')).not.toContain(
      'Gruppierung aufheben',
    );
  });

  it('counts what it edits in the words of its caption, for a part, several parts, a file’s contours and a group', () => {
    renderCam();
    const who = () => bar().querySelector('.cam-bar-who')!.textContent;
    pick(2);
    expect(who()).toBe('Bearbeitung · Teil 2');
    pick(1, 2, 3);
    expect(who()).toBe('Bearbeitung · 3 Teile');
    // a file's contours are one group
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
    act(() => cam().select(items()[0]!.group));
    expect(who()).toBe('Bearbeitung · Gruppe aus 2 Konturen');
  });

  it('tells each row how it is cut, read-only, and has no kind or depth control of its own any more', () => {
    // (the rows are in the window of the parts)
    renderCam('parts');
    pick(2);
    for (const row of rows()) expect(rowControls(row)).toEqual(NO_ROW_CONTROLS);
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(rows()[0]!.querySelector('[data-testid="cam-summary"]')!.textContent).toBe(
      'Nicht fräsen',
    );
    // a part that is not cut has no field of its own either (its depth in the bar is called "Tiefe …", not "…tiefe")
    for (const row of rows()) expect(rowControls(row)).toEqual(NO_ROW_CONTROLS);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What the top bar adds to kind and depth (Layout M): the size, the cutter, a copy, the deletion, the way to the properties
// ---------------------------------------------------------------------------------------------------------------------

// (the size, the cutter, the copy and the deletion are a group beside the bar, not in it)
const extras = () => screen.getByTestId('cam-bar-extras');
const size = (name: string | RegExp) =>
  within(extras()).getByRole<HTMLInputElement>('textbox', { name });
const tool = () => within(extras()).getByRole<HTMLSelectElement>('combobox', { name: /^Werkzeug/ });
const more = () => screen.getByTestId<HTMLButtonElement>('cam-top-props');

describe('the size of what is selected, in the bar', () => {
  it('types a measure of a drawn shape into its own sketch, and the field follows what changes it from elsewhere', () => {
    cam().addSketch(START.rect);
    renderCam(null);
    expect(size('Breite Kontur 1 (mm)').value).toBe('100');
    expect(size('Höhe Kontur 1 (mm)').value).toBe('60');
    // the short words in front of the fields are their captions; the name above is the whole word
    expect([...extras().querySelectorAll('.cam-bar-cap')].map((c) => c.textContent)).toEqual([
      'B',
      'H',
    ]);
    type(size('Breite Kontur 1 (mm)'), '55');
    const sketch = () => items()[0]!.sketch as { w: number; h: number };
    expect([sketch().w, sketch().h]).toEqual([55, 60]);
    // a number on the way to another is a size at every digit, and the text typed stays as typed
    type(size('Höhe Kontur 1 (mm)'), '4');
    expect(sketch().h).toBe(4);
    type(size('Höhe Kontur 1 (mm)'), '45');
    expect(sketch().h).toBe(45);
    expect(size('Höhe Kontur 1 (mm)').value).toBe('45');
    // changed elsewhere (a handle, the card of the selection): the field shows it
    act(() => cam().setSketch(items()[0]!.id, { type: 'rect', w: 70, h: 45, r: 0 }, 'w'));
    expect(size('Breite Kontur 1 (mm)').value).toBe('70');
    // typed digits of a width are one step of undo, and undo gives the number back
    cam().undo();
    expect(sketch().w).not.toBe(70);
  });

  it('has the diameter of a circle alone – no height – and a slot’s length and width, an ellipse’s radii', () => {
    cam().addSketch(START.circle);
    renderCam(null);
    expect(within(extras()).queryByRole('textbox', { name: /^Höhe/ })).toBeNull();
    expect(size('Durchmesser Kontur 1 (mm)').value).toBe('20');
    type(size('Durchmesser Kontur 1 (mm)'), '25');
    expect((items()[0]!.sketch as { d: number }).d).toBe(25);
    act(() => cam().addSketch(START.slot));
    expect(size('Länge Kontur 2 (mm)').value).toBe('60');
    expect(size('Breite Kontur 2 (mm)').value).toBe('10');
    act(() => cam().addSketch(START.ellipse));
    expect(size('Radius X Kontur 3 (mm)').value).toBe('40');
    expect(size('Radius Y Kontur 3 (mm)').value).toBe('25');
  });

  it('sizes a part that has no sketch, and several parts, by the box – evenly: the height follows the width', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    renderCam(null);
    expect(size('Breite Kontur 1 (mm)').value).toBe('40');
    type(size('Breite Kontur 1 (mm)'), '80');
    expect(size('Höhe Kontur 1 (mm)').value).toBe('60');
    expect(size('Breite Kontur 1 (mm)').value).toBe('80');
    // the bar says so, in its title
    expect(screen.getByTestId('cam-bar-size').getAttribute('title')).toContain('gemeinsam');
    // two parts: the box of both, named for the selection
    act(() => cam().add([rectangle(100, 0, 20, 20)]));
    pick(1, 2);
    expect(size('Breite der Auswahl (mm)').value).toBe('120');
    expect(size('Höhe der Auswahl (mm)').value).toBe('60');
    type(size('Breite der Auswahl (mm)'), '60');
    expect(size('Höhe der Auswahl (mm)').value).toBe('30');
  });

  it('starts anew with the next thing selected: what was typed for one part does not stay for the next', () => {
    cam().addSketch(START.rect);
    cam().addSketch(START.rect);
    renderCam(null);
    pick(1);
    type(size('Breite Kontur 1 (mm)'), 'abc');
    expect(size('Breite Kontur 1 (mm)').value).toBe('abc');
    pick(2);
    expect(size('Breite Kontur 2 (mm)').value).toBe('100');
  });

  it('is closed, with the reason, where parts and registration holes are selected together – and says so on a tap', () => {
    cam().addSketch(START.rect);
    cam().setTwoSided({ thickness: 10 });
    renderCam(null);
    act(() => cam().select('all'));
    const width = size('Breite Kontur 1 (mm)');
    expect(width.disabled).toBe(true);
    expect(width.closest('[data-reason]')!.getAttribute('data-reason')).toContain('Passlöcher');
  });

  it('is not there where the bar is a message, and is there for a part that is not cut (it has a size all the same)', () => {
    renderCam(null);
    expect(screen.queryByTestId('cam-bar-extras')).toBeNull();
    act(() => cam().addSketch(START.rect));
    act(() => cam().setItem(items()[0]!.id, { kind: 'none' }));
    // (the size is the part's whatever its kind: a part that is not cut has a size, and keeps the field)
    expect(size('Breite Kontur 1 (mm)').disabled).toBe(false);
  });
});

describe('the cutter, in the bar', () => {
  beforeEach(parts);

  it('chooses the cutter of one part – "like the drawing" has no key – and opens a tool only where the cut can be made with it', () => {
    renderCam(null);
    pick(1);
    expect(tool().getAttribute('aria-label')).toBe('Werkzeug Kontur 1');
    expect(tool().value).toBe('');
    expect([...tool().options].map((o) => o.value)).toEqual(['', 't1', 't2', 't3', 'v1', 'f2']);
    expect(tool().options[0]!.textContent).toBe('T3 Schaftfräser 6 mm · Zeichnung');
    // a ball cutter and a V-bit are listed, closed, with their reason – for an outline
    const closed = [...tool().options].filter((o) => o.disabled).map((o) => o.value);
    expect(closed).toEqual(['t2', 'v1']);
    expect(tool().options[2]!.textContent).toContain('nur Gravur und Bohren');
    fireEvent.change(tool(), { target: { value: 'f2' } });
    expect(items()[0]!.toolId).toBe('f2');
    expect(tool().value).toBe('f2');
    // the first option is the way back and says what it gives – the drawing's cutter (T3), not the T5 the part has now
    expect(tool().options[0]!.textContent).toBe('T3 Schaftfräser 6 mm · Zeichnung');
    expect(tool().title).toBe('T3 Schaftfräser 6 mm · Zeichnung');
    fireEvent.change(tool(), { target: { value: '' } });
    expect('toolId' in items()[0]!).toBe(false);
    // an engraving can be cut with the V-bit: every tool is open for it
    pick(3);
    expect([...tool().options].some((o) => o.disabled)).toBe(false);
    fireEvent.change(tool(), { target: { value: 'v1' } });
    expect(items()[2]!.toolId).toBe('v1');
  });

  it('sets the cutter of several parts in one step, leaves the part that is not cut alone, and says "verschieden" where they differ', () => {
    renderCam(null);
    act(() => cam().setItem(hole, { kind: 'none' }));
    act(() => cam().setItem(text, { kind: 'outside' }));
    pick(1, 2, 3);
    expect(tool().getAttribute('aria-label')).toBe('Werkzeug der Auswahl');
    expect(tool().value).toBe('');
    const steps = cam().past.length;
    fireEvent.change(tool(), { target: { value: 'f2' } });
    expect(items().map((i) => i.toolId)).toEqual(['f2', undefined, 'f2']);
    expect(cam().past.length).toBe(steps + 1);
    expect(tool().value).toBe('f2');
    // they differ now
    act(() => cam().setItem(text, { toolId: 't1' }));
    expect(tool().value).toBe('mixed');
    const mixed = [...tool().options].find((o) => o.value === 'mixed')!;
    expect(mixed.disabled).toBe(true);
    expect(mixed.textContent).toBe('verschieden');
    cam().undo();
    cam().undo();
    expect(items().map((i) => i.toolId)).toEqual([undefined, undefined, undefined]);
  });

  it('is closed with its reason where nothing selected is cut, and keeps a cutter that is gone from the list in sight', () => {
    renderCam(null);
    pick(1);
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(tool().disabled).toBe(true);
    expect(tool().closest('[data-reason]')!.getAttribute('data-reason')).toBe(
      'Nicht fräsen – dieses Teil hat kein Werkzeug.',
    );
    act(() => cam().setItem(plate, { kind: 'outside', toolId: 'f2' }));
    expect(tool().disabled).toBe(false);
    act(() =>
      useWorkshop.setState({ tools: useWorkshop.getState().tools.filter((x) => x.id !== 'f2') }),
    );
    expect(tool().value).toBe('f2');
    expect([...tool().options].find((o) => o.value === 'f2')!.textContent).toBe(
      'Fehlt in der Liste: f2',
    );
  });

  it('says where the cutter comes from where the part names none: the colour’s', () => {
    renderCam(null);
    act(() => cam().setColor('a', [plate]));
    act(() => cam().setColorValue('a', { toolId: 'f2' }));
    pick(1);
    expect(tool().value).toBe('');
    expect(tool().options[0]!.textContent).toBe('T5 Schaftfräser 2 mm · Farbe A');
    // a cutter of the part's own does not change what the first option gives: the colour's, with the colour named
    fireEvent.change(tool(), { target: { value: 't1' } });
    expect(tool().value).toBe('t1');
    expect(tool().options[0]!.textContent).toBe('T5 Schaftfräser 2 mm · Farbe A');
    fireEvent.change(tool(), { target: { value: '' } });
    pick(1, 2);
    expect(tool().options[0]!.textContent).toBe('Zeichnung oder Farbe');
  });
});

describe('a copy and the deletion, in the bar', () => {
  beforeEach(parts);

  it('makes a copy to the right of the selection, selects it, and one undo takes it away', () => {
    renderCam(null);
    pick(1);
    const copy = within(extras()).getByRole('button', { name: 'Kopie anlegen' });
    expect(copy.getAttribute('title')).toContain('rechts neben');
    fireEvent.click(copy);
    expect(items()).toHaveLength(4);
    // the copy is the part selected now, 40 + the gap to the right of the plate (COPY_GAP)
    expect(bar().getAttribute('data-numbers')).toBe('4');
    expect(bar().getAttribute('data-count')).toBe('1');
    act(() => cam().undo());
    expect(items()).toHaveLength(3);
  });

  it('deletes the selection without asking – and undo brings it back, selected', () => {
    renderCam(null);
    pick(1, 2);
    fireEvent.click(within(extras()).getByRole('button', { name: 'Auswahl löschen' }));
    expect(items().map((i) => i.id)).toEqual([text]);
    expect(bar().getAttribute('data-state')).toBe('none');
    act(() => cam().undo());
    expect(items()).toHaveLength(3);
    expect(bar().getAttribute('data-count')).toBe('2');
  });

  it('has names of its own: none the properties window’s "Duplizieren" or "Löschen" could be taken for', () => {
    renderCam('props');
    pick(1);
    for (const name of ['Duplizieren', 'Löschen']) {
      expect(screen.getAllByRole('button', { name })).toHaveLength(1);
      expect(within(extras()).queryByRole('button', { name })).toBeNull();
    }
  });

  it('is only there where there is a part to copy and to delete', () => {
    renderCam(null);
    for (const state of ['none', 'parts']) {
      if (state === 'parts') pick(1);
      expect(screen.queryByTestId('cam-bar-duplicate') !== null, state).toBe(state === 'parts');
      expect(screen.queryByTestId('cam-bar-delete') !== null, state).toBe(state === 'parts');
    }
  });
});

describe('the way to the properties, "…"', () => {
  beforeEach(parts);

  it('is there in every state of the bar – and not in the bar itself', () => {
    renderCam(null);
    for (const state of ['none', 'parts']) {
      if (state === 'parts') pick(2);
      expect(screen.getAllByTestId('cam-top-props'), state).toHaveLength(1);
      expect(bar().contains(more()), state).toBe(false);
    }
    act(() => cam().clear());
    expect(screen.getAllByTestId('cam-top-props')).toHaveLength(1);
    expect(bar().getAttribute('data-state')).toBe('empty');
  });

  it('opens the properties on the drawing’s tab with nothing selected, on the part’s with a selection, and a second tap closes it', () => {
    renderCam(null);
    expect(more().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more());
    expect(useUi.getState().camDrawer).toBe('props');
    expect(useUi.getState().propsTab).toBe('drawing');
    expect(more().getAttribute('aria-expanded')).toBe('true');
    expect(more().getAttribute('data-pressed')).toBe('');
    fireEvent.click(more());
    expect(useUi.getState().camDrawer).toBeNull();
    expect(more().getAttribute('aria-expanded')).toBe('false');
    pick(1);
    fireEvent.click(more());
    expect(useUi.getState().camDrawer).toBe('props');
    expect(useUi.getState().propsTab).toBe('part');
    // it changes nothing of the drawing and sends nothing
    expect(items()).toHaveLength(3);
  });

  it('has a name the strip’s door and the nav row’s "Einstellungen" could not be taken for', () => {
    renderCam(null);
    expect(more().getAttribute('aria-label')).toBe('Eigenschaften öffnen');
    expect(more().getAttribute('title')).toContain('Teils');
  });
});

describe('the depth’s short word, for the narrow row', () => {
  it('is a WORD – "Tiefe", never a bare letter that reads as the tool – in the bar for the style sheet to show where the long word has no room, hidden from assistive technology', () => {
    parts();
    renderCam(null);
    pick(1);
    const short = bar().querySelector('.cam-bar-dshort')!;
    expect(short.textContent).toBe('Tiefe');
    expect(short.textContent!.length).toBeGreaterThan(1);
    expect(short.getAttribute('aria-hidden')).toBe('true');
    expect(short.getAttribute('title')).toBe('Frästiefe');
  });
});
