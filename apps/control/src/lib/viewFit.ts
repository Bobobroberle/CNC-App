import type { Viewport } from '../render/draw';
import type { Extent } from '../render/paths';

/** A rectangle in the picture's own pixels (CSS px from its top left corner) */
export interface Clear {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Whether the job lies in the view at a size one can work with: the extent is inside the picture and fills at least a third
 * of its width or height – and none of it lies under `clear`, the box of the legend over the picture's corner (null where the
 * legend is not laid out). A part that has grown into that box is not in view: it lies under frosted glass, its handles and
 * its rotate dot under the words. The fit keeps that room free (`fitViewport`'s `top`, `lib/legend.ts` `legendRoomFor`), so a
 * view that was fitted never lies under it – only a view that stayed while the drawing grew into the room does, and that is
 * what this asks about: `TableView` keeps the view across an edit only while this holds, and fits anew when it does not.
 */
export function inView(vp: Viewport, e: Extent | null, clear: Clear | null = null): boolean {
  if (!e) return false;
  const left = vp.originX + e.minU * vp.scale;
  const right = vp.originX + e.maxU * vp.scale;
  const top = vp.originY - e.maxV * vp.scale;
  const bottom = vp.originY - e.minV * vp.scale;
  const inside = left >= 0 && right <= vp.width && top >= 0 && bottom <= vp.height;
  if (!inside) return false;
  // (touching the box's edge is clear of it: the fit puts the extent's top on the room, a few px below the box)
  const under =
    clear !== null &&
    left < clear.right &&
    right > clear.left &&
    top < clear.bottom &&
    bottom > clear.top;
  return !under && (right - left >= vp.width / 3 || bottom - top >= vp.height / 3);
}
