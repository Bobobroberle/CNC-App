import {
  arrayPlan,
  arraySource,
  ghostParts,
  ghostShape,
  ghostVertices,
  type ArrayRequest,
} from '../lib/camCopies';
import { isSelected, itemsBounds, type CamItem, type Selection } from '../lib/camItems';
import type { Ghosts } from './draw';
import { outlineOf } from './shapes';

/** The same objects in the same order */
function same<T>(a: readonly T[] | null, b: readonly T[]): boolean {
  if (a === null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Makes the ghosts of a raster from the drawing, the selection and what is typed – the plan is `arrayPlan`, the one
 * the button applies (`store/cam.ts` `array`) – and keeps what does not change with a keystroke: the outline of the parts
 * (one path, made once for as long as they are the same objects) and the whole result for as long as the plan is the
 * same, so a keystroke that changes nothing paints nothing. Never touches the program and never asks the store to
 * change: it only reads.
 */
export class GhostMaker {
  private parts: readonly CamItem[] | null = null;
  private path: Path2D | null = null;
  private vertices = 0;
  private box: Ghosts['box'] | null = null;
  private key = '';
  private ghosts: Ghosts | null = null;
  /** What the last result is, in words for the tests (`data-drawing-preview`); empty where there are no ghosts */
  summary = '';

  /** The ghosts for this state, or null where there are none to draw – the very same object while nothing changed */
  make(items: readonly CamItem[], selected: Selection, request: ArrayRequest): Ghosts | null {
    const chosen = items.filter((i) => isSelected(i, selected));
    const source = arraySource(items, chosen);
    const parts = ghostParts(chosen);
    // Nothing selected, nothing that is copied, or nothing of it in sight: nothing to draw
    const box = source && parts.length > 0 ? itemsBounds(parts) : null;
    const plan = source ? arrayPlan(request, source) : null;
    if (!source || !box || plan?.kind !== 'ready') return this.none();
    if (!same(this.parts, parts)) {
      this.parts = parts;
      this.path = null;
      this.vertices = ghostVertices(parts);
      this.box = { minU: box.minX, maxU: box.maxX, minV: box.minY, maxV: box.maxY };
    }
    const shape = ghostShape(this.vertices, plan.offsets.length);
    const key = [plan.columns, plan.rows, plan.pitchX, plan.pitchY, shape].join('|');
    if (this.ghosts && key === this.key && this.ghosts.box === this.box) return this.ghosts;
    // The outline is built only for the shape that draws it (a drawing of boxes needs none)
    if (shape === 'outline') this.path ??= outlineOf(parts);
    this.key = key;
    // The box of the whole raster: the original and every copy (the offsets start at the original, which has none)
    let dx0 = 0;
    let dx1 = 0;
    let dy0 = 0;
    let dy1 = 0;
    for (const o of plan.offsets) {
      dx0 = Math.min(dx0, o.x);
      dx1 = Math.max(dx1, o.x);
      dy0 = Math.min(dy0, o.y);
      dy1 = Math.max(dy1, o.y);
    }
    this.ghosts = {
      outline: shape === 'outline' ? this.path : null,
      box: this.box!,
      offsets: plan.offsets,
      extent: {
        minU: this.box!.minU + dx0,
        maxU: this.box!.maxU + dx1,
        minV: this.box!.minV + dy0,
        maxV: this.box!.maxV + dy1,
      },
    };
    const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
    this.summary = JSON.stringify({
      columns: plan.columns,
      rows: plan.rows,
      count: plan.count,
      pitch: [r4(plan.pitchX), r4(plan.pitchY)],
      shape,
      // (the shift of the first and of the last copy; every one where there are not many)
      first: plan.offsets[0],
      last: plan.offsets.at(-1),
      ...(plan.offsets.length <= 100
        ? { offsets: plan.offsets.map((o) => [r4(o.x), r4(o.y)]) }
        : {}),
    });
    return this.ghosts;
  }

  private none(): null {
    this.ghosts = null;
    this.key = '';
    this.summary = '';
    return null;
  }
}
