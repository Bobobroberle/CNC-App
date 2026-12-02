import { t } from '../../i18n';
import { useCam } from '../../store/cam';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { CamBar } from '../CamBar';
import { Icon } from '../Icon';

/**
 * The top bar of the drawing workspace (Stage 3, "Layout M"): the way back, how the selection is cut – kind and depth,
 * its size, its cutter, a copy, the deletion: the bar of the selection (`CamBar`) –, the way to the properties window and
 * undo and redo, in ONE row over the picture, as tall in every state. It lies in the grid row `top` of `CamStage`.
 *
 * The way back is an icon whose name stays for assistive technology and as the tooltip; the title of the drawing stays in
 * the page and is not on the screen. "…" opens the properties window on the tab of what is selected – "Teil" with a
 * selection, "Zeichnung" without – and closes it again: a layout change, nothing for the machine or the program.
 *
 * `.cam-topbar` is the bar's own container (`styles/cambar.css`, `@container cambar`): what the row drops when it is
 * narrow – the cutter, then the copy and the deletion – is decided by the room the row has, not by the screen.
 */
export function CamTopBar() {
  const name = useCam((s) => s.project?.name);
  const canUndo = useCam((s) => s.past.length > 0);
  const canRedo = useCam((s) => s.future.length > 0);
  const propsOpen = useUi((s) => s.camDrawer === 'props');
  const cam = useCam.getState();
  if (name === undefined) return null;
  return (
    <div className="cam-topbar" data-testid="cam-topbar">
      <div className="cam-topbar-row">
        <Button
          variant="outline"
          size="icon"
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
          variant="outline"
          size="icon"
          className="cam-head-more"
          aria-label={t('camChrome.bar.more')}
          aria-expanded={propsOpen}
          title={t('camChrome.bar.moreHint')}
          data-testid="cam-top-props"
          // (the window's own state is the pressed look; `aria-expanded` is what says it to assistive technology)
          data-pressed={propsOpen ? '' : undefined}
          onClick={() => {
            const ui = useUi.getState();
            if (ui.camDrawer === 'props') {
              ui.setCamDrawer(null);
              return;
            }
            ui.setPropsTab(useCam.getState().selected !== null ? 'part' : 'drawing');
            ui.setCamDrawer('props');
          }}
        >
          <Icon name="more" size={22} filled={propsOpen} />
        </Button>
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
    </div>
  );
}
