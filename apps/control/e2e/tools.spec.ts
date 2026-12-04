import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  boardToWork,
  camDom,
  camRoot,
  camScroller,
  closeDrawers,
  drawnProgram,
  drawShape,
  goTo,
  hold,
  inReach,
  jobView,
  openApp,
  openCam,
  openDemo,
  openParts,
  openProblems,
  openProperties,
  partDepth,
  partKind,
  SAFETY_MIN,
  seedTools,
  selectPart,
  stripButton,
  TARGET_MIN,
} from './helpers';

/**
 * Several tools in one program, from the drawing: each part has a field for its cutter ("Werkzeug von Teil n"); where
 * parts name more than one cutter the program is one program with a tool change between them (T and M6, the cutters in
 * its header) – and with one cutter it is the program it always was. Read from the program the workspace saves, and – on
 * the simulated machine – from what each cutter really left in the board.
 *
 * LAYOUT M (Stage 3.2): the cutter field of a part is in the options block of the PROPERTIES window, tab "Teil", for the part (or the one
 * group) that is selected; the sentence of the tools (`cam-tools-summary`) and the notes (`cam-tool-notes`) are in the PROBLEMS window; the
 * hand-over is the strip's "G-Code erzeugen", and the sentence that says the demo's program lies on the table with its button is the hint line.
 *
 * Void and DELETED with Layout M (decision 11: no 800 × 600 screen, no sheet in the CAM): "the machine screen (800 × 600): the field and the summary
 * are in reach in the sheet". REWRITTEN in the new form: the field is in reach in the properties window's scroller and the summary in the
 * problems window's, at the project viewport.
 */

/** The lines of a program that change the cutter */
const changes = (text: string) => text.split('\n').filter((l) => /^T\d+ M6$/.test(l));

/** The cutter field of part `n`: the part is the one selected, the properties window shows its options (opened for it) */
async function cutter(page: Page, n: number): Promise<Locator> {
  await selectPart(camRoot(page), n);
  const win = await openProperties(page, 'part');
  return win.getByRole('combobox', { name: `Werkzeug von Teil ${n}`, exact: true });
}

/** The sentence of the tools of the program, in the problems window (opened for it); count 0 where there is none */
async function toolsSummary(page: Page): Promise<Locator> {
  return (await openProblems(page)).getByTestId('cam-tools-summary');
}

/** A plate (60 × 40, the outline) and a circle on it engraved along its line: the two parts every case starts from */
async function drawPlateAndCircle(page: Page) {
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await (await partKind(cam, 2)).selectOption('on');
  await expect(await openParts(page)).toBeVisible();
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(2);
  await closeDrawers(page);
  return cam;
}

