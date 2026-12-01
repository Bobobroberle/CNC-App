import { expect, test, type Page } from '@playwright/test';
import { drawShape, goTo, openApp } from './helpers';

// Stage 2, the part that is no gesture: the device setting "Ein Finger auf leerer Fläche" (Einstellungen → Maschine), the
// sentence that took the place of the chips "Mehrfach" and "Rahmen", the quick search to both and the key sheet. What a
// finger does on the table is `e2e/select.spec.ts`, `e2e/ipad.spec.ts` and the specs of the gesture layer.

const KEY = 'lowrider-control.oneFinger';
const palette = (page: Page) => page.getByTestId('find');
const rows = (page: Page) => page.getByTestId('find-list').getByRole('option');

/** Types a query and takes the hit at the top. */
async function find(page: Page, query: string, title: string, place: string) {
  await page.keyboard.press('Control+k');
  await page.getByTestId('find-input').fill(query);
  const top = rows(page).first();
  await expect(top).toContainText(title);
  await expect(top).toContainText(place);
  await page.keyboard.press('Enter');
  await expect(palette(page)).toBeHidden();
}

/** The place the search led to: outlined, and on screen. */
async function landed(page: Page, anchor: string) {
  const place = page.locator(`[data-find~="${anchor}"]`);
  await expect(place).toHaveClass(/found/);
  await expect(place).toBeInViewport();
}

const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

