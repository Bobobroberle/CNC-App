import type { CamItem } from '../lib/camItems';
import { outlineOf } from './shapes';

/**
 * The outline of one part, made once per list of contours (a part that is moved, turned or changed has a new list, so its
 * outline is made anew; one that stays has the same, however often a frame is drawn across it).
 */
const outlines = new WeakMap<object, Path2D>();

function outlineOfPart(item: CamItem): Path2D {
  let path = outlines.get(item.contours);
  if (!path) {
    path = outlineOf([item]);
    outlines.set(item.contours, path);
  }
  return path;
}

/**
 * The outline of the parts a frame would take, as one path: put together from the outlines each part has made once
 * (`addPath` copies them natively), not drawn point by point – the set changes with nearly every step of a frame that is
 * drawn across a few hundred parts, and that was most of what the hits cost.
 */
export function hitsOutline(items: readonly CamItem[]): Path2D {
  const path = new Path2D();
  for (const item of items) path.addPath(outlineOfPart(item));
  return path;
}
