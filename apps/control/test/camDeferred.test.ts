// @vitest-environment jsdom
import { rectangle, slot } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTOUR_COST,
  DEFER_WEIGHT,
  isLargeDrawing,
  MAX_WAIT_MS,
  TYPING_MS,
} from '../src/lib/camDefer';
import { browserScheduler } from '../src/lib/programScheduler';
import { setProgramScheduler, useCam, type ProgramScheduler } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useSeries } from '../src/store/series';
import { useUi } from '../src/store/ui';
import { stubObservers } from './camHarness';
import { cam, items, program, scene } from './camToolsFixtures';

/** A scheduler the test runs by hand: what is waiting, for how long, and a way to let it all happen */
class Manual implements ProgramScheduler {
  waiting: { run: () => void; delay: number }[] = [];
  cancelled = 0;
  after(run: () => void, delay: number) {
    const entry = { run, delay };
    this.waiting.push(entry);
    return () => {
      const at = this.waiting.indexOf(entry);
      if (at >= 0) {
        this.waiting.splice(at, 1);
        this.cancelled++;
      }
    };
  }
  /** Lets everything that is waiting run (what runs may put more behind it – that waits for the next call) */
  run() {
    const now = this.waiting.splice(0);
    for (const entry of now) entry.run();
  }
}

/** Slots, as many as make a large drawing (48 points each) */
const SLOTS = 30;
const state = () => ({
  program: program(),
  fileName: useJob.getState().fileName,
  problems: cam().problems,
  // (by the row of the part: the ids go on counting from one drawing to the next)
  cutOrder: Object.fromEntries(
    Object.entries(cam().cutOrder).map(([id, place]) => [
      items().findIndex((i) => i.id === Number(id)),
      place,
    ]),
  ),
  flipNotes: cam().flipNotes,
  toolNotes: cam().toolNotes,
  ahead: cam().ahead,
  table: cam().table,
  steps: cam().past.length,
  plan: useFlip.getState().plan,
});

let loads = 0;

function drawing() {
  setProgramScheduler(null);
  scene();
  useUi.setState({ place: 'cam' });
  cam().add([slot(0, 0, 40, 8)]);
  cam().array(6, 5, 10);
  cam().select(null);
  expect(items()).toHaveLength(SLOTS);
  expect(isLargeDrawing(items())).toBe(true);
  loads = 0;
  const load = useJob.getInitialState().load;
  useJob.setState({
    load: (...args: Parameters<typeof load>) => {
      loads++;
      return load(...args);
    },
  });
}

afterEach(() => {
  setProgramScheduler(null);
  useJob.setState({ load: useJob.getInitialState().load });
  useUi.setState({ place: 'start' });
});

describe('which drawings are large', () => {
  it('weighs the contours that are cut: their points and a cost of their own', () => {
    scene();
    cam().add([slot(0, 0, 40, 8)]);
    const one = items()[0]!;
    const weight = CONTOUR_COST + one.contours[0]!.points.length;
    expect(one.contours).toHaveLength(1);
    expect(isLargeDrawing([])).toBe(false);
    expect(isLargeDrawing([one])).toBe(false);
    const copies = (n: number) =>
      Array.from({ length: n }, (_, k) => ({ ...one, id: k + 1, group: k + 1 }));
    const enough = Math.floor(DEFER_WEIGHT / weight);
    // exactly the weight is not large, one contour more is
    expect(isLargeDrawing(copies(enough))).toBe(false);
    expect(isLargeDrawing(copies(enough + 1))).toBe(true);
    // a rectangle of four points weighs its cost and its points, not the points alone
    cam().add([rectangle(0, 0, 30, 20)]);
    const rect = items()[1]!;
    const plates = Math.floor(DEFER_WEIGHT / (CONTOUR_COST + 4));
    expect(rect.contours[0]!.points).toHaveLength(4);
    expect(
      isLargeDrawing(
        Array.from({ length: plates }, (_, k) => ({ ...rect, id: k + 1, group: k + 1 })),
      ),
    ).toBe(false);
    expect(
      isLargeDrawing(
        Array.from({ length: plates + 1 }, (_, k) => ({ ...rect, id: k + 1, group: k + 1 })),
      ),
    ).toBe(true);
    // a hidden part, a part that is not cut and a registration hole put nothing in the program
    const many = copies(enough + 1);
    expect(isLargeDrawing(many.map((i) => ({ ...i, hidden: true as const })))).toBe(false);
    expect(isLargeDrawing(many.map((i) => ({ ...i, kind: 'none' as const })))).toBe(false);
    expect(isLargeDrawing(many.map((i) => ({ ...i, registration: 1 as const })))).toBe(false);
  });
});

