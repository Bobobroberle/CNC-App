// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OneFingerCard } from '../src/components/OneFingerCard';
import { SettingsArea } from '../src/components/places/Areas';
import { t } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { syncedSettings } from '../src/lib/stateSync';
import { SLICES } from '../src/store/stateSlices';
import { useUi } from '../src/store/ui';
import { DEFAULT_SETTINGS, useWorkshop } from '../src/store/workshop';

// jsdom has no observers; the segmented control wants them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const KEY = 'lowrider-control.oneFinger';
const frame = () => screen.getByRole('button', { name: t('oneFinger.frame') });
const view = () => screen.getByRole('button', { name: t('oneFinger.view') });

describe('the device setting "Ein Finger auf leerer Fläche"', () => {
  beforeEach(() => {
    localStorage.removeItem(KEY);
    useUi.getState().setOneFinger('frame');
    localStorage.removeItem(KEY);
  });
  afterEach(() => {
    cleanup();
    localStorage.removeItem(KEY);
    useUi.getState().setOneFinger('frame');
    localStorage.removeItem(KEY);
  });

  it('shows the two choices, the frame as the default, and says what each does and what always moves the view', () => {
    render(<OneFingerCard />);
    const card = screen.getByTestId('one-finger');
    // the place the quick search leads to
    expect(card.getAttribute('data-find')).toBe('one-finger');
    expect(within(card).getByRole('heading', { name: t('oneFinger.title') })).not.toBeNull();
    const group = within(card).getByRole('group', { name: t('oneFinger.group') });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Rahmen ziehen',
      'Ansicht schieben',
    ]);
    // the default is the frame, on every device – a state is never the colour alone: `aria-pressed`
    expect(useUi.getState().oneFinger).toBe('frame');
    expect(frame().getAttribute('aria-pressed')).toBe('true');
    expect(view().getAttribute('aria-pressed')).toBe('false');
    // what each does, and what moves the view whatever is chosen
    expect(card.textContent).toContain(t('oneFinger.hintFrame'));
    expect(card.textContent).toContain(t('oneFinger.hintView'));
    for (const word of ['Zwei Finger', 'Mausrad', 'mittlere Maustaste', 'Knöpfe der Ansicht']) {
      expect(t('oneFinger.always'), word).toContain(word);
    }
    expect(card.textContent).toContain(t('oneFinger.always'));
  });

  it('lies in Einstellungen → Maschine, right after the look of the app – and in no other view', () => {
    const views = useUi.getState().views.settings;
    try {
      useUi.getState().setView('settings', 'machine');
      render(<SettingsArea />);
      const cards = [...screen.getByTestId('settings-machine').children].map((el) =>
        el.getAttribute('data-testid'),
      );
      expect(cards.slice(0, 2)).toEqual(['appearance', 'one-finger']);
      cleanup();
      for (const other of ['connection', 'camera'] as const) {
        useUi.getState().setView('settings', other);
        render(<SettingsArea />);
        expect(screen.queryByTestId('one-finger'), other).toBeNull();
        cleanup();
      }
    } finally {
      useUi.getState().setView('settings', views);
    }
  });

  it('changes `useUi.oneFinger` with a tap and keeps it in the browser under its own key', () => {
    render(<OneFingerCard />);
    expect(localStorage.getItem(KEY)).toBeNull();
    fireEvent.click(view());
    expect(useUi.getState().oneFinger).toBe('view');
    expect(view().getAttribute('aria-pressed')).toBe('true');
    expect(frame().getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toBe('view');
    fireEvent.click(frame());
    expect(useUi.getState().oneFinger).toBe('frame');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toBe('frame');
    // the card follows the store when something else changes it
    act(() => useUi.getState().setOneFinger('view'));
    expect(view().getAttribute('aria-pressed')).toBe('true');
  });

  it('is read again from the browser at the next start – and anything else stored falls back to the frame', async () => {
    localStorage.setItem(KEY, JSON.stringify('view'));
    vi.resetModules();
    expect((await import('../src/store/ui')).useUi.getState().oneFinger).toBe('view');
    for (const stored of ['"hand"', '7', 'null', '{"x":1}', 'frame', '']) {
      localStorage.setItem(KEY, stored);
      vi.resetModules();
      expect((await import('../src/store/ui')).useUi.getState().oneFinger, stored).toBe('frame');
    }
  });

  it('is never synced: not a setting of the machine, not in a document of the Pi, and no slice hears of a change', () => {
    render(<OneFingerCard />);
    const listener = vi.fn();
    const stop = SLICES.map((slice) => slice.subscribe(listener));
    fireEvent.click(view());
    expect(useUi.getState().oneFinger).toBe('view');
    for (const slice of SLICES) {
      const text = JSON.stringify([slice.read(), slice.defaults(), slice.keys ?? []]);
      expect(text, slice.key).not.toMatch(/oneFinger|one-finger/i);
    }
    // the workshop's settings (the ones the Pi hands to the other devices) have no such key, before or after
    expect(Object.keys(DEFAULT_SETTINGS)).not.toContain('oneFinger');
    expect(Object.keys(useWorkshop.getState().settings)).not.toContain('oneFinger');
    expect(Object.keys(syncedSettings(useWorkshop.getState().settings))).not.toContain('oneFinger');
    // a change of the choice is no change of any synced document
    expect(listener).not.toHaveBeenCalled();
    stop.forEach((off) => off());
  });

  it('has its words in German and English, and the card is in the German and English dictionary alike', () => {
    for (const lang of [de, en]) {
      const o = lang.oneFinger;
      for (const text of [o.title, o.group, o.frame, o.view, o.hintFrame, o.hintView, o.always]) {
        expect(text.trim().length).toBeGreaterThan(8);
      }
      // the hint names the choice it explains: the words of the control are in it
      expect(o.hintFrame.startsWith(o.frame)).toBe(true);
      expect(o.hintView.startsWith(o.view)).toBe(true);
    }
  });
});
