// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamArrange } from '../src/components/CamArrange';
import { CamTools } from '../src/components/cam/CamTools';
import { CamLabelsCard } from '../src/components/CamLabelsCard';
import { t } from '../src/i18n';
import { START } from '../src/lib/camStart';
import { reveal } from '../src/lib/reveal';
import { useCam } from '../src/store/cam';
import { useCamHint } from '../src/store/camHint';
import { useCamImport } from '../src/store/camImport';
import { useUi } from '../src/store/ui';
import { cleanupCam, resetCam } from './camHarness';

/*
 * The column of the tools (Layout M): the card "Zeichnen" of the old panel as symbols. Rendered on its own – the
 * column needs nothing of the shell; `CamArrange` beside it is the properties window's body, where the text's words are.
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const column = () => screen.getByTestId('cam-add');
const tool = (name: string) => within(column()).getByRole('button', { name, exact: true } as never);

beforeEach(() => {
  resetCam();
  useCamImport.getState().reset();
  useCamHint.getState().clear();
  useUi.setState({ camDrawer: null, propsTab: 'drawing', labels: false });
});
afterEach(() => {
  cleanupCam();
  localStorage.clear();
});

describe('the column of the tools', () => {
  it('is a vertical toolbar named "Zeichnen", at the place the search leads to, with the tools in their order', () => {
    render(<CamTools />);
    const bar = screen.getByRole('toolbar', { name: t('camChrome.tools.group') });
    expect(bar).toBe(column());
    expect(bar.getAttribute('aria-orientation')).toBe('vertical');
    expect(bar.getAttribute('data-find')).toBe('cam-draw');
    // Rechteck, Kreis, Langloch, Text, Datei, Weitere Formen – then Messen (the flyout's own tools are hidden)
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      t('cam.shapes.rect'),
      t('cam.shapes.circle'),
      t('cam.shapes.slot'),
      t('cam.shapes.text'),
      t('cam.importFile'),
      t('camChrome.tools.more'),
      t('cam.arrange.measure'),
    ]);
    // every symbol is named by the old words, in the label and in the tooltip – and shows no word of its own
    for (const b of within(bar).getAllByRole('button')) {
      expect(b.getAttribute('title')).toBe(b.getAttribute('aria-label'));
      expect(b.querySelector('svg')).not.toBeNull();
      expect(b.textContent).toBe('');
    }
    // no tool "Auswählen" (a tap on a part selects it) and no hand here (it is in the view's buttons)
    expect(screen.queryByRole('button', { name: /Auswählen|Hand/ })).toBeNull();
  });

  it('is not there without a drawing', () => {
    cam().close();
    render(<CamTools />);
    expect(screen.queryByTestId('cam-add')).toBeNull();
  });

  it('puts a shape on the table with one tap each – selected, at its usual size, one step of undo, and says so', () => {
    render(<CamTools />);
    for (const shape of ['rect', 'circle', 'slot'] as const) {
      const steps = cam().past.length;
      fireEvent.click(tool(t(`cam.shapes.${shape}`)));
      const added = items().at(-1)!;
      expect(added.sketch).toEqual(START[shape]);
      expect(cam().selected).toBe(added.group);
      expect(cam().past.length).toBe(steps + 1);
      expect(useCamHint.getState().used).toMatchObject({
        key: 'camChrome.hint.added',
        params: { name: t(`cam.shapes.${shape}`) },
      });
    }
    expect(items()).toHaveLength(3);
    // a tap on a tool opens no window and changes no mode
    expect(useUi.getState().camDrawer).toBeNull();
    expect(cam().measure).toBe(false);
  });

  it('keeps the further shapes in a flyout beside "Weitere Formen": closed at first, opened by its button, closed by a choice', () => {
    render(<CamTools />);
    const more = tool(t('camChrome.tools.more'));
    expect(more.getAttribute('aria-expanded')).toBe('false');
    // closed: in the page (the search finds it) but not there for a role query
    expect(screen.queryByRole('button', { name: t('cam.shapes.star') })).toBeNull();
    expect(document.querySelector('[data-find="shape-star"]')).not.toBeNull();
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    const flyout = screen.getByTestId('cam-shapes-more');
    expect(
      within(flyout)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      t('cam.shapes.ellipse'),
      t('cam.shapes.star'),
      t('cam.shapes.gear'),
      t('cam.shapes.spiral'),
    ]);
    fireEvent.click(within(flyout).getByRole('button', { name: t('cam.shapes.star') }));
    expect(items().at(-1)!.sketch).toEqual(START.star);
    expect(cam().selected).toBe(items().at(-1)!.group);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    // the focus goes back to the button of the flyout (the choice is hidden now and cannot keep it)
    expect(document.activeElement).toBe(more);
    // each of the four puts its shape at its usual size
    for (const shape of ['ellipse', 'gear', 'spiral'] as const) {
      fireEvent.click(more);
      fireEvent.click(within(flyout).getByRole('button', { name: t(`cam.shapes.${shape}`) }));
      expect(items().at(-1)!.sketch).toEqual(START[shape]);
    }
    expect(items()).toHaveLength(4);
  });

  it('closes the flyout with a tap anywhere else', () => {
    render(<CamTools />);
    const more = tool(t('camChrome.tools.more'));
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    // a tap on its own button is no tap elsewhere; one on the page is
    fireEvent.pointerDown(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(document.body);
    expect(more.getAttribute('aria-expanded')).toBe('false');
  });

  it('is opened by the quick search without a click: the anchor of a further shape unfolds the flyout', () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('matchMedia', () => ({ matches: false }));
      const shown = vi.fn();
      Element.prototype.scrollIntoView = shown;
      render(<CamTools />);
      const more = tool(t('camChrome.tools.more'));
      expect(more.getAttribute('aria-expanded')).toBe('false');
      reveal(['shape-ellipse']);
      act(() => void vi.advanceTimersByTime(300));
      expect(more.getAttribute('aria-expanded')).toBe('true');
      // nothing was added, nothing pressed
      expect(items()).toHaveLength(0);
      expect(shown).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('puts a text on the table and opens the properties window on its tab "Teil", where the words take the keyboard', () => {
    render(
      <>
        <CamTools />
        <CamArrange />
      </>,
    );
    useUi.setState({ propsTab: 'drawing', camDrawer: null });
    fireEvent.click(tool(t('cam.shapes.text')));
    const text = items().at(-1)!;
    expect(text.sketch).toMatchObject({ type: 'text', text: t('cam.text.sample'), height: 20 });
    expect(cam().selected).toBe(text.group);
    expect(useUi.getState().propsTab).toBe('part');
    expect(useUi.getState().camDrawer).toBe('props');
    // the field of the words is in the card by then, focused, its text selected
    const words = screen.getByTestId('cam-text') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(words);
    expect(useCamHint.getState().used).toMatchObject({ key: 'camChrome.hint.addedText' });
  });

  it('switches "Messen" as a mode: pressed, with a filled ruler – and the hand ends it and it ends the hand', () => {
    render(<CamTools />);
    const measure = tool(t('cam.arrange.measure'));
    expect(measure.getAttribute('aria-pressed')).toBe('false');
    expect(measure.getAttribute('data-find')).toBe('cam-measure');
    expect(measure.getAttribute('data-testid')).toBe('cam-measure');
    expect(measure.querySelector('[data-filled]')).toBeNull();
    fireEvent.click(measure);
    expect(cam().measure).toBe(true);
    expect(measure.getAttribute('aria-pressed')).toBe('true');
    // not the colour alone: the data attribute that draws the rim, and the symbol is filled
    expect(measure.hasAttribute('data-pressed')).toBe(true);
    expect(measure.querySelector('[data-filled]')).not.toBeNull();
    // the hand ends it
    act(() => cam().setHand(true));
    expect(cam().measure).toBe(false);
    expect(measure.getAttribute('aria-pressed')).toBe('false');
    // and it ends the hand
    fireEvent.click(measure);
    expect(cam().hand).toBe(false);
    fireEvent.click(measure);
    expect(cam().measure).toBe(false);
    // no step of the drawing, nothing selected, nothing changed
    expect(cam().past.length).toBe(0);
    expect(items()).toHaveLength(0);
  });

  it('asks the hidden input for a file and takes a DXF or SVG drawing in', async () => {
    render(<CamTools />);
    const input = screen.getByTestId('cam-file') as HTMLInputElement;
    expect(input.hidden).toBe(true);
    expect(input.accept).toBe('.dxf,.svg,image/svg+xml');
    const click = vi.spyOn(input, 'click');
    fireEvent.click(tool(t('cam.importFile')));
    expect(click).toHaveBeenCalledTimes(1);
    const svg = `<?xml version="1.0"?>
      <svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="60mm" viewBox="0 0 240 120">
        <rect x="60" y="40" width="80" height="40"/>
        <text x="10" y="20">Halter</text>
      </svg>`;
    fireEvent.change(input, {
      target: {
        files: [{ name: 'halter.svg', size: svg.length, text: () => Promise.resolve(svg) }],
      },
    });
    await vi.waitFor(() => expect(items().length).toBeGreaterThan(0));
    // what the file could not give is noted: for the hint line, and for the Problems window
    expect(cam().project!.notes.map((n) => n.code)).toContain('svg-text');
    expect(useCamImport.getState().noticeAt).toBeGreaterThan(0);
    expect(useCamImport.getState().empty).toBe(false);
    expect(useCamHint.getState().used).toMatchObject({
      key: 'camChrome.hint.imported',
      params: { name: 'halter.svg' },
    });
  });

  it('says a file held nothing that can be cut, and lets go of that with the next shape', async () => {
    render(<CamTools />);
    const input = screen.getByTestId('cam-file') as HTMLInputElement;
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm"><text>x</text></svg>';
    fireEvent.change(input, {
      target: { files: [{ name: 'leer.svg', size: svg.length, text: () => Promise.resolve(svg) }] },
    });
    await vi.waitFor(() => expect(useCamImport.getState().empty).toBe(true));
    expect(items()).toHaveLength(0);
    fireEvent.click(tool(t('cam.shapes.rect')));
    expect(useCamImport.getState().empty).toBe(false);
    expect(useCamImport.getState().noticeAt).toBe(0);
  });

  it('keeps the hidden input of the project, for the button "Projekt öffnen …" of the drawing\'s window', () => {
    render(<CamTools />);
    const input = screen.getByTestId('cam-project-file') as HTMLInputElement;
    expect(input.hidden).toBe(true);
    expect(input.accept).toBe('.json,application/json');
  });

  it('forgets what the last file said and the function used last when it goes', () => {
    const view = render(<CamTools />);
    fireEvent.click(tool(t('cam.shapes.rect')));
    useCamImport.setState({ empty: true, noticeAt: 5 });
    expect(useCamHint.getState().used).not.toBeNull();
    view.unmount();
    expect(useCamHint.getState().used).toBeNull();
    expect(useCamImport.getState()).toMatchObject({ empty: false, noticeAt: 0 });
  });

  it('shows the words beside the symbols with "Beschriftungen zeigen" – the same names, the short word for the file', () => {
    useUi.setState({ labels: true });
    render(<CamTools />);
    expect(column().hasAttribute('data-labels')).toBe(true);
    const buttons = within(column()).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      t('cam.shapes.rect'),
      t('cam.shapes.circle'),
      t('cam.shapes.slot'),
      t('cam.shapes.text'),
      t('camChrome.tools.fileShort'),
      t('camChrome.tools.more'),
      t('cam.arrange.measure'),
    ]);
    // the name stays what it was (the visible word is in it: WCAG "label in name")
    expect(tool(t('cam.importFile')).textContent).toBe(t('camChrome.tools.fileShort'));
    expect(t('cam.importFile')).toContain(t('camChrome.tools.fileShort'));
    useUi.setState({ labels: false });
  });
});

describe('the switch "Beschriftungen zeigen" in the settings', () => {
  it('is a checkbox with its sentence, remembered for this device, off at first', () => {
    render(<CamLabelsCard />);
    const box = screen.getByRole('checkbox', { name: t('camChrome.tools.labels') });
    expect(box.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(t('camChrome.tools.labelsHint'))).not.toBeNull();
    expect(screen.getByText(t('camChrome.tools.labelsSaved'))).not.toBeNull();
    fireEvent.click(box);
    expect(useUi.getState().labels).toBe(true);
    expect(box.getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(localStorage.getItem('lowrider-control.camLabels')!)).toBe(true);
    fireEvent.click(box);
    expect(useUi.getState().labels).toBe(false);
    expect(JSON.parse(localStorage.getItem('lowrider-control.camLabels')!)).toBe(false);
  });

  it('is no key of the settings document: nothing of it goes to the Pi', () => {
    render(<CamLabelsCard />);
    fireEvent.click(screen.getByRole('checkbox', { name: t('camChrome.tools.labels') }));
    expect(localStorage.getItem('lowrider-control.settings')).toBeNull();
  });
});
