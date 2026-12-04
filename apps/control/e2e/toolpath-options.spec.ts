import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  camScroller,
  closeDrawers,
  drawShape,
  drawThreePlates,
  field,
  inReach,
  openApp,
  openCam,
  openParts,
  openProblems,
  openProperties,
  partKind,
  programAsFound,
  restingTable,
  selectNoParts,
  TARGET_MIN,
} from './helpers';

/**
 * The toolpath options of the drawing, set with the real controls and read from the program the workspace saves:
 * tabs kept off the corners ("Ecken meiden"), the way a pocket is entered (ramp, helix, straight), peck drilling,
 * the shorter route and the order of the cuts by hand – and a project file that an older app wrote, which is cut
 * exactly as before. What is not cut as asked is a note ("Gefräst, aber anders als gewünscht"), never a fault.
 *
 * LAYOUT M (Stage 3.2): the options of a part (the tabs' panel, "Eintauchen", "Bohren in Stufen", "Reihenfolge") are in the PROPERTIES window, tab
 * "Teil"; the drawing's own switches ("Erweitert": the corners, the shorter route) and its cutter are on the tab "Zeichnung"; the order badges are in the
 * rows of the PARTS window (mounted only while it is open); the notes "Gefräst, aber anders als gewünscht" and the red list are in the PROBLEMS
 * window. One window at a time. The program is read with `programAsFound` (the window and its tab stay as they were).
 *
 * Void and DELETED with Layout M (decision 11: no 800 × 600 screen, no sheet in the CAM): "a wish the library cannot keep, on the machine screen (800 × 600), in
 * the sheet at its largest" and "the same on the machine screen" of the options. REWRITTEN in the new form: "the options move nothing under the finger" –
 * the kind is changed in the bar (its boxes are the same before and after each kind, and now NO row of the parts window changes its height with the kind:
 * the rows are lean), the tabs panel keeps its blocks as tall in both modes in the window, the first number of the order moves no row of the parts window.
 */

const fixture = (name: string) =>
  readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), 'utf8');

/** The fold of a pocket's options: the way in and the way of clearing */
const POCKET_FOLD = 'Eintauchen und Ausräumen';

/**
 * How often the cutter goes down into the material from above (z from 0 or more to below 0): a ring cut through all depths
 * is one entry each, a spiral that is never lifted is one entry whatever its depth.
 */
function entriesInto(text: string) {
  let z = 5;
  let n = 0;
  for (const line of text.split('\n')) {
    const m = /(?:^|\s)Z(-?\d+(?:\.\d+)?)/.exec(line);
    if (!m) continue;
    const next = Number(m[1]);
    if (z >= 0 && next < 0) n++;
    z = next;
  }
  return n;
}

/** The program of the drawing as the workspace saves it (the windows stay as they were: the next locator is where it was) */
const program = (page: Page) => programAsFound(page);

/** The sites of tabs the table draws: per part its places (the same data the tests of the tabs read). */
const marks = async (page: Page): Promise<{ sites: { x: number; y: number }[] }[]> =>
  JSON.parse((await page.getByTestId('table-view').getAttribute('data-drawing-tabs')) ?? '[]');

/** Where the cutter is lifted over a tab: from where it goes up to the height of the tabs to where it comes down. */
function lifts(text: string, z = -4) {
  let x = 0;
  let y = 0;
  let at = 0;
  let from: number[] = [];
  const out: number[][] = [];
  for (const line of text.split('\n')) {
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
    else if (was === z && at !== z && (x !== from[0] || y !== from[1])) out.push([...from, x, y]);
  }
  return out;
}

/** The length of the rapid moves (G0) of a program, the first from the work zero: what "Fahrwege kürzen" is for. */
function rapidTravel(text: string) {
  let x = 0;
  let y = 0;
  let rapid = false;
  let sum = 0;
  for (const line of text.split('\n')) {
    const m = /^(G0|G1|G2|G3)?\s*((?:[XYZIJ]-?\d+(?:\.\d+)?\s*)+)(?:F\d+)?$/.exec(line.trim());
    if (!m) continue;
    if (m[1]) rapid = m[1] === 'G0';
    let nx = x;
    let ny = y;
    for (const word of m[2]!.trim().split(/\s+/)) {
      if (word[0] === 'X') nx = Number(word.slice(1));
      else if (word[0] === 'Y') ny = Number(word.slice(1));
    }
    if (rapid) sum += Math.hypot(nx - x, ny - y);
    x = nx;
    y = ny;
  }
  return sum;
}

/** The places where the cutter reaches the bottom of a hole (z −6), as "x,y", in the order of the program. */
function bottoms(text: string) {
  let x = 0;
  let y = 0;
  let z = 0;
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const m = /^(?:G[01]\s+)?((?:[XYZ]-?\d+(?:\.\d+)?\s*)+)(?:F\d+)?$/.exec(line.trim());
    if (!m) continue;
    const was = z;
    for (const word of m[1]!.trim().split(/\s+/)) {
      const v = Number(word.slice(1));
      if (word[0] === 'X') x = v;
      else if (word[0] === 'Y') y = v;
      else z = v;
    }
    if (z === -6 && was !== -6) out.push(`${x},${y}`);
  }
  return out;
}

/** Opens the drawing workspace. */
async function drawing(page: Page) {
  await openApp(page);
  return openCam(page);
}

/** The properties window on its tab "Teil" (the options of the part) */
const partTab = (page: Page) => openProperties(page, 'part');
/** The drawing's own switches and values, tab "Zeichnung": the fold "Erweitert" */
const advanced = async (page: Page) =>
  (await openProperties(page, 'drawing')).getByTestId('cam-advanced');

