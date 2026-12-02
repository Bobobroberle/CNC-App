import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COLOR_LIMITS } from '../src/lib/camGroups';
import { MAX_DEPTH } from '../src/lib/camProject';
import { useJob } from '../src/store/job';
import { cam, items, program, resetTools, scene } from './camToolsFixtures';

/**
 * `setItems`, the one change the bar of the selection makes to several parts at once: the same rules as `setItem`, one
 * step of undo, one program made anew.
 */

let plate = 0;
let hole = 0;
let text = 0;
/** A plate (outside, tabs), a small circle (a hole to drill) and a text "Hi" (engraved) */
function drawing() {
  scene();
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([circle(20, 15, 4)]);
  cam().addText('Hi', { height: 8 });
  [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
  cam().select(null);
}
const item = (id: number) => items().find((i) => i.id === id)!;
const steps = () => cam().past.length;
/** What of the parts counts for the comparison with another run: everything but the ids (the counter goes on) */
const shape = () =>
  JSON.stringify(
    items().map(({ id: _id, group: _group, ...rest }) => rest),
    (_k, v) => (typeof v === 'number' ? Number(v.toFixed(9)) : v),
  );

beforeEach(drawing);
afterEach(resetTools);

describe('setItems', () => {
  it('is the program – and the parts – that the same setItem calls one after the other make, in one step of undo', () => {
    // the premise: kinds and depths are what the program is made of
    const start = program();
    const apply = (one: boolean) => {
      drawing();
      const base = steps();
      const ids = [plate, hole, text];
      if (one) {
        cam().setItems(ids, { kind: 'pocket' });
        cam().setItems(ids, { depth: 3 });
        cam().setItems([plate, hole], { kind: 'inside' });
      } else {
        for (const id of ids) cam().setItem(id, { kind: 'pocket' });
        for (const id of ids) cam().setItem(id, { depth: 3 });
        for (const id of [plate, hole]) cam().setItem(id, { kind: 'inside' });
      }
      return { text: program(), parts: shape(), past: steps() - base };
    };
    const set = apply(true);
    const each = apply(false);
    expect(set.text).toBe(each.text);
    expect(set.text).not.toBe(start);
    expect(set.parts).toBe(each.parts);
    // three calls: three steps; the other way: eight (3 + 3 + 2 calls, each one step)
    expect(set.past).toBe(3);
    expect(each.past).toBe(8);
  });

  it('is ONE step of undo for the whole set – going back brings every part back as it was', () => {
    const before = shape();
    const was = steps();
    cam().setItems([plate, hole, text], { kind: 'pocket' });
    expect(items().map((i) => i.kind)).toEqual(['pocket', 'pocket', 'pocket']);
    expect(steps()).toBe(was + 1);
    cam().undo();
    expect(shape()).toBe(before);
    cam().redo();
    expect(items().map((i) => i.kind)).toEqual(['pocket', 'pocket', 'pocket']);
  });

  it('does what setItem does to a part that changes its kind: its place in the order, a cutter that cannot do it, entry and peck', () => {
    cam().setItem(plate, { kind: 'pocket' });
    cam().setPath(plate, { entry: 'helix' });
    cam().setItem(hole, { kind: 'drill' });
    cam().setPath(hole, { peck: 1 });
    cam().setItems([plate, hole], { kind: 'outside' });
    expect(item(plate).entry).toBeUndefined();
    expect(item(hole).peck).toBeUndefined();
    expect(items().every((i) => i.kind !== 'none')).toBe(true);
  });

  it('skips a registration hole: it has no kind and no depth of its own', () => {
    cam().setTwoSided({ thickness: 10 });
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    const before = holes.map((h) => JSON.stringify(h));
    cam().setItems([plate, ...holes.map((h) => h.id)], { kind: 'inside', depth: 4 });
    expect(item(plate)).toMatchObject({ kind: 'inside', depth: 4 });
    expect(
      items()
        .filter((i) => i.registration !== undefined)
        .map((h) => JSON.stringify(h)),
    ).toEqual(before);
    // only holes: nothing at all – no step, no program made anew
    const was = steps();
    const lines = program();
    cam().setItems(
      holes.map((h) => h.id),
      { kind: 'outside' },
    );
    expect(steps()).toBe(was);
    expect(program()).toBe(lines);
  });

  it('writes no depth into a part that is not cut – "Nicht fräsen" has none – and leaves the one it kept', () => {
    cam().setItem(hole, { kind: 'none', depth: 5 });
    cam().setItems([plate, hole], { depth: 8 });
    expect(item(plate).depth).toBe(8);
    expect(item(hole).depth).toBe(5);
    // a reset is no number written: the part that is not cut keeps its own as well
    cam().setItems([plate, hole], { depth: undefined });
    expect(item(plate).depth).toBeUndefined();
    expect(item(hole).depth).toBe(5);
    // …and changed to a kind that is cut in the same call it takes the depth
    cam().setItems([hole], { kind: 'inside', depth: 2 });
    expect(item(hole)).toMatchObject({ kind: 'inside', depth: 2 });
  });

  it('refuses one depth for an engraving beside cuts – one number would mean two things – but lets the reset through', () => {
    // plate: outside, hole: drill, text: on
    const was = steps();
    const lines = program();
    cam().setItems([plate, text], { depth: 3 });
    expect(items().map((i) => i.depth)).toEqual([undefined, undefined, undefined]);
    expect(steps()).toBe(was);
    expect(program()).toBe(lines);
    // cuts and drills share the depth of the drawing: one number is one thing
    cam().setItems([plate, hole], { depth: 3 });
    expect(items().map((i) => i.depth)).toEqual([3, 3, undefined]);
    // an engraving alone is fine
    cam().setItems([text], { depth: 0.4 });
    expect(item(text).depth).toBe(0.4);
    // the reset takes own values away from the mixed set
    cam().setItems([plate, text], { depth: undefined });
    expect(items().map((i) => i.depth)).toEqual([undefined, 3, undefined]);
    // a kind that makes them one thing allows it
    cam().setItems([plate, text], { kind: 'on', depth: 0.7 });
    expect(items().map((i) => i.depth)).toEqual([0.7, 3, 0.7]);
  });

  it('makes nothing of a change that changes nothing: no step, the very same parts', () => {
    const was = steps();
    const same = items();
    cam().setItems([plate], { kind: 'outside' });
    cam().setItems([plate, hole], { depth: undefined });
    cam().setItems([], { kind: 'pocket' });
    cam().setItems([plate], {});
    cam().setItems([9999], { kind: 'pocket' });
    expect(steps()).toBe(was);
    expect(items()).toBe(same);
  });

  it('is the step and the field of setItem for one part: a depth typed and then reset is one step, with several the same', () => {
    const was = steps();
    cam().setItems([plate], { depth: 4 });
    cam().setItems([plate], { depth: 45 });
    cam().setItems([plate], { depth: undefined });
    expect(steps()).toBe(was + 1);
    // setItem on the same part joins that step, as before
    cam().setItem(plate, { depth: 7 });
    expect(steps()).toBe(was + 1);
    // several parts: the digits of one number are one step – also where the first digit changes only some of them
    cam().setItems([plate, hole], { depth: undefined });
    cam().setItems([plate], { depth: 4 });
    const typing = steps();
    cam().setItems([plate, hole], { depth: 4 });
    cam().setItems([plate, hole], { depth: 45 });
    expect(steps()).toBe(typing + 1);
    cam().undo();
    expect(items().map((i) => i.depth)).toEqual([4, undefined, undefined]);
  });
});

/** The deepest Z the program goes to (the program is mm, Z down is negative) */
const lowestZ = () =>
  Math.min(...[...program().matchAll(/Z(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1])));
/** What the project file of the drawing says about the part's depth, read back as the app reads a file */
const reopened = () => {
  const text = cam().saveProject()!;
  cam().close();
  useJob.getState().unload();
  return { result: cam().openProject(text), text };
};

describe('the depth of a part stays in the range a project file can hold', () => {
  it('is the range of the file reader and of the colours: 0.01 … MAX_DEPTH, one constant', () => {
    expect(COLOR_LIMITS.depth).toEqual({ min: 0.01, max: MAX_DEPTH });
    // …and the reader takes both ends and nothing beyond them
    for (const [depth, ok] of [
      [COLOR_LIMITS.depth.min, true],
      [MAX_DEPTH, true],
      [COLOR_LIMITS.depth.min / 2, false],
      [MAX_DEPTH + 0.01, false],
    ] as const) {
      cam().setItem(plate, { depth: 3 });
      const file = JSON.parse(cam().saveProject()!);
      file.items[0].depth = depth;
      cam().close();
      useJob.getState().unload();
      const result = cam().openProject(JSON.stringify(file));
      expect('error' in result, String(depth)).toBe(!ok);
      drawing();
    }
  });

  it('takes a depth above the largest as the largest – for a set, a part and with a program made from it – and the file comes back', () => {
    const was = steps();
    cam().setItems([plate], { depth: 9999 });
    expect(item(plate).depth).toBe(500);
    expect(steps()).toBe(was + 1);
    // hand-checked: the plate is cut 500 mm deep (the engraving and the drill hole lie above that)
    expect(lowestZ()).toBe(-500);
    const lines = program();
    const own = items().map((i) => i.depth);
    // the file the app wrote is one the app opens again – the same parts, the same program
    const { result } = reopened();
    expect(result).not.toHaveProperty('error');
    expect(items().map((i) => i.depth)).toEqual(own);
    expect(program()).toBe(lines);
    // a part: the same, and the field of undo is the one of the set (one step for the typing of 600 and 9999)
    drawing();
    const before = steps();
    cam().setItem(plate, { depth: 600 });
    cam().setItem(plate, { depth: 9999 });
    expect(item(plate).depth).toBe(500);
    expect(steps()).toBe(before + 1);
    expect(lowestZ()).toBe(-500);
    expect(reopened().result).not.toHaveProperty('error');
    expect(items()[0]!.depth).toBe(500);
  });

  it('holds every part of a set that is typed over: all of them are cut 500 deep, and it is one step of undo', () => {
    cam().setItems([plate, hole], { depth: 1e6 });
    expect(items().map((i) => i.depth)).toEqual([500, 500, undefined]);
    expect(lowestZ()).toBe(-500);
    cam().undo();
    expect(items().map((i) => i.depth)).toEqual([undefined, undefined, undefined]);
  });

  it('makes nothing of a depth beyond the range that is stored as it is already: no step, no program made anew, the very same parts', () => {
    cam().setItems([plate], { depth: 500 });
    // another field, so what follows cannot be hidden by the step of the depth being typed
    cam().setItems([hole], { kind: 'inside' });
    const was = steps();
    const same = items();
    const lines = program();
    cam().setItems([plate], { depth: 9999 });
    expect(steps()).toBe(was);
    expect(items()).toBe(same);
    expect(program()).toBe(lines);
    // a set of which only one part changes: the plate stays as it was, the hole is cut 500 deep, one step
    cam().setItems([plate, hole], { depth: 9999 });
    expect(steps()).toBe(was + 1);
    expect(item(plate)).toStrictEqual(same.find((i) => i.id === plate));
    expect(item(hole).depth).toBe(500);
  });

  it('holds a depth below the smallest to the smallest – the field never sends one, the file would refuse it', () => {
    for (const low of [0.001, 0, -4]) {
      cam().setItems([plate], { depth: low });
      expect(item(plate).depth, String(low)).toBe(0.01);
      cam().setItem(hole, { depth: low });
      expect(item(hole).depth, String(low)).toBe(0.01);
      expect(reopened().result, String(low)).not.toHaveProperty('error');
      drawing();
    }
    // the two ends themselves are kept as typed
    cam().setItems([plate], { depth: 0.01 });
    cam().setItems([hole], { depth: 500 });
    expect(items().map((i) => i.depth)).toEqual([0.01, 500, undefined]);
  });

  it('leaves a depth in range alone – the same value, the program of before – and takes what is no number as the reset', () => {
    const start = program();
    cam().setItems([plate], { depth: 4 });
    cam().setItem(hole, { depth: 2.5 });
    expect(items().map((i) => i.depth)).toEqual([4, 2.5, undefined]);
    // a change without a depth is not touched
    cam().setItem(plate, { kind: 'pocket' });
    expect(item(plate)).toMatchObject({ kind: 'pocket', depth: 4 });
    // not a number: the own depth goes (the drawing's again), never a NaN into the program
    for (const none of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      cam().setItems([plate, hole], { depth: 4 });
      cam().setItems([plate, hole], { depth: none });
      expect(
        items().map((i) => i.depth),
        String(none),
      ).toEqual([undefined, undefined, undefined]);
      cam().setItem(plate, { depth: 4 });
      cam().setItem(plate, { depth: none });
      expect(item(plate).depth, String(none)).toBeUndefined();
    }
    cam().setItem(plate, { kind: 'outside' });
    expect(program()).toBe(start);
  });

  it('still resets an own depth that was held – the reset is no number', () => {
    const start = program();
    cam().setItems([plate], { depth: 9999 });
    expect(item(plate).depth).toBe(500);
    cam().setItems([plate], { depth: undefined });
    expect(item(plate).depth).toBeUndefined();
    expect(program()).toBe(start);
    cam().setItem(plate, { depth: 9999 });
    cam().setItem(plate, { depth: undefined });
    expect(item(plate).depth).toBeUndefined();
    expect(program()).toBe(start);
  });
});

describe('setItems with a cutter – what the cutter select of the top bar writes', () => {
  it('writes the cutter to every part it is given, in one step of undo – the same parts a row’s field would set one by one', () => {
    const before = steps();
    cam().setItems([plate, text], { toolId: 'f2' });
    expect([item(plate).toolId, item(hole).toolId, item(text).toolId]).toEqual([
      'f2',
      undefined,
      'f2',
    ]);
    expect(steps()).toBe(before + 1);
    // (the same as setItem on each, one after the other)
    const together = shape();
    drawing();
    cam().setItem(plate, { toolId: 'f2' });
    cam().setItem(text, { toolId: 'f2' });
    expect(shape()).toBe(together);
    cam().undo();
    cam().undo();
    expect(items().map((i) => i.toolId)).toEqual([undefined, undefined, undefined]);
  });

  it('takes the key away for "like the drawing" – no `toolId: undefined` stays in the part', () => {
    cam().setItems([plate, hole], { toolId: 'f2' });
    cam().setItems([plate, hole], { toolId: undefined });
    expect(items().every((i) => !('toolId' in i))).toBe(true);
  });

  it('remembers nothing and makes no program where nothing would change – the same choice twice, "like the drawing" with none', () => {
    cam().setItems([plate], { toolId: 'f2' });
    const after = steps();
    const text0 = program();
    cam().setItems([plate], { toolId: 'f2' });
    expect(steps()).toBe(after);
    expect(program()).toBe(text0);
    cam().setItems([hole, text], { toolId: undefined });
    expect(steps()).toBe(after);
  });

  it('leaves a registration hole alone, and does not drop a cutter that cannot make the cut (the select keeps it closed)', () => {
    cam().setTwoSided({ thickness: 10 });
    const holes = items().filter((i) => i.registration !== undefined);
    cam().setItems(
      holes.map((i) => i.id),
      { toolId: 'f2' },
    );
    expect(items().filter((i) => i.registration !== undefined && 'toolId' in i)).toEqual([]);
  });

  it('is written to the parts that are given, cut or not: the bar gives it the parts that are cut only', () => {
    cam().setItem(hole, { kind: 'none' });
    cam().setItems([hole], { toolId: 'f2' });
    expect(item(hole).toolId).toBe('f2');
  });
});
