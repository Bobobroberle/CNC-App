// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CheckRow,
  ChoiceRow,
  GridButton,
  NumberPair,
  NumberRow,
  SelectRow,
} from '../src/components/cam/PropFields';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { useUi } from '../src/store/ui';
import { PropRow, splitLabel, SymbolGrid } from '../src/ui/prop-row';

/**
 * The rows of the properties window (`ui/prop-row.tsx`, `components/cam/PropFields.tsx`, `styles/camprops.css`): the name of a
 * value on the left, the value on the right, a grid of symbol buttons for the actions. What these cases hold: **the visible
 * word is not the control's name** – a field is named by its `aria-label`, so the number pad, the specs and a screen reader
 * find what they always found while the row says the short word and sets the unit after the number –, the 44 px of every row
 * and every symbol, and that no value field is tinted (decision 8: "die farbigen Wertfelder von Estlcam werden nicht
 * übernommen").
 */

const css = readFileSync(join(__dirname, '../src/styles/camprops.css'), 'utf8');
/** The declarations of the first rule that has exactly this selector in `camprops.css` */
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};

describe('the short word of a label', () => {
  it('splits a unit that ends the label and nothing else', () => {
    expect(splitLabel('Breite (mm)')).toEqual({ name: 'Breite', unit: 'mm' });
    expect(splitLabel('Winkel (°)')).toEqual({ name: 'Winkel', unit: '°' });
    expect(splitLabel('Bahnabstand Tasche (%)')).toEqual({ name: 'Bahnabstand Tasche', unit: '%' });
    expect(splitLabel('Buchstabenabstand (± %)')).toEqual({
      name: 'Buchstabenabstand',
      unit: '± %',
    });
    expect(splitLabel('Vorschub (mm/min)')).toEqual({ name: 'Vorschub', unit: 'mm/min' });
    expect(splitLabel('Drehzahl (1/min)')).toEqual({ name: 'Drehzahl', unit: '1/min' });
    // a bracket that says more than a unit stays in the word; a word without a bracket has no unit; a unit in the middle is none
    expect(splitLabel('Schlichtzugabe (mm, 0 = aus)')).toEqual({
      name: 'Schlichtzugabe (mm, 0 = aus)',
      unit: null,
    });
    expect(splitLabel('Anzahl Stege')).toEqual({ name: 'Anzahl Stege', unit: null });
    expect(splitLabel('Frästiefe (mm) von Farbe A')).toEqual({
      name: 'Frästiefe (mm) von Farbe A',
      unit: null,
    });
    expect(splitLabel('(mm)')).toEqual({ name: '(mm)', unit: null });
  });

  // every label the window sets in a row, in both languages: what is cut off is the unit and nothing but the unit
  const KEYS = [
    'cam.fields.w',
    'cam.fields.h',
    'cam.fields.r',
    'cam.fields.d',
    'cam.fields.l',
    'cam.fields.slotW',
    'cam.fields.nx',
    'cam.fields.ny',
    'cam.fields.px',
    'cam.fields.py',
    'cam.fields.rx',
    'cam.fields.ry',
    'cam.fields.points',
    'cam.fields.outer',
    'cam.fields.inner',
    'cam.fields.teeth',
    'cam.fields.root',
    'cam.fields.turns',
    'cam.fields.start',
    'cam.fields.end',
    'cam.arrange.x',
    'cam.arrange.y',
    'cam.arrange.cx',
    'cam.arrange.cy',
    'cam.arrange.angle',
    'cam.radii.ul',
    'cam.radii.ur',
    'cam.radii.ll',
    'cam.radii.lr',
    'cam.nest.gap',
    'cam.text.height',
    'cam.text.spacing',
    'cam.text.lineSpacing',
    'cam.raster.columns',
    'cam.raster.rows',
    'cam.raster.gap',
    'cam.raster.pitch',
    'cam.path.helixDiameter',
    'cam.path.peck',
    'cam.path.peckRetract',
    'cam.depth',
    'cam.engraveDepth',
    'cam.feed',
    'cam.allowance',
    'cam.stepdown',
    'cam.plungeFeed',
    'cam.rpm',
    'cam.rampAngle',
    'cam.stepover',
    'cam.safeZ',
    'cam.tabWidth',
    'cam.tabHeight',
    'cam.tabCount',
    'cam.tabCountField',
    'cam.tabWidthField',
    'cam.tabHeightField',
    'cam.colors.depth',
    'cam.colors.engraveDepth',
    'cam.colors.tabCount',
    'cam.colors.tabWidth',
    'cam.colors.tabHeight',
    'flip.thickness',
  ] as const;
  const read = (dict: unknown, key: string): string =>
    key
      .split('.')
      .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], dict) as string;

  for (const [language, dict] of [
    ['de', de],
    ['en', en],
  ] as const) {
    it(`keeps the whole label as the sum of word and unit – every label of the window, ${language}`, () => {
      for (const key of KEYS) {
        const text = read(dict, key);
        expect(typeof text, key).toBe('string');
        const { name, unit } = splitLabel(text);
        expect(name.trim().length, key).toBeGreaterThan(0);
        // nothing is lost: the word and the unit say what the label said
        expect(unit === null ? name : `${name} (${unit})`, key).toBe(text);
        // the word carries no bracket of a plain unit
        if (unit !== null) expect(name, key).not.toMatch(/\((mm|°|%|± %|mm\/min|1\/min|U\/min)\)$/);
      }
    });
  }
});

