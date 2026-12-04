import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camCard,
  camDom,
  closeDrawers,
  closeJog,
  connect,
  drawShape,
  goTo,
  installFakeFluidNC,
  openApp,
  openCam,
  openDemo,
  openJog,
  openParts,
  partKind,
  selectEverything,
  restingTable,
  sent,
  stageMode,
  stageTool,
  stripButton,
  tool,
} from './helpers';

// The quick search ("Schnellsuche") and the keys: one field that finds a function by any
// word for it, leads there and shows it – and never does anything at the machine itself.
//
// Layout M (Stage 3.2): the drawing workspace has no panel; what was a card of it is in one of three WINDOWS over the picture –
// "Teile" (the list), "Eigenschaften" (tabs "Teil" and "Zeichnung") and "Probleme" – or in the top bar, the column of the tools,
// the hint line or the strip. The search opens a window for its target like a fold is unfolded (`registerFold`: a layout reveal,
// never a click for the operator, never the focus), brings up the tab that holds the target, and outlines it. The CAM cases of
// this file walk the table of the entries in the states the chains depend on (nothing drawn, one part, a pocket, two parts) and
// hold that each lands in the window that holds it, with the tab up, outlined and in view, that nothing was pressed or
// focused and that nothing reached the machine (`lib/commands.ts` and `test/commands.test.ts` hold the table itself).

const palette = (page: Page) => page.getByTestId('find');
const input = (page: Page) => page.getByTestId('find-input');
const rows = (page: Page) => page.getByTestId('find-list').getByRole('option');
// By the markup, not by the role: while a sheet is open, the steps behind it are hidden from
// assistive technology (only PAUSE and NOT-HALT are not), and a role lookup would not see them.
const step = (page: Page, id: string) => page.locator(`[data-testid="step-${id}"]`);

/** Types a query and takes the hit at the top. */
async function find(page: Page, query: string, title: string, place: string) {
  await page.keyboard.press('Control+k');
  await input(page).fill(query);
  const top = rows(page).first();
  await expect(top).toContainText(title);
  await expect(top).toContainText(place);
  await expect(top).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(palette(page)).toBeHidden();
}

/** The place the search led to: outlined, and on screen. */
async function landed(page: Page, anchor: string) {
  const place = page.locator(`[data-find~="${anchor}"]`);
  await expect(place).toHaveClass(/found/);
  await expect(place).toBeInViewport();
  return place;
}

