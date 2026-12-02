import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  clearSelection,
  drawShape,
  frameSentence,
  goTo,
  openApp,
  openCam,
  TARGET_MIN,
  tool,
} from './helpers';

// Stage 2, the part that is no gesture: the device setting "Ein Finger auf leerer Fläche" (Einstellungen → Maschine), the
// sentence that took the place of the chips "Mehrfach" and "Rahmen", the quick search to both and the key sheet. What a
// finger does on the table is `e2e/select.spec.ts`, `e2e/ipad.spec.ts` and the specs of the gesture layer.
//
// Layout M (Stage 3.2): the sentence is the HINT LINE of the strip under the picture (`cam-frame-hint`, one line of one target's
// height, `data-kind="frame"` while it says what a drag does; it is there with nothing drawn as well – then it says what the
// tools do). The old guarantee "the sentence is the same box with and without a selection, nothing below it moves for the
// setting" is measured on that line; "nothing is cut off sideways" became "the line lies inside the strip and its tooltip holds
// the whole sentence" (a text is cut with an ellipsis there, by design). VOID and deleted: the case of the machine's
// 800 × 600 sheet at its largest (decision 11: there is no such screen, and no sheet in the CAM) and the chip row of the card.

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

test('with nothing drawn the old words of "Mehrfach" and "Rahmen" land on the hint line – it is there, saying what the tools do', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  // nothing drawn: no part to pick, so the line does not talk of a frame – and it is the place the search lands on
  const hint = camDom(page).hint;
  await expect(hint).toHaveAttribute('data-kind', 'empty');
  await expect(hint).not.toContainText('Rahmen');
  for (const query of ['Mehrfachauswahl', 'Rahmen aufziehen']) {
    await find(page, query, 'Mehrere Teile wählen / Rahmen', 'Zeichnen/CAM');
    await landed(page, 'cam-frame');
    // (each outline fades before the next search, or an earlier one would stand for the later)
    await expect(page.locator('[data-find~="cam-frame"]')).not.toHaveClass(/found/);
  }
  // nothing was drawn or switched by going there
  await expect(hint).toHaveAttribute('data-kind', 'empty');
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'false');
});

test('"Mehrere Teile wählen / Rahmen" is a sentence, not a switch: always there with parts, in the words of the setting', async ({
  page,
}, info) => {
  await openApp(page);
  await openCam(page);
  const cam = camDom(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  const hint = await frameSentence(page);
  // the keys are said only where a keyboard is likely: a mouse is there on the desktop, the tablet is touch only – and a
  // key pressed since says it anywhere (nothing has been pressed yet: the fields were filled, not typed into)
  const keys = hint.locator('.kbd-hint');
  await expect(keys).toHaveText('Umschalt/Strg fügt hinzu.');
  if (info.project.name === 'desktop') await expect(keys).toBeVisible();
  else await expect(keys).toBeHidden();
  // the switches "Mehrfach" and "Rahmen" are gone: "Messen" is a tool of the column, a button with a state
  await expect(
    page.getByRole('checkbox', { name: /Mehrfachauswahl|Rahmen aufziehen/ }),
  ).toHaveCount(0);
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'false');
  const measure = async () => {
    const h = (await hint.boundingBox())!;
    const strip = (await cam.strip.boundingBox())!;
    return {
      x: Math.round(h.x),
      y: Math.round(h.y),
      h: Math.round(h.height),
      inside: h.x >= strip.x - 0.5 && h.x + h.width <= strip.x + strip.width + 0.5,
    };
  };
  // with a part selected …
  await expect(hint).toContainText(
    'Mehrere Teile wählen / Rahmen. Ziehen auf leerer Fläche zeichnet einen Rahmen.',
  );
  const selected = await measure();
  expect(selected.inside).toBe(true);
  // one line of one target's height – a text that is too long is cut, not wrapped (its tooltip holds the whole)
  expect(selected.h).toBeGreaterThanOrEqual(TARGET_MIN);
  await expect(hint).toHaveAttribute(
    'title',
    /^Mehrere Teile wählen \/ Rahmen\. Ziehen auf leerer Fläche zeichnet einen Rahmen\./,
  );
  // … and with nothing selected: the same sentence, the same box
  await clearSelection(page);
  await expect(hint).toHaveAttribute('data-kind', 'frame');
  expect(await measure()).toEqual(selected);
  // the search leads to it (outlined, on screen), switching nothing on the way
  await find(page, 'rahmen aufziehen', 'Mehrere Teile wählen / Rahmen', 'Zeichnen/CAM');
  await landed(page, 'cam-frame');
  // the device setting changes the words – the sentence never claims a frame that a drag does not draw – and it is the same
  // box in the same place: nothing moves for the change
  await goTo(page, 'Einstellungen', 'Maschine');
  await page.getByRole('button', { name: 'Ansicht schieben' }).click();
  await goTo(page, 'CAM');
  await expect(hint).toHaveAttribute('data-kind', 'frame');
  await expect(hint).toContainText(
    'Ein Finger auf leerer Fläche schiebt die Ansicht (Einstellungen → Maschine).',
  );
  await expect(hint).not.toContainText('Ziehen auf leerer Fläche zeichnet');
  await expect(keys).toHaveText('Umschalt/Strg + Ziehen zeichnet einen Rahmen.');
  await expect(hint).toHaveAttribute('title', /Ein Finger auf leerer Fläche schiebt die Ansicht/);
  expect(await measure()).toEqual(selected);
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
