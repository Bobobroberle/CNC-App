import { describe, expect, it } from 'vitest';
import { scrollAbovePad, type Sides } from '../src/lib/numpad';

const box = (left: number, top: number, width: number, height: number): Sides => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

/**
 * The numbers are the ones measured at 1138 × 712 with a field of the properties window under the pad: the pad 838–1125 across and
 * 357–700 down, the window's body 641–1057 across and 258–639 down, the field "Winkel" 920–1043 across and 494–538 down.
 */
const PAD = box(838, 357, 287, 343);
const BODY = box(641, 258, 416, 381);

describe('scrollAbovePad – how far a field under the number pad is brought up', () => {
  it('brings a field that lies under the pad up until its lower edge is 8 px above the pad', () => {
    // the field's lower edge is at 538, the pad's upper edge at 357 → 357 − 8 = 349: 538 − 349 = 189
    expect(scrollAbovePad(box(920, 494, 123, 44), PAD, BODY)).toBe(189);
  });

  it('leaves a field alone that is beside the pad (to its left or right) or wholly above it', () => {
    // right edge at 838: touches, does not overlap
    expect(scrollAbovePad(box(715, 494, 123, 44), PAD, BODY)).toBe(0);
    expect(scrollAbovePad(box(1125, 494, 100, 44), PAD, BODY)).toBe(0);
    // above, with the 8 px kept: lower edge 349
    expect(scrollAbovePad(box(920, 305, 123, 44), PAD, BODY)).toBe(0);
    // one pixel more is under the gap
    expect(scrollAbovePad(box(920, 306, 123, 44), PAD, BODY)).toBe(1);
  });

  it('never takes a field past the top of its scroller: it keeps its first 4 px in sight, and stays where it is without room', () => {
    // a body that starts at 340 – 17 px above the pad's top: a field at 360–404 would need 404 − 349 = 55, but has only
    // 360 − (340 + 4) = 16 px above it
    expect(scrollAbovePad(box(920, 360, 123, 44), PAD, box(641, 340, 416, 300))).toBe(16);
    // a field at the very top of the body: no room at all
    expect(scrollAbovePad(box(920, 262, 123, 44), PAD, BODY)).toBe(0);
    expect(scrollAbovePad(box(920, 250, 123, 44), PAD, BODY)).toBe(0);
    // with room enough the need is what moves: 73 for a field at 378–422
    expect(scrollAbovePad(box(920, 378, 123, 44), PAD, BODY)).toBe(73);
  });

  it('does nothing for a field below the pad', () => {
    expect(scrollAbovePad(box(920, 700, 123, 44), PAD, box(641, 258, 416, 600))).toBe(0);
  });
});
