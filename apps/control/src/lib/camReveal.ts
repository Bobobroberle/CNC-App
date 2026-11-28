import { groupsOf } from './camSelect';
import { isSelected, type CamItem, type Selection } from './camItems';

/**
 * When the panel of the drawing scrolls by itself – and when it never does.
 *
 * What the operator asked for: after a part is tapped on the table, the card of that part (its name and its first row
 * of numbers) is in view without a scroll by hand. What the operator must never see: a panel that moves under a finger
 * that is on it. So the panel scrolls after – and only after – a gesture on the TABLE has ended, and never from
 * anything the finger does inside the panel (a tick, a name, an eye, a tile, a chip, a fold, a field, a button), from
 * keys (Ctrl+A, Delete, arrows, Esc), from undo or redo, from "Alles auswählen" / "Auswahl umkehren" or from letting
 * go of the selection. The list keeps its own rule for the taps in it (`hold()` in `ItemRow`: the row stays under the
 * finger); the quick search keeps its own `reveal()` – an explicit tap of the operator.
 *
 * The rule is one pure function – `revealDecision` – over what can be measured, so that the table of what is allowed
 * and what never is, is one place and held by a test. Only `TableView` asks for a reveal (`requestReveal` in the
 * store); the panel (`CamCard`) reads the case and does what this says, by assigning `scrollTop` – no smooth
 * behaviour: an older Safari does not know it, nothing in the app's styles makes a scroll smooth, and there is no
 * finger on the panel to ride through.
 */

/** What made the selection change – only a gesture on the table asks for a reveal */
export type RevealOrigin = 'table' | 'panel' | 'keys' | 'history' | 'bulk' | 'deselect' | 'search';

/** The rests of the bottom sheet (`ui/sheet.tsx`); null where the panel is a column beside the picture */
export type RevealSheet = 'peek' | 'half' | 'full' | null;

/** A box on the page, CSS px */
export interface Span {
  top: number;
  bottom: number;
}

/** Where things lie when the decision is made (page coordinates, as `getBoundingClientRect` says them) */
export interface RevealGeometry {
  /** The part of the page the panel's scroller shows */
  room: Span;
  /** The height of what is pinned at the top of the scroller (the sticky head of the workspace) */
  pinned: number;
  /** The title row of the card of the selection – the name of what is selected and the way to let go of it */
  title: Span;
  /** Its first row of fields (the measures, the words of a text); null where it has none */
  field: Span | null;
}

export interface RevealCase {
  origin: RevealOrigin;
  /** What is selected now: nothing is nothing to show */
  selected: Selection;
  /** R3: what the operator holds (a hold button, a continuous jog) */
  holds: number;
  /** R3: fingers (pointers) down right now, wherever they are */
  fingers: number;
  /** R3: a finger went down inside the panel since the table gesture ended, or is down there now */
  panelTouched: boolean;
  /** R4: the sheet's rest; the reveal never changes it */
  sheet: RevealSheet;
  /** R6: a gesture on the table is still down (the selection may change at its first move) */
  tableDown: boolean;
  /** R7: the drawing's cards are on the screen (the series flow takes their place) */
  shown: boolean;
  /** R5: where things lie – null where the card is not there to be measured */
  geometry: RevealGeometry | null;
}

/** Why the panel does not move – for the tests and for whoever reads a trace */
export type RevealWhy =
  | 'origin'
  | 'empty'
  | 'hidden'
  | 'hold'
  | 'finger'
  | 'panel'
  | 'gesture'
  | 'peek'
  | 'no-card'
  | 'in-view';

export type RevealDecision = { reveal: true; by: number } | { reveal: false; why: RevealWhy };

/** The title row stops this far under the pinned head, px */
export const REVEAL_GAP = 8;
/** Boxes this close to an edge are inside it (the layout's own rounding) */
const EPSILON = 0.5;

/**
 * Whether the panel scrolls, and by how much (positive: down). R1 – only a gesture on the table (`origin`); R2 – not
 * for an empty selection; R3 – no finger on the panel, no hold, no second finger; R4 – not at the sheet's peek, and the
 * sheet's rest is never changed; R5 – only where it is needed: the title row lies outside what is in view (under
 * the pinned head, or below the fold) or the first row of fields is not whole in it; R6 – not while a gesture on the
 * table is still down; R7 – only while the drawing's cards show. The scroll puts the title row `REVEAL_GAP` under the
 * pinned head.
 */
export function revealDecision(c: RevealCase): RevealDecision {
  if (c.origin !== 'table') return { reveal: false, why: 'origin' };
  if (c.selected === null) return { reveal: false, why: 'empty' };
  if (!c.shown) return { reveal: false, why: 'hidden' };
  if (c.holds > 0) return { reveal: false, why: 'hold' };
  if (c.fingers > 0) return { reveal: false, why: 'finger' };
  if (c.panelTouched) return { reveal: false, why: 'panel' };
  if (c.tableDown) return { reveal: false, why: 'gesture' };
  if (c.sheet === 'peek') return { reveal: false, why: 'peek' };
  const g = c.geometry;
  if (!g) return { reveal: false, why: 'no-card' };
  const top = g.room.top + g.pinned;
  const out = (s: Span) => s.top < top - EPSILON || s.bottom > g.room.bottom + EPSILON;
  if (!out(g.title) && !(g.field && out(g.field))) return { reveal: false, why: 'in-view' };
  const by = g.title.top - (top + REVEAL_GAP);
  // (already where it would be put: a first row that does not fit under it does not fit any better after a scroll)
  if (Math.abs(by) < 1) return { reveal: false, why: 'in-view' };
  return { reveal: true, by };
}

/**
 * Whether two selections are the same SET of groups – `'all'` against the list of every group is no change, a
 * group named twice is one. (A selection is `null`, a group, `'all'` or two or more groups.)
 */
export function sameSelection(a: Selection, b: Selection, items: readonly CamItem[]): boolean {
  const set = (s: Selection) =>
    groupsOf(items.filter((i) => isSelected(i, s))).sort((x, y) => x - y);
  const x = set(a);
  const y = set(b);
  return x.length === y.length && x.every((g, i) => g === y[i]);
}

/**
 * Whether a gesture on the table asks for a reveal when it ends: the selection it leaves is not empty and is
 * another set than the one it began with (a tap on what is selected already, a pan, a pinch, a drag of a part that
 * was selected, a tap beside everything – none of them).
 */
export function selectionMoved(
  before: Selection,
  after: Selection,
  items: readonly CamItem[],
): boolean {
  return after !== null && !sameSelection(before, after, items);
}
