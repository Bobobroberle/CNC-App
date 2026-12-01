// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FindLayer } from '../src/components/Find';
import { t } from '../src/i18n';
import { SHORTCUT_GROUPS, SHORTCUTS } from '../src/lib/shortcuts';
import { useFind } from '../src/store/find';
import { DialogLayer, DialogLayerProvider } from '../src/ui/dialog';

// jsdom has no observers; the dialog wants them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);
// … and so does the scroll area of the sheet: no animations to wait for in jsdom
Element.prototype.getAnimations = () => [];

/** The sheet of the keys, as the operator opens it with "?" – rows are `dt` (the key caps) and `dd` (what it does) */
async function sheet() {
  render(
    <DialogLayerProvider>
      <DialogLayer />
      <FindLayer />
    </DialogLayerProvider>,
  );
  await act(async () => {
    useFind.getState().show('keys');
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const el = document.querySelector('.keys-sheet');
  expect(el).not.toBeNull();
  return el as HTMLElement;
}

describe('the key sheet', () => {
  beforeEach(() => useFind.getState().close());
  afterEach(() => {
    useFind.getState().close();
    cleanup();
  });

  it('has a row for every way to press a key, and for the mouse – each cap in the operator’s words, never as its id', async () => {
    const el = await sheet();
    const rows = [...el.querySelectorAll('dl > div')];
    expect(rows).toHaveLength(SHORTCUTS.length);
    for (const [i, row] of rows.entries()) {
      const shortcut = SHORTCUTS[i]!;
      const caps = [...row.querySelectorAll('dt [data-slot="kbd"]')].map((k) => k.textContent);
      // every cap of every way is one kbd; a word of the dictionary shows as its word, a sign as itself
      expect(caps, shortcut.id).toHaveLength(shortcut.caps.flat().length);
      for (const cap of caps)
        expect(cap, shortcut.id).not.toMatch(/^(scroll|middle|wheel|tap|drag|mod)$/);
      expect(row.querySelector('dd')!.textContent, shortcut.id).toBe(t(shortcut.label));
    }
  });

  it('says how the table is moved and how several parts are chosen: the middle button, the wheel, a drag on empty table, Shift/Ctrl', async () => {
    const el = await sheet();
    const row = (label: Parameters<typeof t>[0]) => {
      const dd = [...el.querySelectorAll('dd')].find((d) => d.textContent === t(label))!;
      expect(dd, label).toBeDefined();
      return [...dd.parentElement!.querySelectorAll('dt [data-slot="kbd"]')].map(
        (k) => k.textContent,
      );
    };
    expect(row('find.keys.viewMiddle')).toEqual(['Mittlere Maustaste', 'Ziehen']);
    expect(row('find.keys.viewWheel')).toEqual(['Mausrad']);
    expect(row('find.keys.camFrame')).toEqual(['Ziehen']);
    expect(row('find.keys.camTapAdd')).toEqual(['Umschalt', 'Tippen', 'Strg', 'Tippen']);
    expect(row('find.keys.camBandAdd')).toEqual(['Umschalt', 'Ziehen', 'Strg', 'Ziehen']);
    // the jog panel's wheel is a row of its own and says that a button is held
    expect(row('find.keys.jogWheel')).toEqual(['Mausrad (Taste gehalten)']);
    // the two switches are gone and so are their words
    expect(el.textContent).not.toContain('Mehrfachauswahl');
    // the view group lists them under "Ansicht", the frame under "Zeichnen"
    const group = (name: string) =>
      [...el.querySelectorAll('section')].find((s) => s.querySelector('h3')!.textContent === name)!;
    for (const id of SHORTCUT_GROUPS) {
      expect(group(t(`find.shortcuts.groups.${id}`)), id).toBeDefined();
    }
    expect(group('Ansicht').textContent).toContain(t('find.keys.viewMiddle'));
    expect(group('Ansicht').textContent).toContain(t('find.keys.viewWheel'));
    expect(group('Zeichnen').textContent).toContain(t('find.keys.camFrame'));
  });
});
