import { MIN_PECK } from '@lowrider/cam';
import { useMemo } from 'react';
import { t } from '../i18n';
import {
  groupPlaces,
  hasOrder,
  isCutKind,
  movedGroupSeqs,
  rankKey,
  splitRanks,
  type CutPlace,
  type GroupPlace,
} from '../lib/camOrder';
import {
  ENTRIES,
  helixRange,
  PATH_LIMITS,
  takesEntry,
  takesPeck,
  type Entry,
} from '../lib/camPath';
import { partsOf, type CamItem } from '../lib/camItems';
import { formatNumber } from '../lib/format';
import { useCam } from '../store/cam';
import { useCamCutters, useItemDiameter } from '../store/camTools';
import { useUi } from '../store/ui';
import { mm } from './camParts';
import { ChoiceRow, NumberRow } from './cam/PropFields';
import { Fold } from './Fold';
import { Button } from '../ui/button';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';

/**
 * How the one part that is selected is cut, where it has a choice: a pocket is entered by ramp (as ever), on a
 * helix or straight down; a hole is drilled in one go or in steps (peck drilling, with or without a retract
 * that breaks the chip). Folded away until it is wanted – nothing here is needed every time – and open again
 * as it was left (`useUi.depth`). What a part does not have a choice in has no panel; every choice is one
 * step of undo and makes the toolpath anew.
 */
export function PathPanel({ item, n }: { item: CamItem; n: number }) {
  const open = useUi((s) => s.depth.camPath === 'more');
  const change = (next: boolean) => useUi.getState().setDepth('camPath', next ? 'more' : 'simple');
  // (the anchors are written out: the search's table is held against them in the sources)
  if (takesEntry(item.kind)) {
    return (
      <Fold
        title={t('cam.path.entryTitle')}
        find="cam-path-entry"
        testId="cam-path"
        open={open}
        onOpenChange={change}
        bodyClassName="prop-fold"
      >
        <Entering item={item} n={n} />
      </Fold>
    );
  }
  if (takesPeck(item.kind)) {
    return (
      <Fold
        title={t('cam.path.peckTitle')}
        find="cam-path-peck"
        testId="cam-path"
        open={open}
        onOpenChange={change}
        bodyClassName="prop-fold"
      >
        <Drilling item={item} />
      </Fold>
    );
  }
  return null;
}

