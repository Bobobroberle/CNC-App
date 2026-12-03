// @vitest-environment jsdom
import { circle, rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamHint } from '../src/components/cam/CamHint';
import { t } from '../src/i18n';
import { applyLanguage } from '../src/i18n/language';
import { IMPORT_NOTICE_MS, USED_MS } from '../src/lib/camHint';
import { useCam } from '../src/store/cam';
import { useCamHint } from '../src/store/camHint';
import { useCamImport } from '../src/store/camImport';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';
import { cleanupCam, resetCam } from './camHarness';

/*
 * The hint line: what it says in each state (the decision itself is `hintOf`, tested in `camHint.test.ts`), that the
 * words are the old ones, and that nothing about it ever changes the drawing.
 */

const cam = () => useCam.getState();
const line = () => screen.getByTestId('cam-frame-hint');
/** The line's words with the non-breaking spaces of a number and its unit read as plain ones */
const spoken = () => (line().textContent ?? '').replaceAll('\u00a0', ' ');

beforeEach(() => {
  resetCam();
  useCamImport.getState().reset();
  useCamHint.getState().clear();
  useUi.setState({ oneFinger: 'frame' });
});
afterEach(() => {
  cleanupCam();
  vi.useRealTimers();
});

describe('the hint line, standing', () => {
  it('is one line at the place the quick search leads to, not read out, with its words whole in the tooltip', () => {
    render(<CamHint />);
    expect(line().getAttribute('data-find')).toBe('cam-frame');
    expect(line().getAttribute('aria-live')).toBe('off');
    expect(line().getAttribute('title')).toBe(line().textContent);
  });

  it('says what a tap on a tool does while nothing is drawn – and never claims that a drag draws a shape', () => {
    render(<CamHint />);
    expect(line().textContent).toBe(t('camChrome.hint.empty'));
    expect(line().getAttribute('data-kind')).toBe('empty');
    expect(line().textContent).not.toMatch(/ziehen|drag/i);
  });

  it('says how several parts are chosen, in the words of the device setting, with the keys as a hint for a keyboard', () => {
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    render(<CamHint />);
    const words = (view: boolean) =>
      [
        t('cam.arrange.frameTitle') + '.',
        t(view ? 'cam.arrange.frameHintView' : 'cam.arrange.frameHint'),
        t(view ? 'cam.arrange.frameKeysView' : 'cam.arrange.frameKeys'),
      ].join(' ');
    expect(line().getAttribute('data-kind')).toBe('frame');
    expect(line().textContent).toBe(words(false));
    expect(line().querySelector('.kbd-hint')!.textContent).toBe(t('cam.arrange.frameKeys'));
    // the same with a selection – the sentence does not come and go with it
    act(() => cam().select(null));
    expect(line().textContent).toBe(words(false));
    // where the setting moves the view it never says that a drag draws a frame
    act(() => useUi.getState().setOneFinger('view'));
    expect(line().textContent).toBe(words(true));
    expect(line().textContent).not.toContain(t('cam.arrange.frameHint'));
    act(() => useUi.getState().setOneFinger('frame'));
    expect(line().textContent).toBe(words(false));
  });

  it("says what a drag means in the hand's mode and while putting tabs by hand", () => {
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    render(<CamHint />);
    act(() => cam().setHand(true));
    expect(line().textContent).toBe(t('stage.view.handHint'));
    act(() => cam().setHand(false));
    expect(line().getAttribute('data-kind')).toBe('frame');
  });
});

