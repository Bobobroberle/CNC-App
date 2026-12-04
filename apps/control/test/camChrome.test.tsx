// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CamCard,
  ItemRow as ReExportedRow,
  sameRow as reExportedSame,
} from '../src/components/CamCard';
import { ItemRow, sameRow } from '../src/components/cam/CamRows';
import { t } from '../src/i18n';
import { reveal } from '../src/lib/reveal';
import { runCommand } from '../src/store/find';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import { cleanupCam, openDrawers, renderCam, resetCam } from './camHarness';
import { openPartsSingly } from './camPartsSingly';
import { useCamImport } from '../src/store/camImport';
import { cam, items, VBIT } from './camToolsFixtures';

/**
 * The chrome of the drawing workspace without its picture (`CamCard`): the strip under the picture, the three windows over it,
 * the options block of a part, the lean row. jsdom has no layout and no style sheet, so everything asserted here is what is
 * MOUNTED and what the `hidden` attribute says – never where a thing lies (that is the browser's, `e2e`).
 */

const strip = () => screen.getByTestId('cam-strip');
const stripButton = (name: string) => within(strip()).getByRole('button', { name });
const win = (id: string) => screen.getByTestId(id);
const isOpen = (id: string) => !win(id).hasAttribute('hidden');

beforeEach(() => {
  resetCam();
  cam().add([rectangle(0, 0, 40, 30)]);
});
afterEach(cleanupCam);

describe('what moved out of CamCard keeps its names', () => {
  it('CamCard still exports the row and its comparison, now from CamRows', () => {
    expect(ReExportedRow).toBe(ItemRow);
    expect(reExportedSame).toBe(sameRow);
  });
});

