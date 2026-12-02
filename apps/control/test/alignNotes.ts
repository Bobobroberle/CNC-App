import { act, fireEvent, within } from '@testing-library/react';
import { expect } from 'vitest';
import { t } from '../src/i18n';

/**
 * The sentences of the align section – what stays when parts are aligned or spread, what a group counts as, what nesting leaves
 * out – stand in the fold "Hinweise" at the end of the section (`AlignPanel`), closed until it is opened once: the section says
 * what its buttons do in one line each and keeps the rest of the words there. A fold that is closed keeps its content in the
 * page (`hidden`), where `textContent` still reads it – so a test that wants to know what the operator can READ opens the fold
 * and checks that the text is no longer hidden. Returns the fold's element (`cam-align-notes`).
 */
export function openAlignNotes(align: HTMLElement): HTMLElement {
  const fold = within(align).getByTestId('cam-align-notes');
  const trigger = within(fold).getByRole('button', { name: t('cam.align.notes') });
  if (trigger.getAttribute('aria-expanded') !== 'true') act(() => void fireEvent.click(trigger));
  expect(trigger.getAttribute('aria-expanded'), 'the fold "Hinweise" is open').toBe('true');
  for (const id of ['cam-align-hint', 'cam-spread-hint', 'cam-nest-hint']) {
    expect(
      within(fold).getByTestId(id).closest('[hidden]'),
      `${id} is shown once the fold is open`,
    ).toBeNull();
  }
  return fold;
}
