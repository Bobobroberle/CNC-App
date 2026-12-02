import { act, fireEvent, within } from '@testing-library/react';
import { expect } from 'vitest';
import { t } from '../src/i18n';
import { inWindow } from './camHarness';

/**
 * The blocks of the single contours of ONE group – "Richtung Kontur 3", "Stege von Teil 2 einstellen", the panel of a part's
 * tabs – stand in the fold "Konturen einzeln" of the card "Auswahl" (`PartOptions`, `SelectionOptions`), closed until opened
 * once and mounted only while it is open: a test that reads a contour's own controls after selecting a group of several
 * contours opens the fold first. Opens it (in `act`) and returns the block that holds them (`cam-part-options`); the blocks
 * themselves are `cam-part-options-of`. The properties window must be open (`renderCam('props')`).
 */
export function openPartsSingly(): HTMLElement {
  const fold = inWindow('props').getByTestId('cam-parts-singly');
  const trigger = within(fold).getByRole('button', { name: t('camChrome.props.selectionSingly') });
  if (trigger.getAttribute('aria-expanded') !== 'true') act(() => void fireEvent.click(trigger));
  expect(trigger.getAttribute('aria-expanded'), 'the fold "Konturen einzeln" is open').toBe('true');
  return within(fold).getByTestId('cam-part-options');
}