/** The flat 6 mm cutter of the workshop's list (the first of the list is a flat 8 mm one): the numbers below are its. */
const flat6 = async (page: Page) =>
  (await openProperties(page, 'drawing'))
    .locator('[data-find="cam-tool"] select')
    .selectOption('t3');

const setKind = async (page: Page, n: number, kind: string) =>
  (await partKind(camRoot(page), n)).selectOption({ label: kind });

/** Opens a fold of the properties window by its heading, if it is closed. */
async function unfold(fold: Locator, title: string) {
  const head = fold.getByRole('button', { name: title, exact: true });
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
}

/** The rows of the parts window (opened for it) */
async function rowsOf(page: Page) {
  await openParts(page);
  return camRoot(page).getByTestId('cam-contours').getByRole('listitem');
}
const heightsOf = async (page: Page) =>
  (await rowsOf(page)).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
/** The order badges of the rows (the parts window is opened for them) */
const badgesOf = async (page: Page) => {
  await openParts(page);
  return camRoot(page).getByTestId('cam-order-badge');
};

test('tabs off the corners: the marks on the table are the places the program lifts at – on and off, and by hand nothing moves', async ({
  page,
}) => {
  await drawing(page);
  // A 100 × 60 plate cut outside with three tabs of 6 mm: the middle one would stand on the corner (100, 60)
  await drawShape(page, 'Rechteck');
  await flat6(page);
  // one pass: the cutter is up at the height of the tabs (z −4) only where it goes over a tab
  await unfold(await advanced(page), 'Erweitert');
  await (await field(page, 'Zustellung je Durchgang (mm)')).fill('6');
  await restingTable(page);
  const win = await partTab(page);
  await win.getByRole('button', { name: 'Stege von Teil 1 einstellen' }).click();
  const panel = win.getByTestId('cam-tabs');
  await panel.getByRole('textbox', { name: /^Anzahl/ }).fill('3');
  const avoid = panel.getByRole('checkbox', { name: 'Stege von Teil 1: Ecken meiden' });
  // the drawing's default for a new drawing: on
  await expect(avoid).toBeChecked();
  await expect.poll(async () => (await marks(page))[0]?.sites.length).toBe(3);
  const on = (await marks(page))[0]!.sites;
  expect(on.some((s) => Math.abs(s.x - 100) < 1e-6 && Math.abs(s.y - 60) < 1e-6)).toBe(false);
  // the tab that would stand on the corner stands on the straight side beside it, 6 mm below the corner
  expect(on.map((s) => [s.x, s.y]).filter(([x]) => x === 100)).toEqual([[100, 54]]);
  const lifted = lifts(await program(page));
  // …and the program lifts the cutter there: along the side, up to where the cutter's arc round the corner begins
  expect(lifted).toContainEqual([103, 48, 103, 60]);
  expect(lifted.filter((l) => l[0] === 103 && l[3]! > 60.5)).toHaveLength(0);
  // (a tab on a straight side is lifted over along it: 12 mm, the tab's 6 and the cutter's 6)
  expect(lifted).toContainEqual([expect.closeTo(47.333, 2), -3, expect.closeTo(59.333, 2), -3]);

  // Off for this part: the tab is back on the corner, and the cutter is lifted over it round the corner
  await avoid.uncheck();
  await expect(avoid).not.toBeChecked();
  await expect
    .poll(async () => (await marks(page))[0]!.sites.some((s) => s.x === 100 && s.y === 60))
    .toBe(true);
  const off = lifts(await program(page));
  expect(off.filter((l) => l[0] === 103 && l[3]! > 60.5)).toHaveLength(1);
  expect(off).not.toContainEqual([103, 48, 103, 60]);
  // the part's own choice is marked, and the box is a full target high
  expect(
    (await avoid.locator('xpath=ancestor::label').boundingBox())!.height,
  ).toBeGreaterThanOrEqual(TARGET_MIN);
  await expect(panel.getByTestId('cam-tabs-avoid')).toContainText(
    'Weicht von der Empfehlung ab (an)',
  );
  await avoid.check();
  await expect.poll(async () => lifts(await program(page))).toEqual(lifted);

  // By hand the places stay where they are put: the box is closed (it is there in both modes, so nothing below it
  // moves between them) and a tab on the corner is not moved
  await panel.getByRole('button', { name: 'Von Hand' }).click();
  await expect(avoid).toBeDisabled();
  await expect(panel.getByTestId('cam-tabs-avoid')).toContainText('Von Hand gesetzte Stege');
  const before = await program(page);
  // the places by hand were seeded from the very places the cut lifts at: the program lifts where it did
  expect(lifts(before)).toEqual(lifted);
  await panel.getByRole('button', { name: 'Automatisch', exact: true }).click();
  await panel.getByRole('button', { name: 'Von Hand' }).click();
  expect(await program(page)).toBe(before);
});