test('a part gets a V-bit: the program has two blocks with their tool changes; back to the drawing’s tool it has one – as before', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await drawPlateAndCircle(page);
  const heights = async () =>
    (await openParts(page))
      .getByRole('listitem')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));

  // The field is in the options of every part that is cut, a full target, "wie die Zeichnung" first and chosen
  for (const n of [1, 2]) {
    const select = await cutter(page, n);
    await expect(select).toBeVisible();
    const box = (await select.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(box.width).toBeGreaterThanOrEqual(TARGET_MIN);
    await expect(select).toHaveValue('');
    await expect(select.locator('option').first()).toHaveText(
      'Wie die Zeichnung (T1 Schaftfräser 8 mm, Ø 8,0)',
    );
  }
  // A V-bit is for engraving and drilling: for the outline it is listed, closed, with the reason in its label
  const vOfOutline = (await cutter(page, 1)).locator('option[value="v1"]');
  await expect(vOfOutline).toBeDisabled();
  await expect(vOfOutline).toContainText('nur Gravur und Bohren');
  await expect((await cutter(page, 2)).locator('option[value="v1"]')).toBeEnabled();
  // A closed choice must not fade the field: it is drawn at full strength like any control (DESIGN.md §7: 4.5:1) –
  // a closed <option> is `:disabled` too, and the registry's `has-disabled` took the whole select down to 64 %
  for (const n of [1, 2]) {
    const fade = await (
      await cutter(page, n)
    ).evaluate((el) => getComputedStyle(el.closest('[data-slot="select-control"]')!).opacity);
    expect(fade, `part ${n}`).toBe('1');
  }

  // One cutter: the program as it always was – no T word, no header of tools, no summary
  const plain = await drawnProgram(page);
  expect(changes(plain)).toEqual([]);
  expect(plain).not.toMatch(/^\(T\d/m);
  await expect(await toolsSummary(page)).toHaveCount(0);

  // The V-bit for the engraved circle: the finger's place and the rows stay as they were (the select is read again straight
  // after the choice, in the window it is in – before any other window is opened)
  const still = await heights();
  const select = await cutter(page, 2);
  const before = (await select.boundingBox())!;
  await select.selectOption('v1');
  await page.waitForTimeout(200);
  const after = (await select.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(1.5);
  await expect(await toolsSummary(page)).toBeVisible();
  for (const [i, h] of (await heights()).entries())
    expect(Math.abs(h - still[i]!)).toBeLessThan(0.5);

  // Two blocks: the engraving first (the V-bit), the outline that frees the part last (the drawing's 8 mm cutter)
  const two = await drawnProgram(page);
  expect(changes(two)).toEqual(['T4 M6', 'T1 M6']);
  expect(two).toContain('(T4 D=3 V-Fräser 60°)');
  expect(two).toContain('(T1 D=8 Schaftfräser 8 mm)');
  expect(two).toContain('S12000 M3');
  expect(two).toMatch(/F600$/m);
  const summary = await toolsSummary(page);
  await expect(summary).toContainText(
    '2 Werkzeuge in einem Programm: T4 V-Fräser 60° · T1 Schaftfräser 8 mm.',
  );
  await expect(summary).toContainText('Länge neu messen');
  // the V-bit has values of its own: no word of values; the Job room's card of the program says the tools
  await expect(camDom(page).root.getByTestId('cam-tools-values')).toHaveCount(0);

  // Back to the drawing's tool: one block, byte for byte the program of before
  await (await cutter(page, 2)).selectOption('');
  await expect(await toolsSummary(page)).toHaveCount(0);
  expect(await drawnProgram(page)).toBe(plain);
});

test('a tool list a program cannot be made from: the card says why, no program – and it is there again once fixed', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await drawPlateAndCircle(page);
  await (await cutter(page, 2)).selectOption('v1');
  await expect(await toolsSummary(page)).toBeVisible();
  // The tool list of the menu: the V-bit's number is given to a second tool (the library does not forbid it)
  await goTo(page, 'Werkzeugliste');
  const library = page.getByTestId('tool-library');
  await library
    .locator('tr', { hasText: 'Schaftfräser 6 mm' })
    .getByRole('button', { name: 'Ändern' })
    .click();
  await library.getByLabel('T-Nummer', { exact: true }).fill('4');
  await library.getByRole('button', { name: 'Speichern', exact: true }).click();
  await goTo(page, 'CAM');
  const notes = (await openProblems(page)).getByTestId('cam-tool-notes');
  await expect(notes).toContainText('Die Nummer T4 haben „V-Fräser 60°“ und „Schaftfräser 6 mm“');
  await expect(notes).toContainText('Es wird kein Programm gemacht');
  await expect(stripButton(page, 'G-Code erzeugen')).toBeDisabled();
  await expect(
    (await openProperties(page, 'drawing')).getByRole('button', { name: 'Als .nc speichern' }),
  ).toBeDisabled();
  // Fixed in the list: the program is made anew by itself – the same one
  await goTo(page, 'Werkzeugliste');
  await library
    .locator('tr', { hasText: 'Schaftfräser 6 mm' })
    .getByRole('button', { name: 'Ändern' })
    .click();
  await library.getByLabel('T-Nummer', { exact: true }).fill('3');
  await library.getByRole('button', { name: 'Speichern', exact: true }).click();
  await goTo(page, 'CAM');
  await expect((await openProblems(page)).getByTestId('cam-tool-notes')).toHaveCount(0);
  await expect(camDom(page).strip.getByTestId('cam-hand-over')).toBeEnabled();
  expect(changes(await drawnProgram(page))).toEqual(['T4 M6', 'T1 M6']);
});

