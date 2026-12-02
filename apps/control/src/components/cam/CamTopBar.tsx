import { t } from '../../i18n';
import { useCam } from '../../store/cam';
import { useUi } from '../../store/ui';
import { SymbolButton } from '../../ui/name-hint';
import { CamBar } from '../CamBar';
import { Icon } from '../Icon';

/**
 * The top bar of the drawing workspace (Stage 3, "Layout M"): the way back, how the selection is cut – kind and depth,
 * its size, its cutter, a copy, the deletion: the bar of the selection (`CamBar`) –, the way to the properties window and
 * undo and redo, in ONE row over the picture, as tall in every state. It lies in the grid row `top` of `CamStage`.
 *
 * The way back, "…", undo and redo are symbol buttons (`SymbolButton`): the name stays for assistive technology and as the
 * tooltip, and a long press shows it beside the button – so a finger can read them too. The title of the drawing stays in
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
        <SymbolButton
          variant="outline"
          size="icon"
          side="bottom"
          name={t('cam.back')}
          className="cam-head-back"
          onClick={() => useUi.getState().leaveCam()}
          data-testid="cam-back"
        >
          <span className="with-icon">
            <Icon name="back" size={20} /> <span className="cam-back-text">{t('cam.back')}</span>
          </span>
        </SymbolButton>
        <h2 className="cam-title">{t('cam.title', { name })}</h2>
        {/* How the selection is cut – as tall in every state */}
        <CamBar />
        <SymbolButton
          variant="outline"
          size="icon"
          side="bottom"
          name={t('camChrome.bar.more')}
          className="cam-head-more"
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
        </SymbolButton>
        <SymbolButton
          reason={t('cam.undoNothing')}
          variant="outline"
          size="icon"
          side="bottom"
          name={t('cam.undo')}
          className="cam-head-undo"
          data-find="cam-undo"
          disabled={!canUndo}
          onClick={cam.undo}
        >
          <Icon name="undo" size={22} />
        </SymbolButton>
        <SymbolButton
          reason={t('cam.redoNothing')}
          variant="outline"
          size="icon"
          side="bottom"
          name={t('cam.redo')}
          className="cam-head-redo"
          disabled={!canRedo}
          onClick={cam.redo}
        >
          <Icon name="redo" size={22} />
        </SymbolButton>
      </div>
    </div>
  );
}
