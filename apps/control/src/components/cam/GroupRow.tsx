import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { memo, useMemo } from 'react';
import { t } from '../../i18n';
import { rowSummary } from '../../lib/camBar';
import {
  hidingOf,
  numberSpan,
  sharedColor,
  sharedSummary,
  type GroupRowData,
} from '../../lib/camGroupRows';
import { isSelected } from '../../lib/camItems';
import { useCam } from '../../store/cam';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { Label } from '../../ui/label';
import { ColorPill } from '../CamColors';
import { Icon } from '../Icon';
import { ItemRow, sameRow } from './CamRows';

/**
 * Whether the row of a group has to be drawn again for new items: where the group, the numbers and every part are the same –
 * or a part differs only by where it lies (`sameRow`, the rule of a single part's row: moving, turning or mirroring a raster
 * of 600 draws one row, not a row for every step of the finger). Everything else is compared as it stands.
 */
export function sameGroupRow(a: GroupRowData, b: GroupRowData): boolean {
  if (a.group !== b.group || a.items.length !== b.items.length) return false;
  for (let i = 0; i < a.items.length; i++) {
    if (a.numbers[i] !== b.numbers[i]) return false;
    const x = a.items[i]!;
    const y = b.items[i]!;
    if (x !== y && !sameRow({ item: x, n: 0 }, { item: y, n: 0 })) return false;
  }
  return true;
}

/**
 * A group of two or more parts in the list of the parts window: ONE row – the raster, a file's contours, what was grouped by
 * hand – that is picked, hidden and removed as one thing, as the table moves it (a group is rigid). Its head has the box
 * that takes the whole group into the selection or out of it, the button that unfolds the parts inside, the name (where the
 * parts stand in the list – what tells one group from another, so it comes first, as a part's number does – and how many
 * contours), the colour where all parts have the same one and the eye of the whole group; under it – the line – the word of
 * the eye's state where any part is hidden, how the group is cut in words (the same words for every part, else "verschieden")
 * and the cross that removes the group. **The state word is in the line, not in the head**: in the head it took the room of the
 * name (55 px of the name's box with "teils ausgeblendet", 86 with "ausgeblendet", at the 384 px window – "Grup…"); the head has
 * the same controls and the same room in every state, the name at least 120 px wide. The parts stand below it as the rows they are
 * (`ItemRow`) only while it is unfolded – and only while the window is open (the list is mounted then): a raster of 600 mounts
 * one row until somebody asks. Every control is a target high and 8 px from the next, like the head of a part's row, and the row
 * is as tall as any – a hidden group is set apart (dashed, a word, the eye-off icon), never faded.
 */
export const GroupRow = memo(function GroupRow({ group, items, numbers }: GroupRowData) {
  // A group is selected as a whole in every form a selection takes (a number, a list, everything)
  const selected = useCam((s) => isSelected(items[0]!, s.selected));
  // A tap on the one selected group lets go of it; from "everything" or several it picks this group alone
  const alone = useCam((s) => s.selected === group);
  const open = useUi((s) => s.groupsOpen.has(group));
  const toggleOpen = useUi((s) => s.toggleGroupOpen);
  const settings = useCam((s) => s.settings);
  const colors = useCam((s) => s.project?.colors);
  const cam = useCam.getState();
  const hiding = hidingOf(items);
  const color = sharedColor(items);
  const hidden = hiding === 'all';
  const summary = useMemo(
    () => sharedSummary(items, (i) => rowSummary(i, colors, settings), t('cam.group.mixed')),
    [items, colors, settings],
  );
  const words = { m: items.length, span: numberSpan(numbers) };
  const name = t('cam.group.rowName', words);
  const eye = t(hidden ? 'cam.group.showOf' : 'cam.group.hideOf', words);
  const fold = t(open ? 'cam.group.fold' : 'cam.group.unfold', words);
  const choose = () => cam.select(alone ? null : group);
  return (
    <li
      className={`cam-row cam-group-row${selected ? ' selected' : ''}${hidden ? ' hidden-part' : ''}`}
      data-testid="cam-group-row"
      data-group={group}
      data-count={items.length}
    >
      <div className="cam-head">
        {/* Takes the whole group into the selection or out of it – the way to add to a selection by touch */}
        <Label className="cam-pick" data-testid="cam-group-pick">
          <Checkbox
            checked={selected}
            aria-label={t('cam.group.pick', words)}
            onCheckedChange={() => cam.toggleSelect(group)}
          />
        </Label>
        <Button
          variant="outline"
          size="icon"
          aria-label={fold}
          title={fold}
          aria-expanded={open}
          data-testid="cam-group-toggle"
          onClick={() => toggleOpen(group)}
        >
          {open ? (
            <ChevronDownIcon aria-hidden="true" size={22} />
          ) : (
            <ChevronRightIcon aria-hidden="true" size={22} />
          )}
        </Button>
        <button
          type="button"
          className="cam-name"
          title={name}
          aria-pressed={selected}
          onClick={choose}
        >
          {name}
        </button>
        {color !== undefined ? <ColorPill id={color} /> : null}
        {/* Hides every part where any is in sight, shows every part where none is: one step either way */}
        <Button
          variant="outline"
          size="icon"
          aria-label={eye}
          title={eye}
          data-testid="cam-group-eye"
          onClick={() => cam.setGroupHidden(group, !hidden)}
        >
          <Icon name={hidden ? 'eyeOff' : 'eye'} size={22} />
        </Button>
      </div>
      {/* The line under the head, a slot of one height whatever it says: the state of the eye in a word where any part is
          hidden (never the dashed row alone) and how the group is cut, in words – the way to select it as the name is */}
      <div className="cam-group-line">
        {hiding !== 'none' ? (
          <span className="cam-state" data-testid="cam-group-state">
            {t(hidden ? 'cam.hide.state' : 'cam.group.statePart')}
          </span>
        ) : null}
        <button
          type="button"
          className="cam-summary"
          data-testid="cam-group-summary"
          title={summary}
          onClick={choose}
        >
          {summary}
        </button>
      </div>
      <Button
        variant="outline"
        size="sm"
        aria-label={t('cam.group.removeOf', words)}
        data-testid="cam-group-remove"
        onClick={() => cam.removeGroup(group)}
      >
        ×
      </Button>
      {open ? (
        <ul className="cam-list cam-group-parts" data-testid="cam-group-parts">
          {items.map((item, i) => (
            <ItemRow key={item.id} item={item} n={numbers[i]!} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}, sameGroupRow);
