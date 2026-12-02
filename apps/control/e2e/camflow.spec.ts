import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camRoot,
  drawShape,
  expectReadableHint,
  inReach,
  onStage,
  openApp,
  partDepth,
  partKind,
  reach,
  reasonHint,
  restingTable,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * The operator's complaint about the drawing workspace, measured as one flow – the way e2e/usability.spec.ts measures the
 * known job: "if I click a drawn element in the CAM I have to scroll the menu on the right until the field to edit it is in
 * view again". A hand taps a part on the TABLE (or a row of the list); what it then needs – the kind of cut, how deep, the
 * numbers of the part – has to be IN REACH, with no scroll gesture in between: the control lies inside the panel's visible
 * area, under no pinned head, and a touch at its middle reaches it (`inReach`).
 *
 * What "no scroll gesture" means here – and what carries the weight, so that it is not read as a zero that was measured:
 *   - every tap of the counted part goes through `Hand`, which tapped only at the middle of a control that it had measured
 *     as in reach beforehand – a control that was out of reach fails the test with its box instead of being scrolled to
 *     (`locator.click()`, `fill()` and a bare `selectOption()` would scroll for the test and hide exactly what is measured);
 *   - the program is read with a click that is dispatched, not made – the button of the hand-over lies at the foot of the
 *     panel, and a real click would scroll to it;
 *   - the panel's `scrollTop` is read once the panel has settled after the tap on the table (the app brings the card into
 *     view by itself, once, before the hand needs it) and must be the same at the end;
 *   - a page-level listener counts the wheel turns and the finger drags that reach the page: none may. **That count is zero
 *     by construction**: every action of the `Hand` is a mouse click, a key press or a selection, and none of them makes a
 *     wheel or a touchmove event (the case that checks the counter shows only that an explicit wheel turn would read 1; the
 *     touch case of e2e/ipad.spec.ts sends a touchstart and a touchend and nothing between). What fails these cases if the
 *     complaint came back is the reach check before each tap and – where it is asserted: the table flows, "Nicht fräsen", the
 *     800 × 600 sheet, the touch case – the panel's `scrollTop` at the end. The list case walks the list on purpose and holds
 *     the row to its place under the finger instead; "verschieden" and the engraving case rest on the reach check alone.
 *     Digits typed into a field go through `page.keyboard.type` and are not counted as keys: "1 key" is Ctrl+A.
 * Everything runs with the browser's scroll anchoring OFF (`overflow-anchor: none`): the iPad's Safari has none, and
 * Chromium's would hold things in place that the page has to hold itself.
 *
 * Three parts, in work mm:  A: rectangle 0 0 40 20 · B: rectangle 100 40 130 70 · C: circle Ø 20 at 60 100.
 * The same flow by touch (Chromium's touch emulation, the iPad project, 1180 × 820, the app's own number pad – where a second
 * touch of a number replaces it) is the last case of e2e/ipad.spec.ts.
 */

const A = { x: 20, y: 10 };

async function drawing(page: Page, sheetFull = false) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  // (on the machine's screen the drawing is made at the sheet's largest rest, then the sheet goes back to half)
  if (sheetFull) await page.locator('[data-slot="sheet-larger"]').click();
  await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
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
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  if (sheetFull) {
    await page.locator('[data-slot="sheet-smaller"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
  }
  await restingTable(page);
  return cam;
}

const body = (page: Page) => page.locator('.panel-body');
const bar = (cam: Locator) => cam.getByTestId('cam-bar');
const arrange = (cam: Locator) => cam.getByTestId('cam-arrange');
const rows = (cam: Locator) => cam.getByTestId('cam-contours').getByRole('listitem');
const kindOf = (cam: Locator) => cam.locator('.cam-bar select');
const depthOf = (cam: Locator) => cam.locator('.cam-bar input');
const scrollTop = (page: Page) => body(page).evaluate((el) => el.scrollTop);
const scrollTo = (page: Page, to: 'end' | number) =>
  body(page).evaluate((el, y) => {
    el.scrollTop = y === 'end' ? el.scrollHeight : y;
  }, to);
