import { expect, test, type Locator, type Page } from '@playwright/test';
import { drawShape, inReach, onStage, openApp, restingTable, tableSpot } from './helpers';

/**
 * The card of the selection after a tap on the TABLE – and the panel that never moves under a finger.
 *
 * The operator's complaint: tapping a drawn part meant scrolling the panel until the fields to edit it were in view
 * again. Now the panel scrolls by itself – once, after the finger has left the table – so that the card's name and its
 * first row of numbers are in view; and nothing the finger does INSIDE the panel (a name, a tick, an eye, a tile, a
 * button), no key and no undo ever scrolls it for that. Everything is measured on the page with the browser's scroll
 * anchoring OFF (`overflow-anchor: none` on the panel: the iPad's Safari has none, and Chromium's would hide what the
 * page itself has to do), with real clicks at points worked out before the click.
 *
 * Four things, in work mm:  A: rectangle 0 0 40 20 · B: rectangle 100 40 130 70 · C: circle Ø 20 at 60 100 ·
 * D: rectangle 120 100 170 110.
 */

const A = { x: 20, y: 10 };
const B = { x: 115, y: 55 };
const C = { x: 60, y: 100 };

async function drawing(page: Page, sheetFull = false) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  // (on the machine's screen the drawing is made at the sheet's largest rest – the table lies behind it – and then the
  // sheet goes back to the half rest, where the table is above it)
  if (sheetFull) await page.locator('[data-slot="sheet-larger"]').click();
  // (Safari has no scroll anchoring: what is measured here must hold without it)
  await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
  const cam = page.getByTestId('cam-card');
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
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '50',
    'Höhe (mm)': '10',
    'X links (mm)': '120',
    'Y unten (mm)': '100',
  });
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(4);
  if (sheetFull) {
    await page.locator('[data-slot="sheet-smaller"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
  }
  await restingTable(page);
  return cam;
}

const body = (page: Page) => page.locator('.panel-body');
const arrange = (cam: Locator) => cam.getByTestId('cam-arrange');
const scrollTop = (page: Page) => body(page).evaluate((el) => el.scrollTop);
const scrollTo = (page: Page, y: number) =>
  body(page).evaluate((el, to) => {
    el.scrollTop = to;
  }, y);

interface Span {
  top: number;
  bottom: number;
}
interface Metrics {
  scrollTop: number;
  /** What is pinned at the top of the panel */
  head: Span;
  /** What the panel shows */
  room: Span;
  /** The title row of the card of the selection and its first row of fields – null where the card is not there */
  title: Span | null;
  field: Span | null;
}

/** Where the panel, its pinned head and the card of the selection lie on the page */
const metrics = (page: Page) =>
  page.evaluate((): Metrics => {
    const span = (el: Element | null | undefined) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    };
    const panel = document.querySelector<HTMLElement>('.panel-body')!;
    return {
      scrollTop: panel.scrollTop,
      head: span(document.querySelector('.workspace-head'))!,
      room: span(panel)!,
      title: span(document.querySelector('[data-reveal="card"] [data-reveal="title"]')),
      field: span(
        document.querySelector('[data-reveal="card"] [data-reveal="fields"] [data-slot="field"]'),
      ),
    };
  });

/** In view: whole inside the panel and not under its pinned head */
const inView = (m: Metrics, span: Span | null) =>
  span !== null && span.top >= m.head.bottom - 0.5 && span.bottom <= m.room.bottom + 0.5;
/** The card's name and its first row of numbers, both in view */
const cardInView = (m: Metrics) => inView(m, m.title) && inView(m, m.field);
/** The card is there and none of it is in view */
const cardOutOfView = (m: Metrics) =>
  m.title !== null && (m.title.bottom <= m.head.bottom || m.title.top >= m.room.bottom);

