import { expect, test, type Page } from '@playwright/test';
import {
  camDom,
  camRoot,
  closeDrawers,
  drawShape,
  expectReadableHint,
  goTo,
  hold,
  inReach,
  jobView,
  numberIn,
  onStage,
  openApp,
  openDemo,
  openParts,
  openProperties,
  partKind,
  restingTable,
  selectNoParts,
  setField,
  startJob,
  tableSpot,
  tool,
} from './helpers';

// A series on scattered blanks, on the simulated machine of the demo with its series
// scene: three tags, a round and a square coaster, a long sign – and two tags of which
// one lies on the other. Found on the table picture, the motif laid on each, one
// program – checked against what the simulated cutter really left on every blank.

/** A cut on a blank, in the blank's own coordinates: from its middle, x along its long side. */
interface Cut {
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  /** Lowest point, machine Z (the surface is at −80) */
  z: number;
}

const blankCuts = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        lowriderSimulator: { blankCuts(): { blanks: { id: string; cuts: Cut[] }[]; stray: Cut[] } };
      }
    ).lowriderSimulator.blankCuts(),
  );

/** The box around the grooves on a blank (not the single plunges). */
function box(cuts: Cut[]) {
  const grooves = cuts.filter((c) => c.x2 !== undefined);
  const xs = grooves.flatMap((c) => [c.x, c.x2!]);
  const ys = grooves.flatMap((c) => [c.y, c.y2!]);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

/** The blanks as the table view draws them: id, state and middle (work XY). */
async function drawnBlanks(page: Page) {
  const text = (await page.getByTestId('table-view').getAttribute('data-blanks')) ?? '';
  return text
    .split(';')
    .filter(Boolean)
    .map((entry) => {
      const [id, state, at] = entry.split(':');
      const [x, y] = at!.split(',').map(Number);
      return { id: Number(id), state: state!, x: x!, y: y! };
    });
}

/**
 * The name of the program on the table: the action bar of every step shows it – except the drawing
 * workspace, where the series card says it itself while the flow is open.
 */
const fileName = (page: Page) =>
  page.getByTestId('series-program').or(page.getByTestId('job-name'));

/** The demo with the blanks on the table, time running fast, and an empty drawing. */
async function openSeriesScene(page: Page) {
  await openDemo(page);
  await goTo(page, 'Einstellungen', 'Verbindung');
  const sim = page.getByTestId('simulator-card');
  // The first impression of the demo is the board; the blanks are a switch away.
  await expect(sim.getByRole('button', { name: 'Brett und Kalibriertafel' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await sim.getByRole('button', { name: 'Rohlinge für eine Serie' }).click();
  await expect(sim).toContainText('zwei Anhänger liegen aufeinander');
  await sim.getByRole('button', { name: '50×' }).click();
  await goTo(page, 'Job');
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  const cam = camRoot(page);
  // (an empty drawing: "Zeichnung leeren" is in the parts window, and there only where something is drawn)
  await openParts(page);
  const clear = cam.getByRole('button', { name: 'Zeichnung leeren' });
  if ((await clear.count()) > 0) await clear.click();
  await closeDrawers(page);
  return cam;
}

/**
 * The entry of the series flow – a card of the drawing's tab "Zeichnung" in the properties window – and its button. The window is
 * opened for it (the flow takes the place of the chrome, which hides the window with it).
 */
async function seriesEntry(page: Page) {
  const win = await openProperties(page, 'drawing');
  return win.getByTestId('series-entry');
}

/** Runs the loaded program from the (simulated) SD card to its end. */
async function cut(page: Page) {
  await startJob(page);
  await expect(page.getByTestId('run-summary')).toBeVisible({ timeout: 120_000 });
}

test('a series from the table picture: blanks found, one refused, one left out, one turned, all cut where they lie', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const cam = await openSeriesScene(page);

  // Without a motif there is nothing to spread.
  const entry = await seriesEntry(page);
  await expect(entry.getByRole('button', { name: 'Serie: auf Rohlinge verteilen' })).toBeDisabled();
  await expect(entry).toContainText('Zuerst das Motiv zeichnen');

  // The motif: a 40 × 16 frame, engraved, with a hole 10 mm right of its middle – so the
  // cuts tell which way round it lies.
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '16',
    'X links (mm)': '0',
    'Y unten (mm)': '0',
  });
  await drawShape(page, 'Kreis', {
    'Durchmesser (mm)': '8',
    'X Mitte (mm)': '30',
    'Y Mitte (mm)': '8',
  });
  await (await partKind(cam, 1)).selectOption('on');
  await (await partKind(cam, 2)).selectOption('drill');

  // One entry, then a short sequence: find the blanks, check the motif, cut.
  await (await seriesEntry(page))
    .getByRole('button', { name: 'Serie: auf Rohlinge verteilen' })
    .click();
  const series = page.getByTestId('series-card');
  await expect(series.locator('.flip-steps li.current')).toHaveText(/Rohlinge finden/);
  await expect(series).toContainText('festgeklebt');
  // The demo has a picture of the table already.
  await series.getByRole('button', { name: 'Auf dem Tisch-Bild suchen' }).click();
  await expect(series.locator('.flip-steps li.current')).toHaveText(/Motiv prüfen/);
  await expect(page.getByTestId('series-found')).toHaveText('6 Rohlinge gefunden');

  // The two tags lying on each other are not taken, and the app says what to do.
  await expect(page.getByTestId('series-refused')).toContainText(
    'Rohlinge berühren sich (oder die Form hat eine Einbuchtung) – etwas auseinanderlegen.',
  );
  const drawn = await drawnBlanks(page);
  expect(drawn.filter((b) => b.state === 'refused')).toHaveLength(1);
  expect(drawn.filter((b) => b.state === 'cut')).toHaveLength(6);

  // Each as it lies: in the order of cutting (nearest next), with size and turn. The
  // simulator's blanks are 70 × 40 at 20°, −35° and 78°, a 55 mm square at 12°, a
  // Ø 60 disc and a 150 × 40 sign at −4°.
  const rows = page.getByTestId('series-list').locator('li');
  await expect(rows).toHaveCount(6);
  const said = await rows.allInnerTexts();
  const angle = (text: string) => numberIn(/, (\S+)° gedreht/.exec(text)?.[1] ?? null);
  const size = (text: string) => /(\d+) × (\d+) mm/.exec(text)!.slice(1).map(Number);
  [20, -35, 78].forEach((want, i) => {
    expect(Math.abs(angle(said[i]!) - want), said[i]).toBeLessThanOrEqual(1);
    const [l, w] = size(said[i]!);
    expect(Math.abs(l! - 70)).toBeLessThanOrEqual(1);
    expect(Math.abs(w! - 40)).toBeLessThanOrEqual(1);
  });
  expect(said[3]).toContain('quadratisch');
  expect(Math.abs(angle(said[3]!) - 12)).toBeLessThanOrEqual(1);
  expect(said[4]).toMatch(/rund, Ø (59|60) mm/);
  expect(Math.abs(size(said[5]!)[0]! - 150)).toBeLessThanOrEqual(1);
  expect(Math.abs(angle(said[5]!) - -4)).toBeLessThanOrEqual(1);
  // The motif fits on all of them, and the app says how exact the table picture is.
  await expect(page.getByTestId('series-notes')).toHaveCount(0);
  await expect(page.getByTestId('series-accuracy')).toContainText('0,2–0,5 mm');
  await expect(series).toContainText('Kein Nullpunkt je Rohling');
  await expect(series).toContainText('Nur Z0 muss auf der Oberfläche eines Rohlings stehen');
  // The program is on the table already, named as a series.
  await expect(fileName(page)).toContainText('demo-schild_serie_6x.nc');

  // A tap on the square coaster (the fourth) leaves it out: the ones after it move up.
  const square = drawn.find((b) => b.id === 3)!;
  const spot = await tableSpot(page, square);
  expect(await onStage(page, spot)).toBe(true);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByTestId('series-blank-3')).toHaveAttribute('data-state', 'excluded');
  await expect(page.getByTestId('series-blank-3')).toContainText('ausgelassen');
  await expect(page.getByTestId('series-blank-4').locator('.series-n')).toHaveText('4');
  await expect(fileName(page)).toContainText('demo-schild_serie_5x.nc');
  expect((await drawnBlanks(page)).find((b) => b.id === 3)!.state).toBe('out');
  // The view stayed where it was: the next tap hits what it shows.
  expect(await tableSpot(page, square)).toEqual(spot);

  // The motif on the first tag turned round: a rectangle looks the same both ways.
  const motifAngle = async (id: number) =>
    Number(await page.getByTestId(`series-blank-${id}`).getAttribute('data-angle'));
  expect(Math.abs((await motifAngle(0)) - 20)).toBeLessThan(0.5);
  await series.getByRole('button', { name: 'Motiv auf Rohling 1 drehen' }).click();
  await expect.poll(async () => Math.abs((await motifAngle(0)) + 160)).toBeLessThan(0.5);
  // The round coaster shows no direction: straight at first, a quarter turn per tap.
  await expect(page.getByTestId('series-blank-4')).toHaveAttribute('data-angle', '0.0');
  await series.getByRole('button', { name: 'Motiv auf Rohling 4 drehen' }).click();
  await expect(page.getByTestId('series-blank-4')).toHaveAttribute('data-angle', '90.0');

  // One program for the Job room; the readiness list knows it is a series.
  await page.getByTestId('series-make').click();
  await expect(series).toHaveCount(0);
  await expect(fileName(page)).toContainText('demo-schild_serie_5x.nc');
  await jobView(page, 'Prüfen');
  const ready = page.getByTestId('readiness');
  await expect(ready.locator('[data-check="series"]')).toHaveText(
    'Serie liegt auf 5 Rohling(en), wie die Kamera sie gefunden hat',
  );
  await expect(ready.locator('.check-block')).toHaveCount(0);
  // The clamp marked on the table is checked against this program like against any other.
  await expect(ready.locator('[data-check="clamp"]')).toHaveCount(0);

  await cut(page);
  const { blanks, stray } = await blankCuts(page);
  const on = (id: string) => blanks.find((b) => b.id === id)!.cuts;
  // Nothing beside the blanks, nothing on the one left out, nothing on the two refused.
  expect(stray).toEqual([]);
  expect(on('square')).toEqual([]);
  expect(on('pair-1')).toEqual([]);
  expect(on('pair-2')).toEqual([]);
  // On every other blank the frame lies in the middle, along the blank: 40 mm along its
  // long side, 16 across – as exact as the table picture (0.5 mm). A motif turned the
  // wrong way would show as a box much larger than that.
  for (const id of ['tag-1', 'tag-2', 'tag-3', 'sign', 'round']) {
    const b = box(on(id));
    const quarter = id === 'round';
    const [along, across] = quarter ? [8, 20] : [20, 8];
    expect(Math.abs(b.minX + along), id).toBeLessThan(0.5);
    expect(Math.abs(b.maxX - along), id).toBeLessThan(0.5);
    expect(Math.abs(b.minY + across), id).toBeLessThan(0.5);
    expect(Math.abs(b.maxY - across), id).toBeLessThan(0.5);
    // The hole (6 mm deep; the frame is 1 mm) says which way round: 10 mm from the middle
    // towards the right end – on the turned tag towards the left, on the round coaster
    // (a quarter turn) upwards.
    const holes = on(id).filter((c) => c.x2 === undefined && c.z < -84);
    expect(holes, id).toHaveLength(1);
    const want = id === 'tag-1' ? { x: -10, y: 0 } : quarter ? { x: 0, y: 10 } : { x: 10, y: 0 };
    expect(Math.hypot(holes[0]!.x - want.x, holes[0]!.y - want.y), id).toBeLessThan(0.5);
  }

  // The history names the series with the number of its blanks.
  await goTo(page, 'Service & Diagnose', 'Historie');
  await expect(page.getByTestId('history-card')).toContainText('demo-schild_serie_5x.nc');
});

