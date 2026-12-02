import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemsBounds } from '../src/lib/camItems';
import { arrayPlan, arraySource, MAX_ELEMENTS } from '../src/lib/camCopies';
import { GhostMaker } from '../src/render/ghosts';
import { useCam } from '../src/store/cam';
import { spacingOf, useCamArray } from '../src/store/camArray';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useRun } from '../src/store/run';
import { useSeries } from '../src/store/series';
import { useUi } from '../src/store/ui';

/** A canvas path that only counts what is put into it */
class FakePath {
  moves = 0;
  moveTo() {
    this.moves++;
  }
  lineTo() {}
  arc() {}
  closePath() {}
}

const cam = () => useCam.getState();
const draft = () => useCamArray.getState();
const items = () => cam().project!.items;
const text = () => useJob.getState().lines.join('\n');
const request = () => ({
  columns: draft().columns,
  rows: draft().rows,
  mode: draft().mode,
  value: spacingOf(draft()),
});
const box = (i: number) => itemsBounds([items()[i]!])!;
const chosenItems = () =>
  items().filter((i) => (cam().selected === 'all' ? true : i.group === cam().selected));

beforeEach(() => {
  vi.stubGlobal('Path2D', FakePath);
  cam().close();
  useJob.getState().unload();
  useFlip.getState().setPlan(null);
  useRun.getState().reset();
  useMachine.setState({ fileJob: null, connection: 'connected', lostInJob: null, status: null });
  useSeries.setState({ open: false });
  cam().setSettings({ toolId: 't2', depth: 6, stepdown: 6, rampAngle: 90, allowance: 0 });
  useCamArray.setState({
    open: false,
    columns: 2,
    rows: 1,
    mode: 'gap',
    gap: 10,
    pitch: undefined,
  });
  openCam();
  cam().add([rectangle(0, 0, 40, 20)]);
  cam().select(items()[0]!.group);
});
afterEach(() => {
  vi.unstubAllGlobals();
  useMachine.setState({ fileJob: null, lostInJob: null, connection: 'disconnected' });
  useRun.getState().reset();
  cam().close();
  useJob.getState().unload();
  useUi.setState({ place: 'job' });
});

