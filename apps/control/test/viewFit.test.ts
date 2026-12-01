import { describe, expect, it } from 'vitest';
import type { Viewport } from '../src/render/draw';
import type { Extent } from '../src/render/paths';
import { inView, type Clear } from '../src/lib/viewFit';

/** A picture of 716 × 504 px at 2 px/mm, the work origin at its lower left corner 100 px in and 400 px down */
const vp: Viewport = { width: 716, height: 504, dpr: 1, scale: 2, originX: 100, originY: 400 };

/** The extent from (u0, v0) to (u1, v1) mm; on the screen x = 100 + 2u, y = 400 − 2v */
const box = (minU: number, minV: number, maxU: number, maxV: number): Extent => ({
  minU,
  minV,
  maxU,
  maxV,
});

/** The legend: two rows over the picture's corner, 8 px in and 61 px down (the box of a gear's drawing at the width of a tablet) */
const legend: Clear = { left: 8, top: 8, right: 644, bottom: 61 };

describe('the job lies in the view', () => {
  it('is in view where it is inside the picture and fills a third of its width or height', () => {
    expect(inView(vp, box(0, 0, 100, 100))).toBe(true); // x 100…300, y 200…400
    // a third of the height only: 168 px of 504
    expect(inView(vp, box(0, 0, 10, 84))).toBe(true);
    // neither a third of the width nor of the height: 40 × 40 px
    expect(inView(vp, box(0, 0, 20, 20))).toBe(false);
  });

  it('is not in view where any edge of it leaves the picture, and never with no extent', () => {
    expect(inView(vp, null)).toBe(false);
    expect(inView(vp, box(-60, 0, 100, 100))).toBe(false); // left of the picture
    expect(inView(vp, box(0, 0, 400, 100))).toBe(false); // right of it
    expect(inView(vp, box(0, 0, 100, 210))).toBe(false); // above it (y −20)
    expect(inView(vp, box(0, -60, 100, 100))).toBe(false); // below it
    // the edge itself is inside
    expect(inView(vp, box(-50, -52, 308, 200))).toBe(true);
  });

  it('is the old answer wherever no box is given or none is laid out', () => {
    for (const e of [box(0, 0, 100, 100), box(0, 0, 100, 210), box(0, 0, 20, 20)]) {
      expect(inView(vp, e, null)).toBe(inView(vp, e));
    }
  });
});

describe('the job and the legend’s box', () => {
  it('is not in view where a part of it lies under the box – a part that grew up into the room the fit keeps', () => {
    // top at y 50 (v 175), x 140…200: under the second row
    expect(inView(vp, box(20, 0, 50, 175), legend)).toBe(false);
    // top at y 10: under the first
    expect(inView(vp, box(20, 0, 50, 195), legend)).toBe(false);
    // the same extent is in view where no box is given – the answer of before the legend named lines
    expect(inView(vp, box(20, 0, 50, 175))).toBe(true);
  });

  it('is in view where it lies below the box, or clear of it at the side', () => {
    // top at y 70 (v 165): below the box's bottom (61)
    expect(inView(vp, box(20, 0, 50, 165), legend)).toBe(true);
    // right of the box (x 644…): the extent at x 650…700 reaches up to y 10 and is clear of it
    expect(inView(vp, box(275, 0, 300, 195), legend)).toBe(true);
  });

  it('counts an edge that touches the box as clear – the fit puts the extent’s top a few px below it', () => {
    // top exactly on the box's bottom (y 61 ↔ v 169.5)
    expect(inView(vp, box(20, 0, 50, 169.5), legend)).toBe(true);
    // right edge exactly on the box's left edge (x 8 ↔ u −46), at a height under it
    expect(inView(vp, box(-50, 100, -46, 195), { ...legend, left: 54 })).toBe(true);
  });

  it('keeps the other conditions: inside the picture, a third of it – the box does not make a small job big', () => {
    expect(inView(vp, box(0, 0, 20, 20), legend)).toBe(false);
    expect(inView(vp, box(-60, 0, 100, 100), legend)).toBe(false);
  });

  it('asks the whole extent, not its middle: a wide job whose top edge crosses the box’s span is under it', () => {
    // 300 mm wide, top at y 40: it spans the box
    expect(inView(vp, box(-40, 0, 260, 180), legend)).toBe(false);
  });

  it('is the box at any size and place: a taller box (three rows) takes more of the picture', () => {
    const three: Clear = { ...legend, bottom: 84 };
    // top at y 70 (v 165): below two rows, under the third
    expect(inView(vp, box(20, 0, 50, 165), legend)).toBe(true);
    expect(inView(vp, box(20, 0, 50, 165), three)).toBe(false);
  });
});