test('the device setting lies in Einstellungen → Maschine, is changed with a tap and is remembered on this device', async ({
  page,
}) => {
  await openApp(page);
  await goTo(page, 'Einstellungen', 'Maschine');
  const card = page.getByTestId('one-finger');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Ein Finger auf leerer Fläche' })).toBeVisible();
  // right after the look of the app, before the profile of the machine
  const order = await page
    .getByTestId('settings-machine')
    .locator('> *')
    .evaluateAll((els) => els.slice(0, 2).map((el) => el.getAttribute('data-testid')));
  expect(order).toEqual(['appearance', 'one-finger']);
  const frame = card.getByRole('button', { name: 'Rahmen ziehen' });
  const view = card.getByRole('button', { name: 'Ansicht schieben' });
  // the frame is the default, on every device; both choices are real targets
  await expect(frame).toHaveAttribute('aria-pressed', 'true');
  await expect(view).toHaveAttribute('aria-pressed', 'false');
  for (const choice of [frame, view]) {
    const box = (await choice.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(47.5);
    expect(box.width).toBeGreaterThanOrEqual(47.5);
  }
  // what each does, and what always moves the view
  await expect(card).toContainText('Rahmen ziehen: Ziehen zeichnet einen Rahmen');
  await expect(card).toContainText('Ansicht schieben: Ziehen schiebt die Ansicht');
  await expect(card).toContainText('mittlere Maustaste');
  expect(await stored(page)).toBeNull();
  await view.click();
  await expect(view).toHaveAttribute('aria-pressed', 'true');
  await expect(frame).toHaveAttribute('aria-pressed', 'false');
  expect(await stored(page)).toBe('"view"');
  // it is the browser's, not the Pi's: nothing of it is in the settings the companion would keep
  const settings = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([k]) => k !== 'lowrider-control.oneFinger')
      .map(([, v]) => v)
      .join('\n'),
  );
  expect(settings).not.toContain('oneFinger');
  // remembered across a reload
  await page.reload();
  await goTo(page, 'Einstellungen', 'Maschine');
  await expect(page.getByRole('button', { name: 'Ansicht schieben' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Rahmen ziehen' }).click();
  expect(await stored(page)).toBe('"frame"');
});

test('the quick search leads to the setting by the words of what a finger does', async ({
  page,
}) => {
  await openApp(page);
  await find(page, 'ein finger', 'Ein Finger auf leerer Fläche', 'Einstellungen · Maschine');
  await expect(page.getByTestId('one-finger')).toBeVisible();
  await landed(page, 'one-finger');
  // nothing was switched by going there
  expect(await stored(page)).toBeNull();
  await expect(page.getByRole('button', { name: 'Rahmen ziehen' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('with nothing drawn the old words of "Mehrfach" and "Rahmen" land on the card of the drawing', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  // nothing drawn: no card that picks parts, so no sentence and no switch – the search lands on the card that always is
  await expect(page.getByTestId('cam-frame-hint')).toHaveCount(0);
  for (const query of ['Mehrfachauswahl', 'Rahmen aufziehen']) {
    await find(page, query, 'Mehrere Teile wählen / Rahmen', 'Zeichnen/CAM');
    await landed(page, 'cam-draw');
    await expect(page.locator('[data-find~="cam-draw"]')).not.toHaveClass(/found/);
  }
});

test('"Mehrere Teile wählen / Rahmen" is a sentence, not a switch: always there with parts, in the words of the setting', async ({
  page,
}, info) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = page.getByTestId('cam-card');
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  const hint = cam.getByTestId('cam-frame-hint');
  const arrange = cam.getByTestId('cam-arrange');
  // the keys are said only where a keyboard is likely: a mouse is there on the desktop, the tablet is touch only – and a
  // key pressed since says it anywhere (nothing has been pressed yet: the fields were filled, not typed into)
  const keys = hint.locator('.kbd-hint');
  await expect(keys).toHaveText('Umschalt/Strg fügt hinzu.');
  if (info.project.name === 'desktop') await expect(keys).toBeVisible();
  else await expect(keys).toBeHidden();
  // the switches "Mehrfach" and "Rahmen" are gone: Messen is the one chip of the row
  await expect(arrange.getByTestId('cam-modes').locator('.cam-chip')).toHaveCount(1);
  await expect(
    page.getByRole('checkbox', { name: /Mehrfachauswahl|Rahmen aufziehen/ }),
  ).toHaveCount(0);
  const measure = async () => {
    const h = (await hint.boundingBox())!;
    const chip = (await arrange.locator('.cam-chip').boundingBox())!;
    return {
      h: Math.round(h.height),
      width: Math.round(h.width),
      below: h.y >= chip.y + chip.height,
    };
  };
  // with a part selected …
  await expect(hint).toBeVisible();
  await expect(hint).toContainText(
    'Mehrere Teile wählen / Rahmen. Ziehen auf leerer Fläche zeichnet einen Rahmen.',
  );
  const selected = await measure();
  expect(selected.below).toBe(true);
  // … and with nothing selected: the same sentence, the same box
  await cam.getByRole('button', { name: 'Auswahl aufheben' }).click();
  await expect(hint).toBeVisible();
  const none = await measure();
  expect(none.h).toBe(selected.h);
  // the search leads to it (outlined, on screen), switching nothing on the way
  await find(page, 'rahmen aufziehen', 'Mehrere Teile wählen / Rahmen', 'Zeichnen/CAM');
  await landed(page, 'cam-frame');
  // the device setting changes the words – the sentence never claims a frame that a drag does not draw – and it is the
  // same box in the same place: nothing below it moves for the change
  // (the chip's place in the card, not on the screen: the search scrolled the panel)
  const inCard = async () =>
    Math.round(
      (await arrange.locator('.cam-chip').boundingBox())!.y - (await arrange.boundingBox())!.y,
    );
  const chipBefore = await inCard();
  await goTo(page, 'Einstellungen', 'Maschine');
  await page.getByRole('button', { name: 'Ansicht schieben' }).click();
  await goTo(page, 'CAM');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText(
    'Ein Finger auf leerer Fläche schiebt die Ansicht (Einstellungen → Maschine).',
  );
  await expect(hint).not.toContainText('Ziehen auf leerer Fläche zeichnet');
  await expect(keys).toHaveText('Umschalt/Strg + Ziehen zeichnet einen Rahmen.');
  expect(await inCard()).toBe(chipBefore);
  // it fits the panel at every width: nothing cut off sideways
  const box = (await hint.boundingBox())!;
  const panel = (await page.locator('.panel-body').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(panel.x);
  expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  expect(await hint.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('the key sheet lists the mouse as well: the middle button and the wheel for the view, a drag on empty table for a frame', async ({
  page,
}) => {
  await openApp(page);
  await page.keyboard.press('?');
  const sheet = page.locator('.keys-sheet');
  await expect(sheet).toBeVisible();
  const row = (label: string) => sheet.locator('dl > div').filter({ hasText: label });
  await expect(row('Ansicht schieben (an jedem Tisch)')).toContainText('Mittlere Maustaste');
  await expect(row('Ansicht schieben (an jedem Tisch)')).toContainText('Ziehen');
  await expect(row('Ansicht vergrößern und verkleinern')).toContainText('Mausrad');
  await expect(row('Rahmen aufziehen, er wählt, was er berührt')).toContainText('Ziehen');
  await expect(row('Teil in die Auswahl nehmen oder herausnehmen')).toContainText('Umschalt');
  await expect(row('Rahmen aufziehen, der zur Auswahl hinzufügt')).toContainText('Strg');
  await expect(sheet).not.toContainText('Mehrfachauswahl');
});

test.describe('the machine’s own screen, 800 × 600', () => {
  test.use({ viewport: { width: 800, height: 600 } });

  for (const how of ['frame', 'view'] as const) {
    test(`the sentence fits the sheet at its largest – one finger: ${how}: inside the panel, two lines at most`, async ({
      page,
    }, info) => {
      test.skip(info.project.name !== 'tablet', 'the sheet is the touch layout');
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key!, JSON.stringify(value)),
        [KEY, how],
      );
      await openApp(page);
      await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
      await page.locator('[data-slot="sheet-larger"]').click();
      await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
      const hint = page.getByTestId('cam-frame-hint');
      await expect(hint).toBeVisible();
      await expect(hint).toContainText(
        how === 'frame' ? 'zeichnet einen Rahmen.' : 'schiebt die Ansicht',
      );
      const box = (await hint.boundingBox())!;
      const panel = (await page.locator('.panel-body').boundingBox())!;
      const line = await hint.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(box.x).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
      expect(Math.round(box.height / line)).toBeLessThanOrEqual(2);
      expect(await hint.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    });
  }
});
