import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useCam } from '../store/cam';
import { useSeries } from '../store/series';
import { useUi } from '../store/ui';
import { Button } from '../ui/button';
import { AlarmBanner } from './AlarmBanner';
import { CamDrawers } from './cam/CamDrawers';
import { CamStrip } from './cam/CamStrip';
import { CamTools } from './cam/CamTools';
import { CamTopBar } from './cam/CamTopBar';
import { Icon } from './Icon';

/** The rows of the parts' list live in `cam/CamRows.tsx`; the tests that draw one import it from here, as ever */
export { ItemRow, sameRow } from './cam/CamRows';

/**
 * The drawing workspace of the CAM place (Stage 3, "Layout M"), without the picture's own drawing: the grid of the chrome
 * around the table – the top bar (`CamTopBar`: the way back, how the selection is cut, undo, redo), the column of the tools
 * (`CamTools`), the strip under the picture (`CamStrip`: the hint line, the aids, the problems, the parts, the hand-over)
 * and, over the picture, the windows (`CamDrawers`: the parts, the properties, the problems). **There is no panel beside the
 * picture** – everything the old panel held lives in one of those, and the picture takes the rest of the main area.
 *
 * `picture` is what the picture's box holds beneath the windows – the table and the view's buttons (`CamStage`); a test of
 * the chrome without a picture (`cam/CamWorkspace.tsx`) leaves it out. The box stays at one place in the tree whatever
 * the series flow does, so the table is never mounted again for it: the series flow keeps its own panel beside the picture
 * (`SeriesCard`, in `places/Steps.tsx`) and hides the chrome (`data-series`, `camchrome.css`; the tools, the strip and the
 * windows are not even mounted then), with "Großbild" to put that panel away.
 *
 * It is `data-testid="cam-card"` – the one element that exists exactly while the drawing workspace shows, carrying
 * `data-program-pending` while the program of the last edit is still being made.
 */
export function CamCard({ picture }: { picture?: ReactNode }) {
  const hasDrawing = useCam((s) => s.project !== null);
  const pending = useCam((s) => s.programPending);
  const seriesOpen = useSeries((s) => s.open);
  const panelHidden = useUi((s) => s.panelHidden);
  const setPanelHidden = useUi((s) => s.setPanelHidden);
  if (!hasDrawing) return null;
  return (
    <div
      className="cam-card cam-grid cam-chrome"
      data-testid="cam-card"
      // (the program of the last edit is still being made: what the table shows of it is the edit before's)
      data-program-pending={pending ? '' : undefined}
      data-series={seriesOpen ? '' : undefined}
    >
      <div className="cam-top" data-testid="cam-top">
        <CamTopBar />
        {/* "Großbild": the picture alone, the panel away – there is a panel only while the series flow has it */}
        {seriesOpen ? (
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
        ) : null}
      </div>
      {/* The column of the tools, left of the picture (not there while the series flow has the panel) */}
      <div className="cam-toolcell" data-area="tools">
        {seriesOpen ? null : <CamTools />}
      </div>
      <div className="stage-canvas cam-pic">
        {picture}
        {seriesOpen ? null : <CamDrawers />}
      </div>
      {/* An alarm is a row of the grid of its own between the picture and the strip: it takes the room it needs from the
          picture and lies over nothing – the strip's buttons and the foot of a window stay in reach (`App` leaves the banner
          of the stage out for this place, so there is exactly one) */}
      <AlarmBanner />
      {seriesOpen ? null : <CamStrip />}
    </div>
  );
}