describe('the raster the store applies', () => {
  it('lays the copies where the ghosts were shown – the plan is one – and leaves nothing selected', () => {
    useCamArray.setState({ open: true, columns: 3, rows: 2, gap: 10 });
    const ghosts = new GhostMaker().make(items(), cam().selected, request())!;
    expect(ghosts.offsets).toHaveLength(5);
    const original = box(0);
    expect(cam().array(3, 2, 10, 'gap')).toBe(true);
    expect(items()).toHaveLength(6);
    // every copy lies at the shift its ghost had, to the last digit
    ghosts.offsets.forEach((o, k) => {
      const copy = box(k + 1);
      expect(copy.minX).toBe(original.minX + o.x);
      expect(copy.minY).toBe(original.minY + o.y);
      expect(copy.maxX).toBe(original.maxX + o.x);
      expect(copy.maxY).toBe(original.maxY + o.y);
    });
    // the original stays where it is, original and copies are ONE group (a rigid raster), and nothing is selected
    expect(box(0)).toEqual(original);
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    expect(cam().selected).toBeNull();
  });

  it('takes the pitch as the distance of the middles, and the default of a mode where none is given', () => {
    expect(cam().array(3, 1, 55, 'pitch')).toBe(true);
    expect(items().map((_, i) => box(i).minX)).toEqual([0, 55, 110]);
    cam().select('all');
    cam().removeSelection();
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().select(items()[0]!.group);
    // no number: 10 mm of room (50 from the next one's edge), as the field's placeholder says
    expect(cam().array(2, 1, undefined)).toBe(true);
    expect(items().map((_, i) => box(i).minX)).toEqual([0, 50]);
  });

  it('is one step of undo, and undo brings back the selection it was made from', () => {
    const group = items()[0]!.group;
    const steps = cam().past.length;
    expect(cam().array(4, 3, 5)).toBe(true);
    expect(cam().past.length).toBe(steps + 1);
    expect(items()).toHaveLength(12);
    cam().undo();
    expect(items()).toHaveLength(1);
    expect(cam().selected).toBe(group);
    cam().redo();
    expect(items()).toHaveLength(12);
  });

  it('refuses what the plan refuses – no copy, no step of undo, no change of the selection or the program', () => {
    const group = items()[0]!.group;
    const before = { project: cam().project, past: cam().past, program: text() };
    for (const [columns, rows, value, mode] of [
      [21, 30, 10, 'gap'], // 630 pieces
      [601, 1, 10, 'gap'],
      [9999, 9999, 10, 'gap'],
      [1, 1, 10, 'gap'], // nothing to copy
      [undefined, undefined, 10, 'gap'],
      [3, 3, 0, 'pitch'], // a pitch that is no length
      [3, 3, NaN, 'pitch'],
      [3, 1, 1e20, 'gap'], // beyond 20 m: the copies would lie at 1e20 mm
      [3, 1, -1e20, 'gap'],
      [2, 1, 99999999999999999999, 'pitch'],
      [2, 2, 1e308, 'gap'],
      [2, 1, Infinity, 'gap'],
      [2, 1, Infinity, 'pitch'],
    ] as const) {
      expect(cam().array(columns, rows, value, mode), `${columns} × ${rows} ${value}`).toBe(false);
    }
    expect(cam().project).toBe(before.project);
    expect(cam().past).toBe(before.past);
    expect(text()).toBe(before.program);
    expect(cam().selected).toBe(group);
    // and nothing selected, or only a registration hole, has nothing to copy
    cam().select(null);
    expect(cam().array(3, 3, 10)).toBe(false);
    expect(cam().project).toBe(before.project);
  });

  it('refuses a raster the project file could not carry again, and makes the largest one it can', () => {
    // 600 pieces of one part: 600 items, well within the file's 2000
    expect(cam().array(20, 30, 1)).toBe(true);
    expect(items()).toHaveLength(MAX_ELEMENTS);
    // the 600 are one group (the raster is rigid): 3 more pieces of it would make 600 + 3 × 600 = 2400 items
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    cam().select('all');
    const held = items().length;
    expect(cam().array(2, 2, 1)).toBe(false);
    expect(items()).toHaveLength(held);
  });

  it('is nothing at all for parts that are all hidden – no copy, no step of undo, not even a hidden copy', () => {
    cam().setHidden(items()[0]!.id, true);
    const before = { project: cam().project, past: cam().past, program: text() };
    expect(
      arrayPlan(
        { columns: 3, rows: 1, mode: 'gap', value: 10 },
        arraySource(items(), chosenItems())!,
      ),
    ).toEqual({
      kind: 'hidden',
    });
    expect(cam().array(3, 1, 10)).toBe(false);
    expect(cam().project).toBe(before.project);
    expect(cam().past).toBe(before.past);
    expect(text()).toBe(before.program);
    // shown again: made as ever
    cam().setHidden(items()[0]!.id, false);
    expect(cam().array(3, 1, 10)).toBe(true);
    expect(items()).toHaveLength(3);
  });

  it('measures the gap from the parts, never from the registration holes that are selected with them', () => {
    cam().setTwoSided({});
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    // the holes lie outside the part (its box is 0…40): selecting everything takes them along
    const part = items().find((i) => i.registration === undefined)!;
    const outside = holes.map((h) => itemsBounds([h])!);
    expect(outside.some((b) => b.minX < 0 || b.maxX > 40)).toBe(true);
    cam().select('all');
    const original = itemsBounds([part])!;
    expect(cam().array(2, 1, 10)).toBe(true);
    // 10 mm between the parts: the copy's left edge is 50 from the original's, whatever the holes do
    const copies = items().filter((i) => i.registration === undefined && i.id !== part.id);
    expect(copies).toHaveLength(1);
    expect(itemsBounds(copies)!.minX).toBe(original.minX + 50);
    expect(itemsBounds(copies)!.maxX - original.maxX).toBe(50);
  });

  it('copies of a group of several parts are as many parts as pieces, all in the one group of the raster', () => {
    cam().add([rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    cam().select('all');
    cam().group();
    const parts = items().length;
    expect(cam().array(2, 2, 10)).toBe(true);
    expect(items()).toHaveLength(parts * 4);
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    expect(cam().selected).toBeNull();
  });

  it('puts the raster of a drawing under a job that is under way beside it – the drawing is ahead, the program stays', () => {
    const program = text();
    expect(program).not.toBe('');
    useMachine.setState({ fileJob: { name: 'x.nc', startedAt: 0 } });
    expect(cam().ahead).toBe(false);
    expect(cam().array(3, 1, 10)).toBe(true);
    expect(items()).toHaveLength(3);
    expect(cam().ahead).toBe(true);
    expect(text()).toBe(program);
  });
});

describe('the raster is ONE rigid group', () => {
  const groups = () => items().map((i) => i.group);

  it('puts the original and every copy in one new group id – the list is the originals, then the copies in the plan order', () => {
    const was = items()[0]!;
    expect(cam().array(3, 2, 10)).toBe(true);
    // 6 pieces, one group, and not the group the original had before
    expect(items()).toHaveLength(6);
    expect(new Set(groups()).size).toBe(1);
    expect(groups()[0]).not.toBe(was.group);
    // the original is where it was in the list, with the id it had; its copies were appended after it
    expect(items()[0]!.id).toBe(was.id);
    expect(
      items()
        .slice(1)
        .every((i) => i.id > was.id),
    ).toBe(true);
    // (a raster is made once for what is selected: nothing is, and nothing is a group of its own beside it)
    expect(cam().selected).toBeNull();
  });

  it('is one group for a selection of several groups – the pieces of all of them end up together – and leaves a hole alone', () => {
    cam().add([rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    cam().add([circle(200, 5, 3)]);
    const [one, two, three] = [...new Set(groups())];
    expect(items()).toHaveLength(4);
    expect(one).toBeDefined();
    expect(two).toBeDefined();
    expect(three).toBeDefined();
    cam().select([one!, three!]);
    // the two selected groups hold 2 parts; their copies are 2 more, and the group in between is not touched
    expect(cam().array(2, 1, 10)).toBe(true);
    expect(items()).toHaveLength(6);
    const byGroup = (g: number) => items().filter((i) => i.group === g);
    const raster = [...new Set(groups())].filter((g) => g !== two);
    expect(raster).toHaveLength(1);
    expect(byGroup(raster[0]!)).toHaveLength(4);
    expect(byGroup(two!)).toHaveLength(2);
  });

  it('keeps hidden parts hidden – the copies of a hidden part are hidden too – and takes none of the registration holes', () => {
    cam().add([rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    cam().select([...new Set(groups())]);
    cam().group();
    const grouped = cam().selected as number;
    cam().setHidden(items()[1]!.id, true);
    cam().select(grouped);
    cam().setTwoSided({});
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    expect(cam().array(2, 1, 10)).toBe(true);
    const parts = items().filter((i) => i.registration === undefined);
    expect(parts).toHaveLength(6);
    expect(new Set(parts.map((i) => i.group)).size).toBe(1);
    expect(parts.filter((i) => i.hidden === true)).toHaveLength(2);
    // the two holes are still two, each in a group of its own, and not in the raster
    const holesAfter = items().filter((i) => i.registration !== undefined);
    expect(holesAfter).toHaveLength(2);
    expect(holesAfter.every((h) => h.group !== parts[0]!.group)).toBe(true);
  });

  it('is taken apart by "Gruppierung aufheben": every part has a group of its own again', () => {
    expect(cam().array(3, 2, 10)).toBe(true);
    cam().select(items()[0]!.group);
    cam().ungroup();
    expect(items()).toHaveLength(6);
    expect(new Set(groups()).size).toBe(6);
  });

  it('is one step of undo that brings the original groups back, and redo makes the raster group again', () => {
    cam().add([rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    const before = groups();
    cam().select([...new Set(groups())]);
    expect(cam().array(2, 1, 10)).toBe(true);
    const raster = groups();
    expect(new Set(raster).size).toBe(1);
    cam().undo();
    expect(groups()).toEqual(before);
    cam().redo();
    expect(groups()).toEqual(raster);
  });

  it('gives the program the per-copy groups gave – a group number is no part of what is cut', () => {
    cam().add([rectangle(100, 0, 10, 10), circle(105, 5, 2)]);
    cam().select([...new Set(groups())]);
    cam().group();
    expect(cam().array(2, 2, 10)).toBe(true);
    const program = text();
    expect(program).not.toBe('');
    // the old grouping by hand: the originals keep their group, every copy of the group's two parts is a group of its own
    const project = cam().project!;
    const parts = project.items;
    const old = parts.map((i, k) => (k < 3 ? i : { ...i, group: 9000 + Math.floor((k - 3) / 3) }));
    expect(new Set(old.map((i) => i.group)).size).toBe(4);
    useCam.setState({ project: { ...project, items: old } });
    cam().generate();
    expect(text()).toBe(program);
  });
});

describe('typing a raster', () => {
  it('never makes a program and never touches the drawing, the undo steps or the job', () => {
    const changes = vi.fn();
    const off = useJob.subscribe(changes);
    const project = cam().project;
    const past = cam().past;
    const program = text();
    const maker = new GhostMaker();
    useCamArray.getState().setOpen(true);
    for (const [columns, rows] of [
      [2, 1],
      [20, 30],
      [30, 30], // refused: no ghosts, and still nothing touched
      [9999, 9999],
      [3, 3],
    ] as const) {
      useCamArray.getState().set({ columns, rows });
      maker.make(items(), cam().selected, request());
    }
    useCamArray.getState().set({ mode: 'pitch', pitch: 33 });
    maker.make(items(), cam().selected, request());
    useCamArray.getState().setOpen(false);
    off();
    expect(changes).not.toHaveBeenCalled();
    expect(cam().project).toBe(project);
    expect(cam().past).toBe(past);
    expect(text()).toBe(program);
    expect(cam().programPending).toBe(false);
  });

  it('keeps its numbers for the next time, each mode its own', () => {
    useCamArray.getState().set({ columns: 7, rows: 3, gap: 4 });
    useCamArray.getState().set({ mode: 'pitch', pitch: 60 });
    expect(spacingOf(draft())).toBe(60);
    useCamArray.getState().set({ mode: 'gap' });
    expect(spacingOf(draft())).toBe(4);
    expect(draft().columns).toBe(7);
  });
});

describe('what the draft is open for', () => {
  const open = () => useCamArray.getState().setOpen(true);

  it('closes with another selection, nothing selected, or the same thing selected again it does not', () => {
    cam().add([rectangle(100, 0, 10, 10)]);
    const [a, b] = items().map((i) => i.group) as [number, number];
    cam().select(a);
    open();
    // the same thing selected is no change
    cam().select(a);
    expect(draft().open).toBe(true);
    // a list that holds the same groups is the same selection
    cam().select([a, b]);
    expect(draft().open).toBe(false);
    open();
    cam().select([a, b]);
    expect(draft().open).toBe(true);
    cam().select(b);
    expect(draft().open).toBe(false);
    open();
    cam().select(null);
    expect(draft().open).toBe(false);
    // a list of other length or other groups is another selection
    cam().select([a, b]);
    open();
    cam().select('all');
    expect(draft().open).toBe(false);
  });

  it('follows an edit of the selected part – the numbers of it, a move – it is the same selection', () => {
    open();
    cam().moveTo(50, 50);
    expect(draft().open).toBe(true);
  });

  it('closes when the drawing is closed or another is opened, when the series flow opens and when the place changes', () => {
    open();
    cam().close();
    expect(draft().open).toBe(false);

    openCam();
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().select(items()[0]!.group);
    open();
    useSeries.setState({ open: true });
    expect(draft().open).toBe(false);
    useSeries.setState({ open: false });

    open();
    // (a series that stays open does not close what is opened beside it afterwards)
    useSeries.setState({ open: false });
    expect(draft().open).toBe(true);
    useUi.setState({ place: 'run' });
    expect(draft().open).toBe(false);
  });
});

describe('which opening of the panel this is', () => {
  const open = () => useCamArray.getState().setOpen(true);

  it('counts one more each time it goes from closed to open – and not for what stays open or stays closed', () => {
    const first = draft().session;
    open();
    expect(draft().session).toBe(first + 1);
    // open again, or numbers typed: the same opening
    open();
    useCamArray.getState().set({ columns: 5 });
    expect(draft().session).toBe(first + 1);
    useCamArray.getState().setOpen(false);
    useCamArray.getState().setOpen(false);
    expect(draft().session).toBe(first + 1);
    open();
    expect(draft().session).toBe(first + 2);
  });

  it('counts an opening after the panel was shut by something else – another selection, the drawing, the series, a place – too', () => {
    cam().add([rectangle(100, 0, 10, 10)]);
    const [a, b] = items().map((i) => i.group) as [number, number];
    cam().select(a);
    const start = draft().session;
    open();
    cam().select(b);
    expect(draft().open).toBe(false);
    // closed with no ghosts and shut by a selection: the next opening is a new one all the same
    open();
    expect(draft().session).toBe(start + 2);
    useUi.setState({ place: 'run' });
    expect(draft().open).toBe(false);
    useUi.setState({ place: 'cam' });
    open();
    expect(draft().session).toBe(start + 3);
  });
});
