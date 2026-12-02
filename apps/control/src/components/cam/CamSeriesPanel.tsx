import { useCam } from '../../store/cam';
import { useSeries } from '../../store/series';
import { SeriesCard } from '../SeriesCard';

/**
 * The panel beside the picture in the drawing workspace – there is none, but while the series flow is open (blanks scattered
 * on the table, found on the picture and filled with the drawing's motif, `SeriesCard`): that flow keeps its own panel, a
 * column beside the picture (a bottom sheet where the screen is narrow), and hides the chrome (`CamCard`: `data-series`).
 * Without the flow nothing is shown here – and the app does not even lay a panel out (`App`: `hasPanel`). A drawing that was
 * closed is left by `CamStage`. It was the place's `CamStep`, which held the whole old panel.
 */
export function CamSeriesPanel() {
  const hasDrawing = useCam((s) => s.project !== null);
  const seriesOpen = useSeries((s) => s.open);
  if (!hasDrawing || !seriesOpen) return null;
  return (
    <div className="flex flex-col gap-3 job-room">
      <SeriesCard />
    </div>
  );
}
