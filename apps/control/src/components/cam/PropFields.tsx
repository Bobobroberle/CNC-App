import { useId, type ComponentProps, type ReactNode } from 'react';
import { t, type MessageKey } from '../../i18n';
import { useUi } from '../../store/ui';
import { Checkbox } from '../../ui/checkbox';
import { NativeSelect } from '../../ui/native-select';
import { SymbolButton, type SymbolButtonProps } from '../../ui/name-hint';
import { PropCell, PropPair, PropRow, splitLabel } from '../../ui/prop-row';
import { cn } from '../../ui/utils';
import { NumberField, type NumberFieldProps } from '../camParts';
import { Icon, type IconName } from '../Icon';

/*
 * What the properties window is made of (`ui/prop-row.tsx` is the frame): the rows that wrap the controls the cards had,
 * and the button of a symbol grid. Every control keeps the accessible name it had – the row's visible word is only the short
 * form of it – so a spec, the number pad and a screen reader find what they always found.
 */

/** A label as the field has it: a message key or text that is already made */
type Label = MessageKey | { text: string };
const textOf = (label: Label) => (typeof label === 'string' ? t(label) : label.text);

export type NumberRowProps = Omit<NumberFieldProps, 'bare' | 'find' | 'label'> & {
  /** The whole label of the field: its accessible name, and – without its unit – the word of the row */
  label: Label;
  /** The visible label the row's word and unit are taken from, where it is not the label itself ("Frästiefe (mm)" for a field named "Frästiefe (mm) von Farbe A") */
  visible?: string;
  /** A mark of a value that differs (`Deviation`) */
  mark?: ReactNode;
  find?: string;
  /** `data-testid` of the row */
  rowId?: string;
};

/** A number: its name on the left, the field on the right with its unit as a quiet suffix after the number */
export function NumberRow({ label, visible, mark, find, rowId, ...field }: NumberRowProps) {
  const { name, unit } = splitLabel(visible ?? textOf(label));
  return (
    <PropRow label={name} mark={mark} find={find} testId={rowId}>
      <span className="prop-num" data-unit={unit ?? undefined}>
        <NumberField bare label={label} {...field} />
        {unit ? (
          <span className="prop-unit" aria-hidden="true">
            {unit}
          </span>
        ) : null}
      </span>
    </PropRow>
  );
}

/** Two numbers of one row: the size, the place. Each field has its own caption and its own whole accessible name. */
export function NumberPair({
  label,
  unit,
  mark,
  name,
  first,
  second,
  find,
  rowId,
  hidden,
}: {
  /** The row's word */
  label: string;
  unit?: string | null;
  /** A mark of a value that differs (`Deviation`) after the row's word – one for the pair, where either field differs */
  mark?: ReactNode;
  /** The group's accessible name */
  name: string;
  first: NumberRowProps & { caption: string };
  second: NumberRowProps & { caption: string };
  find?: string;
  rowId?: string;
  hidden?: boolean;
}) {
  const cell = ({
    caption,
    label: l,
    visible: _v,
    mark: _m,
    find: _f,
    rowId: _r,
    ...f
  }: NumberRowProps & { caption: string }) => (
    <PropCell caption={caption}>
      <NumberField bare label={l} {...f} />
    </PropCell>
  );
  return (
    <PropPair
      label={label}
      unit={unit}
      mark={mark}
      name={name}
      find={find}
      testId={rowId}
      hidden={hidden}
    >
      {cell(first)}
      {cell(second)}
    </PropPair>
  );
}

/** A choice of a list: its short name on the left, the select on the right; the select keeps its own name and test id */
export function SelectRow({
  word,
  mark,
  find,
  rowId,
  className,
  children,
  ...select
}: Omit<ComponentProps<typeof NativeSelect>, 'children'> & {
  /** The visible name; the select's own `aria-label` is its accessible one */
  word: ReactNode;
  mark?: ReactNode;
  /** The anchor of the quick search, on the row */
  find?: string;
  rowId?: string;
  children: ReactNode;
}) {
  return (
    <PropRow label={word} mark={mark} find={find} testId={rowId} className={className}>
      <NativeSelect {...select}>{children}</NativeSelect>
    </PropRow>
  );
}

