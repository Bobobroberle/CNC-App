import type { Relief, Side } from '@lowrider/cam';
import { t } from '../../i18n';
import { colorOf, effective } from '../../lib/camGroups';
import { partsOf } from '../../lib/camItems';
import {
  DIRECTIONS,
  hasCorners,
  hasDirection,
  hasOptions,
  optionParts,
  RELIEFS,
  SIDES,
  through,
} from '../../lib/camOptions';
import { fitsKind } from '../../lib/camTools';
import { formatNumber } from '../../lib/format';
import { useCam, type CamItem } from '../../store/cam';
import { useWorkshop } from '../../store/workshop';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import { colorLetter } from '../CamColors';
import { CamTabs } from '../CamTabs';
import { describeItem } from '../camParts';

/**
 * What a part has beyond kind and depth – the options block of the properties window, for the part (or the parts of the
 * one group) that is selected: its side in a two-sided drawing, the holding tabs and the way to set them, the way round,
 * the relief of the corners the cutter cannot reach, a cutter of its own. It was the block under every row of the list;
 * the row is lean now and these are shown where the selection's numbers are. The panel of a part's tabs (`CamTabs`) opens
 * under the tabs' box on demand only, as it did in the row.
 *
 * Which parts: `optionParts` – the contours of the one group selected (a file's contours each have their own), or the one
 * part among "everything"; several groups have none. Each part is named by its number in the list of the parts, as the
 * row named it, so the names of the controls ("Richtung Kontur 3") stay what the specs and the operator know.
 */
export function PartOptions() {
  const items = useCam((s) => s.project?.items);
  const selected = useCam((s) => s.selected);
  if (!items) return null;
  const parts = optionParts(items, selected);
  if (parts.length === 0) return null;
  const all = partsOf(items);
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

/** The options of one part. `named`: said whose they are – where a group has several contours, each has its block */
function PartOptionsOf({ item, n, named }: { item: CamItem; n: number; named: boolean }) {
  // A tap on the one selected group lets go of it; the panel of this part's tabs is open (and then it is the one
  // selected: the store ends it otherwise)
  const alone = useCam((s) => s.selected === item.group);
  const open = useCam((s) => s.tabsOpen === item.id || s.placing === item.id);
  const panel = alone && open && item.tabs && through(item.kind);
  const hidden = item.hidden === true;
  const settings = useCam((s) => s.settings);
  // What its colour (`lib/camGroups.ts`) sets: the values the fields show where the part has none of its own
  const colors = useCam((s) => s.project?.colors);
  const eff = effective(item, colors, settings);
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
        <p className="text-sm font-medium">
          {t('camChrome.windows.optionsOf', { name: `${n}. ${describeItem(item)}` })}
        </p>
      ) : null}
      <div className="cam-options">
        {sided ? (
          <NativeSelect
            aria-label={t('flip.sideOf', { n })}
            value={item.side}
            onChange={(e) => cam.setItem(item.id, { side: e.target.value as Side })}
          >
            {SIDES.map((side) => (
              <option key={side} value={side}>
                {t(`flip.sides.${side}`)}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        {through(item.kind) ? (
          <Label className="min-h-target gap-3 font-normal">
            <Checkbox
              checked={item.tabs}
              onCheckedChange={(checked) => {
                cam.setItem(item.id, { tabs: checked });
                // The tabs are shown on the table with the part selected: that is where they are set
                if (checked) cam.openTabs(item.id);
              }}
            />
            <span>{t('cam.tabs')}</span>
          </Label>
        ) : null}
        {item.tabs && through(item.kind) && !panel ? (
          <Button
            variant="outline"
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
        ) : null}
        {hasDirection(item) ? (
          <NativeSelect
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
          </NativeSelect>
        ) : null}
        {hasCorners(item) ? (
          <NativeSelect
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
          </NativeSelect>
        ) : null}
        {showTool ? (
          <NativeSelect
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
          </NativeSelect>
        ) : null}
      </div>
      {panel ? <CamTabs item={item} n={n} /> : null}
    </section>
  );
}
