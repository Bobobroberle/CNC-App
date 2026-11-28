import { useEffect, useRef, type RefObject } from 'react';
import { holdCount } from '../lib/holds';
import { pointersDown } from '../lib/pointers';
import {
  revealDecision,
  type RevealCase,
  type RevealGeometry,
  type RevealSheet,
} from '../lib/camReveal';
import { useCam } from '../store/cam';
import { pinnedHeight } from './usePinned';

/**
 * Where the card of the selection lies, read from the page: the scroller (`.panel-body`), what is pinned above its
 * content, the title row of the card and its first row of fields (marked `data-reveal="title"` and `"fields"` – for
 * a text the block of its words, else the measures). Null where the card is not there.
 */
function geometryOf(root: HTMLElement, scroller: HTMLElement): RevealGeometry | null {
  const card = root.querySelector<HTMLElement>('[data-reveal="card"]');
  const title = card?.querySelector<HTMLElement>('[data-reveal="title"]');
  if (!card || !title) return null;
  const span = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  };
  const first = card.querySelector('[data-reveal="fields"] [data-slot="field"]');
  const room = scroller.getBoundingClientRect();
  return {
    room: { top: room.top, bottom: room.bottom },
    pinned: pinnedHeight(scroller),
    title: span(title),
    field: first ? span(first) : null,
  };
}

/** The rest of the bottom sheet the panel lies in, or null where it is a column beside the picture */
function sheetOf(scroller: HTMLElement): RevealSheet {
  const level = scroller.closest('[data-slot="sheet"]')?.getAttribute('data-level');
  return level === 'peek' || level === 'half' || level === 'full' ? level : null;
}

/**
 * The panel's side of "a gesture on the table ended and left another selection" (`requestReveal`, only `TableView`
 * asks): when the request counter changes, the case is read and `revealDecision` says whether the panel scrolls –
 * by assigning `scrollTop`. A card that comes later (the panel is shown again, the series flow closes) never answers
 * for a request made before it was there: the counter is read as it is on mount.
 */
export function useCamReveal(root: RefObject<HTMLElement | null>, seriesOpen: boolean): void {
  const tick = useCam((s) => s.revealTick);
  const seen = useRef(tick);
  useEffect(() => {
    if (tick === seen.current) return;
    seen.current = tick;
    const el = root.current;
    const scroller = el?.closest<HTMLElement>('.panel-body');
    if (!el || !scroller) return;
    const now: RevealCase = {
      origin: 'table',
      selected: useCam.getState().selected,
      holds: holdCount(),
      fingers: pointersDown('other'),
      panelTouched: pointersDown('panel') > 0,
      sheet: sheetOf(scroller),
      tableDown: pointersDown('table') > 0,
      shown: !seriesOpen,
      geometry: geometryOf(el, scroller),
    };
    const decision = revealDecision(now);
    // (assigned: an older Safari knows only 'auto' and 'smooth' for `scrollTo`, and nothing here is to be smooth)
    if (decision.reveal) scroller.scrollTop += decision.by;
  }, [tick, root, seriesOpen]);
}
