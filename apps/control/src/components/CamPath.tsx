import { AUTO_HELIX_MIN_PATH, MIN_PECK, SPIRAL_MAX_STEPOVER } from '@lowrider/cam';
import { useMemo, type ReactNode } from 'react';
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
  ENTRY_CHOICES,
  entryChoice,
  helixRange,
  PATH_LIMITS,
  STRATEGIES,
  strategyChoice,
  takesEntry,
  takesPeck,
  type EntryChoice,
} from '../lib/camPath';
import { partsOf, type CamItem } from '../lib/camItems';
import { diameterOfItem, entryOf } from '../lib/camTools';
import { formatNumber, formatPlain } from '../lib/format';
import { useCam } from '../store/cam';
import { useCamCutters } from '../store/camTools';
import { useUi } from '../store/ui';
import { mm } from './camParts';
import { ChoiceRow, NumberRow } from './cam/PropFields';
import { Fold } from './Fold';
import { Button } from '../ui/button';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';

/**
 * How the one part that is selected is cut, where it has a choice: a pocket is entered automatically (the default: a
 * helix where one fits, else the ramp – `CamItem.entry`), by ramp, on a helix or straight down, and cleared in rings
 * (the default) or as a spiral (`CamItem.strategy`); a hole is drilled in one go or in steps (peck drilling, with or
 * without a retract that breaks the chip). Folded away until it is wanted – nothing here is needed every time – and open
 * again as it was left (`useUi.depth`). What a part does not have a choice in has no panel; every choice is one
 * step of undo and makes the toolpath anew.
 */
