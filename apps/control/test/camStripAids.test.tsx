// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShowMenu, SnapButton } from '../src/components/cam/CamStripAids';
import { t } from '../src/i18n';
import { applyLanguage } from '../src/i18n/language';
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
  useUi.getState().setAids({ snap: true, gaps: true, origin: false });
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
    expect(useUi.getState().aids).toEqual({ snap: false, gaps: true, origin: false });
    expect(snap.getAttribute('aria-pressed')).toBe('false');
    expect(snap.querySelector('[data-filled]')).toBeNull();
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.snapOff');
    expect(JSON.parse(localStorage.getItem('lowrider-control.dragAids')!)).toEqual({
      snap: false,
      gaps: true,
      origin: false,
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
    ).toEqual([t('cam.arrange.gaps'), t('camChrome.tools.labels'), t('camChrome.tools.origin')]);
  });

  it('switches "Abstände zeigen" – on at first, remembered, each a full target (the label is it) – and says so', () => {
    render(<ShowMenu />);
    fireEvent.click(button());
    const gaps = screen.getByRole('checkbox', { name: t('cam.arrange.gaps') });
    expect(gaps.getAttribute('aria-checked')).toBe('true');
    expect(gaps.closest('label')).not.toBeNull();
    expect(gaps.getAttribute('data-testid')).toBe('cam-gaps');
    fireEvent.click(gaps);
    expect(useUi.getState().aids).toEqual({ snap: true, gaps: false, origin: false });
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

  it('switches "Bezugspunkt der Zeichnung" – off at first, remembered, each a full target (the label is it) – says so, and writes nothing to the drawing', () => {
    render(<ShowMenu />);
    fireEvent.click(button());
    const origin = screen.getByRole('checkbox', { name: t('camChrome.tools.origin') });
    expect(t('camChrome.tools.origin')).toBe('Bezugspunkt der Zeichnung');
    // one name, on the row: the label that is the box's name, a data-find for the quick search, a test id on the box
    expect(origin.getAttribute('data-testid')).toBe('cam-origin');
    expect(origin.closest('label')!.getAttribute('data-find')).toBe('cam-origin');
    expect(origin.closest('label')!.className).toContain('min-h-target');
    expect(screen.getAllByRole('checkbox', { name: t('camChrome.tools.origin') })).toHaveLength(1);
    expect(origin.getAttribute('aria-checked')).toBe('false');
    expect(useUi.getState().aids.origin).toBe(false);
    const steps = cam().past.length;
    fireEvent.click(origin);
    expect(origin.getAttribute('aria-checked')).toBe('true');
    expect(useUi.getState().aids).toEqual({ snap: true, gaps: true, origin: true });
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.originOn');
    expect(JSON.parse(localStorage.getItem('lowrider-control.dragAids')!)).toEqual({
      snap: true,
      gaps: true,
      origin: true,
    });
    fireEvent.click(origin);
    expect(useUi.getState().aids.origin).toBe(false);
    expect(useCamHint.getState().used?.key).toBe('camChrome.hint.originOff');
    // a display only: no step of the drawing, and the other two switches are as they were
    expect(cam().past.length).toBe(steps);
    expect(useUi.getState().aids).toEqual({ snap: true, gaps: true, origin: false });
    // the menu stays open: the three switches can be set in one visit
    expect(button().getAttribute('aria-expanded')).toBe('true');
  });

  it("follows the switch where it is set from elsewhere, and is in the strip's menu only: no other control carries the name", () => {
    render(<ShowMenu />);
    fireEvent.click(button());
    const origin = screen.getByRole('checkbox', { name: t('camChrome.tools.origin') });
    act(() => useUi.getState().setAids({ origin: true }));
    expect(origin.getAttribute('aria-checked')).toBe('true');
    // the other two do not follow it
    expect(
      screen.getByRole('checkbox', { name: t('cam.arrange.gaps') }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('says it in English with the tool\'s own name – "Drawing reference point"', () => {
    applyLanguage('en');
    try {
      render(<ShowMenu />);
      fireEvent.click(button());
      expect(screen.getByRole('checkbox', { name: 'Drawing reference point' })).not.toBeNull();
    } finally {
      cleanup();
      applyLanguage('de');
    }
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
      // the new row is found the same way: the closed menu is opened for it, nothing is switched
      fireEvent.pointerDown(document.body);
      expect(button().getAttribute('aria-expanded')).toBe('false');
      reveal(['cam-origin']);
      act(() => void vi.advanceTimersByTime(300));
      expect(button().getAttribute('aria-expanded')).toBe('true');
      expect(useUi.getState().aids.origin).toBe(false);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe('the device switches of the strip are read from the browser at the next start', () => {
  const KEY = 'lowrider-control.dragAids';
  const aidsAfterStart = async () => {
    vi.resetModules();
    return (await import('../src/store/ui')).useUi.getState().aids;
  };

  it('has "Bezugspunkt der Zeichnung" off at the first start, and reads an older stored {snap, gaps} with it off', async () => {
    localStorage.removeItem(KEY);
    expect(await aidsAfterStart()).toEqual({ snap: true, gaps: true, origin: false });
    localStorage.setItem(KEY, JSON.stringify({ snap: false, gaps: true }));
    expect(await aidsAfterStart()).toEqual({ snap: false, gaps: true, origin: false });
    // the old object of a device that switched snapping off and gaps on is exactly what an older build wrote
    localStorage.setItem(KEY, JSON.stringify({ snap: true, gaps: false }));
    expect(await aidsAfterStart()).toEqual({ snap: true, gaps: false, origin: false });
  });

  it('keeps what was switched on – and reads only `true` as on: anything else stored is off', async () => {
    localStorage.setItem(KEY, JSON.stringify({ snap: true, gaps: true, origin: true }));
    expect((await aidsAfterStart()).origin).toBe(true);
    for (const stored of [
      '"yes"',
      '1',
      'null',
      '{}',
      '{"origin":"true"}',
      '{"origin":1}',
      '{"origin":false}',
    ]) {
      localStorage.setItem(KEY, stored);
      expect((await aidsAfterStart()).origin, stored).toBe(false);
    }
    // a stored value that is no object at all: the defaults
    for (const stored of ['7', '"x"', 'null', 'oops']) {
      localStorage.setItem(KEY, stored);
      expect(await aidsAfterStart(), stored).toEqual({ snap: true, gaps: true, origin: false });
    }
  });

  it('keeps snap and gaps as they were read: on unless stored as off, whatever the new key says', async () => {
    localStorage.setItem(KEY, JSON.stringify({ snap: false, gaps: false, origin: true }));
    expect(await aidsAfterStart()).toEqual({ snap: false, gaps: false, origin: true });
  });
});