test('the default of the drawing, under "Erweitert": tabs off the corners and a shorter route are on for a new drawing', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Rechteck');
  const fold = await advanced(page);
  await unfold(fold, 'Erweitert');
  const corners = fold.getByTestId('cam-avoid-default');
  const route = fold.getByTestId('cam-route');
  await expect(corners).toBeChecked();
  await expect(route).toBeChecked();
  // full targets
  for (const box of [corners, route]) {
    expect(
      (await box.locator('xpath=ancestor::label').boundingBox())!.height,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  // the default of the drawing is what a part without a choice of its own does
  await (await partTab(page)).getByRole('button', { name: 'Stege von Teil 1 einstellen' }).click();
  await (await advanced(page)).getByTestId('cam-avoid-default').uncheck();
  await expect(
    (await partTab(page))
      .getByTestId('cam-tabs')
      .getByRole('checkbox', { name: 'Stege von Teil 1: Ecken meiden' }),
  ).not.toBeChecked();
});

test('how a pocket is entered: automatic by default, then ramp, helix, straight down – and a helix that does not fit is a note, not a fault', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await flat6(page);
  await setKind(page, 1, 'Tasche');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, POCKET_FOLD);
  // the first choice is "Automatisch" and it is the default: a helix where one fits – the arcs are in the program
  await expect(fold.getByTestId('cam-entry-auto')).toHaveAttribute('aria-pressed', 'true');
  for (const other of ['ramp', 'helix', 'plunge']) {
    await expect(fold.getByTestId(`cam-entry-${other}`)).toHaveAttribute('aria-pressed', 'false');
  }
  const auto = await program(page);
  expect(auto).toMatch(/^G[23] /m);
  // every way is a full target
  for (const entry of ['auto', 'ramp', 'helix', 'plunge']) {
    expect(
      (await fold.getByTestId(`cam-entry-${entry}`).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  // the width of the hole belongs to the helix: closed, with its reason, for the automatic way (which takes its own)
  const width = fold.getByLabel('Lochbreite der Helix (mm)', { exact: true });
  await expect(width).toBeDisabled();
  await expect(fold.getByTestId('cam-helix-note')).toContainText('1,5 × Fräser');

  // Ramp: the way it always was – no arcs at all
  await fold.getByTestId('cam-entry-ramp').click();
  await expect(fold.getByTestId('cam-entry-ramp')).toHaveAttribute('aria-pressed', 'true');
  await expect(fold.getByTestId('cam-entry-note')).toContainText('Rampe');
  const ramp = await program(page);
  expect(ramp).not.toMatch(/^G[23]\b/m);
  expect(ramp).not.toBe(auto);

  // Helix: arcs in the program, a hint of what it asks of the pocket, the width of the hole with its range
  await fold.getByTestId('cam-entry-helix').click();
  await expect(fold.getByTestId('cam-entry-note')).toContainText('Helix');
  const helix = await program(page);
  expect(helix).toMatch(/^G[23] /m);
  expect(helix).not.toBe(ramp);
  await expect(width).toBeEnabled();
  await expect(width).toHaveAttribute('placeholder', '9');
  await width.fill('7');
  const narrow = await program(page);
  expect(narrow).toMatch(/^G[23] /m);
  expect(narrow).not.toBe(helix);
  await width.fill('');
  expect(await program(page)).toBe(helix);

  // Straight down: no helix, no arcs, a hint of the risk – and no angle, there is none
  await fold.getByTestId('cam-entry-plunge').click();
  await expect(fold.getByTestId('cam-entry-note')).toContainText('ganzen Breite');
  await expect(fold.getByTestId('cam-entry-angle')).toHaveCount(0);
  const plunge = await program(page);
  expect(plunge).not.toMatch(/^G[23]\b/m);
  expect(plunge).not.toBe(ramp);
  // back to the ramp: the very program of before
  await fold.getByTestId('cam-entry-ramp').click();
  expect(await program(page)).toBe(ramp);
  // and back to the first choice: the very program of the start (the choice is no state of its own)
  await fold.getByTestId('cam-entry-auto').click();
  expect(await program(page)).toBe(auto);

  // A pocket too small for the helix is cut – entered by ramp – and says so as a note, not as "not cut"
  await fold.getByTestId('cam-entry-helix').click();
  await (await field(page, 'Breite (mm)')).fill('10');
  await (await field(page, 'Höhe (mm)')).fill('10');
  const problems = await openProblems(page);
  const differences = problems.getByTestId('cam-differences');
  await expect(differences).toBeVisible();
  await expect(differences).toContainText('Gefräst, aber anders als gewünscht');
  const note = differences.getByTestId('cam-difference');
  await expect(note).toHaveCount(1);
  await expect(note).toHaveAttribute('data-code', 'helix-too-big');
  await expect(note).toContainText('Helix passt nicht in die Tasche');
  await expect(problems.getByTestId('cam-problems')).toHaveCount(0);
  // the note is not the colour of a fault: the edge is the warning's, never the destructive red
  const edges = await note.evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.borderLeft = '3px solid var(--warning)';
    document.body.append(probe);
    const warning = getComputedStyle(probe).borderLeftColor;
    probe.style.borderLeft = '3px solid var(--destructive)';
    const destructive = getComputedStyle(probe).borderLeftColor;
    probe.remove();
    return { own: getComputedStyle(el).borderLeftColor, warning, destructive };
  });
  expect(edges.own).toBe(edges.warning);
  expect(edges.own).not.toBe(edges.destructive);
  // and the pocket is there: the program is the ramp's
  expect(await program(page)).toMatch(/G1/);
  // the automatic way asks nothing of the pocket: the same small pocket says nothing at all
  await (await partTab(page)).getByTestId('cam-entry-auto').click();
  await expect((await openProblems(page)).locator('[data-code="helix-too-big"]')).toHaveCount(0);
  expect(await program(page)).toMatch(/G1/);
});

