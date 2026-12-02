import { t } from '../../i18n';
import { useCam } from '../../store/cam';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { CamBar } from '../CamBar';
import { Icon } from '../Icon';

/**
 * The top bar of the drawing workspace (Stage 3, "Layout M"): the way back, how the selection is cut – kind and depth, the
 * bar of the selection (`CamBar`) – and undo and redo, in ONE row over the picture, as tall in every state. It is the
 * one-row form the drawing's head had in a wide sheet, moved out of the panel's sticky head into the grid row `top` of
 * `CamStage`: the head's row, without the panel under it. The way back is an icon whose name stays for assistive
 * technology and as the tooltip; the title of the drawing stays in the page and is not on the screen.
 */
export function CamTopBar() {
  const name = useCam((s) => s.project?.name);
  const canUndo = useCam((s) => s.past.length > 0);
  const canRedo = useCam((s) => s.future.length > 0);
  const cam = useCam.getState();
  if (name === undefined) return null;
  return (
    <div className="cam-topbar" data-testid="cam-topbar">
      <Button
        variant="outline"
        className="cam-head-back"
        onClick={() => useUi.getState().leaveCam()}
        title={t('cam.back')}
        data-testid="cam-back"
      >
        <span className="with-icon">
          <Icon name="back" size={20} /> <span className="cam-back-text">{t('cam.back')}</span>
        </span>
      </Button>
      <h2 className="cam-title">{t('cam.title', { name })}</h2>
      {/* How the selection is cut – as tall in every state */}
      <CamBar />
      <Button
        reason="missing"
        variant="outline"
        size="icon"
        className="cam-head-undo"
        aria-label={t('cam.undo')}
        data-find="cam-undo"
        title={t('cam.undo')}
        disabled={!canUndo}
        onClick={cam.undo}
      >
        <Icon name="undo" size={22} />
      </Button>
      <Button
        reason="missing"
        variant="outline"
        size="icon"
        className="cam-head-redo"
        aria-label={t('cam.redo')}
        title={t('cam.redo')}
        disabled={!canRedo}
        onClick={cam.redo}
      >
        <Icon name="redo" size={22} />
      </Button>
    </div>
  );
}
