import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  drawShape,
  expectReadableHint,
  inReach,
  openApp,
  partDepth,
  partKind,
  reasonHint,
  restingTable,
  selectPart,
  tableSpot,
} from './helpers';

/**
 * The bar of the selection ("Auswahlleiste"): the kind of cut and how deep, of the part – or all the parts – that are selected,
 * pinned at the top of the drawing's panel. What is measured here, on the built page with the browser's scroll anchoring OFF
 * (Safari has none), with real clicks at points worked out before the click:
 *   - it is as tall – and its two controls are where they are – in EVERY state and after every change of the selection from
 *     every origin (a tap on the table, a name, a tick, a tile, Ctrl+A) and of the kind: nothing under the finger moves;
 *   - it stays in reach however far the panel is scrolled (the sticky head holds with the container query on the workspace);
 *   - what is typed in it is what the program is cut with – for one part and for several, one step of undo for a set;
 *   - the states that say "no": parts that are not cut, an engraving beside cuts.
 * Three parts, in work mm:  A: rectangle 0 0 40 20 · B: rectangle 100 40 130 70 · C: circle Ø 20 at 60 100 (an engraving is made
 * by changing the kind of one of them).
 */

const A = { x: 20, y: 10 };
const B = { x: 115, y: 55 };

async function drawing(page: Page, sheetFull = false) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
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
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  if (sheetFull) {
    await page.locator('[data-slot="sheet-smaller"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
  }
  await restingTable(page);
  return cam;
}

const bar = (cam: Locator) => cam.getByTestId('cam-bar');
const body = (page: Page) => page.locator('.panel-body');

/** The boxes of the bar and of its two controls – nothing else may change with a state */
async function boxes(cam: Locator) {
  return bar(cam).evaluate((el) => {
    const r = (e: Element | null) => {
      const b = e?.getBoundingClientRect();
      return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
    };
    return {
      bar: r(el),
      kind: r(el.querySelector('select')),
      depth: r(el.querySelector('input')),
      reset: r(el.querySelector('[data-testid="cam-bar-reset"]')),
    };
  });
}

/** A tap on a control (the page brings it clear of the pinned head first) */
async function tap(page: Page, control: Locator) {
  await control.click();
  await page.waitForTimeout(200);
}

/** Everything selected / nothing selected, by the buttons of the card (a key acts only while nothing is typed into) */
const selectAll = (cam: Locator) => cam.getByRole('button', { name: 'Alles auswählen' }).click();
const selectNone = (cam: Locator) =>
  cam.getByTestId('cam-arrange').getByRole('button', { name: 'Auswahl aufheben' }).click();