test('how a pocket is cleared: rings as ever, a spiral that does not lift – the program has fewer entries, the choice is one step of undo', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '35' });
  await flat6(page);
  await setKind(page, 1, 'Tasche');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, POCKET_FOLD);
  // rings are the default – the program of every pocket before the choice existed (a ring through all depths, the cutter up in between)
  await expect(fold.getByTestId('cam-strategy-rings')).toHaveAttribute('aria-pressed', 'true');
  await expect(fold.getByTestId('cam-strategy-spiral')).toHaveAttribute('aria-pressed', 'false');
  await expect(fold.getByTestId('cam-strategy-note')).toContainText('Ring für Ring');
  const rings = await program(page);
  expect(entriesInto(rings)).toBeGreaterThan(2);
  // every way is a full target
  for (const st of ['rings', 'spiral']) {
    expect(
      (await fold.getByTestId(`cam-strategy-${st}`).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  // the spiral: from the inside out, down in one go – the cutter goes into the material once and is never lifted between
  await fold.getByTestId('cam-strategy-spiral').click();
  await expect(fold.getByTestId('cam-strategy-spiral')).toHaveAttribute('aria-pressed', 'true');
  await expect(fold.getByTestId('cam-strategy-note')).toContainText('ohne Abheben');
  const spiral = await program(page);
  expect(spiral).not.toBe(rings);
  expect(entriesInto(spiral)).toBe(1);
  expect(entriesInto(spiral)).toBeLessThan(entriesInto(rings));
  // it is cut at all: the pocket is as deep as before and nothing is "not cut"
  expect(spiral).toMatch(/Z-6\b/);
  // with a ramp as the way in it is still one entry (the choices do not depend on each other)
  await fold.getByTestId('cam-entry-ramp').click();
  const spiralRamp = await program(page);
  expect(spiralRamp).not.toMatch(/^G[23]\b/m);
  expect(entriesInto(spiralRamp)).toBe(1);
  await fold.getByTestId('cam-entry-auto').click();
  expect(await program(page)).toBe(spiral);
  // back to rings: the very program of the start
  await fold.getByTestId('cam-strategy-rings').click();
  expect(await program(page)).toBe(rings);
  // one choice is ONE step of undo, and undo brings the choice back on the screen (the one that was not under the finger)
  await fold.getByTestId('cam-strategy-spiral').click();
  expect(await program(page)).toBe(spiral);
  await camRoot(page).getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(fold.getByTestId('cam-strategy-rings')).toHaveAttribute('aria-pressed', 'true');
  expect(await program(page)).toBe(rings);
  await camRoot(page).getByRole('button', { name: 'Wiederholen', exact: true }).click();
  await expect(fold.getByTestId('cam-strategy-spiral')).toHaveAttribute('aria-pressed', 'true');
  expect(await program(page)).toBe(spiral);
});

test('the spiral that cannot be cut says so before the program is made, and afterwards as a note – never as a fault', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '35' });
  await flat6(page);
  await setKind(page, 1, 'Tasche');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, POCKET_FOLD);
  await fold.getByTestId('cam-strategy-spiral').click();
  await expect(fold.getByTestId('cam-strategy-wide')).toHaveCount(0);
  const spiral = await program(page);
  expect(entriesInto(spiral)).toBe(1);
  // a stepover above half the cutter: the spiral is not offered by the library – the pocket is cleared in rings
  await unfold(await advanced(page), 'Erweitert');
  await (await field(page, 'Bahnabstand Tasche (%)')).fill('60');
  const wide = (await partTab(page)).getByTestId('cam-path').getByTestId('cam-strategy-wide');
  await expect(wide).toContainText('60 %');
  await expect(wide).toContainText('Ringen');
  const rings = await program(page);
  expect(entriesInto(rings)).toBeGreaterThan(1);
  // …and "Probleme" says so with the part's number, in the list of what is cut differently
  const problems = await openProblems(page);
  const note = problems.getByTestId('cam-differences').locator('[data-code="spiral-not-possible"]');
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('Kontur 1');
  await expect(problems.getByTestId('cam-problems')).toHaveCount(0);
  // with rings chosen the stepover is no concern of the choice: no warning, no note
  await (await partTab(page)).getByTestId('cam-strategy-rings').click();
  await expect((await partTab(page)).getByTestId('cam-strategy-wide')).toHaveCount(0);
  await expect((await openProblems(page)).locator('[data-code="spiral-not-possible"]')).toHaveCount(
    0,
  );
  // back to a stepover the spiral takes: the choice is as it was and cuts as a spiral again
  await (await partTab(page)).getByTestId('cam-strategy-spiral').click();
  await (await field(page, 'Bahnabstand Tasche (%)')).fill('40');
  await expect((await partTab(page)).getByTestId('cam-strategy-wide')).toHaveCount(0);
  expect(await program(page)).toBe(spiral);
});

test('the angle the notes name is the angle in force for this part: the drawing’s, as typed – not for a straight plunge', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await flat6(page);
  await setKind(page, 1, 'Tasche');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, POCKET_FOLD);
  const angle = fold.getByTestId('cam-entry-angle');
  // (the automatic way and the ramp say the angle that is set – the note above says where a short ring is steeper; a helix goes down in
  // whole turns: its angle is the steepest, not the exact one)
  await expect(angle).toHaveText('Winkel: 5° (Zeichnung, unter „Erweitert“)');
  await fold.getByTestId('cam-entry-ramp').click();
  await expect(angle).toHaveText('Winkel: 5° (Zeichnung, unter „Erweitert“)');
  await fold.getByTestId('cam-entry-helix').click();
  await expect(angle).toHaveText('Winkel: höchstens 5° (Zeichnung, unter „Erweitert“)');
  // the drawing's own field is where it is typed: the note follows it
  await unfold(await advanced(page), 'Erweitert');
  await (await field(page, 'Rampe (°, 90 = senkrecht)')).fill('8');
  await expect(angle).toHaveText('Winkel: höchstens 8° (Zeichnung, unter „Erweitert“)');
  // (the field is on the drawing's tab: back to the part's)
  await (await partTab(page)).getByTestId('cam-entry-ramp').click();
  await expect(angle).toHaveText('Winkel: 8° (Zeichnung, unter „Erweitert“)');
  // one note is on the screen at a time (the others hold their room and are hidden from the page)
  await expect(fold.getByTestId('cam-entry-note')).toHaveCount(1);
  await expect(fold.getByTestId('cam-strategy-note')).toHaveCount(1);
  await fold.getByTestId('cam-entry-plunge').click();
  await expect(fold.getByTestId('cam-entry-angle')).toHaveCount(0);
});

