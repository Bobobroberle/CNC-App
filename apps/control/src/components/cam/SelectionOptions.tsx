import type { Relief, Side } from '@lowrider/cam';
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { DIRECTIONS, RELIEFS, SIDES } from '../../lib/camOptions';
import {
  holdsGroupOfSeveral,
  likeDirection,
  selectionControls,
  selectionWords,
  singlyMode,
  toolControl,
  type Direction,
} from '../../lib/camSelectionOptions';
import { formatNumber } from '../../lib/format';
import { useCam, type CamItem } from '../../store/cam';
import { useWorkshop } from '../../store/workshop';
import { PropSection } from '../../ui/prop-row';
import { colorLetter } from '../CamColors';
import { CheckRow, SelectRow } from './PropFields';

/**
 * The card "Auswahl": what several parts selected together – one group of many contours (a file, a raster), several groups,
 * "everything" – are set to at once, in the place where the block of a single part stands (the tab Teil of the properties
 * window, `PartOptions`). One row each for their side, their holding tabs, their way round, the relief of their corners and their
 * cutter: it shows the value the parts have in common, or "verschieden" where they differ (a closed choice of its own in a
 * select, the third state of the switch), and a choice is written to the parts the row applies to – and to no other: the way
 * round of an engraving is not touched, a relief goes only where there are corners, the tabs only to a cut through the material
 * (`lib/camSelectionOptions.ts`). A row that applies to fewer parts than are selected says so – in words on the screen, a quiet
 * "2 von 3" after the row's word (the `mark` slot of the row: DESIGN.md §8 allows no information by hover alone, and a finger has
 * no hover) – and in its description for assistive technology ("gilt für n von m Teilen"). One choice is one `setItems` – one
 * step of undo, whatever the number of parts.
 *
 * There is no "Stege einstellen" here: tabs by hand are one part's, so a line under the switch says where they are set. What a
 * single contour has of its own stays reachable – one group of up to `PER_PART_MAX` contours has the fold "Konturen einzeln"
 * (`singly`, made by `PartOptions`: today's blocks, mounted only while it is open), a group of more contours – or a group among
 * other parts – a sentence that says how ("Gruppierung aufheben"). Several separate parts have no such sentence: they are single.
 *
 * Every control has a name of its own ("Seite der Auswahl", "Werkzeug für die Auswahl" – not the bar's "Werkzeug der
 * Auswahl"), so each is found once in the workspace.
 */
