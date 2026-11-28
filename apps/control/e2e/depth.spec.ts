import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { drawShape, openApp, partDepth, partKind } from './helpers';

/**
 * How deep a part is cut, in the list of the drawing: the field is named by the kind of cut (Frästiefe, Bohrtiefe,
 * Gravurtiefe), the line under it says where its number comes from (the drawing, a colour, the part itself – and what an
 * own value goes over), and the reset beside it is always there, closed with its reason while there is nothing to take
 * away. Whatever it shows, the block is as tall for every kind and every state – nothing in a row moves with the depth –
 * measured on the page with the browser's scroll anchoring off, as the iPad's Safari has none.
 */

/** The program of the drawing as the workspace saves it. */
async function drawnProgram(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByTestId('cam-card').getByRole('button', { name: 'Als .nc speichern' }).click();
  return readFileSync(await (await download).path(), 'utf8');
}

/** Every Z a program goes to */
const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));

/** A 60 × 40 plate, a circle Ø 20 inside it and a second plate beside it, engraved along its line */
async function drawing(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = page.getByTestId('cam-card');
  // (Safari has no scroll anchoring: what is measured here must hold without it)
  await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '20',
    'X Mitte (mm)': '30',
    'Y Mitte (mm)': '20',
  });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '0',
  });
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(3);
  return cam;
}

/** The row of the nth part and the block of its depth */
const row = (cam: Locator, n: number) =>
  cam
    .getByTestId('cam-contours')
    .getByRole('listitem')
    .nth(n - 1);
const block = (cam: Locator, n: number) => row(cam, n).getByTestId('cam-depth');
const reset = (cam: Locator, n: number, word: string) =>
  cam.getByRole('button', { name: `${word}, Kontur ${n}: zurücksetzen`, exact: true });

/** What each row looks like from its own top: where the kind select and the block of the depth lie, how tall they are */
const geometry = (cam: Locator) =>
  cam.getByTestId('cam-contours').evaluate((list) => {
    const rows = [...list.querySelectorAll<HTMLElement>(':scope > li')];
    return rows.map((el, i) => {
      const r = el.getBoundingClientRect();
      const d = el.querySelector<HTMLElement>('.cam-depth')!.getBoundingClientRect();
      const s = el.querySelector<HTMLElement>('select')!.getBoundingClientRect();
      const next = rows[i + 1]?.getBoundingClientRect();
      return {
        height: r.height,
        depthTop: d.top - r.top,
        depthHeight: d.height,
        selectTop: s.top - r.top,
        selectHeight: s.height,
        pitch: next ? next.top - r.top : null,
      };
    });
  });

/** A real click with the mouse at the middle of a control (brought into view, and checked to be the thing hit) */
async function tap(page: Page, control: Locator) {
  await control.click();
  await page.waitForTimeout(150);
}

/** The card of the colours, opened (it is folded until it is opened once) */
async function openColors(cam: Locator) {
  const head = cam
    .getByTestId('cam-colors')
    .getByRole('button', { name: 'Farbgruppen', exact: true });
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
}