/** The box that ticks the nth row (1-based) into the selection */
const tick = (cam: Locator, n: number) =>
  cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl`, exact: true });

/** The program of the drawing as the workspace saves it */
async function drawnProgram(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByTestId('cam-card').getByRole('button', { name: 'Als .nc speichern' }).click();
  return readFileSync(await (await download).path(), 'utf8');
}
/** The deepest Z of a program, mm (negative) */
const deepest = (text: string) =>
  Math.min(...[...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]!)));

/** Every state the bar has, at this size: the same box, the controls at the same place where they are there */
async function constantInEveryState(page: Page, cam: Locator, onTable = true) {
  const list = cam.getByTestId('cam-contours');
  const total = String(await list.getByRole('listitem').count());
  const seen: { what: string; at: Awaited<ReturnType<typeof boxes>> }[] = [];
  const look = async (what: string) => {
    await page.waitForTimeout(150);
    seen.push({ what, at: await boxes(cam) });
  };
  // nothing selected, parts drawn
  await selectNone(cam);
  await expect(bar(cam)).toHaveAttribute('data-state', 'none');
  await look('nothing selected');
  // one part, from each origin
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
  await selectAll(cam);
  await expect(bar(cam)).toHaveAttribute('data-count', total);
  await look('everything');
  // …and from the table (a part by its line, with the panel where it is)
  await selectNone(cam);
  if (onTable) {
    const spot = await tableSpot(page, { x: A.x, y: 0 });
    await page.mouse.click(spot.x, spot.y);
  } else {
    // (the sheet at its largest lies over the picture: there is no table to tap)
    await tap(page, list.getByRole('listitem').nth(0).locator('.cam-name'));
  }
  await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
  await look(onTable ? 'a tap on the table' : 'a name');
  // every kind of the one part selected: the bar does not move with the kind – the controls are where they were
  for (const label of ['Innen', 'Linie gravieren', 'Tasche', 'Bohren', 'Nicht fräsen', 'Außen']) {
    await (await partKind(cam, 1)).selectOption({ label });
    await look(`kind ${label}`);
  }
  // several with different kinds, an engraving beside cuts (read-only depth), the kind that none is
  await (await partKind(cam, 1)).selectOption({ label: 'Linie gravieren' });
  await selectAll(cam);
  await expect(bar(cam)).toHaveAttribute('data-count', total);
  await look('several, an engraving beside cuts');
  // a tile adds a part: it is selected – the bar is the same
  await cam.getByTestId('cam-add').getByRole('button', { name: 'Kreis', exact: true }).click();
  await expect(bar(cam)).toHaveAttribute('data-count', '1');
  await look('a tile');
  const first = seen[0]!;
  for (const s of seen) {
    expect(s.at.bar, `the bar: ${s.what}`).toEqual(first.at.bar);
  }
  // the controls, where they are there, are at one place in every state that has them
  const withControls = seen.filter((s) => s.at.kind !== null);
  expect(withControls.length).toBeGreaterThan(8);
  for (const s of withControls) {
    expect(s.at.kind, `the kind: ${s.what}`).toEqual(withControls[0]!.at.kind);
    expect(s.at.depth, `the depth: ${s.what}`).toEqual(withControls[0]!.at.depth);
    expect(s.at.reset, `the reset: ${s.what}`).toEqual(withControls[0]!.at.reset);
  }
  return first.at.bar!;
}

test('the bar is as tall, and its controls are where they are, in every state – from every origin', async ({
  page,
}) => {
  const cam = await drawing(page);
  const at = await constantInEveryState(page, cam);
  // the head holds it and `--cam-pinned` counts it: head and bar are what is pinned
  const pinned = await body(page).evaluate((el) =>
    parseFloat(el.style.getPropertyValue('--cam-pinned')),
  );
  const head = (await cam.locator('.workspace-head').boundingBox())!;
  expect(Math.abs(pinned - head.height)).toBeLessThan(1);
  expect(head.height).toBeGreaterThan(at.h);
});

test('the bar is as tall in the empty drawing and with nothing selected as with a part', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
  const cam = page.getByTestId('cam-card');
  await expect(bar(cam)).toHaveAttribute('data-state', 'empty');
  await expect(bar(cam)).toContainText('Noch nichts gezeichnet');
  const empty = (await boxes(cam)).bar!;
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await expect(bar(cam)).toHaveAttribute('data-state', 'parts');
  expect((await boxes(cam)).bar).toEqual(empty);
  await selectNone(cam);
  await expect(bar(cam)).toHaveAttribute('data-state', 'none');
  await expect(bar(cam)).toContainText('Nichts ausgewählt');
  // what the drawing cuts with, while nothing is selected
  await expect(bar(cam)).toContainText(
    'Standard der Zeichnung: Frästiefe 6 mm · Gravurtiefe 1 mm · T1 Schaftfräser',
  );
  expect((await boxes(cam)).bar).toEqual(empty);
});

test('the bar stays in reach however far the panel is scrolled – the sticky head holds', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectAll(cam);
  await expect(bar(cam)).toHaveAttribute('data-count', '3');
  const panel = body(page);
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  expect(await panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  for (const control of [cam.locator('.cam-bar select'), cam.locator('.cam-bar input')]) {
    const reach = await inReach(page, control, panel);
    expect(reach.inside, 'inside the panel').toBe(true);
    expect(reach.reached, 'a touch at its middle reaches it').toBe(true);
    expect(reach.box.height).toBeGreaterThanOrEqual(47.5);
  }
  // (the reset is closed while no part has a number of its own – a closed button takes no touch itself, its reason is shown
  // by the layer; with a number it is a button like the others)
  await cam.locator('.cam-bar input').fill('4');
  const reset = await inReach(page, cam.getByTestId('cam-bar-reset'), panel);
  expect(reset.inside).toBe(true);
  expect(reset.reached).toBe(true);
  expect(reset.box.height).toBeGreaterThanOrEqual(47.5);
  // a tap on the depth field does not scroll the panel (the field lies in the pinned head: no margin of the head's own height)
  const was = await panel.evaluate((el) => el.scrollTop);
  await tap(page, cam.locator('.cam-bar input'));
  await page.keyboard.type('4');
  expect(await panel.evaluate((el) => el.scrollTop)).toBe(was);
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
  await expect(cam.getByTestId('cam-contours').getByRole('listitem').nth(0)).toContainText(
    'Außen · 4 mm tief',
  );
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
  const rows = cam.getByTestId('cam-contours').getByRole('listitem');
  await expect(rows.nth(0)).toContainText('Außen · 4 mm tief');
  await expect(rows.nth(1)).toContainText('Außen · 3 mm tief');
  await expect(rows.nth(2)).toContainText('Bohren · 3 mm tief');
  expect(deepest(await drawnProgram(page))).toBe(-4);
  // all three: different numbers – "verschieden"; one typed is for all of them
  await selectAll(cam);
  await expect(field).toHaveAttribute('placeholder', 'verschieden');
  await expect(cam.getByTestId('cam-bar-source')).toHaveText('Die Teile haben verschiedene Werte.');
  await field.fill('2');
  for (const n of [0, 1, 2]) await expect(rows.nth(n)).toContainText('2 mm tief');
  // …in ONE step of undo
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(rows.nth(0)).toContainText('Außen · 4 mm tief');
  await expect(rows.nth(1)).toContainText('Außen · 3 mm tief');
  await expect(rows.nth(2)).toContainText('Bohren · 3 mm tief');
  // the reset takes the own numbers of all of them away
  await cam.getByTestId('cam-bar-reset').click();
  for (const n of [0, 1, 2]) await expect(rows.nth(n)).toContainText('6 mm tief');
  await expect(cam.getByTestId('cam-bar-reset')).toBeDisabled();
});

test('the kind chosen in the bar is the kind of every selected part – in one step of undo', async ({
  page,
}) => {
  const cam = await drawing(page);
  const rows = cam.getByTestId('cam-contours').getByRole('listitem');
  await selectAll(cam);
  const kind = cam.locator('.cam-bar select');
  await expect(kind).toHaveAttribute('aria-label', 'Bearbeitung der Auswahl');
  await expect(kind).toHaveValue('mixed');
  await kind.selectOption({ label: 'Tasche' });
  for (const n of [0, 1, 2]) await expect(rows.nth(n)).toContainText('Tasche · 6 mm tief');
  await expect(kind).toHaveValue('pocket');
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(rows.nth(0)).toContainText('Außen');
  await expect(rows.nth(2)).toContainText('Bohren');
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
  // …and the word beside the field says it without a tap (the tag is the one slot in every state; in the side column it is the sentence)
  await expect(cam.getByTestId('cam-bar-source')).toBeVisible();
  // an engraving beside cuts: "verschieden", read-only – and still the reset
  await (await partKind(cam, 1)).selectOption({ label: 'Außen' });
  await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
  await (await partDepth(cam, 3)).fill('0,4');
  await selectAll(cam);
  await expect(cam.locator('.cam-bar input')).toBeDisabled();
  await expect(cam.locator('.cam-bar input')).toHaveAttribute('placeholder', 'verschieden');
  await expect(cam.locator('.cam-bar-dcap')).toHaveText('Fräs-/Gravurtiefe (mm)');
  await expect(cam.getByTestId('cam-bar-source')).toContainText('eigene Standardtiefe');
  // the long reason of this state, tapped: the whole sentence, wrapped, inside the window
  await cam.locator('.cam-bar input').click({ force: true });
  await expectReadableHint(
    page,
    /Gravur und Fräsen haben je eine eigene Standardtiefe.*einzeln auswählen\./,
  );
  await expect(cam.getByTestId('cam-bar-reset')).toBeEnabled();
  await cam.getByTestId('cam-bar-reset').click();
  await expect(cam.getByTestId('cam-contours').getByRole('listitem').nth(2)).toContainText(
    'Linie gravieren · 1 mm tief',
  );
});

test('a closed button says why on a tap, wherever it stands: the reset of the bar, undo with nothing drawn', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = page.getByTestId('cam-card');
  // nothing drawn: "Rückgängig" is closed with the general reason and is no wrapped button – the browser's hit test skips a
  // disabled button (`pointer-events: none`), so the layer has to find it by its box
  const undo = cam.getByRole('button', { name: 'Rückgängig' });
  await expect(undo).toBeDisabled();
  await page.mouse.move(2, 2);
  await expect(reasonHint(page)).toHaveCount(0);
  await undo.click({ force: true });
  await expectReadableHint(
    page,
    'Dafür fehlt noch eine Voraussetzung – sie steht in dieser Karte.',
  );
  // a part with no depth of its own: the reset is closed and says where the number comes from
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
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
  await expect(cam.locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 1');
  await (await partKind(cam, 3)).selectOption({ label: 'Bohren' });
  await expect(caption).toHaveText('Bohrtiefe (mm)');
  await expect(cam.locator('.cam-bar-who')).toHaveText('Bearbeitung · Teil 3');
  await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
  await expect(caption).toHaveText('Gravurtiefe (mm)');
  await expect(source).toHaveText('Wie die Zeichnung: 1 mm');
  await (await partDepth(cam, 3)).fill('0,5');
  await expect(source).toHaveText('Eigener Wert · die Zeichnung hat 1 mm');
  // the number pad's title is the name of the field
  await expect(await partDepth(cam, 3)).toHaveAttribute('aria-label', 'Gravurtiefe Kontur 3 (mm)');
});

test.describe('the machine screen (800 × 600)', () => {
  test.use({ viewport: { width: 800, height: 600 } });

  test('the head is ONE row there – the way back, the bar, undo, redo – and kind and depth are in reach at the half rest', async ({
    page,
  }) => {
    const cam = await drawing(page, true);
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
    await selectAll(cam);
    await expect(bar(cam)).toHaveAttribute('data-count', '3');
    const head = (await cam.locator('.workspace-head').boundingBox())!;
    const at = (await boxes(cam)).bar!;
    // one row: the bar is as tall as one target (48 px, 56 on the machine's own touch screen), the head hardly taller
    const target = (await cam.locator('.cam-bar select').boundingBox())!.height;
    expect(target).toBeGreaterThanOrEqual(47.5);
    expect(at.h).toBe(target);
    expect(head.height).toBeLessThan(at.h + 8);
    // beside undo and redo, left of them
    const undo = (await cam.getByRole('button', { name: 'Rückgängig' }).boundingBox())!;
    expect(at.x + at.w).toBeLessThanOrEqual(undo.x);
    // the title is in the page, not on the screen
    await expect(cam.locator('.workspace-head h2')).toContainText('Zeichnung');
    const title = (await cam.locator('.workspace-head h2').boundingBox())!;
    expect(title.width).toBeLessThanOrEqual(1.5);
    // the way back keeps its name (as the tooltip and for assistive technology)
    await expect(cam.getByRole('button', { name: 'Zurück zum Job' })).toHaveAttribute(
      'title',
      'Zurück zum Job',
    );
    // kind and depth are in reach – at the half rest, where the body is a hundred pixels
    const panel = body(page);
    for (const control of [cam.locator('.cam-bar select'), cam.locator('.cam-bar input')]) {
      const reach = await inReach(page, control, panel);
      expect(reach.inside).toBe(true);
      expect(reach.reached).toBe(true);
      expect(reach.box.height).toBe(target);
    }
    // the depth's word and where its number comes from stand beside the field
    await expect(cam.locator('.cam-bar-tag')).toBeVisible();
    await expect(cam.locator('.cam-bar-dcap')).toBeVisible();
    // one number for everything, typed at the half rest
    await cam.locator('.cam-bar input').fill('2');
    expect(deepest(await drawnProgram(page))).toBe(-2);
  });

  test('the closed states say so in words there, without a tap – and the unit and the number in force are not cut', async ({
    page,
  }) => {
    const cam = await drawing(page, true);
    const tag = cam.locator('.cam-bar-tag');
    const first = (await boxes(cam)).bar;
    // a part that is not cut: the word in the slot, the sentence is not there (the wide row hides it)
    await (await partKind(cam, 1)).selectOption({ label: 'Nicht fräsen' });
    await expect(cam.locator('.cam-bar input')).toBeDisabled();
    await expect(tag).toBeVisible();
    await expect(tag).toHaveText('nicht gefräst');
    await expect(cam.getByTestId('cam-bar-source')).toBeHidden();
    // a tap says why, in a hint that is whole in the window (the bar lies in the lower half: the hint lies above it)
    await cam.locator('.cam-bar input').click({ force: true });
    await expectReadableHint(page, 'Nicht fräsen – dieses Teil hat keine Tiefe.');
    // an engraving beside cuts: read-only
    await (await partKind(cam, 1)).selectOption({ label: 'Außen' });
    await (await partKind(cam, 3)).selectOption({ label: 'Linie gravieren' });
    await selectAll(cam);
    await expect(cam.locator('.cam-bar input')).toBeDisabled();
    await expect(tag).toBeVisible();
    await expect(tag).toHaveText('nur lesbar');
    // …in every state the slot is the same box: the bar did not change its size for the words
    expect((await boxes(cam)).bar).toEqual(first);
    // the unit stands whole behind the word even where the word ("Fräs-/Gravurtiefe") has to be cut short
    const at = await cam.locator('.cam-bar-dcap').evaluate((el) => {
      const r = (e: Element | null) => e!.getBoundingClientRect();
      const unit = r(el.querySelector('.cam-bar-dunit'));
      const word = el.querySelector('.cam-bar-dword')!;
      return {
        unitRight: unit.right,
        capRight: r(el).right,
        unitCut: el.querySelector('.cam-bar-dunit')!.scrollWidth > unit.width + 0.5,
        wordCut: word.scrollWidth > word.clientWidth,
        text: el.textContent,
      };
    });
    expect(at.text).toBe('Fräs-/Gravurtiefe (mm)');
    expect(at.unitRight, JSON.stringify(at)).toBeLessThanOrEqual(at.capRight + 0.5);
    expect(at.unitCut, JSON.stringify(at)).toBe(false);
    // the number in force – the placeholder – is the muted colour at its full strength (4.5:1, not the field's 72 % of it)
    await (await partKind(cam, 3)).selectOption({ label: 'Außen' });
    await selectPart(cam, 1);
    const colours = await cam.locator('.cam-bar input').evaluate((input) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--muted-foreground)';
      document.body.append(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      return { placeholder: getComputedStyle(input, '::placeholder').color, muted };
    });
    expect(colours.placeholder).toBe(colours.muted);
  });

  test('it is as tall, and its controls are where they are, in every state – at the half rest and at the largest', async ({
    page,
  }) => {
    const cam = await drawing(page, true);
    const half = await constantInEveryState(page, cam);
    await page.locator('[data-slot="sheet-larger"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'full');
    const full = await constantInEveryState(page, cam, false);
    expect(full.h).toBe(half.h);
  });
});

test('a tap on the table brings the card into view below the bar – the bar is in the head, the card starts under it', async ({
  page,
}) => {
  const cam = await drawing(page);
  await selectNone(cam);
  await body(page).evaluate((el) => (el.scrollTop = el.scrollHeight));
  const spot = await tableSpot(page, { x: B.x, y: 40 });
  await page.mouse.click(spot.x, spot.y);
  await expect(bar(cam)).toHaveAttribute('data-numbers', '2');
  await page.waitForTimeout(300);
  const head = (await cam.locator('.workspace-head').boundingBox())!;
  const name = (await cam.getByTestId('cam-selected').boundingBox())!;
  // the name of the card lies under the head with the bar, not behind it
  expect(name.y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
  expect(name.y).toBeLessThan(head.y + head.height + 40);
});

test('the quick search lands on the depth and the kind in the bar while a part is selected – without moving the panel – and on the drawing’s own depth while nothing is', async ({
  page,
}) => {
  const cam = await drawing(page);
  const panel = body(page);
  const search = async (query: string) => {
    await page.getByTestId('find-button').click();
    await page.getByTestId('find-input').fill(query);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('find-list')).toBeHidden();
  };
  // nothing selected: the bar has no field – the search goes on to the depth every part is cut to that has none of its own
  await selectNone(cam);
  await search('Frästiefe');
  const own = page.locator('[data-find~="cam-default-depth"]');
  await expect(own).toHaveClass(/found/);
  await expect(own).toBeInViewport();
  // a part is selected: the field of the bar – it lies in the pinned head, so the panel stays where it is
  await selectPart(cam, 2);
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  const was = await panel.evaluate((el) => el.scrollTop);
  expect(was).toBeGreaterThan(300);
  await search('Frästiefe');
  const field = cam.locator('.cam-bar-field');
  await expect(field).toHaveClass(/found/);
  await expect(field).toBeInViewport();
  expect(await panel.evaluate((el) => el.scrollTop)).toBe(was);
  await search('Art des Schnitts');
  await expect(cam.locator('.cam-bar-kind')).toHaveClass(/found/);
  expect(await panel.evaluate((el) => el.scrollTop)).toBe(was);
});

test.describe('a sheet narrower than 700 px (640 × 600)', () => {
  test.use({ viewport: { width: 640, height: 600 } });

  test('the head is two lines there: it scrolls away at the half rest (pinned it covers the whole body) and is pinned at the largest', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
    await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
    const cam = page.getByTestId('cam-card');
    const panel = body(page);
    const head = cam.locator('.workspace-head');
    const position = () => head.evaluate((el) => getComputedStyle(el).position);
    // the half rest: the body is about a hundred pixels, the two-line head more – a pinned head would take every tap
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'half');
    expect(await position()).toBe('static');
    const room = (await panel.boundingBox())!.height;
    expect((await head.boundingBox())!.height).toBeGreaterThan(room);
    // so the tiles under it can be tapped (this would be intercepted by a head that stays on top)
    await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
    await expect(bar(cam)).toHaveAttribute('data-numbers', '1');
    // the largest rest: room enough, the head is pinned again – with the bar in its second line
    await page.locator('[data-slot="sheet-larger"]').click();
    await expect(page.locator('[data-slot="sheet"]')).toHaveAttribute('data-level', 'full');
    expect(await position()).toBe('sticky');
    const at = (await boxes(cam)).bar!;
    expect(at.h).toBeGreaterThan(80);
    await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
    const top = (await panel.boundingBox())!.y;
    expect(Math.abs((await head.boundingBox())!.y - top)).toBeLessThan(1.5);
    const reach = await inReach(page, cam.locator('.cam-bar input'), panel);
    expect(reach.inside && reach.reached).toBe(true);
  });
});