describe('a row names a value on the left and keeps the control its own name', () => {
  afterEach(cleanup);

  it('says the short word and the unit after the number, and the field is still "Breite (mm)"', () => {
    render(<NumberRow label="cam.fields.w" value={55} onChange={() => {}} />);
    const field = screen.getByRole('textbox', { name: 'Breite (mm)' });
    // exactly one control has the name – by label text and by role
    expect(screen.getAllByLabelText('Breite (mm)')).toHaveLength(1);
    const row = field.closest('.prop-row')!;
    // the row is a plain box: the word is no second name – a query by the word finds nothing, one by the name finds one
    expect(row.tagName).toBe('DIV');
    expect(screen.queryAllByLabelText('Breite')).toHaveLength(0);
    expect(row.querySelector('.prop-label')!.textContent).toBe('Breite');
    const unit = row.querySelector('.prop-unit')!;
    expect(unit.textContent).toBe('mm');
    // the unit is a suffix for the eye, no second name: it is hidden from assistive technology and takes no press
    expect(unit.getAttribute('aria-hidden')).toBe('true');
    expect(row.querySelector('.prop-num')!.getAttribute('data-unit')).toBe('mm');
  });

  it('survives a changed visible label: the name stays what the control was given, the word is the label’s own or the one asked for', () => {
    render(
      <NumberRow
        label={{ text: 'Frästiefe Kontur 3 (mm)' }}
        visible="Frästiefe (mm)"
        value={6}
        onChange={() => {}}
      />,
    );
    // the number pad reads its title and its unit from this name (`labelOf`, `unitOf`)
    expect(screen.getByRole('textbox', { name: 'Frästiefe Kontur 3 (mm)' })).not.toBeNull();
    expect(document.querySelector('.prop-label')!.textContent).toBe('Frästiefe');
    expect(document.querySelector('.prop-unit')!.textContent).toBe('mm');
    expect(screen.queryByRole('textbox', { name: 'Frästiefe' })).toBeNull();
  });

  it('has no unit where the label has none, and the placeholder and the typing of the field are the field’s own', () => {
    const changed = vi.fn();
    render(
      <NumberRow label="cam.raster.columns" value={undefined} placeholder="3" onChange={changed} />,
    );
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Spalten' });
    expect(field.placeholder).toBe('3');
    expect(document.querySelector('.prop-unit')).toBeNull();
    expect(document.querySelector('.prop-num')!.hasAttribute('data-unit')).toBe(false);
    fireEvent.change(field, { target: { value: '4' } });
    expect(changed).toHaveBeenCalledWith(4);
  });

  it('carries the anchor of the quick search on the row, and a mark after the word', () => {
    render(
      <NumberRow
        label="cam.depth"
        find="cam-default-depth"
        mark={<span data-testid="dot" />}
        value={6}
        onChange={() => {}}
      />,
    );
    const row = document.querySelector('[data-find="cam-default-depth"]')!;
    expect(row.classList.contains('prop-row')).toBe(true);
    expect(
      within(row as HTMLElement)
        .getByTestId('dot')
        .closest('.prop-label'),
    ).not.toBeNull();
  });

  it('puts two values of one row in a group, each with its caption and its own whole name', () => {
    render(
      <NumberPair
        label="Größe"
        unit="mm"
        name="Größe (mm)"
        first={{ label: 'cam.fields.w', caption: 'B', value: 100, onChange: () => {} }}
        second={{ label: 'cam.fields.h', caption: 'H', value: 60, onChange: () => {} }}
      />,
    );
    const group = screen.getByRole('group', { name: 'Größe (mm)' });
    expect(group.classList.contains('prop-pair')).toBe(true);
    expect(within(group).getByRole('textbox', { name: 'Breite (mm)' })).not.toBeNull();
    expect(within(group).getByRole('textbox', { name: 'Höhe (mm)' })).not.toBeNull();
    // the captions are for the eye – the names of the fields are the whole words, and a caption labels nothing
    expect(screen.queryAllByLabelText('B')).toHaveLength(0);
    expect(screen.queryAllByLabelText('H')).toHaveLength(0);
    const captions = Array.from(group.querySelectorAll('.prop-cap'));
    expect(captions.map((c) => c.textContent)).toEqual(['B', 'H']);
    expect(captions.every((c) => c.getAttribute('aria-hidden') === 'true')).toBe(true);
    // the unit is said once, after the row’s word
    expect(group.querySelector('.prop-sub')!.textContent?.trim()).toBe('mm');
    expect(group.querySelector('.prop-unit')).toBeNull();
  });

  it('a select and a switch keep their own names; a switch row is wholly the target, a choice between buttons is no label', () => {
    const toggled = vi.fn();
    render(
      <>
        <SelectRow
          word="Richtung"
          aria-label="Laufrichtung von Teil 2"
          value="a"
          onChange={() => {}}
        >
          <option value="a">A</option>
        </SelectRow>
        <CheckRow
          word="Haltestege"
          checked={false}
          onCheckedChange={toggled}
          extra={
            <button type="button" aria-label="Stege von Teil 2 einstellen">
              Stege einstellen
            </button>
          }
          aria-label="Haltestege"
        />
        <ChoiceRow word="Eintauchen">
          <div role="group" aria-label="Eintauchen von Teil 2">
            <button type="button">Rampe</button>
          </div>
        </ChoiceRow>
      </>,
    );
    expect(screen.getByRole('combobox', { name: 'Laufrichtung von Teil 2' })).not.toBeNull();
    // the row says "Richtung"; a query by that word finds no second control (the select is "Laufrichtung von Teil 2")
    expect(document.querySelector('.prop-label')!.textContent).toBe('Richtung');
    expect(screen.queryAllByLabelText('Richtung')).toHaveLength(0);
    expect(document.querySelector('.prop-row')!.tagName).toBe('DIV');
    // the switch keeps its own name, whatever stands beside it – and the button beside it its own
    const box = screen.getByRole('checkbox', { name: 'Haltestege' });
    expect(screen.getByRole('button', { name: 'Stege von Teil 2 einstellen' })).not.toBeNull();
    fireEvent.click(box);
    expect(toggled).toHaveBeenCalledTimes(1);
    // a tap on the button beside the switch does not switch it
    fireEvent.click(screen.getByRole('button', { name: 'Stege von Teil 2 einstellen' }));
    expect(toggled).toHaveBeenCalledTimes(1);
    // the row of a choice between buttons is no <label>: a tap on its word must not press the first button
    const choice = screen.getByText('Eintauchen').closest('.prop-row')!;
    expect(choice.tagName).toBe('DIV');
    // a switch WITH a button beside it is no label either: a label around both would reach the button with its whole box (a tap
    // just left of the button switched the tabs instead of opening their panel). The word is the box's own label.
    const split = box.closest('.prop-row')!;
    expect(split.tagName).toBe('DIV');
    expect(split.classList.contains('prop-check-split')).toBe(true);
    expect(split.querySelector('label')!.textContent).toBe('Haltestege');
    expect(split.querySelectorAll('label')).toHaveLength(1);
    // … and it is a label of the box only: the hidden input of the checkbox is what its `for` names, the button is not inside it
    const word = split.querySelector('label')!;
    expect(word.getAttribute('for')).toBe(split.querySelector('input[type="checkbox"]')!.id);
    expect(word.contains(screen.getByRole('button', { name: 'Stege von Teil 2 einstellen' }))).toBe(
      false,
    );
    // a tap on the word switches it (the label's activation), as the whole row did
    fireEvent.click(word);
    expect(toggled).toHaveBeenCalledTimes(2);
  });

  it('a switch without a button beside it is wholly the target: its row is the label, and a tap on the word switches it', () => {
    const toggled = vi.fn();
    render(
      <CheckRow
        word="Ecken meiden"
        checked={false}
        onCheckedChange={toggled}
        aria-label="Ecken meiden"
      />,
    );
    const box = screen.getByRole('checkbox', { name: 'Ecken meiden' });
    const row = box.closest('.prop-row')!;
    expect(row.tagName).toBe('LABEL');
    expect(row.classList.contains('prop-check-split')).toBe(false);
    fireEvent.click(screen.getByText('Ecken meiden'));
    expect(toggled).toHaveBeenCalledTimes(1);
  });

  it('a switch with an empty button slot keeps the same structure whether or not the button is there', () => {
    const { rerender } = render(
      <CheckRow
        word="Haltestege"
        checked
        onCheckedChange={() => {}}
        extra={null}
        aria-label="Haltestege"
      />,
    );
    const first = screen.getByRole('checkbox', { name: 'Haltestege' }).closest('.prop-row')!;
    expect(first.tagName).toBe('DIV');
    rerender(
      <CheckRow
        word="Haltestege"
        checked
        onCheckedChange={() => {}}
        extra={<button type="button">Stege</button>}
        aria-label="Haltestege"
      />,
    );
    // the same row element and the same checkbox: nothing remounted under a finger
    expect(screen.getByRole('checkbox', { name: 'Haltestege' }).closest('.prop-row')).toBe(first);
  });
});