test('a series with a name on every blank: scanned anew, measured with the camera, and still on the blanks after the zero moved', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const cam = await openSeriesScene(page);
  // The motif: a text – it gives the names their size and their place.
  await tool(page, 'Text').click();
  // (the tool opens the properties window on the tab of the part, with the words focused)
  await camDom(page).propsDrawer.getByTestId('cam-text').fill('Name');
  await setField(page, 'Schrifthöhe (mm)', '8');
  await (await seriesEntry(page))
    .getByRole('button', { name: 'Serie: auf Rohlinge verteilen' })
    .click();
  const series = page.getByTestId('series-card');

  // A fresh scan of a part of the table: the two tags in front, the square and the round
  // coaster. The third tag and the long sign are cut off by the edge of the pictures.
  await series.getByText('Bereich ändern').click();
  await series.getByLabel('X von (mm)').fill('-35');
  await series.getByLabel('X bis (mm)').fill('215');
  await series.getByLabel('Y von (mm)').fill('-17');
  await series.getByLabel('Y bis (mm)').fill('190');
  await expect(page.getByTestId('series-estimate')).toContainText('16 Bilder');
  await hold(page, /Tisch neu scannen/);
  await expect(page.getByTestId('series-scan')).toBeVisible();
  await expect(page.getByTestId('series-found')).toHaveText('4 Rohlinge gefunden', {
    timeout: 120_000,
  });
  await expect(page.getByTestId('series-refused')).toContainText(
    'Liegt am Rand des Tisch-Bilds – größeren Bereich scannen.',
  );

  // A running number on each, from any start; it takes the place of the drawing's text.
  await series.getByRole('button', { name: 'Laufende Nummer' }).click();
  await series.getByLabel('Erste Nummer').fill('7');
  await expect(page.getByTestId('series-blank-0').locator('strong')).toHaveText('7');
  await expect(page.getByTestId('series-blank-3').locator('strong')).toHaveText('10');

  // Names from a list, one line per blank in the order of the numbers; the fourth has none.
  await series.getByRole('button', { name: 'Ein Name je Rohling' }).click();
  await series.getByTestId('series-names').fill('Anna\nBen\nClara');
  await expect(series).toContainText('Ersetzt den Text „Name“ der Zeichnung');
  await expect(page.getByTestId('series-blank-0')).toContainText('Anna');
  await expect(page.getByTestId('series-blank-1')).toContainText('Ben');
  await expect(page.getByTestId('series-blank-2')).toContainText('Clara');
  await expect(page.getByTestId('series-blank-3')).toHaveAttribute('data-state', 'unnamed');
  await expect(page.getByTestId('series-notes')).toContainText(
    'Kein Name mehr für 1 Rohling – ohne Gravur.',
  );
  await expect(fileName(page)).toContainText('demo-schild_serie_3x.nc');
  // A name too long for its blank is named, not cut over the edge without a word.
  await series.getByTestId('series-names').fill('Anna\nBenedikt-Maximilian\nClara');
  await expect(page.getByTestId('series-notes')).toContainText(
    'Das Motiv ragt über den Rand (oder kommt ihm näher als 1 mm): Rohling 2.',
  );
  await expect(page.getByTestId('series-blank-1')).toContainText('Motiv ragt über den Rand');
  await series.getByTestId('series-names').fill('Anna\nBen\nClara');
  await expect(page.getByTestId('series-notes')).not.toContainText('ragt über den Rand');

  // The better way: the camera drives over every blank that is engraved and measures it
  // in the middle of the live picture.
  await hold(page, /Mit der Kamera nachmessen/);
  await expect(page.getByTestId('series-measuring')).toBeVisible();
  await expect(page.getByTestId('series-measuring')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByTestId('series-accuracy')).toHaveText(
    '3 von 3 nachgemessen: auf etwa 0,1 mm.',
  );
  await expect(page.getByTestId('series-blank-0')).toContainText('nachgemessen');
  await page.getByTestId('series-make').click();

  // The X/Y zero set somewhere else afterwards: the blanks stay where they are, so the
  // program is written anew for them.
  const before = await fileName(page).textContent();
  await goTo(page, 'Einrichten', 'Nullpunkte');
  await page.getByRole('button', { name: 'XY = 0', exact: true }).click();
  await goTo(page, 'Service & Diagnose', 'Diagnose');
  await expect(page.getByTestId('log')).toContainText(
    'Nullpunkt neu gesetzt: Serie neu berechnet, sie liegt weiter auf den Rohlingen.',
  );
  await jobView(page, 'Prüfen');
  expect(await fileName(page).textContent()).toBe(before);
  await expect(page.getByTestId('readiness').locator('.check-block')).toHaveCount(0);

  await cut(page);
  const { blanks, stray } = await blankCuts(page);
  const on = (id: string) => blanks.find((b) => b.id === id)!.cuts;
  expect(stray).toEqual([]);
  expect(on('round')).toEqual([]);
  expect(on('tag-3')).toEqual([]);
  expect(on('sign')).toEqual([]);
  // Each name lies in the middle of its blank and along it: 8 mm high letters make a box
  // 8 mm high – turned wrongly it would be far higher. Measured with the camera, the
  // middle is right to a few tenths (the width of the letters' side bearings left and right).
  const widths: number[] = [];
  for (const id of ['tag-1', 'tag-2', 'square']) {
    const b = box(on(id));
    expect(Math.abs(b.maxY - b.minY - 8), id).toBeLessThan(0.4);
    expect(Math.abs((b.minY + b.maxY) / 2), id).toBeLessThan(0.3);
    expect(Math.abs((b.minX + b.maxX) / 2), id).toBeLessThan(1);
    widths.push(b.maxX - b.minX);
  }
  // Anna, Ben and Clara are not equally long: each blank got its own name.
  expect(widths[1]!).toBeLessThan(widths[0]! - 3);
  expect(widths[2]!).toBeGreaterThan(widths[1]! + 3);
});

