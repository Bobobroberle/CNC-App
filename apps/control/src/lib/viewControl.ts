/**
 * What the table view lets the fixed buttons of the drawing workspace do to its view (Hand, Plus, Minus, Einpassen –
 * `components/ViewCluster.tsx`): the table view provides it while it is on the stage and takes it back when it goes,
 * the way `lib/tableBox.ts` does for the box in view. A button never reaches the gesture layer itself.
 */
export interface ViewControl {
  /** Zoom about the middle of the view by this factor (> 1 closer), glided like a double tap – within the view's limits */
  zoomBy(factor: number): void;
  /** The whole picture, as "Einpassen" always did (one glide) */
  fit(): void;
}

let control: ViewControl | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** The table view says what its buttons may do; returns the function that takes it back. */
export function provideViewControl(provided: ViewControl): () => void {
  control = provided;
  changed();
  return () => {
    if (control !== provided) return;
    control = null;
    changed();
  };
}

/** What the buttons may do right now, or null without a table view on the stage. */
export const viewControl = (): ViewControl | null => control;

/**
 * Tells `listener` whenever the table view provides its control or takes it back (the shape `useSyncExternalStore`
 * wants): the buttons mount before the table view's effect has run and must open when it has.
 */
export function subscribeViewControl(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
