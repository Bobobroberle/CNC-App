import { tidySketch, type Radii, type Sketch } from '@lowrider/cam';
import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { EDGES, unitsOf, type Axis, type Edge, type Spread } from '../lib/camArrange';
import { frameAngle, frameSize, selectionFrame } from '../lib/camEdit';
import { isSelected, itemsBounds, partsOf, type CamItem } from '../lib/camItems';
import { drawn, measureRows, withMeasure, type Measure } from '../lib/camMeasures';
import { defaultNestGap } from '../lib/camNest';
import { useCam } from '../store/cam';
import { useCamCutters } from '../store/camTools';
import { widestCutter } from '../lib/camTools';
import { useUi } from '../store/ui';
import { useWorkshop } from '../store/workshop';
import { describeItem, describeGroup, mm } from './camParts';
import { Icon, type IconName } from './Icon';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { SymbolButton } from '../ui/name-hint';
import { PropSection, SymbolGrid } from '../ui/prop-row';
import { CheckRow, GridButton, NumberPair, NumberRow, type NumberRowProps } from './cam/PropFields';
import { PartOptions } from './cam/PartOptions';
import { Fold } from './Fold';
import { OrderPanel, PathPanel } from './CamPath';
import { ColorSelect } from './CamColors';
import { CamRaster } from './CamRaster';
import { TextBlock } from './CamText';

/** The six ways to align, in the order of the buttons: the horizontal three, then the vertical three. */
const EDGE_ICONS: Record<Edge, IconName> = {
  left: 'alignLeft',
  centre: 'alignCentre',
  right: 'alignRight',
  top: 'alignTop',
  middle: 'alignMiddle',
  bottom: 'alignBottom',
};

/** The four ways to spread: along each axis, equal room or equal middles. */
const SPREADS: { axis: Axis; mode: Spread; icon: IconName }[] = [
  { axis: 'h', mode: 'gaps', icon: 'spreadH' },
  { axis: 'h', mode: 'centres', icon: 'centresH' },
  { axis: 'v', mode: 'gaps', icon: 'spreadV' },
  { axis: 'v', mode: 'centres', icon: 'centresV' },
];

/** What a button with an icon says: the icon, then the word. */
const withIcon = (icon: IconName, text: string) => (
  <span className="with-icon">
    <Icon name={icon} size={20} /> {text}
  </span>
);

/**
 * Aligning and spreading what is selected, as in a drawing program: the units are the groups, each rigid.
 * Aligned to the whole box of the selection (the part that lies furthest out stays); spread along an axis
 * with the two outermost staying. Each button is one step of undo – a grid of symbols, six to align and four to spread
 * (their names are the long words, the symbols are Lucide's align family and this app's own distribute glyphs – equal gaps
 * against equal centres –; with the labels on the short word stands beside them), one line under each grid saying what it
 * does, and the whole sentences – what stays, what a group counts as, what nesting leaves out – in the fold "Hinweise" at the
 * section's end (closed until opened once).
 */
