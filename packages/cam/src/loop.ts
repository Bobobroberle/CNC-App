import { distance, type Point } from './geometry';

/** Rotates a closed loop so it starts at the vertex nearest to `from`. */
export function startNear(loop: Point[], from: Point): Point[] {
  let best = 0;
  loop.forEach((p, i) => {
    if (distance(p, from) < distance(loop[best]!, from)) best = i;
  });
  return [...loop.slice(best), ...loop.slice(0, best)];
}

/**
 * A closed loop by its length: the way along it to each vertex, the segment and the point at a way,
 * the place nearest to a point. A point drawn twice makes a segment of no length: every search steps over it.
 */
export function measure(loop: readonly Point[]) {
  const n = loop.length;
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1]! + distance(loop[i - 1]!, loop[i % n]!));
  /** The segment (from vertex i to the next) a way along the loop lies on */
  const segmentAt = (sm: number): number => {
    let i = 0;
    while (i < n - 1 && cum[i + 1]! <= sm) i++;
    return i;
  };
  const pointAt = (sm: number): Point => {
    const i = segmentAt(sm);
    const a = loop[i]!;
    const b = loop[(i + 1) % n]!;
    // Never a zero-length segment: the search above steps over them.
    const t = (sm - cum[i]!) / (cum[i + 1]! - cum[i]!);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  const closest = (p: Point): { s: number; point: Point; distance: number } => {
    let best = { s: 0, point: loop[0]!, distance: Infinity };
    for (let i = 0; i < n; i++) {
      const a = loop[i]!;
      const b = loop[(i + 1) % n]!;
      const length = cum[i + 1]! - cum[i]!;
      if (length === 0) continue;
      const along = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length;
      const t = Math.max(0, Math.min(length, along));
      const q = { x: a.x + ((b.x - a.x) * t) / length, y: a.y + ((b.y - a.y) * t) / length };
      const d = distance(p, q);
      if (d < best.distance) best = { s: cum[i]! + t, point: q, distance: d };
    }
    return best;
  };
  const nearest = (p: Point): number => closest(p).s;
  return { cum, length: cum[n]!, segmentAt, pointAt, closest, nearest };
}
