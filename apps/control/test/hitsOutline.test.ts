import { IDENTITY, circle, rectangle, type Contour } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { place, type CamItem } from '../src/lib/camItems';
import { hitsOutline } from '../src/render/hits';

/** A path that writes down how it was made: points added one by one, or whole paths added to it */
class FakePath {
  static made = 0;
  readonly log: string[] = [];
  readonly id = ++FakePath.made;
  moveTo(x: number, y: number) {
    this.log.push(`M${x},${y}`);
  }
  lineTo(x: number, y: number) {
    this.log.push(`L${x},${y}`);
  }
  arc() {
    this.log.push('arc');
  }
  closePath() {
    this.log.push('Z');
  }
  addPath(other: FakePath) {
    this.log.push(`add#${other.id}`);
  }
}

const make = (id: number, source: Contour[]): CamItem => ({
  id,
  group: id,
  source,
  placement: IDENTITY,
  contours: place(source, IDENTITY),
  kind: 'outside',
  tabs: false,
  relief: null,
  side: 'front',
});

describe('the outline of the parts a frame would take', () => {
  const saved = (globalThis as { Path2D?: unknown }).Path2D;
  beforeEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
    FakePath.made = 0;
  });
  afterEach(() => {
    (globalThis as { Path2D?: unknown }).Path2D = saved;
  });

  /** The numbers of the paths a whole path has added: which outline of which part it took */
  const added = (path: unknown) =>
    (path as FakePath).log.map((entry) => Number(entry.replace('add#', '')));

  it('is put together from the outline each part has made once – not drawn point by point again', () => {
    const a = make(1, [rectangle(0, 0, 10, 10)]);
    const b = make(2, [circle(30, 5, 4)]);
    const first = added(hitsOutline([a, b]));
    // the whole and the two outlines of the parts: three paths, the whole only adds the others
    expect(first).toHaveLength(2);
    expect(new Set(first).size).toBe(2);
    expect(FakePath.made).toBe(3);
    // the same parts again – a frame that moved a little: the outlines of the parts are not made again, only a new whole
    expect(added(hitsOutline([a, b]))).toEqual(first);
    expect(FakePath.made).toBe(4);
    // a part that is moved has new contours, so its outline is made anew – the other keeps its own
    const moved = { ...a, contours: place(a.source, { ...IDENTITY, e: 5 }) };
    const third = added(hitsOutline([moved, b]));
    expect(third[1]).toBe(first[1]);
    expect(third[0]).not.toBe(first[0]);
    expect(FakePath.made).toBe(6);
  });

  it('is empty for nothing, and keeps the order of the parts it is given', () => {
    expect((hitsOutline([]) as unknown as FakePath).log).toEqual([]);
    const a = make(1, [rectangle(0, 0, 10, 10)]);
    const b = make(2, [rectangle(20, 0, 10, 10)]);
    const forward = added(hitsOutline([a, b]));
    expect(added(hitsOutline([b, a]))).toEqual([...forward].reverse());
  });
});
