import type { Contour, Bounds } from '@lowrider/cam';
import type { Said } from './camHint';
import { contoursBox, isSelected, partsOf, type CamItem, type Selection } from './camItems';
import { formatPlain } from './format';

/**
 * "Bezugspunkt der Zeichnung" (Stage 4, decision 5, "Lesart 1") – the pure part: where the parts of the drawing lie from the
 * zero, in numbers. The table picture is drawn in WORK coordinates, so the drawing's own numbers ARE the distances from the
 * zero: nothing here asks the machine (no `wco`, no connection, no store of the machine – `test/camOrigin.test.ts` reads the
 * source for it). The tool only shows; the zero is written in Einrichten, by a hold, and nowhere else.
 *
 * **What it says:** the box of the SELECTED parts that are in sight, else the box of ALL parts in sight – "Auswahl ab Nullpunkt:
 * X 12 … 62 · Y 5 … 35 mm". The box is the DRAWN size (the laid contours, a circle by its true radius, a turned part by its
 * turned outline – `contoursBox`, what `itemsBounds` gives), never the line of the result: that one is a picture of what the
 * cutter leaves, and its box can exceed the part's. A hidden part is out (it is not cut and not drawn like a part), a registration
 * hole is no part; a selection with nothing of it in sight (all hidden, only holes) falls back to all parts in sight; nothing in
 * sight is nothing to say.
 *
 * **Rounded to a hundredth of a millimetre** (`toFixed`) – the finest the line says – so the same place reads the same,
 * and a drag that moves by less than that changes no text. The numbers are made into text by `originSaid` with the language's decimal sign, no
 * zeros that are no digits ("12" not "12,00" – the line is two lines of 14 px) and a REAL minus sign.
 *
 * **Cost** (the hint line asks on every update of the drawing's store while the switch is on, a drag of 600 pieces included): the box
 * of a contour is kept per contour in a `WeakMap` (a contour is never changed, a moved part has new ones – the parts a drag does
 * not touch cost one lookup each), and the whole answer is kept per `items` array with the selection it was made for – an
 * update that leaves the drawing as it is (a message, the progress of a job) costs one lookup. A drag makes a new `items` array
 * at every step, so the answer is worked out once per step; that is not measured.
 */

/** The decimals the numbers are told in: a hundredth of a millimetre */
export const ORIGIN_DECIMALS = 2;

export interface OriginReading {
  /** `selection`: the selected parts in sight; `all`: every part in sight (nothing selected, or nothing of the selection in sight) */
  subject: 'selection' | 'all';
  /** The box in work coordinates, mm, rounded to `ORIGIN_DECIMALS` */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * A number as the line says it – rounded to a hundredth of a millimetre through its text (so 12.35 and not
 * 12.350000000000001 get into the key), and never "-0": a part 0.004 mm left of the zero is at 0
 */
const tidy = (v: number): number => {
  const r = Number(v.toFixed(ORIGIN_DECIMALS));
  return r === 0 ? 0 : r;
};

const contourBoxes = new WeakMap<Contour, Bounds | null>();
function contourBox(c: Contour): Bounds | null {
  let box = contourBoxes.get(c);
  if (box === undefined) {
    box = contoursBox([c]);
    contourBoxes.set(c, box);
  }
  return box;
}

/** The box around parts – the union of the boxes of their contours, which is `itemsBounds(parts)` – or null where they hold no point */
function unionBox(parts: readonly CamItem[]): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of parts) {
    for (const c of item.contours) {
      const b = contourBox(c);
      if (!b) continue;
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

/** What the line has to say for this drawing and selection, or null where there is nothing in sight to relate to the zero */
export function originReading(
  items: readonly CamItem[] | undefined,
  selected: Selection,
): OriginReading | null {
  if (!items) return null;
  const seen = partsOf(items).filter((i) => i.hidden !== true);
  if (seen.length === 0) return null;
  const chosen = selected === null ? [] : seen.filter((i) => isSelected(i, selected));
  const subject = chosen.length > 0 ? 'selection' : 'all';
  const box = unionBox(subject === 'selection' ? chosen : seen);
  if (!box) return null;
  return {
    subject,
    x0: tidy(box.minX),
    x1: tidy(box.maxX),
    y0: tidy(box.minY),
    y1: tidy(box.maxY),
  };
}

const sameSelection = (a: Selection, b: Selection): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  return a.length === b.length && a.every((g, i) => g === b[i]);
};

const kept = new WeakMap<readonly CamItem[], { selected: Selection; key: string }>();

/**
 * The reading as ONE string – what the hint line subscribes to, so it renders again only when the words would change
 * (`subject|x0|x1|y0|y1`, the numbers rounded as above); '' where there is nothing to say.
 */
export function originKey(items: readonly CamItem[] | undefined, selected: Selection): string {
  if (!items) return '';
  const hit = kept.get(items);
  if (hit && sameSelection(hit.selected, selected)) return hit.key;
  const r = originReading(items, selected);
  const key = r ? `${r.subject}|${r.x0}|${r.x1}|${r.y0}|${r.y1}` : '';
  kept.set(items, { selected, key });
  return key;
}

/** The reading a key stands for – the inverse of `originKey`; null for '' and for anything that is no key */
export function originOfKey(key: string): OriginReading | null {
  const [subject, ...numbers] = key.split('|');
  if ((subject !== 'selection' && subject !== 'all') || numbers.length !== 4) return null;
  // (`Number('')` is 0: an empty number is no number)
  if (numbers.some((n) => n === '')) return null;
  const [x0, x1, y0, y1] = numbers.map(Number) as [number, number, number, number];
  return [x0, x1, y0, y1].every(Number.isFinite) ? { subject, x0, x1, y0, y1 } : null;
}

/** A length in the UI language with a real minus sign and no decimals that are zero ("12", "12,5", "−3,25") */
export function formatOrigin(v: number): string {
  const r = tidy(v);
  return r < 0 ? `−${formatPlain(-r)}` : formatPlain(r);
}

/** The sentence of the hint line: which parts (the selection or all) and where their box lies from the zero */
export function originSaid(r: OriginReading): Said {
  return {
    key: r.subject === 'selection' ? 'camChrome.hint.originSelection' : 'camChrome.hint.originAll',
    params: {
      x0: formatOrigin(r.x0),
      x1: formatOrigin(r.x1),
      y0: formatOrigin(r.y0),
      y1: formatOrigin(r.y1),
    },
  };
}