describe('the look of a row, in the style sheet', () => {
  it('is a control high, in the text colour, never tinted – a field is the plain input surface', () => {
    expect(rule('.prop-row')).toMatch(/min-height:\s*calc\(var\(--target\) \+ 2px\)/);
    expect(rule('.prop-label')).toMatch(/color:\s*var\(--foreground\)/);
    expect(rule('.prop-label')).toMatch(/font-size:\s*var\(--text-sm\)/);
    // decision 8: Estlcam's coloured value fields are not taken over – nothing in the rows sets a background or fades
    for (const selector of [
      '.prop-row',
      '.prop-label',
      '.prop-value',
      '.prop-num',
      '.prop-unit',
      '.prop-cells',
      '.prop-cell',
      '.prop-cap',
    ]) {
      expect(rule(selector), selector).not.toMatch(/background|opacity|filter|box-shadow/);
    }
    expect(css).not.toMatch(/tint|color-mix/);
    // the quiet unit is the muted colour at its full strength (4.5:1 is held for it by theme.test), never faded
    expect(rule('.prop-unit')).toMatch(/color:\s*var\(--muted-foreground\)/);
  });

  it('no field of a rendered row is tinted: no inline style, no tint class on the row, its value or its number', () => {
    render(
      <>
        <NumberRow
          label="cam.depth"
          mark={<span className="deviation-dot" />}
          value={6}
          onChange={() => {}}
        />
        <NumberPair
          label="Lage"
          name="Lage (mm)"
          first={{ label: 'cam.arrange.x', caption: 'X', value: 1, onChange: () => {} }}
          second={{ label: 'cam.arrange.y', caption: 'Y', value: 2, onChange: () => {} }}
        />
      </>,
    );
    expect(document.querySelectorAll('[style]')).toHaveLength(0);
    for (const el of Array.from(
      document.querySelectorAll('.prop-row, .prop-value, .prop-num, .prop-cell'),
    )) {
      expect(el.className, el.className).not.toMatch(
        /\b(bg-|tint|text-(primary|destructive|success|warning))/,
      );
    }
    cleanup();
  });

  it('takes `hidden` back wherever it is a grid or a flex box', () => {
    for (const selector of ['.prop-row[hidden]', '.symbol-grid[hidden]']) {
      expect(css, selector).toContain(`\n${selector} {\n  display: none;`);
    }
  });

  it('sets its blocks 8 px apart, and the symbols of a grid 8 px apart', () => {
    for (const selector of ['.cam-selection', '.prop-list', '.symbol-grid', '.prop-buttons']) {
      expect(rule(selector), selector).toMatch(/gap:\s*0\.5rem/);
    }
    expect(rule('.prop-fold')).toMatch(/gap:\s*0\.5rem/);
  });
});

