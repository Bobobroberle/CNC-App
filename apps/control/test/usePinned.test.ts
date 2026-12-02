// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { pinnedHeight } from '../src/components/usePinned';

/**
 * What is pinned at the top of a panel that scrolls (`components/usePinned.ts`): the series flow's sticky head
 * (`.workspace-head`) or the tabs of the properties window (`.subnav`). jsdom has no style sheet, so a rule in the document
 * says which of `sticky` and `static` they have, and `getBoundingClientRect` is given a height by hand.
 */
function panel(html: string, heights: Record<string, number>): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  for (const [selector, h] of Object.entries(heights)) {
    const el = root.querySelector(selector)!;
    el.getBoundingClientRect = () => ({ height: h, top: 0, bottom: h }) as DOMRect;
  }
  return root;
}
const style = (css: string) => {
  const el = document.createElement('style');
  el.textContent = css;
  document.head.append(el);
};

afterEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('pinnedHeight', () => {
  it('is the height of the sticky head of the series flow’s panel', () => {
    style('.workspace-head { position: sticky; }');
    expect(
      pinnedHeight(panel('<div class="workspace-head"></div>', { '.workspace-head': 52 })),
    ).toBe(52);
  });

  it('is the height of the sticky tabs of the properties window – the window has no head of the old kind', () => {
    style('.subnav { position: sticky; }');
    expect(pinnedHeight(panel('<div class="subnav"></div><div></div>', { '.subnav': 64 }))).toBe(
      64,
    );
  });

  it('is 0 where what could pin is not sticky (a sheet at its half rest on a short screen), or where nothing is', () => {
    style('.subnav, .workspace-head { position: static; }');
    expect(pinnedHeight(panel('<div class="subnav"></div>', { '.subnav': 64 }))).toBe(0);
    expect(
      pinnedHeight(panel('<div class="workspace-head"></div>', { '.workspace-head': 52 })),
    ).toBe(0);
    expect(pinnedHeight(panel('<p>a list of parts</p>', {}))).toBe(0);
    expect(pinnedHeight(null)).toBe(0);
  });
});