test('the choices of a pocket are in reach, whole, a target high and clear of each other – and the fold is as tall in every state', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '35' });
  await flat6(page);
  await setKind(page, 1, 'Tasche');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, POCKET_FOLD);
  const relative = async (testId: string) => {
    const box = (await fold.getByTestId(testId).boundingBox())!;
    const top = (await fold.boundingBox())!;
    return { y: box.y - top.y, height: box.height };
  };
  const readings: { height: number; entryY: number; strategyY: number; width: number }[] = [];
  const read = async () => {
    const f = (await fold.boundingBox())!;
    const widthField = fold.getByLabel('Lochbreite der Helix (mm)', { exact: true });
    readings.push({
      height: f.height,
      entryY: (await relative('cam-entry-auto')).y,
      strategyY: (await relative('cam-strategy-rings')).y,
      width: (await widthField.boundingBox())!.y - f.y,
    });
  };
  for (const strategy of ['rings', 'spiral']) {
    await fold.getByTestId(`cam-strategy-${strategy}`).click();
    for (const entry of ['auto', 'ramp', 'helix', 'plunge']) {
      await fold.getByTestId(`cam-entry-${entry}`).click();
      await read();
      // every segment of both choices: whole (its word not cut), a target high, in reach of a touch
      for (const id of [
        'cam-entry-auto',
        'cam-entry-ramp',
        'cam-entry-helix',
        'cam-entry-plunge',
        'cam-strategy-rings',
        'cam-strategy-spiral',
      ]) {
        const item = fold.getByTestId(id);
        await item.scrollIntoViewIfNeeded();
        const where = await inReach(page, item, camScroller(page, item));
        expect(
          where.inside && where.reached,
          `${id} ${strategy}/${entry}: ${JSON.stringify(where)}`,
        ).toBe(true);
        expect(where.box.height, id).toBeGreaterThanOrEqual(TARGET_MIN);
        expect(
          await item.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          `${id} is cut`,
        ).toBe(true);
      }
    }
  }
  // the same fold, the same places, in all eight states: nothing moves under a finger that is going to tap the next choice
  expect(readings).toHaveLength(8);
  for (const r of readings) {
    expect(Math.abs(r.height - readings[0]!.height), JSON.stringify(readings)).toBeLessThan(0.5);
    expect(Math.abs(r.entryY - readings[0]!.entryY)).toBeLessThan(0.5);
    expect(Math.abs(r.strategyY - readings[0]!.strategyY)).toBeLessThan(0.5);
    expect(Math.abs(r.width - readings[0]!.width)).toBeLessThan(0.5);
  }
  // the warning of a spiral that is not offered takes no room either
  await unfold(await advanced(page), 'Erweitert');
  await (await field(page, 'Bahnabstand Tasche (%)')).fill('60');
  await (await partTab(page)).getByTestId('cam-strategy-spiral').click();
  await expect(fold.getByTestId('cam-strategy-wide')).toBeVisible();
  const wideFold = (await fold.boundingBox())!.height;
  expect(Math.abs(wideFold - readings[0]!.height)).toBeLessThan(0.5);
  // the controls of one fold are 8 px apart where they are different controls: the way in, the width of the hole, the way of clearing
  const box = async (loc: Locator) => (await loc.boundingBox())!;
  const entry = await box(fold.getByRole('group', { name: /^Eintauchen von Teil/ }));
  const hole = await box(fold.getByLabel('Lochbreite der Helix (mm)', { exact: true }));
  const clearing = await box(fold.getByRole('group', { name: /^Ausräumen von Teil/ }));
  expect(hole.y - (entry.y + entry.height)).toBeGreaterThanOrEqual(8);
  expect(clearing.y - (hole.y + hole.height)).toBeGreaterThanOrEqual(8);
  // the segments of one choice sit side by side without overlap and within the fold
  const items = await fold.locator('[data-slot="segmented-control-item"]').all();
  for (const item of items) {
    const b = await box(item);
    const f = await box(fold);
    expect(b.x).toBeGreaterThanOrEqual(f.x - 0.5);
    expect(b.x + b.width).toBeLessThanOrEqual(f.x + f.width + 0.5);
  }
});