/** A tap on the table at a work point, as a hand makes it: not within the time of a double tap of the last one */
async function tapTable(page: Page, work: { x: number; y: number }, keys: string[] = []) {
  const at = await tableSpot(page, work);
  expect(await onStage(page, at), `${work.x},${work.y} is on the stage`).toBe(true);
  await page.waitForTimeout(400);
  for (const key of keys) await page.keyboard.down(key);
  await page.mouse.click(at.x, at.y);
  for (const key of keys.reverse()) await page.keyboard.up(key);
}

/** Lets go of the selection with its own button and waits until the card is gone */
async function deselect(page: Page, cam: Locator) {
  await arrange(cam).getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected');
}

/** The centre of a control, measured once */
async function centreOf(control: Locator) {
  const box = (await control.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The button under a place on the page, by its text – what a second tap there would press */
const buttonAt = (page: Page, at: { x: number; y: number }) =>
  page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.textContent?.trim() ?? null,
    at,
  );

test('a tap on a part on the table brings its card into view – at the end of the panel, half way, at the top', async ({
  page,
}) => {
  const cam = await drawing(page);
  const max = await body(page).evaluate((el) => el.scrollHeight);
  for (const [label, to] of [
    ['at the end of the panel (the list)', max],
    ['half way', 700],
    ['at the top', 0],
  ] as const) {
    await deselect(page, cam);
    await scrollTo(page, to);
    const before = await scrollTop(page);
    await tapTable(page, A);
    await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
    // by itself, once: the name and the first row of numbers in view, the name a little under the pinned head
    await expect.poll(async () => cardInView(await metrics(page)), label).toBe(true);
    // (the helper's own measure as well: whole inside the panel, and a touch at the middle reaches the control – the
    // pinned head covering it would not)
    for (const [what, control] of [
      ['the name', arrange(cam).locator('[data-reveal="title"]')],
      ['the first field', arrange(cam).getByLabel('Breite (mm)', { exact: true })],
    ] as const) {
      const at = await inReach(page, control, body(page));
      expect(at.inside && at.reached, `${label}: ${what} ${JSON.stringify(at)}`).toBe(true);
    }
    const m = await metrics(page);
    // (at the top too: with the bar in the head the card starts below the tiles and the head, 150 px, and is no longer
    // whole in view there – the panel scrolls to it as it does from anywhere else)
    expect(Math.abs(m.title!.top - (m.head.bottom + 8)), label).toBeLessThan(2);
    if (to === 0) expect(m.scrollTop, label).toBeGreaterThan(before);
  }
});

test('a finger or the mouse taking hold of a part by its line: the part is selected as it comes down, the card follows when it is lifted', async ({
  page,
}) => {
  const cam = await drawing(page);
  await deselect(page, cam);
  await scrollTo(page, 3000);
  await page.waitForTimeout(150);
  // on the lower edge of A (the line, not the inside): the press selects it at once
  const at = await tableSpot(page, { x: 20, y: 0 });
  expect(await onStage(page, at)).toBe(true);
  await page.waitForTimeout(400);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
  // the finger is still down: the panel has not been moved to the card
  await page.waitForTimeout(300);
  expect(cardOutOfView(await metrics(page))).toBe(true);
  await page.mouse.up();
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);
});

test('a tap on the same part again, a pan, and a tap beside everything leave the panel where it is', async ({
  page,
}) => {
  const cam = await drawing(page);
  await deselect(page, cam);
  await tapTable(page, A);
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);
  // the operator looks at the list: the card lies above the view
  await scrollTo(page, 1500);
  await page.waitForTimeout(150);
  const away = await scrollTop(page);
  // the same set: nothing to show
  await tapTable(page, A);
  await page.waitForTimeout(300);
  expect(await scrollTop(page)).toBe(away);
  // a pan of the view with the mouse held: no selection changes
  const at = await tableSpot(page, { x: 85, y: 85 });
  await page.waitForTimeout(400);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 30, at.y + 20, { steps: 6 });
  await page.mouse.up();
  await restingTable(page);
  expect(await scrollTop(page)).toBe(away);
  // a tap beside everything lets go of the selection: an empty one shows nothing (the card goes, the panel is not moved to it)
  await page.waitForTimeout(400);
  const blank = await tableSpot(page, { x: 80, y: 65 });
  expect(await onStage(page, blank)).toBe(true);
  await page.mouse.click(blank.x, blank.y);
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected');
  await page.waitForTimeout(300);
  const m = await metrics(page);
  expect(m.title).toBeNull();
  // the list is shorter without the card: the browser may take the panel up to its new end, and nothing else moves it
  // (a scroll to a card that is not there, or any other upward scroll, would end above that)
  const end = await body(page).evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(m.scrollTop).toBe(Math.min(away, end));
});

