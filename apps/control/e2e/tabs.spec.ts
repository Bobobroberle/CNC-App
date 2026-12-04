import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camScroller,
  closeDrawers,
  drawnProgram,
  drawShape,
  drawThreePlates,
  field,
  inReach,
  onStage,
  openApp,
  openCam,
  openParts,
  openProperties,
  rested,
  restingTable,
  tableSpot,
  TARGET_MIN,
} from './helpers';

/**
 * The holding tabs of a part ("Haltestege"): drawn on the table where they stand, with values of their
 * own, spread evenly or put by hand with a finger – and the program lifts the cutter at exactly those
 * places. The table shows them in `data-drawing-tabs`: per part its sites (contour, fraction of its line,
 * place, width, number in the part's own list).
 *
 * LAYOUT M (Stage 3.2): the switch "Haltestege" and the button "Stege einstellen" are no longer in the rows of the list – they are
 * the options block of the PROPERTIES window, tab "Teil" (`openProperties`), and only for the ONE part (or the one group) that is
 * selected; the panel of the tabs (`cam-tabs`) opens under them on demand and is brought into view in the window's scroller. The
 * rows of the PARTS window are lean (`openParts`). One window at a time, and a window over the table takes the taps that land on
 * it, so `closeDrawers` comes before a gesture on the table (putting tabs by hand is a state of the store: the window can be
 * away while it lasts). The drawing's own values (`Erweitert`, the defaults of the tabs) are on the tab "Zeichnung".
 *
 * Void and DELETED with Layout M (decision 11: no 800 × 600 screen, no sheet in the CAM): "the same on the machine screen (800 × 600),
 * in the sheet at its largest". REWRITTEN in the new form: "the panel of the tabs opens on demand only: nothing that selects changes
 * the height of a row" (the rows are those of the parts window; every row had the button before, now only the one selected part has
 * it), '"Stege einstellen" and the box of the tabs keep their place under the finger' (re-measured in the properties window: the
 * box's row does not move when the panel opens or the box is toggled), "a panel opened low in the list is brought into view" (the
 * scroller is the window's body).
 */

interface Site {
  c: number;
  u: number;
  x: number;
  y: number;
  w: number;
  index: number;
}
interface Marks {
  item: number;
  selected: boolean;
  sites: Site[];
}

const marks = async (page: Page): Promise<Marks[]> =>
  JSON.parse((await page.getByTestId('table-view').getAttribute('data-drawing-tabs')) ?? '[]');
/** The sites of the (one) part, in the order of its line */
const sites = async (page: Page) => (await marks(page))[0]?.sites ?? [];
const xy = (list: Site[]) => list.map((s) => [s.x, s.y]);

/**
 * Where the cutter is lifted over a tab in a program: from where it goes up to the height of the tabs
 * to where it comes down again. Of a cut 6 deep in one pass with tabs 2 high that is z −4.
 */
function lifts(program: string, z = -4) {
  let x = 0;
  let y = 0;
  let at = 0;
  let from: number[] = [];
  const out: { from: number[]; to: number[] }[] = [];
  for (const line of program.split('\n')) {
    const m = /^(?:G[01]\s+)?((?:[XYZ]-?\d+(?:\.\d+)?\s*)+)(?:F\d+)?$/.exec(line);
    if (!m) continue;
    const was = at;
    for (const word of m[1]!.trim().split(/\s+/)) {
      const v = Number(word.slice(1));
      if (word[0] === 'X') x = v;
      else if (word[0] === 'Y') y = v;
      else at = v;
    }
    if (at === z && was !== z) from = [x, y];
    else if (was === z && at !== z) out.push({ from, to: [x, y] });
  }
  return out;
}

/** One straight cutter path along the lower side lifts around the tab at x: its middle is the tab's */
const liftsAt = (program: string, x: number) =>
  lifts(program).filter(
    (l) =>
      Math.abs(l.from[1]! - l.to[1]!) < 1e-6 &&
      l.from[1]! < 0 &&
      Math.abs((l.from[0]! + l.to[0]!) / 2 - x) < 0.6,
  );