test('peck drilling: one go until there is a step, then in steps – and a hole larger than the cutter says so as a note', async ({
  page,
}) => {
  await drawing(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '6' });
  await flat6(page);
  await setKind(page, 1, 'Bohren');
  const fold = (await partTab(page)).getByTestId('cam-path');
  await unfold(fold, 'Bohren in Stufen');
  const straight = await program(page);
  const plunges = (text: string) => text.split('\n').filter((l) => /^(G1 )?Z-\d/.test(l)).length;
  const peck = fold.getByLabel('Spanbrechen (mm)', { exact: true });
  const retract = fold.getByLabel('Rückzug (mm)', { exact: true });
  // the retract is closed without a step, with its reason
  await expect(retract).toBeDisabled();
  await peck.fill('2');
  await expect(retract).toBeEnabled();
  const pecked = await program(page);
  expect(pecked).not.toBe(straight);
  // 6 mm deep in steps of 2: three steps, the last ending exactly at the depth
  expect(plunges(pecked)).toBeGreaterThan(plunges(straight));
  expect(pecked).toContain('Z-6');
  expect(pecked).toContain('Z-2');
  expect(pecked).toContain('Z-4');
  // chip breaking: only that far up between the steps
  await retract.fill('1');
  const breaking = await program(page);
  expect(breaking).not.toBe(pecked);
  // the fields are full targets
  for (const f of [peck, retract]) {
    expect((await f.boundingBox())!.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await peck.fill('');
  expect(await program(page)).toBe(straight);

  // A hole larger than the cutter is bored, not pecked: cut, and said as a note
  await peck.fill('2');
  await (await field(page, 'Durchmesser (mm)')).fill('20');
  const problems = await openProblems(page);
  const differences = problems.getByTestId('cam-differences');
  await expect(differences).toBeVisible();
  await expect(differences.getByTestId('cam-difference')).toHaveAttribute(
    'data-code',
    'peck-not-possible',
  );
  await expect(differences).toContainText('Bohren in Stufen geht hier nicht');
  await expect(problems.getByTestId('cam-problems')).toHaveCount(0);
});

/** Six holes whose nearest-first order is far from the shortest one, drawn by hand (centres in work coordinates). */
const HOLES = [
  [130, 50],
  [120, 130],
  [140, 70],
  [180, 120],
  [20, 130],
  [50, 30],
];

async function drawHoles(page: Page) {
  const cam = await drawing(page);
  let first = true;
  for (const [x, y] of HOLES) {
    await drawShape(page, 'Kreis', {
      'Durchmesser (mm)': '6',
      'X Mitte (mm)': String(x),
      'Y Mitte (mm)': String(y),
    });
    if (first) await flat6(page);
    first = false;
  }
  await expect(await rowsOf(page)).toHaveCount(HOLES.length);
  for (let n = 1; n <= HOLES.length; n++) await setKind(page, n, 'Bohren');
  return cam;
}

test('"Fahrwege kürzen": on for a new drawing, never more travel than without – and a drawing without it is as it was', async ({
  page,
}) => {
  await drawHoles(page);
  const fold = await advanced(page);
  await unfold(fold, 'Erweitert');
  const route = fold.getByTestId('cam-route');
  await expect(route).toBeChecked();
  await expect(fold).toContainText('nie länger als ohne');
  const short = await program(page);
  await route.uncheck();
  const nearest = await program(page);
  expect(nearest).not.toBe(short);
  // only the order changes: the same cuts, the program is not longer in rapid travel
  expect(bottoms(short).sort()).toEqual(bottoms(nearest).sort());
  expect(bottoms(short)).toHaveLength(HOLES.length);
  expect(rapidTravel(short)).toBeLessThan(rapidTravel(nearest));
  await route.check();
  expect(await program(page)).toBe(short);
});

test('the order of the cuts by hand: where a part comes, earlier and later, automatic, reset – and no row changes its height', async ({
  page,
}) => {
  const cam = await drawHoles(page);
  const still = await heightsOf(page);
  const unchanged = async (what: string) => {
    await page.waitForTimeout(200);
    const now = await heightsOf(page);
    for (const [i, h] of now.entries()) {
      expect(Math.abs(h - still[i]!), `${what}: row ${i + 1}`).toBeLessThan(0.5);
    }
  };
  // Nothing selected: nothing to say of the order
  await selectNoParts(page);
  await expect((await partTab(page)).getByTestId('cam-order')).toHaveCount(0);
  await expect(await badgesOf(page)).toHaveCount(0);

  // One part selected: "Schnitt n von 6 (Bohrungen)", read from the program that was made
  await cam.getByRole('button', { name: /^3\. / }).click();
  const fold = (await partTab(page)).getByTestId('cam-order');
  await unfold(fold, 'Reihenfolge');
  const place = fold.getByTestId('cam-order-place');
  await expect(place).toContainText(/Schnitt \d von 6 \(Bohrungen\)/);
  const was = Number(/Schnitt (\d)/.exec((await place.textContent())!)![1]);
  // the hint says what never changes
  await expect(fold).toContainText('immer erst die Bohrungen');
  // every way is a full target
  for (const id of ['earlier', 'later', 'auto']) {
    expect(
      (await fold.getByTestId(`cam-order-${id}`).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await expect(fold.getByTestId('cam-order-auto')).toBeDisabled();
  const automatic = await program(page);

  // Later: one place down, the whole rank is numbered and shows its numbers beside the names – no row grows or shrinks
  const later = fold.getByTestId('cam-order-later');
  await later.click();
  await expect(place).toContainText(`Schnitt ${was + 1} von 6`);
  await expect(await badgesOf(page)).toHaveCount(6);
  await unchanged('one place later: the numbers appear');
  const moved = await program(page);
  expect(moved).not.toBe(automatic);
  // the program holds the same cuts in another order
  expect(bottoms(moved).sort()).toEqual(bottoms(automatic).sort());
  await (await partTab(page)).getByTestId('cam-order').getByTestId('cam-order-earlier').click();
  await expect(place).toContainText(`Schnitt ${was} von 6`);
  await unchanged('and back one place');
  // Automatic: this part has no number any more (the others keep theirs)
  await (await partTab(page)).getByTestId('cam-order').getByTestId('cam-order-auto').click();
  await expect(await badgesOf(page)).toHaveCount(5);
  await unchanged('one part automatic');
  // a gap in the numbers is no wish for a later place: the five read as they are cut – 1 … 5, and no "Wunsch"
  const badges = await badgesOf(page);
  await expect(badges.filter({ hasText: 'Wunsch' })).toHaveCount(0);
  const read = (await badges.allTextContents()).map((x) => Number(/^Nr\. (\d+)/.exec(x)![1]));
  expect(read.sort()).toEqual([1, 2, 3, 4, 5]);
  // Reset: every number away
  await (await partTab(page)).getByTestId('cam-order').getByTestId('cam-order-reset').click();
  await expect(await badgesOf(page)).toHaveCount(0);
  await unchanged('every number gone');
  expect(await program(page)).toBe(automatic);
  // undo brings the numbers back in one step each
  await cam.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(await badgesOf(page)).toHaveCount(5);
  await unchanged('undo');
});

/**
 * A wish the library cannot keep, in the rows of the list: the badge says where the part is cut and what was asked for, it
 * fits the head of its row beside the eye (the name gives way), and no row changes its height.
 */
test('a wish the library cannot keep reads as it is cut – "Nr. 2 (Wunsch 1)" – a second tap is no step, and no row changes its height', async ({
  page,
}) => {
  const cam = await drawing(page);
  // an outer plate and one inside it, both cut round: whatever is wished, the inner one is cut first
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '100',
    'Höhe (mm)': '100',
    'X links (mm)': '0',
    'Y unten (mm)': '0',
  });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '20',
    'Höhe (mm)': '20',
    'X links (mm)': '30',
    'Y unten (mm)': '30',
  });
  await setKind(page, 1, 'Außen');
  await setKind(page, 2, 'Außen');
  await openParts(page);
  await cam.getByRole('button', { name: /^1\. / }).click();
  const fold = (await partTab(page)).getByTestId('cam-order');
  await unfold(fold, 'Reihenfolge');
  await expect(fold.getByTestId('cam-order-place')).toContainText(
    'Schnitt 2 von 2 (Außenkonturen)',
  );
  const still = await heightsOf(page);
  const lying = await program(page);
  await (await partTab(page)).getByTestId('cam-order').getByTestId('cam-order-earlier').click();
  // the badge says where each is cut and what was asked for – the outer plate asked for the first place and is cut second
  const badges = await badgesOf(page);
  await expect(badges).toHaveCount(2);
  await expect(badges.nth(0)).toContainText('Nr. 2 (Wunsch 1)');
  await expect(badges.nth(1)).toContainText('Nr. 1 (Wunsch 2)');
  await expect(badges.nth(0)).toHaveAttribute(
    'title',
    'Wird als Nr. 2 gefräst; gewünscht war der Platz 1.',
  );
  // the program is the one of before, and the problems window says why in a note, not a fault
  expect(await program(page)).toBe(lying);
  await expect((await openProblems(page)).getByTestId('cam-difference')).toHaveAttribute(
    'data-code',
    'order-overridden',
  );
  await page.waitForTimeout(200);
  for (const [i, h] of (await heightsOf(page)).entries()) {
    expect(Math.abs(h - still[i]!), `row ${i + 1}`).toBeLessThan(0.5);
  }
  // the longer badge fits its row: it stands between the name and the eye, inside the head, and the name keeps room
  const rows = await rowsOf(page);
  for (let n = 0; n < 2; n++) {
    const row = rows.nth(n);
    const head = (await row.locator('.cam-head').boundingBox())!;
    const badge = (await badges.nth(n).boundingBox())!;
    const eye = (await row.getByTestId('cam-eye').boundingBox())!;
    const name = (await row.locator('.cam-name').boundingBox())!;
    expect(badge.x, `badge ${n + 1}`).toBeGreaterThanOrEqual(head.x - 0.5);
    expect(badge.x + badge.width, `badge ${n + 1} before the eye`).toBeLessThanOrEqual(eye.x + 0.5);
    expect(eye.x + eye.width, `eye ${n + 1}`).toBeLessThanOrEqual(head.x + head.width + 0.5);
    expect(name.width, `name ${n + 1}`).toBeGreaterThan(40);
  }
  // the same tap again writes the numbers that are there: nothing – so one "Rückgängig" takes the first tap back
  const earlier = async () =>
    (await partTab(page)).getByTestId('cam-order').getByTestId('cam-order-earlier').click();
  await earlier();
  await earlier();
  await cam.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(await badgesOf(page)).toHaveCount(0);
});