describe('a symbol grid and the buttons in it', () => {
  beforeEach(() => useUi.setState({ labels: false }));
  afterEach(() => {
    cleanup();
    useUi.setState({ labels: false });
  });

  it('is a group of its own name; a button is a 44 px square with its name as name, tooltip and nothing else to read', () => {
    render(
      <SymbolGrid label="Teil bearbeiten">
        <GridButton icon="copy" name="Duplizieren" word="Duplizieren" onClick={() => {}} />
      </SymbolGrid>,
    );
    const group = screen.getByRole('group', { name: 'Teil bearbeiten' });
    const button = within(group).getByRole('button', { name: 'Duplizieren' });
    expect(button.getAttribute('title')).toBe('Duplizieren');
    // the symbol alone: no word on the screen, a size of the chrome's target (`--target` is 44 px inside `.cam-chrome`)
    expect(button.textContent).toBe('');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(button.className).toMatch(/\bsize-target\b/);
    expect(button.className).not.toMatch(/min-h-target/);
  });

  it('shows the word beside the symbol with "Beschriftungen zeigen", and its name does not change', () => {
    useUi.setState({ labels: true });
    render(
      <SymbolGrid label="Ausrichten">
        <GridButton
          icon="alignLeft"
          name="Linksbündig ausrichten"
          word="Links"
          onClick={() => {}}
        />
      </SymbolGrid>,
    );
    const button = screen.getByRole('button', { name: 'Linksbündig ausrichten' });
    expect(button.textContent).toBe('Links');
    expect(button.className).toMatch(/min-h-target/);
    expect(button.className).not.toMatch(/\bsize-target\b/);
  });

  it('a closed button keeps its reason, and a press of it does nothing', () => {
    const pressed = vi.fn();
    render(
      <GridButton
        icon="spreadH"
        name="Waagerecht verteilen: gleiche Abstände"
        word="Abstände ↔"
        disabled
        reason="Mindestens drei"
        onClick={pressed}
      />,
    );
    const button = screen.getByRole('button', { name: 'Waagerecht verteilen: gleiche Abstände' });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('data-reason')).toBe('Mindestens drei');
    expect(button.getAttribute('aria-description')).toBe('Mindestens drei');
    fireEvent.click(button);
    expect(pressed).not.toHaveBeenCalled();
  });

  it('a click calls what it was given', () => {
    const pressed = vi.fn();
    render(<GridButton icon="trash" name="Löschen" onClick={pressed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('PropRow takes a row of its own out of the page with `hidden`', () => {
    render(
      <PropRow label="Name" hidden>
        <input aria-label="x" />
      </PropRow>,
    );
    expect(document.querySelector('.prop-row')!.hasAttribute('hidden')).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
