import { create } from 'zustand';
import type { Selection } from '../lib/camItems';
import type { Spacing } from '../lib/camCopies';
import { useCam } from './cam';
import { useSeries } from './series';
import { useUi } from './ui';

/**
 * The draft of a raster ("Raster", `components/CamRaster.tsx`): what is typed – columns, rows, the spacing – and whether
 * the panel is open. It is a state of the screen of its own, never a part of the drawing: it makes no step of undo, it
 * never touches the program on the table, and while it is open the table draws what it would make as ghosts (the painter
 * `drawGhosts`, `render/ghosts.ts`) from the very same plan the button applies (`arrayPlan`, `lib/camCopies.ts`).
 *
 * It lasts as long as the selection it was opened for: another selection, nothing selected, the drawing closed, the
 * series flow, another place – each closes it, so ghosts never stay behind for something else (the numbers stay, for the
 * next time).
 */
interface ArrayDraft {
  /** The panel is open: the ghosts show */
  open: boolean;
  /**
   * Which opening of the panel this is: one more each time it goes from closed to open (`setOpen`). The table asks it to
   * tell whether the operator moved the view since THIS opening – a pan or a zoom from before it is none of its business,
   * and nothing needs resetting when the panel opens or closes, however the ghosts came and went.
   */
  session: number;
  /** As typed: a fraction rounds, anything below one is one, none is one */
  columns: number | undefined;
  rows: number | undefined;
  /** The number means the room between two parts (as ever) or the distance of their middles */
  mode: Spacing;
  /** The number of each mode, as typed – none takes its default, which the field shows */
  gap: number | undefined;
  pitch: number | undefined;
  setOpen(open: boolean): void;
  set(patch: Partial<Pick<ArrayDraft, 'columns' | 'rows' | 'mode' | 'gap' | 'pitch'>>): void;
}

export const useCamArray = create<ArrayDraft>((set) => ({
  open: false,
  session: 0,
  columns: 2,
  rows: 1,
  mode: 'gap',
  gap: 10,
  pitch: undefined,
  setOpen: (open) => set((s) => (open && !s.open ? { open, session: s.session + 1 } : { open })),
  set: (patch) => set(patch),
}));

/** The number of the mode that is on */
export const spacingOf = (draft: Pick<ArrayDraft, 'mode' | 'gap' | 'pitch'>): number | undefined =>
  draft.mode === 'gap' ? draft.gap : draft.pitch;

/** The same thing selected: a group, everything, nothing, or the same list of groups */
function same(a: Selection, b: Selection): boolean {
  if (a === b) return true;
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    return a.length === b.length && a.every((g, i) => g === b[i]);
  }
  return false;
}

const close = () => {
  if (useCamArray.getState().open) useCamArray.setState({ open: false });
};

// What the draft was opened for goes: a selection that changes (a tap on another part, a frame, undo), a drawing that is
// closed or opened from a file, the series flow that takes the place of the cards, another place
useCam.subscribe((state, was) => {
  if (!state.project || !same(state.selected, was.selected)) close();
});
useSeries.subscribe((state, was) => {
  if (state.open && !was.open) close();
});
useUi.subscribe((state, was) => {
  if (state.place !== was.place) close();
});