test('an older project file is cut exactly as it was: the program is the one the older app made, byte for byte', async ({
  page,
}) => {
  const cam = await drawing(page);
  // The session starts with the new defaults: tabs off the corners, a shorter route
  await drawShape(page, 'Rechteck');
  await unfold(await advanced(page), 'Erweitert');
  await expect((await advanced(page)).getByTestId('cam-route')).toBeChecked();
  await expect((await advanced(page)).getByTestId('cam-avoid-default')).toBeChecked();
  // A file that has neither key
  const file = JSON.parse(fixture('oldSingle.lowrider.json'));
  expect(file.settings).not.toHaveProperty('routeShort');
  await cam.getByTestId('cam-project-file').setInputFiles({
    name: 'alt.lowrider.json',
    mimeType: 'application/json',
    buffer: Buffer.from(fixture('oldSingle.lowrider.json')),
  });
  await expect(await rowsOf(page)).not.toHaveCount(1);
  expect((await program(page)).trimEnd()).toBe(fixture('oldSingle.nc').trimEnd());
  // what the file does not say is off, not what the session had
  await unfold(await advanced(page), 'Erweitert');
  await expect((await advanced(page)).getByTestId('cam-route')).not.toBeChecked();
  await expect((await advanced(page)).getByTestId('cam-avoid-default')).not.toBeChecked();
});

/**
 * A control in the middle of the window (its own scroll only), measured where it stands – a locator's click would scroll
 * once more by itself after the place was taken.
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

/** Where a row of the parts window stands on the screen: the box that takes it into the selection is always there. */
const rowTop = async (page: Page, n: number) => {
  await openParts(page);
  return (await camRoot(page)
    .getByTestId('cam-pick')
    .nth(n - 1)
    .boundingBox())!.y;
};

/**
 * What the new options do must not take a control from under the finger: the kind is changed in the bar, which never moves (and no row
 * of the parts window changes its height with it – the rows are lean); the tabs panel keeps its blocks as tall in both modes in the
 * properties window; the first number of the order moves no row of the parts window. Measured with a mouse click at a point worked out before
 * it – a locator's click would scroll to the control again after the place was taken. Chromium's scroll anchoring is off: the page must
 * hold what it holds itself.
 */
