import {
  IDENTITY,
  bounds,
  circle,
  distanceToPath,
  pointInPolygon,
  rectangle,
  signedArea,
  slot,
  translation,
  type Contour,
  type Point,
} from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { itemAt, itemsBounds, place, type CamItem } from '../src/lib/camItems';

const make = (
  id: number,
  source: Contour[],
  extra: Partial<CamItem> = {},
  placement = IDENTITY,
): CamItem => ({
  id,
  group: id,
  source,
  placement,
  contours: place(source, placement),
  kind: 'outside',
  tabs: false,
  relief: null,
  side: 'front',
  ...extra,
});

/** `itemAt` as it was before the boxes: every contour measured, every closed contour's area worked out, on every call */
function reference(all: readonly CamItem[], p: Point, tolerance: number, inside = true) {
  const items = all.some((i) => i.hidden) ? all.filter((i) => !i.hidden) : all;
  let best: CamItem | null = null;
  let bestDistance = tolerance;
  for (const item of items) {
    for (const c of item.contours) {
      const d = distanceToPath(p, c.points, c.closed);
      if (d <= bestDistance) {
        best = item;
        bestDistance = d;
      }
    }
  }
  if (best) return best;
  for (const item of items) {
    const b = item.text === undefined ? null : itemsBounds([item]);
    if (
      b &&
      p.x >= b.minX - tolerance / 2 &&
      p.x <= b.maxX + tolerance / 2 &&
      p.y >= b.minY - tolerance / 2 &&
      p.y <= b.maxY + tolerance / 2
    ) {
      return item;
    }
  }
  if (!inside) return null;
  let bestArea = Infinity;
  for (const item of items) {
    for (const c of item.contours) {
      const area = Math.abs(signedArea(c.points));
      if (c.closed && area < bestArea && pointInPolygon(p, c.points)) {
        best = item;
        bestArea = area;
      }
    }
  }
  return best;
}

/** A small deterministic generator: the same drawing on every machine */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const open = (...points: [number, number][]): Contour => ({
  points: points.map(([x, y]) => ({ x, y })),
  closed: false,
});

function drawing(rand: () => number): CamItem[] {
  const items: CamItem[] = [];
  const at = () => translation(Math.round(rand() * 200), Math.round(rand() * 120));
  for (let id = 1; id <= 40; id++) {
    const kind = Math.floor(rand() * 8);
    const placement = at();
    if (kind === 0)
      items.push(make(id, [rectangle(0, 0, 10 + rand() * 30, 5 + rand() * 20)], {}, placement));
    else if (kind === 1) items.push(make(id, [circle(0, 0, 4 + rand() * 12)], {}, placement));
    else if (kind === 2) items.push(make(id, [slot(0, 0, 20 + rand() * 20, 6)], {}, placement));
    // a plate with a hole in it (the smaller closed shape is what a tap inside the hole means)
    else if (kind === 3)
      items.push(make(id, [rectangle(0, 0, 40, 30), circle(20, 15, 8)], {}, placement));
    // an open line, a contour with no point, a text (found by its box)
    else if (kind === 4)
      items.push(make(id, [open([0, 0], [15, 5], [30, -5])], { kind: 'on' }, placement));
    else if (kind === 5)
      items.push(make(id, [{ points: [], closed: true }, rectangle(0, 0, 8, 8)], {}, placement));
    else if (kind === 6)
      items.push(
        make(id, [rectangle(0, 0, 25, 6), rectangle(30, 0, 5, 6)], { text: 'Hi' }, placement),
      );
    else items.push(make(id, [rectangle(0, 0, 12, 12)], { hidden: true }, placement));
  }
  // two parts exactly on top of each other: the later one wins a tie, as ever
  items.push(make(41, [rectangle(100, 100, 20, 20)]));
  items.push(make(42, [rectangle(100, 100, 20, 20)]));
  return items;
}

describe('itemAt, with the boxes of the contours kept', () => {
  it('finds what it always found: the nearest line, a text by its box, the smallest shape that holds the point', () => {
    let tested = 0;
    for (const seed of [1, 2, 3]) {
      const rand = random(seed);
      const items = drawing(rand);
      for (let k = 0; k < 600; k++) {
        const p = { x: -10 + rand() * 260, y: -10 + rand() * 170 };
        const tolerance = [0, 0.5, 3, 12, 24][k % 5]!;
        for (const inside of [true, false]) {
          expect(itemAt(items, p, tolerance, inside)?.id).toBe(
            reference(items, p, tolerance, inside)?.id,
          );
          tested++;
        }
      }
      // the points on the lines and the corners themselves – the edge of the reach
      for (const item of items.slice(0, 20)) {
        for (const c of item.contours) {
          for (const q of c.points.slice(0, 6)) {
            for (const tolerance of [0, 1e-9, 2]) {
              expect(itemAt(items, q, tolerance)?.id).toBe(reference(items, q, tolerance)?.id);
              expect(itemAt(items, { x: q.x + 2, y: q.y }, tolerance, false)?.id).toBe(
                reference(items, { x: q.x + 2, y: q.y }, tolerance, false)?.id,
              );
            }
          }
        }
      }
    }
    expect(tested).toBe(3600);
  });

  it('keeps the ties: of two parts on one line the later one, of two the same size the point is inside of the first', () => {
    const items = drawing(random(5));
    expect(itemAt(items, { x: 100, y: 110 }, 1)?.id).toBe(42);
    // inside both, by the smaller area: of two the same size the first (the comparison is strict)
    expect(itemAt(items, { x: 110, y: 110 }, 1)?.id).toBe(41);
    expect(reference(items, { x: 110, y: 110 }, 1)?.id).toBe(41);
  });

  it('knows nothing of a contour with no point, and nothing of a hidden part', () => {
    const items = [
      make(1, [{ points: [], closed: true }]),
      make(2, [rectangle(0, 0, 10, 10)], { hidden: true }),
    ];
    expect(itemAt(items, { x: 5, y: 5 }, 24)).toBeNull();
    expect(itemAt(items, { x: 0, y: 0 }, 24, false)).toBeNull();
  });

  it('is told of a part that moved: its contours are new ones, and so are their boxes', () => {
    const one = make(1, [rectangle(0, 0, 10, 10)]);
    expect(itemAt([one], { x: 0, y: 5 }, 1)?.id).toBe(1);
    const moved = {
      ...one,
      placement: translation(100, 0),
      contours: place(one.source, translation(100, 0)),
    };
    expect(itemAt([moved], { x: 0, y: 5 }, 1)).toBeNull();
    expect(itemAt([moved], { x: 100, y: 5 }, 1)?.id).toBe(1);
    expect(bounds(moved.contours[0]!.points).minX).toBe(100);
  });
});