test('the search opens by its button, by Ctrl+K and by "/", and closes again', async ({ page }) => {
  await openApp(page);
  const button = page.getByTestId('find-button');
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(48);
  expect(box.width).toBeGreaterThanOrEqual(48);
  // It lies in the row of the steps, below the status bar: PAUSE and NOT-HALT keep their place.
  const estop = (await page.getByRole('button', { name: 'NOT-HALT' }).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(estop.y + estop.height);
  expect(estop.x + estop.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(page.getByRole('button', { name: 'PAUSE' })).toBeInViewport({ ratio: 1 });

  await button.click();
  await expect(palette(page)).toBeVisible();
  await expect(palette(page)).toHaveAttribute('role', 'dialog');
  await expect(input(page)).toBeFocused();
  // Nothing typed: the quick access, a handful of big rows.
  await expect(page.getByTestId('find-list')).toContainText('Schnellzugriff');
  expect(await rows(page).count()).toBeGreaterThanOrEqual(5);
  for (const row of await rows(page).all()) {
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
  // Tab stays inside the sheet.
  await page.keyboard.press('Tab');
  await expect(palette(page).getByRole('button', { name: 'Schließen' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(palette(page)).toBeHidden();
  // The focus is back where it was.
  await expect(button).toBeFocused();

  await page.keyboard.press('Control+k');
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(palette(page)).toBeHidden();

  await button.blur();
  await page.keyboard.press('/');
  await expect(input(page)).toBeFocused();
  // The key that opened it is not typed into the field; typed there, "/" is a letter.
  await expect(input(page)).toHaveValue('');
  await page.keyboard.type('a/b');
  await expect(input(page)).toHaveValue('a/b');
  await expect(palette(page)).toBeVisible();

  // A tap beside the sheet closes it.
  const sheet = (await palette(page).boundingBox())!;
  await page.mouse.click(sheet.x + sheet.width / 2, page.viewportSize()!.height - 6);
  await expect(palette(page)).toBeHidden();
});

test('a wrong word or a typing mistake finds the function, and choosing it leads there', async ({
  page,
}) => {
  await openDemo(page);

  // "Zwinge" is what he calls it; the tool is called "Spannmittel".
  await find(page, 'zwinge', 'Spannmittel', 'Bühne');
  await landed(page, 'tool-clamp');
  await expect(stageTool(page, 'Spannmittel')).toHaveAttribute('aria-pressed', 'true');

  // English jargon: it lives in the jog panel, which opens over the step that is on.
  await find(page, 'homing', 'Referenzfahrt', 'Jog / Manuell');
  await expect(page.getByTestId('jog-panel')).toBeVisible();
  await expect(step(page, 'job')).toHaveAttribute('aria-current', 'step');
  const homing = await landed(page, 'jog-quick');
  await expect(homing.getByRole('button', { name: /^Referenzfahrt/ })).toBeVisible();

  // A typing mistake.
  await find(page, 'refrenzfahrt', 'Referenzfahrt', 'Jog / Manuell');
  await find(page, 'nulpunkt', 'Nullpunkt', 'Bühne');
  await expect(stageTool(page, 'Nullpunkt')).toHaveAttribute('aria-pressed', 'true');

  // A view of an area; its tab is the current one.
  await find(page, 'kallibrieren', 'Kalibrieren', 'Service & Diagnose · Kalibrieren');
  await expect(step(page, 'service')).toHaveAttribute('aria-current', 'step');
  await expect(step(page, 'service')).toContainText('Service');
  await expect(page.getByTestId('jog-panel')).toHaveCount(0);
  await landed(page, 'accuracy');
  await expect(page.getByTestId('accuracy-check')).toBeVisible();

  // Something deep inside a folded section.
  await find(page, 'englisch', 'Sprache', 'Einstellungen · Maschine');
  await landed(page, 'language');

  // The new places: a step, the theme, the status bar.
  await find(page, 'einrichten', 'Einrichten', 'Navigation');
  await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
  await find(page, 'dark mode', 'Darstellung', 'Einstellungen · Maschine');
  await landed(page, 'appearance');
  await find(page, 'vorschub halten', 'PAUSE', 'Statusleiste');
  await landed(page, 'pause');

  // The drawing workspace.
  await find(page, 'skizze', 'Zeichnen', 'Zeichnen/CAM');
  await expect(camCard(page)).toBeVisible();
  await landed(page, 'cam-draw');
  // Nothing was drawn by going there.
  await expect(page.getByTestId('cam-add').getByRole('button', { name: 'Rechteck' })).toBeVisible();

  // A part too long for the table: the demo's job fits, so the search leads to the list
  // that offers the sections when one does not.
  await find(page, 'zu lang', 'In Abschnitten fräsen', 'Prüfen');
  await expect(camCard(page)).toBeHidden();
  await landed(page, 'readiness');

  // What was used comes back as "Zuletzt benutzt".
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('find-list')).toContainText('Zuletzt benutzt');
  await expect(page.locator('[data-command="appearance"]')).toBeVisible();

  // Nothing found: said plainly, with the quick access below.
  await input(page).fill('xyzq');
  await expect(page.getByTestId('find-none')).toContainText('Nichts gefunden für „xyzq“');
  expect(await rows(page).count()).toBeGreaterThanOrEqual(5);

  // Arrow keys walk the list; a tap takes a row.
  await input(page).fill('kamera');
  await expect(rows(page).nth(0)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(input(page)).toHaveAttribute(
    'aria-activedescendant',
    (await rows(page).nth(1).getAttribute('id'))!,
  );
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(rows(page).last()).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-command="stageCamera"]').click();
  await expect(palette(page)).toBeHidden();
  await expect(stageMode(page, 'Kamera')).toHaveAttribute('aria-pressed', 'true');
});

test('without a program the steps of the job lead to the program card, and say so', async ({
  page,
}) => {
  await openApp(page);
  await page.keyboard.press('Control+k');
  await input(page).fill('simulation');
  await expect(rows(page).first()).toContainText('zeigt sich mit einem geladenen Programm');
  await page.keyboard.press('Enter');
  await landed(page, 'program');
  // Expert tools: the switch that shows them.
  await page.keyboard.press('Control+k');
  await input(page).fill('firmware');
  await expect(rows(page).first()).toContainText('nur mit Expertenfunktionen');
  await page.keyboard.press('Enter');
  await landed(page, 'expert-mode');
});

test('the search never sends anything to the machine; NOT-HALT works while it is open', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await goTo(page, 'Job');
  await page.getByRole('button', { name: 'Beispiel laden' }).click();
  await page.waitForTimeout(500);
  const before = await sent(page);

  // Everything that sounds like motion or a start is only gone to.
  for (const query of [
    'referenzfahrt',
    '$H',
    'start',
    'job starten',
    'notaus',
    'nullpunkt setzen',
    'joggen',
    'makro',
    'z antasten',
    'entsperren',
    'pause',
    'spindel',
    'hinfahren',
    'sd karte',
    'wiederaufnahme',
    'autolevel',
    'konsole',
  ]) {
    await page.keyboard.press('Control+k');
    await input(page).fill(query);
    await expect(rows(page).first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeHidden();
    // Enter once more, as an impatient hand does: the focus is not on a control of the machine.
    await page.keyboard.press('Enter');
  }
  // The global keys.
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  // (The jog panel is closed: with it open the arrows would jog – by the operator's own key.)
  await closeJog(page);
  for (const key of [
    '1',
    '2',
    '5',
    't',
    'k',
    'd',
    'e',
    'Control+ArrowRight',
    ' ',
    '?',
    'Escape',
    '/',
    'Escape',
    'Escape',
  ]) {
    await page.keyboard.press(key);
  }
  await page.waitForTimeout(300);
  // A card that reads when it is shown (the list of the SD card) does so as when opened by
  // hand; nothing else goes out – no move, no start, no setting.
  const reads = (lines: string[]) => lines.filter((line) => line !== '$SD/List');
  expect(reads(await sent(page))).toEqual(reads(before));

  // The red button stays above the search: one tap, as ever.
  await page.keyboard.press('Control+k');
  await expect(palette(page)).toBeVisible();
  const estop = page.getByRole('button', { name: 'NOT-HALT' });
  await expect(estop).toBeInViewport();
  const spot = (await estop.boundingBox())!;
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, {
    x: spot.x + spot.width / 2,
    y: spot.y + spot.height / 2,
  });
  expect(hit).toContain('estop');
  await estop.click();
  await expect.poll(() => sent(page)).toEqual(expect.arrayContaining(['!', '\u0018']));
});

test('keys: views by one key, none for a "next step", not while typing; "?" shows them all', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await page.locator('body').click({ position: { x: 2, y: 2 } });

  // There is no chain of steps and so no key for it: Ctrl+→ goes nowhere, from any place.
  await page.keyboard.press('Control+ArrowRight');
  await expect(step(page, 'job')).not.toHaveAttribute('aria-current', 'step');
  await goTo(page, 'Fräsen');
  await page.keyboard.press('Control+ArrowRight');
  await expect(step(page, 'run')).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('d');
  await expect(stageMode(page, '3D')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('k');
  await expect(stageMode(page, 'Kamera')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('t');
  await expect(stageMode(page, 'Tisch')).toHaveAttribute('aria-pressed', 'true');
  // "Einpassen" ends "Folgen".
  await page.getByRole('button', { name: 'Folgen' }).click();
  await expect(page.getByRole('button', { name: 'Folgen' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('e');
  await expect(page.getByRole('button', { name: 'Folgen' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Typed into a field, the keys are letters – and Space is a space.
  await goTo(page, 'Einrichten', 'Nullpunkte');
  const field = page.getByTestId('saved-zeros').locator('input[type="text"]').first();
  await field.fill('');
  await field.pressSequentially('1 kd?/');
  await expect(field).toHaveValue('1 kd?/');
  await page.keyboard.press('Control+ArrowRight');
  await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
  await expect(stageMode(page, 'Tisch')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Ctrl+K opens the search from a field too.
  await page.keyboard.press('Control+k');
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(field).toBeFocused();
  await field.blur();

  // The jog panel: 1–5 choose the step width and move nothing.
  await openJog(page);
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  const width = (name: string) =>
    page.getByRole('group', { name: 'Schrittweite' }).getByRole('button', { name, exact: true });
  const moved = async () => (await sent(page)).filter((l) => l.startsWith('$J=')).length;
  for (const [key, name] of [
    ['1', '0,01 mm'],
    ['2', '0,1 mm'],
    ['3', '1 mm'],
    ['5', 'Dauer'],
    ['4', '10 mm'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(width(name)).toHaveAttribute('aria-pressed', 'true');
  }
  expect(await moved()).toBe(0);

  // The overview, with the machine keys and the keys of the drawing and of jogging in it.
  await page.keyboard.press('?');
  const keys = page.getByTestId('keys');
  await expect(keys).toBeVisible();
  await expect(keys).not.toContainText('Nächster Schritt');
  for (const text of [
    'Allgemein',
    'Maschine',
    'Ansicht',
    'Zeichnen',
    'Fahren',
    'Schnellsuche öffnen',
    'Pause: Vorschub halten',
    'Leertaste',
    'Job abbrechen (mit Rückfrage)',
    'Ansicht Kamera',
    'Auswahl löschen',
    'X und Y fahren',
    'Schrittweite',
  ]) {
    await expect(keys).toContainText(text);
  }
  // While it is open no key acts on the app – and the arrows do not jog.
  const before = await sent(page);
  await page.keyboard.press('1');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+ArrowRight');
  await page.waitForTimeout(200);
  await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
  expect(await sent(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(keys).toBeHidden();
  await expect(width('10 mm')).toHaveAttribute('aria-pressed', 'true');
  // Closed, the arrow jogs as before; with Ctrl it does nothing at all (no next step, no jog).
  await page.keyboard.press('ArrowRight');
  await expect.poll(moved).toBe(1);
  await page.keyboard.press('Control+ArrowRight');
  await page.waitForTimeout(200);
  await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
  expect(await moved()).toBe(1);

  // The overview is also an entry of the search.
  await page.keyboard.press('Control+k');
  await input(page).fill('tastatur');
  await expect(rows(page).first()).toContainText('Tastenkürzel');
  await page.keyboard.press('Enter');
  await expect(keys).toBeVisible();
  await keys.getByRole('button', { name: 'Schließen' }).click();
  await expect(keys).toBeHidden();
});

test('PAUSE: on every screen, one tap holds the feed; Space pauses while something moves; Esc asks before it aborts', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await page.goto('/');
  const pause = page.getByTestId('pause');
  const estop = page.getByRole('button', { name: 'NOT-HALT' });
  const holds = async () => (await sent(page)).filter((l) => l === '!').length;
  const clear = async (button: typeof pause) => {
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    // Nothing lies over it.
    const hit = await button.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    expect(hit).toBe(true);
    return box;
  };
  // Start, every step, a side area, the jog panel, the menu and the search: both are there,
  // free, and at least 24 px apart.
  const everywhere = async (where: string) => {
    const [p, e] = [await clear(pause), await clear(estop)];
    expect(e.x - (p.x + p.width), where).toBeGreaterThanOrEqual(24);
  };
  await everywhere('Start');
  await connect(page);
  await everywhere('Einstellungen');
  for (const place of ['Job', 'Werkzeuge', 'Einrichten', 'Prüfen', 'Fräsen'] as const) {
    await goTo(page, place);
    await everywhere(place);
  }
  await openJog(page);
  await everywhere('Jog');
  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('menu')).toBeVisible();
  await everywhere('Menü');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(palette(page)).toBeVisible();
  await everywhere('Schnellsuche');

  // One tap, no question – even with a dialog open.
  expect(await holds()).toBe(0);
  await pause.click();
  await expect.poll(holds).toBe(1);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(palette(page)).toBeHidden();

  // At rest Space belongs to what has the focus; nothing is sent.
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  expect(await holds()).toBe(1);
  // Esc at rest asks nothing.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('abort-dialog')).toHaveCount(0);

  // The machine moves: the badge says so, PAUSE stays enabled, Space holds the feed.
  await page.evaluate(() => {
    (window as unknown as { __status: string }).__status =
      '<Run|MPos:10.000,0.000,0.000|FS:800,0|WCO:0.000,0.000,0.000>';
  });
  const state = page.getByTestId('machine-state');
  await expect(state).toContainText('Läuft');
  await expect(state).toHaveAttribute('data-kind', 'run');
  // A new state never moves the two buttons: the bar keeps its row and its height.
  const still = async () => {
    const box = (await estop.boundingBox())!;
    return [box.x, box.y, (await page.locator('.statusbar').boundingBox())!.height];
  };
  const calm = await still();
  await expect(pause).toBeEnabled();
  await page.keyboard.press(' ');
  await expect.poll(holds).toBe(2);
  // Also while a button has the focus: Space does not press it, it pauses.
  await page.getByTestId('jog-toggle').focus();
  await page.keyboard.press(' ');
  await expect.poll(holds).toBe(3);
  await expect(page.getByTestId('jog-panel')).toBeVisible();

  // Esc asks; letting the job run sends nothing.
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('Escape');
  const ask = page.getByTestId('abort-dialog');
  await expect(ask).toContainText('Job abbrechen?');
  await everywhere('Rückfrage');
  await ask.getByRole('button', { name: 'Job weiterlaufen lassen' }).click();
  await expect(ask).toHaveCount(0);
  expect(await holds()).toBe(3);
  expect(await sent(page)).not.toContain('\u0018');
  // Confirmed, the job is held and then reset.
  await page.keyboard.press('Escape');
  await ask.getByRole('button', { name: 'Job abbrechen', exact: true }).click();
  await expect.poll(holds).toBe(4);
  await page.evaluate(() => {
    (window as unknown as { __status: string }).__status =
      '<Hold:0|MPos:10.000,0.000,0.000|FS:0,0|WCO:0.000,0.000,0.000>';
  });
  await expect.poll(() => sent(page)).toContain('\u0018');
  await expect(state).toHaveAttribute('data-kind', 'hold');
  await expect(state).toContainText('Pausiert');
  expect(await still()).toEqual(calm);
  // An alarm with its long text, and a position with five digits and a sign: still the same.
  await page.evaluate(() => {
    const w = window as unknown as { __status: string; __socket: { emit(l: string): void } };
    w.__status = '<Alarm|MPos:-12345.678,-12345.678,-123.456|FS:0,0|WCO:0.000,0.000,0.000>';
    w.__socket.emit('ALARM:1');
  });
  await expect(state).toHaveAttribute('data-kind', 'alarm');
  await expect(state).toContainText('Alarm – Endschalter ausgelöst');
  expect(await still()).toEqual(calm);
  await expect(estop).toBeInViewport({ ratio: 1 });
  await expect(pause).toBeInViewport({ ratio: 1 });
});

/** The windows of the drawing workspace over the picture, by test id */
const WINDOWS = ['cam-parts-drawer', 'cam-props-window', 'cam-problems-window'] as const;
type WindowId = (typeof WINDOWS)[number];

/** One entry of the table walked: what is typed, the title of the top row, the element that is outlined, the window that holds it */
interface Landing {
  query: string;
  title: string;
  /** The `data-find` the search leads to – the first of the chain that is on the page in this state */
  anchor: string;
  /** The window that must be open then (and the only one), where the target lies in one */
  window?: WindowId;
  /** The tab of the properties window that must be up */
  tab?: 'part' | 'drawing';
}

/** What a press of a control would have changed, as far as the page shows it – nothing may differ after a search */
async function fingerprint(page: Page) {
  const dom = camDom(page);
  const pressed = async (l: Locator) =>
    (await l.count()) > 0 && (await l.getAttribute('aria-pressed'));
  return {
    selected: await page.getByTestId('table-view').getAttribute('data-drawing-selected'),
    marquee: await page.getByTestId('table-view').getAttribute('data-drawing-marquee'),
    aids: await page.evaluate(() => localStorage.getItem('lowrider-control.dragAids')),
    labels: await page.evaluate(() => localStorage.getItem('lowrider-control.camLabels')),
    hand: await pressed(page.getByTestId('view-hand')),
    measure: await pressed(tool(page, 'Messen')),
    snap: await pressed(stripButton(page, 'Fangen')),
    undo: await dom.root.getByRole('button', { name: 'Rückgängig', exact: true }).isDisabled(),
    redo: await dom.root.getByRole('button', { name: 'Wiederholen', exact: true }).isDisabled(),
    tools: await dom.tools.getByRole('button').count(),
  };
}

/**
 * Searches for each entry in turn and holds what a search is: it OPENS the window that holds the target – and only that one –,
 * brings up the tab, outlines the target and has it on screen and visible; it presses nothing and puts the focus on no control
 * of the workspace. Each outline is waited out before the next search (it would stand for a later one otherwise).
 */
async function walk(page: Page, cases: Landing[]) {
  const dom = camDom(page);
  for (const c of cases) {
    // where the focus is when the search is opened – nowhere (a control this test tapped before has it let go of: a window that was
    // just put away would leave it on its hidden close button for a frame): the search gives it back there and puts it on no
    // control of its own
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      (window as unknown as { __focus: Element | null }).__focus = document.activeElement;
      (window as unknown as { __focusName: string }).__focusName =
        document.activeElement?.outerHTML.slice(0, 120) ?? 'none';
    });
    await find(page, c.query, c.title, 'Zeichnen/CAM');
    const place = await landed(page, c.anchor);
    await expect(place, `${c.query}: the target is visible`).toBeVisible();
    if (c.window) {
      await expect(page.getByTestId(c.window), `${c.query}: the window is open`).toBeVisible();
      for (const other of WINDOWS.filter((w) => w !== c.window)) {
        await expect(page.getByTestId(other), `${c.query}: ${other} is closed`).toBeHidden();
      }
      // the target is in that window (or is the window itself)
      await expect(
        place.locator(`xpath=ancestor-or-self::*[@data-testid="${c.window}"]`),
        `${c.query}: the target lies in ${c.window}`,
      ).toHaveCount(1);
    }
    if (c.tab) {
      const button = dom.propsDrawer.getByRole('button', {
        name: c.tab === 'part' ? 'Teil' : 'Zeichnung',
        exact: true,
      });
      await expect(button, `${c.query}: the tab is up`).toHaveAttribute('aria-pressed', 'true');
      await expect(dom.propsDrawer.getByTestId(`cam-props-${c.tab}`)).toBeVisible();
    }
    // the focus is where it was: the target did not take it, and neither did anything in the window that was opened for it
    const stayed = await page.evaluate(
      () => document.activeElement === (window as unknown as { __focus: Element | null }).__focus,
    );
    expect(
      stayed,
      `${c.query}: the focus stays where it was (${await page.evaluate(
        () =>
          `${(window as unknown as { __focusName: string }).__focusName} → ${document.activeElement?.outerHTML.slice(0, 120)}`,
      )})`,
    ).toBe(true);
    // a menu the search opened for its target (the strip's "Anzeigen", the flyout of the more shapes) is put away again – by a
    // tap of this test, whose focus is let go of at once (the next search must find it where this test's own tap is not)
    for (const menu of ['cam-display-button', 'cam-more']) {
      const trigger = dom.root.getByTestId(menu);
      if ((await trigger.count()) > 0 && (await trigger.getAttribute('aria-expanded')) === 'true') {
        await trigger.click();
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      }
    }
    await expect(
      page.locator(`[data-find~="${c.anchor}"]`),
      `${c.query}: the outline fades`,
    ).not.toHaveClass(/found/);
  }
}

test('the search walks the table with nothing drawn: each entry lands where it is – in its window, the tab up – and the ones of a part end on the sentence', async ({
  page,
}) => {
  // about 40 s of the budget in both projects: the outline fades before each of the searches
  test.slow();
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await openCam(page);
  const before = await fingerprint(page);
  const sentBefore = await sent(page);
  await walk(page, [
    // the entries of a part end on the sentence of the hint line, the stop that is there with nothing drawn
    { query: 'Mehrfachauswahl', title: 'Mehrere Teile wählen / Rahmen', anchor: 'cam-frame' },
    { query: 'Alles auswählen', title: 'Alles auswählen', anchor: 'cam-frame' },
    { query: 'Gruppieren', title: 'Gruppieren', anchor: 'cam-frame' },
    // the switches and tools of the strip and the column are there with nothing drawn
    { query: 'einrasten', title: 'Fangen', anchor: 'cam-snap' },
    { query: 'Abstände zeigen', title: 'Abstände zeigen', anchor: 'cam-gaps' },
    // the third switch of that menu (Stage 4): its own words, never the zero's ("Nullpunkt" and "Bezugspunkt" are in Einrichten's entries)
    {
      query: 'Bezugspunkt der Zeichnung',
      title: 'Bezugspunkt der Zeichnung',
      anchor: 'cam-origin',
    },
    { query: 'messen in der zeichnung', title: 'Messen', anchor: 'cam-measure' },
    { query: 'G-Code erzeugen', title: 'G-Code erzeugen', anchor: 'cam-hand-over' },
    { query: 'ellipse', title: 'Ellipse', anchor: 'shape-ellipse' },
    // the three windows by their names
    { query: 'Teile', title: 'Teile', anchor: 'cam-how', window: 'cam-parts-drawer' },
    { query: 'Probleme', title: 'Probleme', anchor: 'cam-done', window: 'cam-problems-window' },
    {
      query: 'Eigenschaften',
      title: 'Eigenschaften',
      anchor: 'cam-props',
      window: 'cam-props-window',
    },
    // the drawing's own values: the tab "Zeichnung" is brought up, a folded card unfolded
    {
      query: 'standard frästiefe',
      title: 'Standard-Frästiefe (mm)',
      anchor: 'cam-default-depth',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    // (the card of the colours is there where a part is: with nothing drawn the chain ends on the window itself)
    { query: 'farbgruppen', title: 'Farbgruppen', anchor: 'cam-props', window: 'cam-props-window' },
    {
      query: 'ecken meiden',
      title: 'Ecken meiden',
      anchor: 'cam-avoid-default',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    {
      query: 'fahrwege kürzen',
      title: 'Fahrwege kürzen',
      anchor: 'cam-route',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    {
      query: 'von beiden seiten',
      title: 'Von beiden Seiten fräsen',
      anchor: 'cam-sides',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    {
      query: 'projekt speichern',
      title: 'Projekt speichern',
      anchor: 'project-save',
      window: 'cam-props-window',
      tab: 'drawing',
    },
  ]);
  // nothing was drawn, switched or sent by going to any of them
  await closeDrawers(page);
  expect(await fingerprint(page)).toEqual(before);
  await expect(camDom(page).hint).toHaveAttribute('data-kind', 'empty');
  expect(await sent(page)).toEqual(sentBefore);
});

test('the search walks the table with a part: the entries of a part land in the tab "Teil", the list in the window "Teile", and what a part does not have ends on the sentence', async ({
  page,
}) => {
  test.slow();
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await closeDrawers(page);
  const before = await fingerprint(page);
  const sentBefore = await sent(page);
  const mine = { window: 'cam-props-window', tab: 'part' } as const;
  await walk(page, [
    // the field of the depth is in the bar; the kind too
    { query: 'bearbeitungstiefe', title: 'Frästiefe', anchor: 'cam-depth' },
    // the entries of the selection: the window's tab "Teil"
    { query: 'Alles auswählen', title: 'Alles auswählen', anchor: 'cam-select-all', ...mine },
    { query: 'Auswahl umkehren', title: 'Auswahl umkehren', anchor: 'cam-invert', ...mine },
    // (the word of the tile that "Raster" replaced still finds it)
    { query: 'lochraster', title: 'Raster', anchor: 'cam-raster', ...mine },
    { query: 'schnittfolge', title: 'Reihenfolge', anchor: 'cam-order', ...mine },
    { query: 'farbe zuweisen', title: 'Farbe', anchor: 'cam-color', ...mine },
    { query: 'haltestege', title: 'Haltestege', anchor: 'cam-tabs-open', ...mine },
    { query: 'ecken einzeln', title: 'Ecken einzeln', anchor: 'cam-radii', ...mine },
    // a plate has no way in and no hole to drill, and one part cannot be grouped or aligned: the chain ends on the sentence
    { query: 'eintauchen', title: 'Eintauchen', anchor: 'cam-frame' },
    { query: 'spanbrechen', title: 'Spanbrechen (mm)', anchor: 'cam-frame' },
    { query: 'gruppieren', title: 'Gruppieren', anchor: 'cam-frame' },
    { query: 'linksbündig', title: 'Ausrichten und verteilen', anchor: 'cam-frame' },
    // the drawing's own values stay on their tab even with a part selected
    {
      query: 'standard frästiefe',
      title: 'Standard-Frästiefe (mm)',
      anchor: 'cam-default-depth',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    // the card of the colours is there with a part (folded, unfolded for the search) – and the next entry of a part brings the
    // tab "Teil" back up
    {
      query: 'tiefe je farbe',
      title: 'Farbgruppen',
      anchor: 'cam-colors',
      window: 'cam-props-window',
      tab: 'drawing',
    },
    { query: 'Auswahl umkehren', title: 'Auswahl umkehren', anchor: 'cam-invert', ...mine },
    // the list: its rows exist while its window is open – closed, the search ends on the window and opens it
    {
      query: 'ausblenden',
      title: 'Teil ausblenden',
      anchor: 'cam-how',
      window: 'cam-parts-drawer',
    },
  ]);
  await closeDrawers(page);
  expect(await fingerprint(page)).toEqual(before);
  expect(await sent(page)).toEqual(sentBefore);
  // (the one thing that shows: "Raster" was unfolded for the search, which opens its draft – the ghosts of two pieces on the
  // table, dashed, and nothing made of them: the undo is as closed as it was)
  await expect(page.getByTestId('table-view')).toHaveAttribute('data-drawing-preview', /"count":2/);
  // the part is still there as it was: one row, selected, outside (the search turned nothing)
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(1);
  await closeDrawers(page);
});

test('the search walks the table with a pocket and with two parts: the way in, the order, grouping, aligning, nesting – each in its window; the eye of a part once the list is open', async ({
  page,
}) => {
  test.slow();
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '30' });
  await (await partKind(page, 1)).selectOption({ label: 'Tasche' });
  const mine = { window: 'cam-props-window', tab: 'part' } as const;
  await walk(page, [
    // a pocket selected alone: its way in and the width of the hole are in its tab (the fold unfolds)
    { query: 'eintauchen', title: 'Eintauchen', anchor: 'cam-path-entry', ...mine },
    { query: 'helix', title: 'Lochbreite der Helix (mm)', anchor: 'cam-path-entry', ...mine },
    // …and the way it is cleared (rings or spiral) has its own row in the same fold
    { query: 'ausräumen', title: 'Ausräumen', anchor: 'cam-path-strategy', ...mine },
  ]);
  // (a pocket is entered the automatic way until another is chosen)
  await expect(page.getByTestId('cam-entry-auto')).toHaveAttribute('aria-pressed', 'true');
  // …and a hole: the step of the drilling
  await (await partKind(page, 1)).selectOption({ label: 'Bohren' });
  await walk(page, [
    { query: 'spanbrechen', title: 'Spanbrechen (mm)', anchor: 'cam-path-peck', ...mine },
  ]);
  // two parts, both selected: grouping, aligning, nesting (in the fold of aligning)
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
  });
  await selectEverything(page);
  await walk(page, [
    // two parts selected: the card "Auswahl" has the switch of the tabs and the cutter – the search lands on ITS rows (outlined, in view,
    // nothing pressed, no focus taken: `walk` holds all of it)
    { query: 'haltestege', title: 'Haltestege', anchor: 'cam-tabs-open', ...mine },
    {
      query: 'werkzeug eines teils',
      title: 'Werkzeug eines Teils',
      anchor: 'cam-part-tool',
      ...mine,
    },
    { query: 'gruppieren', title: 'Gruppieren', anchor: 'cam-group', ...mine },
    { query: 'linksbündig', title: 'Ausrichten und verteilen', anchor: 'cam-align', ...mine },
    { query: 'verschachteln', title: 'Verschachteln', anchor: 'cam-nest', ...mine },
  ]);
  // (both anchors are the card's: the one "Haltestege" and the one "Werkzeug" of the two parts – no block of a single part is in the page)
  const card = camDom(page).propsDrawer.getByTestId('cam-selection-options');
  await expect(card.locator('[data-find~="cam-tabs-open"]')).toHaveCount(1);
  await expect(card.locator('[data-find~="cam-part-tool"]')).toHaveCount(1);
  await expect(camDom(page).propsDrawer.locator('[data-find~="cam-tabs-open"]')).toHaveCount(1);
  await expect(camDom(page).propsDrawer.locator('[data-find~="cam-part-tool"]')).toHaveCount(1);
  // with the list open the eye of a part is the target itself – outlined, not pressed (the part stays shown)
  await openParts(page);
  const eyes = camDom(page).partsDrawer.getByTestId('cam-eye');
  await expect(eyes).toHaveCount(2);
  await find(page, 'ausblenden', 'Teil ausblenden', 'Zeichnen/CAM');
  await expect(eyes.first()).toHaveClass(/found/);
  await expect(eyes.first()).toHaveAccessibleName('Teil 1 ausblenden');
  await expect(
    camDom(page).partsDrawer.getByRole('button', { name: 'Teil 1 einblenden' }),
  ).toHaveCount(0);
});

test('the search walks the rest of the table: the tools of the column and the flyout of the more shapes, the bar, the stops of a part, the way into the list, the drawing tab – all by their names', async ({
  page,
}) => {
  test.slow();
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await closeDrawers(page);
  const before = await fingerprint(page);
  const sentBefore = await sent(page);
  const mine = { window: 'cam-props-window', tab: 'part' } as const;
  const drawing = { window: 'cam-props-window', tab: 'drawing' } as const;
  await walk(page, [
    // the column: the tools by their names (a tap on a tile would put a shape on the table: the search only shows it), the flyout
    // of the four more shapes opens for the ones inside it, and for its own button
    { query: 'kreis', title: 'Kreis', anchor: 'shape-circle' },
    { query: 'langloch', title: 'Langloch', anchor: 'shape-slot' },
    { query: 'beschriftung text', title: 'Text', anchor: 'shape-text' },
    { query: 'svg', title: 'Datei (DXF, SVG)', anchor: 'shape-file' },
    { query: 'weitere formen', title: 'Weitere Formen', anchor: 'cam-more' },
    { query: 'stern', title: 'Stern', anchor: 'shape-star' },
    { query: 'zahnrad', title: 'Zahnrad', anchor: 'shape-gear' },
    { query: 'spirale', title: 'Spirale', anchor: 'shape-spiral' },
    { query: 'projekt öffnen', title: 'Projekt öffnen …', anchor: 'project-open' },
    // the bar: undo and the kind of cut
    { query: 'rückgängig', title: 'Rückgängig', anchor: 'cam-undo' },
    { query: 'art des schnitts', title: 'Bearbeitung (Art des Schnitts)', anchor: 'cam-kind' },
    // the tabs of a part (the panel is open on demand: the search ends on the button that opens it), the cutter of the part, the
    // order (reset) – the tab "Teil"
    { query: 'stege setzen', title: 'Stege setzen', anchor: 'cam-tabs-open', ...mine },
    {
      query: 'gleichmäßig verteilen',
      title: 'Gleichmäßig verteilen',
      anchor: 'cam-tabs-open',
      ...mine,
    },
    {
      query: 'werkzeug eines teils',
      title: 'Werkzeug eines Teils',
      anchor: 'cam-part-tool',
      ...mine,
    },
    // one part has nothing to ungroup or distribute: the sentence
    { query: 'gruppierung aufheben', title: 'Gruppierung aufheben', anchor: 'cam-frame' },
    { query: 'verteilen', title: 'Verteilen', anchor: 'cam-frame' },
    // the drawing tab: its folded "Erweitert" and the series
    { query: 'erweitert', title: 'Erweitert', anchor: 'cam-advanced', ...drawing },
    { query: 'serie', title: 'Serie: auf Rohlinge verteilen', anchor: 'series', ...drawing },
    // the eye lives in the list: closed, the search ends on the window; "Alle einblenden" with nothing hidden does the same
    {
      query: 'alle einblenden',
      title: 'Alle einblenden',
      anchor: 'cam-how',
      window: 'cam-parts-drawer',
    },
  ]);
  await closeDrawers(page);
  expect(await fingerprint(page)).toEqual(before);
  expect(await sent(page)).toEqual(sentBefore);
  // the drawing is as it was: one part, no step of undo, no tool of the column pressed
  await expect((await openParts(page)).getByRole('listitem')).toHaveCount(1);
  await closeDrawers(page);
});

test('the buttons over the table are found by name – Hand and Vergrößern are outlined, nothing is pressed, no focus moves', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  // (the cluster is there with nothing drawn; each outline fades before the next search)
  const faded = (anchor: string) =>
    expect(page.locator(`[data-find~="${anchor}"]`)).not.toHaveClass(/found/);
  const hand = page.getByTestId('view-hand');
  const zoomIn = page.getByTestId('view-zoom-in');
  const { scale } = await restingTable(page);

  await find(page, 'Hand', 'Hand', 'Zeichnen/CAM');
  await landed(page, 'view-hand');
  // shown, not switched on – and the focus is not put on it
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  await expect(hand).not.toBeFocused();
  await faded('view-hand');

  // the row says "Vergrößern"; "Verkleinern" lies next to it and is found by the same row
  await find(page, 'Verkleinern', 'Vergrößern', 'Zeichnen/CAM');
  await landed(page, 'view-zoom-in');
  await expect(zoomIn).not.toBeFocused();
  await faded('view-zoom-in');

  // nothing was pressed: the view lies as it did, the hand is off
  expect((await restingTable(page)).scale).toBe(scale);
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
});

test('in the drawing its own keys go on working beside the global ones', async ({ page }) => {
  await openApp(page);
  await openCam(page);
  await tool(page, 'Rechteck').click();
  // (the list of the parts is in a window, mounted while it is open: the window stays open beside the picture for the count – the
  // keys do not care, no window is a dialog)
  const parts = (await openParts(page)).locator('li');
  await expect(parts).toHaveCount(1);
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  // Ctrl+D duplicates (the drawing), D alone is a global view key: no key means two things.
  await page.keyboard.press('Control+d');
  await expect(parts).toHaveCount(2);
  await page.keyboard.press('d');
  // The drawing workspace has no other views of the stage: the table stays, nothing is duplicated.
  await expect(page.getByTestId('table-view')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Ansicht der Bühne' })).toHaveCount(0);
  await expect(parts).toHaveCount(2);
  await page.keyboard.press('t');
  // While the search is open, the keys of the drawing rest: Entf deletes text, not the part.
  await page.keyboard.press('Control+k');
  await input(page).fill('ab');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');
  await expect(parts).toHaveCount(2);
  // The hint that points to the overview where there is a keyboard is in the menu "Anzeigen" of the strip (it stays in the page
  // while closed).
  await expect(camDom(page).strip.getByTestId('cam-display')).toContainText(
    'Tastenkürzel: ? drücken',
  );
  await page.keyboard.press('Control+z');
  await expect(parts).toHaveCount(1);
  await closeDrawers(page);
});

test('key caps show only where a keyboard is likely', async ({ page }, info) => {
  await openApp(page);
  const caps = page.getByTestId('find-button').locator('.kbd-hint');
  if (info.project.name === 'desktop') {
    await expect(caps).toBeVisible();
    await expect(caps).toContainText('K');
  } else {
    // A touch screen: no key caps – until a key is pressed.
    await expect(caps).toBeHidden();
    await page.getByTestId('find-button').click();
    await expect(palette(page).locator('.kbd-hint').first()).toBeHidden();
    await input(page).fill('kamera');
    await expect(palette(page).locator('.kbd-hint').first()).toBeHidden();
    await page.getByRole('button', { name: 'Schließen' }).click();
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    await page.keyboard.press('2');
    await page.getByTestId('find-button').click();
    await input(page).fill('kamera');
    await expect(palette(page).locator('.kbd-hint').first()).toBeVisible();
  }
});

test('an entry that lives on the table only lands on the table – even where Einrichten opens on the live picture', async ({
  page,
}) => {
  await openDemo(page);
  for (const from of ['Start', 'Einstellungen'] as const) {
    await goTo(page, from);
    await page.getByTestId('find-button').click();
    await input(page).fill('Folgen');
    await page.keyboard.press('Enter');
    await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByRole('button', { name: 'Folgen' })).toBeVisible();
  }
});

test("a view of the stage asked for by name shows once on arrival and is not kept as Einrichten's own", async ({
  page,
}) => {
  await openDemo(page);
  // From the drawing workspace the entry leads out, to the view asked for …
  await step(page, 'cam').click();
  await expect(camDom(page).tools).toBeVisible();
  await page.getByTestId('find-button').click();
  await input(page).fill('3D');
  await page.keyboard.press('Enter');
  await expect(step(page, 'setup')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('stage-3d')).toBeVisible();
  // … and the next visit finds Einrichten as it is: on the live picture, with its tools.
  await goTo(page, 'Job');
  await goTo(page, 'Einrichten');
  await expect(page.getByTestId('tool-strip')).toBeVisible();
  await expect(page.getByTestId('stage-3d')).toHaveCount(0);
});