async function checks(page: Page) {
  const cam = await drawing(page);

  // The word is the kind's: a cut-out is a "Frästiefe", a hole a "Bohrtiefe", a line an "Gravurtiefe"; the name of the
  // field holds it with the number of the part
  await expect(block(cam, 1).locator('.cam-depth-label')).toHaveText('Frästiefe');
  await expect(await partDepth(cam, 1)).toHaveAttribute('aria-label', 'Frästiefe Kontur 1 (mm)');
  await expect(block(cam, 1)).toHaveAttribute('data-source', 'drawing');
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText('Wie die Zeichnung: 6 mm');
  // nothing of its own: the reset is there, closed, and says why on a tap
  await expect(reset(cam, 1, 'Frästiefe')).toBeDisabled();
  await expect(reset(cam, 1, 'Frästiefe')).toHaveAttribute(
    'data-reason',
    'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
  );
  await (await partKind(cam, 2)).selectOption('drill');
  await expect(block(cam, 2).locator('.cam-depth-label')).toHaveText('Bohrtiefe');
  await (await partKind(cam, 3)).selectOption('on');
  await expect(block(cam, 3).locator('.cam-depth-label')).toHaveText('Gravurtiefe');
  await expect(block(cam, 3).locator('.cam-depth-source')).toHaveText('Wie die Zeichnung: 1 mm');
  await expect(await partDepth(cam, 3)).toHaveAttribute('aria-label', 'Gravurtiefe Kontur 3 (mm)');
  // a part that is not cut has no field – and keeps the place
  await (await partKind(cam, 2)).selectOption('none');
  await expect(block(cam, 2)).toContainText('Nicht fräsen – dieses Teil hat keine Tiefe.');
  await expect(block(cam, 2).locator('input')).toHaveCount(0);
  await (await partKind(cam, 2)).selectOption('inside');

  // The states of the depth of the first part, and what each of them does to the geometry of the list: nothing
  const seen: Awaited<ReturnType<typeof geometry>>[] = [];
  const look = async () => seen.push(await geometry(cam));
  await look();
  // 1 · its own: the line says what it goes over, and the reset opens
  await (await partDepth(cam, 1)).fill('4');
  await expect(block(cam, 1)).toHaveAttribute('data-source', 'part');
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText(
    'Eigener Wert · die Zeichnung hat 6 mm',
  );
  await expect(reset(cam, 1, 'Frästiefe')).toBeEnabled();
  await look();
  const own = zs(await drawnProgram(page));
  expect(own).toContain(-4);
  expect(Math.min(...own)).toBe(-6); // (the circle, still the drawing's)
  // 2 · the reset – by a tap at its middle – takes it away: the field shows the placeholder again, the program the drawing's
  await tap(page, reset(cam, 1, 'Frästiefe'));
  await expect(await partDepth(cam, 1)).toHaveValue('');
  await expect(await partDepth(cam, 1)).toHaveAttribute('placeholder', '6');
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(reset(cam, 1, 'Frästiefe')).toBeDisabled();
  await look();
  // 3 · a colour sets it: "Wie Farbe A"; an own value goes over the colour's, and the line says so
  await row(cam, 1).getByRole('checkbox', { name: 'Kontur 1 zur Auswahl' }).click();
  await cam
    .getByTestId('cam-arrange')
    .getByRole('combobox', { name: 'Farbe', exact: true })
    .selectOption('a');
  await openColors(cam);
  await cam
    .getByTestId('cam-color-a')
    .getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A', exact: true })
    .fill('3');
  await expect(block(cam, 1)).toHaveAttribute('data-source', 'color');
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText('Wie Farbe A: 3 mm');
  await expect(reset(cam, 1, 'Frästiefe')).toHaveAttribute(
    'data-reason',
    'Kein eigener Wert eingetragen – es gilt der Wert von Farbe A.',
  );
  await look();
  await (await partDepth(cam, 1)).fill('5');
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText(
    'Eigener Wert · Farbe A hat 3 mm',
  );
  await look();
  await tap(page, reset(cam, 1, 'Frästiefe'));
  await expect(block(cam, 1).locator('.cam-depth-source')).toHaveText('Wie Farbe A: 3 mm');
  await look();

  // B1: the block, the kind select and the place of the next row are the same in every state of the depth
  for (const state of seen) {
    expect(state[0], 'the first row').toEqual(seen[0]![0]);
    expect(state.map((s) => s.pitch)).toEqual(seen[0]!.map((s) => s.pitch));
  }
  // the touch size of the field and of the reset, the size of the words
  const input = await partDepth(cam, 1);
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
  expect((await reset(cam, 1, 'Frästiefe').boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
  const size = (el: Locator) => el.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await size(block(cam, 1).locator('.cam-depth-label'))).toBeGreaterThanOrEqual(14);
  expect(await size(block(cam, 1).locator('.cam-depth-source'))).toBeGreaterThanOrEqual(14);
  expect(await size(input)).toBeGreaterThanOrEqual(16);

  // The kind of the second part: the block is as tall, and at the same place from the row's top, for every kind – a
  // part that is not cut keeps the place of its field
  const kinds: Record<string, number> = {};
  for (const kind of ['outside', 'inside', 'on', 'pocket', 'drill', 'none']) {
    await (await partKind(cam, 2)).selectOption(kind);
    const g = (await geometry(cam))[1]!;
    kinds[kind] = g.depthHeight;
    expect(g.depthTop, kind).toBe(seen[0]![1]!.depthTop);
    expect(g.selectTop, kind).toBe(seen[0]![1]!.selectTop);
    expect(g.depthHeight, kind).toBe(seen[0]![1]!.depthHeight);
  }
  expect(new Set(Object.values(kinds)).size).toBe(1);
  // the block is the two lines of words and a field: taller than the field alone
  expect(kinds.outside).toBeGreaterThan(47.5 + 2 * 20);
}

test('the depth of a part says what it is, where the number comes from and how to take its own away – and no row moves with it', async ({
  page,
}) => {
  await checks(page);
});

test.describe('the machine screen (800 × 600)', () => {
  test.use({ viewport: { width: 800, height: 600 } });
  test('the same in the sheet: the words, the sources, the reset – and the geometry of the rows does not change', async ({
    page,
  }) => {
    await checks(page);
  });
});