describe('the hint line, measuring', () => {
  beforeEach(() => {
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
  });

  it('says what a tap does, then reads the measurement in numbers with a way to clear it', () => {
    render(<CamHint />);
    expect(screen.queryByTestId('cam-measure-hint')).toBeNull();
    act(() => cam().setMeasure(true));
    expect(screen.getByTestId('cam-measure-hint').textContent).toBe(t('camChrome.hint.measure'));
    // A alone: said, with the way to start again
    act(() => cam().measurePoint({ x: 0, y: 0 }));
    expect(screen.queryByTestId('cam-measure-hint')).toBeNull();
    expect(screen.getByTestId('cam-measure-result').textContent).toContain(t('cam.measure.onlyA'));
    // both: 30/40 is a 3-4-5 triangle: 50 mm, +30, +40, and 53.1° counter-clockwise
    act(() => cam().measurePoint({ x: 30, y: 40 }));
    expect(screen.getByTestId('cam-measure-distance').textContent).toBe('50,00 mm');
    expect(screen.getByTestId('cam-measure-dx').textContent).toBe('+30,00 mm');
    expect(screen.getByTestId('cam-measure-dy').textContent).toBe('+40,00 mm');
    expect(screen.getByTestId('cam-measure-angle').textContent).toBe('53,1°');
    // the way round the angle is counted is said (to assistive technology), not left out
    expect(screen.getByTestId('cam-measure-result').textContent).toContain(
      t('cam.measure.angleNote'),
    );
    // the other way, y down: a real minus sign
    act(() => cam().moveMeasure('b', { x: -30, y: -40 }));
    expect(screen.getByTestId('cam-measure-dx').textContent).toBe('−30,00 mm');
    expect(screen.getByTestId('cam-measure-angle').textContent).toBe('−126,9°');
    // the whole line stands in the tooltip
    expect(line().getAttribute('title')).toContain('50,00 mm');
  });

  it('clears the measurement with its button and keeps the mode – one target high, nothing else touched', () => {
    render(<CamHint />);
    act(() => {
      cam().setMeasure(true);
      cam().measurePoint({ x: 0, y: 0 });
      cam().measurePoint({ x: 3, y: 4 });
    });
    const steps = cam().past.length;
    fireEvent.click(screen.getByRole('button', { name: t('cam.measure.clear') }));
    expect(cam().measured).toEqual({ a: null, b: null });
    expect(cam().measure).toBe(true);
    expect(screen.getByTestId('cam-measure-hint')).not.toBeNull();
    expect(cam().past.length).toBe(steps);
    act(() => cam().setMeasure(false));
    expect(screen.queryByTestId('cam-measure-hint')).toBeNull();
    expect(screen.queryByTestId('cam-measure-result')).toBeNull();
  });
});