test('in the series flow a drag on the table moves the view – no frame, nothing selected; the flow’s own taps work and the Hand is closed with its reason', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const cam = await openSeriesScene(page);
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '40',
    'Höhe (mm)': '16',
    'X links (mm)': '0',
    'Y unten (mm)': '0',
  });
  const table = page.getByTestId('table-view');
  /**
   * How far the view moved against what the mouse travelled (`dx`, in a drag of `length` px in 12 steps): the view goes with
   * the mouse from where it left the gesture layer's tap slop (`TAP_SLOP.mouse`, 4 px) – on the first step beyond it, so at
   * most the slop and one step are lost – and never goes further than the mouse did.
   */
  const followed = (moved: number, dx: number, length: number) => {
    const lost = 4 + length / 12 + 1;
    const [low, high] = dx > 0 ? [dx - lost, dx + 1] : [dx - 1, dx + lost];
    expect(moved, `the view moved ${moved} of ${dx}`).toBeGreaterThanOrEqual(low);
    expect(moved, `the view moved ${moved} of ${dx}`).toBeLessThanOrEqual(high);
  };
  const near = (value: number, wanted: number, within: number) =>
    expect(Math.abs(value - wanted), `${value} within ${within} of ${wanted}`).toBeLessThanOrEqual(
      within,
    );
  /** A drag with the mouse from beside the motif onto it, slowly enough to leave no fling; up after `during` has looked */
  const across = async (during: () => Promise<void>) => {
    const from = await tableSpot(page, { x: -10, y: -10 });
    const to = await tableSpot(page, { x: 50, y: 26 });
    expect(await onStage(page, from), 'the drag starts on the stage').toBe(true);
    expect(await onStage(page, to), 'the drag ends on the stage').toBe(true);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await during();
    await page.waitForTimeout(150);
    await page.mouse.up();
    return { dx: to.x - from.x, dy: to.y - from.y };
  };

  // The control: before the flow the same drag – from empty table across the motif – draws a frame that takes it
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  const drawn = await restingTable(page);
  await across(async () => {
    await expect.poll(() => table.getAttribute('data-drawing-marquee')).not.toBeNull();
  });
  await expect(table).toHaveAttribute('data-drawing-selected', '0.0,0.0,40.0,16.0');
  expect(await restingTable(page)).toEqual(drawn);

  await (await seriesEntry(page))
    .getByRole('button', { name: 'Serie: auf Rohlinge verteilen' })
    .click();
  const series = page.getByTestId('series-card');
  await series.getByRole('button', { name: 'Auf dem Tisch-Bild suchen' }).click();
  await expect(page.getByTestId('series-found')).toHaveText('6 Rohlinge gefunden');
  // the hint line that talks of a frame went with the strip, the windows and the column; the flow selects nothing
  await expect(page.getByTestId('cam-frame-hint')).toHaveCount(0);
  await expect(camDom(page).strip).toHaveCount(0);
  await expect(table).not.toHaveAttribute('data-drawing-selected');

  // The buttons of the view: Hand is closed – there one finger moves the view as it is – the others work
  const cluster = page.getByTestId('view-cluster');
  const hand = cluster.getByRole('button', { name: 'Hand', exact: true });
  const zoomIn = cluster.getByRole('button', { name: 'Vergrößern', exact: true });
  const zoomOut = cluster.getByRole('button', { name: 'Verkleinern', exact: true });
  const fit = cluster.getByRole('button', { name: 'Einpassen', exact: true });
  await expect(hand).toBeDisabled();
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  for (const open of [zoomIn, zoomOut, fit]) await expect(open).toBeEnabled();
  // Einpassen first: the picture's own fit is the reference for the pan and for the way back (the view the flow opens on is
  // the drawing's fit, which on a wide screen is not the same as the fit of the blanks' picture)
  await fit.click();
  const fitted = await restingTable(page);
  const before = await drawnBlanks(page);

  // A drag from empty table across the motif's place: the view goes with the mouse, no frame is drawn, nothing is selected
  const moved = await across(async () => {
    await expect(table).not.toHaveAttribute('data-drawing-marquee');
  });
  const panned = await restingTable(page);
  // (by what the mouse travelled, but the stretch the gesture layer waits out before a pan begins)
  const length = Math.hypot(moved.dx, moved.dy);
  followed(panned.originX - fitted.originX, moved.dx, length);
  followed(panned.originY - fitted.originY, moved.dy, length);
  expect(panned.scale).toBe(fitted.scale);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  // and no blank took it: every one is as it was
  expect(await drawnBlanks(page)).toEqual(before);

  // The Hand says why it is closed, on a tap – the tap lands on the cluster and changes nothing
  const box = (await hand.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expectReadableHint(page, 'Im Serienablauf schiebt ein Finger die Ansicht ohnehin.');
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  expect(await restingTable(page)).toEqual(panned);
  expect(await drawnBlanks(page)).toEqual(before);

  // The flow's own tap still works: a tap on a blank leaves it out as ever
  await page.waitForTimeout(400);
  const square = (await drawnBlanks(page)).find((b) => b.id === 3)!;
  const spot = await tableSpot(page, square);
  expect(await onStage(page, spot)).toBe(true);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByTestId('series-blank-3')).toHaveAttribute('data-state', 'excluded');
  await expect(table).not.toHaveAttribute('data-drawing-selected');

  // Vergrößern, Verkleinern and Einpassen work in the flow: one step in, one step out, and the whole picture again
  await zoomIn.click();
  await expect
    .poll(async () => (await restingTable(page)).scale / panned.scale)
    .toBeCloseTo(1.5, 2);
  await zoomOut.click();
  await expect.poll(async () => (await restingTable(page)).scale / panned.scale).toBeCloseTo(1, 2);
  await fit.click();
  await expect.poll(async () => (await restingTable(page)).scale).toBeCloseTo(fitted.scale, 2);
  const again = await restingTable(page);
  near(again.originX, fitted.originX, 1);
  near(again.originY, fitted.originY, 1);
});

