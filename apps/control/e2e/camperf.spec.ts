import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  camCard,
  camDom,
  camRoot,
  closeDrawers,
  drawShape,
  drawThreePlates,
  openApp,
  openCam,
  openParts,
  openProperties,
  partDepth,
  rested,
  tableGeometry,
  tableSpot,
} from './helpers';

/**
 * A large drawing makes its program after the edit, not in it (`setProgramScheduler`, `lib/camDefer.ts`): the drawing and
 * its numbers answer at once, the program of the table follows a moment later – and anything that needs the program makes
 * it first. A spiral of 40 turns is large (7000 points) with one part, so these cases do not depend on how many parts
 * the "Raster" card can make.
 *
 * The program is read as the workspace saves it ("Als .nc speichern"): that is one of the things that make the program first.
 *
 * LAYOUT M (Stage 3.2): "Als .nc speichern" is a button of the tab "Zeichnung" of the PROPERTIES window; the depth is typed into the field of the bar
 * (always on the screen); the row that "says it at once" is in the PARTS window. So that the case "the file saved right after typing" keeps what it is
 * for – a click made while the program of this very number still waits – the window is opened on its tab BEFORE the number is typed: opening it after
 * would give the program a window of its own to be made in (a window opens in a few tens of milliseconds, the deferred program waits one frame).
 * A window over the table takes a wheel turn that lands on it, so the zoom of the last case comes with the windows put away.
 */

const PENDING = 'data-program-pending';

/**
 * The program the workspace saves, as the click that is made right now finds it: the button is in the properties window, which
 * is open on its tab "Zeichnung" already (`openProperties(page, 'drawing')` before the number was typed)
 */
async function saved(page: Page) {
  const download = page.waitForEvent('download');
  await camDom(page).propsDrawer.getByRole('button', { name: 'Als .nc speichern' }).click();
  return readFileSync(await (await download).path(), 'utf8');
}
const zs = (text: string) => [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));

async function spiral(page: Page) {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Spirale', { Windungen: '40' });
  const cam = camRoot(page);
  // the program of the first edits is made – then nothing waits any more
  await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  await expect(await openParts(page)).toBeVisible();
  await expect(cam.getByTestId('cam-contours').getByRole('listitem')).toHaveCount(1);
  await closeDrawers(page);
  return cam;
}

test('a number typed into a large drawing is in the drawing at once, and the program follows', async ({
  page,
}) => {
  const cam = await spiral(page);
  const field = await partDepth(cam, 1);
  await field.fill('4,5');
  // the part says it at once (the row reads the drawing, not the program) …
  const row = (await openParts(page)).getByRole('listitem').first();
  await expect(row.getByTestId('cam-summary')).toContainText('4,5');
  // … and the program of the table is made without anyone asking
  await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  await openProperties(page, 'drawing');
  expect(Math.min(...zs(await saved(page)))).toBe(-4.5);
});

test('what needs the program makes it first: the file saved right after typing is the drawing as it stands', async ({
  page,
}) => {
  const cam = await spiral(page);
  const field = await partDepth(cam, 1);
  // (the window of the button is open before the numbers are typed: see the header)
  await openProperties(page, 'drawing');
  for (const depth of ['3,5', '2,5']) {
    await field.fill(depth);
    // saved at once, while the program of this very number may still wait for its turn
    const program = await saved(page);
    expect(Math.min(...zs(program))).toBe(-Number(depth.replace(',', '.')));
    await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  }
});

test('the program of the last edit is on the table when the drawing workspace is left', async ({
  page,
}) => {
  const cam = await spiral(page);
  const field = await partDepth(cam, 1);
  await field.fill('1,5');
  // leaving the workspace does not wait for the timer: the places after it read the program
  await page.getByTestId('step-job').click();
  await expect(page.getByTestId('job-loaded')).toBeVisible();
  await openCam(page);
  await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  await openProperties(page, 'drawing');
  expect(Math.min(...zs(await saved(page)))).toBe(-1.5);
});

test('a view zoomed in on a detail stays where it is when the drawing makes its program anew', async ({
  page,
}) => {
  await openApp(page);
  const cam = await drawThreePlates(page);
  await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  const view = async () => (await page.getByTestId('table-view').getAttribute('data-view')) ?? '';
  const fitted = await tableGeometry(page);
  // the wheel zooms in on the first plate: the three plates are no longer all in view
  const spot = await tableSpot(page, { x: 20, y: 10 });
  await closeDrawers(page);
  await page.mouse.move(spot.x, spot.y);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -500);
  const zoomed = await rested(page, view);
  expect(Number(zoomed.split(',')[0])).toBeGreaterThan(fitted.scale * 1.8);
  // an edit that makes the program anew – and a moment for it to land (it is made after the edit, 150 ms and more)
  const field = await partDepth(cam, 1);
  await field.fill('4,5');
  await expect(camCard(page)).not.toHaveAttribute(PENDING, '');
  await page.waitForTimeout(600);
  expect(await rested(page, view)).toBe(zoomed);
});