describe('the program of a large drawing, made after the edit', () => {
  let later: Manual;
  beforeEach(() => {
    drawing();
    later = new Manual();
    setProgramScheduler(later);
  });

  it('is made at once where no scheduler is installed, and for a small drawing, and out of the drawing workspace', () => {
    setProgramScheduler(null);
    const before = loads;
    cam().setItem(items()[0]!.id, { depth: 3 });
    expect(loads).toBe(before + 1);
    expect(cam().programPending).toBe(false);

    setProgramScheduler(later);
    cam().setItems(
      items().map((i) => i.id),
      { depth: 4 },
    );
    expect(later.waiting).toHaveLength(1);
    later.run();
    // a drawing that is not large: made in the edit
    cam().select(null);
    cam().removeSelection();
    cam().selectAll();
    cam().removeSelection();
    cam().add([slot(0, 0, 40, 8)]);
    const small = loads;
    cam().setItem(items()[0]!.id, { depth: 5 });
    expect(loads).toBe(small + 1);
    expect(later.waiting).toHaveLength(0);

    // a large one, but not in the drawing workspace (a tool list edited elsewhere remakes it)
    drawing();
    setProgramScheduler(later);
    useUi.setState({ place: 'settings' });
    const away = loads;
    cam().setItem(items()[0]!.id, { depth: 3 });
    expect(loads).toBe(away + 1);
    expect(later.waiting).toHaveLength(0);
  });

  it('waits: the table keeps the program of the edit before until it has run', () => {
    const was = program();
    const first = items()[0]!.id;
    cam().setItem(first, { depth: 7.77 });
    expect(program()).toBe(was);
    expect(cam().programPending).toBe(true);
    // the drawing itself is the edit's at once, and so is its step of undo
    expect(items()[0]!.depth).toBe(7.77);
    expect(cam().past.length).toBeGreaterThan(0);
    later.run();
    expect(cam().programPending).toBe(false);
    expect(program()).not.toBe(was);
    expect(program()).toContain('Z-7.77');
  });

  it('runs once for the edits that come before it, with the program of the last', () => {
    const [a, b] = items().map((i) => i.id) as [number, number];
    const base = loads;
    cam().setItem(a, { depth: 7.1 });
    cam().setItem(b, { depth: 8.2 });
    cam().setItem(a, { depth: 9.3 });
    expect(loads).toBe(base);
    expect(later.waiting).toHaveLength(1);
    expect(later.cancelled).toBe(2);
    later.run();
    expect(loads).toBe(base + 1);
    expect(program()).toContain('Z-9.3');
    expect(program()).toContain('Z-8.2');
    expect(program()).not.toContain('Z-7.1');
  });

  /**
   * The same edits made one after the other, each making its program in the edit – and made with the program waiting, run after
   * every edit, after every third and only at the end: the same program, the same state besides (what the program says of the
   * drawing: problems, the order of the cuts, the notes, the plan of a two-sided job; and the steps of undo).
   */
  function sameAsInOrder(setup: () => void, makeEdits: () => (() => void)[]) {
    setProgramScheduler(null);
    drawing();
    setup();
    const sync: ReturnType<typeof state>[] = [];
    const count = makeEdits().length;
    for (const edit of makeEdits()) {
      edit();
      sync.push(state());
    }
    for (const every of [1, 3, count]) {
      drawing();
      setup();
      later = new Manual();
      setProgramScheduler(later);
      makeEdits().forEach((edit, k) => {
        edit();
        if ((k + 1) % every === 0 || k === count - 1) {
          later.run();
          expect(state(), `after edit ${k + 1} (a run every ${every})`).toEqual(sync[k]);
        }
      });
      expect(later.waiting).toHaveLength(0);
      expect(cam().programPending).toBe(false);
    }
    return sync;
  }

  it('is the program the same edits make one after the other, and the same state besides', () => {
    let tiny = 0;
    const sync = sameAsInOrder(
      () => undefined,
      () => {
        // (the parts by their rows: every drawing here has ids of its own)
        const [a, b, c] = items().map((i) => i.id) as [number, number, number];
        return [
          () => cam().setItem(a, { depth: 3 }),
          () => cam().setItem(a, { depth: 35 }),
          () => cam().setItem(b, { kind: 'inside' }),
          // the order of the cuts by hand reads the places of the program that was made: twice in a row it must read the first one's
          () => cam().moveInOrder(c, -1),
          () => cam().moveInOrder(c, -1),
          () => cam().moveInOrder(c, 1),
          () => cam().select(c),
          () => cam().nudge(5, 0),
          () => cam().setHidden(b, true),
          () => cam().undo(),
          () => cam().redo(),
          () => cam().setItems([a, c], { depth: 2 }),
          // a part the cutter is too large for: a problem of the program
          () => {
            cam().add([rectangle(0, 0, 2, 2)]);
            tiny = items().at(-1)!.id;
          },
          () => cam().setItem(tiny, { kind: 'inside' }),
          () => cam().duplicate(),
          () => cam().setSettings({ depth: 4 }),
          () => cam().remake(),
          () => cam().setHidden(b, false),
          () => cam().undo(),
          () => cam().setItem(tiny, { kind: 'outside' }),
        ];
      },
    );
    // (what is compared is not nothing: the problem was there, the order was moved, the steps were taken)
    expect(sync[11]!.problems).toEqual([]);
    expect(sync[12]!.problems).toEqual([{ row: expect.any(Number), code: 'tool-too-large' }]);
    expect(sync[3]!.program).not.toBe(sync[2]!.program);
    expect(sync[4]!.program).not.toBe(sync[3]!.program);
    expect(sync.at(-1)!.steps).toBeGreaterThan(8);
  }, 60_000);

  it('is the same, for a job for two sides: the plan, the notes of the two sides, a cutter a part of the back names', () => {
    let text = 0;
    let plate = 0;
    const sync = sameAsInOrder(
      () => {
        cam().addText('Hi', { height: 8 });
        text = items().at(-1)!.id;
        cam().add([rectangle(200, 0, 30, 30)]);
        plate = items().at(-1)!.id;
      },
      () => {
        const [a] = items().map((i) => i.id) as [number];
        return [
          () => cam().setTwoSided({ thickness: 12 }),
          () => cam().setItem(text, { side: 'back' }),
          () => cam().setItem(a, { depth: 3 }),
          // both sides cut, together deeper than the board is thick: a note of the two sides
          () => cam().setItem(plate, { side: 'back' }),
          () => cam().setItem(a, { depth: 10 }),
          () => cam().setTwoSided({ thickness: 30 }),
          // a second cutter on a part: no program for two sides, the note says so
          () => cam().setItem(text, { toolId: 'v1' }),
          () => cam().setItem(text, { toolId: undefined }),
          () => cam().setItem(a, { depth: 5 }),
          () => cam().undo(),
          () => cam().setItem(plate, { side: 'front' }),
        ];
      },
    );
    // (what is compared is not nothing: a plan, notes of the two sides, a refusal)
    expect(sync[1]!.plan).not.toBeNull();
    expect(sync[3]!.flipNotes.map((n) => n.code)).toContain('through');
    expect(sync[5]!.flipNotes).toEqual([]);
    expect(sync[6]!.flipNotes.map((n) => n.code)).toEqual(['tools']);
    expect(sync[6]!.plan).toBeNull();
    expect(sync[7]!.plan).not.toBeNull();
  }, 60_000);

  it('waits for the last of a number being typed, and not for ever', () => {
    const first = items()[0]!.id;
    cam().setItem(first, { depth: 3 });
    expect(later.waiting.map((w) => w.delay)).toEqual([TYPING_MS]);
    cam().setItem(first, { depth: 35 });
    expect(later.waiting.map((w) => w.delay)).toEqual([TYPING_MS]);
    // an edit that is no field is made after the next frame
    const second = items()[1]!.id;
    cam().setHidden(second, true);
    expect(later.waiting.map((w) => w.delay)).toEqual([0]);
    later.run();

    // typed slowly: each digit pushes it back – up to the longest wait since the first
    const clock = vi.spyOn(performance, 'now');
    clock.mockReturnValue(1000);
    cam().setItem(first, { depth: 4 });
    clock.mockReturnValue(1000 + TYPING_MS - 10);
    cam().setItem(first, { depth: 45 });
    expect(later.waiting.map((w) => w.delay)).toEqual([TYPING_MS]);
    clock.mockReturnValue(1000 + MAX_WAIT_MS - 100);
    cam().setItem(first, { depth: 450 });
    expect(later.waiting.map((w) => w.delay)).toEqual([100]);
    clock.mockReturnValue(1000 + MAX_WAIT_MS + 500);
    cam().setItem(first, { depth: 40 });
    expect(later.waiting.map((w) => w.delay)).toEqual([0]);
    clock.mockRestore();
    later.run();
    expect(program()).toContain('Z-40');
    cam().setHidden(second, false);
    later.run();
  });

  it('waits for the last digit of a cutting value as well, and makes the program of any other remake after the frame', () => {
    cam().setSettings({ depth: 4 });
    cam().remake({ typing: true });
    expect(later.waiting.map((w) => w.delay)).toEqual([TYPING_MS]);
    cam().setSettings({ depth: 45 });
    cam().remake({ typing: true });
    expect(later.waiting.map((w) => w.delay)).toEqual([TYPING_MS]);
    // a remake that says nothing of typing (a tool list edited, a job that ended) is no field
    cam().remake();
    expect(later.waiting.map((w) => w.delay)).toEqual([0]);
    later.run();
    expect(program()).toContain('Z-45');
  });

  it('is made first by everything that needs it', () => {
    const first = items()[0]!.id;
    const was = program();
    // the hand-over makes it, here and now – and with it the one that waits
    cam().setItem(first, { depth: 7.31 });
    expect(program()).toBe(was);
    expect(cam().remake({ take: true })).toBe(true);
    expect(program()).toContain('Z-7.31');
    expect(cam().programPending).toBe(false);
    expect(later.waiting).toHaveLength(0);

    // `flushProgram`
    cam().setItem(first, { depth: 7.41 });
    expect(program()).not.toContain('Z-7.41');
    cam().flushProgram();
    expect(program()).toContain('Z-7.41');
    expect(later.waiting).toHaveLength(0);
    cam().flushProgram();

    // leaving the drawing workspace, for any place
    cam().setItem(first, { depth: 7.51 });
    useUi.getState().go('job');
    expect(program()).toContain('Z-7.51');
    expect(cam().programPending).toBe(false);
    useUi.setState({ place: 'cam' });

    // closing the drawing leaves the table as the last edit made it
    useUi.setState({ place: 'cam' });
    cam().setItem(first, { depth: 7.61 });
    cam().close();
    expect(program()).toContain('Z-7.61');
    expect(cam().programPending).toBe(false);
    expect(later.waiting).toHaveLength(0);
  });

  it('is made first by a series that takes the place of the drawing', () => {
    const first = items()[0]!.id;
    cam().setItem(first, { depth: 7.71 });
    expect(program()).not.toContain('Z-7.71');
    useSeries.getState().begin();
    expect(program()).toContain('Z-7.71');
    expect(cam().programPending).toBe(false);
    useSeries.setState({ open: false, made: null });
  });

  it('is made here and now where the edit has to know whether it could be made: opening a project', () => {
    const text = cam().saveProject()!;
    cam().setItem(items()[0]!.id, { depth: 7.81 });
    later.run();
    expect(program()).toContain('Z-7.81');
    const result = cam().openProject(text);
    expect('error' in result).toBe(false);
    // the program of the file's drawing lies on the table already – nothing waits
    expect(cam().programPending).toBe(false);
    expect(later.waiting).toHaveLength(0);
    expect(program()).not.toContain('Z-7.81');
  });

  it('is made before a project is opened – which may be refused, and then the drawing goes back to what it was', () => {
    const text = cam().saveProject()!;
    cam().setItem(items()[0]!.id, { depth: 7.21 });
    expect(program()).not.toContain('Z-7.21');
    const real = useJob.getState().load;
    let calls = 0;
    // the program that waits is made (the first load); the one of the file cannot be (the next)
    useJob.setState({
      load: (...args: Parameters<typeof real>) => {
        if (++calls > 1) throw new Error('the drawing cannot be made');
        return real(...args);
      },
    });
    try {
      const other = {
        ...JSON.parse(text),
        name: 'andere',
        settings: { ...cam().settings, depth: 20 },
      };
      expect(cam().openProject(JSON.stringify(other))).toEqual({ error: 'invalid-project' });
    } finally {
      useJob.setState({ load: real });
    }
    // the drawing is the one before, and so is its program – with the edit that waited
    expect(items()[0]!.depth).toBe(7.21);
    expect(cam().project!.name).not.toBe('andere');
    expect(program()).toContain('Z-7.21');
    expect(cam().programPending).toBe(false);
    expect(later.waiting).toHaveLength(0);
  });

  it('is made at once where a job is under way, or the drawing is ahead of the table, or the table has another program', () => {
    const first = items()[0]!.id;
    // a job under way: the table keeps its program and the drawing is ahead – decided in the edit, in order
    useMachine.setState({
      fileJob: { name: 'x.nc', total: 1, started: 0 } as never,
    });
    cam().setItem(first, { depth: 3 });
    expect(later.waiting).toHaveLength(0);
    expect(cam().ahead).toBe(true);
    useMachine.setState({ fileJob: null });
    // ahead of the table: the next edit is made in order as well (it may clear `ahead` or not)
    cam().setItem(first, { depth: 4 });
    expect(later.waiting).toHaveLength(0);
    cam().remake({ take: true });
    expect(cam().ahead).toBe(false);
    // another program on the table: the drawing leaves it alone, and the edit does not wait for that
    useJob.getState().load('other.nc', 'G21 G90\nG0 X1\nG1 X2 F100\n');
    expect(cam().setItem(first, { depth: 5 })).toBeUndefined();
    expect(later.waiting).toHaveLength(0);
    expect(useJob.getState().fileName).toBe('other.nc');
  });

  it('does not make the program of a job under way, whatever was waiting when it began', () => {
    const first = items()[0]!.id;
    const was = program();
    cam().setItem(first, { depth: 7.91 });
    expect(later.waiting).toHaveLength(1);
    // a job begins (a part runs from the card): the drawing is ahead, the table is left alone
    useMachine.setState({ fileJob: { name: 'x.nc', total: 1, started: 0 } as never });
    later.run();
    expect(program()).toBe(was);
    expect(cam().ahead).toBe(true);
    expect(cam().programPending).toBe(false);
    useMachine.setState({ fileJob: null });
  });

  it('puts the data attribute of the pending program on the drawing workspace', async () => {
    const { render, cleanup, screen } = await import('@testing-library/react');
    const { CamCard } = await import('../src/components/CamCard');
    const { createElement } = await import('react');
    // (the bar's and the windows' segmented controls observe their size; jsdom has no observers)
    stubObservers();
    const view = render(createElement(CamCard));
    try {
      const root = () => view.container.querySelector('[data-testid="cam-card"]')!;
      expect(root().hasAttribute('data-program-pending')).toBe(false);
      const { act } = await import('react');
      act(() => cam().setItem(items()[0]!.id, { depth: 3 }));
      expect(root().hasAttribute('data-program-pending')).toBe(true);
      act(() => later.run());
      expect(root().hasAttribute('data-program-pending')).toBe(false);
      expect(screen).toBeDefined();
    } finally {
      cleanup();
      vi.unstubAllGlobals();
    }
  });
});

