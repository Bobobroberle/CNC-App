// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShowMenu, SnapButton } from '../src/components/cam/CamStripAids';
import { t } from '../src/i18n';
import { reveal } from '../src/lib/reveal';
import { useCam } from '../src/store/cam';
import { useCamHint } from '../src/store/camHint';
import { useUi } from '../src/store/ui';
import { cleanupCam, resetCam } from './camHarness';

/*
 * What the card's drag aids became in the strip: the switch "Fangen" and the menu "Anzeigen" ("Abstände zeigen",
 * "Beschriftungen zeigen"). Nothing of them touches the drawing.
 */

const cam = () => useCam.getState();

beforeEach(() => {
  resetCam();
  useCamHint.getState().clear();
  useUi.setState({ labels: false });
  useUi.getState().setAids({ snap: true, gaps: true });
});
afterEach(() => {
  cleanupCam();
  localStorage.clear();
});

describe('"Fangen"', () => {
  it('is a switch with its word and a magnet – pressed, a rim and a filled magnet while it is on', () => {
    render(<SnapButton />);
    const snap = screen.getByRole('button', { name: t('cam.arrange.snap') });
    expect(snap.getAttribute('data-find')).toBe('cam-snap');
    expect(snap.getAttribute('data-testid')).toBe('cam-snap');
    expect(snap.textContent).toBe(t('cam.arrange.snap'));
    expect(snap.getAttribute('aria-pressed')).toBe('true');
    expect(snap.hasAttribute('data-pressed')).toBe(true);
    expect(snap.querySelector('[data-filled]')).not.toBeNull();
    // the sentence about what it does, and the Alt key of a computer, are in the tooltip
    expect(snap.getAttribute('title')).toContain(t('cam.arrange.snapHint'));
    expect(snap.getAttribute('title')).toContain(t('cam.arrange.snapAlt'));
  });

  it('switches snapping, remembered for this device, and says what it did in the hint line – no step of the drawing', () => {
    render(<SnapButton />);
    const snap = screen.getByRole('button', { name: t('cam.arrange.snap') });
    const steps = cam().past.length;
    fireEvent.click(snap);
    expect(useUi.getState().aids).toEqual({ snap: false, gaps: true });
    expect(snap.getAttribute('aria-pressed')).toBe('false');
    expect(snap.querySelector('[data-filled]')).toBeNull();
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.snapOff');
    expect(JSON.parse(localStorage.getItem('lowrider-control.dragAids')!)).toEqual({
      snap: false,
      gaps: true,
    });
    fireEvent.click(snap);
    expect(useUi.getState().aids.snap).toBe(true);
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.snapOn');
    expect(cam().past.length).toBe(steps);
  });
});

describe('"Anzeigen"', () => {
  const menu = () => screen.getByTestId('cam-display');
  const button = () => screen.getByTestId('cam-display-button');

  it('opens a menu upward from its button; closed it is in the page (the search finds it) and not for a role query', () => {
    render(<ShowMenu />);
    expect(button().textContent).toBe(t('camChrome.tools.display'));
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(menu().getAttribute('data-side')).toBe('top');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.querySelector('[data-find="cam-gaps"]')).not.toBeNull();
    fireEvent.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(
      within(menu())
        .getAllByRole('checkbox')
        .map((b) => b.getAttribute('aria-label') ?? b.closest('label')!.textContent),
    ).toEqual([t('cam.arrange.gaps'), t('camChrome.tools.labels')]);
  });

  it('switches "Abstände zeigen" – on at first, remembered, each a full target (the label is it) – and says so', () => {
    render(<ShowMenu />);
    fireEvent.click(button());
    const gaps = screen.getByRole('checkbox', { name: t('cam.arrange.gaps') });
    expect(gaps.getAttribute('aria-checked')).toBe('true');
    expect(gaps.closest('label')).not.toBeNull();
    expect(gaps.getAttribute('data-testid')).toBe('cam-gaps');
    fireEvent.click(gaps);
    expect(useUi.getState().aids).toEqual({ snap: true, gaps: false });
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.gapsOff');
    fireEvent.click(gaps);
    expect(useUi.getState().aids.gaps).toBe(true);
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.gapsOn');
    // the menu stays open: both switches can be set in one visit
    expect(button().getAttribute('aria-expanded')).toBe('true');
  });

  it('switches "Beschriftungen zeigen" – the same setting as the card in the settings – off at first', () => {
    render(<ShowMenu />);
    fireEvent.click(button());
    const labels = screen.getByRole('checkbox', { name: t('camChrome.tools.labels') });
    expect(labels.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(labels);
    expect(useUi.getState().labels).toBe(true);
    expect(JSON.parse(localStorage.getItem('lowrider-control.camLabels')!)).toBe(true);
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.labelsOn');
    // switched elsewhere: the menu follows
    act(() => useUi.getState().setLabels(false));
    expect(labels.getAttribute('aria-checked')).toBe('false');
  });

  it('keeps the pointer to the key sheet that the add card had, for a keyboard only', () => {
    render(<ShowMenu />);
    const note = screen.getByText(t('find.shortcuts.hint'));
    expect(note.classList.contains('cam-keys')).toBe(true);
  });

  it('is closed by a tap elsewhere, and opened by the quick search without a click', () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('matchMedia', () => ({ matches: false }));
      Element.prototype.scrollIntoView = vi.fn();
      render(<ShowMenu />);
      fireEvent.click(button());
      fireEvent.pointerDown(document.body);
      expect(button().getAttribute('aria-expanded')).toBe('false');
      reveal(['cam-gaps']);
      act(() => void vi.advanceTimersByTime(300));
      expect(button().getAttribute('aria-expanded')).toBe('true');
      expect(useUi.getState().aids.gaps).toBe(true);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