test('the field and the summary are in reach – the field in the properties window, the summary in the problems window', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await drawPlateAndCircle(page);
  const select = await cutter(page, 2);
  await select.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const where = await inReach(page, select, camScroller(page));
  expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await select.selectOption('v1');
  const summary = await toolsSummary(page);
  await summary.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const said = await inReach(page, summary, camScroller(page, summary));
  expect(said.inside && said.reached, JSON.stringify(said)).toBe(true);
});

test('the entry angle of a tool is a field of the tool editor: a full target in reach, kept, shown again, refused above 90°', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  await goTo(page, 'Werkzeugliste');
  const library = page.getByTestId('tool-library');
  const open = () =>
    library
      .locator('tr', { hasText: 'Schaftfräser 6 mm' })
      .getByRole('button', { name: 'Ändern' })
      .click();
  const save = library.getByRole('button', { name: 'Speichern', exact: true });
  const angle = library.getByLabel('Eintauchwinkel (°)', { exact: true });
  const stored = () =>
    page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem('lowrider-control.tools')!) as {
            id: string;
            cutting?: { rampAngle?: number };
          }[]
        ).find((t) => t.id === 't3')?.cutting,
    );
  await open();
  await angle.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  // outside the CAM's chrome: a full target like every field of the editor, in reach of a touch (the area's own box)
  const where = await inReach(page, angle, page.locator('main.main'));
  expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  expect(where.box.height).toBeGreaterThanOrEqual(SAFETY_MIN);
  const feed = library.getByLabel('Vorschub (mm/min)', { exact: true });
  expect((await feed.boundingBox())!.height).toBeGreaterThanOrEqual(SAFETY_MIN);
  // the hint says it is one angle for the ramp and the helix
  await expect(library.getByTestId('tool-ramp-hint')).toContainText('Rampe und der Helix');
  // typed with a comma, saved, and the tool in the browser's storage has it
  await angle.fill('3,5');
  await expect(save).toBeEnabled();
  await save.click();
  expect(await stored()).toEqual({ rampAngle: 3.5 });
  // shown again
  await open();
  await expect(angle).toHaveValue('3,5');
  // refused above 90, at 0 and below: the warning and a closed button – nothing saved
  for (const bad of ['90,1', '91', '0', '-3']) {
    await angle.fill(bad);
    await expect(save, bad).toBeDisabled();
    await expect(library.getByText(/der Eintauchwinkel bis 90°/), bad).toBeVisible();
  }
  expect(await stored()).toEqual({ rampAngle: 3.5 });
  // straight down is allowed
  await angle.fill('90');
  await expect(save).toBeEnabled();
  await save.click();
  expect(await stored()).toEqual({ rampAngle: 90 });
});

interface BoardCut {
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r: number;
  z: number;
}
const boardCuts = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { lowriderSimulator: { boardCuts(): BoardCut[] } }
    ).lowriderSimulator.boardCuts(),
  );

