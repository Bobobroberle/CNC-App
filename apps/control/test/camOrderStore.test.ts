import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isLargeDrawing } from '../src/lib/camDefer';
import { setProgramScheduler, useCam, type ProgramScheduler } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useRun } from '../src/store/run';
import { useUi } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';
import '../src/store/underway';

/**
 * The order of the cuts for a GROUP of several parts (Stage 3.3, step 3): the group is one block. The blocks are
 * moved with `moveGroupInOrder`, given back to the route with `clearGroupOrder`; what is read is the program that was
 * made (`cutOrder`, the holes in the order the program drills them), never a second count.
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const program = () => useJob.getState().lines.join('\n');

/** The cutter is the 6 mm ball cutter of the workshop, one pass of 6 mm, a ramp of 5° (as `camToolpathOptions`) */
const BASE = {
  toolId: 't2',
  depth: 6,
  stepdown: 3,
  rampAngle: 5,
  allowance: 0,
  engraveDepth: 1,
  climb: true,
  routeShort: false,
  tabs: { count: 4, width: 6, height: 2 },
} as const;

beforeEach(() => {
  setProgramScheduler(null);
  cam().close();
  cam().setPlacing(null);
  useJob.getState().unload();
  useFlip.getState().cancel();
  useRun.getState().reset();
  useMachine.setState({ fileJob: null, stream: null, lostInJob: null });
  useWorkshop.getState().setSetup({ stock: null, fixtures: [], fixtureFrame: 'machine' });
  cam().setSettings({ ...BASE });
  cam().open();
});

afterEach(() => {
  setProgramScheduler(null);
  useUi.setState({ place: 'start' });
  useMachine.setState({ fileJob: null });
});

/** The X of every place the cutter is plunged to the depth, in the order of the program (the circles are told apart by it) */
function drilled(text: string): number[] {
  const out: number[] = [];
  let x = '';
  for (const line of text.split('\n')) {
    x = /X(-?\d+(?:\.\d+)?)/.exec(line)?.[1] ?? x;
    if (/^(G1 )?Z-6\b/.test(line)) out.push(Number(x));
  }
  return out;
}
const holes = () => drilled(program());
const place = (i: number) => cam().cutOrder[items()[i]!.id];

/**
 * Six holes in a row: a part alone (A, x 20), a group of three (G, x 60 100 140 – one `add` is one group), a part alone (B, 180),
 * another (C, 220). By route they are cut from the left.
 */
function row() {
  cam().add([circle(20, 20, 6)]);
  cam().add([circle(60, 20, 6), circle(100, 20, 6), circle(140, 20, 6)]);
  cam().add([circle(180, 20, 6)]);
  cam().add([circle(220, 20, 6)]);
  for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
  const [a, g1, g2, g3, b, c] = items();
  expect(g1!.group).toBe(g2!.group);
  expect(g2!.group).toBe(g3!.group);
  expect(new Set([a!.group, g1!.group, b!.group, c!.group]).size).toBe(4);
  return g1!.group;
}
const seqs = () => items().map((i) => i.seq);

