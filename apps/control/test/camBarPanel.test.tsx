// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamCard } from '../src/components/CamCard';
import { openCam } from '../src/store/camPlace';
import { useUi } from '../src/store/ui';
import { cam, items, program, resetTools, scene } from './camToolsFixtures';
import { NO_ROW_CONTROLS, rowControls } from './rowControls';

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const bar = () => screen.getByTestId('cam-bar');
const kind = () => within(bar()).getByRole<HTMLSelectElement>('combobox');
const depth = () => within(bar()).getByRole<HTMLInputElement>('textbox');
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

beforeEach(() => {
  scene();
  openCam();
  useUi.setState({ depth: {} });
});
afterEach(() => {
  cleanup();
  resetTools();
});

/** A plate (outside), a small circle (a hole to drill) and a text "Hi" (engraved), nothing selected */
function parts() {
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([circle(20, 15, 4)]);
  cam().addText('Hi', { height: 8 });
  [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
  cam().select(null);
}

describe('where the bar is and what it says when there is no part to edit', () => {
  it('is one bar, in the sticky head of the workspace, in every state', () => {
    render(<CamCard />);
    for (const state of ['empty', 'none', 'parts', 'holes']) {
      if (state === 'none') act(() => parts());
      if (state === 'parts') pick(1);
      if (state === 'holes') {
        act(() => cam().setTwoSided({ thickness: 10 }));
        act(() => cam().select(items().find((i) => i.registration === 1)!.group));
      }
      expect(screen.getAllByTestId('cam-bar'), state).toHaveLength(1);
      expect(bar().getAttribute('data-state'), state).toBe(state);
      expect(bar().closest('.workspace-head'), state).not.toBeNull();
      expect(bar().classList.contains('cam-bar')).toBe(true);
    }
  });

  it('says that nothing is drawn, with an empty drawing – no controls', () => {
    render(<CamCard />);
    expect(bar().getAttribute('data-state')).toBe('empty');
    expect(bar().textContent).toBe('Noch nichts gezeichnet – oben eine Form antippen.');
    expect(bar().querySelector('select, input, button')).toBeNull();
  });

  it('says what the drawing cuts with while nothing is selected – and follows the settings', () => {
    parts();
    render(<CamCard />);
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
    render(<CamCard />);
    act(() => cam().select(items().find((i) => i.registration === 1)!.group));
    expect(bar().getAttribute('data-state')).toBe('holes');
    expect(bar().textContent).toContain('Passlöcher haben keine eigene Bearbeitung');
    expect(bar().querySelector('select, input, button')).toBeNull();
  });
});

describe('the bar for the parts that are selected', () => {
  beforeEach(parts);

  it('sets the kind of one part – and of all the parts selected, in one step of undo', () => {
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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
    render(<CamCard />);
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

  it('counts what it edits in the words of its caption, for a part, several parts, a file’s contours and a group', () => {
    render(<CamCard />);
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
    render(<CamCard />);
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