export function PathPanel({ item, n }: { item: CamItem; n: number }) {
  const open = useUi((s) => s.depth.camPath === 'more');
  const change = (next: boolean) => useUi.getState().setDepth('camPath', next ? 'more' : 'simple');
  // (the anchors are written out: the search's table is held against them in the sources)
  if (takesEntry(item.kind)) {
    return (
      <Fold
        title={t('cam.path.pocketTitle')}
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

/**
 * The smallest angle the library works with: a smaller one (a tool may name 0.1°) is cut at this, so the note says this
 * (`rampLength` and `helixShape` in `packages/cam/src/toolpath.ts` clamp to 0.5…89.9°, the library exports no constant;
 * `camPathPanel.test.tsx` holds it by comparing programs). From 90° on a ramp is no ramp: the cutter goes straight down.
 */
const RAMP_FLOOR = 0.5;
const STRAIGHT_DOWN = 90;

/** The sentence that says the angle in force and where it comes from, by source – the exact one and the "at most" of a helix */
const ANGLE = {
  tool: { exact: 'cam.path.angle.tool', atMost: 'cam.path.angle.toolAtMost' },
  drawing: { exact: 'cam.path.angle.drawing', atMost: 'cam.path.angle.drawingAtMost' },
} as const;

/**
 * What stands in the place of a note while another is shown: every note of the choice is laid in ONE grid cell, the chosen
 * one visible, so the place is as tall as the tallest note in the language and the width at hand – choosing never makes the
 * fold taller or shorter, and nothing below the choice moves. The notes that are not chosen are hidden (`visibility`) from
 * the eye, the pointer and assistive technology; only the chosen one has the test id.
 */
function NoteStack({
  chosen,
  notes,
  testId,
}: {
  chosen: string;
  /** The notes by choice; each is made knowing whether it is the one shown (its inner test ids belong to that one alone) */
  notes: Readonly<Record<string, (shown: boolean) => ReactNode>>;
  testId: string;
}) {
  return (
    <div className="prop-note-stack">
      {Object.entries(notes).map(([key, body]) => (
        <p
          key={key}
          className="prop-note"
          data-note={key}
          data-testid={key === chosen ? testId : undefined}
          aria-hidden={key === chosen ? undefined : true}
          data-hidden={key === chosen ? undefined : ''}
        >
          {body(key === chosen)}
        </p>
      ))}
    </div>
  );
}

/**
 * How a pocket is entered and how it is cleared. Two choices – the way in (Automatisch · Rampe · Helix · Gerade) and the way
 * of clearing (Ringe · Spirale) –, the width of the hole of a helix (always there, closed with its reason where the entry is
 * not a helix) and a short note for each choice in words. **The notes say the angle in force for THIS part's cutter** – read from
 * the cutter plan the program is made from, as a number and with where it comes from (the tool's own, or the drawing's under
 * "Erweitert") – and, for the spiral, what it asks of the pocket, and the stepover where it is above what the spiral takes.
 */
function Entering({ item, n }: { item: CamItem; n: number }) {
  const plan = useCamCutters();
  const cam = useCam.getState();
  // The cutter this part is cut with: the helix is held to its range, its angle and stepover are the ones in force
  const { angle, source, stepover } = entryOf(plan, item);
  const tool = diameterOfItem(plan, item);
  // The program made says it could not take the spiral for this part (an island, a ring of several loops): said once it is
  // known – the stepover is the one cause that is known before
  const refused = useCam((s) =>
    s.problems.some(
      (p) =>
        p.code === 'spiral-not-possible' &&
        s.project?.items.findIndex((i) => i.id === item.id) === p.row,
    ),
  );
  const entry = entryChoice(item);
  const strategy = strategyChoice(item);
  const range = helixRange(tool);
  const degrees = formatPlain(Math.max(RAMP_FLOOR, angle), 1);
  // (a ramp at 90° or more is cut straight down – the note says so instead of promising a ramp)
  const straight = angle >= STRAIGHT_DOWN;
  // "Winkel: 8° (vom Werkzeug)": the helix's own is an upper bound – it goes down in whole turns of at most a step each
  const said = (atMost: boolean) =>
    t(ANGLE[source][atMost ? 'atMost' : 'exact'], { angle: degrees });
  // At 90° a ramp is no ramp: the cutter goes straight down – for the ramp itself and for the automatic way where no helix fits
  const noteOf = (e: EntryChoice) =>
    straight && e === 'ramp'
      ? t('cam.path.rampStraightNote')
      : straight && e === 'auto'
        ? t('cam.path.autoStraightNote', { min: formatNumber(AUTO_HELIX_MIN_PATH * 4) })
        : t(`cam.path.${e}Note`, { min: formatNumber(AUTO_HELIX_MIN_PATH * 4) });
  const withAngle = (e: EntryChoice, atMost: boolean) => (shown: boolean) => (
    <>
      {noteOf(e)}{' '}
      <span className="block" data-testid={shown ? 'cam-entry-angle' : undefined}>
        {said(atMost)}
      </span>
    </>
  );
  // The stepover the pocket is cleared with, in percent of the cutter; above half of it the spiral is not offered
  const tooWide = stepover > SPIRAL_MAX_STEPOVER + 1e-9;
  return (
    <div className="contents">
      <ChoiceRow word={t('cam.path.entryTitle')} className="prop-row-stacked">
        <SegmentedControl role="group" aria-label={t('cam.path.entry', { n })}>
          {ENTRY_CHOICES.map((e) => (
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
      <NoteStack
        chosen={entry}
        testId="cam-entry-note"
        notes={{
          // (the angle line says the angle that is SET – the notes say where the ramp is steeper)
          auto: withAngle('auto', false),
          ramp: withAngle('ramp', false),
          helix: withAngle('helix', true),
          // (straight down has no angle)
          plunge: () => t('cam.path.plungeNote'),
        }}
      />
      {/* Always there, so no row moves with the choice: closed with its reason unless the entry is a helix (an automatic one takes its own width) */}
      <NumberRow
        key={`${item.id}helix`}
        label="cam.path.helixDiameter"
        value={entry === 'helix' ? item.helixDiameter : undefined}
        min={PATH_LIMITS.helixDiameter.min}
        placeholder={mm(range.usual)}
        disabled={entry !== 'helix'}
        reason={t('cam.path.helixNeedsHelix')}
        onChange={(v) => cam.setPath(item.id, { helixDiameter: v })}
      />
      <p className="prop-note" data-testid="cam-helix-note">
        {t('cam.path.helixDiameterNote', {
          usual: mm(range.usual),
          least: mm(range.least),
          most: mm(range.most),
        })}
      </p>
      <ChoiceRow
        word={t('cam.path.strategyTitle')}
        find="cam-path-strategy"
        className="prop-row-stacked prop-row-apart"
      >
        <SegmentedControl role="group" aria-label={t('cam.path.strategy', { n })}>
          {STRATEGIES.map((st) => (
            <SegmentedControlItem
              key={st}
              pressed={strategy === st}
              data-testid={`cam-strategy-${st}`}
              onClick={() => cam.setPath(item.id, { strategy: st })}
            >
              {t(`cam.path.strategies.${st}`)}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </ChoiceRow>
      <NoteStack
        chosen={
          strategy === 'spiral' && tooWide
            ? 'spiralWide'
            : strategy === 'spiral' && refused
              ? 'spiralBlocked'
              : strategy
        }
        testId="cam-strategy-note"
        notes={{
          rings: () => t('cam.path.ringsNote'),
          spiral: () => t('cam.path.spiralNote', { max: formatNumber(SPIRAL_MAX_STEPOVER * 100) }),
          // Said BEFORE the program is made, in the place of the note of the spiral (a third line in the same room would make
          // the fold taller): where the stepover is over half the cutter the library clears the pocket in rings
          // …or, once the program is made, because the pocket has an island or a narrow neck (the library says one thing for both)
          spiralBlocked: () => t('cam.path.spiralBlocked'),
          spiralWide: (shown) => (
            <span data-testid={shown ? 'cam-strategy-wide' : undefined}>
              {t('cam.path.spiralTooWide', {
                stepover: formatPlain(stepover * 100, 1),
                max: formatNumber(SPIRAL_MAX_STEPOVER * 100),
              })}
            </span>
          ),
        }}
      />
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
