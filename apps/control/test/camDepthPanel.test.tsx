// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../src/i18n';
import { useUi } from '../src/store/ui';
import { cleanupCam, renderCam, resetCam } from './camHarness';
import { cam, items } from './camToolsFixtures';
import { NO_ROW_CONTROLS, rowControls } from './rowControls';

const rows = () => screen.getAllByRole('listitem').filter((li) => li.classList.contains('cam-row'));
/** The bar of the selection (pinned in the head) and the depth in it */
const bar = () => screen.getByTestId('cam-bar');
const block = () => bar().querySelector<HTMLElement>('.cam-bar-depth')!;
const label = () => bar().querySelector('.cam-bar-dcap')?.textContent;
const source = () => bar().querySelector<HTMLElement>('.cam-bar-source')!;
const field = (n: number, key: 'cam.depthOf' | 'cam.depthDrillOf' | 'cam.depthEngraveOf') =>
  screen.getByRole<HTMLInputElement>('textbox', { name: t(key, { n }) });
const reset = (n: number, word: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name: t('cam.depthResetOf', { word, n }) });
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
/** The bar is for the part that is selected: select part n (the one selected alone) */
const pick = (n: number) => act(() => cam().select(items()[n - 1]!.group));

describe('how deep a part is cut, in the bar of the selection', () => {
  let plate = 0;
  let hole = 0;
  let text = 0;
  beforeEach(() => {
    resetCam();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([circle(20, 15, 4)]);
    cam().addText('Hi', { height: 8 });
    [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
    cam().select(null);
  });
  afterEach(cleanupCam);

  it('is named by the kind of cut – the word is on the screen, and the name of the field holds it with the part’s number', () => {
    renderCam();
    pick(1);
    expect(label()).toBe('Frästiefe (mm)');
    expect(field(1, 'cam.depthOf').getAttribute('aria-label')).toBe('Frästiefe Kontur 1 (mm)');
    // a small circle is a hole to drill – a drilling depth; cut inside it is a cutting depth, along its line an engraving depth
    pick(2);
    expect(label()).toBe('Bohrtiefe (mm)');
    expect(field(2, 'cam.depthDrillOf').getAttribute('aria-label')).toBe('Bohrtiefe Kontur 2 (mm)');
    act(() => cam().setItem(hole, { kind: 'inside' }));
    expect(label()).toBe('Frästiefe (mm)');
    act(() => cam().setItem(hole, { kind: 'on' }));
    expect(label()).toBe('Gravurtiefe (mm)');
    // the text is engraved on its line
    pick(3);
    expect(label()).toBe('Gravurtiefe (mm)');
    expect(field(3, 'cam.depthEngraveOf').getAttribute('aria-label')).toBe(
      'Gravurtiefe Kontur 3 (mm)',
    );
    pick(1);
    act(() => cam().setItem(plate, { kind: 'pocket' }));
    expect(label()).toBe('Frästiefe (mm)');
  });

  it('says where the number comes from, in words, under the field – and the field is described by it', () => {
    renderCam();
    pick(1);
    expect(source().textContent).toBe('Wie die Zeichnung: 6 mm');
    expect(block().getAttribute('data-mode')).toBe('edit');
    // an engraving is told its own default
    pick(3);
    expect(source().textContent).toBe('Wie die Zeichnung: 1 mm');
    pick(1);
    expect(field(1, 'cam.depthOf').getAttribute('aria-describedby')).toBe(source().id);
    expect(source().id).not.toBe('');
    // the whole sentence is the title where the bar is too narrow for it
    expect(source().getAttribute('title')).toBe('Wie die Zeichnung: 6 mm');
    // a colour that sets the depth: "Wie Farbe A"
    act(() => {
      cam().setColor('a', [plate, text]);
      cam().setColorValue('a', { depth: 3, engraveDepth: 0.5 });
    });
    expect(source().textContent).toBe('Wie Farbe A: 3 mm');
    pick(3);
    expect(source().textContent).toBe('Wie Farbe A: 0,5 mm');
    // an own value says what it goes over – the colour's, not the drawing's
    pick(1);
    type(field(1, 'cam.depthOf'), '4');
    expect(source().textContent).toBe('Eigener Wert · Farbe A hat 3 mm');
    // …and over the drawing's once the colour is gone
    act(() => cam().setColor(null, [plate]));
    expect(source().textContent).toBe('Eigener Wert · die Zeichnung hat 6 mm');
  });

  it('has the short word for where the number comes from beside the field, for the room where there is no sentence', () => {
    renderCam();
    pick(1);
    const tag = () => bar().querySelector('.cam-bar-tag')?.textContent;
    expect(tag()).toBe('Standard');
    act(() => {
      cam().setColor('b', [plate]);
      cam().setColorValue('b', { depth: 3 });
    });
    expect(tag()).toBe('Farbe B');
    type(field(1, 'cam.depthOf'), '4');
    expect(tag()).toBe('eigener Wert');
  });

  it('has a reset that is always there: closed with its reason while the part has no depth of its own, then it takes the own one away', () => {
    renderCam();
    pick(1);
    const button = reset(1, 'Frästiefe');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('data-reason')).toBe(
      'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
    );
    expect(button.textContent).toBe('Zurücksetzen');
    act(() => {
      cam().setColor('a', [plate]);
      cam().setColorValue('a', { depth: 3 });
    });
    expect(reset(1, 'Frästiefe').getAttribute('data-reason')).toBe(
      'Kein eigener Wert eingetragen – es gilt der Wert von Farbe A.',
    );
    // a depth of its own opens it
    type(field(1, 'cam.depthOf'), '4');
    expect(items()[0]!.depth).toBe(4);
    expect(reset(1, 'Frästiefe').disabled).toBe(false);
    expect(reset(1, 'Frästiefe').getAttribute('data-reason')).toBeNull();
    // the tap takes the own value away: the field is empty again and shows what the part is cut to as its placeholder
    fireEvent.click(reset(1, 'Frästiefe'));
    expect(items()[0]!.depth).toBeUndefined();
    expect(field(1, 'cam.depthOf').value).toBe('');
    expect(field(1, 'cam.depthOf').placeholder).toBe('3');
    expect(source().textContent).toBe('Wie Farbe A: 3 mm');
    expect(reset(1, 'Frästiefe').disabled).toBe(true);
    // (typing the 4 and taking it away are changes of one field in a row: one step of undo, like emptying the field)
    act(() => cam().undo());
    expect(items()[0]!.depth).toBeUndefined();
    expect(source().textContent).toBe('Wie Farbe A: 3 mm');
  });

  it('keeps the placeholder semantics: the inherited number is only a placeholder – looking at the field or leaving it writes nothing, typing does', () => {
    renderCam();
    pick(1);
    const input = field(1, 'cam.depthOf');
    const steps = cam().past.length;
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('6');
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(items()[0]!.depth).toBeUndefined();
    expect(cam().past.length).toBe(steps);
    expect(input.value).toBe('');
    // typing the very number that is the placeholder pins it as an own value – an explicit act
    type(input, '6');
    expect(items()[0]!.depth).toBe(6);
    expect(source().textContent).toBe('Eigener Wert · die Zeichnung hat 6 mm');
    // an emptied field is the default again
    type(input, '');
    expect(items()[0]!.depth).toBeUndefined();
    expect(source().textContent).toBe('Wie die Zeichnung: 6 mm');
  });

  it('tells a part that is not cut so, with the reason, on a field that is closed – and the bar keeps its structure for every kind', () => {
    renderCam();
    pick(1);
    const parts = () =>
      [...bar().children].map((c) => [...c.classList].find((name) => name.startsWith('cam-bar-')));
    const cut = parts();
    expect(cut).toEqual([
      'cam-bar-who',
      'cam-bar-kind',
      'cam-bar-depth',
      'cam-bar-reset',
      'cam-bar-source',
    ]);
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(block().getAttribute('data-mode')).toBe('none');
    // a field that cannot be typed into – the reason is on a tap (a closed field takes none itself) – and the sentence under it
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Tiefe Kontur 1 (mm)' });
    expect(input.disabled).toBe(true);
    expect(input.closest('[data-reason]')!.getAttribute('data-reason')).toBe(
      'Nicht fräsen – dieses Teil hat keine Tiefe.',
    );
    expect(source().textContent).toBe('Nicht fräsen – dieses Teil hat keine Tiefe.');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Tiefe, Kontur 1: zurücksetzen' })
        .disabled,
    ).toBe(true);
    expect(parts()).toEqual(cut);
    // the anchor of the quick search is on the depth in every state the bar has a depth in
    expect(bar().querySelector('.cam-bar-field')!.getAttribute('data-find')).toBe('cam-depth');
    // a depth of its own is kept by the part, and is there again when it is cut once more
    act(() => cam().setItem(plate, { kind: 'outside', depth: 5 }));
    act(() => cam().setItem(plate, { kind: 'none' }));
    act(() => cam().setItem(plate, { kind: 'inside' }));
    expect(field(1, 'cam.depthOf').value).toBe('5');
    expect(parts()).toEqual(cut);
  });

  it('is not in the rows any more: a row says only the kind and the depth in words, in a slot of its own', () => {
    // (the rows are in the window of the parts)
    renderCam('parts');
    pick(2);
    for (const row of rows()) {
      expect(rowControls(row)).toEqual(NO_ROW_CONTROLS);
      expect(row.querySelectorAll('[data-testid="cam-summary"]')).toHaveLength(1);
    }
    expect(rows().map((r) => r.querySelector('[data-testid="cam-summary"]')!.textContent)).toEqual([
      'Außen · 6 mm tief',
      'Bohren · 6 mm tief',
      'Linie gravieren · 1 mm tief',
    ]);
    // the summary follows what is typed in the bar
    type(field(2, 'cam.depthDrillOf'), '2,5');
    expect(rows()[1]!.querySelector('[data-testid="cam-summary"]')!.textContent).toBe(
      'Bohren · 2,5 mm tief',
    );
    // …and a part that is not cut says "Nicht fräsen" and has no field either ("Tiefe Kontur 1 (mm)" in the bar, in no row)
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(rows()[0]!.querySelector('[data-testid="cam-summary"]')!.textContent).toBe(
      'Nicht fräsen',
    );
    for (const row of rows()) expect(rowControls(row)).toEqual(NO_ROW_CONTROLS);
  });

  it('names the values of the whole drawing as defaults – the engraving depth beside the cutting depth, out of "Erweitert"', () => {
    renderCam();
    const advanced = screen.getByTestId('cam-advanced');
    const depth = screen.getByLabelText<HTMLInputElement>('Standard-Frästiefe (mm)');
    const engrave = screen.getByLabelText<HTMLInputElement>('Standard-Gravurtiefe (mm)');
    expect(advanced.contains(depth)).toBe(false);
    expect(advanced.contains(engrave)).toBe(false);
    // side by side in one grid, and the first is the anchor of the quick search
    expect(depth.closest('.grid')).toBe(engrave.closest('.grid'));
    expect(depth.closest('[data-find]')!.getAttribute('data-find')).toBe('cam-default-depth');
    // what is left in "Erweitert" is the depth of one pass – it must not be taken for the depth of the cut
    expect(
      advanced.contains(screen.getByLabelText<HTMLInputElement>('Zustellung je Durchgang (mm)')),
    ).toBe(true);
    // the engraving default is what an engraved part says it is cut to
    type(engrave, '2');
    expect(cam().settings.engraveDepth).toBe(2);
    pick(3);
    expect(source().textContent).toBe('Wie die Zeichnung: 2 mm');
    type(depth, '7');
    pick(1);
    expect(source().textContent).toBe('Wie die Zeichnung: 7 mm');
  });

  it('calls the depth of a colour what it is – a cutting depth and an engraving depth', () => {
    // (the colours are on the tab of the drawing)
    renderCam('drawing');
    act(() => {
      cam().setColor('a', [plate]);
      useUi.setState({ depth: { camColors: 'more' } });
    });
    const card = screen.getByTestId('cam-color-a');
    expect(
      within(card).getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A' }),
    ).not.toBeNull();
    expect(
      within(card).getByRole('textbox', { name: 'Gravurtiefe (mm) von Farbe A' }),
    ).not.toBeNull();
    // (the row names the value with the short word and sets the unit as a quiet suffix after the number; the name of the field –
    // which adds the colour – keeps the whole label)
    const words = Array.from(card.querySelectorAll('.prop-label')).map((el) => el.textContent);
    expect(words).toContain('Frästiefe');
    expect(words).toContain('Gravurtiefe');
    expect(card.querySelectorAll('.prop-unit').length).toBeGreaterThanOrEqual(2);
  });

  it('says in the panel of the tabs that their height is no cutting depth', () => {
    // (the panel of a part's tabs is in the properties of the part)
    renderCam('props');
    act(() => cam().openTabs(plate));
    const panel = screen.getByTestId('cam-tabs');
    for (const name of ['Anzahl Stege', 'Stegbreite (mm)', 'Steghöhe (mm)']) {
      expect(within(panel).getByRole('textbox', { name }), name).not.toBeNull();
    }
    // (the row says the short word; the width and the height of a tab are one row, the unit said once after its word)
    const words = Array.from(panel.querySelectorAll('.prop-label')).map((el) => el.textContent);
    expect(words).toEqual(expect.arrayContaining(['Anzahl Stege']));
    const pair = within(panel).getByRole('group', { name: 'Steg (mm)' });
    expect(within(pair).getByRole('textbox', { name: 'Stegbreite (mm)' })).not.toBeNull();
    expect(within(pair).getByRole('textbox', { name: 'Steghöhe (mm)' })).not.toBeNull();
    expect(panel.textContent).toContain(
      'Die Steghöhe ist das Material, das am Steg stehen bleibt – keine Frästiefe.',
    );
  });

  it('shows the placeholder with the digits of the number: a quarter of a millimetre is "0,25"', () => {
    renderCam();
    pick(1);
    act(() => cam().setSettings({ depth: 0.25 }));
    expect(field(1, 'cam.depthOf').placeholder).toBe('0,25');
    expect(source().textContent).toBe('Wie die Zeichnung: 0,25 mm');
  });
});
