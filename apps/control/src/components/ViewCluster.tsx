import { HandIcon, MinusIcon, PlusIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { t } from '../i18n';
import { subscribeViewControl, viewControl } from '../lib/viewControl';
import { useCam } from '../store/cam';
import { useSeries } from '../store/series';
import { useUi } from '../store/ui';
import { SymbolButton } from '../ui/name-hint';
import { Icon } from './Icon';

/** What one press of Vergrößern or Verkleinern does to the view's scale (about the middle of the picture) */
export const ZOOM_STEP = 1.5;

const ICON = 22;

/**
 * The fixed buttons of the table view in the drawing workspace – Hand, Vergrößern, Verkleinern, Einpassen – lying over
 * the picture at its right edge (DESIGN.md §5 and `docs/cam-umbau-entscheidungen.md` §1): the one way to move the
 * view with a finger that is not two fingers, besides the wheel and the middle mouse button. A button never reaches
 * the gesture layer: it asks the table view's own control (`lib/viewControl.ts`) to glide, and the hand is a switch of
 * the drawing (`useCam.hand`) that the table's grab reads.
 *
 * **Where it lies** is `.view-cluster` in `stage.css`: a column in the top right corner while the picture is tall
 * enough for four buttons, a row in the bottom right corner where it is not (the machine's screen at the sheet's half
 * rest) – asked of the picture's own size by a container query on `.view-cluster-host`, not of the window.
 *
 * The four are symbol buttons (`SymbolButton`): the name is the accessible name and the tooltip, and a long press shows it
 * beside the button – on the left, where the picture is – and triggers nothing, so a finger can read them too.
 */
export function ViewCluster() {
  const hand = useCam((s) => s.hand);
  const seriesOpen = useSeries((s) => s.open);
  // The table view registers its control in an effect that runs after this one has mounted: read it as a store
  const view = useSyncExternalStore(subscribeViewControl, viewControl);
  const noTable = view ? undefined : t('stage.view.noTable');
  const handOn = hand && !seriesOpen;

  return (
    <div className="view-cluster-host" data-testid="view-cluster-host">
      <div
        className="view-cluster"
        role="group"
        aria-label={t('stage.view.group')}
        data-testid="view-cluster"
        data-no-gesture
      >
        {/* In the series flow one finger moves the view as it is: a switch there would do nothing */}
        <SymbolButton
          variant="outline"
          size="icon"
          side="left"
          name={t('stage.view.hand')}
          pressed={handOn}
          disabled={seriesOpen}
          reason={seriesOpen ? t('stage.view.handSeries') : undefined}
          title={t('stage.view.handHint')}
          data-testid="view-hand"
          data-find="view-hand"
          onClick={() => useCam.getState().setHand(!hand)}
        >
          {/* Not by colour alone: the hand that is on is a filled one */}
          <HandIcon
            size={ICON}
            strokeWidth={1.8}
            aria-hidden="true"
            fill={handOn ? 'currentColor' : 'none'}
            data-filled={handOn ? '' : undefined}
          />
        </SymbolButton>
        <SymbolButton
          variant="outline"
          size="icon"
          side="left"
          name={t('stage.view.zoomIn')}
          disabled={!view}
          reason={noTable}
          data-testid="view-zoom-in"
          data-find="view-zoom-in"
          onClick={() => view?.zoomBy(ZOOM_STEP)}
        >
          <PlusIcon size={ICON} strokeWidth={1.8} aria-hidden="true" />
        </SymbolButton>
        <SymbolButton
          variant="outline"
          size="icon"
          side="left"
          name={t('stage.view.zoomOut')}
          disabled={!view}
          reason={noTable}
          data-testid="view-zoom-out"
          onClick={() => view?.zoomBy(1 / ZOOM_STEP)}
        >
          <MinusIcon size={ICON} strokeWidth={1.8} aria-hidden="true" />
        </SymbolButton>
        {/* The stage head's own "Einpassen" while there is no cluster: the same name, the same anchor for the search */}
        <SymbolButton
          variant="outline"
          size="icon"
          side="left"
          name={t('job.fit')}
          disabled={!view}
          reason={noTable}
          data-testid="view-fit"
          data-find="fit"
          onClick={() => {
            useUi.getState().setFollow(false);
            view?.fit();
          }}
        >
          <Icon name="fit" size={ICON} />
        </SymbolButton>
      </div>
    </div>
  );
}
