// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamCard } from '../src/components/CamCard';
import { t } from '../src/i18n';
import { openCam } from '../src/store/camPlace';
import { useUi } from '../src/store/ui';
import { cam, items, resetTools, scene } from './camToolsFixtures';

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const rows = () => screen.getAllByRole('listitem').filter((li) => li.classList.contains('cam-row'));
/** The block of a row that says how deep the part is cut */
const block = (n: number) => rows()[n - 1]!.querySelector<HTMLElement>('.cam-depth')!;
const label = (n: number) => block(n).querySelector('.cam-depth-label')?.textContent;
const source = (n: number) => block(n).querySelector('.cam-depth-source')!;
const field = (n: number, key: 'cam.depthOf' | 'cam.depthDrillOf' | 'cam.depthEngraveOf') =>
  screen.getByRole<HTMLInputElement>('textbox', { name: t(key, { n }) });
const reset = (n: number, word: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name: t('cam.depthResetOf', { word, n }) });
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

describe('how deep a part is cut, in the list', () => {
  let plate = 0;
  let hole = 0;
  let text = 0;
  beforeEach(() => {
    scene();
    openCam();
    useUi.setState({ depth: {} });
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([circle(20, 15, 4)]);
    cam().addText('Hi', { height: 8 });
    [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
    cam().select(null);
  });
  afterEach(() => {
    cleanup();
    resetTools();
  });

  it('is named by the kind of cut – the word is on the screen, and the name of the field holds it with the part’s number', () => {
    render(<CamCard />);
    expect(label(1)).toBe('Frästiefe');
    expect(field(1, 'cam.depthOf').getAttribute('aria-label')).toBe('Frästiefe Kontur 1 (mm)');
    // a small circle is a hole to drill – a drilling depth; cut inside it is a cutting depth, along its line an engraving depth
    expect(label(2)).toBe('Bohrtiefe');
    expect(field(2, 'cam.depthDrillOf').getAttribute('aria-label')).toBe('Bohrtiefe Kontur 2 (mm)');
    act(() => cam().setItem(hole, { kind: 'inside' }));
    expect(label(2)).toBe('Frästiefe');
    act(() => cam().setItem(hole, { kind: 'on' }));
    expect(label(2)).toBe('Gravurtiefe');
    // the text is engraved on its line
    expect(label(3)).toBe('Gravurtiefe');
    expect(field(3, 'cam.depthEngraveOf').getAttribute('aria-label')).toBe(
      'Gravurtiefe Kontur 3 (mm)',
    );
    act(() => cam().setItem(plate, { kind: 'pocket' }));
    expect(label(1)).toBe('Frästiefe');
  });

  it('says where the number comes from, in words, under the field – and the field is described by it', () => {
    render(<CamCard />);
    expect(source(1).textContent).toBe('Wie die Zeichnung: 6 mm');
    expect(block(1).getAttribute('data-source')).toBe('drawing');
    // an engraving is told its own default
    expect(source(3).textContent).toBe('Wie die Zeichnung: 1 mm');
    expect(field(1, 'cam.depthOf').getAttribute('aria-describedby')).toBe(source(1).id);
    expect(source(1).id).not.toBe('');
    // the whole sentence is the title where the row is too narrow for it
    expect(source(1).getAttribute('title')).toBe('Wie die Zeichnung: 6 mm');
    // a colour that sets the depth: "Wie Farbe A"
    act(() => {
      cam().setColor('a', [plate, text]);
      cam().setColorValue('a', { depth: 3, engraveDepth: 0.5 });
    });
    expect(source(1).textContent).toBe('Wie Farbe A: 3 mm');
    expect(block(1).getAttribute('data-source')).toBe('color');
    expect(source(3).textContent).toBe('Wie Farbe A: 0,5 mm');
    // an own value says what it goes over – the colour's, not the drawing's
    type(field(1, 'cam.depthOf'), '4');
    expect(source(1).textContent).toBe('Eigener Wert · Farbe A hat 3 mm');
    expect(block(1).getAttribute('data-source')).toBe('part');
    // …and over the drawing's once the colour is gone
    act(() => cam().setColor(null, [plate]));
    expect(source(1).textContent).toBe('Eigener Wert · die Zeichnung hat 6 mm');
  });

  it('has a reset that is always there: closed with its reason while the part has no depth of its own, then it takes the own one away', () => {
    render(<CamCard />);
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
    expect(source(1).textContent).toBe('Wie Farbe A: 3 mm');
    expect(reset(1, 'Frästiefe').disabled).toBe(true);
    // (typing the 4 and taking it away are changes of one field in a row: one step of undo, like emptying the field)
    act(() => cam().undo());
    expect(items()[0]!.depth).toBeUndefined();
    expect(source(1).textContent).toBe('Wie Farbe A: 3 mm');
  });

  it('keeps the placeholder semantics: the inherited number is only a placeholder – looking at the field or leaving it writes nothing, typing does', () => {
    render(<CamCard />);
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
    expect(block(1).getAttribute('data-source')).toBe('part');
    expect(source(1).textContent).toBe('Eigener Wert · die Zeichnung hat 6 mm');
    // an emptied field is the default again
    type(input, '');
    expect(items()[0]!.depth).toBeUndefined();
    expect(source(1).textContent).toBe('Wie die Zeichnung: 6 mm');
  });

  it('tells a part that is not cut so in the place of the field – the block keeps its structure for every kind', () => {
    render(<CamCard />);
    const parts = (n: number) =>
      [...block(n).children].map((c) =>
        [...c.classList].find((name) => name.startsWith('cam-depth-')),
      );
    const cut = parts(1);
    expect(cut).toEqual([
      'cam-depth-label',
      'cam-depth-field',
      'cam-depth-reset',
      'cam-depth-source',
    ]);
    act(() => cam().setItem(plate, { kind: 'none' }));
    expect(block(1).getAttribute('data-source')).toBe('none');
    expect(block(1).textContent).toBe('Nicht fräsen – dieses Teil hat keine Tiefe.');
    expect(block(1).querySelector('input, button')).toBeNull();
    // one block per row in every state, and the quick search's anchor on each
    for (let n = 1; n <= 3; n++) {
      expect(block(n).getAttribute('data-find')).toBe('cam-depth');
      expect(rows()[n - 1]!.querySelectorAll('.cam-depth')).toHaveLength(1);
    }
    // a depth of its own is kept by the part, and is there again when it is cut once more
    act(() => cam().setItem(plate, { kind: 'outside', depth: 5 }));
    act(() => cam().setItem(plate, { kind: 'none' }));
    act(() => cam().setItem(plate, { kind: 'inside' }));
    expect(field(1, 'cam.depthOf').value).toBe('5');
    expect(parts(1)).toEqual(cut);
  });

  it('names the values of the whole drawing as defaults – the engraving depth beside the cutting depth, out of "Erweitert"', () => {
    render(<CamCard />);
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
    expect(source(3).textContent).toBe('Wie die Zeichnung: 2 mm');
    type(depth, '7');
    expect(source(1).textContent).toBe('Wie die Zeichnung: 7 mm');
  });

  it('calls the depth of a colour what it is – a cutting depth and an engraving depth', () => {
    render(<CamCard />);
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
    // (the visible captions hold the words, so the name of the field – which adds the colour – holds the caption)
    expect(card.textContent).toContain('Frästiefe (mm)');
    expect(card.textContent).toContain('Gravurtiefe (mm)');
  });

  it('says in the panel of the tabs that their height is no cutting depth', () => {
    render(<CamCard />);
    act(() => cam().openTabs(plate));
    const panel = screen.getByTestId('cam-tabs');
    for (const name of ['Anzahl Stege', 'Stegbreite (mm)', 'Steghöhe (mm)']) {
      expect(within(panel).getByRole('textbox', { name }), name).not.toBeNull();
    }
    expect(panel.textContent).toContain(
      'Die Steghöhe ist das Material, das am Steg stehen bleibt – keine Frästiefe.',
    );
  });

  it('shows the placeholder with the digits of the number: a quarter of a millimetre is "0,25"', () => {
    render(<CamCard />);
    act(() => cam().setSettings({ depth: 0.25 }));
    expect(field(1, 'cam.depthOf').placeholder).toBe('0,25');
    expect(source(1).textContent).toBe('Wie die Zeichnung: 0,25 mm');
  });
});
