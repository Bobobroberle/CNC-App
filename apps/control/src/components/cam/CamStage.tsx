import { useEffect } from 'react';
import { t } from '../../i18n';
import { useCam } from '../../store/cam';
import { useSeries } from '../../store/series';
import { useUi } from '../../store/ui';
import { CamCard } from '../CamCard';
import { TableView } from '../TableView';
import { useSimClock } from '../useSimClock';
import { ViewCluster } from '../ViewCluster';
import { useCamKeys } from './useCamKeys';

/**
 * The stage of the drawing workspace (Stage 3, "Layout M"): the table picture with the chrome docked around it
 * (`CamCard`, which holds the grid – the bar of the selection on top, the column of the tools on the left, the strip under
 * the picture, the windows over it). It takes the place the stage's head had in this place (`shellParts(place).chrome`)
 * and keeps what the stage did here: the table whatever view was chosen last, "Folgen" never following into it, the cluster
 * of the view's buttons with its one "Einpassen", the simulation's clock.
 *
 * There is no panel beside the picture: only the series flow has one. **The picture stays at one place in the tree** – the
 * series flow only hides the chrome (`data-series`, in `camchrome.css`) – so that opening and closing it never mounts the
 * table again and the view the operator moved is never lost.
 *
 * `.cam-chrome` makes the chrome's controls 44 px (`--cam-target`); the rest of the app keeps its token.
 */
export function CamStage() {
  const hasDrawing = useCam((s) => s.project !== null);
  const seriesOpen = useSeries((s) => s.open);
  const leave = useUi((s) => s.leaveCam);
  const setFollow = useUi((s) => s.setFollow);
  useCamKeys();
  useSimClock();
  // A drawing that was closed leaves nothing to show here: back to the Job.
  useEffect(() => {
    if (!hasDrawing) leave();
  }, [hasDrawing, leave]);
  if (!hasDrawing) return null;
  return (
    <section
      className="cam-stage"
      aria-label={t('stage.live')}
      data-testid="cam-stage"
      data-series={seriesOpen ? '' : undefined}
    >
      <CamCard
        picture={
          <>
            {/* "Folgen" never follows into the drawing workspace, which has no switch for it: no follow here, as ever */}
            <TableView follow={false} onPan={() => setFollow(false)} />
            <ViewCluster />
          </>
        }
      />
    </section>
  );
}