test('the options move nothing under the finger: kind, the tabs panel, the first number of the order', async ({
  page,
}) => {
  await openApp(page);
  await page.addStyleTag({ content: '.panel-body { overflow-anchor: none; }' });
  const cam = await drawThreePlates(page);
  const container = camScroller(page);
  // Row 3 selected alone; its kind is changed in the bar at the top (the finger is there): the options of a pocket, of a hole,
  // then none come and go in the properties window. What the finger is on – the bar and its two controls – stays exactly where it
  // is, and no row of the parts window changes its height: the rows are lean, the kind is a word in the summary
  await selectNoParts(page);
  await openParts(page);
  await cam.getByRole('button', { name: /^3\. / }).click();
  const kind = await partKind(cam, 3);
  const barBoxes = () =>
    cam.getByTestId('cam-bar').evaluate((el) => {
      const r = (e: Element | null) => {
        const b = e?.getBoundingClientRect();
        return b && { x: b.x, y: b.y, w: b.width, h: b.height };
      };
      return {
        bar: r(el),
        kind: r(el.querySelector('select')),
        depth: r(el.querySelector('input')),
      };
    });
  const barBefore = await barBoxes();
  const rowHeights = await heightsOf(page);
  for (const label of ['Tasche', 'Bohren', 'Außen']) {
    await kind.selectOption({ label });
    await page.waitForTimeout(250);
    expect(await barBoxes(), `kind ${label}: the bar and its controls`).toEqual(barBefore);
    await expect((await partTab(page)).getByTestId('cam-path')).toHaveCount(
      label === 'Außen' ? 0 : 1,
    );
    const now = await heightsOf(page);
    for (const [i, h] of now.entries()) {
      expect(Math.abs(h - rowHeights[i]!), `kind ${label}: row ${i + 1}`).toBeLessThan(0.5);
    }
  }

  // The panel of row 1's tabs: the box of the corners and its hint are there in both modes, as tall in one as in the
  // other (the way between automatic and by hand must not add or take a block of its own below the fields)
  await openParts(page);
  await cam.getByRole('button', { name: /^1\. / }).click();
  const win = await partTab(page);
  await win.getByRole('button', { name: 'Stege von Teil 1 einstellen' }).click();
  const panel = win.getByTestId('cam-tabs');
  await expect(panel).toBeVisible();
  const avoid = panel.getByTestId('cam-tabs-avoid');
  const close = panel.getByTestId('cam-tabs-close');
  const box = async (control: Locator) => (await control.boundingBox())!;
  const closeAt = (await box(close)).y;
  const height = (await box(avoid)).height;
  const tap = async (control: Locator) => {
    const at = await centred(control);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(250);
  };
  await tap(panel.getByTestId('cam-tabs-manual'));
  await expect(panel).toHaveAttribute('data-mode', 'manual');
  expect((await box(avoid)).height, 'by hand: the box of the corners and its hint').toBe(height);
  await expect(avoid.getByRole('checkbox')).toBeDisabled();
  await tap(panel.getByTestId('cam-tabs-spread'));
  await expect(panel).toHaveAttribute('data-mode', 'auto');
  expect((await box(avoid)).height, 'automatic again: the same block').toBe(height);
  await expect(avoid.getByRole('checkbox')).toBeEnabled();
  // the box and its hint are a full target, ticking it changes the program and not a height of the panel
  expect((await box(avoid.locator('label'))).height).toBeGreaterThanOrEqual(TARGET_MIN);
  const room = (await box(panel)).height;
  await tap(avoid.getByRole('checkbox'));
  await expect(avoid.getByRole('checkbox')).not.toBeChecked();
  expect((await box(panel)).height, 'the box ticked: the panel').toBe(room);
  expect(closeAt).toBeGreaterThan(0);
  await close.click();
  await expect(panel).toHaveCount(0);

  // The order: the first number makes no row of the list different; every control of the panel is in reach
  for (const n of [1, 2, 3]) await (await partKind(cam, n)).selectOption({ label: 'Tasche' });
  await openParts(page);
  await cam.getByRole('button', { name: /^2\. / }).click();
  const fold = (await partTab(page)).getByTestId('cam-order');
  await unfold(fold, 'Reihenfolge');
  await expect(fold.getByTestId('cam-order-place')).toContainText('Schnitt 2 von 3 (Taschen)');
  const rowsBefore = await heightsOf(page);
  const tops = [await rowTop(page, 1), await rowTop(page, 2), await rowTop(page, 3)];
  const orderFold = (await partTab(page)).getByTestId('cam-order');
  const later = orderFold.getByTestId('cam-order-later');
  // (the way back to "no number" is closed while no part has one: its wrapper takes the tap and says why)
  for (const control of [later, orderFold.getByTestId('cam-order-earlier')]) {
    await centred(control);
    const reach = await inReach(page, control, container);
    expect(reach.reached, 'a touch at its middle reaches it').toBe(true);
    expect(reach.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await tap(later);
  await expect(await badgesOf(page)).toHaveCount(3);
  // the list is as it was – rows 1–3 stand where they stood, none changed its height
  for (const [i, top] of tops.entries()) {
    expect(
      Math.abs((await rowTop(page, i + 1)) - top),
      `the first number: row ${i + 1}`,
    ).toBeLessThan(1.5);
  }
  const now = await heightsOf(page);
  for (const [i, h] of now.entries())
    expect(Math.abs(h - rowsBefore[i]!), `row ${i + 1}`).toBeLessThan(0.5);
  await closeDrawers(page);
});
