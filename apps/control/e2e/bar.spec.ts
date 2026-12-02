import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  closeDrawers,
  drawnProgram,
  drawShape,
  expectReadableHint,
  inReach,
  openApp,
  openParts,
  openProperties,
  partDepth,
  partKind,
  reasonHint,
  restingTable,
  selectAllParts,
  selectNoParts,
  selectPart,
  stripButton,
  tableSpot,
  TARGET_MIN,
  tool,
} from './helpers';

/**
 * The bar of the selection ("Auswahlleiste"): the kind of cut and how deep, of the part – or all the parts – that are selected,
 * in the top bar over the picture (Layout M: one row of 52 px, the bar's own controls 44 px). What is measured here, on the built
 * page, with real clicks at points worked out before the click:
 *   - it is as tall – its two controls and the top row around it are where they are, and the picture below does not move – in
 *     EVERY state and after every change of the selection from every origin (a tap on the table, a name, a tick, a tile, the
 *     properties window's "Alles auswählen") and of the kind: nothing under the finger moves;
 *   - it stays in reach whatever window is open and however far that window is scrolled (the bar is no part of any window);
 *   - what is typed in it is what the program is cut with – for one part and for several, one step of undo for a set;
 *   - the states that say "no": parts that are not cut, an engraving beside cuts;
 *   - the quick search lands on it.
 * Void with Layout M, and not ported: the one-row head at 800 × 600 and the two-line head at 640 × 600 (there is no machine screen
 * and no panel any more – decision 11), the pinned head and `--cam-pinned` counted in a panel, "the card comes into view below the
 * bar after a tap on the table" (the always-visible bar replaced it). The tiers of the row – what it drops when it is narrow – are
 * swept in `e2e/camchrome.spec.ts`.
 * Three parts, in work mm:  A: rectangle 0 0 40 20 · B: rectangle 100 40 130 70 · C: circle Ø 20 at 60 100 (an engraving is made
 * by changing the kind of one of them).
 */

const A = { x: 20, y: 10 };

