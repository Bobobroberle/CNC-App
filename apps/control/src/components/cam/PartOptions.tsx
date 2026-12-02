import type { Relief, Side } from '@lowrider/cam';
import { t } from '../../i18n';
import { colorOf, effective } from '../../lib/camGroups';
import { partsOf } from '../../lib/camItems';
import { selectedParts } from '../../lib/camBarFields';
import {
  DIRECTIONS,
  hasCorners,
  hasDirection,
  hasOptions,
  RELIEFS,
  SIDES,
  through,
} from '../../lib/camOptions';
import { fitsKind } from '../../lib/camTools';
import { formatNumber } from '../../lib/format';
import { useCam, type CamItem } from '../../store/cam';
import { useUi } from '../../store/ui';
import { useWorkshop } from '../../store/workshop';
import { Button } from '../../ui/button';
import { PropSection } from '../../ui/prop-row';
import { colorLetter } from '../CamColors';
import { CamTabs } from '../CamTabs';
import { Fold } from '../Fold';
import { describeItem } from '../camParts';
import { CheckRow, SelectRow } from './PropFields';
import { SelectionOptions } from './SelectionOptions';

/**
 * What a part has beyond kind and depth – the options block of the properties window, for what is selected: its side in a
 * two-sided drawing, the holding tabs and the way to set them, the way round, the relief of the corners the cutter cannot
 * reach, a cutter of its own. It was the block under every row of the list; the row is lean now and these are shown where the
 * selection's numbers are – `CamArrange` puts the block between its rows of values and its grids of actions, as the rows of the
 * same kind: the name of an option on the left, its control on the right (`PropFields`), the switch of the tabs with its
 * "Stege einstellen" beside it. The panel of a part's tabs (`CamTabs`) opens under them on demand only, as it did in the row.
 *
 * **One part** selected (alone, or the only part of "everything"): its block, each control named by the part's number in the
 * list ("Richtung Kontur 3"). **Two parts or more** – one group of many contours, a raster, several groups, "everything": ONE
 * card "Auswahl" for all of them (`SelectionOptions`: one control each, "verschieden" where they differ, one step of undo), so a
 * row of holes is no wall of blocks and the cutter is changed once. What a single contour has of its own stays reachable: for ONE
 * group of up to `PER_PART_MAX` contours the card has the fold "Konturen einzeln" below it with today's block of each contour –
 * mounted only while it is open, so a closed fold costs nothing (the properties window stays mounted while it is hidden, and a
 * raster is up to 600 parts); where a selected group holds more contours than that, or sits among other parts, a sentence says
 * "Gruppierung aufheben" is the way – several separate parts need none: they are single already.
 */
export function PartOptions() {
  const items = useCam((s) => s.project?.items);
  const selected = useCam((s) => s.selected);
  if (!items) return null;
  // (registration holes are no part: they have no options of their own)
  const parts = selectedParts(items, selected);
  if (parts.length === 0) return null;
  if (parts.length === 1) return <ContourBlocks parts={parts} all={partsOf(items)} />;
  return (
    <SelectionOptions
      parts={parts}
      singly={<ContoursSingly parts={parts} all={partsOf(items)} />}
    />
  );
}

/** The block of each contour of `parts` – today's blocks, named by the number of the contour in the list `all` where there are several */
function ContourBlocks({ parts, all }: { parts: readonly CamItem[]; all: readonly CamItem[] }) {
  return (
    <div className="cam-part-options" data-testid="cam-part-options">
      {parts.map((item) => (
        <PartOptionsOf
          key={item.id}
          item={item}
          n={all.indexOf(item) + 1}
          named={parts.length > 1}
        />
      ))}
    </div>
  );
}

/**
 * The fold "Konturen einzeln" of the card: the block of each contour of the one group that is selected. Closed until opened once
 * (`useUi.depth.camPartsSingly`, then as it was left); the blocks are made only while it is open. It stays open while the panel
 * of one of these contours' tabs is, or the tabs are put by hand (`tabsOpen`, `placing`): that panel is in the contour's block,
 * and a fold that closed over it would leave "Stege setzen" on with no "Schließen" to end it.
 */
