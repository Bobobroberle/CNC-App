// @vitest-environment jsdom
import { DEFAULT_TOOLS } from '@lowrider/workshop';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolLibrary } from '../src/components/ToolLibrary';
import { t } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { useWorkshop } from '../src/store/workshop';

// jsdom has no observers; the segmented control wants them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

/**
 * The tool editor's own cutting values – the entry angle, which the tool names for the ramp and the helix: typed, kept,
 * shown again, and refused outside what the library takes (above 90°, and 0 or less).
 */

const ANGLE = () => screen.getByLabelText<HTMLInputElement>(t('tools.fields.cutRamp'));
const SAVE = () => screen.getByRole<HTMLButtonElement>('button', { name: t('tools.save') });
const mill6 = () => useWorkshop.getState().tools.find((x) => x.id === 't3')!;
/** Opens the editor of the 6 mm end mill (T3) */
const edit = () => {
  const row = screen.getByText('Schaftfräser 6 mm').closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: t('tools.edit') }));
};
const type = (text: string) => fireEvent.change(ANGLE(), { target: { value: text } });

describe('the entry angle in the tool editor', () => {
  beforeEach(() => {
    useWorkshop.setState({ tools: DEFAULT_TOOLS.map((x) => ({ ...x })) });
    render(<ToolLibrary />);
  });
  afterEach(cleanup);

  it('is a field of the own cutting values, empty where the tool has none – and says what it is for', () => {
    edit();
    const field = ANGLE();
    expect(field.value).toBe('');
    expect(field.inputMode).toBe('decimal');
    // it stands with the other own values, after the stepover
    const grid = screen.getByTestId('tool-cutting');
    expect(grid.contains(field)).toBe(true);
    expect([...grid.querySelectorAll('input')].map((i) => i.value)).toEqual([
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
    expect([...grid.querySelectorAll('label')].at(-1)!.textContent).toBe(t('tools.fields.cutRamp'));
    // the hint: one number for the ramp and the helix – and the way for the drawing's own tool
    const hint = screen.getByTestId('tool-ramp-hint').textContent!;
    expect(hint).toBe(t('tools.cutRampHint'));
    for (const word of ['Rampe', 'Helix', '90', 'Werte aus Werkzeug und Material vorschlagen']) {
      expect(hint).toContain(word);
    }
    // it promises no more than the library does: from 0.5° on, and 90 = straight down for the ramp only
    expect(hint).toContain('0,5°');
    expect(hint).toContain('nur für die Rampe');
    expect(en.tools.cutRampHint).toContain('0.5°');
    expect(en.tools.cutRampHint).toContain('ramp only');
    // short: the old text was about 400 characters and 7–8 lines in the editor
    for (const dict of [de, en]) expect(dict.tools.cutRampHint.length).toBeLessThan(280);
    expect(SAVE().disabled).toBe(false);
  });

  it('is typed with a comma, saved on the tool, and shown again when the tool is opened anew', () => {
    edit();
    type('3,5');
    expect(SAVE().disabled).toBe(false);
    fireEvent.click(SAVE());
    expect(mill6().cutting).toEqual({ rampAngle: 3.5 });
    // the editor is closed; opened again it shows what was typed, in the language's way of writing a number
    expect(screen.queryByTestId('tool-cutting')).toBeNull();
    edit();
    expect(ANGLE().value).toBe('3,5');
    // another own value beside it keeps both; emptying the angle takes just that key away
    fireEvent.change(screen.getByLabelText(t('tools.fields.cutFeed')), {
      target: { value: '900' },
    });
    fireEvent.click(SAVE());
    expect(mill6().cutting).toEqual({ feed: 900, rampAngle: 3.5 });
    edit();
    type('');
    fireEvent.click(SAVE());
    expect(mill6().cutting).toEqual({ feed: 900 });
    // and with nothing typed at all the tool has no cutting values: no empty object left behind
    edit();
    fireEvent.change(screen.getByLabelText(t('tools.fields.cutFeed')), { target: { value: '' } });
    fireEvent.click(SAVE());
    expect('cutting' in mill6()).toBe(false);
  });

  it('takes 90 – straight down – and 0.1, and a point as well as a comma', () => {
    for (const [typed, kept] of [
      ['90', 90],
      ['0,1', 0.1],
      ['12.5', 12.5],
    ] as const) {
      edit();
      type(typed);
      expect(SAVE().disabled, typed).toBe(false);
      fireEvent.click(SAVE());
      expect(mill6().cutting?.rampAngle, typed).toBe(kept);
    }
  });

  it('is refused above 90, at 0, below 0 and where it is no number: the warning shows and the tool is not saved', () => {
    edit();
    const before = JSON.stringify(mill6());
    for (const typed of ['90,1', '91', '1000', '0', '-5', '-0,5', 'steil', '3,5,2']) {
      type(typed);
      expect(SAVE().disabled, typed).toBe(true);
      expect(screen.getByText(t('tools.invalid')), typed).toBeTruthy();
    }
    // a click on the closed button saves nothing
    fireEvent.click(SAVE());
    expect(JSON.stringify(mill6())).toBe(before);
    // corrected, it can be saved again
    type('4');
    expect(SAVE().disabled).toBe(false);
    expect(screen.queryByText(t('tools.invalid'))).toBeNull();
  });

  it('is said in the warning, in German and in English', () => {
    for (const dict of [de, en]) {
      expect(dict.tools.invalid).toContain('90');
      expect(dict.tools.fields.cutRamp).toContain('°');
      expect(dict.tools.cutRampHint).toContain('90');
    }
    expect(de.tools.fields.cutRamp).toBe('Eintauchwinkel (°)');
  });
});