test('on the simulated machine the two cutters cut as wide as they are: the engraving 3 mm, the outline 8 mm – the second part asks first', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openDemo(page);
  // The demo keeps its own libraries in memory: the V-bit is added in the tool list, with values of its own
  await goTo(page, 'Werkzeugliste');
  const library = page.getByTestId('tool-library');
  await library.getByRole('button', { name: 'Werkzeug hinzufügen' }).click();
  await library
    .getByRole('group', { name: 'Art' })
    .getByRole('button', { name: 'V-Nut', exact: true })
    .click();
  for (const [label, value] of Object.entries({
    'T-Nummer': '4',
    Name: 'V-Fräser 60°',
    'Durchmesser (mm)': '3',
    'Winkel (°, V-Nut/Fase)': '60',
    'Schneidenlänge (mm)': '10',
    'Drehzahl (U/min)': '12000',
    'Vorschub (mm/min)': '600',
    'Eintauchvorschub (mm/min)': '200',
    'Zustellung (mm)': '0,5',
  })) {
    await library.getByLabel(label, { exact: true }).fill(value);
  }
  await library.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(library.locator('tr', { hasText: 'V-Fräser 60°' })).toBeVisible();
  await goTo(page, 'Einstellungen', 'Verbindung');
  await page.getByTestId('simulator-card').getByRole('button', { name: '50×' }).click();
  await goTo(page, 'Job');
  const cam = await openCam(page);
  // (the drawing is empty when the workspace is opened; where it is not, the parts window has the way to empty it)
  await openParts(page);
  const clear = cam.getByRole('button', { name: 'Zeichnung leeren' });
  if ((await clear.count()) > 0) await clear.click();
  // A 120 × 60 plate at 60/60, cut out 3 mm deep, with a circle Ø 20 on it at 90/90 engraved with the V-bit
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '120',
    'Höhe (mm)': '60',
    'X links (mm)': '60',
    'Y unten (mm)': '60',
  });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '90', 'Y Mitte (mm)': '90' });
  await (await partKind(cam, 2)).selectOption('on');
  await (await partDepth(cam, 1)).fill('3');
  // (the tool the app made has an id of its own: the field is told by what it says)
  await (await cutter(page, 2)).selectOption({ label: 'T4 V-Fräser 60° (Ø 3,0)' });
  // The demo's own program lies on the table: the drawing goes there on the tap of the hint line (and not before)
  await camDom(page).hint.getByTestId('cam-show-drawing').click();
  const program = await drawnProgram(page);
  expect(changes(program)).toEqual(['T4 M6', 'T1 M6']);

  await stripButton(page, 'G-Code erzeugen').click();
  await expect(page.getByTestId('job-name')).toContainText('demo-schild.nc');
  // The job card names the cutters, the first one (the V-bit) first
  await jobView(page, 'Fertigen');
  await expect(page.getByTestId('run-parts')).toContainText('Teil 2 · T1');

  // Part 1: the engraving with the V-bit
  // (the first part follows no change: nothing is asked; at 50× it is done before a poll could see it run)
  await hold(page, /Teil 1\/2 starten \(T4\)/, 1300);
  await expect(page.getByTestId('start-confirm')).toHaveCount(0);
  const change = page.getByTestId('tool-change');
  await expect(change).toContainText('T1', { timeout: 90_000 });
  // Part 2 asks before it starts: is the length of the new cutter measured? (the second hold is the answer)
  await goTo(page, 'Fräsen');
  const goOn = change.getByRole('button', { name: /Teil 2\/2 starten/ });
  await expect(goOn).toBeEnabled();
  await hold(page, /Teil 2\/2 starten \(T1\)/, 1300);
  const asking = page.getByTestId('start-confirm');
  await expect(asking).toContainText('Werkzeug gewechselt – Länge neu gemessen?');
  await hold(page, /Trotzdem starten/, 1300);
  await expect(page.getByTestId('run-summary')).toBeVisible({ timeout: 120_000 });

  // What was cut: along the circle (10 mm round 90/90) the 3 mm cutter's width, elsewhere – the outline – the 8 mm one's
  const cuts = await boardCuts(page);
  const near = (c: BoardCut) =>
    [boardToWork(c.x, c.y), ...(c.x2 === undefined ? [] : [boardToWork(c.x2, c.y2!)])].every(
      (p) => Math.abs(Math.hypot(p.x - 90, p.y - 90) - 10) < 0.6,
    );
  const engraved = cuts.filter(near);
  const outline = cuts.filter((c) => !near(c));
  expect(engraved.length).toBeGreaterThan(8);
  expect(outline.length).toBeGreaterThan(8);
  expect(new Set(engraved.map((c) => c.r))).toEqual(new Set([1.5]));
  expect(new Set(outline.map((c) => c.r))).toEqual(new Set([4]));
});
