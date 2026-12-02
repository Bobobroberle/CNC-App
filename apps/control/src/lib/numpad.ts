/**
 * The app's own number pad (DESIGN.md §8): what a key does to the text of a
 * number field, and what the field's label says about its unit. Pure – the
 * layer that shows the pad (`components/NumpadLayer.tsx`) writes the result
 * into the field, where `parseNumber` reads it as it reads typed text.
 */
export type NumpadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'separator'
  | 'sign'
  | 'back'
  | 'clear';

export interface NumpadRules {
  /** The decimal sign of the language: comma or point */
  separator: ',' | '.';
  /** Whole numbers only (`inputmode="numeric"`): no decimal sign */
  whole?: boolean;
}

/**
 * The text after a key. Keys act at the end of the text, like a pocket calculator – except while the text is `selected`:
 * the pad opens on a field that holds text with that text selected, and the first digit or decimal key then starts the
 * number anew (a 5 typed over an own depth of 8 is 5, not 85). The sign and the delete key edit the selected text as it
 * stands; "C" clears it. Whoever calls this clears `selected` after every key.
 */
export function pressKey(
  text: string,
  key: NumpadKey,
  rules: NumpadRules,
  selected = false,
): string {
  switch (key) {
    case 'clear':
      return '';
    case 'back':
      return text.slice(0, -1);
    case 'sign':
      return text.startsWith('-') || text.startsWith('−') ? text.slice(1) : `-${text}`;
    case 'separator': {
      if (rules.whole) return text;
      const base = selected ? '' : text;
      if (/[.,]/.test(base)) return base;
      const digits = base.replace(/^[-−]/, '');
      // "," alone means "0,": a number never starts with its decimal sign.
      return `${base}${digits === '' ? '0' : ''}${rules.separator}`;
    }
    default:
      return `${selected ? '' : text}${key}`;
  }
}

const UNITS = ['mm/min', 'U/min', 'rpm', 'mm', 'px/mm', 'px', '°', '%', 'ms', 'min', 's'];

/** The unit a label names – "Sichere Höhe (mm)" → "mm" –, or null if it names none. */
export function unitOf(label: string): string | null {
  for (const unit of UNITS) {
    const escaped = unit.replace(/[/°%]/g, '\\$&');
    if (new RegExp(`(^|[\\s(,])${escaped}([\\s),.:]|$)`).test(label)) return unit;
  }
  return null;
}

/** The decimal sign of a locale. */
export function separatorOf(locale: string): ',' | '.' {
  return new Intl.NumberFormat(locale).format(1.5).includes(',') ? ',' : '.';
}

/** The sides of a box on the screen, as `getBoundingClientRect` gives them */
export interface Sides {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The room kept between the pad and a field brought above it, px */
const PAD_GAP = 8;

/**
 * How far the box that scrolls (a window's body, a panel) has to move up, in px, so that a field it holds is not under the
 * number pad: the pad lies over the lower right of the screen, and a field that sits there – in a window over the picture, the
 * lower half of the panel – would be hidden from the person typing into it. Zero where the field is clear of the pad (to
 * its left, or wholly above it), where it is below it, and where there is no room: the field is never taken past the top of
 * its scroller (its first 4 px stay in sight) – a field that cannot be brought above the pad stays where it is.
 */
export function scrollAbovePad(field: Sides, pad: Sides, scroller: Sides): number {
  // beside the pad, not under it
  if (field.right <= pad.left || field.left >= pad.right) return 0;
  // below the pad's lower edge: it does not cover the field either (the pad sits at the bottom, this does not happen)
  if (field.top >= pad.bottom) return 0;
  const need = field.bottom - (pad.top - PAD_GAP);
  if (need <= 0) return 0;
  const room = field.top - (scroller.top + 4);
  return Math.max(0, Math.min(need, room));
}
