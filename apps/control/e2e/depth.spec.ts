import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camRoot,
  drawShape,
  openApp,
  partDepth,
  partKind,
  selectPart,
  TARGET_MIN,
} from './helpers';

/**
 * How deep a part is cut, in the bar of the selection: the field is named by the kind of cut (Frästiefe, Bohrtiefe,
 * Gravurtiefe), the line under it says where its number comes from (the drawing, a colour, the part itself – and what an
 * own value goes over), and the reset beside it is always there, closed with its reason while there is nothing to take
 * away. Whatever it shows, the bar and the rows are as tall for every kind and every state – nothing moves with the depth –
 * measured on the page with the browser's scroll anchoring off, as the iPad's Safari has none.
 */

/** The program of the drawing as the workspace saves it. */
async function drawnProgram(page: Page) {
  const download = page.waitForEvent('download');
  await camRoot(page).getByRole('button', { name: 'Als .nc speichern' }).click();
  return readFileSync(await (await download).path(), 'utf8');
}

/** Every Z a program goes to */
const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));

/** A 60 × 40 plate, a circle Ø 20 inside it and a second plate beside it, engraved along its line */
async function drawing(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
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

/** The row of the nth part */
const row = (cam: Locator, n: number) =>
  cam
    .getByTestId('cam-contours')
    .getByRole('listitem')
    .nth(n - 1);
const bar = (cam: Locator) => cam.getByTestId('cam-bar');
const caption = (cam: Locator) => bar(cam).locator('.cam-bar-dcap');
const source = (cam: Locator) => bar(cam).getByTestId('cam-bar-source');
const reset = (cam: Locator, n: number, word: string) =>
  cam.getByRole('button', { name: `${word}, Kontur ${n}: zurücksetzen`, exact: true });

/**
 * What the bar and the list look like: the box of the bar and of its controls, and the height of each row and where the next
 * one starts – none of it may change with the kind or the state of the depth.
 */
const geometry = (cam: Locator) =>
  cam.evaluate((root) => {
    const box = (el: Element | null) => {
      const b = el?.getBoundingClientRect();
      return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
    };
    const list = [...root.querySelectorAll<HTMLElement>('[data-testid="cam-contours"] > li')];
    return {
      bar: box(root.querySelector('.cam-bar')),
      kind: box(root.querySelector('.cam-bar select')),
      field: box(root.querySelector('.cam-bar input')),
      reset: box(root.querySelector('.cam-bar-reset')),
      rows: list.map((el, i) => ({
        height: el.getBoundingClientRect().height,
        summary: el.querySelector('[data-testid="cam-summary"]')!.getBoundingClientRect().height,
        pitch: list[i + 1]
          ? list[i + 1]!.getBoundingClientRect().top - el.getBoundingClientRect().top
          : null,
      })),
    };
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
  await expect(await partDepth(cam, 1)).toHaveAttribute('aria-label', 'Frästiefe Kontur 1 (mm)');
  await expect(caption(cam)).toHaveText('Frästiefe (mm)');
  await expect(source(cam)).toHaveText('Wie die Zeichnung: 6 mm');
  // nothing of its own: the reset is there, closed, and carries its reason (the app's ReasonLayer shows it on a tap: e2e/bar.spec.ts)
  await expect(reset(cam, 1, 'Frästiefe')).toBeDisabled();
  await expect(reset(cam, 1, 'Frästiefe')).toHaveAttribute(
    'data-reason',
    'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
  );
  await (await partKind(cam, 2)).selectOption('drill');
  await expect(caption(cam)).toHaveText('Bohrtiefe (mm)');
  await (await partKind(cam, 3)).selectOption('on');
  await expect(caption(cam)).toHaveText('Gravurtiefe (mm)');
  await expect(source(cam)).toHaveText('Wie die Zeichnung: 1 mm');
  await expect(await partDepth(cam, 3)).toHaveAttribute('aria-label', 'Gravurtiefe Kontur 3 (mm)');
  // a part that is not cut has a field that is closed – and keeps the place
  await (await partKind(cam, 2)).selectOption('none');
  await expect(source(cam)).toHaveText('Nicht fräsen – dieses Teil hat keine Tiefe.');
  await expect(await partDepth(cam, 2)).toBeDisabled();
  await (await partKind(cam, 2)).selectOption('inside');

  // The states of the depth of the first part, and what each of them does to the geometry: nothing
  const seen: Awaited<ReturnType<typeof geometry>>[] = [];
  const look = async () => seen.push(await geometry(cam));
  await selectPart(cam, 1);
  await look();
  // 1 · its own: the line says what it goes over, and the reset opens
  await (await partDepth(cam, 1)).fill('4');
  await expect(source(cam)).toHaveText('Eigener Wert · die Zeichnung hat 6 mm');
  await expect(row(cam, 1)).toContainText('Außen · 4 mm tief');
  await expect(reset(cam, 1, 'Frästiefe')).toBeEnabled();
  await look();
  const own = zs(await drawnProgram(page));
  expect(own).toContain(-4);
  expect(Math.min(...own)).toBe(-6); // (the circle, still the drawing's)
  // 2 · the reset – by a tap at its middle – takes it away: the field shows the placeholder again, the program the drawing's
  await tap(page, reset(cam, 1, 'Frästiefe'));
  await expect(await partDepth(cam, 1)).toHaveValue('');
  await expect(await partDepth(cam, 1)).toHaveAttribute('placeholder', '6');
  await expect(source(cam)).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(reset(cam, 1, 'Frästiefe')).toBeDisabled();
  await look();
  // 3 · a colour sets it: "Wie Farbe A"; an own value goes over the colour's, and the line says so
  await cam
    .getByTestId('cam-arrange')
    .getByRole('combobox', { name: 'Farbe', exact: true })
    .selectOption('a');
  await openColors(cam);
  await cam
    .getByTestId('cam-color-a')
    .getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A', exact: true })
    .fill('3');
  await expect(source(cam)).toHaveText('Wie Farbe A: 3 mm');
  await expect(bar(cam).locator('.cam-bar-tag')).toHaveText('Farbe A');
  await expect(reset(cam, 1, 'Frästiefe')).toHaveAttribute(
    'data-reason',
    'Kein eigener Wert eingetragen – es gilt der Wert von Farbe A.',
  );
  await look();
  await (await partDepth(cam, 1)).fill('5');
  await expect(source(cam)).toHaveText('Eigener Wert · Farbe A hat 3 mm');
  await look();
  await tap(page, reset(cam, 1, 'Frästiefe'));
  await expect(source(cam)).toHaveText('Wie Farbe A: 3 mm');
  await look();

  // B1: the bar, its controls and the rows are the same in every state of the depth
  for (const state of seen) {
    expect(state.bar).toEqual(seen[0]!.bar);
    expect(state.kind).toEqual(seen[0]!.kind);
    expect(state.field).toEqual(seen[0]!.field);
    expect(state.reset).toEqual(seen[0]!.reset);
    expect(state.rows).toEqual(seen[0]!.rows);
  }
  // the touch size of the field and of the reset, the size of the words
  const input = await partDepth(cam, 1);
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  expect((await reset(cam, 1, 'Frästiefe').boundingBox())!.height).toBeGreaterThanOrEqual(
    TARGET_MIN,
  );
  const size = (el: Locator) => el.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await size(caption(cam))).toBeGreaterThanOrEqual(14);
  expect(await size(source(cam))).toBeGreaterThanOrEqual(14);
  expect(await size(input)).toBeGreaterThanOrEqual(16);

  // The kind of the second part: the bar is as tall, and its controls are at the same place, for every kind, and the slot of
  // the row that says it in words is as tall (a row has more or less options with the kind – tabs, direction: that is theirs)
  const base = (await geometry(cam)).rows;
  for (const kind of ['outside', 'inside', 'on', 'pocket', 'drill', 'none']) {
    await (await partKind(cam, 2)).selectOption(kind);
    const g = await geometry(cam);
    expect(g.bar, kind).toEqual(seen[0]!.bar);
    expect(g.field, kind).toEqual(seen[0]!.field);
    expect(
      g.rows.map((r) => r.summary),
      kind,
    ).toEqual(base.map((r) => r.summary));
  }
  // …and the rows say it in words, read-only, in a slot as tall as a target
  expect(base[0]!.summary).toBeGreaterThanOrEqual(TARGET_MIN);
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
