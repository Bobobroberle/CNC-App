// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../src/i18n';
import {
  alignDeltas,
  distributeDeltas,
  EDGES,
  unitsOf,
  type Axis,
  type Edge,
  type Spread,
} from '../src/lib/camArrange';
import { itemsBounds } from '../src/lib/camItems';
import { useCam } from '../src/store/cam';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';
import { closeWindows, inWindow, renderCam, resetChrome, stubObservers } from './camHarness';

/**
 * The actions of the properties window are grids of symbol buttons (Layout M, decision 8: "Symbole statt Text"; `SymbolGrid`
 * and `GridButton` in `ui/prop-row.tsx` / `components/cam/PropFields.tsx`). Every one of them keeps the name it had as a button
 * with words, and does what it did: the same store action with the same arguments – and the align and distribute buttons
 * move what `lib/camArrange` says. These cases hold both, one button at a time.
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const button = (name: string) => inWindow('props').getByRole('button', { name });
const boxes = () => items().map((i) => itemsBounds([i])!);

/** The names the buttons had before they were symbols – the accessible names the specs and the screen reader know */
const NAMES = {
  duplicate: 'Duplizieren',
  remove: 'Löschen',
  all: 'Alles auswählen',
  invert: 'Auswahl umkehren',
  group: 'Gruppieren',
  ungroup: 'Gruppierung aufheben',
  turnLeft: 'Um 90° nach links drehen',
  turnRight: 'Um 90° nach rechts drehen',
  mirrorX: 'Links und rechts spiegeln',
  mirrorY: 'Oben und unten spiegeln',
};

