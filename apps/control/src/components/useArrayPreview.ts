import { useEffect, useRef } from 'react';
import { GhostMaker } from '../render/ghosts';
import type { Ghosts } from '../render/draw';
import { useCam } from '../store/cam';
import { spacingOf, useCamArray } from '../store/camArray';

/** What made the ghosts change: the numbers or the panel (`draft`), or the drawing – a part moved, another selected (`drawing`) */
export type PreviewCause = 'draft' | 'drawing';

/**
 * Keeps the ghosts of a raster (`Ghosts`) up to date for the table while its panel is open: they follow what is typed,
 * the selection and the drawing without React rendering the table – the stores tell this hook, which tells the table
 * (`onChange`: it keeps them for the painter and asks for a frame), like the frame a finger draws across the table
 * and the snap guides. `onChange` is called only where the ghosts change (null: they are gone), and says what changed them – the table
 * goes out to a raster that is out of view for what is typed, never for a part that is being moved. Never makes a
 * program, never changes the drawing.
 */
export function useArrayPreview(
  enabled: boolean,
  onChange: (ghosts: Ghosts | null, summary: string, cause: PreviewCause) => void,
): void {
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    if (!enabled) {
      change.current(null, '', 'draft');
      return;
    }
    const maker = new GhostMaker();
    let shown: Ghosts | null | undefined;
    const update = (cause: PreviewCause) => {
      const draft = useCamArray.getState();
      const { project, selected } = useCam.getState();
      const next =
        draft.open && project
          ? maker.make(project.items, selected, {
              columns: draft.columns,
              rows: draft.rows,
              mode: draft.mode,
              value: spacingOf(draft),
            })
          : null;
      if (next === shown) return;
      shown = next;
      change.current(next, maker.summary, cause);
    };
    update('draft');
    const stops = [
      useCam.subscribe(() => update('drawing')),
      useCamArray.subscribe(() => update('draft')),
    ];
    return () => {
      for (const stop of stops) stop();
      change.current(null, '', 'draft');
    };
  }, [enabled]);
}
