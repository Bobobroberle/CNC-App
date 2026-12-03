import { expect, test, type Page } from '@playwright/test';
import { connect, goTo, hold, installFakeFluidNC, openApp, sent, stageTool } from './helpers';

// Stage 4 (the zero model): the PICTURE chooses and refines the target, the card "Nullpunkt setzen" is the ONE place that
// writes it. After a tap on the picture exactly one hold on the screen writes the zero – and says what it writes: the
// cutter, the crosshair or "Ziel im Bild". The zero tool's own panel has no hold; where the card is not on the screen a
// button leads there. The card's own reasoning (the three references, the writes, the edge step) is
// `test/setZeroCard.test.tsx`; this is the same flow in a browser with a fake FluidNC.

const JOB = [
  '(Schild)',
  'G90 G21',
  '(Kontur)',
  'T1 M6',
  'S18000 M3',
  'G0 Z5',
  'G0 X10 Y10',
  'G1 Z-2 F300',
  'G1 X60 F900',
  'G1 Y40',
  'G0 Z5',
  'M5',
  'M30',
].join('\n');

/** The cutter at machine X 600 / Y 1200, the zero at the same place: the work position is 0 / 0 */
const SET_ZERO = '<Idle|MPos:600.000,1200.000,-10.000|FS:0,0|WCO:600.000,1200.000,-60.000>';

async function ready(page: Page) {
  await installFakeFluidNC(page);
  await openApp(page);
  await page.evaluate((s) => {
    (window as unknown as { __status: string }).__status = s;
  }, SET_ZERO);
  await page.getByTestId('file-input').setInputFiles({
    name: 'schild.nc',
    mimeType: 'text/plain',
    buffer: Buffer.from(JOB),
  });
  await expect(page.getByTestId('job-loaded')).toContainText('schild.nc');
  await connect(page);
}

/** The lines that write the zero – the G10 of "set here" and of the hold of the card, never the G10 L20 of "X = 0 … XYZ = 0" */
const zeroWrites = async (page: Page) =>
  (await sent(page)).filter((line) => line.startsWith('G10 L2 P0'));