const centreOf = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

/**
 * A hand on the screen, counted. It taps a point of the page (a mouse click there – no scroll comes with it) and a control
 * only where the control is in reach.
 */
class Hand {
  taps = 0;
  keys = 0;
  /** Rows the hand looked for in the list before it tapped them – scrolling the list to the row one wants is not the complaint */
  finds = 0;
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

  /** A tap on a control that has to be in reach already – inside the area that scrolls (or `within`) and not covered */
  async tap(control: Locator, what: string, within: Locator = body(this.page)) {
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
  async choose(select: Locator, label: string, what: string) {
    const reach = await inReach(this.page, select, body(this.page));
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

  /**
   * The list scrolled to a row – to just below the pinned head (the browser's own `scrollIntoViewIfNeeded` calls a row that lies
   * under the head "in view"), before the tap on it
   */
  async find(row: Locator) {
    this.finds += 1;
    await row.scrollIntoViewIfNeeded();
    await body(this.page).evaluate(
      (el, at) => {
        const head = el.querySelector('.workspace-head')!.getBoundingClientRect();
        el.scrollTop += at.y - (head.bottom + 40);
      },
      (await row.boundingBox())!,
    );
    await this.page.waitForTimeout(150);
  }

  /** What was asked of the hand: taps, keys, scroll gestures (the last is read from the page) */
  async count() {
    return { taps: this.taps, keys: this.keys, scrolls: await this.scrolls() };
  }
}

/** The program of the drawing as the workspace saves it – read without scrolling to the button: the click is dispatched */
async function program(page: Page) {
  const download = page.waitForEvent('download');
  await camRoot(page).getByRole('button', { name: 'Als .nc speichern' }).dispatchEvent('click');
  return readFileSync(await (await download).path(), 'utf8');
}
const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!));
const xs = (text: string) => [...text.matchAll(/\bX(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!));
/** The deepest Z of a program, mm (negative) */
const deepest = (text: string) => Math.min(...zs(text));

/** Where the panel, its pinned head and the card of the selection lie on the page */
const metrics = (page: Page) =>
  page.evaluate(() => {
    const span = (el: Element | null | undefined) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    };
    const panel = document.querySelector<HTMLElement>('.panel-body')!;
    return {
      head: span(document.querySelector('.workspace-head'))!,
      room: span(panel)!,
      title: span(document.querySelector('[data-reveal="card"] [data-reveal="title"]')),
      field: span(
        document.querySelector('[data-reveal="card"] [data-reveal="fields"] [data-slot="field"]'),
      ),
    };
  });
type Metrics = Awaited<ReturnType<typeof metrics>>;
const inView = (m: Metrics, span: { top: number; bottom: number } | null) =>
  span !== null && span.top >= m.head.bottom - 0.5 && span.bottom <= m.room.bottom + 0.5;

/** The card's name and its first row of numbers are in view – the app brought them there after the tap on the table */
const cardShown = async (page: Page) => {
  const m = await metrics(page);
  return inView(m, m.title) && inView(m, m.field);
};

/** The scroll of the panel has come to rest; returns where it stands */
async function settled(page: Page) {
  let last = -1;
  await expect
    .poll(async () => {
      const now = await scrollTop(page);
      const same = now === last;
      last = now;
      return same;
    })
    .toBe(true);
  return last;
}

/** Lets go of the selection with the card's own button (outside the counted part: the button is where a click scrolls to) */
async function selectNone(page: Page, cam: Locator) {
  await arrange(cam).getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected');
}