test('Shift and a tap, and a frame drawn across the table, bring the card of the set into view as well', async ({
  page,
}) => {
  const cam = await drawing(page);
  await deselect(page, cam);
  await tapTable(page, A);
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);
  // Shift + tap on B takes it into the selection (the panel was looking at the list meanwhile)
  await scrollTo(page, 2000);
  await page.waitForTimeout(150);
  await tapTable(page, B, ['Shift']);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('2 Teile');
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);

  // Ctrl + tap on B takes it out again: another set, not an empty one – the card of A is brought into view again
  await scrollTo(page, 2000);
  await page.waitForTimeout(150);
  await tapTable(page, B, ['Control']);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);

  // "Rahmen aufziehen": a frame over B, C and D – on release, the card of the three is in view
  await deselect(page, cam);
  await arrange(cam).getByRole('checkbox', { name: 'Rahmen aufziehen' }).click();
  await scrollTo(page, 2000);
  await page.waitForTimeout(150);
  const from = await tableSpot(page, { x: 45, y: 38 });
  const to = await tableSpot(page, { x: 135, y: 115 });
  await page.waitForTimeout(400);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  // the frame is down: nothing is selected, the panel has not moved
  expect((await metrics(page)).title).toBeNull();
  await page.mouse.up();
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('3 Teile');
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);
});