describe('the hint line, with something to say', () => {
  it('says the function used last for a while – then falls back to the standing sentence', () => {
    vi.useFakeTimers();
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    render(<CamHint />);
    act(() => useCamHint.getState().note('camChrome.hint.added', { name: 'Rechteck' }));
    expect(line().textContent).toBe(t('camChrome.hint.added', { name: 'Rechteck' }));
    expect(line().getAttribute('data-kind')).toBe('used');
    act(() => void vi.advanceTimersByTime(USED_MS - 10));
    expect(line().getAttribute('data-kind')).toBe('used');
    act(() => void vi.advanceTimersByTime(20));
    expect(line().getAttribute('data-kind')).toBe('frame');
  });

  it('says what the last file said – for a while – and the notes stay for the Problems window', () => {
    vi.useFakeTimers();
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    render(<CamHint />);
    act(() => useCamImport.setState({ empty: true, noticeAt: Date.now() }));
    expect(line().textContent).toBe(t('cam.fileEmpty'));
    expect(line().getAttribute('data-kind')).toBe('import');
    act(() => void vi.advanceTimersByTime(IMPORT_NOTICE_MS + 10));
    expect(line().getAttribute('data-kind')).toBe('frame');
    // the flag is the Problems window's: still there
    expect(useCamImport.getState().empty).toBe(true);
  });

  it('lets two messages fade one after the other: an import that also named the function used – both timers run', () => {
    vi.useFakeTimers();
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    render(<CamHint />);
    // what `importDrawing` does: the notes of the file and the function used, at one moment
    act(() => {
      useCamImport.setState({ empty: true, noticeAt: Date.now() });
      useCamHint.getState().note('camChrome.hint.imported', { name: 'x.svg' });
    });
    expect(line().getAttribute('data-kind')).toBe('import');
    // the first thing to fade (the function used, USED_MS) changes nothing that shows: the notes are in front
    act(() => void vi.advanceTimersByTime(USED_MS + 10));
    expect(line().getAttribute('data-kind')).toBe('import');
    // …and the line must still change by itself when the notes are due – without any other render
    act(() => void vi.advanceTimersByTime(IMPORT_NOTICE_MS - USED_MS));
    expect(line().getAttribute('data-kind')).toBe('frame');
  });

  it('says another program lies on the table, with the button that puts the drawing there – and the button works', () => {
    cam().addSketch({ type: 'rect', w: 40, h: 20, r: 0 });
    useJob.getState().load('anderes.nc', 'G21 G90\nG0 X1 Y1\nG1 Z-1 F300\nG1 X20\n');
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('table');
    expect(line().textContent).toContain(t('camChrome.hint.other', { file: 'anderes.nc' }));
    // the whole sentence – the one of the Problems window – is in the tooltip
    expect(line().getAttribute('title')).toBe(t('cam.otherJob', { file: 'anderes.nc' }));
    const show = screen.getByTestId('cam-show-drawing');
    expect(show.hasAttribute('disabled')).toBe(false);
    expect(show.textContent).toBe(t('cam.showDrawing'));
    fireEvent.click(show);
    // the drawing's own program lies there now: nothing to say any more
    expect(useJob.getState().fileName).not.toBe('anderes.nc');
    expect(line().getAttribute('data-kind')).toBe('frame');
    expect(screen.queryByTestId('cam-show-drawing')).toBeNull();
  });

  it("puts the function used last behind the table's sentence, and the measurement in front of it", () => {
    cam().addSketch({ type: 'rect', w: 40, h: 20, r: 0 });
    useJob.getState().load('anderes.nc', 'G21 G90\nG0 X1 Y1\nG1 Z-1 F300\nG1 X20\n');
    render(<CamHint />);
    act(() => useCamHint.getState().note('camChrome.hint.added', { name: 'Kreis' }));
    expect(line().getAttribute('data-kind')).toBe('table');
    act(() => cam().setMeasure(true));
    expect(line().getAttribute('data-kind')).toBe('measure');
    expect(screen.queryByTestId('cam-show-drawing')).toBeNull();
    act(() => cam().setMeasure(false));
    expect(screen.getByTestId('cam-show-drawing')).not.toBeNull();
  });

  it('closes the button with its reason where no program can be made from the drawing', () => {
    cam().addSketch({ type: 'rect', w: 40, h: 20, r: 0 });
    cam().addSketch({ type: 'rect', w: 40, h: 20, r: 0 });
    // a two-sided drawing with a part that has a flat cutter of its own: the flip note "tools", no program
    act(() => cam().setTwoSided({ thickness: 12 }));
    cam().setItem(cam().project!.items[1]!.id, { toolId: 'f2' });
    expect(cam().flipNotes.some((n) => n.code === 'tools')).toBe(true);
    useJob.getState().load('anderes.nc', 'G0 X1\n');
    render(<CamHint />);
    const show = screen.getByTestId('cam-show-drawing');
    expect(show.hasAttribute('disabled')).toBe(true);
    expect(show.getAttribute('data-reason')).toBe(t('cam.tools.noProgram'));
  });
});