describe('the strip', () => {
  it('has the buttons of the work, named by their words, and the hand-over at its right end', () => {
    renderCam(null);
    const names = within(strip())
      .getAllByRole('button')
      .map((b) => b.textContent);
    // the hint line's and the aids' buttons come first; the windows' and the hand-over close the row
    expect(names.slice(-3)).toEqual([
      t('camChrome.strip.problems'),
      t('camChrome.strip.parts'),
      t('cam.generate'),
    ]);
    expect(screen.getByTestId('cam-hand-over')).toBe(stripButton(t('cam.generate')));
  });

  it('has no door to the properties window: that is the top bar\'s "…", and nothing in the strip says Eigenschaften', () => {
    renderCam(null);
    expect(screen.queryByTestId('cam-props-toggle')).toBeNull();
    expect(
      within(strip()).queryByRole('button', { name: t('camChrome.windows.props') }),
    ).toBeNull();
    expect(strip().querySelector('.cam-strip-door, .cam-strip-door-word')).toBeNull();
    const more = screen.getByTestId('cam-top-props');
    expect(strip().contains(more)).toBe(false);
    expect(more.getAttribute('aria-label')).toBe(t('camChrome.bar.more'));
  });

  it('keeps the word of each of the four word buttons in the page as its name – the narrow strip shows the symbol alone', () => {
    renderCam(null);
    // Fangen, Anzeigen, Probleme, Teile: a symbol (aria-hidden) and the word, which a container query of the strip clips
    // where the strip is narrow (camchrome.css) – so the name is the same at every width; the title says it on hover too
    for (const [word, button] of [
      [t('cam.arrange.snap'), screen.getByTestId('cam-snap')],
      [t('camChrome.tools.display'), screen.getByTestId('cam-display-button')],
      [t('camChrome.strip.problems'), screen.getByTestId('cam-problems-toggle')],
      [t('camChrome.strip.parts'), screen.getByTestId('cam-parts-toggle')],
    ] as const) {
      const w = button.querySelector('.cam-strip-word');
      expect(w?.textContent, word).toBe(word);
      expect(button.querySelector('svg.icon'), word).not.toBeNull();
      expect(button.querySelector('svg.icon')?.getAttribute('aria-hidden'), word).toBe('true');
      expect(within(strip()).getByRole('button', { name: new RegExp(`^${word}`) }), word).toBe(
        button,
      );
    }
    // the hand-over keeps its words at every width
    expect(screen.getByTestId('cam-hand-over').querySelector('.cam-strip-word')).toBeNull();
  });

  it('opens a window with a tap, says so as aria-expanded, closes it with the next tap and changes windows with another', () => {
    renderCam(null);
    expect(['cam-parts-drawer', 'cam-props-window', 'cam-problems-window'].map(isOpen)).toEqual([
      false,
      false,
      false,
    ]);
    const parts = stripButton(t('camChrome.strip.parts'));
    expect(parts.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(parts);
    expect(useUi.getState().camDrawer).toBe('parts');
    expect(isOpen('cam-parts-drawer')).toBe(true);
    expect(parts.getAttribute('aria-expanded')).toBe('true');
    expect(parts.hasAttribute('data-open')).toBe(true);
    // one window at a time – the properties open by the top bar's "…"
    fireEvent.click(screen.getByTestId('cam-top-props'));
    expect(useUi.getState().camDrawer).toBe('props');
    expect(isOpen('cam-parts-drawer')).toBe(false);
    expect(isOpen('cam-props-window')).toBe(true);
    expect(parts.getAttribute('aria-expanded')).toBe('false');
    // the next tap on the same button closes it
    fireEvent.click(screen.getByTestId('cam-top-props'));
    expect(useUi.getState().camDrawer).toBe(null);
    expect(isOpen('cam-props-window')).toBe(false);
  });

  it("closes a window with the window's own button", () => {
    renderCam('parts');
    expect(isOpen('cam-parts-drawer')).toBe(true);
    fireEvent.click(screen.getByTestId('cam-parts-drawer-close'));
    expect(useUi.getState().camDrawer).toBe(null);
    expect(isOpen('cam-parts-drawer')).toBe(false);
  });

  it('counts what is not cut on the button of the problems – the number the window lists – and says it as a description', () => {
    cam().setItem(items()[0]!.id, { kind: 'inside' });
    // a 40 × 30 hole is cut with the 6 mm cutter: nothing wrong
    renderCam(null);
    const problems = stripButton(t('camChrome.strip.problems'));
    expect(problems.getAttribute('aria-description')).toBe(t('camChrome.strip.problemsNone'));
    expect(within(problems).queryByText('1')).toBeNull();
    // a 2 × 2 hole is too small for it
    act(() => {
      cam().add([rectangle(100, 0, 2, 2)]);
      cam().setItem(items()[1]!.id, { kind: 'inside' });
    });
    expect(cam().problems).toEqual([{ row: 1, code: 'tool-too-large' }]);
    expect(problems.getAttribute('aria-description')).toBe(t('camChrome.strip.problemsOne'));
    // the count is a digit (never colour alone) and not part of the name
    expect(within(problems).getByText('1').getAttribute('aria-hidden')).toBe('true');
    expect(problems.textContent).toBe(`${t('camChrome.strip.problems')}1`);
    // the same thing stands in the window
    fireEvent.click(problems);
    expect(within(win('cam-problems-window')).getByTestId('cam-problems').textContent).toBe(
      t('cam.problems.tool-too-large', { n: 2, min: '0,05' }),
    );
  });

  it('puts the drawing on the table and goes to the Job with one tap – the old hand-over', () => {
    renderCam(null);
    useJob.getState().unload();
    const go = screen.getByTestId('cam-hand-over');
    expect((go as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(go);
    expect(useJob.getState().fileName).not.toBe(null);
    expect(useUi.getState().place).toBe('job');
    expect(cam().selected).toBe(null);
  });

  it('says it as a warning where the hand-over made a program without a part – the one tap stays – and says nothing where every part is cut', () => {
    const said = () =>
      useMachine
        .getState()
        .log.filter((e) => e.key?.startsWith('cam.generatedNotCut'))
        .map((e) => e.text);
    // every part cut: only the plain "generated" line
    renderCam(null);
    useJob.getState().unload();
    fireEvent.click(screen.getByTestId('cam-hand-over'));
    expect(useUi.getState().place).toBe('job');
    expect(said()).toEqual([]);
    cleanupCam();
    // a 2 × 2 hole is too small for the 6 mm cutter: the program is made without it, and the operator is told where he lands
    resetCam();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(100, 0, 2, 2)]);
    cam().setItem(items()[1]!.id, { kind: 'inside' });
    expect(cam().problems).toEqual([{ row: 1, code: 'tool-too-large' }]);
    renderCam(null);
    useJob.getState().unload();
    const go = screen.getByTestId('cam-hand-over') as HTMLButtonElement;
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    // one tap handed it over, as ever
    expect(useUi.getState().place).toBe('job');
    expect(said()).toEqual([
      t('cam.generatedNotCutOne', {
        list: t('cam.problems.tool-too-large', { n: 2, min: '0,05' }),
      }),
    ]);
    const entry = useMachine.getState().log.find((e) => e.key === 'cam.generatedNotCutOne')!;
    expect(entry.kind).toBe('error');
    expect(entry.text).toContain('Kontur 2');
  });

  it('keeps the room of the problems’ count in the button whether it shows or not – a button of the strip does not move when a problem comes', () => {
    renderCam(null);
    const problems = stripButton(t('camChrome.strip.problems'));
    const slot = problems.querySelector('.cam-strip-count-slot');
    expect(slot).not.toBeNull();
    expect(slot!.textContent).toBe('');
    act(() => {
      cam().add([rectangle(100, 0, 2, 2)]);
      cam().setItem(items()[1]!.id, { kind: 'inside' });
    });
    // the same slot now holds the mark: no new element in the row
    expect(problems.querySelector('.cam-strip-count-slot')).toBe(slot);
    expect(slot!.textContent).toBe('1');
  });

  it('closes the hand-over where nothing is in sight to cut, with the reason', () => {
    cam().setHidden(items()[0]!.id, true);
    renderCam(null);
    const go = screen.getByTestId('cam-hand-over') as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(go.getAttribute('data-reason')).toBe(t('cam.hide.allHidden'));
  });

  it('says why the hand-over is closed with words of the workspace – never "in dieser Karte", the CAM has no card', () => {
    cleanupCam();
    resetCam();
    renderCam(null);
    const go = screen.getByTestId('cam-hand-over') as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(go.getAttribute('data-reason')).toBe(t('camChrome.strip.nothingToCut'));
    expect(go.getAttribute('data-reason')).not.toContain('Karte');
  });
});

describe('the parts window', () => {
  it("is the list: one lean row per part – name, eye, how it is cut in words – and nothing of the part's options", () => {
    renderCam('parts');
    const list = within(win('cam-parts-drawer')).getByTestId('cam-contours');
    const row = within(list).getAllByRole('listitem')[0]!;
    expect(row.querySelector('.cam-name')?.textContent).toBe('1. Kontur 40 × 30 mm');
    expect(within(row).getByTestId('cam-eye')).toBeTruthy();
    expect(within(row).getByTestId('cam-summary').textContent).toBe('Außen · 6 mm tief');
    expect(within(row).queryByTestId('cam-tabs-open')).toBeNull();
    expect(within(row).queryByRole('combobox')).toBeNull();
    expect(within(row).queryByRole('checkbox', { name: t('cam.tabs') })).toBeNull();
    // the window's body is the scroller every panel's code knows
    expect(win('cam-parts-drawer').querySelector('.panel-body')).not.toBeNull();
    expect(win('cam-parts-drawer').getAttribute('data-find')).toBe('cam-how');
  });

  it('a tap on the words under the name selects the part, as the name does, and lets go of it where it is the one selected', () => {
    cam().add([rectangle(60, 0, 20, 20)]);
    cam().select(null);
    renderCam('parts');
    const [a, b] = items();
    const rows = within(win('cam-parts-drawer')).getAllByRole('listitem');
    fireEvent.click(within(rows[1]!).getByTestId('cam-summary'));
    expect(cam().selected).toBe(b!.group);
    // the same tap again: the part is the one selected – it lets go
    fireEvent.click(within(rows[1]!).getByTestId('cam-summary'));
    expect(cam().selected).toBe(null);
    // and it is the name's tap exactly
    fireEvent.click(rows[0]!.querySelector('.cam-name')!);
    expect(cam().selected).toBe(a!.group);
    fireEvent.click(rows[0]!.querySelector('.cam-name')!);
    expect(cam().selected).toBe(null);
  });

  it('mounts its list while it is open, not before – the window itself is in the page, hidden, for the quick search', () => {
    renderCam(null);
    const el = win('cam-parts-drawer');
    expect(el.hasAttribute('hidden')).toBe(true);
    expect(el.getAttribute('data-find')).toBe('cam-how');
    expect(el.querySelectorAll('li.cam-row')).toHaveLength(0);
    act(() => useUi.getState().setCamDrawer('parts'));
    expect(el.hasAttribute('hidden')).toBe(false);
    expect(el.querySelectorAll('li.cam-row')).toHaveLength(1);
    act(() => useUi.getState().setCamDrawer(null));
    expect(el.querySelectorAll('li.cam-row')).toHaveLength(0);
  });

  it('says what the eyes have hidden below the list, and "Zeichnung leeren" clears the drawing', () => {
    cam().add([rectangle(60, 0, 20, 20)]);
    renderCam('parts');
    const w = within(win('cam-parts-drawer'));
    expect(w.queryByTestId('cam-hidden')).toBeNull();
    fireEvent.click(w.getAllByTestId('cam-eye')[0]!);
    expect(w.getByTestId('cam-hidden').textContent).toContain(t('cam.hide.note'));
    fireEvent.click(w.getByTestId('cam-show-all'));
    expect(w.queryByTestId('cam-hidden')).toBeNull();
    fireEvent.click(w.getByRole('button', { name: t('cam.clear') }));
    expect(cam().project?.items ?? []).toHaveLength(0);
  });
});

describe('the properties window', () => {
  it('has the tab "Teil" up by default – the selection\'s numbers – and the drawing\'s tab in the page, hidden', () => {
    renderCam('props');
    const props = win('cam-props-window');
    expect(isOpen('cam-props-window')).toBe(true);
    expect(props.querySelector('.panel-body')).not.toBeNull();
    const part = within(props).getByTestId('cam-props-part');
    const drawing = within(props).getByTestId('cam-props-drawing');
    expect(part.hasAttribute('hidden')).toBe(false);
    expect(drawing.hasAttribute('hidden')).toBe(true);
    expect(within(part).getByTestId('cam-arrange')).toBeTruthy();
    // the drawing's own values are mounted all the same: the quick search finds them in a hidden tab
    expect(drawing.querySelector('[data-find="cam-tool"]')).not.toBeNull();
    expect(drawing.querySelector('[data-find="cam-default-depth"]')).not.toBeNull();
    expect(drawing.querySelector('[data-find="project-save"]')).not.toBeNull();
    expect(
      within(props)
        .getByRole('button', { name: t('camChrome.windows.tabPart') })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it("switches to the drawing's tab: the cutter, the depths, the project file and the program as a file", () => {
    renderCam('drawing');
    const props = win('cam-props-window');
    const drawing = within(props).getByTestId('cam-props-drawing');
    expect(drawing.hasAttribute('hidden')).toBe(false);
    expect(within(props).getByTestId('cam-props-part').hasAttribute('hidden')).toBe(true);
    const d = within(drawing);
    expect(d.getByLabelText(t('cam.tool'))).toBeTruthy();
    expect(d.getByTestId('cam-project-save')).toBeTruthy();
    expect(d.getByRole('button', { name: t('cam.download') })).toBeTruthy();
    // (no material is chosen in the scene: the button says what it needs)
    expect(d.getByRole('button', { name: t('cam.suggestNeedsMaterial') })).toBeTruthy();
    // a tap on the other tab brings the part's back
    fireEvent.click(within(props).getByRole('button', { name: t('camChrome.windows.tabPart') }));
    expect(useUi.getState().propsTab).toBe('part');
    expect(within(props).getByTestId('cam-props-part').hasAttribute('hidden')).toBe(false);
  });

  it('"Werte vorschlagen" is open for a cutter whose only own value is the entry angle – with no material – and takes just that', () => {
    const tool = () => useWorkshop.getState().tools.find((x) => x.id === cam().settings.toolId)!;
    act(() =>
      useWorkshop.setState({
        tools: useWorkshop
          .getState()
          .tools.map((x) =>
            x.id === cam().settings.toolId ? { ...x, cutting: { rampAngle: 8 } } : x,
          ),
      }),
    );
    expect(Object.keys(tool().cutting ?? {})).toEqual(['rampAngle']);
    renderCam('drawing');
    const d = within(within(win('cam-props-window')).getByTestId('cam-props-drawing'));
    // (no material is chosen in the scene: without an own value the button would say what it needs, and be closed)
    expect(useWorkshop.getState().setup.materialId).toBeFalsy();
    expect(d.queryByRole('button', { name: t('cam.suggestNeedsMaterial') })).toBeNull();
    const button = d.getByRole('button', { name: t('cam.suggest') }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    const before = { ...cam().settings };
    expect(before.rampAngle).toBe(5);
    fireEvent.click(button);
    // the angle of the drawing is the tool's now – and nothing else moved
    expect(cam().settings).toEqual({ ...before, rampAngle: 8 });
  });

  it('"Als .nc speichern" needs the drawing\'s own program on the table; "Projekt speichern" needs a part', () => {
    renderCam('drawing');
    const d = within(win('cam-props-drawing'));
    const download = d.getByRole('button', { name: t('cam.download') }) as HTMLButtonElement;
    const save = d.getByTestId('cam-project-save') as HTMLButtonElement;
    // the drawing's program lies on the table after an edit: both are open
    expect(download.disabled).toBe(false);
    expect(save.disabled).toBe(false);
    // another program lies there: the file would not be the drawing's
    act(() => {
      useJob.getState().load('anderes.nc', 'G0 X0 Y0\nG1 X10 F100\n');
    });
    expect(download.disabled).toBe(true);
    expect(download.getAttribute('data-reason')).toBe('missing');
  });

  it('shows the options of the part selected – its tabs, its direction – and takes them away with the selection', () => {
    cam().select(items()[0]!.group);
    renderCam('props');
    const part = within(win('cam-props-part'));
    expect(part.getByRole('checkbox', { name: t('cam.tabs') })).toBeTruthy();
    expect(part.getByRole('combobox', { name: t('cam.direction', { n: 1 }) })).toBeTruthy();
    act(() => cam().select(null));
    expect(part.queryByRole('checkbox', { name: t('cam.tabs') })).toBeNull();
    expect(part.queryByTestId('cam-part-options')).toBeNull();
  });

  it('shows the card "Auswahl" for the one group selected, with the options of every contour by its number in the fold "Konturen einzeln"; for several groups the card alone', () => {
    // two contours added together are one group (what an imported file is)
    cam().clear();
    cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
    const [a, b] = items();
    expect(a!.group).toBe(b!.group);
    cam().select(a!.group);
    renderCam('props');
    const part = within(win('cam-props-part'));
    // the card, and the fold closed: no block of a contour is made
    expect(part.getByTestId('cam-selection-options').getAttribute('data-count')).toBe('2');
    expect(part.queryAllByTestId('cam-part-options-of')).toHaveLength(0);
    openPartsSingly();
    const blocks = part.getAllByTestId('cam-part-options-of');
    expect(blocks).toHaveLength(2);
    // each block is named, so its controls are told apart
    expect(part.getByRole('combobox', { name: t('cam.direction', { n: 1 }) })).toBeTruthy();
    expect(part.getByRole('combobox', { name: t('cam.direction', { n: 2 }) })).toBeTruthy();
    expect(within(blocks[1]!).getByText(/^Optionen: 2\./)).toBeTruthy();
    // a second group: a frame over both takes two groups – the card, no block and no fold
    act(() => {
      cam().add([rectangle(200, 0, 20, 20)]);
      cam().selectAll();
    });
    expect(part.queryByTestId('cam-part-options-of')).toBeNull();
    expect(part.queryByTestId('cam-parts-singly')).toBeNull();
    expect(part.getByTestId('cam-selection-options').getAttribute('data-count')).toBe('3');
  });

  it('opens the panel of a part\'s tabs in the options block – "Stege einstellen" opens it, its own button closes it', () => {
    cam().select(items()[0]!.group);
    renderCam('props');
    const part = within(win('cam-props-part'));
    // a cut-out has tabs from the start: the way to their panel is the button, open on demand only
    expect(items()[0]!.tabs).toBe(true);
    expect(cam().tabsOpen).toBe(null);
    fireEvent.click(part.getByTestId('cam-tabs-open'));
    expect(cam().tabsOpen).toBe(items()[0]!.id);
    // the panel is open: its own close button, and no "Stege einstellen" beside it
    expect(part.queryByTestId('cam-tabs-open')).toBeNull();
    fireEvent.click(win('cam-props-part').querySelector('[data-testid="cam-tabs-close"]')!);
    expect(cam().tabsOpen).toBe(null);
    expect(part.getByTestId('cam-tabs-open')).toBeTruthy();
    // switching them off and on again with the box opens the panel too
    fireEvent.click(part.getByRole('checkbox', { name: t('cam.tabs') }));
    expect(items()[0]!.tabs).toBe(false);
    fireEvent.click(part.getByRole('checkbox', { name: t('cam.tabs') }));
    expect(items()[0]!.tabs).toBe(true);
    expect(cam().tabsOpen).toBe(items()[0]!.id);
  });
});

describe('the problems window', () => {
  it('says there is nothing to say when nothing is wrong, and names the program on the table when it is another', () => {
    renderCam('problems');
    const w = within(win('cam-problems-window'));
    expect(w.getByTestId('cam-problems-none').textContent).toBe(t('camChrome.windows.noProblems'));
    expect(w.queryByTestId('cam-other-job')).toBeNull();
    expect(win('cam-problems-window').getAttribute('data-find')).toBe('cam-done');
    // another program lies on the table: the sentence is there – the button that puts the drawing there is the hint line's
    act(() => {
      useJob.getState().load('anderes.nc', 'G0 X0 Y0\nG1 X10 F100\n');
    });
    expect(w.getByTestId('cam-other-job').textContent).toContain('anderes.nc');
    expect(w.queryByTestId('cam-show-drawing')).toBeNull();
    // (the window's own close button is its only button)
    expect(w.getAllByRole('button')).toHaveLength(1);
    // … and "no problems" does not stand over it
    expect(w.queryByTestId('cam-problems-none')).toBeNull();
  });

  it('never says "no problems" above something it lists: what is cut differently, what the last file said', () => {
    renderCam('problems');
    const w = within(win('cam-problems-window'));
    expect(w.getByTestId('cam-problems-none')).toBeTruthy();
    // a V-bit cannot cut an outline: it is cut with the drawing's cutter – a note, not a fault (it is no problem, but it is listed)
    act(() => {
      cam().setItem(items()[0]!.id, { toolId: VBIT.id });
    });
    expect(w.getByTestId('cam-differences')).toBeTruthy();
    expect(cam().toolNotes.map((n) => n.code)).toEqual(['kind']);
    expect(w.queryByTestId('cam-problems-none')).toBeNull();
    act(() => {
      cam().setItem(items()[0]!.id, { toolId: undefined });
    });
    expect(w.getByTestId('cam-problems-none')).toBeTruthy();
    // the last file held nothing that can be cut
    act(() => useCamImport.setState({ empty: true }));
    expect(w.getByText(t('cam.fileEmpty'))).toBeTruthy();
    expect(w.queryByTestId('cam-problems-none')).toBeNull();
    act(() => useCamImport.setState({ empty: false }));
    expect(w.getByTestId('cam-problems-none')).toBeTruthy();
  });
});

describe('the quick search finds what lies in a closed window', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  it('opens the properties window on the tab that holds the field – "cam-default-depth" lies on the drawing\'s', async () => {
    renderCam(null);
    expect(useUi.getState().camDrawer).toBe(null);
    reveal(['cam-default-depth']);
    await waitFor(() => expect(useUi.getState().camDrawer).toBe('props'));
    expect(useUi.getState().propsTab).toBe('drawing');
    expect(isOpen('cam-props-window')).toBe(true);
    expect(win('cam-props-drawing').hasAttribute('hidden')).toBe(false);
    // the reveal ends with the scroll to it (after the layout of what unfolded)
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });

  it('opens the parts window for "cam-how" and the problems window for "cam-done" – and the tab "Teil" for a part\'s field', async () => {
    renderCam(null);
    reveal(['cam-how']);
    await waitFor(() => expect(useUi.getState().camDrawer).toBe('parts'));
    reveal(['cam-done']);
    await waitFor(() => expect(useUi.getState().camDrawer).toBe('problems'));
    act(() => {
      useUi.getState().setPropsTab('drawing');
      cam().select(items()[0]!.group);
    });
    reveal(['cam-select-all']);
    await waitFor(() => expect(useUi.getState().camDrawer).toBe('props'));
    expect(useUi.getState().propsTab).toBe('part');
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(3));
  });
});

describe('a window of the drawing workspace and the way to the place the operator is in', () => {
  it('stays open when the way leads to the drawing workspace from the drawing workspace – and closes with the way out of it', () => {
    renderCam('parts');
    useUi.setState({ place: 'cam' });
    expect(useUi.getState().camDrawer).toBe('parts');
    // the quick search goes to the place of what it finds, and the tab "CAM" can be tapped again: both are `go('cam')`
    act(() => useUi.getState().go('cam'));
    expect(useUi.getState().camDrawer).toBe('parts');
    expect(isOpen('cam-parts-drawer')).toBe(true);
    // leaving closes it, and coming back finds none open
    act(() => useUi.getState().go('setup'));
    expect(useUi.getState().camDrawer).toBe(null);
    act(() => useUi.getState().go('cam'));
    expect(useUi.getState().camDrawer).toBe(null);
  });

  it('keeps the rows of the list for the search: the eye is found on its row, not on the window, while the list is open', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    Element.prototype.scrollIntoView = vi.fn();
    try {
      renderCam('parts');
      useUi.setState({ place: 'cam' });
      expect(within(win('cam-parts-drawer')).getAllByTestId('cam-eye')).toHaveLength(1);
      runCommand('camHide');
      await waitFor(() =>
        expect(
          win('cam-parts-drawer').querySelector('[data-find~="cam-hide"].found'),
        ).not.toBeNull(),
      );
      expect(win('cam-parts-drawer').classList.contains('found')).toBe(false);
      // nothing was hidden by it
      expect(cam().project?.items[0]?.hidden).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
    }
  });
});

describe('the shell', () => {
  it('is cam-card, carries data-program-pending while a program waits, and mounts nothing of the chrome without a drawing', () => {
    renderCam(null);
    expect(screen.getAllByTestId('cam-card')).toHaveLength(1);
    expect(screen.getByTestId('cam-card').hasAttribute('data-program-pending')).toBe(false);
    act(() => {
      cam().close();
    });
    expect(screen.queryByTestId('cam-card')).toBeNull();
    expect(openDrawers).toBeTypeOf('function');
    expect(CamCard).toBeTypeOf('function');
  });
});