test('a text tapped on the table: its words, face and height are in view', async ({ page }) => {
  const cam = await drawing(page);
  await cam.getByTestId('cam-add').getByRole('button', { name: 'Text', exact: true }).click();
  const table = page.getByTestId('table-view');
  await expect(table).toHaveAttribute('data-drawing-selected', /.+/);
  await restingTable(page);
  // where the text lies on the table (its box, work mm)
  const [minU, minV, maxU, maxV] = ((await table.getAttribute('data-drawing-selected')) ?? '')
    .split(',')
    .map(Number) as [number, number, number, number];
  await deselect(page, cam);
  await scrollTo(page, 3000);
  await page.waitForTimeout(150);
  await tapTable(page, { x: (minU + maxU) / 2, y: (minV + maxV) / 2 });
  await expect(arrange(cam).getByTestId('cam-text-block')).toBeVisible();
  await expect
    .poll(async () => {
      const m = await metrics(page);
      return cardInView(m);
    })
    .toBe(true);
  // the words (the first row of its fields) lie in view and below the head – measured on the field itself
  const words = arrange(cam).getByTestId('cam-text');
  const m = await metrics(page);
  const box = (await words.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(m.head.bottom - 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(m.room.bottom + 0.5);
});

test('what the finger does inside the panel never brings the card into view: a name, a tick, the eye', async ({
  page,
}) => {
  const cam = await drawing(page);
  await deselect(page, cam);
  const rows = cam.getByTestId('cam-contours').getByRole('listitem');
  await scrollTo(page, 2000);
  await page.waitForTimeout(150);

  // The name of row 3, at a place measured once: the card appears far above, the row stays under the finger
  const name = rows.nth(2).getByRole('button', { name: /^3\. / });
  await name.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const at = await centreOf(name);
  await page.mouse.click(at.x, at.y);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Kreis');
  await page.waitForTimeout(250);
  let m = await metrics(page);
  expect(Math.abs((await centreOf(name)).y - at.y), 'the name of row 3').toBeLessThan(0.5);
  expect(cardOutOfView(m), 'the card is not brought into view by a name').toBe(true);

  // The tick of row 1
  const tick = cam.getByRole('checkbox', { name: 'Kontur 1 zur Auswahl' });
  await tick.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const tickAt = await centreOf(tick);
  await page.mouse.click(tickAt.x, tickAt.y);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('2 Teile');
  await page.waitForTimeout(250);
  m = await metrics(page);
  expect(Math.abs((await centreOf(tick)).y - tickAt.y), 'the tick of row 1').toBeLessThan(0.5);
  expect(cardOutOfView(m), 'the card is not brought into view by a tick').toBe(true);

  // The eye of row 2
  const eye = cam.getByTestId('cam-eye').nth(1);
  await eye.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const eyeAt = await centreOf(eye);
  await page.mouse.click(eyeAt.x, eyeAt.y);
  await expect(rows.nth(1)).toHaveClass(/hidden-part/);
  await page.waitForTimeout(250);
  m = await metrics(page);
  expect(Math.abs((await centreOf(eye)).y - eyeAt.y), 'the eye of row 2').toBeLessThan(0.5);
  expect(cardOutOfView(m), 'the card is not brought into view by the eye').toBe(true);
});

test('a tile, keys, undo, "Alles auswählen" and letting go of the selection do not scroll the panel for the card', async ({
  page,
}) => {
  const cam = await drawing(page);

  // A tile: the new part is selected and its card lies below the tiles – the panel stays at the top
  await deselect(page, cam);
  await scrollTo(page, 0);
  await cam.getByTestId('cam-add').getByRole('button', { name: 'Kreis', exact: true }).click();
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(5);
  await page.waitForTimeout(300);
  expect(await scrollTop(page), 'a tile').toBe(0);

  // Ctrl+A with the panel half way down: everything is selected, the panel does not move
  await deselect(page, cam);
  await scrollTo(page, 450);
  await page.waitForTimeout(150);
  await page.keyboard.press('Control+a');
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('5 Teile');
  await page.waitForTimeout(300);
  expect(await scrollTop(page), 'Ctrl+A').toBe(450);

  // Undo of the circle just drawn: the button of the head
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await page.waitForTimeout(300);
  expect(await scrollTop(page), 'undo').toBe(450);

  // Letting go with its own button (undo has put the selection back as it was before the circle: everything again)
  await page.keyboard.press('Control+a');
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('4 Teile');
  await page.waitForTimeout(300);
  expect(await scrollTop(page), 'Ctrl+A again').toBe(450);
  // (the card's own button must be in view for a real click: the panel is brought to it by hand)
  await scrollTo(page, 300);
  await page.waitForTimeout(150);
  const letGo = await centreOf(arrange(cam).getByRole('button', { name: 'Auswahl aufheben' }));
  await page.mouse.click(letGo.x, letGo.y);
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected');
  await page.waitForTimeout(300);
  expect(await scrollTop(page), 'letting go').toBe(300);
});

test('"Alles auswählen" and "Auswahl umkehren" stay under the finger – a second tap at the same place presses the same button', async ({
  page,
}) => {
  const cam = await drawing(page);
  // A text selected: its block of fields is what goes when everything is selected
  await cam.getByTestId('cam-add').getByRole('button', { name: 'Text', exact: true }).click();
  await expect(arrange(cam).getByTestId('cam-text-block')).toBeVisible();
  const all = arrange(cam).getByRole('button', { name: 'Alles auswählen', exact: true });
  await all.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const at = await centreOf(all);
  const top = await scrollTop(page);
  expect(top, 'the panel is scrolled, so that it can follow').toBeGreaterThan(300);

  await page.mouse.click(at.x, at.y);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('5 Teile');
  await expect(arrange(cam).getByTestId('cam-text-block')).toHaveCount(0);
  await page.waitForTimeout(250);
  // the block above is gone: without a hold the button would have moved up by its height
  expect(await buttonAt(page, at), 'the button under the finger after the tap').toBe(
    'Alles auswählen',
  );
  expect(Math.abs((await centreOf(all)).y - at.y)).toBeLessThan(0.5);

  // the second tap at the same place presses the same button again
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(250);
  expect(await buttonAt(page, at)).toBe('Alles auswählen');
});

test('"Auswahl umkehren" with one circle selected: the fields above it grow, the button stays – a second tap inverts back', async ({
  page,
}) => {
  const cam = await drawing(page);
  await deselect(page, cam);
  // the circle (C) on the table: its card has one row of fields, the three plates after the inversion have more
  await tapTable(page, C);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Kreis');
  await expect.poll(async () => cardInView(await metrics(page))).toBe(true);
  const invert = arrange(cam).getByRole('button', { name: 'Auswahl umkehren', exact: true });
  await invert.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const at = await centreOf(invert);

  await page.mouse.click(at.x, at.y);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('3 Teile');
  await page.waitForTimeout(250);
  expect(await buttonAt(page, at), 'the button under the finger after the tap').toBe(
    'Auswahl umkehren',
  );
  expect(Math.abs((await centreOf(invert)).y - at.y)).toBeLessThan(0.5);
  // and back: three plates inverted is the circle again
  await page.mouse.click(at.x, at.y);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Kreis');
  await page.waitForTimeout(250);
  expect(await buttonAt(page, at)).toBe('Auswahl umkehren');
});

test('the three modes are chips of a full target whose words are shown whole', async ({ page }) => {
  await drawing(page);
  const chips = page.locator('.cam-chip');
  await expect(chips).toHaveCount(3);
  for (const width of [page.viewportSize()!.width, 1024]) {
    await page.setViewportSize({ width, height: page.viewportSize()!.height });
    for (const chip of await chips.all()) {
      await chip.scrollIntoViewIfNeeded();
      const word = chip.locator('.cam-chip-word');
      const m = await word.evaluate((el) => ({ shown: el.clientWidth, needed: el.scrollWidth }));
      const text = await word.textContent();
      expect(m.needed, `"${text}" at ${width} px is cut short`).toBeLessThanOrEqual(m.shown);
      expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    }
  }
});

/**
 * The pinned head is tall (the bar of the selection lives in it – 150 px at tablet size): everything that is brought into view
 * must stop below it – the quick search, the focus and the number pad's own scroll, the fields of a new text. With the head
 * inflated to 200 px (more than the real one, so that the measure does not depend on it) a rule that assumes the 52 px of the
 * head before the bar lands under it: measured here against exactly such a rule, which is put back for the
 * "before" and taken away again.
 */
const OLD_RULES =
  '.workspace :is([data-find], [data-reveal], input, textarea, select) { scroll-margin-top: 0 !important; } .workspace [data-find] { scroll-margin-top: 4.25rem !important; }';

async function inflateHead(page: Page) {
  await page.addStyleTag({ content: '.workspace-head { min-height: 200px; }' });
  await expect
    .poll(() => body(page).evaluate((el) => el.style.getPropertyValue('--cam-pinned')))
    .toBe('200px');
}

/** The scroll of the panel has come to rest */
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
}

test('the pinned head never covers what the quick search, the focus or the number pad bring into view', async ({
  page,
}) => {
  const cam = await drawing(page);
  await inflateHead(page);
  const how = page.locator('[data-find~="cam-how"]');
  const search = async () => {
    await scrollTo(page, 3000);
    await page.waitForTimeout(150);
    await page.keyboard.press('Control+k');
    await page.getByTestId('find-input').fill('Wie wird gefräst');
    await expect(page.getByTestId('find-list').getByRole('option').first()).toContainText(
      'Wie wird gefräst',
    );
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('find')).toBeHidden();
    await expect(how).toHaveClass(/found/);
    await settled(page);
  };
  const covered = async () => {
    const head = (await metrics(page)).head;
    return (await how.boundingBox())!.y < head.bottom - 0.5;
  };

  // before: the rules of the 52 px head – the card lands under the 200 px one
  const old = await page.addStyleTag({ content: OLD_RULES });
  await search();
  expect(
    await covered(),
    'with the fixed 4.25 rem the card of the search lies under the head',
  ).toBe(true);
  await old.evaluate((el) => (el as HTMLElement).remove());
  // now: it stops below it
  await search();
  expect(await covered(), 'the card of the search lies under the head').toBe(false);
  const head = (await metrics(page)).head;
  expect((await how.boundingBox())!.y - head.bottom).toBeLessThan(40);

  // the focus and the number pad's `scrollIntoView({ block: 'nearest' })` on a field above the view
  const width = arrange(cam).getByLabel('Breite (mm)', { exact: true });
  const lands = async () => {
    await scrollTo(page, 3000);
    await page.waitForTimeout(150);
    await width.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    await page.waitForTimeout(100);
    return (await width.boundingBox())!.y - (await metrics(page)).head.bottom;
  };
  const stale = await page.addStyleTag({ content: OLD_RULES });
  expect(await lands(), 'without the padding the field lies under the head').toBeLessThan(0);
  await stale.evaluate((el) => (el as HTMLElement).remove());
  expect(await lands(), 'the field lies below the head').toBeGreaterThanOrEqual(-0.5);
  await scrollTo(page, 3000);
  await page.waitForTimeout(150);
  await width.focus();
  await page.waitForTimeout(100);
  expect(
    (await width.boundingBox())!.y,
    'the focus brings it below the head',
  ).toBeGreaterThanOrEqual((await metrics(page)).head.bottom - 0.5);
});