/** The picture's tap: shows a target and moves nothing */
async function tapTarget(page: Page, where = { x: 0.5, y: 0.6 }) {
  const box = (await page.getByTestId('stage-canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * where.x, box.y + box.height * where.y);
}

/** The holds of a card or panel that say they write the zero (the card's one docked hold: "hier" or "aufs Ziel") */
const writingHolds = (root: ReturnType<Page['locator']>) =>
  root.locator('button.hold').filter({ hasText: /^Nullpunkt (hier|aufs Ziel) setzen/ });

test('③ the picture places the target, the card writes it: "Ziel im Bild", one hold, nothing driven', async ({
  page,
}) => {
  await ready(page);
  await goTo(page, 'Einrichten', 'Nullpunkt');
  const flow = page.getByTestId('zero-flow');
  const panel = page.getByTestId('tool-panel');
  const before = (await sent(page)).length;

  // Step 1: a target, corrected by numbers (work coordinates: the cutter stands on 0 / 0)
  await flow.getByRole('button', { name: 'Ziel antippen' }).click();
  await tapTarget(page);
  await expect(page.getByTestId('zero-target')).toBeVisible();
  await flow.getByLabel('Ziel X (mm)').fill('12,5');
  await flow.getByLabel('Ziel Y (mm)').fill('7');

  // The card offers the target beside the cutter, and the picture's panel says where it is written
  const reference = flow.getByRole('group', { name: 'Nullpunkt kommt auf' });
  await expect(reference.getByRole('button')).toHaveText(['Fräser', 'Ziel im Bild']);
  await expect(panel.getByTestId('zero-in-card')).toBeVisible();
  await expect(panel.getByTestId('zero-to-flow')).toHaveCount(0);
  await reference.getByRole('button', { name: 'Ziel im Bild' }).click();

  // What the hold will write is on the screen BEFORE it is held
  await expect(flow.getByTestId('zero-preview')).toHaveAttribute('data-reference', 'target');
  await expect(flow.getByTestId('zero-at')).toContainText('Ziel liegt auf X 12.50 · Y 7.00');
  await expect(flow.getByTestId('zero-preview-shift')).toContainText('+12,5');
  // Nothing is driven on this way: the sentence says so and is ALL step 2 has – no drive hold, closed or not, stands above
  // the real one – and the fine jog pad is gone; the card's only hold is the docked one
  await expect(flow.getByTestId('zero-drive-skipped')).toBeVisible();
  await expect(flow.getByRole('button', { name: /hinfahren/i })).toHaveCount(0);
  await expect(flow.locator('button.hold')).toHaveCount(1);
  await expect(flow.getByRole('button', { name: 'X+' })).toHaveCount(0);
  // The choice is named on the screen, and the picture's panel speaks for the target (the card for what its hold writes)
  await expect(flow.getByText('Nullpunkt kommt auf', { exact: true })).toBeVisible();
  await expect(panel.getByTestId('zero-shift')).toContainText('Ziel:');
  await expect(panel.getByTestId('zero-shift')).toContainText('+12,5');

  // EXACTLY one hold writes the zero: the card's, docked – the picture's panel has none
  await expect(panel.locator('button.hold')).toHaveCount(0);
  await expect(writingHolds(flow)).toHaveCount(1);
  await expect(writingHolds(flow)).toContainText('Nullpunkt aufs Ziel setzen');

  // A tap on it writes nothing; the hold writes the target – exactly the tapped, corrected point, X and Y only
  await writingHolds(flow).click();
  await page.waitForTimeout(300);
  expect(await zeroWrites(page)).toEqual([]);
  await hold(page, /^Nullpunkt aufs Ziel setzen/);
  await expect.poll(() => zeroWrites(page)).toEqual(['G10 L2 P0 X612.5 Y1207']);
  // (the machine moved nowhere: no jog, no G0 / G1 since the target was tapped)
  expect((await sent(page)).slice(before).filter((line) => /^G0\b|^G1\b|\$J/.test(line))).toEqual(
    [],
  );

  // The card says it, with the way on; the tool has gone on to the edge, the target is gone
  await expect(flow.getByTestId('zero-set-done')).toContainText('Nullpunkt X/Y gesetzt');
  await expect(flow.getByTestId('zero-set-done')).toContainText('Liegt das Brett schräg?');
  await expect(panel.getByRole('button', { name: /Kante/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('zero-target')).toHaveCount(0);
  // … and the history of the job's zeros has an entry – the point that was WRITTEN (the fake's status report still carries
  // the old zero, X 600 / Y 1200, so an entry made from the report would say that)
  const history = page.getByTestId('zero-history').locator('li.part');
  await expect(history).toHaveCount(1);
  await expect(history).toContainText('X 612.50 · Y 1207.00');
});

test('③ the same flow with the cutter: the hold writes where it stands, not where the target is', async ({
  page,
}) => {
  await ready(page);
  await goTo(page, 'Einrichten', 'Nullpunkt');
  const flow = page.getByTestId('zero-flow');
  const panel = page.getByTestId('tool-panel');
  await flow.getByRole('button', { name: 'Ziel antippen' }).click();
  await tapTarget(page);
  await expect(page.getByTestId('zero-target')).toBeVisible();
  // The cutter is the card's own choice; choosing it by hand is the same (and the target is still offered)
  const reference = flow.getByRole('group', { name: 'Nullpunkt kommt auf' });
  await reference.getByRole('button', { name: 'Fräser' }).click();
  await expect(flow.getByTestId('zero-preview')).toHaveAttribute('data-reference', 'tool');
  await expect(flow.getByTestId('zero-at')).toContainText('Fräser steht auf X 0.00 · Y 0.00');
  await expect(panel.locator('button.hold')).toHaveCount(0);
  await expect(writingHolds(flow)).toHaveCount(1);
  await expect(writingHolds(flow)).toContainText('Nullpunkt hier setzen (Fräser)');
  // The picture's panel names its subject, the TARGET; the card's preview is for the cutter and does not
  await expect(panel.getByTestId('zero-shift')).toContainText('Ziel:');
  await expect(flow.getByTestId('zero-preview-shift')).not.toContainText('Ziel');
  await hold(page, /^Nullpunkt hier setzen \(Fräser\)/);
  // the cutter's own machine place – not the tapped point
  await expect.poll(() => zeroWrites(page)).toEqual(['G10 L2 P0 X600 Y1200']);
  // … and the history entry is that place too
  await expect(page.getByTestId('zero-history').locator('li.part')).toContainText(
    'X 600.00 · Y 1200.00',
  );
  // the zero tool goes on to the edge with it (the spec: after any write of the card while the tool has its target)
  await expect(panel.getByRole('button', { name: /Kante/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(flow.getByTestId('zero-set-done')).toContainText('Liegt das Brett schräg?');
});

test('③ every hold of the card held after a target tap writes the zero once – and only the card has one', async ({
  page,
}) => {
  await ready(page);
  await goTo(page, 'Einrichten', 'Nullpunkt');
  const flow = page.getByTestId('zero-flow');
  await flow.getByRole('button', { name: 'Ziel antippen' }).click();
  await tapTarget(page);
  await expect(page.getByTestId('zero-target')).toBeVisible();
  await flow
    .getByRole('group', { name: 'Nullpunkt kommt auf' })
    .getByRole('button', { name: 'Ziel im Bild' })
    .click();
  // In the whole page the writing holds with the words of the flow: one, in the card
  await expect(writingHolds(page.locator('body'))).toHaveCount(1);
  await expect(writingHolds(page.getByTestId('tool-panel'))).toHaveCount(0);
  const before = (await zeroWrites(page)).length;
  await hold(page, /^Nullpunkt aufs Ziel setzen/);
  await expect.poll(async () => (await zeroWrites(page)).length).toBe(before + 1);
  // and it did not repeat
  await page.waitForTimeout(500);
  expect((await zeroWrites(page)).length).toBe(before + 1);
});

test('the zero tool in the Job: no hold, a button leads to the card with the target chosen – and writes nothing', async ({
  page,
}) => {
  await ready(page);
  await goTo(page, 'Job');
  await stageTool(page, 'Nullpunkt').click();
  const panel = page.getByTestId('tool-panel');
  await expect(panel).toContainText('Ecke des Werkstücks antippen');
  await tapTarget(page);
  // The picture refines the target (loupe, nudge pad, the numbers); there is nothing to hold here
  await expect(panel.getByTestId('loupe')).toBeVisible();
  await expect(panel.getByTestId('zero-shift')).toBeVisible();
  await expect(panel.locator('button.hold')).toHaveCount(0);
  const handOver = panel.getByTestId('zero-to-flow');
  await expect(handOver).toBeVisible();
  await expect(panel.getByTestId('zero-in-card')).toHaveCount(0);
  await handOver.click();
  // The card, with "Ziel im Bild" chosen; the tap wrote nothing
  const flow = page.getByTestId('zero-flow');
  await expect(flow).toBeVisible();
  await expect(flow.getByTestId('zero-preview')).toHaveAttribute('data-reference', 'target');
  await page.waitForTimeout(300);
  expect(await zeroWrites(page)).toEqual([]);
  // Now the card is what the screen shows: the line replaces the button
  await expect(panel.getByTestId('zero-in-card')).toBeVisible();
  await expect(panel.getByTestId('zero-to-flow')).toHaveCount(0);
  await hold(page, /^Nullpunkt aufs Ziel setzen/);
  await expect.poll(async () => (await zeroWrites(page)).length).toBe(1);
});

test('Einrichten → Nullpunkt: "X = 0 … XYZ = 0" (under Mehr Optionen) write only when held', async ({
  page,
}) => {
  await ready(page);
  await goTo(page, 'Einrichten', 'Nullpunkt');
  for (const axes of ['X', 'Y', 'Z', 'XY', 'XYZ']) {
    const words = [...axes].map((a) => `${a}0`).join(' ');
    const line = `G10 L20 P0 ${words}`;
    await page.getByRole('button', { name: new RegExp(`^${axes} = 0`) }).click();
    await page.waitForTimeout(200);
    expect(await sent(page)).not.toContain(line);
    await hold(page, new RegExp(`^${axes} = 0`));
    await expect.poll(() => sent(page)).toContain(line);
  }
});

test('the hand-over line follows the card: with the bottom sheet folded to its handle (820 × 1180) a button leads to it, and lifts the sheet', async ({
  page,
}) => {
  // Upright, the panel is a bottom sheet with three rests; at "peek" the card is in the page and not on the screen. Measured on the
  // first run of Stage 4: the line said "Setzen in der Karte" there, with the card (`zero-flow`) not visible.
  await page.setViewportSize({ width: 820, height: 1180 });
  await ready(page);
  await goTo(page, 'Einrichten', 'Nullpunkt');
  const flow = page.getByTestId('zero-flow');
  const panel = page.getByTestId('tool-panel');
  const sheet = page.locator('[data-slot="sheet"]');
  await flow.getByRole('button', { name: 'Ziel antippen' }).click();
  await tapTarget(page);
  await expect(page.getByTestId('zero-target')).toBeVisible();

  // the sheet is up (its "half" rest): the card is in sight and the line says where it writes
  await expect(sheet).toHaveAttribute('data-level', 'half');
  await expect(flow).toBeVisible();
  await expect(panel.getByTestId('zero-in-card')).toBeVisible();
  await expect(panel.getByTestId('zero-to-flow')).toHaveCount(0);

  // folded to its handle: the card is hidden, so the line is the way to it – a button, a full target
  await page.locator('[data-slot="sheet-handle"]').click();
  await expect(sheet).toHaveAttribute('data-level', 'peek');
  await expect(flow).toBeHidden();
  await expect(panel.getByTestId('zero-in-card')).toHaveCount(0);
  const button = panel.getByTestId('zero-to-flow');
  await expect(button).toBeVisible();
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);

  // a tap lifts the sheet (the view is already the card's – nothing else would), the card is in sight with "Ziel im Bild" offered,
  // and nothing was written
  await button.click();
  await expect(sheet).toHaveAttribute('data-level', 'half');
  await expect(flow).toBeVisible();
  await expect(panel.getByTestId('zero-in-card')).toBeVisible();
  await expect(panel.getByTestId('zero-to-flow')).toHaveCount(0);
  await expect(
    flow.getByRole('group', { name: 'Nullpunkt kommt auf' }).getByRole('button', {
      name: 'Ziel im Bild',
    }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(await zeroWrites(page)).toEqual([]);
});