function ContoursSingly({ parts, all }: { parts: readonly CamItem[]; all: readonly CamItem[] }) {
  const kept = useUi((s) => s.depth.camPartsSingly === 'more');
  const busy = useCam((s) => parts.some((i) => s.tabsOpen === i.id || s.placing === i.id));
  const open = kept || busy;
  return (
    <Fold
      title={t('camChrome.props.selectionSingly')}
      testId="cam-parts-singly"
      open={open}
      onOpenChange={(next) => useUi.getState().setDepth('camPartsSingly', next ? 'more' : 'simple')}
      bodyClassName="prop-fold"
    >
      {open ? <ContourBlocks parts={parts} all={all} /> : null}
    </Fold>
  );
}

/** The options of one part. `named`: said whose they are – where a group has several contours, each has its block */
function PartOptionsOf({ item, n, named }: { item: CamItem; n: number; named: boolean }) {
  // A tap on the one selected group lets go of it; the panel of this part's tabs is open (and then it is the one
  // selected: the store ends it otherwise)
  const alone = useCam((s) => s.selected === item.group);
  const open = useCam((s) => s.tabsOpen === item.id || s.placing === item.id);
  const panel = alone && open && item.tabs && through(item.kind);
  const hidden = item.hidden === true;
  const settings = useCam((s) => s.settings);
  // What its colour (`lib/camGroups.ts`) sets: the values the choices "wie der Job" and "wie die Zeichnung" give – read from the
  // part WITHOUT its own way round and cutter, because those choices take the own value away: with one of its own the label
  // would name what the part has now, not what the choice gives
  const colors = useCam((s) => s.project?.colors);
  const eff = effective({ ...item, climb: undefined, toolId: undefined }, colors, settings);
  const color = colorOf(item);
  const drawingTool = useWorkshop((s) => s.tools.find((x) => x.id === settings.toolId));
  // The cutter the part has when it names none: its colour's, else the drawing's
  const inheritedTool = useWorkshop((s) => s.tools.find((x) => x.id === eff.toolId));
  const twoSided = useCam((s) => s.project?.twoSided != null);
  const sided = twoSided && item.kind !== 'none';
  // The cutter of this part: every tool of the list that is no probe (a V-bit, ball cutter or drill only where the cut
  // can be made with it – the others are listed, closed, with the reason in their own words); a choice that is no
  // longer in that list stays visible, so the field never says "wie die Zeichnung" for a part that asks for another
  const tools = useWorkshop((s) => s.tools);
  const choosable = tools.filter((x) => x.probe !== true);
  const asked = item.toolId;
  const showTool = item.kind !== 'none' && (choosable.length > 1 || asked !== undefined);
  const cam = useCam.getState();
  if (!hasOptions(item, sided, showTool) && !panel) return null;
  return (
    <section
      className="cam-part-options-of"
      data-testid="cam-part-options-of"
      aria-label={
        named ? t('camChrome.windows.optionsOf', { name: describeItem(item) }) : undefined
      }
    >
      {named ? (
        <PropSection>
          {t('camChrome.windows.optionsOf', { name: `${n}. ${describeItem(item)}` })}
        </PropSection>
      ) : null}
      <div className="cam-options prop-list">
        {sided ? (
          <SelectRow
            word={t('camChrome.props.side')}
            aria-label={t('flip.sideOf', { n })}
            value={item.side}
            onChange={(e) => cam.setItem(item.id, { side: e.target.value as Side })}
          >
            {SIDES.map((side) => (
              <option key={side} value={side}>
                {t(`flip.sides.${side}`)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {through(item.kind) ? (
          <CheckRow
            word={t('cam.tabs')}
            aria-label={t('cam.tabs')}
            checked={item.tabs}
            onCheckedChange={(checked) => {
              cam.setItem(item.id, { tabs: checked });
              // The tabs are shown on the table with the part selected: that is where they are set
              if (checked) cam.openTabs(item.id);
            }}
            extra={
              item.tabs && !panel ? (
                <Button
                  variant="outline"
                  className="prop-grow"
                  aria-label={t('cam.tabsOpenOf', { n })}
                  data-find="cam-tabs-open"
                  data-testid="cam-tabs-open"
                  // (a hidden part has no tabs on the table: its panel would close at once)
                  disabled={hidden}
                  reason={t('cam.hide.noTabs')}
                  onClick={() => cam.openTabs(item.id)}
                >
                  {t('cam.tabsOpen')}
                </Button>
              ) : null
            }
          />
        ) : null}
        {hasDirection(item) ? (
          <SelectRow
            word={t('camChrome.props.direction')}
            aria-label={t('cam.direction', { n })}
            value={item.climb === undefined ? 'job' : item.climb ? 'climb' : 'conventional'}
            onChange={(e) =>
              cam.setItem(item.id, {
                climb: e.target.value === 'job' ? undefined : e.target.value === 'climb',
              })
            }
          >
            {DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {d === 'job' && color !== undefined && eff.from.climb === 'color'
                  ? t('cam.colors.likeColor', {
                      letter: colorLetter(color),
                      value: t(eff.climb ? 'cam.directions.climb' : 'cam.directions.conventional'),
                    })
                  : t(`cam.directions.${d}`)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {hasCorners(item) ? (
          <SelectRow
            word={t('camChrome.props.relief')}
            aria-label={t('cam.relief', { n })}
            value={item.relief ?? 'none'}
            onChange={(e) =>
              cam.setItem(item.id, {
                relief: e.target.value === 'none' ? null : (e.target.value as Relief),
              })
            }
          >
            {RELIEFS.map((r) => (
              <option key={r} value={r}>
                {t(`cam.reliefs.${r}`)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {showTool ? (
          <SelectRow
            word={t('camChrome.props.tool')}
            aria-label={t('cam.partTool', { n })}
            data-find="cam-part-tool"
            data-testid="cam-part-tool"
            value={asked ?? ''}
            onChange={(e) =>
              cam.setItem(item.id, {
                toolId: e.target.value === '' ? undefined : e.target.value,
              })
            }
          >
            <option value="">
              {/* what the part is cut with where it names none: its colour's cutter, else the drawing's */}
              {t(
                color !== undefined && eff.from.toolId === 'color'
                  ? 'cam.colors.likeColor'
                  : 'cam.tools.likeDrawing',
                {
                  letter: color === undefined ? '' : colorLetter(color),
                  value: inheritedTool
                    ? `T${inheritedTool.number} ${inheritedTool.name}, Ø ${formatNumber(inheritedTool.diameter, 1)}`
                    : t('cam.tools.gone', { id: eff.toolId }),
                  tool: drawingTool
                    ? `T${drawingTool.number} ${drawingTool.name}, Ø ${formatNumber(drawingTool.diameter, 1)}`
                    : t('cam.tools.gone', { id: settings.toolId }),
                },
              )}
            </option>
            {asked !== undefined && !choosable.some((x) => x.id === asked) ? (
              <option value={asked}>{t('cam.tools.gone', { id: asked })}</option>
            ) : null}
            {choosable.map((x) => {
              const fits = fitsKind(x, item.kind);
              return (
                <option key={x.id} value={x.id} disabled={!fits && x.id !== asked}>
                  T{x.number} {x.name} (Ø {formatNumber(x.diameter, 1)})
                  {fits ? '' : ` – ${t('cam.tools.kindOnly')}`}
                </option>
              );
            })}
          </SelectRow>
        ) : null}
      </div>
      {panel ? <CamTabs item={item} n={n} /> : null}
    </section>
  );
}