describe('the symbol grids of the properties window', () => {
  beforeEach(() => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
    stubObservers();
    closeWindows();
    resetChrome();
    useUi.setState({ labels: false, depth: {} });
    cam().add([rectangle(0, 0, 10, 10)]);
    cam().add([rectangle(30, 20, 20, 10)]);
    cam().add([rectangle(100, 5, 30, 40)]);
    cam().select('all');
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useUi.setState({ labels: false });
  });

  it('names every action as it was named, and shows nothing but the symbol', () => {
    renderCam('props');
    for (const [key, name] of Object.entries(NAMES)) {
      // the long names are the dictionary's (a test of what the words are, not of the grid)
      const button = inWindow('props').getByRole('button', { name });
      expect(button.getAttribute('title'), key).toBe(name);
      expect(button.textContent, key).toBe('');
      expect(button.querySelector('svg'), key).not.toBeNull();
    }
    for (const edge of EDGES) {
      const name = t(`cam.align.${edge}Label`);
      expect(button(name).textContent).toBe('');
      expect(button(name).getAttribute('title')).toBe(name);
    }
    for (const axis of ['h', 'v'] as const)
      for (const mode of ['gaps', 'centres'] as const) {
        const name = t(`cam.align.spread.${axis}.${mode}Label`);
        expect(button(name).querySelector('svg')).not.toBeNull();
      }
    // the grids are groups of their own names
    for (const group of [
      'camChrome.props.edit',
      'camChrome.props.turn',
      'camChrome.props.align',
    ] as const) {
      expect(inWindow('props').getByRole('group', { name: t(group) })).not.toBeNull();
    }
  });

  it('puts the word beside the symbol with "Beschriftungen zeigen", under the same name', () => {
    useUi.setState({ labels: true });
    renderCam('props');
    expect(button(NAMES.duplicate).textContent).toBe(t('cam.arrange.duplicate'));
    expect(button(t('cam.align.leftLabel')).textContent).toBe(t('cam.align.left'));
    expect(button(NAMES.turnLeft).textContent).toBe(t('cam.arrange.turnLeft'));
  });

  describe('each button calls the store action it called as a word button', () => {
    // (the spy is put on the state object before the render: every later state copies the function)
    const calls = {
      duplicate: ['duplicate', []],
      remove: ['removeSelection', []],
      all: ['selectAll', []],
      invert: ['invertSelection', []],
      group: ['group', []],
      turnLeft: ['rotate', [90]],
      turnRight: ['rotate', [-90]],
      mirrorX: ['mirror', ['x']],
      mirrorY: ['mirror', ['y']],
    } as const;
    for (const [key, [action, args]] of Object.entries(calls)) {
      it(`${NAMES[key as keyof typeof NAMES]} → ${action}(${args.join(', ')})`, () => {
        const spy = vi.spyOn(cam(), action as 'rotate').mockImplementation(() => {});
        renderCam('props');
        fireEvent.click(button(NAMES[key as keyof typeof NAMES]));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy.mock.calls[0]).toEqual([...args]);
      });
    }

    it('Gruppierung aufheben → ungroup() where a group can be taken apart', () => {
      act(() => cam().group());
      const spy = vi.spyOn(cam(), 'ungroup').mockImplementation(() => {});
      renderCam('props');
      fireEvent.click(button(NAMES.ungroup));
      expect(spy).toHaveBeenCalledTimes(1);
    });

    for (const edge of EDGES) {
      it(`${t(`cam.align.${edge}Label`)} → align('${edge}')`, () => {
        const spy = vi.spyOn(cam(), 'align').mockImplementation(() => {});
        renderCam('props');
        fireEvent.click(button(t(`cam.align.${edge}Label`)));
        expect(spy.mock.calls).toEqual([[edge]]);
      });
    }

    for (const axis of ['h', 'v'] as const)
      for (const mode of ['gaps', 'centres'] as const) {
        it(`${t(`cam.align.spread.${axis}.${mode}Label`)} → distribute('${axis}', '${mode}')`, () => {
          const spy = vi.spyOn(cam(), 'distribute').mockImplementation(() => {});
          renderCam('props');
          fireEvent.click(button(t(`cam.align.spread.${axis}.${mode}Label`)));
          expect(spy.mock.calls).toEqual([[axis, mode]]);
        });
      }
  });

  describe('align and distribute move the parts by the shifts of lib/camArrange', () => {
    const shifted = (
      before: ReturnType<typeof boxes>,
      deltas: ReadonlyMap<number, { dx: number; dy: number }>,
    ) =>
      before.map((b, i) => {
        const d = deltas.get(items()[i]!.group) ?? { dx: 0, dy: 0 };
        return {
          minX: b.minX + d.dx,
          minY: b.minY + d.dy,
          maxX: b.maxX + d.dx,
          maxY: b.maxY + d.dy,
        };
      });
    const same = (got: ReturnType<typeof boxes>, want: ReturnType<typeof boxes>) => {
      expect(got).toHaveLength(want.length);
      got.forEach((g, i) => {
        for (const side of ['minX', 'minY', 'maxX', 'maxY'] as const)
          expect(g[side], `part ${i} ${side}`).toBeCloseTo(want[i]![side], 9);
      });
    };

    for (const edge of EDGES) {
      it(`${edge}: every part moves by what alignDeltas says, and something moves`, () => {
        const before = boxes();
        const deltas = alignDeltas(unitsOf(items()), edge as Edge);
        renderCam('props');
        fireEvent.click(button(t(`cam.align.${edge}Label`)));
        same(boxes(), shifted(before, deltas));
        // (the three plates are not already aligned: the test would pass for nothing if nothing moved)
        expect(boxes()).not.toEqual(before);
      });
    }

    for (const [axis, mode] of [
      ['h', 'gaps'],
      ['h', 'centres'],
      ['v', 'gaps'],
      ['v', 'centres'],
    ] as [Axis, Spread][]) {
      it(`${axis}/${mode}: every part moves by what distributeDeltas says`, () => {
        const before = boxes();
        const deltas = distributeDeltas(unitsOf(items()), axis, mode);
        renderCam('props');
        fireEvent.click(button(t(`cam.align.spread.${axis}.${mode}Label`)));
        same(boxes(), shifted(before, deltas));
        expect(boxes()).not.toEqual(before);
      });
    }
  });

  it('closes the distribute symbols below three units, with the reason on the button', () => {
    act(() => cam().select(items()[0]!.group));
    act(() => cam().toggleSelect(items()[1]!.group));
    renderCam('props');
    const spread = button(t('cam.align.spread.h.gapsLabel'));
    expect(spread.hasAttribute('disabled')).toBe(true);
    expect(spread.getAttribute('data-reason')).toBe(t('cam.align.needThree'));
    // the six align symbols are open with two
    expect(button(t('cam.align.leftLabel')).hasAttribute('disabled')).toBe(false);
  });

  it('the deselect button is a symbol with its name, and lets go of the selection', () => {
    renderCam('props');
    const deselect = within(inWindow('props').getByTestId('cam-arrange')).getByRole('button', {
      name: t('cam.arrange.deselect'),
    });
    expect(deselect.textContent).toBe('');
    fireEvent.click(deselect);
    expect(cam().selected).toBeNull();
    // with nothing selected "Alles auswählen" is the one symbol there is
    expect(screen.getAllByRole('button', { name: NAMES.all }).length).toBeGreaterThan(0);
  });

  describe('the rows above the grids', () => {
    const typed = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    /** A drawn rectangle (it has its own measures: width, height, radius) – the plates of the scene have only their contours */
    const drawnRect = () => {
      cam().close();
      cam().addSketch(
        { type: 'rect', w: 100, h: 60, r: 0 },
        { minX: 0, minY: 0, maxX: 200, maxY: 200 },
      );
    };

    it('names the values of a rectangle on the left, in the order size, place, radius, angle, colour – each field keeps its name', () => {
      drawnRect();
      renderCam('props');
      const part = inWindow('props');
      const rows = Array.from(part.getByTestId('cam-arrange').querySelectorAll('.prop-row')).map(
        (el) => el.querySelector('.prop-label')!.textContent!.replace(/\s+mm$/, ''),
      );
      expect(rows.slice(0, 5)).toEqual(['Größe', 'Eckenradius', 'Lage', 'Winkel', 'Farbe']);
      for (const name of [
        'Breite (mm)',
        'Höhe (mm)',
        'Eckenradius (mm)',
        'X links (mm)',
        'Y unten (mm)',
        'Winkel (°)',
      ]) {
        expect(part.getByRole('textbox', { name }), name).not.toBeNull();
      }
      expect(part.getByRole('group', { name: 'Größe (mm)' })).not.toBeNull();
      expect(part.getByRole('group', { name: 'Lage (mm)' })).not.toBeNull();
    });

    it('typing in a field changes the part as it did: the width of the sketch, the place of the box', () => {
      drawnRect();
      renderCam('props');
      typed(inWindow('props').getByRole('textbox', { name: 'Breite (mm)' }), '55');
      expect(boxes()[0]!.maxX - boxes()[0]!.minX).toBeCloseTo(55, 6);
      typed(inWindow('props').getByRole('textbox', { name: 'X links (mm)' }), '7');
      expect(boxes()[0]!.minX).toBeCloseTo(7, 6);
      typed(inWindow('props').getByRole('textbox', { name: 'Y unten (mm)' }), '9');
      expect(boxes()[0]!.minY).toBeCloseTo(9, 6);
    });

    it('stands the options of the part (tabs, direction, cutter) with the values, above the grids of what can be done', () => {
      act(() => cam().select(items()[0]!.group));
      renderCam('props');
      const part = inWindow('props');
      const angle = part.getByRole('textbox', { name: 'Winkel (°)' });
      const tabs = part.getByRole('checkbox', { name: 'Haltestege' });
      const duplicate = button(NAMES.duplicate);
      expect(before(angle, tabs)).toBe(true);
      expect(before(tabs, duplicate)).toBe(true);
      expect(before(part.getByRole('combobox', { name: 'Farbe' }), duplicate)).toBe(true);
      // the tabs' button stands in the row of the switch, and the switch is still named "Haltestege"
      const open = part.getByTestId('cam-tabs-open');
      expect(open.closest('.prop-row')).toBe(tabs.closest('.prop-row'));
      expect(open.getAttribute('aria-label')).toBe(t('cam.tabsOpenOf', { n: 1 }));
    });

    it('keeps the values of a circle by its middle, and gives it no angle', () => {
      cam().add([{ closed: true, points: [], circle: { cx: 0, cy: 0, r: 5 } } as never]);
      act(() => cam().select(null));
      cam().close();
      cam().addSketch({ type: 'circle', d: 20 }, { minX: 0, minY: 0, maxX: 200, maxY: 200 });
      renderCam('props');
      const part = inWindow('props');
      expect(part.getByRole('textbox', { name: 'Durchmesser (mm)' })).not.toBeNull();
      expect(part.getByRole('group', { name: 'Mitte (mm)' })).not.toBeNull();
      expect(part.getByRole('textbox', { name: 'X Mitte (mm)' })).not.toBeNull();
      expect(part.queryByRole('textbox', { name: 'Winkel (°)' })).toBeNull();
    });
  });
});