describe('the order of the cuts, a group as one block', () => {
  it('starts as the route makes it: the six holes from the left', () => {
    row();
    expect(holes()).toEqual([20, 60, 100, 140, 180, 220]);
    expect(items().map((_, i) => place(i)?.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('moves the block earlier and later – the three holes stay side by side, in their order – and undo takes each step back', () => {
    const g = row();
    const was = cam().past.length;
    // earlier: the block takes the place of the hole A, which comes after the block; the whole rank is numbered by place
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    expect(cam().past.length - was).toBe(1);
    expect(seqs()).toEqual([3, 0, 1, 2, 4, 5]);
    expect(holes()).toEqual([60, 100, 140, 20, 180, 220]);
    expect(items().map((_, i) => place(i)?.n)).toEqual([4, 1, 2, 3, 5, 6]);
    // later, twice: past A, then past B – one step each, the block never torn apart
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(holes()).toEqual([20, 60, 100, 140, 180, 220]);
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(holes()).toEqual([20, 180, 60, 100, 140, 220]);
    expect(seqs()).toEqual([0, 2, 3, 4, 1, 5]);
    expect(cam().past.length - was).toBe(3);
    // the cuts of the group are side by side in the cut order read from the program
    const groupPlaces = items()
      .filter((i) => i.group === g)
      .map((i) => cam().cutOrder[i.id]!.n);
    expect(groupPlaces).toEqual([3, 4, 5]);
    // undo: one step each, back to the route
    cam().undo();
    expect(holes()).toEqual([20, 60, 100, 140, 180, 220]);
    cam().undo();
    expect(holes()).toEqual([60, 100, 140, 20, 180, 220]);
    cam().undo();
    expect(seqs()).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(holes()).toEqual([20, 60, 100, 140, 180, 220]);
    cam().redo();
    expect(seqs()).toEqual([3, 0, 1, 2, 4, 5]);
  });

  it('closes up a block whose parts lie apart: a part that was moved into it comes out on the next move', () => {
    const g = row();
    // the part A goes past the first hole of the group: the group is torn apart (A is cut between its holes)
    expect(cam().moveInOrder(items()[0]!.id, 1)).toBe(true);
    expect(holes()).toEqual([60, 20, 100, 140, 180, 220]);
    // the group is the first unit: it cannot go earlier, and nothing is made of the tap
    const steps = cam().past.length;
    expect(cam().moveGroupInOrder(g, -1)).toBe(false);
    expect(cam().past.length).toBe(steps);
    // later: A goes in front of the block, the three holes close up
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(holes()).toEqual([20, 60, 100, 140, 180, 220]);
    expect(seqs()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('cannot go before the first or after the last – nothing is remembered, nothing is made anew', () => {
    const g = row();
    // (the block is second behind A: later three times takes it past A's neighbours to the end – here it is first after one move)
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    const steps = cam().past.length;
    const lines = useJob.getState().lines;
    expect(cam().moveGroupInOrder(g, -1)).toBe(false);
    expect(cam().moveGroupInOrder(999, 1)).toBe(false);
    expect(cam().past.length).toBe(steps);
    expect(useJob.getState().lines).toBe(lines);
    // past A, B and C it is the last
    for (let k = 0; k < 3; k++) expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(holes()).toEqual([20, 180, 220, 60, 100, 140]);
    const last = cam().past.length;
    expect(cam().moveGroupInOrder(g, 1)).toBe(false);
    expect(cam().past.length).toBe(last);
  });

  it('moves the group in every kind of cut it has parts in – one step', () => {
    // G: a hole and a pocket; A a hole alone, P a pocket alone
    cam().add([circle(20, 20, 6)]);
    cam().add([circle(60, 20, 6), rectangle(100, 0, 40, 30)]);
    cam().add([rectangle(160, 0, 40, 30)]);
    const [a, g1, g2, p] = items();
    cam().setItem(a!.id, { kind: 'drill', tabs: false });
    cam().setItem(g1!.id, { kind: 'drill', tabs: false });
    cam().setItem(g2!.id, { kind: 'pocket', tabs: false });
    cam().setItem(p!.id, { kind: 'pocket', tabs: false });
    const g = g1!.group;
    expect(g2!.group).toBe(g);
    expect(cam().cutOrder[a!.id]).toEqual({ n: 1, of: 2, kind: 'drill' });
    expect(cam().cutOrder[g1!.id]).toEqual({ n: 2, of: 2, kind: 'drill' });
    expect(cam().cutOrder[g2!.id]).toEqual({ n: 1, of: 2, kind: 'pocket' });
    expect(cam().cutOrder[p!.id]).toEqual({ n: 2, of: 2, kind: 'pocket' });
    const was = cam().past.length;
    // earlier: the holes (the group is second there) move, the pockets (it is first there) stay
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    expect(items().map((i) => i.seq)).toEqual([1, 0, undefined, undefined]);
    expect(cam().cutOrder[g1!.id]!.n).toBe(1);
    expect(cam().cutOrder[a!.id]!.n).toBe(2);
    expect(cam().cutOrder[g2!.id]!.n).toBe(1);
    // later: both ranks at once – the holes (it is first now) and the pockets (first) – in ONE step
    const before = cam().past.length;
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(cam().past.length - before).toBe(1);
    expect(items().map((i) => i.seq)).toEqual([0, 1, 1, 0]);
    expect(cam().cutOrder[a!.id]!.n).toBe(1);
    expect(cam().cutOrder[g1!.id]!.n).toBe(2);
    expect(cam().cutOrder[p!.id]!.n).toBe(1);
    expect(cam().cutOrder[g2!.id]!.n).toBe(2);
    expect(cam().past.length - was).toBe(2);
    // one undo takes both ranks back
    cam().undo();
    expect(items().map((i) => i.seq)).toEqual([1, 0, undefined, undefined]);
  });

  it('leaves a part that is hidden or not cut out of it – and writes no number to it', () => {
    const g = row();
    const hidden = items()[2]!;
    cam().setHidden(hidden.id, true);
    expect(holes()).toEqual([20, 60, 140, 180, 220]);
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    // the two holes in sight are the block: places 1 and 2; the hidden one has no number and no place
    expect(holes()).toEqual([60, 140, 20, 180, 220]);
    expect(items().find((i) => i.id === hidden.id)!.seq).toBeUndefined();
    expect(cam().cutOrder[hidden.id]).toBeUndefined();
    // shown again it follows the numbered ones, by route
    cam().setHidden(hidden.id, false);
    expect(items().find((i) => i.id === hidden.id)!.seq).toBeUndefined();
    expect(holes()).toEqual([60, 140, 20, 180, 220, 100]);
    // a group none of whose parts is cut cannot move
    for (const i of items().filter((x) => x.group === g)) cam().setItem(i.id, { kind: 'none' });
    expect(cam().moveGroupInOrder(g, 1)).toBe(false);
  });

  it('gives a group back to the route: the numbers of its parts go, the others keep theirs – one step, none where there is nothing', () => {
    const g = row();
    cam().moveGroupInOrder(g, -1);
    expect(seqs()).toEqual([3, 0, 1, 2, 4, 5]);
    const steps = cam().past.length;
    cam().clearGroupOrder(g);
    expect(seqs()).toEqual([3, undefined, undefined, undefined, 4, 5]);
    expect(cam().past.length - steps).toBe(1);
    // the parts without a number follow the numbered ones, by route (from the last hole, 220: the nearest first)
    expect(holes()).toEqual([20, 180, 220, 140, 100, 60]);
    // nothing to clear (and no such group): nothing remembered
    cam().clearGroupOrder(g);
    cam().clearGroupOrder(999);
    expect(cam().past.length - steps).toBe(1);
    cam().undo();
    expect(seqs()).toEqual([3, 0, 1, 2, 4, 5]);
  });

  it('remembers nothing for a wish the library overrides, once it has been written – a second tap is none', () => {
    // a plate and, inside it, a group of two small plates: whatever the numbers, what lies inside is cut first
    cam().add([rectangle(0, 0, 100, 100)]);
    cam().add([rectangle(10, 10, 20, 20), rectangle(60, 60, 20, 20)]);
    const [outer, in1, in2] = items();
    for (const i of [outer!, in1!, in2!]) cam().setItem(i.id, { kind: 'outside', tabs: false });
    const g = in1!.group;
    const before = program();
    expect(cam().cutOrder[in1!.id]!.n).toBe(1);
    expect(cam().cutOrder[in2!.id]!.n).toBe(2);
    expect(cam().cutOrder[outer!.id]!.n).toBe(3);
    // the block is wished after the plate: the numbers are written ...
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    expect(items().map((i) => i.seq)).toEqual([0, 1, 2]);
    // ... and the library does not meet the wish: the plate still waits for what lies inside it (the program is the same one)
    expect(cam().problems.map((p) => `${p.row}:${p.code}`)).toEqual(['0:order-overridden']);
    expect(program()).toBe(before);
    const steps = cam().past.length;
    const lying = useJob.getState().lines;
    // the same numbers again: not a step of undo, not a program made anew
    expect(cam().moveGroupInOrder(g, 1)).toBe(false);
    expect(cam().moveGroupInOrder(g, 1)).toBe(false);
    expect(cam().past.length).toBe(steps);
    expect(useJob.getState().lines).toBe(lying);
  });

  it('keeps the program under a job that is under way: the drawing is ahead of it', () => {
    const g = row();
    const lying = program();
    useMachine.setState({ fileJob: { name: 'x.nc', startedAt: 0 } });
    expect(cam().ahead).toBe(false);
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    expect(program()).toBe(lying);
    expect(cam().ahead).toBe(true);
    cam().clearGroupOrder(g);
    expect(program()).toBe(lying);
  });

  it('leaves the move of ONE part as it was: a single hole next to a block goes past one hole of it', () => {
    row();
    // (`moveInOrder` is the move of one part; the block's next move closes the group up again – see above)
    expect(cam().moveInOrder(items()[0]!.id, 1)).toBe(true);
    expect(holes()).toEqual([60, 20, 100, 140, 180, 220]);
  });
});

describe('the block move reads the places of the program that was made', () => {
  /** A scheduler the test runs by hand (the program of a large drawing waits for it) */
  class Manual implements ProgramScheduler {
    waiting: { run: () => void; delay: number }[] = [];
    after(run: () => void, delay: number) {
      const entry = { run, delay };
      this.waiting.push(entry);
      return () => {
        const at = this.waiting.indexOf(entry);
        if (at >= 0) this.waiting.splice(at, 1);
      };
    }
    run() {
      for (const entry of this.waiting.splice(0)) entry.run();
    }
  }

  it('twice in a row, with the program of the first still waiting: the second reads the places the first made', () => {
    cam().add([circle(20, 20, 6)]);
    cam().add([circle(60, 20, 6), circle(100, 20, 6), circle(140, 20, 6)]);
    // (as many more single holes as make a large drawing – its program waits for the scheduler – far enough from A and the block
    // that the route cuts A and then the block first: A, G1, G2, G3)
    for (let k = 0; !isLargeDrawing(items()); k++) {
      cam().add([circle(20 + 40 * (k % 25), 200 + 40 * Math.floor(k / 25), 6)]);
    }
    for (const i of items()) cam().setItem(i.id, { kind: 'drill', tabs: false });
    const [a, g1, g2, g3] = items();
    const g = g1!.group;
    expect(isLargeDrawing(items())).toBe(true);
    const later = new Manual();
    setProgramScheduler(later);
    useUi.setState({ place: 'cam' });
    // an edit leaves its program waiting
    cam().setItem(a!.id, { depth: 7 });
    expect(cam().programPending).toBe(true);
    // earlier: the block is first (it was second behind A)
    expect(cam().moveGroupInOrder(g, -1)).toBe(true);
    expect(cam().programPending).toBe(true);
    // later again, before the program of that move has run: it must read the places that move made (the block first),
    // not the old ones (second) – the block goes behind A, not behind the next hole
    expect(cam().moveGroupInOrder(g, 1)).toBe(true);
    // A first, the block behind it – the other holes are numbered after them, in the order the route cut them
    expect(
      items()
        .slice(0, 4)
        .map((i) => i.seq),
    ).toEqual([0, 1, 2, 3]);
    expect(
      items()
        .slice(4)
        .every((i) => i.seq! >= 4),
    ).toBe(true);
    later.run();
    expect(cam().programPending).toBe(false);
    expect([a, g1, g2, g3].map((i) => cam().cutOrder[i!.id]!.n)).toEqual([1, 2, 3, 4]);
  });
});