/** Three parts drawn by hand; no window is left open (a window over the table takes the taps that land on it) */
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
const rows = (cam: Locator) => cam.getByTestId('cam-contours').getByRole('listitem');
/** The box that ticks the nth row (1-based) into the selection – the list is in the parts window */
const tick = (cam: Locator, n: number) =>
  cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl`, exact: true });

/** The boxes of the top row, the bar and its controls, and of the picture below – nothing of them may change with a state */
async function boxes(page: Page) {
  return page.evaluate(() => {
    const r = (e: Element | null) => {
      const b = e?.getBoundingClientRect();
      return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
    };
    const barEl = document.querySelector('[data-testid="cam-bar"]')!;
    return {
      top: r(document.querySelector('[data-testid="cam-top"]')),
      bar: r(barEl),
      kind: r(barEl.querySelector('select')),
      depth: r(barEl.querySelector('input')),
      reset: r(barEl.querySelector('[data-testid="cam-bar-reset"]')),
      picture: r(document.querySelector('[data-testid="stage-canvas"]')),
    };
  });
}

/** Where a box lies and how tall it is (its width is another matter) */
const place = (b: { x: number; y: number; h: number } | null) => b && { x: b.x, y: b.y, h: b.h };

/** A tap on a control, with the page given a moment to answer */
async function tap(page: Page, control: Locator) {
  await control.click();
  await page.waitForTimeout(200);
}

/** Every state the bar has, at this size: the same boxes, the controls at the same place where they are there */
async function constantInEveryState(page: Page, cam: Locator) {
  const total = '3';
  const seen: { what: string; at: Awaited<ReturnType<typeof boxes>> }[] = [];
  const look = async (what: string) => {
    await page.waitForTimeout(150);
    seen.push({ what, at: await boxes(page) });
  };
  // nothing selected, parts drawn
  await selectNoParts(page);
  await expect(bar(cam)).toHaveAttribute('data-state', 'none');
  await look('nothing selected');
  // one part, from each origin: a name, a tick, two ticked, everything, a tap on the table
  const list = await openParts(page);
  await tap(page, list.getByRole('listitem').nth(0).locator('.cam-name'));
  await expect(bar(cam)).toHaveAttribute('data-state', 'parts');
  await look('a name');
  await list.getByRole('listitem').nth(0).locator('.cam-name').click();
  await expect(bar(cam)).toHaveAttribute('data-state', 'none');
  await tap(page, tick(cam, 2));
  await expect(bar(cam)).toHaveAttribute('data-count', '1');
  await look('a tick');
  await tap(page, tick(cam, 3));
  await expect(bar(cam)).toHaveAttribute('data-count', '2');
  await look('two ticked');
  await selectAllParts(page);
  await expect(bar(cam)).toHaveAttribute('data-count', total);
  await look('everything');
  // …and from the table (a part by its line; the windows away: one over the table takes the tap)
  await selectNoParts(page);
  await closeDrawers(page);
  const spot = await tableSpot(page, { x: A.x, y: 0 });
  await page.mouse.click(spot.x, spot.y);
  await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
  await look('a tap on the table');
  // every kind of the one part selected: the bar does not move with the kind – the controls are where they were
  for (const label of ['Innen', 'Linie gravieren', 'Tasche', 'Bohren', 'Nicht fräsen', 'Außen']) {
    await (await partKind(cam, 1)).selectOption({ label });
    await look(`kind ${label}`);
  }
  // several with different kinds, an engraving beside cuts (read-only depth), the kind that none is
  await (await partKind(cam, 1)).selectOption({ label: 'Linie gravieren' });
  await selectAllParts(page);
  await expect(bar(cam)).toHaveAttribute('data-count', total);
  await look('several, an engraving beside cuts');
  // a tile adds a part: it is selected – the bar is the same
  await tool(page, 'Kreis').click();
  await expect(bar(cam)).toHaveAttribute('data-count', '1');
  await look('a tile');
  await closeDrawers(page);

  const first = seen[0]!;
  for (const s of seen) {
    // (the bar's WIDTH is the room the row leaves it: a sentence – nothing selected, nothing drawn – takes all of it, the controls
    // a fixed width; where it starts, where it lies and how tall it is never change)
    expect(place(s.at.bar), `the bar: ${s.what}`).toEqual(place(first.at.bar));
    expect(s.at.top, `the top row: ${s.what}`).toEqual(first.at.top);
    expect(s.at.picture, `the picture: ${s.what}`).toEqual(first.at.picture);
  }
  // the controls, where they are there, are at one place in every state that has them – the bar around them as wide
  const withControls = seen.filter((s) => s.at.kind !== null);
  expect(withControls.length).toBeGreaterThan(8);
  for (const s of withControls) {
    expect(s.at.bar, `the bar with controls: ${s.what}`).toEqual(withControls[0]!.at.bar);
    expect(s.at.kind, `the kind: ${s.what}`).toEqual(withControls[0]!.at.kind);
    expect(s.at.depth, `the depth: ${s.what}`).toEqual(withControls[0]!.at.depth);
    expect(s.at.reset, `the reset: ${s.what}`).toEqual(withControls[0]!.at.reset);
  }
  return first.at;
}

test('the bar is as tall, its controls are where they are and the picture does not move, in every state – from every origin', async ({
  page,
}) => {
  const cam = await drawing(page);
  const at = await constantInEveryState(page, cam);
  // one row of one target in a row of one target and its margin: 44 in 52 (the token of the chrome, not the app's 48)
  expect(at.bar!.h).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(at.bar!.h).toBeLessThan(TARGET_MIN + 2);
  expect(at.top!.h).toBeGreaterThan(at.bar!.h);
  expect(at.top!.h).toBeLessThan(at.bar!.h + 12);
});

test('the bar is as tall in the empty drawing and with nothing selected as with a part – and the picture does not move', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  await expect(bar(cam)).toHaveAttribute('data-state', 'empty');
  await expect(bar(cam)).toContainText('Noch nichts gezeichnet');
  const empty = await boxes(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await closeDrawers(page);
  await expect(bar(cam)).toHaveAttribute('data-state', 'parts');
  const part = await boxes(page);
  expect(place(part.bar)).toEqual(place(empty.bar));
  expect(part.top).toEqual(empty.top);
  expect(part.picture).toEqual(empty.picture);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(bar(cam)).toHaveAttribute('data-state', 'none');
  await expect(bar(cam)).toContainText('Nichts ausgewählt');
  // what the drawing cuts with, while nothing is selected
  await expect(bar(cam)).toContainText(
    'Standard der Zeichnung: Frästiefe 6 mm · Gravurtiefe 1 mm · T1 Schaftfräser',
  );
  const none = await boxes(page);
  expect(place(none.bar)).toEqual(place(empty.bar));
  expect(none.top).toEqual(empty.top);
  expect(none.picture).toEqual(empty.picture);
});

test('the bar stays in reach with any window open, however far its body is scrolled – it is no part of a window', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectAllParts(page);
  await expect(bar(cam)).toHaveAttribute('data-count', '3');
  const top = camDom(page).root.getByTestId('cam-top');
  // (the reset is closed while no part has a number of its own: a closed button takes no touch itself – its reason is shown by the
  // layer – so it is looked at after a depth is typed)
  await cam.locator('.cam-bar input').fill('4');
  for (const which of ['props', 'parts', 'problems'] as const) {
    if (which === 'props') await openProperties(page, 'part');
    else if (which === 'parts') await openParts(page);
    else await stripButton(page, 'Probleme').click();
    const win = page.getByTestId(`cam-${which === 'parts' ? 'parts-drawer' : `${which}-window`}`);
    await expect(win).toBeVisible();
    const scroller = win.locator('.panel-body');
    await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
    const wbox = (await win.boundingBox())!;
    const tbox = (await top.boundingBox())!;
    // the window lies below the row of the bar, never over it
    expect(wbox.y, `the ${which} window starts below the top row`).toBeGreaterThanOrEqual(
      tbox.y + tbox.height - 0.5,
    );
    for (const control of [
      cam.locator('.cam-bar select'),
      cam.locator('.cam-bar input'),
      cam.getByTestId('cam-bar-reset'),
    ]) {
      const at = await inReach(page, control, top);
      expect(at.inside, `${which}: inside the top row`).toBe(true);
      expect(at.reached, `${which}: a touch at its middle reaches it`).toBe(true);
      expect(at.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    }
  }
});

test('the depth typed in the bar is what the program is cut with – for one part, and for several at once', async ({
  page,
}) => {
  const cam = await drawing(page);
  // one part: the 40 × 20 plate, 4 mm deep, the circle (a hole) and the second plate keep the drawing's 6
  await (await partDepth(cam, 1)).fill('4');
  const one = await drawnProgram(page);
  expect(deepest(one)).toBe(-6);
  expect(one).toContain('Z-4');
  await openParts(page);
  await expect(rows(cam).nth(0)).toContainText('Außen · 4 mm tief');
  // two parts – a cut and a drilled hole: one number for both, and the word says both
  await (await partKind(cam, 3)).selectOption({ label: 'Bohren' });
  await selectPart(cam, 2);
  await tick(cam, 3).click();
  await expect(bar(cam)).toHaveAttribute('data-numbers', '2,3');
  const field = cam.locator('.cam-bar input');
  await expect(field).toHaveAttribute('aria-label', 'Fräs-/Bohrtiefe der Auswahl (mm)');
  await expect(field).toHaveValue('');
  await expect(field).toHaveAttribute('placeholder', '6');
  await field.fill('3');
  await openParts(page);
  await expect(rows(cam).nth(0)).toContainText('Außen · 4 mm tief');
  await expect(rows(cam).nth(1)).toContainText('Außen · 3 mm tief');
  await expect(rows(cam).nth(2)).toContainText('Bohren · 3 mm tief');
  expect(deepest(await drawnProgram(page))).toBe(-4);
  // all three: different numbers – "verschieden"; one typed is for all of them
  await selectAllParts(page);
  await expect(field).toHaveAttribute('placeholder', 'verschieden');
  await expect(cam.getByTestId('cam-bar-source')).toHaveText('Die Teile haben verschiedene Werte.');
  await field.fill('2');
  await openParts(page);
  for (const n of [0, 1, 2]) await expect(rows(cam).nth(n)).toContainText('2 mm tief');
  // …in ONE step of undo
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(rows(cam).nth(0)).toContainText('Außen · 4 mm tief');
  await expect(rows(cam).nth(1)).toContainText('Außen · 3 mm tief');
  await expect(rows(cam).nth(2)).toContainText('Bohren · 3 mm tief');
  // the reset takes the own numbers of all of them away
  await cam.getByTestId('cam-bar-reset').click();
  for (const n of [0, 1, 2]) await expect(rows(cam).nth(n)).toContainText('6 mm tief');
  await expect(cam.getByTestId('cam-bar-reset')).toBeDisabled();
});

test('the kind chosen in the bar is the kind of every selected part – in one step of undo', async ({
  page,
}) => {
  const cam = await drawing(page);
  // (what the circle is cut as depends on where the tile put it – a hole inside a plate, an outline beside one: not this test's
  // matter, so the kinds are read before and compared after the undo)
  await openParts(page);
  const summaries = () => rows(cam).locator('.cam-summary').allTextContents();
  const before = await summaries();
  expect(before).toHaveLength(3);
  await selectAllParts(page);
  const kind = cam.locator('.cam-bar select');
  await expect(kind).toHaveAttribute('aria-label', 'Bearbeitung der Auswahl');
  await expect(kind).toHaveValue('mixed');
  await kind.selectOption({ label: 'Tasche' });
  await openParts(page);
  for (const n of [0, 1, 2]) await expect(rows(cam).nth(n)).toContainText('Tasche · 6 mm tief');
  await expect(kind).toHaveValue('pocket');
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect.poll(summaries).toEqual(before);
});

test('a part that is not cut has no depth: the field is closed, with the reason on a tap – and an engraving beside cuts has a read-only depth', async ({
  page,
}) => {
  const cam = await drawing(page);
  await (await partKind(cam, 1)).selectOption({ label: 'Nicht fräsen' });
  const field = await partDepth(cam, 1);
  await expect(field).toBeDisabled();
  await expect(field).toHaveAttribute('aria-label', 'Tiefe Kontur 1 (mm)');
  await expect(cam.getByTestId('cam-bar-source')).toHaveText(
    'Nicht fräsen – dieses Teil hat keine Tiefe.',
  );
  await expect(cam.getByTestId('cam-bar-reset')).toBeDisabled();
  // …the reason is not in the page before a tap (the hint of the app's ReasonLayer exists only while it is shown – the sr-only
  // words of the old bubble were there all the time, so `toBeVisible()` on them proved nothing)
  await page.mouse.move(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  // a tap on the closed field says why: the hint is there with the reason, whole, inside the window, covering no PAUSE
  await field.click({ force: true });
  await expectReadableHint(page, 'Nicht fräsen – dieses Teil hat keine Tiefe.');
  // …and the short word beside the field says it without a tap (the tag is the one slot in every state)
  await expect(cam.locator('.cam-bar-tag')).toBeVisible();
  await expect(cam.locator('.cam-bar-tag')).toHaveText('nicht gefräst');
  // an engraving beside cuts: "verschieden", read-only – and still the reset
  await (await partKind(cam, 1)).selectOption({ label: 'Außen' });
  await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
  await (await partDepth(cam, 3)).fill('0,4');
  await selectAllParts(page);
  await expect(cam.locator('.cam-bar input')).toBeDisabled();
  await expect(cam.locator('.cam-bar input')).toHaveAttribute('placeholder', 'verschieden');
  await expect(cam.locator('.cam-bar-dcap')).toHaveText('Fräs-/Gravurtiefe (mm)');
  await expect(cam.getByTestId('cam-bar-source')).toContainText('eigene Standardtiefe');
  await expect(cam.locator('.cam-bar-tag')).toHaveText('nur lesbar');
  // the long reason of this state, tapped: the whole sentence, wrapped, inside the window
  await cam.locator('.cam-bar input').click({ force: true });
  await expectReadableHint(
    page,
    /Gravur und Fräsen haben je eine eigene Standardtiefe.*einzeln auswählen\./,
  );
  await expect(cam.getByTestId('cam-bar-reset')).toBeEnabled();
  await cam.getByTestId('cam-bar-reset').click();
  await openParts(page);
  await expect(rows(cam).nth(2)).toContainText('Linie gravieren · 1 mm tief');
});

test('an imported file with an open line beside closed contours: the bar and the hint line say the way out – "Gruppierung aufheben" – and it works', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  await page.getByTestId('cam-file').setInputFiles({
    name: 'halter.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      `<?xml version="1.0"?>
       <svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="60mm" viewBox="0 0 240 120">
         <path d="M0 0 H240 V120 H0 Z"/>
         <circle cx="40" cy="60" r="8"/>
         <path d="M20 100 C60 80 100 120 140 100"/>
       </svg>`,
    ),
  });
  await expect(cam).toContainText('Zeichnung: halter');
  const dom = camDom(page);
  // the whole import is one group; an engraving beside cuts: the depth cannot be typed – the tag names the way out in words
  await expect(dom.bar).toHaveAttribute('data-state', 'parts');
  const depthBox = dom.bar.locator('[data-testid="cam-bar-depth"]');
  await expect(depthBox).toHaveAttribute('data-mode', 'mixed');
  const tag = dom.bar.locator('.cam-bar-tag');
  await expect(tag).toHaveText('Gruppe aufheben');
  expect(
    await tag.evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5),
    'the tag is whole',
  ).toBe(true);
  // the closed field says it on a tap, with the window, the tab and the button
  await page.mouse.move(2, 2);
  await depthBox.locator('[data-reason]').click({ force: true });
  await expectReadableHint(page, /Gruppierung aufheben.*Eigenschaften.*Teil/);
  await page.mouse.click(2, 2);
  // the hint line says it too, once the notes of the file have faded (it never waits for a window to be opened)
  await expect(dom.hint).toHaveAttribute('data-kind', 'attention', { timeout: 14_000 });
  await expect(dom.hint).toContainText('Gruppierung aufheben');
  // the way out works – the properties window's button – and takes the sentence away
  await openProperties(page, 'part');
  await page.getByRole('button', { name: 'Gruppierung aufheben' }).click();
  await closeDrawers(page);
  await expect(dom.hint).not.toHaveAttribute('data-kind', 'attention');
  await expect(dom.bar.locator('.cam-bar-tag')).toHaveText('nur lesbar');
  // one contour alone is editable again
  await selectPart(cam, 1);
  await expect(dom.bar.locator('[data-testid="cam-bar-depth"]')).toHaveAttribute(
    'data-mode',
    'edit',
  );
});

test('a closed button says why on a tap, wherever it stands: the reset of the bar, undo with nothing drawn', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  // nothing drawn: "Rückgängig" is closed with a reason of its own (the CAM has no card for the general one) and is no wrapped button – the browser's hit test skips a
  // disabled button (`pointer-events: none`), so the layer has to find it by its box
  const undo = cam.getByRole('button', { name: 'Rückgängig' });
  await expect(undo).toBeDisabled();
  await page.mouse.move(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  await undo.click({ force: true });
  await expectReadableHint(page, 'Es gibt noch nichts rückgängig zu machen.');
  // a part with no depth of its own: the reset is closed and says where the number comes from
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await closeDrawers(page);
  const reset = cam.getByTestId('cam-bar-reset');
  await expect(reset).toBeDisabled();
  await page.mouse.move(2, 2);
  await reset.click({ force: true });
  await expectReadableHint(page, 'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.');
  // a tap elsewhere takes the hint away
  await page.mouse.click(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  // an enabled control is never read as a closed one: the reset, once the part has a depth of its own, acts
  await (await partDepth(cam, 1)).fill('3');
  await expect(reset).toBeEnabled();
  await reset.click();
  await expect(reasonHint(page)).toHaveCount(0);
  await expect(reset).toBeDisabled();
});

test('the bar names the depth by the kind of cut and says where its number comes from, in words', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectPart(cam, 1);
  const caption = cam.locator('.cam-bar-dcap');
  const source = cam.getByTestId('cam-bar-source');
  await expect(caption).toHaveText('Frästiefe (mm)');
  await expect(source).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(cam.locator('.cam-bar-tag')).toHaveText('Standard');
  await expect(cam.locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 1');
  await (await partKind(cam, 3)).selectOption({ label: 'Bohren' });
  await expect(caption).toHaveText('Bohrtiefe (mm)');
  await expect(cam.locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 3');
  await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
  await expect(caption).toHaveText('Gravurtiefe (mm)');
  await expect(source).toHaveText('Wie die Zeichnung: 1 mm');
  await (await partDepth(cam, 3)).fill('0,5');
  await expect(source).toHaveText('Eigener Wert · die Zeichnung hat 1 mm');
  await expect(cam.locator('.cam-bar-tag')).toHaveText('eigener Wert');
  // the number pad's title is the name of the field
  await expect(await partDepth(cam, 3)).toHaveAttribute('aria-label', 'Gravurtiefe Kontur 3 (mm)');
});

test('the quick search lands on the depth and the kind in the bar while a part is selected – and on the drawing’s own depth while nothing is', async ({
  page,
}) => {
  const cam = await drawing(page);
  const search = async (query: string) => {
    await page.getByTestId('find-button').click();
    await page.getByTestId('find-input').fill(query);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('find-list')).toBeHidden();
  };
  // nothing selected: the bar has no field – the search goes on to the depth every part is cut to that has none of its own,
  // which lies on the properties window's tab "Zeichnung": the window opens and shows it
  await selectNoParts(page);
  await closeDrawers(page);
  await search('Frästiefe');
  const own = page.locator('[data-find~="cam-default-depth"]');
  await expect(own).toHaveClass(/found/);
  await expect(own).toBeInViewport();
  await expect(camDom(page).propsDrawer).toBeVisible();
  // a part is selected: the field of the bar – it lies in the top row, no window has to open for it
  await closeDrawers(page);
  await selectPart(cam, 2);
  await closeDrawers(page);
  await search('Frästiefe');
  const field = cam.locator('.cam-bar-field');
  await expect(field).toHaveClass(/found/);
  await expect(field).toBeInViewport();
  await expect(camDom(page).propsDrawer).toBeHidden();
  await search('Art des Schnitts');
  await expect(cam.locator('.cam-bar-kind')).toHaveClass(/found/);
});

/** The deepest Z of a program, mm (negative) */
const deepest = (text: string) =>
  Math.min(...[...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!)));
