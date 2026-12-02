import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  closeDrawers,
  drawnProgram,
  drawShape,
  expectReadableHint,
  field,
  inReach,
  onStage,
  openApp,
  openParts,
  partDepth,
  partKind,
  reasonHint,
  restingTable,
  selectNoParts,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * The operator's complaint about the drawing workspace, measured as one flow – the way e2e/usability.spec.ts measures the
 * known job: "if I click a drawn element in the CAM I have to scroll the menu on the right until the field to edit it is in
 * view again". A hand taps a part on the TABLE (or a row of the list); what it then needs – the kind of cut, how deep, the
 * numbers of the part – has to be IN REACH, with no scroll gesture in between: the control lies inside the area it is in (the
 * top row, or the body of the window) and a touch at its middle reaches it (`inReach`).
 *
 * With Layout M the answer is a stronger one than the card that came into view after a tap: the bar of the selection is always
 * there, in the top row, and so are the size fields of the part, beside it – so the flow has no window at all. The properties
 * window, one tap away ("…"), holds the rest. What is measured:
 *   - a tap on a part of the table, with no window open or with the parts window open beside it: the kind and the depth are
 *     in reach at once, a depth typed is what the program is cut with, and the width – in the bar, or in the properties window
 *     one tap further – is in reach and typed (3 taps / 4 taps, 1 key, 0 scroll gestures);
 *   - a part picked from the list in the parts window: the bar is for it at once, the row stays under the finger, every
 *     row is in reach with no scroll of the list;
 *   - the states that say "no" – several parts that differ, an engraving beside cuts, "Nicht fräsen" – with the bar in reach.
 *
 * What "no scroll gesture" means here – and what carries the weight, so that it is not read as a zero that was measured:
 *   - every tap of the counted part goes through `Hand`, which tapped only at the middle of a control that it had measured
 *     as in reach beforehand – a control that was out of reach fails the test with its box instead of being scrolled to
 *     (`locator.click()`, `fill()` and a bare `selectOption()` would scroll for the test and hide exactly what is measured);
 *   - the program is read with `drawnProgram`, which is no tap of the hand (the button lies in the properties window and
 *     opens it for the reading);
 *   - the window's `scrollTop` is read once it has settled and must be the same at the end;
 *   - a page-level listener counts the wheel turns and the finger drags that reach the page: none may. **That count is zero
 *     by construction**: every action of the `Hand` is a mouse click, a key press or a selection, and none of them makes a
 *     wheel or a touchmove event (the case that checks the counter shows only that an explicit wheel turn would read 1; the
 *     touch case of e2e/ipad.spec.ts sends a touchstart and a touchend and nothing between). What fails these cases if the
 *     complaint came back is the reach check before each tap and the window's `scrollTop` at the end.
 *     Digits typed into a field go through `page.keyboard.type` and are not counted as keys: "1 key" is Ctrl+A.
 * Void with Layout M and deleted, not ported: the cases at 800 × 600 (no machine screen: decision 11, and no sheet), the card
 * that came into view after a tap on the table (`data-reveal`, the pinned head – the bar is always there), and the panel at its
 * foot or top as the place the hand starts from (there is no panel to scroll).
 *
 * Three parts, in work mm:  A: rectangle 0 0 40 20 · B: rectangle 100 40 130 70 · C: circle Ø 20 at 60 100.
 * The same flow by touch (Chromium's touch emulation, the iPad project, 1180 × 820, the app's own number pad – where a second
 * touch of a number replaces it) is the last case of e2e/ipad.spec.ts.
 */

const A = { x: 20, y: 10 };

async function drawing(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '20',
    'X Mitte (mm)': '60',
    'Y Mitte (mm)': '100',
  });
  await expect(await openParts(page)).toBeVisible();
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  await closeDrawers(page);
  await restingTable(page);
  return cam;
}

const bar = (cam: Locator) => cam.getByTestId('cam-bar');
const top = (page: Page) => camDom(page).root.getByTestId('cam-top');
const rows = (cam: Locator) => cam.getByTestId('cam-contours').getByRole('listitem');
const kindOf = (cam: Locator) => cam.locator('.cam-bar select');
const depthOf = (cam: Locator) => cam.locator('.cam-bar input');
/** The body of a window of the workspace: what scrolls its contents */
const bodyOf = (page: Page, id: 'cam-props-window' | 'cam-parts-drawer') =>
  page.getByTestId(id).locator('.panel-body');
const centreOf = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