describe('the hint line, with a group selected', () => {
  /** Three rectangles added together: ONE group of three contours (as a file's contours or a raster are), then one plate on its own */
  const group = () => {
    act(() => {
      cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30), rectangle(120, 0, 160, 30)]);
      cam().add([rectangle(200, 0, 240, 30)]);
      cam().select(null);
    });
    return cam().project!.items;
  };

  it('says that a group is selected, how many contours it has and the way to one – and goes with the selection', () => {
    const [a, , , plate] = group();
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('frame');
    act(() => cam().select(a!.group));
    expect(line().getAttribute('data-kind')).toBe('group');
    expect(line().textContent).toBe(t('camChrome.hint.group', { n: 3 }));
    expect(line().textContent).toContain('3 Konturen');
    expect(line().textContent).toContain('Gruppierung aufheben');
    // the whole sentence stands in the tooltip, the line is as it was (not read out)
    expect(line().getAttribute('title')).toBe(line().textContent);
    expect(line().getAttribute('aria-live')).toBe('off');
    // one part on its own, several groups, nothing: the standing sentence
    act(() => cam().select(plate!.group));
    expect(line().getAttribute('data-kind')).toBe('frame');
    act(() => cam().select([a!.group, plate!.group]));
    expect(line().getAttribute('data-kind')).toBe('frame');
    act(() => cam().select(null));
    expect(line().getAttribute('data-kind')).toBe('frame');
  });

  it('is there for "everything" of a drawing that is ONE group, too – and is gone once the group is taken apart', () => {
    act(() => {
      cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
      cam().select('all');
    });
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('group');
    expect(line().textContent).toBe(t('camChrome.hint.group', { n: 2 }));
    act(() => cam().ungroup());
    // (two groups of one part now, both selected)
    expect(line().getAttribute('data-kind')).toBe('frame');
  });

  it('follows a raster: tapping one piece took all of them – the line says it was a group', () => {
    act(() => {
      cam().add([rectangle(0, 0, 10, 10)]);
      cam().select(cam().project!.items[0]!.group);
      cam().array(3, 1, 20, 'gap');
    });
    render(<CamHint />);
    // (nothing is selected after the raster: the standing sentence)
    expect(line().getAttribute('data-kind')).toBe('frame');
    act(() => cam().select(cam().project!.items[1]!.group));
    expect(line().getAttribute('data-kind')).toBe('group');
    expect(line().textContent).toBe(t('camChrome.hint.group', { n: 3 }));
  });

  it('is behind what stands in the way: a group of engraving and cutting says the way out in the properties window', () => {
    act(() => {
      cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
      cam().setItem(cam().project!.items[1]!.id, { kind: 'on' });
      cam().select(cam().project!.items[0]!.group);
    });
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('attention');
    expect(line().textContent).toBe(t('camChrome.hint.groupMixed'));
  });

  it('is behind the function used last, which fades back to it', () => {
    const [a] = group();
    render(<CamHint />);
    act(() => cam().select(a!.group));
    act(() => useCamHint.getState().note('camChrome.hint.added', { name: 'Rechteck' }));
    expect(line().getAttribute('data-kind')).toBe('used');
    act(() => useCamHint.getState().clear());
    expect(line().getAttribute('data-kind')).toBe('group');
  });
});

describe('the hint line, with something in the way', () => {
  it('says how many parts are not cut and where to look – in the singular for one – and falls back when it is fixed', () => {
    cam().addSketch({ type: 'rect', w: 40, h: 30, r: 0 });
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('frame');
    // a 2 × 2 hole is too small for the 6 mm cutter: the program leaves it out, and the strip's badge says "1"
    act(() => {
      cam().addSketch({ type: 'rect', w: 2, h: 2, r: 0 });
      cam().setItem(cam().project!.items[1]!.id, { kind: 'inside' });
    });
    expect(cam().problems).toEqual([{ row: 1, code: 'tool-too-large' }]);
    expect(line().getAttribute('data-kind')).toBe('attention');
    expect(line().textContent).toBe(t('camChrome.hint.notCutOne'));
    // …in front of the standing sentence, behind the function used last
    act(() => useCamHint.getState().note('camChrome.hint.added', { name: 'Rechteck' }));
    expect(line().getAttribute('data-kind')).toBe('used');
    // the function used last gone, the sentence about what is wrong is there again – until it is fixed
    act(() => useCamHint.getState().clear());
    expect(line().getAttribute('data-kind')).toBe('attention');
    act(() => cam().setItem(cam().project!.items[1]!.id, { kind: 'outside' }));
    expect(cam().problems).toEqual([]);
    expect(line().getAttribute('data-kind')).toBe('frame');
  });

  it('says the way out of a group of engraving and cutting while it is selected – ungroup it in the properties window', () => {
    // one group (a file's contours), one of them engraved: the bar's depth is read-only
    act(() => {
      cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
      cam().setItem(cam().project!.items[1]!.id, { kind: 'on' });
      cam().select(null);
    });
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('frame');
    act(() => cam().select(cam().project!.items[0]!.group));
    expect(line().getAttribute('data-kind')).toBe('attention');
    expect(line().textContent).toBe(t('camChrome.hint.groupMixed'));
    expect(line().textContent).toContain('Gruppierung aufheben');
    // ungrouped: the sentence is gone with the lock
    act(() => cam().ungroup());
    expect(line().getAttribute('data-kind')).not.toBe('attention');
  });
});