function AlignPanel({ units, nest }: { units: number; nest: NestFields }) {
  const cam = useCam.getState();
  // Open until it is folded once, and then as it was left: it shows and goes with the selection, so what was
  // chosen must not come back at every new one (the depth of the drawing's area, `useUi.depth`)
  const open = useUi((s) => (s.depth.camAlign ?? 'more') !== 'simple');
  // The whole sentences of the section stand under "Hinweise" at its end, closed until opened once (and then as it was left)
  const notesOpen = useUi((s) => s.depth.camAlignNotes === 'more');
  const twoSided = useCam((s) => s.project?.twoSided != null);
  return (
    <Fold
      title={t('cam.align.title')}
      find="cam-align"
      testId="cam-align"
      open={open}
      onOpenChange={(next) => useUi.getState().setDepth('camAlign', next ? 'more' : 'simple')}
      bodyClassName="prop-fold"
    >
      <div className="contents">
        <SymbolGrid label={t('camChrome.props.align')}>
          {EDGES.map((edge) => (
            <GridButton
              key={edge}
              icon={EDGE_ICONS[edge]}
              name={t(`cam.align.${edge}Label`)}
              word={t(`cam.align.${edge}`)}
              onClick={() => cam.align(edge)}
            />
          ))}
        </SymbolGrid>
        <p className="prop-note" data-testid="cam-align-short">
          {t('cam.align.short')}
        </p>
        <PropSection>{t('cam.align.spreadTitle')}</PropSection>
        <SymbolGrid label={t('cam.align.spreadTitle')}>
          {SPREADS.map(({ axis, mode, icon }) => (
            <GridButton
              key={`${axis}${mode}`}
              icon={icon}
              disabled={units < 3}
              reason={t('cam.align.needThree')}
              name={t(`cam.align.spread.${axis}.${mode}Label`)}
              word={t(`cam.align.spread.${axis}.${mode}`)}
              onClick={() => cam.distribute(axis, mode)}
            />
          ))}
        </SymbolGrid>
        <p className="prop-note" data-testid="cam-spread-short">
          {t('cam.align.spreadShort')}
        </p>
        <NestPanel {...nest} />
        {/* What the three sections say beyond their one line each – before it stood open, 16 lines of it in the window */}
        <Fold
          title={t('cam.align.notes')}
          testId="cam-align-notes"
          open={notesOpen}
          onOpenChange={(next) =>
            useUi.getState().setDepth('camAlignNotes', next ? 'more' : 'simple')
          }
          bodyClassName="prop-fold"
        >
          <div className="contents">
            <p className="prop-note" data-testid="cam-align-hint">
              {t('cam.align.hint', { n: units })}
            </p>
            <p className="prop-note" data-testid="cam-spread-hint">
              {t('cam.align.spreadHint')}
            </p>
            <p className="prop-note" data-testid="cam-nest-hint">
              {t('cam.nest.hint')}
            </p>
            {twoSided ? <p className="prop-note">{t('cam.nest.twoSided')}</p> : null}
          </div>
        </Fold>
      </div>
    </Fold>
  );
}

/** What is typed for "Verschachteln": kept by the card of the selection, so it stays while the selection changes */
interface NestFields {
  /** The room between parts, mm; undefined is the default (the cutter and 2 mm) */
  gap: number | undefined;
  setGap(v: number | undefined): void;
  rotate: boolean;
  setRotate(on: boolean): void;
}

/**
 * "Verschachteln": the selected parts packed onto the entered stock by their boxes (`store/cam.ts` `nest`). The
 * button needs the stock (the Job room) and says so where it has none. What it did stands under it – in the
 * card, not a toast – for as long as the drawing and the selection are as it left them; "Rückgängig" is the
 * ordinary undo. The words are plain about what it is: boxes, no interlocking.
 */