/**
 * A hand on the screen, counted. It taps a point of the page (a mouse click there – no scroll comes with it) and a control
 * only where the control is in reach of the area it lies in.
 */
class Hand {
  taps = 0;
  keys = 0;
  private constructor(private readonly page: Page) {}

  /** Puts the hand on the page: from now on the wheel turns and finger drags that reach it are counted */
  static async on(page: Page) {
    await page.evaluate(() => {
      const seen = { wheel: 0, touchmove: 0 };
      (window as unknown as { __scrolled: typeof seen }).__scrolled = seen;
      addEventListener('wheel', () => (seen.wheel += 1), { capture: true, passive: true });
      addEventListener('touchmove', () => (seen.touchmove += 1), { capture: true, passive: true });
    });
    return new Hand(page);
  }

  /** Wheel turns and finger drags that reached the page since the hand was put on it */
  scrolls() {
    return this.page.evaluate(() => {
      const seen = (window as unknown as { __scrolled: { wheel: number; touchmove: number } })
        .__scrolled;
      return seen.wheel + seen.touchmove;
    });
  }

  async tapAt(at: { x: number; y: number }) {
    this.taps += 1;
    await this.page.mouse.click(at.x, at.y);
  }

  /** A tap on a control that has to be in reach already – inside `within` (the top row, a window's body) and not covered */
  async tap(control: Locator, what: string, within: Locator) {
    const reach = await inReach(this.page, control, within);
    expect(
      reach.inside && reach.reached,
      `${what} is out of reach (the hand would have to scroll): ${JSON.stringify(reach)}`,
    ).toBe(true);
    await this.tapAt(centreOf(reach.box));
  }

  /** A tap on the table at a work point, as a hand makes it: not within the time of a double tap of the last one */
  async tapTable(work: { x: number; y: number }) {
    const at = await tableSpot(this.page, work);
    expect(await onStage(this.page, at), `${work.x},${work.y} is on the stage`).toBe(true);
    await this.page.waitForTimeout(400);
    await this.tapAt(at);
  }

  /** A choice in a native select that has to be in reach: one interaction (the picker opens, an entry is taken) */
  async choose(select: Locator, label: string, what: string, within: Locator) {
    const reach = await inReach(this.page, select, within);
    expect(
      reach.inside && reach.reached,
      `${what} is out of reach (the hand would have to scroll): ${JSON.stringify(reach)}`,
    ).toBe(true);
    this.taps += 1;
    await select.selectOption({ label });
  }

  async press(key: string) {
    this.keys += 1;
    await this.page.keyboard.press(key);
  }

  /** What was asked of the hand: taps, keys, scroll gestures (the last is read from the page) */
  async count() {
    return { taps: this.taps, keys: this.keys, scrolls: await this.scrolls() };
  }
}

const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!));
const xs = (text: string) => [...text.matchAll(/\bX(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!));
/** The deepest Z of a program, mm (negative) */
const deepest = (text: string) => Math.min(...zs(text));

/** The scroll of a window's body has come to rest; returns where it stands */
async function settled(body: Locator) {
  let last = -1;
  await expect
    .poll(async () => {
      const now = await body.evaluate((el) => el.scrollTop);
      const same = now === last;
      last = now;
      return same;
    })
    .toBe(true);
  return last;
}

/** The bar, whole and in reach: kind and depth are full targets in the top row, whatever window is open */
async function barInReach(page: Page, cam: Locator, what: string) {
  for (const [name, control] of [
    ['the kind', kindOf(cam)],
    ['the depth', depthOf(cam)],
  ] as const) {
    const at = await inReach(page, control, top(page));
    expect(at.box.height, `${what}: ${name} is a full target`).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(at.inside && at.reached, `${what}: ${name} ${JSON.stringify(at)}`).toBe(true);
  }
}

/** The number in "… · 6 mm tief" of a row, as a number */
const depthInRow = async (row: Locator) =>
  Number(
    ((await row.locator('.cam-summary').textContent()) ?? '')
      .match(/(\d+(?:,\d+)?) mm tief/)?.[1]
      ?.replace(',', '.'),
  );

/** The box of the part selected, work mm: [minX, minY, maxX, maxY] */
const selectedBox = async (page: Page) =>
  ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '')
    .split(',')
    .map(Number) as [number, number, number, number];
const widthOfSelected = async (page: Page) => {
  const [x0, , x1] = await selectedBox(page);
  return Math.round((x1 - x0) * 100) / 100;
};

