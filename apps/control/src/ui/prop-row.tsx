import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './utils';

/*
 * The rows of the properties window (Layout M, decision 8 of `docs/cam-umbau-entscheidungen.md`: "name left, value right,
 * below it a grid of symbol buttons", after the model of Estlcam – its coloured value fields are NOT taken over: a field is
 * the plain `--input` surface, a value that differs is marked by a dot and a word (`Deviation`), never by a tint).
 *
 *   <PropRow label="Breite" unit="mm">   the name left (14 px, the text colour), the control right
 *     <NumberField bare … />             the control keeps its own full accessible name ("Breite (mm)")
 *   </PropRow>
 *
 * **The visible word is not the control's name.** The row is a `<label>` (a tap on the word focuses the field; a checkbox
 * row is wholly the target), but the control carries an `aria-label` that stays what the specs, the number pad (`labelOf`
 * reads it for its title and its unit) and a screen reader know – "Frästiefe Kontur 3 (mm)" where the word says "Frästiefe",
 * "Werkzeug von Teil 2" where it says "Werkzeug". An `aria-label` wins over a wrapping `<label>`, so nothing is said twice.
 * This is the pattern of `Labelled` in `CamColors.tsx`, not Base UI's `FieldLabel`, which would take the name over.
 *
 * A row is one control high (`--target` and the two borders of a field's shell), 8 px from the next, and never changes its
 * height with a state: what a value has to say besides – a hint, a refusal – stands below the row, in a place of its own.
 * The look is `styles/camprops.css`.
 */

/** The units a label may end with in brackets, which the row sets as a quiet suffix after the number */
const UNITS = new Set(['mm', '°', '%', '± %', 'mm/min', '1/min', 'U/min']);

/**
 * "Breite (mm)" → the word "Breite" and the unit "mm"; a label that does not end in a plain unit ("Schlichtzugabe (mm, 0 = aus)",
 * "Anzahl Stege") is the word as it stands, no unit. The accessible name of a control is never this – it stays the whole label.
 */
export function splitLabel(text: string): { name: string; unit: string | null } {
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(text);
  if (m && UNITS.has(m[2]!)) return { name: m[1]!, unit: m[2]! };
  return { name: text, unit: null };
}

type RowProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** The visible name on the left */
  label: ReactNode;
  /** After the name: a mark of a value that differs (`Deviation`) */
  mark?: ReactNode;
  children?: ReactNode;
  /** The anchor of the quick search (`data-find`) */
  find?: string;
  testId?: string;
  hidden?: boolean;
  /**
   * `row` (the default): a plain box – the word names nothing by itself, the control carries its own `aria-label`, so a query by
   * label finds one control for one name, as it did before the rows. `label` for a switch: the row is the control's label, so a tap
   * on the word switches it and the whole row is the target (and its name is the word). Never a label around several buttons
   * (a segmented choice): it would hand a tap on its name to the first of them.
   */
  as?: 'row' | 'label';
};

/**
 * One value: its name on the left, its control (field, select, checkbox, segmented choice) on the right. Only a switch's row is a
 * `<label>` (`as="label"`): the visible word is no second name for a field or a select, whose `aria-label` says what it is.
 */
export function PropRow({
  label,
  mark,
  children,
  find,
  testId,
  className,
  as = 'row',
  ...rest
}: RowProps) {
  const inner = (
    <>
      <span className="prop-label">
        {label}
        {mark}
      </span>
      <span className="prop-value">{children}</span>
    </>
  );
  const common = { className: cn('prop-row', className), 'data-find': find, 'data-testid': testId };
  return as === 'label' ? (
    <label {...common} {...(rest as HTMLAttributes<HTMLLabelElement>)}>
      {inner}
    </label>
  ) : (
    <div {...common} {...(rest as HTMLAttributes<HTMLDivElement>)}>
      {inner}
    </div>
  );
}

/**
 * Two values that belong together in one row – the size (B, H), the place (X, Y) – where the window is short of height. The
 * row's name names the pair; each field has its own caption (one short letter or word, `aria-hidden`: the field's accessible
 * name is its whole label) and its own `aria-label`. A group, not a label: it holds two controls.
 */
export function PropPair({
  label,
  unit,
  mark,
  name,
  children,
  find,
  testId,
  className,
  hidden,
}: {
  label: ReactNode;
  /** The unit both fields are in, a quiet suffix after the row's name (the fields have no room for their own) */
  unit?: string | null;
  /** After the word: a mark of a value that differs (`Deviation`), which speaks for itself – so it is outside what is hidden */
  mark?: ReactNode;
  /** The pair's accessible name (the group's) */
  name: string;
  children: ReactNode;
  find?: string;
  testId?: string;
  className?: string;
  hidden?: boolean;
}) {
  return (
    <div
      className={cn('prop-row prop-pair', className)}
      role="group"
      aria-label={name}
      data-find={find}
      data-testid={testId}
      hidden={hidden}
    >
      <span className="prop-label">
        <span aria-hidden="true">
          {label}
          {unit ? <span className="prop-sub"> {unit}</span> : null}
        </span>
        {mark}
      </span>
      <span className="prop-value prop-cells">{children}</span>
    </div>
  );
}

/** One field of a `PropPair`: its short caption, then its control. The caption is for the eye; the field carries its own name. */
export function PropCell({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="prop-cell">
      <span className="prop-cap" aria-hidden="true">
        {caption}
      </span>
      {children}
    </div>
  );
}

/** A heading between groups of rows: quiet, 14 px, one line */
export function PropSection({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('prop-section', className)}>{children}</h3>;
}

/**
 * A grid of symbol buttons: a group of its own name (the buttons carry theirs), as many to a line as fit, 8 px apart. The
 * buttons are 44 px squares; with "Beschriftungen zeigen" the grid is a fixed one of two equal columns, the symbol left and its
 * word right (`GridButton`, `camprops.css`) – the same cells for every grid, never chips of their own widths that wrap.
 */
export function SymbolGrid({
  label,
  children,
  find,
  testId,
  className,
  hidden,
}: {
  label: string;
  children: ReactNode;
  find?: string;
  testId?: string;
  className?: string;
  hidden?: boolean;
}) {
  return (
    <div
      className={cn('symbol-grid', className)}
      role="group"
      aria-label={label}
      data-find={find}
      data-testid={testId}
      hidden={hidden}
    >
      {children}
    </div>
  );
}