/** How a pocket is entered: the three ways, what each means, and for the helix the width of its hole. */
function Entering({ item, n }: { item: CamItem; n: number }) {
  // The cutter this part is cut with: the helix is held to its range
  const tool = useItemDiameter(item);
  const cam = useCam.getState();
  const entry: Entry = item.entry ?? 'ramp';
  const range = helixRange(tool);
  return (
    <div className="contents">
      <ChoiceRow word={t('cam.path.entryTitle')}>
        <SegmentedControl role="group" aria-label={t('cam.path.entry', { n })}>
          {ENTRIES.map((e) => (
            <SegmentedControlItem
              key={e}
              pressed={entry === e}
              data-testid={`cam-entry-${e}`}
              onClick={() => cam.setPath(item.id, { entry: e })}
            >
              {t(`cam.path.entries.${e}`)}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </ChoiceRow>
      <p className="prop-note" data-testid="cam-entry-note">
        {t(`cam.path.${entry}Note`)}
      </p>
      {entry === 'helix' ? (
        <>
          <NumberRow
            key={`${item.id}helix`}
            label="cam.path.helixDiameter"
            value={item.helixDiameter}
            min={PATH_LIMITS.helixDiameter.min}
            placeholder={mm(range.usual)}
            onChange={(v) => cam.setPath(item.id, { helixDiameter: v })}
          />
          <p className="prop-note" data-testid="cam-helix-note">
            {t('cam.path.helixDiameterNote', {
              usual: mm(range.usual),
              least: mm(range.least),
              most: mm(range.most),
            })}
          </p>
        </>
      ) : null}
    </div>
  );
}

/** How a hole is drilled: in one go, or in steps – with the retract between them, which breaks the chip. */
function Drilling({ item }: { item: CamItem }) {
  const cam = useCam.getState();
  return (
    <div className="contents">
      <div className="contents">
        <NumberRow
          key={`${item.id}peck`}
          label="cam.path.peck"
          value={item.peck}
          min={PATH_LIMITS.peck.min}
          placeholder={t('cam.path.off')}
          onChange={(v) => cam.setPath(item.id, { peck: v })}
        />
        <NumberRow
          key={`${item.id}retract`}
          label="cam.path.peckRetract"
          value={item.peckRetract}
          min={PATH_LIMITS.peckRetract.min}
          placeholder={t('cam.path.fullRetract')}
          disabled={item.peck === undefined}
          reason={t('cam.path.peckRetractNeedsPeck')}
          onChange={(v) => cam.setPath(item.id, { peckRetract: v })}
        />
      </div>
      <p className="prop-note" data-testid="cam-peck-note">
        {t('cam.path.peckNote', { min: formatNumber(MIN_PECK, 2) })}
      </p>
    </div>
  );
}

/**
 * Where the selected part comes among the parts cut the same way – "Schnitt 2 von 5 (Bohrungen)", read from the
 * program that was made – and the way to move it one place earlier or later, to give it back to the route
 * (Automatisch) or to take every number away. The kinds follow each other as always and what lies inside a
 * contour is cut before it: the hint says so, and a wish that would break it is told as a note below.
 * `single` is the one part that is selected; `group` is the group, when the selection is exactly ONE group of
 * several parts: that group is one block of the order (`GroupBlock`), moved as a whole.
 */
export function OrderPanel({
  single,
  group,
  place,
}: {
  single: CamItem | null;
  group: number | null;
  place: CutPlace | undefined;
}) {
  const open = useUi((s) => s.depth.camOrder === 'more');
  const items = useCam((s) => s.project?.items);
  const cam = useCam.getState();
  const numbered = items?.filter((i) => i.seq !== undefined).length ?? 0;
  const mine = single && isCutKind(single.kind) ? single : null;
  // Nothing to say: no part to place and nothing numbered
  if (!mine && group === null && !(items && hasOrder(items))) return null;
  return (
    <Fold
      title={t('cam.order.title')}
      find="cam-order"
      testId="cam-order"
      open={open}
      onOpenChange={(next) => useUi.getState().setDepth('camOrder', next ? 'more' : 'simple')}
      bodyClassName="prop-fold"
    >
      <div className="contents">
        {mine ? (
          <>
            <p className="tabular-nums" data-testid="cam-order-place">
              {place
                ? t('cam.order.place', {
                    n: place.n,
                    m: place.of,
                    kind: t(`cam.order.kinds.${place.kind}`),
                  })
                : t('cam.order.none')}
            </p>
            <div className="prop-buttons">
              <Button
                variant="outline"
                aria-label={t('cam.order.earlierLabel')}
                disabled={!place || place.n === 1}
                reason={place ? t('cam.order.first') : t('cam.order.none')}
                data-testid="cam-order-earlier"
                onClick={() => cam.moveInOrder(mine.id, -1)}
              >
                {t('cam.order.earlier')}
              </Button>
              <Button
                variant="outline"
                aria-label={t('cam.order.laterLabel')}
                disabled={!place || place.n === place.of}
                reason={place ? t('cam.order.last') : t('cam.order.none')}
                data-testid="cam-order-later"
                onClick={() => cam.moveInOrder(mine.id, 1)}
              >
                {t('cam.order.later')}
              </Button>
              <Button
                variant="outline"
                aria-label={t('cam.order.autoLabel')}
                disabled={mine.seq === undefined}
                reason={t('cam.order.noNumber')}
                data-testid="cam-order-auto"
                onClick={() => cam.clearOrder(mine.id)}
              >
                {t('cam.order.auto')}
              </Button>
            </div>
          </>
        ) : group !== null && open ? (
          // (made only while the fold is open: the places and the ranks it reads are worked out from every part of the
          // drawing, and a raster of 600 parts that is dragged would do that for every frame behind a closed fold)
          <GroupBlock group={group} />
        ) : null}
        <p className="prop-note">{t('cam.order.hint')}</p>
        {/* Always there while the panel is (closed, with its reason, where no part has a number): the first number
            must not make the card taller and push the list below it away – the order is changed with the finger here */}
        <div className="flex flex-col gap-2">
          <p className="text-sm" data-testid="cam-order-counted">
            {numbered > 0 ? t('cam.order.counted', { n: numbered }) : t('cam.order.countedNone')}
          </p>
          <Button
            variant="outline"
            disabled={numbered === 0}
            reason={t('cam.order.noNumbers')}
            data-testid="cam-order-reset"
            onClick={() => cam.clearOrder()}
          >
            {t('cam.order.reset')}
          </Button>
        </div>
      </div>
    </Fold>
  );
}

/** The kind of cut a line is about – with the side where the group is cut on both sides in that kind */
function kindOf(line: GroupPlace, sideToo: boolean): string {
  const kind = t(`cam.order.kinds.${line.kind}`);
  return sideToo ? `${kind}, ${t(`cam.order.sides.${line.side}`)}` : kind;
}

/** "Schnitt 3–22 von 40 (Bohrungen)": where a group is cut in one rank – one place where it has one cut part there */
function groupLine(line: GroupPlace, sideToo: boolean): string {
  const named = kindOf(line, sideToo);
  return line.first === line.last
    ? t('cam.order.place', { n: line.first, m: line.of, kind: named })
    : t('cam.order.groupPlace', { a: line.first, b: line.last, m: line.of, kind: named });
}

/**
 * The order of the cuts for ONE group of several parts: the group is one block. One line for every kind of cut it
 * has parts in – "Schnitt a–b von m (Bohrungen)", read from the places of the program that was made – and
 * "Früher" / "Später" / "Automatisch" for the whole block. Whether a button may act is asked of the same function
 * the store writes the numbers with (`movedGroupSeqs`), so a button is never open for a move that is not made.
 * **Where the group's parts in one kind of cut are cut with more than one cutter** the library cuts that kind cutter by cutter
 * (a part with another cutter comes after the tool change, whatever its number), so no move closes the block up there: the panel
 * says so (`groupCutters`, naming those kinds) instead of promising a block (`groupNote`) and does not offer "the next move
 * closes it up" (`groupApart`) for them – the lines of the places stay what the program really does.
 */
function GroupBlock({ group }: { group: number }) {
  const items = useCam((s) => s.project?.items);
  const cutOrder = useCam((s) => s.cutOrder);
  const cam = useCam.getState();
  const parts = useMemo(
    () => partsOf(items ?? []).filter((i) => i.group === group),
    [items, group],
  );
  const lines = useMemo(() => groupPlaces(cutOrder, parts), [cutOrder, parts]);
  const canEarlier = useMemo(
    () => movedGroupSeqs(items ?? [], cutOrder, group, -1) !== null,
    [items, cutOrder, group],
  );
  const canLater = useMemo(
    () => movedGroupSeqs(items ?? [], cutOrder, group, 1) !== null,
    [items, cutOrder, group],
  );
  const numbered = parts.some((i) => i.seq !== undefined);
  // Where the parts of the group are cut with more than one cutter the library cuts them in the order of the cutters, whatever
  // their numbers: the block cannot be closed up there, and the panel says so instead of promising it
  const plan = useCamCutters();
  const split = useMemo(
    () => splitRanks(parts, cutOrder, (i) => plan.of.get(i.id)),
    [parts, cutOrder, plan],
  );
  const splitLines = lines.filter((l) => split.has(rankKey(l)));
  const sideToo = (line: GroupPlace) => lines.some((l) => l !== line && l.kind === line.kind);
  return (
    <>
      <div className="flex flex-col gap-2" data-testid="cam-order-group-places">
        {lines.length > 0 ? (
          lines.map((line) => (
            <p
              key={`${line.kind}/${line.side}`}
              className="tabular-nums"
              data-testid="cam-order-group-place"
              data-kind={line.kind}
              data-side={line.side}
            >
              {/* (the side stands with the kind only where the group is cut on both sides in it) */}
              {groupLine(line, sideToo(line))}
            </p>
          ))
        ) : (
          <p className="tabular-nums" data-testid="cam-order-group-place">
            {t('cam.order.groupNone')}
          </p>
        )}
      </div>
      <div className="prop-buttons">
        <Button
          variant="outline"
          aria-label={t('cam.order.groupEarlierLabel')}
          disabled={!canEarlier}
          reason={lines.length > 0 ? t('cam.order.groupFirst') : t('cam.order.groupNone')}
          data-testid="cam-order-group-earlier"
          onClick={() => cam.moveGroupInOrder(group, -1)}
        >
          {t('cam.order.earlier')}
        </Button>
        <Button
          variant="outline"
          aria-label={t('cam.order.groupLaterLabel')}
          disabled={!canLater}
          reason={lines.length > 0 ? t('cam.order.groupLast') : t('cam.order.groupNone')}
          data-testid="cam-order-group-later"
          onClick={() => cam.moveGroupInOrder(group, 1)}
        >
          {t('cam.order.later')}
        </Button>
        <Button
          variant="outline"
          aria-label={t('cam.order.groupAutoLabel')}
          disabled={!numbered}
          reason={t('cam.order.groupNoNumber')}
          data-testid="cam-order-group-auto"
          onClick={() => cam.clearGroupOrder(group)}
        >
          {t('cam.order.auto')}
        </Button>
      </div>
      {splitLines.length === 0 ? (
        <p className="prop-note">{t('cam.order.groupNote')}</p>
      ) : (
        // (what is true there instead of the promise of a block: the parts that another cutter cuts wait for the tool change)
        <p className="prop-note" data-testid="cam-order-group-cutters">
          {t('cam.order.groupCutters', {
            kind: splitLines.map((l) => kindOf(l, sideToo(l))).join(', '),
          })}
        </p>
      )}
      {/* (below the buttons, so none moves when it comes: the parts of the group are cut apart – a part was moved in between.
          Not where the cutters keep them apart: a move cannot close that up, the note above says why) */}
      {lines.some((l) => !split.has(rankKey(l)) && l.last - l.first + 1 !== l.count) ? (
        <p className="prop-note" data-testid="cam-order-group-apart">
          {t('cam.order.groupApart')}
        </p>
      ) : null}
    </>
  );
}