describe('the hint line, where the parts lie from the zero – "Bezugspunkt der Zeichnung" (Stage 4)', () => {
  /** Two plates added one by one: group 1 at X 10…50 · Y 5…35, group 2 at X 60…90 · Y 20…30 (the rectangles' own numbers: the placement is the identity) */
  const plates = () => {
    act(() => {
      cam().add([rectangle(10, 5, 40, 30)]);
      cam().add([rectangle(60, 20, 30, 10)]);
      cam().select(null);
    });
    return cam().project!.items;
  };
  const aids = (origin: boolean) =>
    act(() => useUi.setState({ aids: { snap: true, gaps: true, origin } }));
  beforeEach(() => aids(false));
  afterEach(() => aids(false));

  it('says nothing about it while the switch is off – the default: the standing sentence stays what it was', () => {
    plates();
    render(<CamHint />);
    expect(useUi.getState().aids.origin).toBe(false);
    expect(line().getAttribute('data-kind')).toBe('frame');
    expect(line().textContent).not.toContain('Nullpunkt');
  });

  it('says where all parts lie where nothing is selected – and where the selection lies once parts are selected', () => {
    const [a, b] = plates();
    aids(true);
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('origin');
    expect(spoken()).toBe('Alle Teile ab Nullpunkt: X 10 … 90 · Y 5 … 35 mm');
    expect(line().textContent).toBe(
      t('camChrome.hint.originAll', { x0: '10', x1: '90', y0: '5', y1: '35' }),
    );
    // the whole sentence is the tooltip; the line is not read out
    expect(line().getAttribute('title')).toBe(line().textContent);
    expect(line().getAttribute('aria-live')).toBe('off');
    act(() => cam().select(b!.group));
    expect(line().getAttribute('data-kind')).toBe('origin');
    expect(spoken()).toBe('Auswahl ab Nullpunkt: X 60 … 90 · Y 20 … 30 mm');
    act(() => cam().select(a!.group));
    expect(spoken()).toBe('Auswahl ab Nullpunkt: X 10 … 50 · Y 5 … 35 mm');
    act(() => cam().select([a!.group, b!.group]));
    expect(spoken()).toBe('Auswahl ab Nullpunkt: X 10 … 90 · Y 5 … 35 mm');
    act(() => cam().select(null));
    expect(spoken()).toBe('Alle Teile ab Nullpunkt: X 10 … 90 · Y 5 … 35 mm');
  });

  it('follows the switch – on and off again – and the drawing: a part moved left of the zero reads with a real minus – and none of it is a step of the drawing', () => {
    const [, b] = plates();
    render(<CamHint />);
    const steps = cam().past.length;
    aids(true);
    expect(line().getAttribute('data-kind')).toBe('origin');
    // plate 2 moved 70 mm to the left: X −10…20 · Y unchanged
    act(() => {
      cam().select(b!.group);
      cam().arrangeBy(new Map([[b!.group, { dx: -70, dy: 0 }]]));
    });
    expect(spoken()).toBe('Auswahl ab Nullpunkt: X −10 … 20 · Y 20 … 30 mm');
    expect(line().textContent).toContain('−10');
    aids(false);
    expect(line().getAttribute('data-kind')).toBe('frame');
    // only the move is a step
    expect(cam().past.length).toBe(steps + 1);
  });

  it('is behind the function used last – the switch says "an", and the readout follows when that has faded', () => {
    vi.useFakeTimers();
    plates();
    aids(true);
    render(<CamHint />);
    act(() => useCamHint.getState().note('camChrome.hint.originOn'));
    expect(line().getAttribute('data-kind')).toBe('used');
    expect(line().textContent).toBe(t('camChrome.hint.originOn'));
    act(() => void vi.advanceTimersByTime(USED_MS + 10));
    expect(line().getAttribute('data-kind')).toBe('origin');
  });

  it("is behind the table's sentence, a measurement, the hand and what stands in the way – a switch that is on can say nothing for a while", () => {
    plates();
    aids(true);
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('origin');
    act(() => cam().setMeasure(true));
    expect(line().getAttribute('data-kind')).toBe('measure');
    act(() => cam().setMeasure(false));
    act(() => cam().setHand(true));
    expect(line().getAttribute('data-kind')).toBe('mode');
    act(() => cam().setHand(false));
    expect(line().getAttribute('data-kind')).toBe('origin');
    // a program of another job lies on the table: its sentence and its button first
    act(
      () => void useJob.getState().load('anderes.nc', 'G21 G90\nG0 X1 Y1\nG1 Z-1 F300\nG1 X20\n'),
    );
    expect(line().getAttribute('data-kind')).toBe('table');
    act(() => cam().remake({ take: true }));
    expect(line().getAttribute('data-kind')).toBe('origin');
  });

  it("takes the place of the sentence of a selected group while it is on – and the group's sentence is back when it is off", () => {
    act(() => {
      cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 100, 30)]);
      cam().select(cam().project!.items[0]!.group);
    });
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('group');
    aids(true);
    expect(line().getAttribute('data-kind')).toBe('origin');
    expect(spoken()).toMatch(/^Auswahl ab Nullpunkt: X 0 … /);
    aids(false);
    expect(line().getAttribute('data-kind')).toBe('group');
  });

  it('has nothing to say with nothing drawn and where every part is hidden – the sentence it always said', () => {
    aids(true);
    render(<CamHint />);
    expect(line().getAttribute('data-kind')).toBe('empty');
    const [a, b] = plates();
    expect(line().getAttribute('data-kind')).toBe('origin');
    act(() => {
      cam().setHidden(a!.id, true);
      cam().setHidden(b!.id, true);
    });
    expect(line().getAttribute('data-kind')).toBe('frame');
    // one shown again: the box of that one
    act(() => cam().setHidden(b!.id, false));
    expect(spoken()).toBe('Alle Teile ab Nullpunkt: X 60 … 90 · Y 20 … 30 mm');
  });

  it('a range and its unit never part: each axis is one unbreakable chunk, so a narrow line breaks only at the dot between X and Y (look pass: "mm" stood alone in line two at 820 px)', () => {
    for (const lang of ['de', 'en'] as const) {
      applyLanguage(lang);
      try {
        for (const key of ['camChrome.hint.originSelection', 'camChrome.hint.originAll'] as const) {
          const text = t(key, { x0: '10', x1: '90', y0: '5', y1: '35' });
          // after the colon only the dot's two spaces are plain: three chunks, "X 10 … 90", "·" and "Y 5 … 35 mm"
          expect(text.split(': ')[1]!.split(' ')).toEqual([
            'X\u00a010\u00a0…\u00a090',
            '·',
            'Y\u00a05\u00a0…\u00a035\u00a0mm',
          ]);
        }
      } finally {
        applyLanguage('de');
      }
    }
  });

  it('is told in English with the words of the language: "Selection from zero" and "All parts from zero"', () => {
    plates();
    aids(true);
    // (the whole screen starts anew when the language changes: the line is rendered after the switch)
    applyLanguage('en');
    try {
      render(<CamHint />);
      expect(spoken()).toBe('All parts from zero: X 10 … 90 · Y 5 … 35 mm');
      act(() => cam().select(cam().project!.items[1]!.group));
      expect(spoken()).toBe('Selection from zero: X 60 … 90 · Y 20 … 30 mm');
    } finally {
      cleanup();
      applyLanguage('de');
    }
  });
});