function NestPanel({ gap, setGap, rotate, setRotate }: NestFields) {
  const cam = useCam.getState();
  const stock = useWorkshop((s) => s.setup.stock);
  // The gap leaves room for the widest cutter of the program
  const tool = widestCutter(useCamCutters());
  const items = useCam((s) => s.project?.items);
  const selected = useCam((s) => s.selected);
  const report = useCam((s) => s.nested);
  const shown =
    report && report.items === items && JSON.stringify(report.selected) === JSON.stringify(selected)
      ? report
      : null;
  const placed = shown?.placed.length ?? 0;
  const unplaced = shown?.unplaced ?? [];
  const overlapped = shown?.overlapped ?? [];
  const answer = useRef<HTMLDivElement>(null);
  return (
    <>
      <PropSection>{t('cam.nest.title')}</PropSection>
      <p className="prop-note" data-testid="cam-nest-short">
        {t('cam.nest.short')}
      </p>
      <NumberRow
        label="cam.nest.gap"
        value={gap}
        placeholder={mm(defaultNestGap(tool))}
        onChange={setGap}
      />
      <CheckRow
        word={t('cam.nest.rotate')}
        checked={rotate}
        data-testid="cam-nest-rotate"
        onCheckedChange={(on) => setRotate(on)}
      />
      <Button
        variant="outline"
        data-find="cam-nest"
        data-testid="cam-nest"
        disabled={!stock}
        reason={t('cam.nest.needStock')}
        onClick={() => {
          cam.nest({ gap, rotate });
          // The answer stands below the button, where the panel may end: brought into view once, by this tap (not
          // by showing it again with another selection – that would take a ticked row from under the finger)
          requestAnimationFrame(() => answer.current?.scrollIntoView?.({ block: 'nearest' }));
        }}
      >
        {withIcon('nest', t('cam.nest.button'))}
      </Button>
      {shown ? (
        <div
          ref={answer}
          className="flex flex-col gap-1 text-sm"
          role="status"
          data-testid="cam-nest-result"
          data-nest-placed={shown.placed.length}
          data-nest-moved={shown.moved}
          data-nest-unplaced={JSON.stringify(unplaced)}
          data-nest-overlapped={JSON.stringify(overlapped)}
        >
          {placed > 0 ? (
            <p>
              {shown.moved === 0
                ? t('cam.nest.nothingMoved')
                : placed === 1
                  ? t('cam.nest.placedOne')
                  : t('cam.nest.placedMany', { n: placed })}
            </p>
          ) : null}
          {shown.riders > 0 ? <p>{t('cam.nest.riders', { n: shown.riders })}</p> : null}
          {placed > 0 ? (
            <p className="text-muted-foreground">
              {t('cam.nest.used', { p: Math.round(shown.used * 100) })}
            </p>
          ) : null}
          {unplaced.length > 0 ? (
            <Alert variant="warning" data-testid="cam-nest-unplaced">
              {t(unplaced.length === 1 ? 'cam.nest.unplacedOne' : 'cam.nest.unplacedMany', {
                n: unplaced.length,
                names: unplaced.map((g) => describeGroup(items ?? [], g)).join(', '),
              })}
            </Alert>
          ) : null}
          {/* The packer knows no obstacles: a part that stays can lie under a packed one – said, not hidden */}
          {overlapped.length > 0 ? (
            <Alert variant="warning" data-testid="cam-nest-overlapped">
              {t(overlapped.length === 1 ? 'cam.nest.overlapOne' : 'cam.nest.overlapMany', {
                n: overlapped.length,
                names: overlapped.map((g) => describeGroup(items ?? [], g)).join(', '),
              })}
            </Alert>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * The corners of a rectangle as the fields have them: the label, the place in `Radii` (lower left first) and the caption in
 * the row of its two – above (oben) the upper pair, below (unten) the lower, each left and right
 */
const CORNERS: { key: 'ul' | 'ur' | 'll' | 'lr'; at: 0 | 1 | 2 | 3 }[] = [
  { key: 'ul', at: 3 },
  { key: 'ur', at: 2 },
  { key: 'll', at: 0 },
  { key: 'lr', at: 1 },
];

/**
 * A radius for each corner of the selected rectangle – folded away until wanted (one radius for all is the field
 * above). Each corner is its own number and its own steps of undo; the two upper corners share a row, the two lower ones
 * too (left, right).
 */
function RadiiFold({ item, sketch }: { item: CamItem; sketch: Sketch & { type: 'rect' } }) {
  const cam = useCam.getState();
  const open = useUi((s) => s.depth.camRadii === 'more');
  const shown = tidySketch(sketch) as Sketch & { type: 'rect' };
  const all: Radii = shown.radii ?? [shown.r, shown.r, shown.r, shown.r];
  const corner = (key: (typeof CORNERS)[number]['key'], at: 0 | 1 | 2 | 3, caption: string) => ({
    label: `cam.radii.${key}` as const,
    caption,
    value: all[at],
    min: 0,
    onChange: (v: number | undefined) => {
      if (v === undefined) return;
      const next = [...all] as unknown as [number, number, number, number];
      next[at] = v;
      cam.setSketch(item.id, { ...sketch, r: Math.max(...next), radii: next }, `radius-${key}`);
    },
  });
  const [ul, ur, ll, lr] = CORNERS;
  return (
    <Fold
      title={t('cam.radii.title')}
      find="cam-radii"
      testId="cam-radii"
      open={open}
      onOpenChange={(next) => useUi.getState().setDepth('camRadii', next ? 'more' : 'simple')}
      bodyClassName="prop-fold"
    >
      <div className="contents">
        <NumberPair
          key={`i${item.id}top`}
          label={t('camChrome.props.rowTop')}
          unit="mm"
          name={t('camChrome.props.rowTop')}
          first={corner(ul!.key, ul!.at, t('camChrome.props.capLeft'))}
          second={corner(ur!.key, ur!.at, t('camChrome.props.capRight'))}
        />
        <NumberPair
          key={`i${item.id}bottom`}
          label={t('camChrome.props.rowBottom')}
          unit="mm"
          name={t('camChrome.props.rowBottom')}
          first={corner(ll!.key, ll!.at, t('camChrome.props.capLeft'))}
          second={corner(lr!.key, lr!.at, t('camChrome.props.capRight'))}
        />
        <p className="prop-note">{t('cam.radii.hint')}</p>
      </div>
    </Fold>
  );
}

/**
 * The buttons under the numbers of the card are tapped where they lie – and what they do can change what stands above
 * them: everything selected turns one part's fields into the box of the parts and takes a text's block away, and a
 * button that moved under the finger would give the second tap of a finger that taps again to whatever lies there then.
 * So the button's place on the screen is read before the tap and, once the card has changed, the panel is moved by the
 * difference – the rule of the rows of the list (`ItemRow`): what the finger is on stays where it is, measured with the
 * scroll anchoring off, as Safari has none. The panel moves under a finger that is on it only here and in the list, and only
 * to keep that finger's place; nothing else scrolls it for the sake of a selection.
 */
function useKeepPlace(): (button: HTMLElement) => void {
  const was = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const mark = was.current;
    was.current = null;
    if (!mark || !mark.el.isConnected) return;
    const scroller = mark.el.closest<HTMLElement>('.panel-body');
    const by = mark.el.getBoundingClientRect().top - mark.top;
    // Assigned, not `scrollTo({ behavior: 'instant' })` (an older Safari throws on it) – and nothing here is smooth
    if (scroller && Math.abs(by) > 0.5) scroller.scrollTop += by;
  });
  return (button) => {
    was.current = { el: button, top: button.getBoundingClientRect().top };
    // A tap that changes nothing must not leave the mark for the next change
    requestAnimationFrame(() => (was.current = null));
  };
}

/**
 * What is selected in the drawing, in numbers – the "Teil" tab of the properties window, in the manner of Estlcam (decision 8):
 * one row per value, its name on the left and its field on the right (`ui/prop-row.tsx`, `PropFields`), the width and the
 * height, the place, the corners' radii where two belong together in one row; then what the part has beyond that (`PartOptions`),
 * then what can be done with it as grids of symbol buttons (`SymbolGrid`/`GridButton`: duplicate, delete, select all, invert,
 * group, ungroup; turn and mirror; align and distribute inside their fold), then the folds of how it is entered or drilled, of its
 * place in the order, and of the raster. Each control has the accessible name it had as a card with words. On the table the
 * same thing follows the finger and its handles.
 */
export function CamArrange() {
  const project = useCam((s) => s.project);
  const selected = useCam((s) => s.selected);
  // Where each part comes among the ones cut the same way, in the program that was made
  const cutOrder = useCam((s) => s.cutOrder);
  const cam = useCam.getState();
  // What "Verschachteln" is asked for: the room between parts (the default is the cutter and 2 mm) and turning
  const [nestGap, setNestGap] = useState<number | undefined>(undefined);
  const [nestRotate, setNestRotate] = useState(false);
  const keep = useKeepPlace();
  if (!project || project.items.length === 0) return null;

  const chosen = project.items.filter((i) => isSelected(i, selected));
  const box = itemsBounds(chosen);
  const frame = selectionFrame(chosen);
  const one = chosen.length === 1 ? chosen[0]! : null;
  const sketch = one?.sketch;
  // What the fields show of it (see `drawn`)
  const shownSketch = sketch && drawn(sketch);
  // A registration hole is only moved: there are two, round, and they stay in line.
  const hole = chosen.length > 0 && chosen.every((i) => i.registration !== undefined);
  // Round things are placed by their middle, like a hole on a drawing.
  const byCentre =
    sketch?.type === 'circle' || sketch?.type === 'slot' || sketch?.type === 'ellipse';
  // Everything that lies the same way has an angle of its own.
  const own = frame?.own === true;
  // What is arranged against each other: the groups of the parts (a file's contours are one), not the contours
  const units = unitsOf(chosen);
  // What aligning and spreading work on: the groups by their parts in sight (a hidden part is left out of them)
  const alignable = unitsOf(chosen.filter((i) => !i.hidden));
  // The contours of those units (the registration holes are none): more than the units where a group has several
  const contours = partsOf(chosen);
  // What can be taken apart: a group of several things
  const apart = units.some((u) => contours.filter((i) => i.group === u.group).length > 1);
  // One part by its name; several by how many there are of them as the buttons below count them – the groups, each
  // as one – and, where a group holds several, of how many contours.
  const lone = contours.length === 1 ? contours[0]! : null;
  const what = one
    ? describeItem(one)
    : contours.length === 0
      ? // Nothing but registration holes (they are no part): counted as they are
        t('cam.arrange.parts', { n: chosen.length })
      : lone
        ? // One part that has its holes selected with it ("everything" of a two-sided part): the part
          describeItem(lone)
        : units.length === 1
          ? t('cam.arrange.groupOf', { m: contours.length })
          : contours.length > units.length
            ? t('cam.arrange.partsOf', { n: units.length, m: contours.length })
            : t('cam.arrange.parts', { n: units.length });

  if (!box || !frame) {
    return (
      <div className="cam-selection" data-testid="cam-arrange">
        <p className="prop-note">{t('cam.arrange.hint')}</p>
        <SymbolGrid label={t('camChrome.props.edit')}>
          <GridButton
            icon="selectAll"
            name={t('cam.arrange.all')}
            word={t('cam.arrange.all')}
            data-find="cam-select-all"
            onClick={() => cam.selectAll()}
          />
        </SymbolGrid>
        {/* (only where a part has a place of its own: then every number can be taken away from here too) */}
        <OrderPanel single={null} group={null} place={undefined} />
      </div>
    );
  }
  const size = frameSize(frame);
  // Fields start anew with every other thing that is selected.
  const key = one ? `i${one.id}` : `g${String(selected)}`;
  // One measure of the drawn shape as a field: typed it changes the sketch (one step of undo per measure)
  const measureOf = (m: Measure) => ({
    label: m.label,
    value: m.value,
    min: m.min ?? 0.01,
    placeholder: m.hint,
    onChange: (v: number | undefined) =>
      one &&
      sketch &&
      v !== undefined &&
      cam.setSketch(one.id, withMeasure(sketch, m.field, v), m.field),
  });
  const place = (label: string, first: NumberRowProps, second: NumberRowProps, k: string) => (
    <NumberPair
      key={`${key}${k}`}
      label={label}
      unit="mm"
      name={`${label} (mm)`}
      first={{ ...first, caption: t('camChrome.props.capX') }}
      second={{ ...second, caption: t('camChrome.props.capY') }}
    />
  );

  return (
    <div className="cam-selection" data-testid="cam-arrange">
      <div className="prop-head">
        <p className="prop-title tabular-nums" data-testid="cam-selected">
          <strong>{what}</strong>{' '}
          {sketch || lone?.sketch ? null : (
            <span className="text-muted-foreground text-sm">
              {t('cam.arrange.size', { w: mm(box.maxX - box.minX), h: mm(box.maxY - box.minY) })}
            </span>
          )}
        </p>
        <SymbolButton
          variant="outline"
          size="icon"
          name={t('cam.arrange.deselect')}
          onClick={() => cam.select(null)}
        >
          <Icon name="deselect" size={22} />
        </SymbolButton>
      </div>
      {/* A text: the words, the face and the height come first – what it needs every time, above the switches */}
      {one && sketch?.type === 'text' ? <TextBlock key={key} item={one} sketch={sketch} /> : null}
      <div className="prop-list">
        {one && sketch && shownSketch
          ? measureRows(shownSketch).map((row) =>
              row.kind === 'one' ? (
                <NumberRow key={`${key}${row.measure.field}`} {...measureOf(row.measure)} />
              ) : (
                <NumberPair
                  key={`${key}${row.measures[0].field}${row.measures[1].field}`}
                  label={t(row.word)}
                  unit="mm"
                  name={`${t(row.word)} (mm)`}
                  first={{ ...measureOf(row.measures[0]), caption: t(row.captions[0]) }}
                  second={{ ...measureOf(row.measures[1]), caption: t(row.captions[1]) }}
                />
              ),
            )
          : null}
        {!sketch && !hole ? (
          <NumberPair
            key={`${key}size`}
            label={t('camChrome.props.size')}
            unit="mm"
            name={`${t('camChrome.props.size')} (mm)`}
            first={{
              label: 'cam.fields.w',
              caption: t('camChrome.bar.sizeShort.w'),
              value: size.w,
              min: 0.01,
              onChange: (w) => w !== undefined && size.w > 0 && cam.scale(w / size.w),
            }}
            second={{
              label: 'cam.fields.h',
              caption: t('camChrome.bar.sizeShort.h'),
              value: size.h,
              min: 0.01,
              onChange: (h) => h !== undefined && size.h > 0 && cam.scale(h / size.h),
            }}
          />
        ) : null}
        {byCentre
          ? place(
              t('camChrome.props.centre'),
              {
                label: 'cam.arrange.cx',
                value: (box.minX + box.maxX) / 2,
                min: -Infinity,
                onChange: (x) => x !== undefined && cam.centreTo(x, (box.minY + box.maxY) / 2),
              },
              {
                label: 'cam.arrange.cy',
                value: (box.minY + box.maxY) / 2,
                min: -Infinity,
                onChange: (y) => y !== undefined && cam.centreTo((box.minX + box.maxX) / 2, y),
              },
              'c',
            )
          : place(
              t('camChrome.props.place'),
              {
                label: 'cam.arrange.x',
                value: box.minX,
                min: -Infinity,
                onChange: (x) => x !== undefined && cam.moveTo(x, box.minY),
              },
              {
                label: 'cam.arrange.y',
                value: box.minY,
                min: -Infinity,
                onChange: (y) => y !== undefined && cam.moveTo(box.minX, y),
              },
              'p',
            )}
        {own && !hole && sketch?.type !== 'circle' ? (
          <NumberRow
            key={`${key}a`}
            label="cam.arrange.angle"
            value={frameAngle(frame)}
            min={-Infinity}
            onChange={(a) => a !== undefined && cam.setAngle(a)}
          />
        ) : null}
        {/* One choice for the whole selection, always as tall as itself: the rows below never move */}
        {!hole ? <ColorSelect /> : null}
      </div>
      {one && sketch?.type === 'rect' ? <RadiiFold item={one} sketch={sketch} /> : null}
      {!sketch && !hole ? <p className="prop-note">{t('cam.arrange.evenly')}</p> : null}
      {hole ? <p className="prop-note">{t('flip.holeMoves')}</p> : null}
      {/* What the part has beyond kind and depth – its side, its tabs, its way round, its corners, its cutter: values like the rows
          above, so they stand with them, and the grids of what can be done come after */}
      <PartOptions />
      <SymbolGrid label={t('camChrome.props.edit')} testId="cam-edit-actions">
        {!hole ? (
          <GridButton
            icon="copy"
            name={t('cam.arrange.duplicate')}
            word={t('cam.arrange.duplicate')}
            onClick={(e) => {
              keep(e.currentTarget);
              cam.duplicate();
            }}
          />
        ) : null}
        {!hole ? (
          <GridButton
            icon="trash"
            name={t('cam.arrange.remove')}
            word={t('cam.arrange.remove')}
            onClick={() => cam.removeSelection()}
          />
        ) : null}
        <GridButton
          icon="selectAll"
          name={t('cam.arrange.all')}
          word={t('cam.arrange.all')}
          data-find="cam-select-all"
          onClick={(e) => {
            keep(e.currentTarget);
            cam.selectAll();
          }}
        />
        <GridButton
          icon="invertSelection"
          name={t('cam.arrange.invert')}
          word={t('cam.arrange.invert')}
          data-find="cam-invert"
          onClick={(e) => {
            keep(e.currentTarget);
            cam.invertSelection();
          }}
        />
        {/* Only where one of the two can act: a single plain part has nothing to group with and nothing to take apart */}
        {!hole && (units.length >= 2 || apart) ? (
          <>
            <GridButton
              icon="group"
              name={t('cam.group.group')}
              word={t('cam.group.group')}
              data-find="cam-group"
              disabled={units.length < 2}
              reason={t('cam.group.needTwo')}
              onClick={(e) => {
                keep(e.currentTarget);
                cam.group();
              }}
            />
            <GridButton
              icon="ungroup"
              name={t('cam.group.ungroup')}
              word={t('cam.group.ungroup')}
              disabled={!apart}
              reason={t('cam.group.nothingToUngroup')}
              onClick={(e) => {
                keep(e.currentTarget);
                cam.ungroup();
              }}
            />
          </>
        ) : null}
      </SymbolGrid>
      <SymbolGrid label={t('camChrome.props.turn')} hidden={hole}>
        <GridButton
          icon="turnLeft"
          name={t('cam.arrange.turnLeftLabel')}
          word={t('cam.arrange.turnLeft')}
          onClick={() => cam.rotate(90)}
        />
        <GridButton
          icon="turnRight"
          name={t('cam.arrange.turnRightLabel')}
          word={t('cam.arrange.turnRight')}
          onClick={() => cam.rotate(-90)}
        />
        <GridButton
          icon="mirrorX"
          name={t('cam.arrange.mirrorXLabel')}
          word={t('cam.arrange.mirrorX')}
          onClick={() => cam.mirror('x')}
        />
        <GridButton
          icon="mirrorY"
          name={t('cam.arrange.mirrorYLabel')}
          word={t('cam.arrange.mirrorY')}
          onClick={() => cam.mirror('y')}
        />
      </SymbolGrid>
      {alignable.length >= 2 && !hole ? (
        <AlignPanel
          units={alignable.length}
          nest={{ gap: nestGap, setGap: setNestGap, rotate: nestRotate, setRotate: setNestRotate }}
        />
      ) : null}
      {/* How the one part that is selected is entered or drilled, and where it comes in the order of the cuts */}
      {lone && !hole ? (
        <PathPanel item={lone} n={partsOf(project.items).indexOf(lone) + 1} />
      ) : null}
      {!hole ? (
        <OrderPanel
          single={lone}
          group={units.length === 1 && contours.length > 1 ? units[0]!.group : null}
          place={lone ? cutOrder[lone.id] : undefined}
        />
      ) : null}
      <CamRaster hidden={hole} />
    </div>
  );
}