// The series flow replaces the drawing's chrome (column, strip, windows – and the bar is hidden) and keeps a panel beside the
// picture with a head of its own, which must keep its title on the screen. "Großbild" – the picture alone, the panel away – exists
// only here. (Void with Layout M and deleted: the case at 800 × 600 that read the head in the wide sheet at both rests – no sheet, no
// machine screen. That the chrome comes back after the flow and the table is the same node is measured in `e2e/camchrome.spec.ts`.)
test('the series flow keeps its title on the screen beside the way back, and "Großbild" puts its panel away and back', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '16' });
  await (await seriesEntry(page))
    .getByRole('button', { name: 'Serie: auf Rohlinge verteilen' })
    .click();
  const series = page.getByTestId('series-card');
  await expect(series).toBeVisible();
  // the chrome of the drawing is away: nothing of it is in the page, the bar is hidden
  for (const gone of [camDom(page).tools, camDom(page).strip, camDom(page).propsDrawer]) {
    await expect(gone).toHaveCount(0);
  }
  await expect(page.getByTestId('cam-topbar')).toBeHidden();

  const title = series.locator('.workspace-head h2');
  const back = series.getByTestId('series-back');
  // `toBeVisible` cannot tell: a title clipped to 1 px has a box and is "visible" – the box and the clip are read
  const style = await title.evaluate((el) => {
    const c = getComputedStyle(el);
    return { position: c.position, clip: c.clipPath };
  });
  expect(style.position).not.toBe('absolute');
  expect(style.clip).toBe('none');
  const t = (await title.boundingBox())!;
  const b = (await back.boundingBox())!;
  const head = (await series.locator('.workspace-head').boundingBox())!;
  // a line of text with room for words, in the head, on the way back's row and not over it
  expect(t.height).toBeGreaterThanOrEqual(16);
  expect(t.width).toBeGreaterThanOrEqual(100);
  expect(t.x).toBeGreaterThanOrEqual(b.x + b.width);
  expect(t.y).toBeGreaterThanOrEqual(head.y - 0.5);
  expect(t.y + t.height).toBeLessThanOrEqual(head.y + head.height + 0.5);
  expect(Math.abs(t.y + t.height / 2 - (b.y + b.height / 2))).toBeLessThanOrEqual(2);
  // the head is the one row it always was, not the drawing's head with a bar under it
  expect(head.height).toBeLessThan(b.height + 12);
  await expect(title).toContainText('Serie: ');
  const reach = await inReach(page, title, page.locator('.panel-body'));
  expect(reach.inside).toBe(true);
  expect(reach.reached).toBe(true);

  // Großbild: the panel goes, the picture takes the room; again, and it is back
  const wide = page.getByTestId('stage-wide');
  const picture = page.getByTestId('stage-canvas');
  const before = (await picture.boundingBox())!;
  await wide.click();
  await expect(series).toBeHidden();
  await expect.poll(async () => (await picture.boundingBox())!.width).toBeGreaterThan(before.width);
  await wide.click();
  await expect(series).toBeVisible();
  await expect.poll(async () => (await picture.boundingBox())!.width).toBe(before.width);
});