describe('what a page does without a scheduler of its own', () => {
  afterEach(() => vi.useRealTimers());

  it('runs after the painted frame, or after the delay – whichever comes first, once', () => {
    vi.useFakeTimers();
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    try {
      const run = vi.fn();
      browserScheduler.after(run, 0);
      expect(run).not.toHaveBeenCalled();
      frames.shift()!();
      expect(run).not.toHaveBeenCalled();
      vi.advanceTimersByTime(0);
      expect(run).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(run).toHaveBeenCalledTimes(1);

      // a page that is not shown has no frames: the timer is the way
      const hidden = vi.fn();
      browserScheduler.after(hidden, 0);
      vi.advanceTimersByTime(199);
      expect(hidden).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(hidden).toHaveBeenCalledTimes(1);
      // (a frame that comes after it is nothing)
      frames.shift()!();
      vi.advanceTimersByTime(1000);
      expect(hidden).toHaveBeenCalledTimes(1);

      // with a delay it is a timer; cancelled, it never runs
      const delayed = vi.fn();
      browserScheduler.after(delayed, 300);
      vi.advanceTimersByTime(299);
      expect(delayed).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(delayed).toHaveBeenCalledTimes(1);
      const never = vi.fn();
      const cancel = browserScheduler.after(never, 300);
      const never2 = vi.fn();
      const cancel2 = browserScheduler.after(never2, 0);
      cancel();
      cancel2();
      frames.splice(0).forEach((f) => f());
      vi.advanceTimersByTime(5000);
      expect(never).not.toHaveBeenCalled();
      expect(never2).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('is made first when the scheduler is taken away or replaced', () => {
    drawing();
    const later = new Manual();
    setProgramScheduler(later);
    const was = program();
    cam().setItem(items()[0]!.id, { depth: 3 });
    expect(program()).toBe(was);
    setProgramScheduler(later);
    expect(program()).toBe(was);
    setProgramScheduler(null);
    expect(program()).toContain('Z-3');
    expect(later.waiting).toHaveLength(0);
  });
});
