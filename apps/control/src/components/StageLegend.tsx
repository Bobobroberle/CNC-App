import { memo, type Ref } from 'react';
import { t } from '../i18n';
import type { ColorId } from '../lib/camGroups';
import type { LegendEntry } from '../lib/legend';
import { colorLabel, colorLetter } from './CamColors';

interface Props {
  entries: readonly LegendEntry[];
  /**
   * The line that says the grid's size. The table writes its text itself, once a frame and only when it changes
   * (`TableView.paint`), because a zoom must not render React: so this line is here **in every state** – with no entry,
   * with others, in either variant – and the same node for as long as the legend is mounted. Take it out of the tree
   * and put it back and the table has to write its text anew (it does, where the node is empty).
   */
  gridRef: Ref<HTMLLIElement>;
  /** The box itself: the table measures where it ends (the room the view's fit keeps for it, `legendRoomFor`) */
  boxRef?: Ref<HTMLUListElement>;
  /**
   * `overlay`: on the picture, a frosted box in the top left corner. `list`: a plain list for another place (a popover
   * of the view's switches) – no box, no hiding rules of the picture.
   */
  variant?: 'overlay' | 'list';
  /** The buttons of the view lie in the top right corner: the overlay keeps clear of them (`--legend-right`) */
  cluster?: boolean;
}

/** One colour of the groups: a swatch in it and its letter – the letter says the group, the colour agrees */
function Group({ id }: { id: ColorId }) {
  return (
    <span className="legend-group" role="img" aria-label={colorLabel(id)} data-legend-group={id}>
      <i className="legend-swatch" data-line="solid" data-color={id} data-thin aria-hidden="true" />
      <span aria-hidden="true">{colorLetter(id)}</span>
    </span>
  );
}

/**
 * The legend of the table view (`lib/legend.ts` says what it lists): the lines and colours of the picture that need a
 * word, as a list. Props only – it reads no store, so any place can mount it.
 */
export const StageLegend = memo(function StageLegend({
  entries,
  gridRef,
  boxRef,
  variant = 'overlay',
  cluster = false,
}: Props) {
  return (
    <ul
      ref={boxRef}
      className={variant === 'overlay' ? 'legend' : 'legend-list'}
      aria-label={t('stage.legend')}
      data-testid="stage-legend"
      data-variant={variant}
      data-cluster={cluster ? '' : undefined}
    >
      {entries.map((entry) =>
        entry.id === 'groups' ? (
          <li key={entry.id} data-legend={entry.id}>
            {t(entry.key)}
            {entry.groups.map((id) => (
              <Group key={id} id={id} />
            ))}
          </li>
        ) : (
          <li key={entry.id} data-legend={entry.id}>
            <i
              className="legend-swatch"
              data-line={entry.line}
              data-color={entry.color}
              data-thin={entry.thin ? '' : undefined}
              aria-hidden="true"
            />
            {t(entry.key, entry.params)}
          </li>
        ),
      )}
      <li ref={gridRef} className="tabular-nums" data-legend="grid" />
    </ul>
  );
});
