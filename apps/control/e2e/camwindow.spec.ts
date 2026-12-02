import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  closeDrawers,
  drawShape,
  openApp,
  openCam,
  openProperties,
  TARGET_MIN,
} from './helpers';

/**
 * The two guarantees of the properties window that Layout M moved and no spec kept (the review of Stage 3.2 measured both by
 * mutation: taking the call out of the code left every spec green).
 *
 *   1. **The number pad does not cover the field it fills** (`NumpadLayer` lifts the field out from under the pad with
 *      `scrollAbovePad`, inside `.float-window-body` – a window over the picture, the pad lying over the lower right of the
 *      screen). The one spec that opened the pad on a field was the bar's depth (`ipad.spec`); a field of the properties
 *      window was never tapped with the pad. Here a finger (real touches: `locator.tap()` on the touch project) taps a field
 *      of the tab "Teil" that sits at the foot of the visible part of the window – a single field, the second field of a pair
 *      (the right-hand column, where the pad lies) – and the field must stand whole inside the window, clear of the pad, with
 *      a touch at its middle reaching it. At the project's viewport and upright (820 × 1180).
 *   2. **The buttons of the window keep their place under the finger** (`useKeepPlace` in `CamArrange`: what they do changes
 *      what stands above them – the fields of one circle against those of a plate – so the button's place is read before the
 *      tap and the window follows by the difference). The cases that measured it went with `camreveal.spec`. A mouse click at
 *      the middle of the button as it was measured, the browser's scroll anchoring off (Safari has none), and the button's y
 *      is the same within half a pixel after the tap – for "Auswahl umkehren" twice (the circle's fields grow into the plate's
 *      and shrink back) and "Alles auswählen" twice.
 */

/** The window's scroller, with the browser's own scroll anchoring off: only the app's rule may keep a place */
const scroller = (win: Locator) => win.locator('.panel-body');

async function unanchored(win: Locator) {
  await scroller(win).evaluate((el) => (el.style.overflowAnchor = 'none'));
}

/** Where a control lies in the window's content, regardless of the scroll: its top from the top of the scrolled content */
const contentTop = (win: Locator, control: Locator) =>
  control.evaluate((el) => {
    const body = el.closest('.panel-body')!;
    return el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
  });

/** Scrolls the window so that the control stands as low as the window lets it, its foot 6 px above the window's own */
async function parkLow(win: Locator, control: Locator) {
  await control.scrollIntoViewIfNeeded();
  await control.evaluate((el) => {
    const body = el.closest('.panel-body') as HTMLElement;
    const room = body.getBoundingClientRect().bottom - 6 - el.getBoundingClientRect().bottom;
    // (a positive room is what is still below the control: scroll up by it – never beyond the top)
    body.scrollTop = Math.max(0, body.scrollTop - room);
  });
}

/** The box of the part's field (or the button) now, in the page */
const boxOf = async (control: Locator) => (await control.boundingBox())!;

/** The pad as the page has it: its box and what a touch at the field's middle reaches */
async function afterTap(page: Page, win: Locator, field: Locator) {
  const pad = page.locator('[data-slot="numpad"]');
  await expect(pad).toBeVisible();
  // (the field is brought above the pad by the layer's effect: a frame after the pad is in the page)
  await page.waitForTimeout(400);
  const padBox = (await pad.boundingBox())!;
  const fieldBox = await boxOf(field);
  const area = (await scroller(win).boundingBox())!;
  const reached = await field.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return el === hit || el.contains(hit);
  });
  return { padBox, fieldBox, area, reached };
}

const clear = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x + a.width <= b.x + 0.5 ||
  b.x + b.width <= a.x + 0.5 ||
  a.y + a.height <= b.y + 0.5 ||
  b.y + b.height <= a.y + 0.5;

