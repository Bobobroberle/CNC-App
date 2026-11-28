import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    // three calls: three steps; the other way: nine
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
