import { useMemo } from 'react';
import {
  legendEntries,
  legendKey,
  legendStateOf,
  type LegendEntry,
  type LegendResult,
} from '../lib/legend';
import type { CamItem } from '../lib/camItems';

/**
 * The entries of the table's legend (`lib/legend.ts`) for the parts of the drawing, with the SAME array for as long as
 * the legend says the same: the table draws again for every step of a finger that moves a part, the legend does not
 * change with it, and `StageLegend` is `memo`'d on this array.
 *
 * `cam` is "the drawing workspace shows its table" – the place, a drawing and the view from above, the same condition
 * as the drawing the table paints. `progress` is "a job's progress is on the picture" (`gefahren`, `aktuell`: the drawing
 * workspace names them only then). `result` is what the line of the finished contour needs the legend to say; the legend
 * does not work it out.
 */
export function useLegendEntries(input: {
  cam: boolean;
  program: boolean;
  progress?: boolean;
  items: readonly Pick<CamItem, 'hidden' | 'side' | 'color' | 'registration'>[] | null;
  result?: LegendResult;
}): readonly LegendEntry[] {
  const state = legendStateOf(input);
  const key = legendKey(state);
  // by the key, not by the state: the state is a new object with every render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => legendEntries(state), [key]);
}
