// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { circle, rectangle } from '@lowrider/cam';
import { DEFAULT_TOOLS, type Tool } from '@lowrider/workshop';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setDictionary, t, type DictionaryShape } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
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

  it('"Eintauchen" is there for the one pocket that is selected: four ways, Automatisch first and the default, a note for each, the hole of the helix', () => {
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam('props');
    const fold = props().getByTestId('cam-path');
    expect(fold.getAttribute('data-find')).toBe('cam-path-entry');
    // folded away until it is wanted – and open again as it was left
    expect(useUi.getState().depth.camPath).toBe('simple');
    fireEvent.click(within(fold).getByRole('button', { name: t('cam.path.pocketTitle') }));
    expect(useUi.getState().depth.camPath).toBe('more');
    // the four ways in the order of the choice, Automatisch first – a new pocket has no key and reads it
    const choice = props().getByRole('group', { name: t('cam.path.entry', { n: 1 }) });
    expect(
      within(choice)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Automatisch', 'Rampe', 'Helix', 'Gerade']);
    expect(items()[0]!.entry).toBeUndefined();
    expect(props().getByTestId('cam-entry-auto').getAttribute('aria-pressed')).toBe('true');
    expect(props().getByTestId('cam-entry-ramp').getAttribute('aria-pressed')).toBe('false');
    // (the angle goes with the note, a line of its own: the drawing's 5° – the angle that is SET; the note says where it is steeper)
    expect(props().getByTestId('cam-entry-note').textContent).toBe(
      `${t('cam.path.autoNote', { min: '3' })} ${t('cam.path.angle.drawing', { angle: '5' })}`,
    );
    // the hole of the helix is there in every state, closed with its reason unless the entry is a helix
    const hole = () => field(t('cam.path.helixDiameter'));
    expect(hole().disabled).toBe(true);
    expect(hole().closest('[data-reason]')!.getAttribute('data-reason')).toBe(
      t('cam.path.helixNeedsHelix'),
    );
    // the choice is the drawing's: one step, and the note follows it
    fireEvent.click(props().getByTestId('cam-entry-ramp'));
    expect(items()[0]!.entry).toBe('ramp');
    expect(props().getByTestId('cam-entry-ramp').getAttribute('aria-pressed')).toBe('true');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(
      `${t('cam.path.rampNote')} ${t('cam.path.angle.drawing', { angle: '5' })}`,
    );
    expect(hole().disabled).toBe(true);
    fireEvent.click(props().getByTestId('cam-entry-helix'));
    expect(items()[0]!.entry).toBe('helix');
    expect(props().getByTestId('cam-entry-helix').getAttribute('aria-pressed')).toBe('true');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(
      `${t('cam.path.helixNote')} ${t('cam.path.angle.drawingAtMost', { angle: '5' })}`,
    );
    // the field shows what an empty one takes, and the range with the cutter's numbers (6 mm: 9, 6.5 … 12)
    expect(hole().disabled).toBe(false);
    expect(hole().placeholder).toBe('9');
    expect(props().getByTestId('cam-helix-note').textContent).toBe(
      t('cam.path.helixDiameterNote', { usual: '9', least: '6,5', most: '12' }),
    );
    type(hole(), '8');
    expect(items()[0]!.helixDiameter).toBe(8);
    type(hole(), '');
    expect(items()[0]!.helixDiameter).toBeUndefined();
    // straight down says what it risks – and has no angle: it goes straight down
    fireEvent.click(props().getByTestId('cam-entry-plunge'));
    expect(items()[0]!.entry).toBe('plunge');
    expect(props().getByTestId('cam-entry-note').textContent).toBe(t('cam.path.plungeNote'));
    expect(props().queryByTestId('cam-entry-angle')).toBeNull();
    // a width typed for the helix goes when the entry is another – "Automatisch" takes none (the library ignores it)
    fireEvent.click(props().getByTestId('cam-entry-helix'));
    type(hole(), '8');
    fireEvent.click(props().getByTestId('cam-entry-auto'));
    expect(items()[0]!.entry).toBeUndefined();
    expect('entry' in items()[0]!).toBe(false);
    expect(items()[0]!.helixDiameter).toBeUndefined();
    // an explicit ramp is a key: it is no longer "no entry"
    fireEvent.click(props().getByTestId('cam-entry-ramp'));
    expect(items()[0]!.entry).toBe('ramp');
  });

  it('every choice of the entry is one step of undo, and Automatisch takes the key away again', () => {
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam('props');
    fireEvent.click(
      within(props().getByTestId('cam-path')).getByRole('button', {
        name: t('cam.path.pocketTitle'),
      }),
    );
    const entry = () => items()[0]!.entry;
    fireEvent.click(props().getByTestId('cam-entry-helix'));
    fireEvent.click(props().getByTestId('cam-entry-plunge'));
    expect(entry()).toBe('plunge');
    act(() => cam().undo());
    expect(entry()).toBe('helix');
    expect(props().getByTestId('cam-entry-helix').getAttribute('aria-pressed')).toBe('true');
    act(() => cam().undo());
    expect(entry()).toBeUndefined();
    expect(props().getByTestId('cam-entry-auto').getAttribute('aria-pressed')).toBe('true');
    act(() => cam().redo());
    expect(entry()).toBe('helix');
    // the pocket's own way back to Automatisch is a step as well
    fireEvent.click(props().getByTestId('cam-entry-auto'));
    expect(entry()).toBeUndefined();
    act(() => cam().undo());
    expect(entry()).toBe('helix');
  });

  it('the notes keep their place: every note of a choice is in the page, the chosen one shown and named, the others hidden from everyone', () => {
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam('props');
    fireEvent.click(
      within(props().getByTestId('cam-path')).getByRole('button', {
        name: t('cam.path.pocketTitle'),
      }),
    );
    for (const [stack, keys, chosen] of [
      ['cam-entry-note', ['auto', 'ramp', 'helix', 'plunge'], 'auto'],
      ['cam-strategy-note', ['rings', 'spiral', 'spiralBlocked', 'spiralWide'], 'rings'],
    ] as const) {
      const place = props().getByTestId(stack).parentElement!;
      expect(place.classList.contains('prop-note-stack')).toBe(true);
      const notes = [...place.querySelectorAll('p')];
      expect(notes.map((n) => n.getAttribute('data-note'))).toEqual(keys);
      for (const n of notes) {
        const shown = n.getAttribute('data-note') === chosen;
        // only the chosen one has the test id and is seen; the rest is `aria-hidden` and marked hidden (CSS: visibility)
        expect(n.hasAttribute('data-testid'), n.getAttribute('data-note')!).toBe(shown);
        expect(n.getAttribute('aria-hidden') === 'true', n.getAttribute('data-note')!).toBe(!shown);
        expect(n.hasAttribute('data-hidden'), n.getAttribute('data-note')!).toBe(!shown);
      }
    }
    // (CSS is not loaded in jsdom: the rule that lays them in one cell and hides the others is held by its own test)
    const css = readFileSync(join(__dirname, '../src/styles/camprops.css'), 'utf8');
    expect(css).toMatch(/\.prop-note-stack > \.prop-note \{\s*grid-area: 1 \/ 1;/);
    expect(css).toMatch(/\.prop-note\[data-hidden\] \{\s*visibility: hidden;/);
  });

  describe("the angle the notes name is the one in force for THIS part's cutter", () => {
    const angleOf = () => props().getByTestId('cam-entry-angle').textContent;
    const open = () => {
      renderCam('props');
      fireEvent.click(
        within(props().getByTestId('cam-path')).getByRole('button', {
          name: t('cam.path.pocketTitle'),
        }),
      );
    };
    /** A pocket in the drawing's cutter (T2, the beforeEach's) */
    const pocket = () => {
      cam().add([rectangle(0, 0, 60, 40)]);
      act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    };
    const withTools = (...own: Tool[]) =>
      useWorkshop.setState({ tools: [...DEFAULT_TOOLS.map((x) => ({ ...x })), ...own] });

    it("the drawing's angle, and where it is – also in the decimals the field holds", () => {
      pocket();
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe(t('cam.path.angle.drawing', { angle: '5' }));
      expect(angleOf()).toBe('Winkel: 5° (Zeichnung, unter „Erweitert“)');
      act(() => cam().setSettings({ rampAngle: 4.5 }));
      expect(angleOf()).toBe('Winkel: 4,5° (Zeichnung, unter „Erweitert“)');
    });

    it('a part cut with a tool that names an angle of its own: that angle, "vom Werkzeug" – for Rampe, Helix and Automatisch', () => {
      withTools({ ...SMALL, cutting: { rampAngle: 8 } });
      pocket();
      act(() => cam().setItem(items()[0]!.id, { toolId: 'f2' }));
      open();
      expect(angleOf()).toBe('Winkel: 8° (vom Werkzeug)');
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe('Winkel: 8° (vom Werkzeug)');
      fireEvent.click(props().getByTestId('cam-entry-helix'));
      expect(angleOf()).toBe('Winkel: höchstens 8° (vom Werkzeug)');
      // the number is the cutter's: another angle in the tool list is another note, at once
      act(() => useWorkshop.getState().saveTool({ ...SMALL, cutting: { rampAngle: 3.5 } }));
      expect(angleOf()).toBe('Winkel: höchstens 3,5° (vom Werkzeug)');
      // taken away again: the drawing's
      act(() => useWorkshop.getState().saveTool({ ...SMALL }));
      expect(angleOf()).toBe('Winkel: höchstens 5° (Zeichnung, unter „Erweitert“)');
    });

    it('says what is cut, not what is typed: below 0.5° the library works with 0.5°, and a ramp at 90° is no ramp – held against the programs', () => {
      withTools({ ...SMALL, cutting: { rampAngle: 0.3 } });
      pocket();
      act(() => cam().setItem(items()[0]!.id, { toolId: 'f2' }));
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      // the tool says 0.3 – the note says what the library cuts (0.5), for the ramp and for the helix and the automatic way
      expect(angleOf()).toBe('Winkel: 0,5° (vom Werkzeug)');
      fireEvent.click(props().getByTestId('cam-entry-helix'));
      expect(angleOf()).toBe('Winkel: höchstens 0,5° (vom Werkzeug)');
      // …and that is so: the programs of 0.3 and of 0.5 are one, those of 0.5 and 1 are not (the library's floor is where the note puts it)
      const made = (entry: 'ramp' | 'helix', angle: number) => {
        act(() => {
          cam().setPath(items()[0]!.id, { entry });
          cam().setSettings({ rampAngle: angle });
          cam().setItem(items()[0]!.id, { toolId: undefined });
          cam().remake();
        });
        return useJob.getState().lines.join('\n');
      };
      for (const entry of ['ramp', 'helix'] as const) {
        expect(made(entry, 0.3), entry).toBe(made(entry, 0.5));
        expect(made(entry, 0.5), entry).not.toBe(made(entry, 1));
      }
      // a ramp at 90° goes straight down: the program is not the one of 89.9°, and the note does not promise a ramp
      expect(made('ramp', 90)).not.toBe(made('ramp', 89.9));
      act(() => cam().setSettings({ rampAngle: 90 }));
      expect(props().getByTestId('cam-entry-note').textContent).toContain(
        t('cam.path.rampStraightNote'),
      );
      expect(angleOf()).toBe('Winkel: 90° (Zeichnung, unter „Erweitert“)');
      act(() => cam().setSettings({ rampAngle: 89.9 }));
      expect(props().getByTestId('cam-entry-note').textContent).toContain(t('cam.path.rampNote'));
    });

    it('says that a ramp is steeper than set where the pocket is small – and that is so: the angle only decides where the first ring is long enough', () => {
      pocket();
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      // the words: one lap at most, steeper in small pockets – for the ramp and for the ramp the automatic way falls back to
      expect(props().getByTestId('cam-entry-note').textContent).toContain('längstens eine Runde');
      expect(props().getByTestId('cam-entry-note').textContent).toContain('kleinen Taschen');
      fireEvent.click(props().getByTestId('cam-entry-auto'));
      expect(props().getByTestId('cam-entry-note').textContent).toContain('kleinen Taschen');
      // the proof, in programs: in a small pocket (no helix fits, the first ring is short) a gentle angle changes nothing –
      // the ramp is cut off at one lap – while in the 60 × 40 plate it does
      const made = (angle: number) => {
        act(() => {
          cam().setPath(items()[0]!.id, { entry: 'ramp' });
          cam().setSettings({ rampAngle: angle });
          cam().remake();
        });
        return useJob.getState().lines.join('\n');
      };
      expect(made(2)).not.toBe(made(5));
      act(() => cam().scale(8 / 60));
      act(() => cam().remake());
      expect(made(1)).toBe(made(2));
      expect(made(2)).toBe(made(3));
    });

    it("names the cutters the automatic helix is for – from the library's own number – and, at 90°, that where none fits it goes straight down", () => {
      pocket();
      open();
      expect(props().getByTestId('cam-entry-note').textContent).toContain('ab 3 mm');
      act(() => cam().setSettings({ rampAngle: 90 }));
      expect(props().getByTestId('cam-entry-note').textContent).toContain(
        t('cam.path.autoStraightNote', { min: '3' }),
      );
      expect(props().getByTestId('cam-entry-note').textContent).not.toContain('Rampe');
      // the helix, where it fits, is still there at 90°: a program with arcs for the 60 × 40 plate
      expect(useJob.getState().lines.join('\n')).toMatch(/\bG[23] /);
      act(() => cam().setSettings({ rampAngle: 89.9 }));
      expect(props().getByTestId('cam-entry-note').textContent).toContain(
        t('cam.path.autoNote', { min: '3' }),
      );
    });

    it('the drawing\'s own cutter keeps the drawing\'s angle even where its tool names one – that is for "Werte vorschlagen"', () => {
      withTools();
      useWorkshop.setState({
        tools: DEFAULT_TOOLS.map((x) =>
          x.id === 't2' ? { ...x, cutting: { rampAngle: 12 } } : { ...x },
        ),
      });
      pocket();
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe('Winkel: 5° (Zeichnung, unter „Erweitert“)');
    });

    it("a cutter without an angle of its own cuts at the drawing's – a part with no cutter of its own as well", () => {
      withTools({ ...SMALL });
      pocket();
      act(() => cam().setItem(items()[0]!.id, { toolId: 'f2' }));
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe('Winkel: 5° (Zeichnung, unter „Erweitert“)');
    });

    it('the note follows the part that is selected: two pockets, two cutters, two angles', () => {
      withTools({ ...SMALL, cutting: { rampAngle: 8 } });
      cam().add([rectangle(0, 0, 60, 40), rectangle(80, 0, 60, 40)]);
      act(() => {
        cam().ungroup();
        for (const i of items()) cam().setItem(i.id, { kind: 'pocket', tabs: false });
        cam().setItem(items()[1]!.id, { toolId: 'f2' });
        cam().select(items()[0]!.group);
      });
      open();
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe('Winkel: 5° (Zeichnung, unter „Erweitert“)');
      act(() => cam().select(items()[1]!.group));
      fireEvent.click(props().getByTestId('cam-entry-ramp'));
      expect(angleOf()).toBe('Winkel: 8° (vom Werkzeug)');
    });

    it('in English, with the same numbers and sources', () => {
      withTools({ ...SMALL, cutting: { rampAngle: 8 } });
      pocket();
      act(() => cam().setItem(items()[0]!.id, { toolId: 'f2' }));
      open();
      setDictionary(en as unknown as DictionaryShape);
      try {
        // (the notes are drawn again by a change of the choice)
        fireEvent.click(props().getByTestId('cam-entry-ramp'));
        expect(angleOf()).toBe('Angle: 8° (from the tool)');
        // the reason of the hole width, in English, names the choices as the buttons do and says what "Automatic" takes
        const reason = field(t('cam.path.helixDiameter')).closest('[data-reason]')!;
        expect(reason.getAttribute('data-reason')).toBe(
          'The hole width only applies to a plunge with “Helix” – “Automatic” takes 1.5 × the cutter, else 1.25 ×.',
        );
        expect(props().getByTestId('cam-entry-helix').textContent).toBe('Helix');
        expect(props().getByTestId('cam-entry-auto').textContent).toBe('Automatic');
        act(() => cam().setItem(items()[0]!.id, { toolId: undefined }));
        expect(angleOf()).toBe('Angle: 5° (drawing, under “Advanced”)');
      } finally {
        setDictionary(de as unknown as DictionaryShape);
      }
    });
  });

  describe('"Ausräumen": rings or spiral, and what the spiral asks of the pocket', () => {
    const open = () => {
      cam().add([rectangle(0, 0, 60, 40)]);
      act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
      renderCam('props');
      fireEvent.click(
        within(props().getByTestId('cam-path')).getByRole('button', {
          name: t('cam.path.pocketTitle'),
        }),
      );
    };
    const note = () => props().getByTestId('cam-strategy-note');

    it('rings are the default and no key; a spiral is a key, each choice one step of undo, and rings take it away again', () => {
      open();
      const choice = props().getByRole('group', { name: t('cam.path.strategy', { n: 1 }) });
      expect(
        within(choice)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Ringe', 'Spirale']);
      expect(props().getByTestId('cam-strategy-rings').getAttribute('aria-pressed')).toBe('true');
      expect(note().textContent).toBe(t('cam.path.ringsNote'));
      expect(items()[0]!.strategy).toBeUndefined();
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      expect(items()[0]!.strategy).toBe('spiral');
      expect(props().getByTestId('cam-strategy-spiral').getAttribute('aria-pressed')).toBe('true');
      // what it does, in words, and what it asks – the limit from the library's constant, not a number written here
      expect(note().textContent).toBe(t('cam.path.spiralNote', { max: '50' }));
      expect(note().textContent).toContain('ohne Abheben');
      expect(note().textContent).toContain('seitlich');
      expect(note().textContent).toContain('Inseln');
      expect(note().textContent).toContain('Engstellen');
      expect(note().textContent).toContain('50 %');
      expect(props().queryByTestId('cam-strategy-wide')).toBeNull();
      act(() => cam().undo());
      expect(items()[0]!.strategy).toBeUndefined();
      expect(props().getByTestId('cam-strategy-rings').getAttribute('aria-pressed')).toBe('true');
      act(() => cam().redo());
      expect(items()[0]!.strategy).toBe('spiral');
      fireEvent.click(props().getByTestId('cam-strategy-rings'));
      expect('strategy' in items()[0]!).toBe(false);
      // the entry and the clearing are two choices: neither touches the other
      fireEvent.click(props().getByTestId('cam-entry-helix'));
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      expect([items()[0]!.entry, items()[0]!.strategy]).toEqual(['helix', 'spiral']);
    });

    it("says BEFORE the program is made that the stepover is too wide for the spiral – the stepover of the part's own cutter", () => {
      open();
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      // the drawing's 40 % and exactly half are fine; above half the pocket is cleared in rings and the note says so
      act(() => cam().setSettings({ stepover: 0.5 }));
      expect(props().queryByTestId('cam-strategy-wide')).toBeNull();
      act(() => cam().setSettings({ stepover: 0.6 }));
      expect(props().getByTestId('cam-strategy-wide').textContent).toBe(
        t('cam.path.spiralTooWide', { stepover: '60', max: '50' }),
      );
      // it stands in the place of the note of the spiral – one note in that room, not two
      expect(note().textContent).toBe(t('cam.path.spiralTooWide', { stepover: '60', max: '50' }));
      // (a stepover is shown to a tenth of a percent: 50,4 is above half and does not read as "50")
      act(() => cam().setSettings({ stepover: 0.504 }));
      expect(props().getByTestId('cam-strategy-wide').textContent).toContain('50,4 %');
      // the note is laid in its place with the hidden one for rings too: the place is as tall with the choice on rings
      fireEvent.click(props().getByTestId('cam-strategy-rings'));
      expect(note().textContent).toBe(t('cam.path.ringsNote'));
      const spare = note().parentElement!.querySelector('[data-note="spiralWide"]')!;
      expect(spare.textContent).toContain(
        t('cam.path.spiralTooWide', { stepover: '50,4', max: '50' }),
      );
      // a cutter with a stepover of its own: the part's own cutter's is the one – a narrow one makes the note go for THIS part
      act(() => cam().setSettings({ stepover: 0.4 }));
      useWorkshop.setState({
        tools: [...DEFAULT_TOOLS.map((x) => ({ ...x })), { ...SMALL, cutting: { stepover: 0.75 } }],
      });
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      expect(props().queryByTestId('cam-strategy-wide')).toBeNull();
      act(() => cam().setItem(items()[0]!.id, { toolId: 'f2' }));
      // (a share of 0.75 of the cutter's diameter)
      expect(props().getByTestId('cam-strategy-wide').textContent).toBe(
        t('cam.path.spiralTooWide', { stepover: '75', max: '50' }),
      );
    });

    it('says once the program is made that the pocket cannot be spiralled – an island – and only for the part it is about', () => {
      // a plate with a hole drawn in it: the frame is the pocket, the other part its island (cut on its line)
      cam().add([rectangle(0, 0, 80, 60)]);
      cam().add([rectangle(30, 20, 50, 40)]);
      const [frame, island] = items().map((i) => i.id) as [number, number];
      act(() => cam().setItem(frame, { kind: 'pocket', tabs: false }));
      act(() => cam().setItem(island, { kind: 'on', tabs: false }));
      act(() => cam().select(items()[0]!.group));
      renderCam('props');
      fireEvent.click(
        within(props().getByTestId('cam-path')).getByRole('button', {
          name: t('cam.path.pocketTitle'),
        }),
      );
      // not chosen yet: the note of the rings, nothing about the spiral
      expect(note().textContent).toBe(t('cam.path.ringsNote'));
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      // the program was made with the choice (the library falls back to rings and says so): now the note says it too
      expect(cam().problems).toEqual([{ row: 0, code: 'spiral-not-possible' }]);
      expect(note().textContent).toBe(t('cam.path.spiralBlocked'));
      expect(note().textContent).toContain('Insel');
      expect(note().textContent).toContain('Engstelle');
      expect(props().queryByTestId('cam-strategy-wide')).toBeNull();
      // the stepover is the cause that is known first: where it is too wide, that note stands
      act(() => cam().setSettings({ stepover: 0.6 }));
      expect(props().getByTestId('cam-strategy-wide')).toBeTruthy();
      act(() => cam().setSettings({ stepover: 0.4 }));
      expect(note().textContent).toBe(t('cam.path.spiralBlocked'));
      // the other part (the island, a line cut) has no such choice, and rings take the note away again
      fireEvent.click(props().getByTestId('cam-strategy-rings'));
      expect(note().textContent).toBe(t('cam.path.ringsNote'));
      expect(cam().problems).toEqual([]);
    });

    it('goes with the kind: a pocket made an outline has neither choice, and its spiral is gone', () => {
      open();
      fireEvent.click(props().getByTestId('cam-strategy-spiral'));
      fireEvent.click(props().getByTestId('cam-entry-helix'));
      act(() => cam().setItem(items()[0]!.id, { kind: 'outside' }));
      expect(props().queryByTestId('cam-path')).toBeNull();
      expect(props().queryByTestId('cam-strategy-spiral')).toBeNull();
      expect(items()[0]!.strategy).toBeUndefined();
      expect(items()[0]!.entry).toBeUndefined();
      // and back: a pocket again, with the defaults – Automatisch, rings
      act(() => cam().setItem(items()[0]!.id, { kind: 'pocket' }));
      expect(props().getByTestId('cam-entry-auto').getAttribute('aria-pressed')).toBe('true');
      expect(props().getByTestId('cam-strategy-rings').getAttribute('aria-pressed')).toBe('true');
    });

    it('is for the pocket alone: a hole has the step, an outline nothing', () => {
      cam().add([circle(30, 20, 6)]);
      act(() => cam().setItem(items()[0]!.id, { kind: 'drill', tabs: false }));
      renderCam('props');
      expect(props().queryByTestId('cam-strategy-spiral')).toBeNull();
      expect(props().queryByTestId('cam-entry-auto')).toBeNull();
    });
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
      'camStrategy',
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
    for (const id of [
      'camEntry',
      'camStrategy',
      'camHelix',
      'camPeck',
      'camOrder',
      'camOrderReset',
    ]) {
      expect(there(id), id).toBe('cam-frame');
    }
    view.unmount();
    cleanup();
    // a pocket selected alone: its way in is there, the hole's is not (the chain ends at the sentence beside it), the order is
    cam().add([rectangle(0, 0, 60, 40)]);
    act(() => cam().setItem(items()[0]!.id, { kind: 'pocket', tabs: false }));
    renderCam(null);
    expect(first('camEntry')).toBe('cam-path-entry');
    // the way of clearing has its own choice in the fold: the chain ends at it
    expect(first('camStrategy')).toBe('cam-path-strategy');
    expect(first('camHelix')).toBe('cam-path-entry');
    expect(first('camPeck')).toBe('cam-frame');
    expect(first('camOrder')).toBe('cam-order');
    // (nothing is numbered: the number that takes every number away is the same card, which the chain leads to)
    expect(first('camOrderReset')).toBe('cam-order');
    // a hole: the other way round
    act(() => cam().setItem(items()[0]!.id, { kind: 'drill' }));
    expect(first('camPeck')).toBe('cam-path-peck');
    expect(first('camEntry')).toBe('cam-frame');
    expect(first('camStrategy')).toBe('cam-frame');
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

  it('a spiral that cannot be cut is listed under "Gefräst, aber anders als gewünscht" with its part – one text for all three causes, a fault of none', () => {
    // part 1: a pocket with a spiral and a stepover above half; part 2: a pocket with an island (an engraved circle inside it); part 3: fine
    cam().add([
      rectangle(0, 0, 60, 40),
      rectangle(100, 0, 60, 40),
      circle(130, 20, 6),
      rectangle(200, 0, 60, 40),
    ]);
    act(() => {
      cam().ungroup();
      cam().setSettings({ stepover: 0.4 });
      for (const k of [0, 1, 3]) {
        cam().setItem(items()[k]!.id, { kind: 'pocket', tabs: false });
        cam().setPath(items()[k]!.id, { strategy: 'spiral' });
      }
      cam().setItem(items()[2]!.id, { kind: 'on' });
    });
    // (the drawing's stepover is for every part – the first pocket gets its own through a tool that has one)
    act(() => {
      useWorkshop.setState({
        tools: [...DEFAULT_TOOLS.map((x) => ({ ...x })), { ...SMALL, cutting: { stepover: 0.75 } }],
      });
      cam().setItem(items()[0]!.id, { toolId: 'f2' });
    });
    renderCam('problems');
    const notes = inWindow('problems').getByTestId('cam-differences');
    const list = within(notes).getAllByTestId('cam-difference');
    const spiral = list.filter((li) => li.getAttribute('data-code') === 'spiral-not-possible');
    // the island pocket (part 2) and the wide one (part 1); the pocket that is fine (part 4) says nothing
    expect(spiral.map((li) => li.textContent).sort()).toEqual(
      [
        t('cam.problems.spiral-not-possible', { n: 1, max: '50' }),
        t('cam.problems.spiral-not-possible', { n: 2, max: '50' }),
      ].sort(),
    );
    for (const li of spiral) expect(li.classList.contains('error')).toBe(false);
    expect(
      cam()
        .problems.filter((p) => p.code === 'spiral-not-possible')
        .map((p) => p.row),
    ).toEqual([0, 1]);
    // never in the list of faults, and not counted: the pocket is cut
    expect(inWindow('problems').queryByTestId('cam-problems')).toBeNull();
  });
});
