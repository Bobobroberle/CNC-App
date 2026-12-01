import { IDENTITY, rectangle, rotation, translation, type Contour } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { sameRow } from '../src/components/CamCard';
import { compose } from '@lowrider/cam';
import { place, type CamItem } from '../src/lib/camItems';

const make = (
  extra: Partial<CamItem> = {},
  source: Contour[] = [rectangle(0, 0, 40, 20)],
): CamItem => ({
  id: 1,
  group: 1,
  source,
  placement: IDENTITY,
  contours: place(source, IDENTITY),
  kind: 'outside',
  tabs: true,
  relief: null,
  side: 'front',
  sketch: { type: 'rect', w: 40, h: 20, r: 0 },
  ...extra,
});
const moved = (item: CamItem, by = translation(30, 10)): CamItem => {
  const placement = compose(by, item.placement);
  return { ...item, placement, contours: place(item.source, placement) };
};
const row = (item: CamItem, n = 1) => ({ item, n });

describe('when a row of the list is drawn again', () => {
  it('is not, for a part that is only moved, turned or mirrored, if the row names it by its sketch or its words', () => {
    const plate = make();
    expect(sameRow(row(plate), row(plate))).toBe(true);
    expect(sameRow(row(plate), row(moved(plate)))).toBe(true);
    expect(sameRow(row(plate), row(moved(plate, rotation(0.7))))).toBe(true);
    const text = make({ text: 'Hi', sketch: undefined });
    expect(sameRow(row(text), row(moved(text)))).toBe(true);
  });

  it('is, for any other change of what the part is or how it is cut', () => {
    const plate = make();
    const changes: Partial<CamItem>[] = [
      { kind: 'inside' },
      { depth: 4 },
      { hidden: true },
      { tabs: false },
      { side: 'back' },
      { toolId: 't2' },
      { climb: true },
      { color: 'a' },
      { seq: 3 },
      { group: 2 },
      { id: 2 },
      { relief: 'dogbone' },
      { sketch: { type: 'rect', w: 50, h: 20, r: 0 } },
      { tabSpec: { mode: 'manual', at: [] } },
      { entry: 'helix' },
      { registration: 1 },
    ];
    for (const change of changes) {
      expect(sameRow(row(plate), row({ ...plate, ...change })), JSON.stringify(change)).toBe(false);
    }
    // a key that is gone, and a key that came
    const { depth: _depth, ...without } = make({ depth: 4 });
    expect(sameRow(row(make({ depth: 4 })), row(without as CamItem))).toBe(false);
    expect(sameRow(row(without as CamItem), row(make({ depth: 4 })))).toBe(false);
    // the number in the list, and another source or number of contours
    expect(sameRow(row(plate, 1), row(plate, 2))).toBe(false);
    expect(sameRow(row(plate), row({ ...plate, source: [rectangle(0, 0, 40, 20)] }))).toBe(false);
    const two = make({}, [rectangle(0, 0, 40, 20), rectangle(5, 5, 10, 10)]);
    expect(sameRow(row(plate), row({ ...two, sketch: plate.sketch, source: plate.source }))).toBe(
      false,
    );
  });

  it('is, for a part that is named by its contours, for every change – its size is in them', () => {
    const file = make({ sketch: undefined });
    expect(sameRow(row(file), row(file))).toBe(true);
    expect(sameRow(row(file), row(moved(file)))).toBe(false);
    expect(sameRow(row(file), row(moved(file, { ...IDENTITY, a: 2, d: 2 })))).toBe(false);
  });
});