/* ---------- the machine's screen: 800 × 600, the panel is a sheet along the bottom ---------- */

async function sheetDrawing(page: Page) {
  await page.setViewportSize({ width: 800, height: 600 });
  return drawing(page, true);
}
const sheet = (page: Page) => page.locator('[data-slot="sheet"]');
const level = (page: Page) => sheet(page).getAttribute('data-level');
/** What the panel says is pinned at its top, how the head lies (`sticky` or `static`) and how tall it is */
const pinnedToken = (page: Page) =>
  body(page).evaluate((el) => el.style.getPropertyValue('--cam-pinned'));
const headPosition = (page: Page) =>
  page.locator('.workspace-head').evaluate((el) => getComputedStyle(el).position);
const headHeight = (page: Page) =>
  page.locator('.workspace-head').evaluate((el) => el.getBoundingClientRect().height);

test("on the machine screen: a tap on the table at the sheet's half rest shows the card's name – the sheet stays as it is", async ({
  page,
}) => {
  const cam = await sheetDrawing(page);
  // (the drawing was made at the sheet's first rest, half; the part just drawn is selected)
  await expect.poll(() => level(page)).toBe('half');
  await deselect(page, cam);
  await scrollTo(page, 3000);
  await page.waitForTimeout(150);
  await tapTable(page, A);
  await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
  // about 70 px lie under the head at half: the name does, the row of fields below it cannot – and it is no reason to
  // keep scrolling: one scroll, the name a little under the head
  await expect
    .poll(async () => {
      const now = await metrics(page);
      return inView(now, now.title);
    })
    .toBe(true);
  const m = await metrics(page);
  expect(Math.abs(m.title!.top - (m.head.bottom + 8))).toBeLessThan(2);
  expect(await level(page), 'the reveal never changes the sheet').toBe('half');
  // the head is one row of 60 px here and stays pinned at the half rest: it is what the panel counts as pinned
  expect(await headPosition(page)).toBe('sticky');
  expect(await pinnedToken(page)).toBe(`${await headHeight(page)}px`);
});