/** The properties window on its tab "Teil" – where the options block (`Haltestege`, `Stege einstellen`) and the panel of the tabs live */
const partTab = (page: Page) => openProperties(page, 'part');
/** The panel of the tabs of the selected part (it is in the page whether or not the window is open) */
const tabsPanel = (page: Page) => camDom(page).propsDrawer.getByTestId('cam-tabs');

/**
 * The drawing's own settings that these cases need: the cutting depth of one pass as deep as the part – a single pass, so that
 * the tabs stand at one height –, and a plunge that is straight. They are on the tab "Zeichnung", under "Erweitert".
 */
async function onePassStraight(page: Page) {
  const drawing = await openProperties(page, 'drawing');
  await drawing.getByText('Erweitert', { exact: true }).click();
  await (await field(page, 'Zustellung je Durchgang (mm)')).fill('6');
  await (await field(page, 'Rampe (°, 90 = senkrecht)')).fill('90');
}

test('shows the tabs on the table, in their width, and takes values of their own per part', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  // A 100 × 60 plate: cut outside, tabs on – the drawing's defaults are four of 6 mm
  await drawShape(page, 'Rechteck');
  await restingTable(page);
  await expect.poll(async () => (await sites(page)).length).toBe(4);
  const [mark] = await marks(page);
  expect(mark!.selected).toBe(true);
  // 320 mm round: at 40, 120, 200 and 280 – the middle of each quarter
  expect(xy(mark!.sites)).toEqual([
    [40, 0],
    [100, 20],
    [60, 60],
    [0, 40],
  ]);
  expect(mark!.sites.map((s) => s.w)).toEqual([6, 6, 6, 6]);
  // The sites of an automatic part have no place in a list of their own
  expect(mark!.sites.map((s) => s.index)).toEqual([-1, -1, -1, -1]);

  // The panel of this part opens on demand – the part is selected and has tabs, and still nothing opened by itself
  // (the button is there, so a panel that is not is no vacuous count)
  const win = await partTab(page);
  const panel = tabsPanel(page);
  const openIt = win.getByTestId('cam-tabs-open');
  await expect(openIt).toHaveCount(1);
  await expect(panel).toHaveCount(0);
  expect((await openIt.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await openIt.click();
  // The panel of this part: automatic, with the drawing's values shown as what an empty field takes
  await expect(panel).toBeVisible();
  expect((await panel.getByTestId('cam-tabs-close').boundingBox())!.height).toBeGreaterThanOrEqual(
    TARGET_MIN,
  );
  await expect(panel.getByRole('button', { name: 'Automatisch' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const count = panel.getByRole('textbox', { name: /^Anzahl/ });
  const width = panel.getByRole('textbox', { name: /^Stegbreite/ });
  const height = panel.getByRole('textbox', { name: /^Steghöhe/ });
  await expect(count).toHaveAttribute('placeholder', '4');
  await expect(width).toHaveAttribute('placeholder', '6');
  await expect(height).toHaveAttribute('placeholder', '2');
  await expect(count).toHaveValue('');
  // Every control is a touch target
  for (const control of [count, width, height, panel.getByRole('button', { name: 'Von Hand' })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }

  // Two tabs, 10 mm wide: at a quarter and three quarters of the line
  await count.fill('2');
  await width.fill('10');
  await expect
    .poll(async () => xy(await sites(page)))
    .toEqual([
      [80, 0],
      [20, 60],
    ]);
  expect((await sites(page)).map((s) => s.w)).toEqual([10, 10]);
  // A value that differs from the drawing's says so, beside its label
  await expect(panel.getByText(/Weicht von der Empfehlung ab/).first()).toBeAttached();
  // Beyond what a tab can be, the field comes back with the number it took
  await width.fill('500');
  await expect(width).toHaveValue('100');
  await width.fill('10');
  await expect.poll(async () => (await sites(page))[0]?.w).toBe(10);

  // The program lifts the cutter there – and only there (a single pass and a straight plunge, so the
  // tabs stand at one height)
  await onePassStraight(page);
  await expect(table).toHaveAttribute('data-drawing-tabs', /"w":10/);
  const program = await drawnProgram(page);
  expect(lifts(program)).toHaveLength(2);
  expect(liftsAt(program, 80)).toHaveLength(1);
  // …and the width the cutter lifts over is the tab and the cutter: 10 mm and its diameter
  const [lift] = liftsAt(program, 80);
  expect(Math.abs(lift!.to[0]! - lift!.from[0]!)).toBeGreaterThan(10);

  // The defaults under "Erweitert" are named as such; an empty field takes them again
  await expect(await field(page, 'Standard-Stegbreite (mm)')).toHaveValue('6');
  await partTab(page);
  await count.fill('');
  await width.fill('');
  await expect.poll(async () => (await sites(page)).length).toBe(4);
  expect((await sites(page)).map((s) => s.w)).toEqual([6, 6, 6, 6]);

  // The box of the part is the switch: off, the tabs and their panel are gone
  await win.getByRole('checkbox', { name: 'Haltestege' }).first().uncheck();
  await expect(table).not.toHaveAttribute('data-drawing-tabs');
  await expect(panel).toHaveCount(0);
});

test('puts tabs by hand: a tap on the line sets one, a drag moves it along, a tap takes it away', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  const table = page.getByTestId('table-view');
  await drawShape(page, 'Rechteck');
  const win = await partTab(page);
  const panel = tabsPanel(page);
  await win.getByTestId('cam-tabs-open').click();
  await panel.getByRole('textbox', { name: /^Anzahl/ }).fill('2');
  await panel.getByRole('textbox', { name: /^Stegbreite/ }).fill('10');
  await onePassStraight(page);
  await restingTable(page);
  await expect
    .poll(async () => xy(await sites(page)))
    .toEqual([
      [80, 0],
      [20, 60],
    ]);

  // By hand: it starts from the even spread – the two tabs stay where they are, now in a list
  await partTab(page);
  await panel.getByRole('button', { name: 'Von Hand' }).click();
  await expect(panel.getByRole('button', { name: 'Von Hand' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(panel.getByRole('textbox', { name: /^Anzahl/ })).toHaveCount(0);
  expect(xy(await sites(page))).toEqual([
    [80, 0],
    [20, 60],
  ]);
  expect((await sites(page)).map((s) => s.index)).toEqual([0, 1]);
  const evenly = panel.getByRole('button', { name: 'Gleichmäßig verteilen' });
  await expect(evenly).toBeEnabled();

  // Without "Stege setzen" a finger on the table does what it did: a tap on the line adds nothing
  const place = panel.getByRole('button', { name: 'Stege setzen' });
  await expect(place).toHaveAttribute('aria-pressed', 'false');
  expect((await place.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  // (the window is put away for every gesture on the table: a window over the table takes the taps that land on it)
  await closeDrawers(page);
  const onLine = await tableSpot(page, { x: 30, y: 0 });
  expect(await onStage(page, onLine)).toBe(true);
  await page.mouse.click(onLine.x, onLine.y);
  await page.waitForTimeout(400);
  expect(await sites(page)).toHaveLength(2);
  // (the part stays selected, its handles are there)
  await expect(table).toHaveAttribute('data-drawing-frame', /.+/);

  // "Stege setzen": the part's handles step aside and the hint says how it goes
  await partTab(page);
  await place.click();
  await expect(place).toHaveAttribute('aria-pressed', 'true');
  await expect(table).toHaveAttribute('data-drawing-placing', '1');
  await expect(table).not.toHaveAttribute('data-drawing-frame');
  await expect(panel.getByTestId('cam-tabs-hint')).toContainText('Auf die Kontur tippen');
  await closeDrawers(page);

  // A tap on the line sets a tab at the nearest place
  await page.mouse.click(onLine.x, onLine.y);
  await expect.poll(async () => (await sites(page)).length).toBe(3);
  const added = (await sites(page)).find((s) => s.index === 2)!;
  expect(added.y).toBeCloseTo(0, 6);
  expect(Math.abs(added.x - 30)).toBeLessThan(1.5);
  // A tap beside the line (inside the plate, far from it) sets none
  await page.waitForTimeout(400);
  const inside = await tableSpot(page, { x: 50, y: 30 });
  expect(await onStage(page, inside)).toBe(true);
  await page.mouse.click(inside.x, inside.y);
  await page.waitForTimeout(400);
  expect(await sites(page)).toHaveLength(3);

  // A drag along the line moves the tab; it stays on the line, and the whole drag is one step
  const from = await tableSpot(page, { x: added.x, y: added.y });
  const to = await tableSpot(page, { x: 55, y: 0 });
  expect(await onStage(page, to)).toBe(true);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 20, { steps: 8 });
  // While the finger is down the picture follows it (the toolpath waits)
  await expect
    .poll(async () => (await sites(page)).find((s) => s.index === 2)!.x)
    .toBeGreaterThan(40);
  await page.mouse.up();
  const moved = await rested(page, async () => (await sites(page)).find((s) => s.index === 2)!);
  expect(moved.y).toBeCloseTo(0, 6);
  // The finger went 25 mm; the part of the way it moved while still inside the tap slop does not count
  // (the view's gesture layer starts the drag where the finger left it), so it lands a little short
  expect(moved.x).toBeGreaterThan(45);
  expect(moved.x).toBeLessThanOrEqual(55.5);
  expect(moved.u).toBeCloseTo(moved.x / 320, 3);

  // The program lifts at the places that stand there now
  const program = await drawnProgram(page);
  expect(lifts(program)).toHaveLength(3);
  expect(liftsAt(program, 80)).toHaveLength(1);
  expect(liftsAt(program, moved.x)).toHaveLength(1);

  // One step back: the tab is where it was set
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect
    .poll(async () => Math.abs((await sites(page)).find((s) => s.index === 2)!.x - added.x))
    .toBeLessThan(0.01);
  await cam.getByRole('button', { name: 'Wiederholen' }).click();
  await expect
    .poll(async () => Math.abs((await sites(page)).find((s) => s.index === 2)!.x - moved.x))
    .toBeLessThan(0.01);

  // A tap on a tab takes it away
  const there = await tableSpot(page, { x: moved.x, y: 0 });
  expect(await onStage(page, there)).toBe(true);
  await page.mouse.click(there.x, there.y);
  await expect.poll(async () => (await sites(page)).length).toBe(2);
  await page.waitForTimeout(400);

  // No tab at all by hand: the warning says the part is not held – and the program has no lift
  for (const s of await sites(page)) {
    const spot = await tableSpot(page, { x: s.x, y: s.y });
    expect(await onStage(page, spot)).toBe(true);
    await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(400);
  }
  await expect.poll(async () => (await sites(page)).length).toBe(0);
  await partTab(page);
  await expect(panel.getByTestId('cam-tabs-warning')).toContainText(
    'Keine Stege gesetzt – das Teil wird nicht gehalten',
  );
  expect(lifts(await drawnProgram(page))).toHaveLength(0);
  // A tab put again takes the warning away
  await closeDrawers(page);
  await page.mouse.click(onLine.x, onLine.y);
  await expect.poll(async () => (await sites(page)).length).toBe(1);
  await partTab(page);
  await expect(panel.getByTestId('cam-tabs-warning')).toHaveCount(0);

  // "Stege setzen" off again: the handles are back. Back to automatic: the even spread, no list
  await place.click();
  await expect(table).toHaveAttribute('data-drawing-frame', /.+/);
  await expect(table).not.toHaveAttribute('data-drawing-placing');
  await evenly.click();
  await expect(panel.getByRole('button', { name: 'Automatisch' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect.poll(async () => (await sites(page)).length).toBe(2);
  expect((await sites(page)).map((s) => s.index)).toEqual([-1, -1]);
  await expect(evenly).toBeDisabled();
});

test('keeps the places of the tabs when the part is moved, and carries them into a copy and a project', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck');
  const win = await partTab(page);
  const panel = tabsPanel(page);
  await win.getByTestId('cam-tabs-open').click();
  await panel.getByRole('button', { name: 'Von Hand' }).click();
  await expect.poll(async () => (await sites(page)).length).toBe(4);
  const before = await sites(page);
  // Moved by 25 mm to the right: every tab went along
  await win.getByTestId('cam-arrange').getByLabel('X links (mm)', { exact: true }).fill('25');
  await expect
    .poll(async () => (await sites(page)).map((s) => Math.round(s.x - 25)))
    .toEqual(before.map((s) => Math.round(s.x)));
  // A copy beside it stands with its tabs by hand as well: two parts, eight tabs
  await win.getByRole('button', { name: 'Duplizieren', exact: true }).click();
  await expect.poll(async () => (await marks(page)).length).toBe(2);
  expect((await marks(page)).flatMap((m) => m.sites)).toHaveLength(8);
  expect((await marks(page)).every((m) => m.sites.every((s) => s.index >= 0))).toBe(true);
  // A project file keeps them, and opens the same
  const drawing = await openProperties(page, 'drawing');
  const saving = page.waitForEvent('download');
  await drawing.getByTestId('cam-project-save').click();
  const file = JSON.parse(readFileSync(await (await saving).path(), 'utf8'));
  expect(file.items[0].tabSpec.mode).toBe('manual');
  expect(file.items[0].tabSpec.at).toHaveLength(4);
  // (every file is the newest version: 4 – since a pocket is entered automatically; 3 since the direction of the cut was corrected)
  expect(file.version).toBe(4);
});

test('the panel of the tabs opens on demand only: nothing that selects changes the height of a row', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  const table = page.getByTestId('table-view');
  // Three plates, each with its tabs on
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '50',
    'Höhe (mm)': '10',
    'X links (mm)': '60',
    'Y unten (mm)': '100',
  });
  // the rows of the parts window (mounted while it is open): their heights, read with the window opened for it
  const rows = () => cam.getByTestId('cam-contours').getByRole('listitem');
  const heights = async () => {
    await openParts(page);
    return rows().evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  };
  await openParts(page);
  await expect(rows()).toHaveCount(3);
  const still = await heights();
  const unchanged = async (what: string) => {
    // the picture and the list follow a moment after a tap
    await page.waitForTimeout(200);
    const now = await heights();
    for (const [i, h] of now.entries()) {
      expect(Math.abs(h - still[i]!), `${what}: row ${i + 1}`).toBeLessThan(0.5);
    }
    // nothing selected opened a panel of the tabs (the properties window holds it, open or not)
    await expect(tabsPanel(page)).toHaveCount(0);
  };
  // No row has a button or a box for the tabs any more – they are the properties window's, for the one part that is selected
  await expect(rows().getByTestId('cam-tabs-open')).toHaveCount(0);
  await expect(rows().getByRole('checkbox', { name: 'Haltestege' })).toHaveCount(0);
  await unchanged('three plates drawn');

  // Drawing a fourth shape adds a row below them: the three rows above keep their height
  await drawShape(page, 'Kreis');
  const four = await heights();
  expect(four).toHaveLength(4);
  for (const i of [0, 1, 2])
    expect(Math.abs(four[i]! - still[i]!), `row ${i + 1}`).toBeLessThan(0.5);
  await cam.getByRole('button', { name: 'Kontur 4 entfernen' }).click();
  await expect(rows()).toHaveCount(3);
  await unchanged('the fourth shape removed again');

  // Selecting: the boxes of the rows, the names, everything, invert, nothing
  for (const n of [1, 2, 3]) {
    await openParts(page);
    await cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` }).click();
    await unchanged(`box ${n}`);
  }
  const arrange = (await partTab(page)).getByTestId('cam-arrange');
  await arrange.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  await unchanged('select all');
  await (await partTab(page))
    .getByTestId('cam-arrange')
    .getByRole('button', { name: 'Auswahl umkehren', exact: true })
    .click();
  await unchanged('invert');
  await openParts(page);
  await cam.getByRole('button', { name: /^2\. / }).click();
  await unchanged('name of row 2');

  // A tap on the table picks a part, Shift + tap takes another in, a frame across the table takes a set – none of it
  // changes the height of a row (there is no switch for several parts any more: Shift/Ctrl and the frame do it). The
  // parts window stays open while the gestures are made where it does not lie over the table (the first and the third plate:
  // the second lies under it): the rows are measured WHILE the finger is down too
  await restingTable(page);
  await openParts(page);
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at)).toBe(true);
    return at;
  };
  const tap = async (x: number, y: number, keys: string[] = []) => {
    const at = await spot(x, y);
    await page.waitForTimeout(400);
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  };
  await tap(20, 10);
  await expect(table).toHaveAttribute('data-drawing-selected', '0.0,0.0,40.0,20.0');
  await unchanged('a tap on the table');
  await openParts(page);
  await tap(72, 105, ['Shift']);
  await expect.poll(() => said(page)).toContain('2 Teile');
  await unchanged('a part taken in with Shift');
  // a tap beside everything lets go of the set (and with it of the handles of its frame, which would take the start of the frame)
  await openParts(page);
  await tap(20, 85);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await unchanged('a tap beside everything');
  // a frame drawn from empty table (above and to the left of the third plate, far from the selection and its handles) down
  // to the first plate – the window lies over the right of the table, so the frame stays clear of it: the plates it touches,
  // the first and the third, are what is selected on release
  await openParts(page);
  const from = await spot(5, 114);
  const across = await spot(85, 5);
  await page.waitForTimeout(400);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(across.x, across.y, { steps: 8 });
  await expect(table).toHaveAttribute('data-drawing-marquee', /.+/);
  // (the list is in the page while the finger is down: its rows are measured without a click that would end the frame)
  await page.waitForTimeout(200);
  for (const [i, h] of (
    await rows().evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  ).entries()) {
    expect(Math.abs(h - still[i]!), `a frame drawn: row ${i + 1}`).toBeLessThan(0.5);
  }
  await page.mouse.up();
  await expect.poll(() => said(page)).toContain('2 Teile');
  await unchanged('a frame over two parts, let go');

  // On demand: the button of the selected part opens its panel – the options block holds the one part that is selected
  // alone and nothing else – and the rows do not change with it
  await openParts(page);
  await cam.getByRole('button', { name: /^2\. / }).click();
  const win = await partTab(page);
  await expect(win.getByTestId('cam-tabs-open')).toHaveCount(1);
  const open = win.getByRole('button', { name: 'Stege von Teil 2 einstellen' });
  await expect(open).toHaveCount(1);
  await open.click();
  const panel = tabsPanel(page);
  await expect(panel).toHaveCount(1);
  await expect(panel).toBeVisible();
  expect(Math.abs((await heights())[1]! - still[1]!)).toBeLessThan(0.5);
  await expect(tickOf(cam, 2)).toBeChecked();
  await expect(tickOf(cam, 1)).not.toBeChecked();
  const opened = await heights();
  for (const i of [0, 1, 2]) expect(Math.abs(opened[i]! - still[i]!)).toBeLessThan(0.5);
  // Ticking another box lets go of "alone": the panel closes, and with a set of two parts there is no panel and no "Stege einstellen"
  // (the card "Auswahl" has the switch only – tabs by hand are one part's; `e2e/selection.spec.ts` holds the card)
  await cam.getByRole('checkbox', { name: 'Kontur 3 zur Auswahl' }).click();
  await unchanged('a second part taken in while a panel was open');
  await expect((await partTab(page)).getByTestId('cam-tabs-open')).toHaveCount(0);
  await openParts(page);
  await cam.getByRole('button', { name: /^2\. / }).click();
  await (await partTab(page)).getByRole('button', { name: 'Stege von Teil 2 einstellen' }).click();
  await expect(panel).toHaveCount(1);
  await panel.getByRole('button', { name: 'Haltestege von Teil 2 schließen' }).click();
  await unchanged('the panel closed by its own button');
  // The box of the tabs ticked off and on again opens the panel (the part is the one selected alone)
  await openParts(page);
  await cam.getByRole('button', { name: /^1\. / }).click();
  const tabsBox = (await partTab(page)).getByRole('checkbox', { name: 'Haltestege' });
  await tabsBox.uncheck();
  await tabsBox.check();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('aria-label', /Teil 1/);
  expect(Math.abs((await heights())[0]! - still[0]!)).toBeLessThan(0.5);
  // "Stege setzen" is in the panel: starting it keeps the panel open
  await partTab(page);
  await panel.getByRole('button', { name: 'Von Hand' }).click();
  await panel.getByRole('button', { name: 'Stege setzen' }).click();
  await expect(table).toHaveAttribute('data-drawing-placing', '1');
  await expect(panel).toHaveCount(1);
  // …and closing the panel ends putting tabs
  await panel.getByRole('button', { name: 'Haltestege von Teil 1 schließen' }).click();
  await expect(table).not.toHaveAttribute('data-drawing-placing');
  await expect(panel).toHaveCount(0);
});

const tickOf = (cam: Locator, n: number) =>
  cam.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` });
/** What the head of the properties window's card says of the selection ("2 Teile" …) – '' with nothing selected */
async function said(page: Page) {
  const win = await partTab(page);
  return (await win.getByTestId('cam-selected').allTextContents()).join('');
}

/**
 * A control in the middle of the window's scroller (its own scroll only), measured where it stands – a locator's click would
 * scroll once more by itself after the place was taken.
 */
async function centred(control: Locator) {
  await control.evaluate((el) => {
    const body = el.closest<HTMLElement>('.panel-body')!;
    const at = el.getBoundingClientRect();
    const room = body.getBoundingClientRect();
    body.scrollTop += at.top - room.top - (room.height - at.height) / 2;
  });
  await control.page().waitForTimeout(50);
  return (await control.boundingBox())!;
}

test('"Stege einstellen" and the box of the tabs keep their place under the finger – the row of the box does not move when the panel opens or the box is toggled', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  // the third plate is the part that is selected: its options are in the properties window
  const win = await partTab(page);
  const open = win.getByRole('button', { name: 'Stege von Teil 3 einstellen' });
  const box = win.getByRole('checkbox', { name: 'Haltestege' });
  // (the row is a plain box while the button is beside the switch: the word is the box's label, the button is no part of it)
  const row = box.locator('xpath=ancestor::*[contains(@class,"prop-row")][1]');
  /**
   * Taps the control where it stands (a mouse click at a measured point) and says how far the row of the box – which is
   * always there – moved: the button gives way to the panel it opens, the row it stands in must stay where it was
   */
  const tapAndMeasure = async (control: Locator) => {
    const at = await centred(control);
    const before = (await row.boundingBox())!;
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(250);
    return Math.abs((await row.boundingBox())!.y - before.y);
  };
  // "Stege einstellen": the panel opens below the row and the button goes – the row stays
  expect(await tapAndMeasure(open)).toBeLessThan(1.5);
  await expect(tabsPanel(page)).toHaveCount(1);
  // the box of the tabs, off and on again: the part's tabs go and come, and the row with the box stays where the finger put it
  expect(await tapAndMeasure(box)).toBeLessThan(1.5);
  await expect(box).not.toBeChecked();
  await expect(tabsPanel(page)).toHaveCount(0);
  expect(await tapAndMeasure(box)).toBeLessThan(1.5);
  await expect(box).toBeChecked();
  await expect(tabsPanel(page)).toHaveCount(1);
});

/**
 * "Haltestege" and "Stege einstellen" are one row: the switch's box and the button beside it. The row used to be ONE label around
 * both, whose hit area reached the button with nothing between – a tap just left of the button switched the tabs off instead of
 * opening their panel (measured by the review of Stage 3.2: the label 796–972 px, the button 972–1186). Now the row is a plain box,
 * the word is the box's label, and the button stands 8 px beyond the box with nothing between that takes a tap. Measured by
 * hit testing along the row's middle line – what a finger would reach – and by a tap in the gap.
 */
test('"Haltestege": the box and "Stege einstellen" stand 8 px apart with nothing between that takes a tap – a tap in the gap does nothing', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const win = await partTab(page);
  const box = win.getByRole('checkbox', { name: 'Haltestege' });
  const open = win.getByRole('button', { name: 'Stege von Teil 3 einstellen' });
  await open.scrollIntoViewIfNeeded();
  const scan = await box.evaluate((el) => {
    const row = el.closest('.prop-row')!;
    const button = row.querySelector<HTMLElement>('[data-testid="cam-tabs-open"]')!;
    const b = el.getBoundingClientRect();
    const o = button.getBoundingClientRect();
    const y = b.top + b.height / 2;
    let lastBox = -Infinity;
    let firstButton = Infinity;
    for (let x = Math.floor(b.left - 160); x < Math.ceil(o.right); x++) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !row.contains(hit)) continue;
      if (hit.closest('button')) firstButton = Math.min(firstButton, x);
      else if (hit.closest('label, [role="checkbox"]')) lastBox = Math.max(lastBox, x);
    }
    return {
      boxRight: b.right,
      buttonLeft: o.left,
      y,
      // the pixels between the last one that reaches the box (its label included) and the first that reaches the button
      free: firstButton - lastBox - 1,
      lastBox,
      firstButton,
    };
  });
  expect(scan.buttonLeft - scan.boxRight, JSON.stringify(scan)).toBeGreaterThanOrEqual(7.5);
  expect(
    scan.free,
    `what reaches the box ends ${scan.lastBox}, the button starts ${scan.firstButton}`,
  ).toBeGreaterThanOrEqual(7.5);
  // a tap in the middle of the gap: nothing happens – the tabs stay on, their panel stays shut
  await page.mouse.click((scan.lastBox + scan.firstButton) / 2, scan.y);
  await page.waitForTimeout(250);
  await expect(box).toBeChecked();
  await expect(tabsPanel(page)).toHaveCount(0);
  // the word is the box's label: a tap on it switches the tabs
  await win.locator('.prop-check-word').first().click();
  await expect(box).not.toBeChecked();
});

/**
 * The panel opens below its row, where the button that opened it stood – and that button is gone with the tap. A row low in the
 * window must not leave the operator with nothing to see: where the panel's head (its name and the way to close it) would lie
 * below the fold, the panel is brought into view. Measured with `inReach`: inside the box that scrolls (the window's body), and a
 * touch at its middle reaches it (`toBeVisible` cannot see a control below the fold).
 */
test('a panel opened low in the window is brought into view – the button that opened it is gone', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const win = await partTab(page);
  const scroller = camScroller(page);
  const panel = tabsPanel(page);
  const close = win.getByRole('button', { name: 'Haltestege von Teil 3 schließen' });
  // The control at the very bottom of what the window shows (the window's own scroll only – a locator's click would
  // scroll to it once more after the place was taken)
  const low = async (control: Locator) => {
    await control.evaluate((el) => {
      const body = el.closest<HTMLElement>('.panel-body')!;
      body.scrollTop += el.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + 8;
    });
    await page.waitForTimeout(50);
    const at = (await control.boundingBox())!;
    const area = (await scroller.boundingBox())!;
    expect(at.y + at.height, 'the control to tap is low in the window').toBeGreaterThan(
      area.y + area.height - 24,
    );
    return { x: at.x + 20, y: at.y + at.height / 2 };
  };
  const reached = async (what: string) => {
    await expect(panel, what).toHaveCount(1);
    // the panel is drawn and the scroll that brings it into view is made with it
    await page.waitForTimeout(250);
    const where = await inReach(page, close, scroller);
    expect(where.inside && where.reached, `${what}: ${JSON.stringify(where)}`).toBe(true);
  };

  // (a) the button of the selected part
  const spot = await low(win.getByRole('button', { name: 'Stege von Teil 3 einstellen' }));
  await page.mouse.click(spot.x, spot.y);
  await reached('the button "Stege einstellen"');
  await close.click();
  await expect(panel).toHaveCount(0);

  // (b) the box of the tabs, off and on again
  const box = win.getByRole('checkbox', { name: 'Haltestege' });
  await box.uncheck();
  await expect(panel).toHaveCount(0);
  const tick = await low(box);
  await page.mouse.click(tick.x, tick.y);
  await expect(box).toBeChecked();
  await reached('the box "Haltestege"');
});