for (const size of [
  { width: 1138, height: 712 },
  { width: 820, height: 1180 },
]) {
  test(`the number pad leaves the field of the properties window it fills uncovered by a finger – ${size.width} × ${size.height}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'tablet', 'a finger: the touch project');
    await page.setViewportSize(size);
    await openApp(page);
    await openCam(page);
    await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
    await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
    // both parts selected: the window is as long as it gets (the fields of the box, then the align fold with the room between
    // nested parts at its foot) – so there are fields near the foot of it, where the pad lies
    const win = await openProperties(page, 'part');
    await win.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
    const pad = page.locator('[data-slot="numpad"]');
    const check = async (label: string, what = label) => {
      const field = win.getByLabel(label, { exact: true }).first();
      await expect(field, what).toHaveCount(1);
      // the field at the foot of what the window shows – where the pad would lie over it
      await parkLow(win, field);
      const before = await boxOf(field);
      await field.tap();
      const at = await afterTap(page, win, field);
      const where = `${what}: field ${JSON.stringify(at.fieldBox)}, pad ${JSON.stringify(at.padBox)}, window ${JSON.stringify(at.area)}`;
      // whole inside what the window shows …
      expect(at.fieldBox.y, where).toBeGreaterThanOrEqual(at.area.y - 0.5);
      expect(at.fieldBox.y + at.fieldBox.height, where).toBeLessThanOrEqual(
        at.area.y + at.area.height + 0.5,
      );
      // … not under the pad, and a touch at its middle reaches it
      expect(clear(at.fieldBox, at.padBox), `${where}: the pad covers the field`).toBe(true);
      expect(at.reached, `${where}: a touch at the middle reaches the field`).toBe(true);
      // (the pad is a thing of the app: the field kept the focus and the system keyboard stays down)
      await expect(field).toBeFocused();
      info.annotations.push({
        type: `${size.width}x${size.height} ${what}`,
        description: `field y ${Math.round(before.y)} → ${Math.round(at.fieldBox.y)}, pad top ${Math.round(at.padBox.y)}`,
      });
      await pad.locator('[data-slot="numpad-done"]').tap();
      await expect(pad).toHaveCount(0);
    };
    // a single field, the angle; the second field of the place's pair (the right-hand column); the room between nested parts,
    // the lowest field of the window
    for (const label of ['Winkel (°)', 'Y unten (mm)', 'Abstand der Teile (mm)'])
      await check(label);
    // A field at the very foot of its window cannot be lifted above the pad by scrolling alone – the window ends where its content
    // does (the nest gap with 175 px below it was covered by the pad before the window was given the room it lacks). Nothing is
    // below the field here: what follows it in the window is taken away (a style of the test, the app's own layout is untouched).
    await page.addStyleTag({
      content:
        '[data-testid="cam-align"] ~ *, .prop-row:has(input[aria-label="Abstand der Teile (mm)"]) ~ * { display: none !important; }',
    });
    await check('Abstand der Teile (mm)', 'Abstand der Teile (mm) at the very foot of the window');
    await closeDrawers(page);
  });
}

/**
 * One tap of a button of the window, as a mouse click at the middle of its box as measured: its place in the page before and
 * after, and where it lay in the content before and after (the fields above it changed if that moved)
 */
async function tapAndMeasure(page: Page, win: Locator, button: Locator) {
  await parkLow(win, button);
  await page.waitForTimeout(100);
  const before = await boxOf(button);
  const contentBefore = await contentTop(win, button);
  await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
  await page.waitForTimeout(350);
  const after = await boxOf(button);
  const contentAfter = await contentTop(win, button);
  return { before: before.y, after: after.y, grew: contentAfter - contentBefore };
}

test('a button of the properties window stays under the finger when the fields above it change – "Auswahl umkehren" and "Alles auswählen", twice each', async ({
  page,
}, info) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  // (the circle was drawn last: it is the one selected, and it has fewer fields than the plate)
  await expect(camDom(page).bar).toHaveAttribute('data-count', '1');
  const win = await openProperties(page, 'part');
  await unanchored(win);
  const invert = win.getByRole('button', { name: 'Auswahl umkehren', exact: true });
  const all = win.getByRole('button', { name: 'Alles auswählen', exact: true });

  const moves: { what: string; y: number; grew: number }[] = [];
  const tap = async (what: string, button: Locator) => {
    const m = await tapAndMeasure(page, win, button);
    moves.push({ what, y: m.after - m.before, grew: m.grew });
    expect(
      Math.abs(m.after - m.before),
      `${what}: the button moved ${m.after - m.before} px`,
    ).toBeLessThanOrEqual(0.5);
  };
  // the circle → the plate (its fields are more: the button goes down in the content), the plate → the circle (and back up)
  await tap('Auswahl umkehren 1', invert);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '1');
  await tap('Auswahl umkehren 2', invert);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '1');
  // one part → both: the card turns into the box of the parts, the fields above change again; a second tap changes nothing
  await tap('Alles auswählen 1', all);
  await expect(camDom(page).bar).toHaveAttribute('data-count', '2');
  await tap('Alles auswählen 2', all);
  info.annotations.push({ type: 'moves', description: JSON.stringify(moves) });
  // the case is no empty one: the fields above the button did change, in both directions, for "Auswahl umkehren"
  const grew = moves.slice(0, 2).map((m) => m.grew);
  expect(Math.max(...grew), JSON.stringify(moves)).toBeGreaterThan(20);
  expect(Math.min(...grew), JSON.stringify(moves)).toBeLessThan(-20);
  await closeDrawers(page);
});

/**
 * "Beschriftungen zeigen" (`useUi.labels`) puts the word beside the symbol. The grids of the properties window used to become
 * chips of their own widths that wrapped – "Spiegeln ↕" alone on a row, 89 to 206 px wide – and the turn buttons said their icon AND
 * an arrow glyph ("↺ 90°"). Now every grid is a fixed one of two equal columns (symbol left, word right, a long word cut with an
 * ellipsis – the button's title has the whole name), 44 px high and 8 px from the next, and no word carries an arrow glyph.
 */
test('with the labels on, the symbol grids of the properties window are fixed grids of equal cells – no orphan, no arrow glyph beside a symbol', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('lowrider-control.camLabels', 'true'));
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '20', 'Höhe (mm)': '20' });
  const win = await openProperties(page, 'part');
  await win.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  const grids = await win.locator('.symbol-grid').evaluateAll((els) =>
    els
      .filter((el) => !el.closest('[hidden]'))
      .map((el) => ({
        name: el.getAttribute('aria-label'),
        buttons: [...el.children].map((b) => {
          const r = b.getBoundingClientRect();
          const word = b.querySelector('.prop-word') as HTMLElement | null;
          return {
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
            word: word?.textContent ?? null,
            clipped: word ? word.scrollWidth > word.clientWidth : false,
            title: b.getAttribute('title'),
            icon: b.querySelector('svg') !== null,
          };
        }),
      })),
  );
  // the four grids: edit (6), turn and mirror (4), align (6), distribute (4)
  expect(grids.map((g) => [g.name, g.buttons.length])).toEqual([
    ['Teil bearbeiten', 6],
    ['Drehen und spiegeln', 4],
    ['Ausrichten', 6],
    ['Verteilen', 4],
  ]);
  for (const g of grids) {
    const where = `${g.name}: ${JSON.stringify(g.buttons.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.w)]))}`;
    const widths = g.buttons.map((b) => b.w);
    expect(Math.max(...widths) - Math.min(...widths), `${where}: equal cells`).toBeLessThan(0.5);
    // two columns, rows of two – an even number of buttons, so no orphan row
    const columns = [...new Set(g.buttons.map((b) => Math.round(b.x)))];
    expect(columns, `${where}: two columns`).toHaveLength(2);
    const rows = [...new Set(g.buttons.map((b) => Math.round(b.y)))];
    expect(rows.length, `${where}: rows of two`).toBe(g.buttons.length / 2);
    for (const b of g.buttons) {
      expect(b.h, `${where}: a target high`).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(b.icon, `${where}: the symbol is there beside the word`).toBe(true);
      expect(b.word, where).not.toBeNull();
      // no second notation beside the symbol
      expect(b.word, `${where}: no arrow glyph`).not.toMatch(/[↔↕↺↻]/);
      // a word that does not fit is cut, and the whole name is in the title
      if (b.clipped)
        expect(b.title ?? '', `${where}: ${b.word} cut, whole in the title`).not.toBe('');
    }
    // 8 px between cells, across and down
    const [a, b2] = g.buttons;
    expect(b2!.x - (a!.x + a!.w), `${where}: 8 px across`).toBeGreaterThanOrEqual(7.5);
    const down = g.buttons.find((b) => Math.round(b.y) !== Math.round(a!.y));
    if (down) expect(down.y - (a!.y + a!.h), `${where}: 8 px down`).toBeGreaterThanOrEqual(7.5);
  }
  await closeDrawers(page);
});
