import { useEffect } from 'react';
import { t } from '../../i18n';
import { useCam } from '../../store/cam';
import { useSeries } from '../../store/series';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { Icon } from '../Icon';
import { TableView } from '../TableView';
import { useSimClock } from '../useSimClock';
import { ViewCluster } from '../ViewCluster';
import { CamTopBar } from './CamTopBar';
import { useCamKeys } from './useCamKeys';

/**
 * The stage of the drawing workspace (Stage 3, "Layout M"): the table picture with the chrome docked around it as the
 * rows and the column of a grid – the bar of the selection on top (`CamTopBar`), a column for the tools on the left and a
 * strip under the picture (both still empty places: the grid areas are there, nothing is in them yet), the view's buttons
 * over the picture. It takes the place the stage's head had in this place (`shellParts(place).chrome`) and keeps what the
 * stage did here: the table whatever view was chosen last, "Folgen" never following into it, the cluster of the view's
 * buttons with its one "Einpassen", the simulation's clock.
 *
 * The panel (tiles, the selection's card, the list, the cards of the job) is still beside the picture in this step; it
 * is the series flow's alone once the windows exist. **The picture stays at one place in the tree** – the series flow
 * only hides the chrome (`data-series`, in `camchrome.css`) – so that opening and closing it never mounts the table
 * again and the view the operator moved is never lost.
 *
 * `.cam-chrome` makes the chrome's controls 44 px (`--cam-target`); the rest of the app keeps its token.
 */
export function CamStage() {
  const hasDrawing = useCam((s) => s.project !== null);
  const seriesOpen = useSeries((s) => s.open);
  const leave = useUi((s) => s.leaveCam);
  const panelHidden = useUi((s) => s.panelHidden);
  const setPanelHidden = useUi((s) => s.setPanelHidden);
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
      className="cam-stage cam-grid cam-chrome"
      aria-label={t('stage.live')}
      data-testid="cam-stage"
      data-series={seriesOpen ? '' : undefined}
    >
      <div className="cam-top" data-testid="cam-top">
        <CamTopBar />
        {/* "Großbild": the picture alone, the panel away – there is still a panel beside the picture in this step */}
        <Button
          variant="outline"
          size="icon"
          className="stage-wide"
          pressed={panelHidden}
          aria-label={t('stage.wide')}
          title={t('stage.wideHint')}
          data-testid="stage-wide"
          data-find="wide"
          onClick={() => setPanelHidden(!panelHidden)}
        >
          <Icon name="wide" size={22} />
        </Button>
      </div>
      {/* The column of the tools and the strip under the picture: their places, empty for now */}
      <div className="cam-tools" data-area="tools" />
      <div className="stage-canvas cam-pic">
        {/* "Folgen" never follows into the drawing workspace, which has no switch for it: no follow here, as ever */}
        <TableView follow={false} onPan={() => setFollow(false)} />
        <ViewCluster />
      </div>
      <div className="cam-strip" data-area="strip" />
    </section>
  );
}