test('on the machine screen: the sheet at its largest covers the picture – no tap on the table is possible there', async ({
  page,
}) => {
  const cam = await sheetDrawing(page);
  await deselect(page, cam);
  const at = await tableSpot(page, A);
  expect(await onStage(page, at), 'at the half rest the table is under the finger').toBe(true);
  await page.locator('[data-slot="sheet-larger"]').click();
  await expect.poll(() => level(page)).toBe('full');
  expect(await onStage(page, at), 'at the full rest the sheet is').toBe(false);
});

test('on the machine screen: with the sheet at its peek a tap on the table moves no sheet', async ({
  page,
}) => {
  const cam = await sheetDrawing(page);
  await deselect(page, cam);
  // folded to its handle: "Kleiner" at half
  await page.locator('[data-slot="sheet-smaller"]').click();
  await expect.poll(() => level(page)).toBe('peek');
  await expect(body(page)).toBeHidden();
  await restingTable(page);
  await tapTable(page, A);
  await page.waitForTimeout(400);
  // the selection is made, the panel is folded: it stays folded – a reveal never changes the sheet's rest
  await expect(page.getByTestId('table-view')).toHaveAttribute('data-drawing-selected', /.+/);
  expect(await level(page)).toBe('peek');
  await expect(body(page)).toBeHidden();
});

