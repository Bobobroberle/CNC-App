// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Override, OVERRIDE_RANGE } from '../src/components/Override';
import { t } from '../src/i18n';

/** One override as the run panel shows it, at the value the machine reports */
function show(value: number, onChange = vi.fn()) {
  const view = render(<Override label="Vorschub" value={value} onChange={onChange} testId="ov" />);
  return {
    onChange,
    view,
    less: () => screen.getByRole<HTMLButtonElement>('button', { name: 'Vorschub 10 % weniger' }),
    more: () => screen.getByRole<HTMLButtonElement>('button', { name: 'Vorschub 10 % mehr' }),
    reset: () =>
      screen.getByRole<HTMLButtonElement>('button', { name: 'Vorschub zurück auf 100 %' }),
    slider: () => screen.getByRole<HTMLInputElement>('slider'),
    shown: () => screen.getByTestId('ov-value').textContent,
  };
}

afterEach(cleanup);

describe('an override from 10 to 200 %', () => {
  it('has a slider over FluidNC’s whole range, with a step of 1 %', () => {
    const ov = show(100);
    expect(ov.slider().min).toBe('10');
    expect(ov.slider().max).toBe('200');
    expect(ov.slider().step).toBe('1');
    expect(ov.shown()).toBe('100 %');
  });

  it('moves by 10 with − and +, and "100 %" is one tap', () => {
    const ov = show(130);
    fireEvent.click(ov.less());
    expect(ov.onChange).toHaveBeenLastCalledWith(120);
    fireEvent.click(ov.more());
    expect(ov.onChange).toHaveBeenLastCalledWith(140);
    fireEvent.click(ov.reset());
    expect(ov.onChange).toHaveBeenLastCalledWith(100);
    expect(ov.onChange).toHaveBeenCalledTimes(3);
  });

  it('has nothing to reset at 100 % and says so', () => {
    const ov = show(100);
    expect(ov.reset().disabled).toBe(true);
    expect(ov.reset().getAttribute('data-reason')).toBe(t('overrides.atHundred'));
    expect(ov.less().disabled).toBe(false);
    expect(ov.more().disabled).toBe(false);
  });

  it('closes + at 200 % and − at 10 %, each with the reason naming the number – and leaves the way back open', () => {
    const top = show(200);
    expect(top.more().disabled).toBe(true);
    expect(top.more().getAttribute('data-reason')).toBe(t('overrides.atHighest', { max: 200 }));
    expect(top.more().getAttribute('data-reason')).toContain('200 %');
    expect(top.less().disabled).toBe(false);
    expect(top.reset().disabled).toBe(false);
    fireEvent.click(top.reset());
    expect(top.onChange).toHaveBeenLastCalledWith(100);
    cleanup();

    const bottom = show(10);
    expect(bottom.less().disabled).toBe(true);
    expect(bottom.less().getAttribute('data-reason')).toBe(t('overrides.atLowest', { min: 10 }));
    expect(bottom.less().getAttribute('data-reason')).toContain('10 %');
    expect(bottom.more().disabled).toBe(false);
    fireEvent.click(bottom.reset());
    expect(bottom.onChange).toHaveBeenLastCalledWith(100);
    // a closed button sends nothing
    fireEvent.click(bottom.less());
    expect(bottom.onChange).toHaveBeenCalledTimes(1);
  });

  it('goes to the end from just inside it, never past it', () => {
    const top = show(195);
    expect(top.more().disabled).toBe(false);
    fireEvent.click(top.more());
    expect(top.onChange).toHaveBeenLastCalledWith(200);
    cleanup();
    const bottom = show(14);
    expect(bottom.less().disabled).toBe(false);
    fireEvent.click(bottom.less());
    expect(bottom.onChange).toHaveBeenLastCalledWith(10);
    cleanup();
    // from 15 a step of 10 is 5 below the end: it stops at 10 as well
    const low = show(15);
    fireEvent.click(low.less());
    expect(low.onChange).toHaveBeenLastCalledWith(10);
  });

  it('stays closed at both ends for a value the machine reports outside the range', () => {
    const above = show(250);
    expect(above.more().disabled).toBe(true);
    cleanup();
    const below = show(0);
    expect(below.less().disabled).toBe(true);
  });

  it('sends when the slider is let go, not on the way – and shows the value it is at meanwhile', () => {
    const ov = show(100);
    fireEvent.change(ov.slider(), { target: { value: '187' } });
    expect(ov.shown()).toBe('187 %');
    fireEvent.change(ov.slider(), { target: { value: '193' } });
    expect(ov.onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(ov.slider());
    expect(ov.onChange).toHaveBeenCalledTimes(1);
    expect(ov.onChange).toHaveBeenLastCalledWith(193);
  });

  it('sends nothing when the slider is let go where the machine already is', () => {
    const ov = show(100);
    fireEvent.change(ov.slider(), { target: { value: '60' } });
    fireEvent.change(ov.slider(), { target: { value: '100' } });
    fireEvent.pointerUp(ov.slider());
    expect(ov.onChange).not.toHaveBeenCalled();
    expect(ov.shown()).toBe('100 %');
  });

  it('marks a value that is not 100 % and keeps the range as one constant', () => {
    const ov = show(160);
    expect(ov.view.container.querySelector('.deviation-dot')).not.toBeNull();
    cleanup();
    const at100 = show(100);
    expect(at100.view.container.querySelector('.deviation-dot')).toBeNull();
    expect(OVERRIDE_RANGE).toEqual({ min: 10, max: 200 });
  });
});