for (const [where, parts] of [
  ['no window open', false],
  ['the parts window open beside the part', true],
] as const) {
  test(`a tap on a part of the table: its kind, depth and size are in reach with no scroll – and what is typed is what is cut (${where})`, async ({
    page,
  }) => {
    const cam = await drawing(page);
    if (parts) await openParts(page);
    const hand = await Hand.on(page);
    // the drawing as it is cut now: three parts, 6 mm deep (the program is read in the properties window, put away after)
    expect(deepest(await drawnProgram(page))).toBe(-6);
    if (parts) await openParts(page);

    // 1 · a tap on part A on the table
    await hand.tapTable(A);
    await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
    // what the hand needs now, in reach, no scroll, no window: the kind and the depth, and the size of the part in the same row
    await barInReach(page, cam, 'after the tap');
    for (const [name, control] of [
      ['the width', cam.getByLabel('Breite Kontur 1 (mm)', { exact: true })],
      ['the height', cam.getByLabel('Höhe Kontur 1 (mm)', { exact: true })],
    ] as const) {
      const at = await inReach(page, control, top(page));
      expect(at.inside && at.reached, `${name} ${JSON.stringify(at)}`).toBe(true);
    }
    // the bar says which part and how it is cut now
    await expect(bar(cam).locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 1');
    await expect(kindOf(cam).locator('option:checked')).toHaveText('Außen');
    await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText('Wie die Zeichnung: 6 mm');
    await expect(bar(cam).locator('.cam-bar-dcap')).toHaveText('Frästiefe (mm)');

    // 2 · a tap in the depth, typed 9 – the bar is where it was
    await hand.tap(depthOf(cam), 'the depth', top(page));
    await page.keyboard.type('9');
    await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText(
      'Eigener Wert · die Zeichnung hat 6 mm',
    );
    // the program is deeper: 9 mm where it was 6 (the other two parts keep the drawing's 6)
    const deeper = await drawnProgram(page);
    expect(deepest(deeper)).toBe(-9);
    expect(zs(deeper)).toContain(-6);

    // 3 · "…": the properties window, on the tab of the part – its width is in reach with no scroll, a new number over the old
    await hand.tap(cam.getByTestId('cam-top-props'), 'the way to the properties', top(page));
    await expect(camDom(page).propsDrawer).toBeVisible();
    const body = bodyOf(page, 'cam-props-window');
    const rest = await settled(body);
    // (`field` finds the width wherever the window keeps it, and opens nothing: the window is open on the tab of the part)
    const width = await field(page, 'Breite (mm)');
    await expect(width).toBeVisible();
    await hand.tap(width, 'the width in the window', body);
    await hand.press('Control+a');
    await page.keyboard.type('55');
    await expect.poll(() => widthOfSelected(page)).toBe(55);

    // …and in all of it the hand scrolled nothing, and the window did not move
    const counted = await hand.count();
    test.info().annotations.push({ type: 'interactions', description: JSON.stringify(counted) });
    console.log(
      `a part on the table → its depth typed, the properties opened, its width typed (${where}): ${counted.taps} taps, ${counted.keys} key, ${counted.scrolls} scroll gestures`,
    );
    expect(counted).toEqual({ taps: 4, keys: 1, scrolls: 0 });
    expect(
      await body.evaluate((el) => el.scrollTop),
      'the window stayed where it came to rest',
    ).toBe(rest);
    await barInReach(page, cam, 'at the end');
  });
}

test('a tap on a part of the table: its width typed in the bar itself – no window at all, 2 taps and 1 key', async ({
  page,
}) => {
  const cam = await drawing(page);
  const hand = await Hand.on(page);
  await hand.tapTable(A);
  await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
  await barInReach(page, cam, 'after the tap');
  const width = cam.getByLabel('Breite Kontur 1 (mm)', { exact: true });
  await hand.tap(width, 'the width in the bar', top(page));
  await hand.press('Control+a');
  await page.keyboard.type('55');
  await expect.poll(() => widthOfSelected(page)).toBe(55);
  // no window came up for it, and the picture did not move for the new size
  await expect(camDom(page).propsDrawer).toBeHidden();
  await expect(camDom(page).partsDrawer).toBeHidden();
  expect(await hand.count()).toEqual({ taps: 2, keys: 1, scrolls: 0 });
  await barInReach(page, cam, 'at the end');
});

test('a part picked from the list: its kind and depth are in the bar at once, the row stays under the finger, every row is in reach with no scroll of the list', async ({
  page,
}) => {
  const cam = await drawing(page);
  // so that the bar has something to say about each part: the circle a pocket with an own 4, the second plate an engraving
  await (await partKind(cam, 3)).selectOption({ label: 'Tasche' });
  await (await partDepth(cam, 3)).fill('4');
  await (await partKind(cam, 2)).selectOption({ label: 'Linie gravieren' });
  await selectNoParts(page);
  await openParts(page);
  const body = bodyOf(page, 'cam-parts-drawer');
  const hand = await Hand.on(page);
  const rest = await body.evaluate((el) => el.scrollTop);

  const picked: string[] = [];
  for (const n of [3, 2, 1]) {
    const row = rows(cam).nth(n - 1);
    const name = row.locator('.cam-name');
    // (the rows are lean: every one is in reach of the window as it stands – the hand scrolls nothing to find it)
    const reach = await inReach(page, name, body);
    expect(reach.inside && reach.reached, `the name of row ${n} ${JSON.stringify(reach)}`).toBe(
      true,
    );
    const at = centreOf(reach.box);
    await hand.tapAt(at);
    // the bar is for this part, at once
    await expect(bar(cam)).toHaveAttribute('data-numbers', String(n));
    await expect(bar(cam).locator('.cam-bar-who')).toHaveText(`Bearbeitung · Teil ${n}`);
    await page.waitForTimeout(250);
    // the row is where the finger put it (nothing above the list changes any more: there is no card that grows)
    const now = centreOf((await name.boundingBox())!);
    expect(Math.abs(now.y - at.y), `row ${n} moved under the finger`).toBeLessThan(0.5);
    // what the row says in words is what the bar holds: the kind, and the number of the depth
    const kind = (await kindOf(cam).locator('option:checked').textContent())!;
    await expect(row.locator('.cam-summary')).toContainText(kind);
    expect(
      Number(
        (await depthOf(cam).inputValue()) ||
          (await depthOf(cam).getAttribute('placeholder'))?.replace(',', '.'),
      ),
    ).toBe(await depthInRow(row));
    await barInReach(page, cam, `row ${n}`);
    picked.push(`${n}: ${kind} · ${await depthInRow(row)}`);
  }
  expect(picked).toEqual(['3: Tasche · 4', '2: Linie gravieren · 1', '1: Außen · 6']);

  const counted = await hand.count();
  test.info().annotations.push({ type: 'interactions', description: JSON.stringify(counted) });
  console.log(
    `three parts picked from the list: ${counted.taps} taps, ${counted.scrolls} scroll gestures`,
  );
  expect(counted).toEqual({ taps: 3, keys: 0, scrolls: 0 });
  expect(await body.evaluate((el) => el.scrollTop), 'the list was not scrolled').toBe(rest);
});

test('"verschieden": several parts that differ – the bar says so, one number typed is for all of them, in one step of undo', async ({
  page,
}) => {
  const cam = await drawing(page);
  await (await partDepth(cam, 1)).fill('4');
  await (await partKind(cam, 3)).selectOption({ label: 'Bohren' });
  await selectNoParts(page);
  await closeDrawers(page);
  const hand = await Hand.on(page);
  expect(deepest(await drawnProgram(page))).toBe(-6);

  // everything: a key, not a tap (the focus is on the page, nothing is typed into)
  await hand.press('Control+a');
  await expect(bar(cam)).toHaveAttribute('data-count', '3');
  await barInReach(page, cam, 'everything selected');
  await expect(kindOf(cam)).toHaveValue('mixed');
  await expect(kindOf(cam).locator('option:checked')).toHaveText('verschieden');
  await expect(depthOf(cam)).toHaveAttribute('placeholder', 'verschieden');
  await expect(depthOf(cam)).toHaveValue('');
  await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText(
    'Die Teile haben verschiedene Werte.',
  );
  // one number typed is the depth of all of them
  await hand.tap(depthOf(cam), 'the depth of the set', top(page));
  await page.keyboard.type('3');
  await openParts(page);
  for (const n of [0, 1, 2]) await expect(rows(cam).nth(n)).toContainText('3 mm tief');
  expect(deepest(await drawnProgram(page))).toBe(-3);
  // …one step of undo takes it back (the button lies in the top row, in reach)
  await hand.tap(cam.getByRole('button', { name: 'Rückgängig' }), 'undo', top(page));
  await openParts(page);
  await expect(rows(cam).nth(0)).toContainText('Außen · 4 mm tief');
  await expect(rows(cam).nth(1)).toContainText('Außen · 6 mm tief');
  await expect(rows(cam).nth(2)).toContainText('Bohren · 6 mm tief');
  expect(await hand.count()).toEqual({ taps: 2, keys: 1, scrolls: 0 });
});

test('an engraving beside cuts has a depth that can only be read – the bar says why when it is tapped, and the reset still works', async ({
  page,
}) => {
  const cam = await drawing(page);
  await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
  await (await partDepth(cam, 3)).fill('0,4');
  await selectNoParts(page);
  await closeDrawers(page);
  const hand = await Hand.on(page);

  // everything, with a key: one number would mean two things, so the depth is read-only
  await hand.press('Control+a');
  await expect(bar(cam)).toHaveAttribute('data-count', '3');
  await barInReach(page, cam, 'an engraving beside cuts');
  await expect(depthOf(cam)).toBeDisabled();
  await expect(depthOf(cam)).toHaveAttribute('placeholder', 'verschieden');
  await expect(bar(cam).locator('.cam-bar-dcap')).toHaveText('Fräs-/Gravurtiefe (mm)');
  await expect(bar(cam).getByTestId('cam-bar-source')).toContainText('eigene Standardtiefe');
  await expect(bar(cam).locator('.cam-bar-tag')).toHaveText('nur lesbar');
  // a tap on the closed field says why: the hint of the app's ReasonLayer, which is in the page only while it is shown (by touch:
  // the last cases of e2e/ipad.spec.ts)
  await page.mouse.move(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  await hand.tapAt(centreOf((await depthOf(cam).boundingBox())!));
  await expectReadableHint(
    page,
    /Gravur und Fräsen haben je eine eigene Standardtiefe.*einzeln auswählen\./,
  );
  // the reset is no number, it goes through: the engraving is cut to the drawing's 1 mm again
  const reset = bar(cam).getByTestId('cam-bar-reset');
  await expect(reset).toBeEnabled();
  await hand.tap(reset, 'the reset', top(page));
  await openParts(page);
  await expect(rows(cam).nth(2)).toContainText('Linie gravieren · 1 mm tief');
  await expect(reset).toBeDisabled();
  expect(await hand.count()).toEqual({ taps: 2, keys: 1, scrolls: 0 });
});

test('"Nicht fräsen": the part has no depth – the bar says why when it is tapped – and the program no longer cuts it', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectNoParts(page);
  const hand = await Hand.on(page);
  // part A reaches X below 0 (the cutter runs outside its line); B and the circle do not
  const all = await drawnProgram(page);
  expect(Math.min(...xs(all))).toBeLessThan(0);

  await hand.tapTable(A);
  await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
  await hand.choose(kindOf(cam), 'Nicht fräsen', 'the kind', top(page));
  await openParts(page);
  await expect(rows(cam).nth(0)).toContainText('Nicht fräsen');
  await closeDrawers(page);
  await barInReach(page, cam, 'a part that is not cut');
  const field = depthOf(cam);
  await expect(field).toBeDisabled();
  await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText(
    'Nicht fräsen – dieses Teil hat keine Tiefe.',
  );
  await expect(bar(cam).getByTestId('cam-bar-reset')).toBeDisabled();
  // a tap on the closed field says why (the hint is in the page only while it is shown)
  await page.mouse.move(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  await hand.tapAt(centreOf((await field.boundingBox())!));
  await expectReadableHint(page, 'Nicht fräsen – dieses Teil hat keine Tiefe.');
  // the program has nothing of A any more
  expect(Math.min(...xs(await drawnProgram(page)))).toBeGreaterThan(40);
  // and the part is cut again with a kind taken back
  await hand.choose(kindOf(cam), 'Außen', 'the kind', top(page));
  await openParts(page);
  await expect(rows(cam).nth(0)).toContainText('Außen · 6 mm tief');
  expect(Math.min(...xs(await drawnProgram(page)))).toBeLessThan(0);
  expect(await hand.count()).toEqual({ taps: 4, keys: 0, scrolls: 0 });
});

test('the measure itself: a wheel turn over a window is counted – a flow that scrolled would not read zero', async ({
  page,
}) => {
  await drawing(page);
  await openParts(page);
  const hand = await Hand.on(page);
  expect(await hand.scrolls()).toBe(0);
  const area = (await bodyOf(page, 'cam-parts-drawer').boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => hand.scrolls()).toBe(1);
});