/* ---------- a sheet narrower than 700 px: its two-line head scrolls away at the half rest, so it pins nothing there ---------- */

test.describe('a sheet narrower than 700 px (640 × 600)', () => {
  test.use({ viewport: { width: 640, height: 600 } });

  test('at the half rest the head scrolls away and pins nothing: a tap on the table leaves the card’s name in reach, a little under the top of the panel', async ({
    page,
  }) => {
    const cam = await drawing(page, true);
    await expect.poll(() => level(page)).toBe('half');
    // the premise: the head (two lines) is taller than the body of the sheet, and is not pinned – so the panel counts nothing
    expect(await headPosition(page)).toBe('static');
    expect(await headHeight(page)).toBeGreaterThan((await body(page).boundingBox())!.height);
    expect(await pinnedToken(page)).toBe('0px');
    await deselect(page, cam);
    await scrollTo(page, 3000);
    await page.waitForTimeout(150);
    await tapTable(page, A);
    await expect(arrange(cam).getByTestId('cam-selected')).toContainText('Rechteck 40 × 20');
    // (the head has scrolled away with the rest: `inView` against its bottom would say nothing – the name is measured
    // against the panel itself, and a touch at its middle must reach it)
    const name = arrange(cam).locator('[data-reveal="title"]');
    await expect
      .poll(async () => {
        const at = await inReach(page, name, body(page));
        return at.inside && at.reached;
      })
      .toBe(true);
    const m = await metrics(page);
    expect(Math.abs(m.title!.top - (m.room.top + 8))).toBeLessThan(2);
    expect(await level(page), 'the reveal never changes the sheet').toBe('half');
  });

  test('--cam-pinned follows what the head does: 0 at the half rest, its height at the largest, 0 again – and its height where the screen is taller', async ({
    page,
  }) => {
    await drawing(page, true);
    await expect.poll(() => level(page)).toBe('half');
    expect(await pinnedToken(page)).toBe('0px');
    // the largest rest: the head is pinned again, with its second line (nothing resizes it: the sheet's level tells)
    await page.locator('[data-slot="sheet-larger"]').click();
    await expect.poll(() => level(page)).toBe('full');
    expect(await headPosition(page)).toBe('sticky');
    const tall = await headHeight(page);
    expect(tall).toBeGreaterThan(100);
    await expect.poll(() => pinnedToken(page)).toBe(`${tall}px`);
    await page.locator('[data-slot="sheet-smaller"]').click();
    await expect.poll(() => level(page)).toBe('half');
    expect(await headPosition(page)).toBe('static');
    await expect.poll(() => pinnedToken(page)).toBe('0px');
    // a taller window: the media query that lets the head scroll away no longer applies at the half rest
    await page.setViewportSize({ width: 640, height: 900 });
    await expect.poll(() => headPosition(page)).toBe('sticky');
    await expect.poll(() => pinnedToken(page)).toBe(`${await headHeight(page)}px`);
    await page.setViewportSize({ width: 640, height: 600 });
    await expect.poll(() => headPosition(page)).toBe('static');
    await expect.poll(() => pinnedToken(page)).toBe('0px');
  });
});
