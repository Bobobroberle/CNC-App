import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import type { CamItem } from '../lib/camItems';
import { tabDefaultsOf } from '../lib/camGroups';
import { looseContours, TAB_LIMITS, tabsMissing, tabValues } from '../lib/camTabs';
import { useCam } from '../store/cam';
import { mm } from './camParts';
import { ChoiceRow, CheckRow, NumberPair, NumberRow } from './cam/PropFields';
import { Deviation } from './Depth';
import { pinnedHeight } from './usePinned';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';
import { Reason } from '../ui/tooltip';

/**
 * The holding tabs of one part (its "Haltestege" box is on): how they are spread – by count, evenly,
 * or by hand –, their own width, height and count (empty takes the drawing's default, a deviation is
 * marked), and the way to put them on the table with a finger. The tabs themselves are drawn on the
 * table beside the part, in their true width. The panel is open on demand only ("Stege einstellen", the
 * box of the tabs ticked on, "Stege setzen") and closes with its own button – so that selecting never
 * makes it push the rows below it away.
 */
export function CamTabs({ item, n }: { item: CamItem; n: number }) {
  // The defaults of this part: the drawing's, with its colour's count, width and height over them
  const drawing = useCam((s) => s.settings.tabs);
  const colors = useCam((s) => s.project?.colors);
  const defaults = useMemo(() => tabDefaultsOf(item, colors, drawing), [item, colors, drawing]);
  const placing = useCam((s) => s.placing === item.id);
  const [tooMany, setTooMany] = useState(false);
  // It opens where the button that opened it stood, and that button is gone with the tap. A row low in the list
  // would show nothing: where the head of the panel – its name and the way to close it – does not lie in the
  // visible part of the list, the panel is brought into view once. Where its head is in view nothing moves (the
  // tap on the box of the tabs must not take that box from under the finger). A passive effect on purpose: the row
  // has held its head in place in a layout effect of its own by then, and this goes on from there.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current;
    const head = el?.firstElementChild;
    const scroller = el?.closest<HTMLElement>('.panel-body');
    if (!el || !head || !scroller) return;
    const room = scroller.getBoundingClientRect();
    const at = head.getBoundingClientRect();
    // (the tabs of the properties window are sticky at the top of its body – `pinnedHeight` is 0 where nothing is –: what
    // lies under them is out of sight, and what is brought into view stops below them – the scroll margin of the targets)
    if (at.top < room.top + pinnedHeight(scroller) || at.bottom > room.bottom) {
      el.scrollIntoView?.({ block: 'nearest' });
    }
  }, []);
  const cam = useCam.getState();
  const spec = item.tabSpec;
  const { mode, avoidCorners } = tabValues(item, defaults);
  const manual = mode === 'manual';
  // The contours cut free without a tab, of all there are to hold (a grid has one per hole)
  const loose = looseContours(item, defaults);
  const closed = item.contours.filter((c) => c.closed).length;
  const differs = (own: number | undefined, usual: number) => own !== undefined && own !== usual;

  // (a field is named by its visible label – "Stegbreite (mm)", "Anzahl Stege" – as the browser always said it: it lay in a `Field`,
  // whose label gave the control its name; the group around the panel says whose they are)
  const own = (key: 'count' | 'width' | 'height', visible: string, usual: number, min: number) => ({
    label: { text: visible },
    value: spec?.[key],
    min,
    placeholder: mm(usual),
    onChange: (v: number | undefined) => cam.setTabs(item.id, { [key]: v }),
  });
  const dot = (key: 'width' | 'height', usual: number) =>
    differs(spec?.[key], usual) ? <Deviation recommended={mm(usual)} /> : null;

  return (
    <div
      ref={panel}
      className="cam-tabs"
      role="group"
      aria-label={t('cam.tabPanel', { n })}
      data-testid="cam-tabs"
      data-find="cam-tabs"
      data-mode={mode}
    >
      {/* The panel is open on demand only: it says whose it is and closes with one tap */}
      <div className="cam-tabs-head">
        <strong>{t('cam.tabPanel', { n })}</strong>
        <Button
          variant="outline"
          aria-label={t('cam.tabsCloseOf', { n })}
          data-testid="cam-tabs-close"
          onClick={cam.closeTabs}
        >
          {t('cam.tabsClose')}
        </Button>
      </div>
      <ChoiceRow word={t('camChrome.props.tabMode')}>
        <SegmentedControl role="group" aria-label={t('cam.tabMode', { n })}>
          <SegmentedControlItem
            pressed={!manual}
            data-testid="cam-tabs-auto"
            onClick={() => {
              setTooMany(false);
              cam.spreadTabs(item.id);
            }}
          >
            {t('cam.tabAuto')}
          </SegmentedControlItem>
          <SegmentedControlItem
            pressed={manual}
            data-testid="cam-tabs-manual"
            onClick={() => setTooMany(!cam.manualTabs(item.id))}
          >
            {t('cam.tabManual')}
          </SegmentedControlItem>
        </SegmentedControl>
      </ChoiceRow>
      <div className="cam-tabs-fields prop-list">
        {manual ? null : (
          <NumberRow
            {...own('count', t('cam.tabCountField'), defaults.count, TAB_LIMITS.count.min)}
            mark={
              differs(spec?.count, defaults.count) ? (
                <Deviation recommended={mm(defaults.count)} />
              ) : null
            }
          />
        )}
        {/* the width and the height of a tab belong together: one row, the unit once */}
        <NumberPair
          label={t('camChrome.props.tab')}
          unit="mm"
          name={`${t('camChrome.props.tab')} (mm)`}
          mark={
            <>
              {dot('width', defaults.width)}
              {dot('height', defaults.height)}
            </>
          }
          first={{
            ...own('width', t('cam.tabWidthField'), defaults.width, TAB_LIMITS.width.min),
            caption: t('camChrome.bar.sizeShort.w'),
          }}
          second={{
            ...own('height', t('cam.tabHeightField'), defaults.height, TAB_LIMITS.height.min),
            caption: t('camChrome.bar.sizeShort.h'),
          }}
        />
      </div>
      <p className="prop-note">{t('cam.tabNote')}</p>
      {/* Only the even spread is moved off the corners: places put by hand stay where they are put. The box is
          there in both modes – by hand it is closed with its reason – so that the way between the two modes does
          not push the buttons below it away from under the finger. */}
      <div className="prop-list" data-find="cam-tabs-avoid" data-testid="cam-tabs-avoid">
        <Reason reason={manual ? t('cam.tabAvoidByHand') : null} className="block w-full">
          <CheckRow
            word={t('cam.tabAvoid')}
            mark={
              spec?.avoidCorners !== undefined &&
              spec.avoidCorners !== (defaults.avoidCorners === true) ? (
                <Deviation
                  recommended={t(defaults.avoidCorners ? 'cam.tabAvoidOn' : 'cam.tabAvoidOff')}
                />
              ) : null
            }
            checked={avoidCorners}
            disabled={manual}
            aria-label={t('cam.tabAvoidOf', { n })}
            onCheckedChange={(on) => cam.setTabs(item.id, { avoidCorners: on })}
          />
        </Reason>
        <p className="prop-note">{t('cam.tabAvoidNote')}</p>
      </div>
      <div className="cam-tabs-actions">
        {manual ? (
          <Button
            variant="outline"
            pressed={placing}
            data-testid="cam-tabs-place"
            onClick={() => cam.setPlacing(placing ? null : item.id)}
          >
            {t('cam.tabPlace')}
          </Button>
        ) : null}
        <Button
          variant="outline"
          disabled={!manual}
          reason={t('cam.tabSpreadAuto')}
          data-testid="cam-tabs-spread"
          onClick={() => {
            setTooMany(false);
            cam.spreadTabs(item.id);
          }}
        >
          {t('cam.tabSpread')}
        </Button>
      </div>
      {manual && placing ? (
        <p className="prop-note" data-testid="cam-tabs-hint">
          {t('cam.tabPlaceHint', { max: TAB_LIMITS.places })}
        </p>
      ) : null}
      {tooMany ? (
        <Alert variant="warning" data-testid="cam-tabs-toomany">
          {t('cam.tabTooMany', { max: TAB_LIMITS.places })}
        </Alert>
      ) : null}
      {tabsMissing(item, defaults) ? (
        <Alert variant="warning" data-testid="cam-tabs-warning">
          {manual
            ? loose.length === closed
              ? t('cam.tabNone')
              : t('cam.tabSome', { n: loose.length, m: closed })
            : t('cam.tabZero')}
        </Alert>
      ) : null}
    </div>
  );
}
