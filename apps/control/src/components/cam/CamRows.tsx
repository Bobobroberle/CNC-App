import type { Matrix } from '@lowrider/cam';
import { memo, useLayoutEffect, useRef } from 'react';
import { t } from '../../i18n';
import { rowSummary } from '../../lib/camBar';
import { colorOf, effective } from '../../lib/camGroups';
import { isSelected } from '../../lib/camItems';
import { wishedPlace } from '../../lib/camOrder';
import { useCam, type CamItem } from '../../store/cam';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { Label } from '../../ui/label';
import { ColorPill } from '../CamColors';
import { describeItem } from '../camParts';
import { Icon } from '../Icon';

/**
 * The mark of a part that has a place of its own among the parts cut the same way. What it says is where the
 * program really cuts the part (`place`, from the program that was made) – "Nr. 2". Where that is not the place
 * that was asked for (`wish`: an order the library cannot keep, a number several parts share) the mark says both
 * in words, and a part that is not cut at all (hidden, a cutter too large for it) says only the wish – a number
 * of the wish must never stand for a place the program does not have. One line, never taller than the row.
 */
function OrderBadge({ wish, place }: { wish: number; place: number | undefined }) {
  const [text, label] =
    place === undefined
      ? [t('cam.order.badgeIdle', { w: wish }), t('cam.order.badgeIdleLabel', { w: wish })]
      : place === wish
        ? [t('cam.order.badge', { n: place }), t('cam.order.badgeLabel', { n: place })]
        : [
            t('cam.order.badgeWish', { n: place, w: wish }),
            t('cam.order.badgeWishLabel', { n: place, w: wish }),
          ];
  return (
    <span className="cam-order-badge" data-testid="cam-order-badge" title={label}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * Whether a row has to be drawn again for a new `item`: not where only the place changed of a part that the row names by its
 * sketch or its words – moved, turned, mirrored (a part dragged with 200 others made all 200 rows draw again for every step
 * of the finger, 70 ms). A part that is named by its contours (an imported one) draws again for every change: its size
 * is in them. Everything else is compared as it stands, so a field the row shows can never be missed.
 */
export function sameRow(a: { item: CamItem; n: number }, b: { item: CamItem; n: number }): boolean {
  if (a.n !== b.n) return false;
  if (a.item === b.item) return true;
  if (a.item.sketch === undefined && a.item.text === undefined) return false;
  if (a.item.contours.length !== b.item.contours.length) return false;
  // A mirrored part turns its contours the other way round: what the row reads of their corners is looked at again
  const mirrored = (m: Matrix) => m.a * m.d - m.b * m.c < 0;
  if (mirrored(a.item.placement) !== mirrored(b.item.placement)) return false;
  const keys = new Set([...Object.keys(a.item), ...Object.keys(b.item)]);
  for (const key of keys) {
    if (key === 'placement' || key === 'contours') continue;
    if (a.item[key as keyof CamItem] !== b.item[key as keyof CamItem]) return false;
  }
  return true;
}

/**
 * One thing of the drawing in the list of the parts window: the box that takes it in or out of the selection, its name,
 * its colour, its place in the order of the cuts, the eye – and under them how it is cut, in words, which is a way to
 * select it as the name is. The rest of what a part has (its side, its tabs, the way round, the relief, its own
 * cutter) is in the options block of the properties window (`PartOptions`), so every row is as tall as the next and
 * selecting never changes one.
 */
export const ItemRow = memo(function ItemRow({ item, n }: { item: CamItem; n: number }) {
  const selected = useCam((s) => isSelected(item, s.selected));
  // A tap on the one selected part lets go of it; from "everything" it picks this part.
  const alone = useCam((s) => s.selected === item.group);
  // The eye: a hidden part is not cut and out of reach on the table; its row is set apart (dashed, a word), never faded and never smaller
  const hidden = item.hidden === true;
  const settings = useCam((s) => s.settings);
  // What its colour (`lib/camGroups.ts`) sets: the values the summary shows where the part has none of its own
  const colors = useCam((s) => s.project?.colors);
  const color = colorOf(item);
  // Where the program cuts it among the parts cut the same way (none: it is not cut – hidden, too large …)
  // (its number only: the place is a new object with every program, and a row must not draw again for that)
  const cutPlace = useCam((s) => s.cutOrder[item.id]?.n);
  // … and where its number asks to be cut: the number is a key to sort by, so it is compared by its place among the
  // numbered parts of the rank, never as it stands (a gap in the numbers is no wish for a later place)
  const wish = useCam((s) =>
    item.seq === undefined || !s.project
      ? undefined
      : wishedPlace(item, s.project.items, s.cutOrder),
  );
  const cam = useCam.getState();
  // What the row says of how the part is cut (the bar edits it)
  const summary = rowSummary(item, colors, settings);
  // The box is tapped where it is, again and again. What grows or shrinks around it with the selection or with the eye
  // must not take the row from under the finger: after the change it goes back to where it was on the screen. Measured,
  // not guessed – no browser keeps it (Safari has no scroll anchoring). (The window the list lies in no longer changes
  // with the selection – the properties are in a window of their own –, so this has little to do; it goes with the rest
  // of the panel's hold in S3.5.)
  const head = useRef<HTMLDivElement>(null);
  const was = useRef<number | null>(null);
  useLayoutEffect(() => {
    const top = was.current;
    was.current = null;
    const el = head.current;
    const scroller = el?.closest<HTMLElement>('.panel-body');
    if (top === null || !el || !scroller) return;
    const by = el.getBoundingClientRect().top - top;
    // Assigned, not `scrollTo({ behavior: 'instant' })`: an older Safari knows only 'auto' and 'smooth' there and
    // throws – and nothing in the app's styles makes a scroll smooth, so the assignment is at once
    if (Math.abs(by) > 0.5) scroller.scrollTop += by;
  }, [selected, alone, hidden, item.kind, item.toolId]);
  const hold = () => {
    was.current = head.current?.getBoundingClientRect().top ?? null;
    // A tap that changes nothing here must not leave the mark for the next change
    requestAnimationFrame(() => (was.current = null));
  };
  const pick = () => {
    hold();
    cam.toggleSelect(item.group);
  };
  // The name and the words under it are the same tap: select this part, or let go of it where it is the one selected
  const choose = () => {
    hold();
    cam.select(alone ? null : item.group);
  };
  return (
    <li className={`cam-row${selected ? ' selected' : ''}${hidden ? ' hidden-part' : ''}`}>
      <div className="cam-head" ref={head}>
        {/* Takes the part's group into the selection or out of it – the way to add to a selection by touch: a tap on the
            table selects alone and a frame replaces it (Shift/Ctrl add, on a computer) */}
        <Label className="cam-pick" data-testid="cam-pick">
          <Checkbox checked={selected} aria-label={t('cam.pick', { n })} onCheckedChange={pick} />
        </Label>
        <button
          type="button"
          className="cam-name"
          title={`${n}. ${describeItem(item)}`}
          aria-pressed={selected}
          onClick={choose}
        >
          {n}. {describeItem(item)}
        </button>
        {/* The colour group: a mark of a fixed size, the letter in the text colour – it changes no height */}
        {color !== undefined ? <ColorPill id={color} /> : null}
        {hidden ? <span className="cam-state">{t('cam.hide.state')}</span> : null}
        {/* A part with a place of its own among the parts cut the same way. The number is where the program really cuts
            it (read from the program that was made); where that is not the place that was asked for – a wish that
            lies inside a contour, numbers shared – the wish is said beside it, in words */}
        {wish !== undefined ? <OrderBadge wish={wish} place={cutPlace} /> : null}
        <Button
          variant="outline"
          size="icon"
          aria-label={t(hidden ? 'cam.hide.showOf' : 'cam.hide.hideOf', { n })}
          title={t(hidden ? 'cam.hide.showOf' : 'cam.hide.hideOf', { n })}
          data-find="cam-hide"
          data-testid="cam-eye"
          onClick={() => {
            hold();
            cam.setHidden(item.id, !hidden);
          }}
        >
          <Icon name={hidden ? 'eyeOff' : 'eye'} size={22} />
        </Button>
      </div>
      {/* How the part is cut, in words: the kind and the depth are edited in the bar at the top (for the part selected –
          this line is a way to select it, the same tap as the name). A slot of one height whatever it says: nothing
          here moves with the kind or the depth. */}
      <button
        type="button"
        className="cam-summary"
        data-testid="cam-summary"
        data-kind={item.kind}
        title={summary}
        onClick={choose}
      >
        {summary}
      </button>
      <Button
        variant="outline"
        size="sm"
        aria-label={t('cam.remove', { n })}
        onClick={() => cam.removeItem(item.id)}
      >
        ×
      </Button>
    </li>
  );
}, sameRow);