export function SelectionOptions({
  parts,
  singly,
}: {
  parts: readonly CamItem[];
  /** The fold "Konturen einzeln" – made by `PartOptions`, which knows how a block of one contour is made */
  singly: ReactNode;
}) {
  const settings = useCam((s) => s.settings);
  const colors = useCam((s) => s.project?.colors);
  const twoSided = useCam((s) => s.project?.twoSided != null);
  const tools = useWorkshop((s) => s.tools);
  const cam = useCam.getState();
  const controls = selectionControls(parts, twoSided);
  const tool = toolControl(parts, tools, colors, settings);
  const { side, tabs, direction, relief } = controls;
  if (!side && !tabs && !direction && !relief && !tool) return null;
  const mode = singlyMode(parts);
  const groupOfSeveral = holdsGroupOfSeveral(parts);
  const title = t('camChrome.props.selectionOptions', { what: selectionWords(parts) });
  const mixed = t('camChrome.props.selectionMixed');
  /** Where a row applies to fewer parts than are selected: the words, as the title and the description of the control */
  const some = (c: { ids: readonly number[]; of: number }) =>
    c.ids.length < c.of
      ? t('camChrome.props.selectionSome', { n: c.ids.length, m: c.of })
      : undefined;
  /**
   * …and the same, short, on the screen – after the row's word, where the row's own height holds it (the label column is
   * 8.5 rem and wraps to two lines): "2 von 3". `aria-hidden`: the control's description has the whole sentence.
   */
  const someMark = (c: { ids: readonly number[]; of: number }) =>
    c.ids.length < c.of ? (
      <>
        {/* (the space is outside the nowrap span: the line may break before "2 von 3", never inside it) */}{' '}
        <span
          className="prop-sub whitespace-nowrap"
          data-testid="cam-selection-some"
          aria-hidden="true"
        >
          {t('camChrome.props.selectionSomeShort', { n: c.ids.length, m: c.of })}
        </span>
      </>
    ) : undefined;
  // The parts the way round is chosen for, to say where "wie der Job" comes from – a colour's, where all of them have one
  const directed = direction ? new Set(direction.ids) : null;
  const like = direction
    ? likeDirection(
        parts.filter((i) => directed!.has(i.id)),
        colors,
        settings,
      )
    : null;
  const directionName = (d: Direction) => {
    if (d !== 'job' || !like) return t(`cam.directions.${d}`);
    if (like.kind === 'color') {
      return t('cam.colors.likeColor', {
        letter: colorLetter(like.letter),
        value: t(like.climb ? 'cam.directions.climb' : 'cam.directions.conventional'),
      });
    }
    // (the parts follow different things – a colour on one, the job on another: no name is true for all of them)
    return like.kind === 'each'
      ? t('camChrome.props.selectionDirectionEach')
      : t('cam.directions.job');
  };
  const text = (x: { number: number; name: string; diameter: number }) =>
    `T${x.number} ${x.name}, Ø ${formatNumber(x.diameter, 1)}`;
  const likeTool = (() => {
    if (!tool) return '';
    const l = tool.tool.like;
    if (!l.same) return t('camChrome.bar.toolLikeEach');
    const named = l.tool ? text(l.tool) : t('cam.tools.gone', { id: l.toolId });
    return l.from === 'color'
      ? t('cam.colors.likeColor', { letter: colorLetter(l.letter!), value: named })
      : t('cam.tools.likeDrawing', { tool: named });
  })();
  return (
    <section
      className="cam-part-options cam-selection-options"
      data-testid="cam-selection-options"
      data-count={parts.length}
      aria-label={title}
    >
      <PropSection>{title}</PropSection>
      <div className="cam-options prop-list">
        {side ? (
          <SelectRow
            word={t('camChrome.props.side')}
            aria-label={t('camChrome.props.selectionSide')}
            data-testid="cam-selection-side"
            title={some(side)}
            mark={someMark(side)}
            aria-description={some(side)}
            value={side.value ?? 'mixed'}
            onChange={(e) => cam.setItems(side.ids, { side: e.target.value as Side })}
          >
            {side.mixed ? (
              <option value="mixed" disabled>
                {mixed}
              </option>
            ) : null}
            {SIDES.map((s) => (
              <option key={s} value={s}>
                {t(`flip.sides.${s}`)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {tabs ? (
          <CheckRow
            word={t('cam.tabs')}
            aria-label={t('camChrome.props.selectionTabs')}
            data-testid="cam-selection-tabs"
            // (the quick search lands here for the tabs, as it lands on "Stege einstellen" for one part)
            find="cam-tabs-open"
            title={some(tabs)}
            mark={someMark(tabs)}
            aria-description={some(tabs)}
            checked={tabs.value === true}
            indeterminate={tabs.mixed}
            onCheckedChange={(checked) => cam.setItems(tabs.ids, { tabs: checked })}
          />
        ) : null}
        {tabs && tabs.value !== false ? (
          <p className="prop-note" data-testid="cam-selection-tabs-note">
            {t(
              mode === 'fold'
                ? 'camChrome.props.selectionTabsNote'
                : groupOfSeveral
                  ? 'camChrome.props.selectionTabsNoteApart'
                  : 'camChrome.props.selectionTabsNoteSingle',
            )}
          </p>
        ) : null}
        {direction ? (
          <SelectRow
            word={t('camChrome.props.direction')}
            aria-label={t('camChrome.props.selectionDirection')}
            data-testid="cam-selection-direction"
            title={some(direction)}
            mark={someMark(direction)}
            aria-description={some(direction)}
            value={direction.value ?? 'mixed'}
            onChange={(e) =>
              cam.setItems(direction.ids, {
                climb: e.target.value === 'job' ? undefined : e.target.value === 'climb',
              })
            }
          >
            {direction.mixed ? (
              <option value="mixed" disabled>
                {mixed}
              </option>
            ) : null}
            {DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {directionName(d)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {relief ? (
          <SelectRow
            word={t('camChrome.props.relief')}
            aria-label={t('camChrome.props.selectionRelief')}
            data-testid="cam-selection-relief"
            title={some(relief)}
            mark={someMark(relief)}
            aria-description={some(relief)}
            value={relief.value ?? 'mixed'}
            onChange={(e) =>
              cam.setItems(relief.ids, {
                relief: e.target.value === 'none' ? null : (e.target.value as Relief),
              })
            }
          >
            {relief.mixed ? (
              <option value="mixed" disabled>
                {mixed}
              </option>
            ) : null}
            {RELIEFS.map((r) => (
              <option key={r} value={r}>
                {t(`cam.reliefs.${r}`)}
              </option>
            ))}
          </SelectRow>
        ) : null}
        {tool ? (
          <SelectRow
            word={t('camChrome.props.tool')}
            aria-label={t('camChrome.props.selectionTool')}
            data-find="cam-part-tool"
            data-testid="cam-selection-tool"
            title={some(tool)}
            mark={someMark(tool)}
            aria-description={some(tool)}
            value={tool.tool.value}
            onChange={(e) =>
              cam.setItems(tool.ids, {
                toolId: e.target.value === '' ? undefined : e.target.value,
              })
            }
          >
            {tool.tool.value === 'mixed' ? (
              <option value="mixed" disabled>
                {mixed}
              </option>
            ) : null}
            {/* what the parts that name none are cut with: the drawing's cutter, or their colour's */}
            <option value="">{likeTool}</option>
            {tool.tool.gone !== null ? (
              <option value={tool.tool.gone}>{t('cam.tools.gone', { id: tool.tool.gone })}</option>
            ) : null}
            {tool.tool.options.map(({ tool: x, fits, enabled }) => (
              <option key={x.id} value={x.id} disabled={!enabled}>
                T{x.number} {x.name} (Ø {formatNumber(x.diameter, 1)})
                {fits ? '' : ` – ${t('cam.tools.kindOnly')}`}
              </option>
            ))}
          </SelectRow>
        ) : null}
      </div>
      {mode === 'fold' ? (
        singly
      ) : groupOfSeveral ? (
        // (only where "Gruppierung aufheben" can act: a selected group of several contours – separate parts are single already)
        <p className="prop-note" data-testid="cam-selection-apart">
          {t('camChrome.props.selectionApart')}
        </p>
      ) : null}
    </section>
  );
}