/**
 * A switch: its name on the left, the checkbox on the right – the whole row is the target, as the label of a checkbox always was.
 *
 * **With an `extra` slot the row is no label** (the tabs: "Haltestege" and "Stege einstellen"): a label around both would
 * reach – with its whole box – up to the button, so a tap just left of it switched the tabs instead of opening their panel (a
 * hit area that met the button at 0 px, measured by the review of Stage 3.2). Here the row is a plain box, the visible WORD is
 * the `<label htmlFor>` of the checkbox (the left column, up to the checkbox) and the button stands 8 px from the checkbox with
 * nothing between that takes a tap. The names stay: the checkbox's own `aria-label`, the button's own – the word names the
 * checkbox by the same words.
 */
export function CheckRow({
  word,
  mark,
  find,
  rowId,
  className,
  hidden,
  extra,
  ...box
}: ComponentProps<typeof Checkbox> & {
  word: ReactNode;
  mark?: ReactNode;
  find?: string;
  rowId?: string;
  hidden?: boolean;
  /**
   * A button that goes with the switch and stands beside it (the tabs: "Stege einstellen"); `null` where it is not there at the
   * moment (the row is the same without it). The checkbox needs its own `aria-label` – it is what names it, the row's word is
   * only the same words for the eye.
   */
  extra?: ReactNode;
}) {
  const own = useId();
  // (`null` is a slot too: the row keeps its structure whether or not the button is there, so opening the panel the button goes
  // to – or switching the tabs off – never makes the row a different element and the checkbox a new one)
  if (extra !== undefined) {
    const id = box.id ?? own;
    return (
      <PropRow
        label={
          <label htmlFor={id} className="prop-check-word">
            {word}
          </label>
        }
        mark={mark}
        find={find}
        testId={rowId}
        className={cn('prop-check prop-check-split', className)}
        hidden={hidden}
      >
        <Checkbox {...box} id={id} />
        {extra}
      </PropRow>
    );
  }
  return (
    <PropRow
      label={word}
      mark={mark}
      find={find}
      testId={rowId}
      className={cn('prop-check', className)}
      hidden={hidden}
      as="label"
    >
      <Checkbox {...box} />
    </PropRow>
  );
}

/** A choice between buttons (a segmented control): its name on the left, the control on the right. Not a label: it holds several buttons. */
export function ChoiceRow({
  word,
  find,
  rowId,
  className,
  children,
}: {
  word: ReactNode;
  find?: string;
  rowId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <PropRow label={word} find={find} testId={rowId} className={className}>
      {children}
    </PropRow>
  );
}

/**
 * One button of a symbol grid (`SymbolGrid`): its symbol alone, 44 px square – its name is the accessible name, the tooltip
 * and what a long press shows (`SymbolButton`). With "Beschriftungen zeigen" (`useUi.labels`) the word stands beside the
 * symbol and the grid is a fixed one of two equal columns (`data-labelled`, `camprops.css`: the symbol left, the word right, cut
 * with an ellipsis where it is long – the button's title has it whole). A closed one keeps its reason (`reason`, shown on a tap).
 */
export function GridButton({
  icon,
  word,
  className,
  children,
  ...props
}: Omit<SymbolButtonProps, 'children'> & {
  icon: IconName;
  /** The word beside the symbol where the labels are on; the button's `name` is its accessible name either way */
  word?: string;
  className?: string;
  children?: ReactNode;
}) {
  const labels = useUi((s) => s.labels) && word !== undefined;
  return (
    <SymbolButton
      variant="outline"
      size={labels ? 'default' : 'icon'}
      className={cn('grid-button', className)}
      data-labelled={labels ? '' : undefined}
      {...props}
    >
      <Icon name={icon} size={22} />
      {labels ? <span className="prop-word">{word}</span> : null}
      {children}
    </SymbolButton>
  );
}