/** The bar, whole and in reach: kind and depth are full targets in the pinned head, wherever the panel stands */
async function barInReach(page: Page, cam: Locator, what: string) {
  for (const [name, control] of [
    ['the kind', kindOf(cam)],
    ['the depth', depthOf(cam)],
  ] as const) {
    // (`reach` finds the box that scrolls the control – today the panel – by itself)
    const at = await reach(page, control);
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

for (const [where, from] of [
  ['the panel at its foot', 'end'],
  ['the panel at its top', 0],
] as const) {
  test(`a tap on a part of the table: its kind, depth and size are in reach with no scroll – and what is typed is what is cut (${where})`, async ({
    page,
  }) => {
    const cam = await drawing(page);
    await selectNone(page, cam);
    await scrollTo(page, from);
    await page.waitForTimeout(150);
    const hand = await Hand.on(page);
    // the drawing as it is cut now: three parts, 6 mm deep
    expect(deepest(await program(page))).toBe(-6);

    // 1 · a tap on part A on the table
    await hand.tapTable(A);
    await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
    await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
    // the card comes into view by itself, once: its name and its first row of numbers
    await expect.poll(() => cardShown(page)).toBe(true);
    const rest = await settled(page);
    // what the hand needs now, in reach, no scroll: the kind and the depth in the bar, the name of the card and its numbers
    await barInReach(page, cam, 'after the tap');
    for (const [name, control] of [
      ['the name of the card', arrange(cam).locator('[data-reveal="title"]')],
      ['the width', arrange(cam).getByLabel('Breite (mm)', { exact: true })],
      ['the height', arrange(cam).getByLabel('Höhe (mm)', { exact: true })],
    ] as const) {
      const reach = await inReach(page, control, body(page));
      expect(reach.inside && reach.reached, `${name} ${JSON.stringify(reach)}`).toBe(true);
    }
    // the bar says which part and how it is cut now
    await expect(bar(cam).locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 1');
    await expect(kindOf(cam).locator('option:checked')).toHaveText('Außen');
    await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText('Wie die Zeichnung: 6 mm');
    await expect(bar(cam).locator('.cam-bar-dcap')).toHaveText('Frästiefe (mm)');

    // 2 · a tap in the depth, typed 9 – the bar is where it was
    await hand.tap(depthOf(cam), 'the depth');
    await page.keyboard.type('9');
    await expect(rows(cam).nth(0)).toContainText('Außen · 9 mm tief');
    await expect(bar(cam).getByTestId('cam-bar-source')).toHaveText(
      'Eigener Wert · die Zeichnung hat 6 mm',
    );
    // the program is deeper: 9 mm where it was 6 (the other two parts keep the drawing's 6)
    const deeper = await program(page);
    expect(deepest(deeper)).toBe(-9);
    expect(zs(deeper)).toContain(-6);

    // 3 · a tap in the width, a new number over the old: the part is that wide
    const width = arrange(cam).getByLabel('Breite (mm)', { exact: true });
    await hand.tap(width, 'the width');
    await hand.press('Control+a');
    await page.keyboard.type('55');
    await expect
      .poll(async () => {
        const [x0, , x1] = await selectedBox(page);
        return Math.round((x1 - x0) * 100) / 100;
      })
      .toBe(55);

    // …and in all of it the hand scrolled nothing, and the panel did not move
    const counted = await hand.count();
    test.info().annotations.push({ type: 'interactions', description: JSON.stringify(counted) });
    console.log(
      `a part on the table → its depth and its width typed (${where}): ${counted.taps} taps, ${counted.keys} key, ${counted.scrolls} scroll gestures`,
    );
    expect(counted).toEqual({ taps: 3, keys: 1, scrolls: 0 });
    expect(await scrollTop(page), 'the panel stayed where it came to rest').toBe(rest);
    await barInReach(page, cam, 'at the end');
  });
}

test('a part picked from the list: its kind and depth are in the pinned bar at once, the row stays under the finger, no scroll after the tap', async ({
  page,
}) => {
  const cam = await drawing(page);
  // so that the bar has something to say about each part: the circle a pocket with an own 4, the second plate an engraving
  await (await partKind(cam, 3)).selectOption({ label: 'Tasche' });
  await (await partDepth(cam, 3)).fill('4');
  await (await partKind(cam, 2)).selectOption({ label: 'Linie gravieren' });
  await selectNone(page, cam);
  const hand = await Hand.on(page);

  const picked: string[] = [];
  for (const n of [3, 2, 1]) {
    const row = rows(cam).nth(n - 1);
    const name = row.locator('.cam-name');
    // (a row of this list is 240–300 px tall at this size: the hand scrolls the list to the row it wants – then it taps)
    await hand.find(name);
    const reach = await inReach(page, name, body(page));
    expect(reach.inside && reach.reached, `the name of row ${n} ${JSON.stringify(reach)}`).toBe(
      true,
    );
    const at = centreOf(reach.box);
    await hand.tapAt(at);
    // the bar is for this part, at once – whatever the panel was scrolled to
    await expect(bar(cam)).toHaveAttribute('data-numbers', String(n));
    await expect(bar(cam).locator('.cam-bar-who')).toHaveText(`Bearbeitung · Teil ${n}`);
    await page.waitForTimeout(250);
    // the row is where the finger put it (the card above grew; the panel followed)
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
    `three parts picked from the list: ${counted.taps} taps (after ${hand.finds} scrolls of the list to the row), ${counted.scrolls} scroll gestures after a tap`,
  );
  expect(counted).toEqual({ taps: 3, keys: 0, scrolls: 0 });
  expect(hand.finds).toBe(3);
});

test('"verschieden": several parts that differ – the bar says so, one number typed is for all of them, in one step of undo', async ({
  page,
}) => {
  const cam = await drawing(page);
  await (await partDepth(cam, 1)).fill('4');
  await (await partKind(cam, 3)).selectOption({ label: 'Bohren' });
  await selectNone(page, cam);
  await scrollTo(page, 'end');
  await page.waitForTimeout(150);
  const hand = await Hand.on(page);
  const before = deepest(await program(page));
  expect(before).toBe(-6);

  // everything: a key, not a tap (the button for it lies in the card, a scroll away at the end of the list)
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
  await hand.tap(depthOf(cam), 'the depth of the set');
  await page.keyboard.type('3');
  for (const n of [0, 1, 2]) await expect(rows(cam).nth(n)).toContainText('3 mm tief');
  expect(deepest(await program(page))).toBe(-3);
  // …one step of undo takes it back (the button lies in the head, in reach)
  await hand.tap(cam.getByRole('button', { name: 'Rückgängig' }), 'undo');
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
  await selectNone(page, cam);
  await scrollTo(page, 'end');
  await page.waitForTimeout(150);
  const hand = await Hand.on(page);

  // everything, with a key: one number would mean two things, so the depth is read-only
  await hand.press('Control+a');
  await expect(bar(cam)).toHaveAttribute('data-count', '3');
  await barInReach(page, cam, 'an engraving beside cuts');
  await expect(depthOf(cam)).toBeDisabled();
  await expect(depthOf(cam)).toHaveAttribute('placeholder', 'verschieden');
  await expect(bar(cam).locator('.cam-bar-dcap')).toHaveText('Fräs-/Gravurtiefe (mm)');
  await expect(bar(cam).getByTestId('cam-bar-source')).toContainText('eigene Standardtiefe');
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
  await hand.tap(reset, 'the reset');
  await expect(rows(cam).nth(2)).toContainText('Linie gravieren · 1 mm tief');
  await expect(reset).toBeDisabled();
  expect(await hand.count()).toEqual({ taps: 2, keys: 1, scrolls: 0 });
});

test('"Nicht fräsen": the part has no depth – the bar says why when it is tapped – and the program no longer cuts it', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectNone(page, cam);
  await scrollTo(page, 'end');
  await page.waitForTimeout(150);
  const hand = await Hand.on(page);
  // part A reaches X below 0 (the cutter runs outside its line); B and the circle do not
  const all = await program(page);
  expect(Math.min(...xs(all))).toBeLessThan(0);

  await hand.tapTable(A);
  await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
  await expect.poll(() => cardShown(page)).toBe(true);
  const rest = await settled(page);
  await hand.choose(kindOf(cam), 'Nicht fräsen', 'the kind');
  await expect(rows(cam).nth(0)).toContainText('Nicht fräsen');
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
  expect(Math.min(...xs(await program(page)))).toBeGreaterThan(40);
  // and the part is cut again with a kind taken back
  await hand.choose(kindOf(cam), 'Außen', 'the kind');
  await expect(rows(cam).nth(0)).toContainText('Außen · 6 mm tief');
  expect(Math.min(...xs(await program(page)))).toBeLessThan(0);
  expect(await hand.count()).toEqual({ taps: 4, keys: 0, scrolls: 0 });
  expect(await scrollTop(page)).toBe(rest);
});

test('the measure itself: a wheel turn over the panel is counted – a flow that scrolled would not read zero', async ({
  page,
}) => {
  await drawing(page);
  const hand = await Hand.on(page);
  expect(await hand.scrolls()).toBe(0);
  const area = (await body(page).boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => hand.scrolls()).toBe(1);
});

test.describe('the machine screen (800 × 600): the sheet at its half rest, then at its largest', () => {
  test.use({ viewport: { width: 800, height: 600 } });
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== 'tablet',
      'the viewport is the same in every project: once is enough',
    );
  });

  test("a tap on the table at the half rest: the bar is in reach and typed in; at the largest rest the card's name and its numbers are in reach as well", async ({
    page,
  }) => {
    const cam = await drawing(page, true);
    await selectNone(page, cam);
    await scrollTo(page, 'end');
    await page.waitForTimeout(150);
    const hand = await Hand.on(page);
    const sheet = page.locator('[data-slot="sheet"]');
    await expect(sheet).toHaveAttribute('data-level', 'half');
    expect(deepest(await program(page))).toBe(-6);

    // 1 · the part on the table (the sheet lies below it at its half rest)
    await hand.tapTable(A);
    await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
    // about seventy pixels lie under the head at this rest: the card's name fits – and nothing more needs to be scrolled to
    await expect
      .poll(async () => {
        const m = await metrics(page);
        return inView(m, m.title);
      })
      .toBe(true);
    await settled(page);
    await barInReach(page, cam, 'half rest');
    await expect(bar(cam).locator('.cam-bar-tag')).toBeVisible();
    // 2 · the depth, typed 9
    await hand.tap(depthOf(cam), 'the depth');
    await page.keyboard.type('9');
    await expect(rows(cam).nth(0)).toContainText('Außen · 9 mm tief');
    expect(deepest(await program(page))).toBe(-9);

    // 3 · "Größer": the sheet at its largest – it covers the table, the card's numbers have the room
    await hand.tap(page.locator('[data-slot="sheet-larger"]'), 'Größer', sheet);
    await expect(sheet).toHaveAttribute('data-level', 'full');
    await expect.poll(() => cardShown(page)).toBe(true);
    const rest = await settled(page);
    await barInReach(page, cam, 'largest rest');
    for (const [name, control] of [
      ['the name of the card', arrange(cam).locator('[data-reveal="title"]')],
      ['the width', arrange(cam).getByLabel('Breite (mm)', { exact: true })],
    ] as const) {
      const reach = await inReach(page, control, body(page));
      expect(reach.inside && reach.reached, `${name} ${JSON.stringify(reach)}`).toBe(true);
    }
    // 4 · the width
    const width = arrange(cam).getByLabel('Breite (mm)', { exact: true });
    await hand.tap(width, 'the width');
    await hand.press('Control+a');
    await page.keyboard.type('55');
    await expect
      .poll(async () => {
        const [x0, , x1] = await selectedBox(page);
        return Math.round((x1 - x0) * 100) / 100;
      })
      .toBe(55);
    const counted = await hand.count();
    test.info().annotations.push({ type: 'interactions', description: JSON.stringify(counted) });
    console.log(
      `800 × 600, a part on the table → its depth, "Größer", its width: ${counted.taps} taps, ${counted.keys} key, ${counted.scrolls} scroll gestures`,
    );
    expect(counted).toEqual({ taps: 4, keys: 1, scrolls: 0 });
    expect(await scrollTop(page), 'the panel stayed where it came to rest').toBe(rest);
  });
});
