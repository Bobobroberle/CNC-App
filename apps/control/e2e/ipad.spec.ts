import { readFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import {
  boardToWork,
  camDom,
  camScroller,
  closeDrawers,
  closeJog,
  connect,
  drawShape,
  drawThreePlates,
  expectReadableHint,
  goTo,
  inReach,
  installFakeCameraPi,
  installFakeFluidNC,
  moreOptions,
  numberIn,
  onStage,
  openApp,
  openCam,
  openDemo,
  openJog,
  openParts,
  openProperties,
  partKind,
  reasonHint,
  rested,
  restingTable,
  SAFETY_MIN,
  seedCamera,
  seedTools,
  selectNoParts,
  selectPart,
  sent,
  stageMode,
  stageTool,
  stripButton,
  tableGeometry,
  tableSpot,
  tableWork,
  TARGET_MIN,
  tool,
  type PropsTab,
} from './helpers';

/**
 * Touch on the iPad Air: real multi-touch through the DevTools protocol
 * (the `ipad` project in playwright.config.ts). Gestures move the view only;
 * whatever is held to move the machine lets go when the touch is lost.
 *
 * The drawing workspace is Layout M (Stage 3.2): a tool column, one bar in the top row, a strip under the picture and three
 * windows over it (the parts, the properties with the tabs "Teil" and "Zeichnung", the problems) – no panel beside the picture,
 * no bottom sheet. The cases below reach it through the helpers of `e2e/cam.ts` (`openProperties`, `openParts`, `closeDrawers`,
 * `tool`, `stripButton` …). A window over the table takes the touches that land on it, so a case reads what it needs in a window
 * (`inProperties`, `inParts`, `cardSays`) and puts it away before the next finger goes to the table.
 *
 * VOID with Layout M, deleted and not ported (decision 11 of `docs/cam-umbau-entscheidungen.md`: there is no 800 × 600 machine
 * screen, the targets are a desktop with a mouse and perhaps an iPad):
 *   - the `the machine screen (800 × 600), touched` describe – the bar in the head row of the sheet and the closed button there;
 *     both cases are the two cases above them (the bar under a finger, the closed control) with no sheet to measure;
 *   - "a finger on a part of the table brings its card into view; a second finger resting on the panel keeps the panel where it
 *     is" – the card, the panel that scrolled to it and `revealDecision` (R1–R7) are gone; it is replaced by "the windows by
 *     finger" (what lies over the table takes the touches that land on it);
 *   - in the cases that stay: the card's `data-reveal` marks, the pinned head, the panel's scroll position and the sheet's rests.
 * Touch targets: the chrome's controls are 44 px (`TARGET_MIN`), PAUSE, NOT-HALT and the rest of the app keep 48 and more
 * (`SAFETY_MIN`); the long press that names a symbol button is measured with a finger in `e2e/camchrome.spec.ts` (tablet project).
 */

interface Finger {
  id: number;
  x: number;
  y: number;
}

/** Fingers on the screen, sent as real touch events. */
class Touch {
  private down = new Map<number, Finger>();
  private constructor(private readonly cdp: CDPSession) {}

  static async on(page: Page): Promise<Touch> {
    return new Touch(await page.context().newCDPSession(page));
  }

  private send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel') {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchCancel'
          ? []
          : [...this.down.values()].map((f) => ({
              id: f.id,
              x: f.x,
              y: f.y,
              radiusX: 8,
              radiusY: 8,
            })),
    });
  }

  async start(...fingers: Finger[]) {
    for (const f of fingers) this.down.set(f.id, f);
    await this.send('touchStart');
  }

  /** Moves fingers to new places in a few steps, like a hand does. */
  async move(to: Finger[], steps = 6) {
    const from = to.map((f) => this.down.get(f.id)!);
    for (let i = 1; i <= steps; i++) {
      to.forEach((f, k) => {
        const a = from[k]!;
        this.down.set(f.id, {
          id: f.id,
          x: a.x + ((f.x - a.x) * i) / steps,
          y: a.y + ((f.y - a.y) * i) / steps,
        });
      });
      await this.send('touchMove');
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }

  async end(...ids: number[]) {
    for (const id of ids.length ? ids : [...this.down.keys()]) this.down.delete(id);
    await this.send('touchEnd');
  }

  /**
   * Lifts some of the fingers and keeps the others down. (`end` sends the fingers that remain – which is what
   * lifts them all when none is left, and what would lift the wrong ones here: the protocol's `touchEnd` names the
   * points that are released.)
   */
  async lift(...ids: number[]) {
    const gone = ids.map((id) => this.down.get(id)!);
    await this.cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: gone.map((f) => ({ id: f.id, x: f.x, y: f.y, radiusX: 8, radiusY: 8 })),
    });
    for (const id of ids) this.down.delete(id);
  }

  /** The system takes the touches away (a system gesture, a palm). */
  async cancel() {
    this.down.clear();
    await this.send('touchCancel');
  }

  async tap(x: number, y: number, id = 1) {
    await this.start({ id, x, y });
    await this.end(id);
  }
}

const centre = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};

/** Scale and origin of the table view, as the painter last drew it. */
const tableView = async (page: Page) => {
  const text = (await page.getByTestId('table-view').getAttribute('data-view')) ?? '';
  const [scale = 0, originX = 0, originY = 0] = text.split(',').map(Number);
  return { scale, originX, originY };
};

const count = async (page: Page, line: string) =>
  (await sent(page)).filter((l) => l === line).length;

/**
 * What the frame that a finger draws on the table shows while it is down: the frame itself (`data-drawing-marquee`, a
 * text, '' when there is none) and the groups it would take on release (`data-drawing-marquee-hits`, JSON; null when
 * there is no frame, `[]` while it touches nothing) with whether their outline is on the picture
 * (`data-drawing-marquee-outline`). The count tag beside the frame is painted on the canvas and has no attribute.
 */
const frameOf = async (page: Page) => {
  const table = page.getByTestId('table-view');
  const text = await table.getAttribute('data-drawing-marquee-hits');
  return {
    frame: (await table.getAttribute('data-drawing-marquee')) ?? '',
    hits: text === null ? null : (JSON.parse(text) as number[]),
    outline: await table.getAttribute('data-drawing-marquee-outline'),
  };
};

/**
 * The windows of the drawing workspace (the parts, the properties, the problems) lie over the picture and take the touches that
 * land on them, so a case that reads something in one puts it away before the next finger comes down on the table. What is read
 * is read where an operator reads it – with the window open –, never from a window that is closed (a closed window is still in the
 * page, and a check made on it would pass for any text it holds).
 */
async function inProperties<T>(
  page: Page,
  tab: PropsTab,
  look: (win: Locator) => Promise<T>,
): Promise<T> {
  const win = await openProperties(page, tab);
  try {
    return await look(win);
  } finally {
    await closeDrawers(page);
  }
}

/** The same for the list of the parts (`cam-contours`) in the parts window */
async function inParts<T>(page: Page, look: (list: Locator) => Promise<T>): Promise<T> {
  const list = await openParts(page);
  try {
    return await look(list);
  } finally {
    await closeDrawers(page);
  }
}

/** What the card of the properties window calls the selection ("Rechteck 30 × 20 mm", "2 Teile"), read with the window open */
const cardSays = (page: Page, words: string | RegExp) =>
  inProperties(page, 'part', (win) => expect(win.getByTestId('cam-selected')).toContainText(words));

/** "Als .nc speichern" of the tab "Zeichnung", pressed with a finger: the program as text; the windows are put away after it */
const savedProgram = (page: Page) =>
  inProperties(page, 'drawing', async (win) => {
    const download = page.waitForEvent('download');
    await win.getByRole('button', { name: 'Als .nc speichern' }).tap();
    return readFileSync(await (await download).path(), 'utf8');
  });

/** Whether something else than the control lies at the middle of its box (the number pad over the field it fills) */
const coveredAtMiddle = (control: Locator) =>
  control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el !== document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  });

/** The deepest Z of a program and every Z it names */
const depthsOf = (text: string) => {
  const z = [...text.matchAll(/\bZ(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  return { deepest: Math.min(...z), z };
};

test('pinch zooms the table around the fingers, a double tap fits it again', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Beispiel laden' }).click();
  const canvas = page.getByTestId('stage-canvas');
  const { x, y, box } = await centre(canvas);
  await expect.poll(async () => (await tableView(page)).scale).toBeGreaterThan(0);
  const fitted = await tableView(page);
  // What lies under the middle between the fingers must still lie there afterwards.
  const under = (v: typeof fitted, sx: number) => (sx - box.x - v.originX) / v.scale;
  const before = under(fitted, x);

  const touch = await Touch.on(page);
  await touch.start({ id: 1, x: x - 40, y }, { id: 2, x: x + 40, y });
  await touch.move([
    { id: 1, x: x - 100, y },
    { id: 2, x: x + 100, y },
  ]);
  const zoomed = await tableView(page);
  expect(zoomed.scale / fitted.scale).toBeGreaterThan(2.3);
  expect(zoomed.scale / fitted.scale).toBeLessThan(2.7);
  expect(under(zoomed, x)).toBeCloseTo(before, 0);

  // Two fingers also carry the picture along while they zoom.
  await touch.move([
    { id: 1, x: x - 40, y: y + 30 },
    { id: 2, x: x + 160, y: y + 30 },
  ]);
  const carried = await tableView(page);
  expect(under(carried, x + 60)).toBeCloseTo(before, 0);
  expect(carried.originY - zoomed.originY).toBeCloseTo(30, 0);
  await touch.end();

  // Double tap: back to the whole job – and from there, closer to the spot.
  await touch.tap(x, y);
  await touch.tap(x, y);
  await expect.poll(async () => (await tableView(page)).scale).toBeCloseTo(fitted.scale, 2);
  await page.waitForTimeout(400);
  await touch.tap(x - 60, y);
  await touch.tap(x - 60, y);
  await expect.poll(async () => (await tableView(page)).scale / fitted.scale).toBeCloseTo(2.5, 1);
});

test('a pan or a pinch never gives the tap tool a point, a tap does', async ({ page }) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  // The connection's area is a list without the picture: back to the step.
  await goTo(page, 'Job');
  await page.evaluate(() => {
    (window as unknown as { __status: string }).__status =
      '<Idle|MPos:100.000,200.000,-10.000|FS:0,0|WCO:0.000,0.000,0.000>';
  });
  await expect(stageTool(page, 'Hinfahren')).toHaveAttribute('aria-pressed', 'true');
  const panel = page.getByTestId('tool-panel');
  await expect(panel).toContainText('Stelle antippen');
  const { x, y } = await centre(page.getByTestId('stage-canvas'));
  const touch = await Touch.on(page);
  const start = await tableView(page);

  // One finger drags the view, quickly and slowly, and ends where it started.
  await touch.start({ id: 1, x, y });
  await touch.move([{ id: 1, x: x + 90, y: y + 20 }]);
  await touch.end();
  await touch.start({ id: 1, x, y });
  await touch.move([{ id: 1, x: x + 60, y }], 3);
  await touch.move([{ id: 1, x, y }], 3);
  await touch.end();
  expect((await tableView(page)).originX).not.toBeCloseTo(start.originX, 0);
  // Two fingers zoom; they lift one after the other.
  await touch.start({ id: 1, x: x - 30, y }, { id: 2, x: x + 30, y });
  await touch.move([
    { id: 1, x: x - 70, y },
    { id: 2, x: x + 70, y },
  ]);
  await touch.end(2);
  await touch.end(1);
  // The system takes a touch away in mid-tap.
  await touch.start({ id: 1, x, y });
  await touch.cancel();
  await page.waitForTimeout(700);
  await expect(panel).toContainText('Stelle antippen');
  await expect(panel).not.toHaveClass(/has-result/);

  // A plain tap gives the point.
  await touch.tap(x - 50, y + 10);
  await expect(panel).toHaveClass(/has-result/);
  await expect(panel).toContainText('X ');
  // Nothing of all that moved the machine.
  expect((await sent(page)).filter((l) => l.startsWith('$J=') || l.startsWith('G0'))).toEqual([]);
});

test('a hold lets go when the finger slides off, a second finger lands or the app is left', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await openJog(page);
  const button = page.getByRole('button', { name: /^Referenzfahrt/ }).first();
  await expect(button).toBeEnabled();
  await button.scrollIntoViewIfNeeded();
  const { x, y, box } = await centre(button);
  const touch = await Touch.on(page);
  const filled = () =>
    button.evaluate((b) => Number(getComputedStyle(b).getPropertyValue('--hold')));

  // The finger slides off the button sideways and stays down.
  await touch.start({ id: 1, x, y });
  await expect.poll(filled).toBeGreaterThan(0.1);
  await touch.move([{ id: 1, x: box.x - 60, y }]);
  await page.waitForTimeout(1100);
  await touch.end();
  expect(await count(page, '$H')).toBe(0);

  // A second finger lands somewhere else.
  const stage = await centre(page.getByTestId('stage-canvas'));
  await touch.start({ id: 1, x, y });
  await expect.poll(filled).toBeGreaterThan(0.1);
  await touch.start({ id: 2, x: stage.x, y: stage.y });
  await page.waitForTimeout(1100);
  await touch.end();
  expect(await count(page, '$H')).toBe(0);

  // The system takes the touch (pointercancel).
  await touch.start({ id: 1, x, y });
  await expect.poll(filled).toBeGreaterThan(0.1);
  await touch.cancel();
  await page.waitForTimeout(1100);
  expect(await count(page, '$H')).toBe(0);

  // The app goes to the background while the finger is down.
  await touch.start({ id: 1, x, y });
  await expect.poll(filled).toBeGreaterThan(0.1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1100);
  await touch.end();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await count(page, '$H')).toBe(0);

  // Held to the end, it confirms – once.
  await touch.start({ id: 1, x, y });
  await expect.poll(() => count(page, '$H')).toBe(1);
  await touch.end();
});

test('continuous jog and the joystick stop when the touch is lost', async ({ page }) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  await openJog(page);
  await page.evaluate(() => {
    (window as unknown as { __status: string }).__status =
      '<Idle|MPos:100.000,100.000,-10.000|FS:0,0|WCO:0.000,0.000,0.000>';
  });
  await page.getByRole('button', { name: 'Dauer' }).click();
  const button = page.getByRole('button', { name: /^X\+/ });
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeEnabled();
  const { x, y, box } = await centre(button);
  const touch = await Touch.on(page);
  const jogs = async () => (await sent(page)).filter((l) => l.startsWith('$J=')).length;
  const stops = () => count(page, '0x85');

  // The system takes the touch away.
  await touch.start({ id: 1, x, y });
  await expect.poll(jogs).toBe(1);
  expect(await stops()).toBe(0);
  await touch.cancel();
  await expect.poll(stops).toBe(1);

  // The finger slides off the button.
  await touch.start({ id: 1, x, y });
  await expect.poll(jogs).toBe(2);
  await touch.move([{ id: 1, x: box.x + box.width + 50, y }]);
  await expect.poll(stops).toBe(2);
  await touch.end();
  expect(await stops()).toBe(2);

  // The app goes to the background.
  await touch.start({ id: 1, x, y });
  await expect.poll(jogs).toBe(3);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(stops).toBe(3);
  await touch.end();
  expect(await stops()).toBe(3);

  // The joystick: pulled to the right, then the touch is cancelled.
  await page.getByRole('button', { name: 'Joystick', exact: true }).last().click();
  const stick = page.getByTestId('jogstick').last();
  await stick.scrollIntoViewIfNeeded();
  const s = await centre(stick);
  await touch.start({ id: 1, x: s.x, y: s.y });
  await touch.move([{ id: 1, x: s.x + 50, y: s.y }]);
  await expect.poll(jogs).toBeGreaterThan(3);
  await touch.cancel();
  await expect.poll(stops).toBe(4);
  const after = await jogs();
  await page.waitForTimeout(400);
  expect(await jogs()).toBe(after);
});

test('NOT-HALT answers the touch itself, also while another finger holds the stage', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  // The connection's area is a list without the picture: back to the step.
  await goTo(page, 'Job');
  const stage = await centre(page.getByTestId('stage-canvas'));
  const estop = await centre(page.getByRole('button', { name: 'NOT-HALT' }));
  const touch = await Touch.on(page);
  await touch.start({ id: 1, x: stage.x, y: stage.y });
  await touch.move([{ id: 1, x: stage.x + 40, y: stage.y }]);
  // Finger down, not lifted yet: the stop is already sent.
  await touch.start({ id: 2, x: estop.x, y: estop.y });
  await expect.poll(() => count(page, '\u0018')).toBe(1);
  await touch.end();
});

test('pinch zooms the camera picture and a tap still hits the same spot', async ({ page }) => {
  await installFakeFluidNC(page);
  await seedCamera(page, -10);
  await openApp(page);
  await connect(page);
  // The connection's area is a list without the picture: back to the step.
  await goTo(page, 'Job');
  await page.evaluate(() => {
    (window as unknown as { __status: string }).__status =
      '<Idle|MPos:100.000,200.000,-10.000|FS:0,0|WCO:0.000,0.000,0.000>';
  });
  await stageMode(page, 'Kamera').click();
  await page
    .getByTestId('camera-stage')
    .getByRole('button', { name: 'Kamera einschalten' })
    .click();
  const overlay = page.getByTestId('camera-overlay');
  await expect(overlay).toBeVisible();
  await expect.poll(() => overlay.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  const stage = page.getByTestId('camera-stage');
  const panel = page.getByTestId('tool-panel');
  const box = (await overlay.boundingBox())!;
  // A spot left and above the middle of the picture, clear of the hint along the lower edge.
  const spot = { x: box.x + box.width * 0.35, y: box.y + box.height * 0.3 };
  const point = async () => {
    const text = (await panel.locator('.tool-point').textContent()) ?? '';
    return text
      .replace(/−/g, '-')
      .match(/-?\d+\.\d/g)!
      .map(Number);
  };
  const touch = await Touch.on(page);

  await touch.tap(spot.x, spot.y);
  await expect(panel).toHaveClass(/has-result/);
  const whole = await point();
  await page.getByRole('button', { name: 'Punkt verwerfen' }).click();
  await expect(panel).not.toHaveClass(/has-result/);

  // Double tap: closer, around the spot – and no point for the tool from it.
  await page.waitForTimeout(400);
  await touch.tap(spot.x, spot.y);
  await touch.tap(spot.x, spot.y);
  await expect(stage).toHaveAttribute('data-zoom', '2.5');
  await expect(panel).not.toHaveClass(/has-result/);
  // The same place on the screen is still the same place on the table.
  await page.waitForTimeout(400);
  await touch.tap(spot.x, spot.y);
  await expect(panel).toHaveClass(/has-result/);
  const zoomed = await point();
  expect(Math.abs(zoomed[0]! - whole[0]!)).toBeLessThan(0.3);
  expect(Math.abs(zoomed[1]! - whole[1]!)).toBeLessThan(0.3);
  // Zoomed in, a step on the screen is a smaller step on the table.
  await touch.tap(spot.x + 50, spot.y);
  await expect.poll(async () => (await point())[0]! - zoomed[0]!).not.toBe(0);
  const stepZoomed = Math.abs((await point())[0]! - zoomed[0]!);

  // Two fingers zoom further; the button brings the whole picture back.
  await touch.start(
    { id: 1, x: spot.x - 30, y: spot.y + 60 },
    { id: 2, x: spot.x + 30, y: spot.y + 60 },
  );
  await touch.move([
    { id: 1, x: spot.x - 60, y: spot.y + 60 },
    { id: 2, x: spot.x + 60, y: spot.y + 60 },
  ]);
  await touch.end();
  await expect.poll(async () => Number(await stage.getAttribute('data-zoom'))).toBeGreaterThan(4);
  await page.getByTestId('camera-zoom-reset').click();
  await expect(stage).toHaveAttribute('data-zoom', '1');
  await page.waitForTimeout(400);
  await touch.tap(spot.x, spot.y);
  await touch.tap(spot.x + 50, spot.y);
  await expect
    .poll(async () => Math.abs((await point())[0]! - whole[0]!))
    .toBeGreaterThan(stepZoomed * 2);
});

// ---------- finger tools: things on the picture follow the finger, the view keeps its gestures ----------

test('a finger on a measured point moves the point; beside it the view pans, two fingers zoom', async ({
  page,
}) => {
  await openDemo(page);
  await stageTool(page, 'Messen').click();
  const touch = await Touch.on(page);
  const hole1 = await tableSpot(page, boardToWork(20, 20));
  const hole2 = await tableSpot(page, boardToWork(220, 20));
  await touch.tap(hole1.x, hole1.y);
  await page.waitForTimeout(400);
  await touch.tap(hole2.x, hole2.y);
  const distance = async () => numberIn(await page.getByTestId('measure-distance').textContent());
  await expect.poll(async () => Math.abs((await distance()) - 200)).toBeLessThan(1.5);
  const whole = await distance();
  const view = await tableGeometry(page);

  // The finger takes the second point 50 px to the left; the table stays where it is.
  await touch.start({ id: 1, x: hole2.x + 6, y: hole2.y - 5 });
  await touch.move([{ id: 1, x: hole2.x - 44, y: hole2.y - 5 }], 10);
  await touch.end();
  const dragged = (await distance()) - whole;
  expect(dragged).toBeLessThan(-28 / view.scale);
  expect(dragged).toBeGreaterThan(-52 / view.scale);
  expect(await tableGeometry(page)).toEqual(view);

  // Beside the points one finger pans, two fingers zoom – the measurement stays.
  const kept = await distance();
  const free = { x: hole1.x + 80, y: hole1.y - 110 };
  expect(await onStage(page, free)).toBe(true);
  await touch.start({ id: 1, x: free.x, y: free.y });
  await touch.move([{ id: 1, x: free.x + 30, y: free.y + 8 }], 6);
  await touch.move([{ id: 1, x: free.x + 30.5, y: free.y + 8 }], 2);
  await touch.end();
  await page.waitForTimeout(500);
  const panned = await tableGeometry(page);
  expect(panned.originX - view.originX).toBeGreaterThan(20);
  await touch.start(
    { id: 1, x: free.x - 30, y: free.y - 40 },
    { id: 2, x: free.x + 30, y: free.y - 40 },
  );
  await touch.move([
    { id: 1, x: free.x - 60, y: free.y - 40 },
    { id: 2, x: free.x + 60, y: free.y - 40 },
  ]);
  await touch.end();
  await page.waitForTimeout(500);
  expect((await tableGeometry(page)).scale / panned.scale).toBeGreaterThan(1.7);
  expect(await distance()).toBe(kept);
});

test('a clamp follows the finger and its corner resizes it; a lost touch leaves it where it is', async ({
  page,
}) => {
  await openDemo(page);
  await stageTool(page, 'Spannmittel').click();
  const table = page.getByTestId('table-view');
  const panel = page.getByTestId('tool-panel');
  const touch = await Touch.on(page);
  const zone = async () =>
    ((await table.getAttribute('data-zone')) ?? '').split(',').map(Number) as number[];

  // A tap on the cutter's way along the lower edge of the sign plate.
  const at = boardToWork(100, 40);
  const spot = await tableSpot(page, at);
  expect(await onStage(page, spot)).toBe(true);
  await touch.tap(spot.x, spot.y);
  await expect(panel.getByTestId('zone-warning')).toContainText('Zwinge 2 liegt in der Fräsbahn');
  const placed = await zone();
  expect(placed[2]! - placed[0]!).toBeCloseTo(60, 0);
  expect((placed[0]! + placed[2]!) / 2).toBeCloseTo(at.x, 0);
  const view = await tableGeometry(page);

  // The finger carries it 70 px up, into the plate; a second finger on the way changes nothing.
  await touch.start({ id: 1, x: spot.x, y: spot.y });
  await touch.move([{ id: 1, x: spot.x, y: spot.y - 40 }], 8);
  await touch.start({ id: 2, x: spot.x + 150, y: spot.y - 150 });
  await touch.move([
    { id: 1, x: spot.x, y: spot.y - 70 },
    { id: 2, x: spot.x + 190, y: spot.y - 150 },
  ]);
  await touch.end();
  const carried = await zone();
  const up = carried[1]! - placed[1]!;
  expect(up).toBeGreaterThan(50 / view.scale);
  expect(up).toBeLessThan(72 / view.scale);
  expect(carried[0]!).toBeCloseTo(placed[0]!, 0);
  expect(await tableGeometry(page)).toEqual(view);
  await expect(table).toHaveAttribute('data-zones', '2');

  // The system takes the touch in mid-drag: the clamp stays where it was let go of.
  const centre = await tableSpot(page, {
    x: (carried[0]! + carried[2]!) / 2,
    y: (carried[1]! + carried[3]!) / 2,
  });
  await touch.start({ id: 1, x: centre.x, y: centre.y });
  await touch.move([{ id: 1, x: centre.x + 40, y: centre.y }], 8);
  // Read once the last step of the move is on the picture: the clamp has followed the finger
  // and two looks a moment apart show it in the same place (a slow runner draws late).
  let mid: number[] = [];
  await expect
    .poll(
      async () => {
        const before = await zone();
        await page.waitForTimeout(250);
        mid = await zone();
        return mid.join() === before.join() && mid[0]! - carried[0]! > 20 / view.scale;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  await touch.cancel();
  await page.waitForTimeout(200);
  expect(await zone()).toEqual(mid);
  expect(mid[0]! - carried[0]!).toBeGreaterThan(20 / view.scale);

  // Its upper right corner under the finger: the corner follows, the opposite one stays.
  const corner = await tableSpot(page, { x: mid[2]!, y: mid[3]! });
  await touch.start({ id: 1, x: corner.x + 3, y: corner.y - 3 });
  await touch.move([{ id: 1, x: corner.x + 43, y: corner.y - 33 }], 10);
  await touch.end();
  const sized = await zone();
  expect(sized[0]!).toBeCloseTo(mid[0]!, 0);
  expect(sized[1]!).toBeCloseTo(mid[1]!, 0);
  expect(sized[2]! - mid[2]!).toBeGreaterThan(20 / view.scale);
  expect(sized[3]! - mid[3]!).toBeGreaterThan(12 / view.scale);
  await expect(panel.getByTestId('zone-selected')).not.toContainText('60 × 40 mm');

  // A tap beside it puts down the next one; "Löschen" removes the selected one.
  await panel.getByRole('button', { name: 'Schraube' }).click();
  const beside = await tableSpot(page, boardToWork(45, 12));
  expect(await onStage(page, beside)).toBe(true);
  await touch.tap(beside.x, beside.y);
  await expect(panel.getByTestId('zone-selected')).toContainText('Schraube 3');
  await expect(panel.getByTestId('zone-selected')).toContainText('Ø 12 mm');
  await expect(table).toHaveAttribute('data-zones', '3');
  await panel.getByRole('button', { name: 'Löschen' }).click();
  await expect(table).toHaveAttribute('data-zones', '2');
});

test('the zero by fingertip: tap, place it under the loupe with the finger, hold to set', async ({
  page,
}) => {
  await openDemo(page);
  await stageTool(page, 'Nullpunkt').click();
  const panel = page.getByTestId('tool-panel');
  const touch = await Touch.on(page);
  const corner = await tableSpot(page, boardToWork(0, 0));
  expect(await onStage(page, { x: corner.x + 5, y: corner.y - 4 })).toBe(true);
  await touch.tap(corner.x + 5, corner.y - 4);
  const shift = async () => {
    const text = (await page.getByTestId('zero-shift').textContent()) ?? '';
    return {
      x: numberIn(/X ([+−\d,]+)/.exec(text)![1]!.replace('+', '')),
      y: numberIn(/Y ([+−\d,]+)/.exec(text)![1]!.replace('+', '')),
    };
  };
  const tapped = await shift();
  expect(Math.abs(tapped.x + 20)).toBeLessThan(8);

  // A finger in the loupe: 48 px to the left are 4 mm to the right for the mark.
  const loupe = await centre(panel.getByTestId('loupe'));
  await touch.start({ id: 1, x: loupe.x, y: loupe.y });
  await touch.move([{ id: 1, x: loupe.x - 48, y: loupe.y + 24 }], 8);
  await touch.end();
  expect((await shift()).x).toBeCloseTo(tapped.x + 4, 1);
  expect((await shift()).y).toBeCloseTo(tapped.y + 2, 1);
  // The fine step by a tap.
  const left = await centre(panel.getByRole('button', { name: 'Marke nach links (X−)' }));
  await touch.tap(left.x, left.y);
  expect((await shift()).x).toBeCloseTo(tapped.x + 3.9, 1);

  // The tool only places the target (Stage 4): no hold in its panel – a finger's tap on the hand-over leads to the
  // card, which is the one writer; a tap on ITS button sets nothing, holding it does, and the tool goes on to the edge.
  await expect(panel.locator('button.hold')).toHaveCount(0);
  const tile = page.getByTestId('position-tile');
  const before = await tile.textContent();
  const handOver = await centre(panel.getByTestId('zero-to-flow'));
  await touch.tap(handOver.x, handOver.y);
  const flow = page.getByTestId('zero-flow');
  await expect(flow.getByTestId('zero-preview')).toHaveAttribute('data-reference', 'target');
  const button = await centre(page.getByRole('button', { name: /^Nullpunkt aufs Ziel setzen/ }));
  await touch.tap(button.x, button.y);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('zero-set-done')).toHaveCount(0);
  expect(await tile.textContent()).toBe(before);
  await touch.start({ id: 1, x: button.x, y: button.y });
  await expect(page.getByTestId('zero-set-done')).toContainText('Nullpunkt X/Y gesetzt');
  await touch.end();
  await expect.poll(() => tile.textContent()).not.toBe(before);
  await stageMode(page, 'Tisch').click();
  await expect(panel.getByRole('button', { name: /Kante/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('a part of the drawing follows the finger; a tap beside it lets go, the view stays', async ({
  page,
}) => {
  // No machine needed: arranging a drawing works at the kitchen table too.
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const bar = camDom(page).bar;
  const touch = await Touch.on(page);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  await drawShape(page, 'Rechteck');
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '20',
    'X links (mm)': '20',
    'Y unten (mm)': '15',
  });
  // The small plate inside the large one is selected, as the thing added last.
  expect(await box()).toEqual([20, 15, 50, 35]);
  await page.waitForTimeout(400);

  // A tap beside both lets go of it. The spot is whichever side of the job is free.
  const free = async (...spots: { x: number; y: number }[]) => {
    for (const work of spots) {
      const spot = await tableSpot(page, work);
      if (await onStage(page, spot)) return spot;
    }
    throw new Error('no free spot beside the drawing');
  };
  const outside = await free({ x: 50, y: -12 }, { x: 50, y: 72 }, { x: -12, y: 30 });
  await touch.tap(outside.x, outside.y);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(bar).toHaveAttribute('data-state', 'none');

  // A finger on the small plate's edge while it is NOT selected takes nothing: a press selects nothing, and a drag
  // from a part that is not selected draws a frame. The plate stays where it is, the view rests.
  const view = await tableGeometry(page);
  // (a quarter of its lower side: clear of its corners and of the middle of the side, which are handles once it is
  // selected – a finger there would pull the size, not carry the plate)
  const grip = await tableSpot(page, { x: 27.5, y: 15 });
  expect(await onStage(page, grip)).toBe(true);
  await touch.start({ id: 1, x: grip.x, y: grip.y });
  // (up and to the right, into the small plate. Measured with the first version of this drag, down and to the right: the frame's
  // near edge lay at y = 15.0 – exactly on the plate's own edge (`data-drawing-marquee` 27.5,8.5,37.3,15.0) – and it took only
  // the large plate (`hits` [1]): a frame that merely meets a box's edge takes it or not by the rounding at that edge, and that
  // is not what this case is about. Up and into the plate (27.5,15.0,37.3,21.5) it takes both.)
  await touch.move([{ id: 1, x: grip.x + 60, y: grip.y - 40 }], 10);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(2);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  // The frame took what it touches: both plates, which lie round the spot where it began – and nothing moved
  await expect.poll(box).toEqual([0, 0, 100, 60]);
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  expect(await tableGeometry(page)).toEqual(view);
  await page.waitForTimeout(400);
  await touch.tap(outside.x, outside.y);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await page.waitForTimeout(400);

  // A tap on the edge takes the small plate – alone, and where it was: the frame did not move it
  await touch.tap(grip.x, grip.y);
  await expect.poll(box).toEqual([20, 15, 50, 35]);
  await expect(bar).toHaveAttribute('data-numbers', '2');
  await cardSays(page, 'Rechteck 30 × 20 mm');
  await page.waitForTimeout(400);
  // Now a finger on the edge carries it: the plate goes with the finger, the view rests.
  await touch.start({ id: 1, x: grip.x, y: grip.y });
  await touch.move([{ id: 1, x: grip.x + 80, y: grip.y - 50 }], 10);
  const carried = await rested(page, box);
  // The finger went 80 px right and 50 px up, less the few pixels a touch may wobble;
  // the plate's corner lands on whole millimetres.
  expect(carried[0]! - 20).toBeGreaterThan(60 / view.scale - 0.5);
  expect(carried[0]! - 20).toBeLessThan(82 / view.scale + 0.5);
  expect(carried[1]! - 15).toBeGreaterThan(32 / view.scale - 0.5);
  expect(carried[1]! - 15).toBeLessThan(52 / view.scale + 0.5);
  expect(carried[0]! % 1).toBe(0);
  expect(carried[1]! % 1).toBe(0);
  expect(carried[2]! - carried[0]!).toBeCloseTo(30, 1);
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  // Let go, it stays where it was put – on the picture and in the numbers – and the job is made anew.
  await page.waitForTimeout(400);
  expect(await box()).toEqual(carried);
  expect(await tableGeometry(page)).toEqual(view);
  await expect(page.getByTestId('cam-top').getByLabel('Breite Kontur 2 (mm)')).toHaveValue('30');
  await inProperties(page, 'part', async (win) => {
    await expect(win.getByLabel('X links (mm)', { exact: true })).toHaveValue(String(carried[0]));
  });

  // Inside the large plate, away from every line, two fingers zoom the view as ever (one finger would draw a frame).
  const left = await tableSpot(page, { x: 15, y: 52 });
  const right = await tableSpot(page, { x: 85, y: 52 });
  await touch.start({ id: 1, x: left.x, y: left.y }, { id: 2, x: right.x, y: right.y });
  await touch.move([
    { id: 1, x: left.x - 60, y: left.y },
    { id: 2, x: right.x + 60, y: right.y },
  ]);
  await touch.end();
  await page.waitForTimeout(400);
  const zoomed = await tableGeometry(page);
  expect(zoomed.scale).toBeGreaterThan(view.scale * 1.2);
  expect(await box()).toEqual(carried);

  // A tap there means the large plate: the smallest shape around the finger.
  const inside = await tableSpot(page, { x: 12, y: 50 });
  expect(await onStage(page, inside)).toBe(true);
  await touch.tap(inside.x, inside.y);
  await cardSays(page, 'Rechteck 100 × 60 mm');
  // A touch the system takes away leaves the part where the finger had brought it.
  // Its outline, wherever the zoomed view shows a piece of it.
  // Away from its corners and the middles of its sides: those are its handles now.
  const rim = await free({ x: 25, y: 60 }, { x: 0, y: 15 }, { x: 25, y: 0 }, { x: 100, y: 15 });
  await touch.start({ id: 1, x: rim.x, y: rim.y });
  await touch.move([{ id: 1, x: rim.x, y: rim.y + 40 }], 8);
  const mid = await rested(page, box);
  await touch.cancel();
  await expect.poll(box).toEqual(mid);
  expect(await rested(page, box)).toEqual(mid);
  expect(mid[1]!).toBeLessThan(-20 / zoomed.scale + 0.5);
});

test('the handles of a drawn shape follow the finger; delete and undo are buttons', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const top = page.getByTestId('cam-top');
  const touch = await Touch.on(page);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  // One tap on the shape: it lies on the table, selected.
  await tool(page, 'Rechteck').tap();
  await expect.poll(box).toEqual([0, 0, 100, 60]);
  const view = await restingTable(page);

  // The handle on its upper right corner under the finger: wider and higher, the lower left stays.
  const corner = await tableSpot(page, { x: 100, y: 60 });
  const to = await tableSpot(page, { x: 130, y: 80 });
  expect(await onStage(page, corner)).toBe(true);
  // A finger is not exact: 10 px beside the handle still takes it.
  await touch.start({ id: 1, x: corner.x + 10, y: corner.y - 8 });
  await touch.move([{ id: 1, x: to.x + 10, y: to.y - 8 }], 10);
  await expect(table).toHaveAttribute('data-drawing-label', /^1\d\d × \d\d mm$/);
  const pulled = await rested(page, box);
  expect(pulled.slice(0, 2)).toEqual([0, 0]);
  expect(pulled[2]!).toBeGreaterThan(122);
  expect(pulled[2]!).toBeLessThanOrEqual(130);
  expect(pulled[3]!).toBeGreaterThan(72);
  expect(pulled[3]!).toBeLessThanOrEqual(80);
  // The view rests while a handle is held.
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  await expect(table).not.toHaveAttribute('data-drawing-label');
  await expect.poll(box).toEqual(pulled);
  // The size is in the top bar the whole time, and in the window's card
  await expect(top.getByLabel('Breite Kontur 1 (mm)')).toHaveValue(String(pulled[2]));
  await inProperties(page, 'part', async (win) => {
    await expect(win.getByLabel('Breite (mm)', { exact: true })).toHaveValue(String(pulled[2]));
    await expect(win.getByTestId('cam-selected')).toContainText(
      `Rechteck ${pulled[2]} × ${pulled[3]} mm`,
    );
  });

  // A touch the system takes away leaves the shape as the finger had made it; it no longer follows.
  await restingTable(page);
  const side = await tableSpot(page, { x: pulled[2]!, y: pulled[3]! / 2 });
  await touch.start({ id: 1, x: side.x, y: side.y });
  await touch.move([{ id: 1, x: side.x - 40, y: side.y }], 8);
  const mid = await rested(page, box);
  expect(mid[2]!).toBeLessThan(pulled[2]!);
  await touch.cancel();
  await expect(table).not.toHaveAttribute('data-drawing-label');
  expect(await rested(page, box)).toEqual(mid);

  // A second finger lets go of the handle as well: the first one moving on changes nothing.
  await restingTable(page);
  const again = await tableSpot(page, { x: mid[2]!, y: mid[3]! / 2 });
  await touch.start({ id: 1, x: again.x, y: again.y });
  await touch.move([{ id: 1, x: again.x + 30, y: again.y }], 6);
  const held = await rested(page, box);
  expect(held[2]!).toBeGreaterThan(mid[2]!);
  const beside = await tableSpot(page, { x: 20, y: 20 });
  await touch.start({ id: 2, x: beside.x, y: beside.y });
  await expect(table).not.toHaveAttribute('data-drawing-label');
  await touch.move([{ id: 1, x: again.x + 80, y: again.y }], 6);
  await touch.end();
  expect(await rested(page, box)).toEqual(held);

  // Delete and undo are buttons a finger can hit – no key needed, nothing to confirm. They are in the top bar, where they are
  // whatever window is open; the window's own "Löschen" is a symbol button of the same size.
  const remove = top.getByRole('button', { name: 'Auswahl löschen' });
  const undo = top.getByRole('button', { name: 'Rückgängig', exact: true });
  const redo = top.getByRole('button', { name: 'Wiederholen', exact: true });
  for (const button of [remove, undo, redo]) {
    const size = (await button.boundingBox())!;
    expect(size.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(size.width).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await inProperties(page, 'part', async (win) => {
    const size = (await win.getByRole('button', { name: 'Löschen', exact: true }).boundingBox())!;
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(TARGET_MIN);
  });
  await remove.tap();
  await openParts(page);
  await expect(camDom(page).partsDrawer).toContainText('Noch nichts gezeichnet');
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await undo.tap();
  await inParts(page, (list) => expect(list.getByRole('listitem')).toHaveCount(1));
  await expect.poll(box).toEqual(held);
  // Back another step: the size before the second finger's pull.
  await undo.tap();
  await expect.poll(box).toEqual(mid);
});

test('a registration hole follows the finger and snaps in line with the other one', async ({
  page,
}) => {
  // A part for both sides at the kitchen table: no machine needed to place its holes.
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const holes = (win: Locator, words: string) =>
    expect(win.getByTestId('flip-holes')).toHaveText(words);
  // A 100 × 60 plate; with both sides switched on, two holes Ø 8 appear 18 mm beside it.
  await drawShape(page, 'Rechteck');
  await inProperties(page, 'drawing', async (win) => {
    const both = win.getByRole('checkbox', { name: 'Von beiden Seiten fräsen' });
    await both.tap();
    await expect(both).toBeChecked();
    await holes(win, 'Passlöcher: Ø 8 mm, 136 mm auseinander');
    // The switch and the two ways of turning are finger-sized.
    for (const target of [
      win.locator('label', { hasText: 'Von beiden Seiten fräsen' }),
      win.getByRole('button', { name: /Wie eine Buchseite/ }),
      win.getByRole('button', { name: /Über die Vorderkante/ }),
    ]) {
      const size = (await target.boundingBox())!;
      expect(size.height).toBeGreaterThanOrEqual(TARGET_MIN);
    }
  });
  await page.waitForTimeout(400);

  // A finger that begins on the left hole while it is not selected takes nothing: a press selects nothing, and a
  // frame never takes a registration hole – the plate is the selected one, and this frame lies beside it. The frame
  // touches no part, so it lets go of the plate; the holes stay where they are.
  const view = await tableGeometry(page);
  const hole = await tableSpot(page, { x: -18, y: 30 });
  expect(await onStage(page, hole)).toBe(true);
  expect(await box()).toEqual([0, 0, 100, 60]);
  await touch.start({ id: 1, x: hole.x, y: hole.y });
  await touch.move([{ id: 1, x: hole.x + 12 * view.scale, y: hole.y - 5 * view.scale }], 10);
  await expect.poll(async () => (await frameOf(page)).hits).toEqual([]);
  await touch.end();
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await inProperties(page, 'drawing', (win) =>
    holes(win, 'Passlöcher: Ø 8 mm, 136 mm auseinander'),
  );
  expect(await tableGeometry(page)).toEqual(view);
  await page.waitForTimeout(400);

  // A tap on it takes it – alone: the plate is let go. The plate stays, the view rests.
  await touch.tap(hole.x, hole.y);
  await cardSays(page, 'Passloch 1');
  await expect.poll(box).toEqual([-22, 26, -14, 34]);
  await page.waitForTimeout(400);
  // And now a finger on it carries it – a hole is small, so a finger anywhere in its frame takes it.
  await touch.start({ id: 1, x: hole.x, y: hole.y });
  // Carried 12 mm to the right and a little up: not quite level with the other hole any more.
  await touch.move([{ id: 1, x: hole.x + 12 * view.scale, y: hole.y - 5 * view.scale }], 10);
  const carried = await box();
  // (less the few pixels a touch may wobble before it counts as a move)
  expect(carried[0]!).toBeGreaterThan(-22 + 5);
  expect(carried[1]!).toBeGreaterThan(26 + 1);
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  // Let go, it snaps level with hole 2 – the turned part fits – and stays where it was put.
  await page.waitForTimeout(400);
  const put = await box();
  expect([put[1], put[3]]).toEqual([26, 34]);
  expect(put[0]).toBe(carried[0]);
  // The card of the hole says so – and a hole is only moved: nothing to turn, mirror or copy (the window is open for both
  // looks: with it closed the missing buttons would be missing anyway)
  await inProperties(page, 'part', async (win) => {
    await expect(win.getByTestId('cam-arrange')).toContainText(
      'rastet waagrecht oder senkrecht zum anderen ein',
    );
    await expect(win.getByRole('button', { name: 'Duplizieren' })).toBeHidden();
  });
  // …nor in the top bar, where copy and delete live for a part: with a hole selected the bar is the sentence of the holes
  await expect(camDom(page).bar).toHaveAttribute('data-state', 'holes');
  await expect(
    page.getByTestId('cam-top').getByRole('button', { name: 'Kopie anlegen' }),
  ).toHaveCount(0);
  await expect(
    page.getByTestId('cam-top').getByRole('button', { name: 'Auswahl löschen' }),
  ).toHaveCount(0);
  await inProperties(page, 'drawing', (win) =>
    holes(win, `Passlöcher: Ø 8 mm, ${Math.round(118 - (put[0]! + 4))} mm auseinander`),
  );

  // "Neu vorschlagen" puts both back beside the plate.
  const win = await openProperties(page, 'drawing');
  await win.getByRole('button', { name: 'Neu vorschlagen' }).tap();
  expect(await box()).toEqual([-22, 26, -14, 34]);
  await expect(win.getByRole('button', { name: 'Neu vorschlagen' })).toHaveCount(0);
  await closeDrawers(page);
});

test('a sideways swipe on the panel changes the view of the step, not on the stage', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Beispiel laden' }).click();
  const steps = page.getByRole('group', { name: /^Bereich/ });
  const active = () => steps.locator('button[aria-pressed="true"]');
  await expect(active()).toHaveText(/^Vorbereiten/);
  const panel = (await page.locator('.panel-body').boundingBox())!;
  const x = panel.x + panel.width / 2;
  const y = panel.y + panel.height * 0.6;
  const touch = await Touch.on(page);

  await touch.start({ id: 1, x: x + 80, y });
  await touch.move([{ id: 1, x: x - 120, y: y + 6 }]);
  await touch.end();
  await expect(active()).toHaveText(/^Extras/);
  // And back.
  await page.waitForTimeout(300);
  await touch.start({ id: 1, x: x - 80, y });
  await touch.move([{ id: 1, x: x + 120, y: y - 6 }]);
  await touch.end();
  await expect(active()).toHaveText(/^Vorbereiten/);
  // A short nudge is not a swipe; neither is a drag on the stage.
  await page.waitForTimeout(300);
  await touch.start({ id: 1, x, y });
  await touch.move([{ id: 1, x: x - 30, y }], 12);
  await page.waitForTimeout(150);
  await touch.end();
  const stage = await centre(page.getByTestId('stage-canvas'));
  await touch.start({ id: 1, x: stage.x + 100, y: stage.y });
  await touch.move([{ id: 1, x: stage.x - 100, y: stage.y }]);
  await touch.end();
  await page.waitForTimeout(300);
  await expect(active()).toHaveText(/^Vorbereiten/);
  // The step stays where it is: steps change in their row only.
  await expect(page.getByTestId('step-job')).toHaveAttribute('aria-current', 'step');
});

test('Großbild gives the stage the whole width; a room brings the panel back', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Beispiel laden' }).click();
  const canvas = page.getByTestId('stage-canvas');
  const narrow = (await canvas.boundingBox())!;
  await page.getByTestId('stage-wide').click();
  await expect(page.locator('.panel')).toBeHidden();
  await expect
    .poll(async () => (await canvas.boundingBox())!.width)
    .toBeGreaterThan(narrow.width + 350);
  // With the width, mode switch and tools share one row where the labels fit (that depends on
  // the font): the picture gains height then, and never loses any.
  expect((await canvas.boundingBox())!.height).toBeGreaterThan(narrow.height - 4);
  await expect(page.getByRole('button', { name: 'NOT-HALT' })).toBeInViewport();
  await goTo(page, 'Einrichten');
  await expect(page.locator('.panel')).toBeVisible();
  await expect(page.getByTestId('stage-wide')).toHaveAttribute('aria-pressed', 'false');
});

test('the on-screen keyboard leaves NOT-HALT and the focused field on screen', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Einstellungen', 'Verbindung');
  const field = page.getByLabel('IP-Adresse des Jackpot');
  await field.focus();
  // The emulation has no keyboard: shrink the visible part of the page like iPadOS does.
  const keyboard = (height: number | null) =>
    page.evaluate((h) => {
      const vv = window.visualViewport!;
      if (h === null) {
        delete (vv as unknown as Record<string, unknown>).height;
      } else {
        Object.defineProperty(vv, 'height', { get: () => h, configurable: true });
      }
      vv.dispatchEvent(new Event('resize'));
    }, height);
  await keyboard(400);
  await expect(page.locator('html')).toHaveClass(/keyboard/);
  const app = (await page.locator('.app').boundingBox())!;
  expect(app.height).toBe(400);
  const estop = (await page.getByRole('button', { name: 'NOT-HALT' }).boundingBox())!;
  expect(estop.y).toBeGreaterThanOrEqual(0);
  expect(estop.y + estop.height).toBeLessThanOrEqual(400);
  await expect
    .poll(async () => {
      const box = (await field.boundingBox())!;
      return box.y >= estop.y + estop.height && box.y + box.height <= 400;
    })
    .toBe(true);
  // Typed text is at least 16 px, so Safari does not zoom into the field.
  const sizes = await page.$$eval('input[type="text"], select, textarea', (els) =>
    els.map((el) => parseFloat(getComputedStyle(el).fontSize)),
  );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  await keyboard(null);
  await expect(page.locator('html')).not.toHaveClass(/keyboard/);
  expect((await page.locator('.app').boundingBox())!.height).toBe(820);
});

test('without https a silent video keeps the screen on, and the app says so', async ({ page }) => {
  // The Pi serves plain http: there the Screen Wake Lock API does not exist.
  await page.addInitScript(() => {
    delete (Navigator.prototype as unknown as Record<string, unknown>).wakeLock;
  });
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  const line = page.getByTestId('screen-awake');
  // Any touch after connecting starts the video.
  await page.getByRole('button', { name: 'Verbindung', exact: true }).click();
  await expect(line).toHaveAttribute('data-state', 'video');
  await expect(line).toContainText('stilles Video');
  await page.getByRole('button', { name: 'Trennen' }).click();
  await expect(line).toHaveCount(0);
});

test("a number field under a finger gets the app's own number pad; a keyboard still types into it", async ({
  page,
}) => {
  await openApp(page);
  await goTo(page, 'Service & Diagnose', 'Kalibrieren');
  const field = page.getByTestId('accuracy-check').getByLabel('Tiefe (mm)');
  const pad = page.locator('[data-slot="numpad"]');
  const key = (name: string) => pad.locator(`[data-key="${name}"]`);
  await expect(pad).toHaveCount(0);

  await field.tap();
  await expect(pad).toBeVisible();
  // It says which field it fills, in which unit, and keeps the system keyboard down.
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Tiefe (mm)');
  await expect(pad).toContainText('mm');
  await expect(field).toHaveAttribute('inputmode', 'none');
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  // Keys of the app's touch size; PAUSE and NOT-HALT stay free.
  for (const k of await pad.getByRole('button').all()) {
    expect((await k.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
  const box = (await pad.boundingBox())!;
  for (const button of [
    page.getByTestId('pause'),
    page.getByRole('button', { name: 'NOT-HALT' }),
  ]) {
    const b = (await button.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(box.y);
  }

  await key('clear').tap();
  await expect(field).toHaveValue('');
  for (const k of ['1', '2', 'separator', '5']) await key(k).tap();
  await expect(field).toHaveValue('12,5');
  await expect(pad.locator('[data-slot="numpad-value"]')).toHaveText('12,5');
  // One decimal sign only; ± at the front; delete from the end.
  await key('separator').tap();
  await key('sign').tap();
  await expect(field).toHaveValue('-12,5');
  await key('back').tap();
  await expect(field).toHaveValue('-12,');
  // The field kept the focus: a hardware keyboard types into the same field.
  await expect(field).toBeFocused();
  await page.keyboard.type('75');
  await expect(field).toHaveValue('-12,75');
  await expect(pad.locator('[data-slot="numpad-value"]')).toHaveText('-12,75');
  await key('sign').tap();
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await expect(field).toHaveAttribute('inputmode', 'decimal');
  await expect(field).toHaveValue('12,75');

  // With a mouse nothing changes: the field is typed into as ever.
  const spot = (await field.boundingBox())!;
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await expect(field).toBeFocused();
  await expect(pad).toHaveCount(0);
});

/**
 * The pad opens on a field that holds text with that text SELECTED (the pad's own display shows it so): the first digit or
 * decimal key replaces it – a new number over an old one is that number, not the old one with digits behind it –, the sign
 * and the delete key edit it, C clears it, and what a hardware keyboard types ends the selection. Its keys never move.
 */
test('the number pad replaces the text it opened with on the first key; ±, delete and C edit it, and no key moves', async ({
  page,
}) => {
  await openApp(page);
  await goTo(page, 'Service & Diagnose', 'Kalibrieren');
  const field = page.getByTestId('accuracy-check').getByLabel('Tiefe (mm)');
  const pad = page.locator('[data-slot="numpad"]');
  const key = (name: string) => pad.locator(`[data-key="${name}"]`);
  const shown = pad.locator('[data-slot="numpad-value"]');
  // The pad takes no key for a moment after the finger that opened it has lifted (that tap may end on one): wait it out
  const open = async () => {
    await field.tap();
    await expect(pad).toBeVisible();
    await expect(field).toBeFocused();
    await page.waitForTimeout(150);
  };
  const done = async () => {
    await pad.locator('[data-slot="numpad-done"]').tap();
    await expect(pad).toHaveCount(0);
  };
  // (the pad, every key, and the height and place of the value's line – the value itself is as wide as its text)
  // (the selected value is a filled block: its background is the colour of the selection, else nothing)
  const fill = () => shown.evaluate((el) => getComputedStyle(el).backgroundColor);
  const boxes = () =>
    pad.evaluate((el) => {
      const round = (n: number) => Math.round(n * 10) / 10;
      const of = (e: Element) => {
        const r = e.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(round);
      };
      const value = el.querySelector('[data-slot="numpad-value"]')!.getBoundingClientRect();
      return [
        of(el),
        ...[...el.querySelectorAll('button')].map(of),
        [round(value.y), round(value.height)],
      ];
    });

  // the text it opened with is selected; the first digit replaces it – no "0.57"
  await expect(field).toHaveValue('0.5');
  await open();
  await expect(shown).toHaveText('0.5');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  const filled = await fill();
  expect(filled).not.toBe('rgba(0, 0, 0, 0)');
  const before = await boxes();
  await key('7').tap();
  await expect(field).toHaveValue('7');
  await expect(shown).toHaveText('7');
  await expect(shown).not.toHaveAttribute('data-selected');
  expect(await fill()).toBe('rgba(0, 0, 0, 0)');
  // …and no key and no box of the pad moved with it
  expect(await boxes()).toEqual(before);
  await key('5').tap();
  await expect(field).toHaveValue('75');
  await done();

  // a decimal sign as the first key starts "0,"
  await open();
  await key('separator').tap();
  await expect(field).toHaveValue('0,');
  await key('5').tap();
  await expect(field).toHaveValue('0,5');
  await done();

  // the sign edits the text (the selection ends: a digit goes behind it), the delete key does the same
  await open();
  await key('sign').tap();
  await expect(field).toHaveValue('-0,5');
  await expect(shown).not.toHaveAttribute('data-selected');
  await key('2').tap();
  await expect(field).toHaveValue('-0,52');
  await done();
  await open();
  await key('back').tap();
  await expect(field).toHaveValue('-0,5');
  await key('3').tap();
  await expect(field).toHaveValue('-0,53');
  await done();

  // C clears; the next key starts the number
  await open();
  await key('clear').tap();
  await expect(field).toHaveValue('');
  await key('4').tap();
  await expect(field).toHaveValue('4');
  await done();

  // a hardware keyboard types behind the text as it always did, and ends the selection for the pad's keys
  await open();
  await expect(shown).toHaveAttribute('data-selected', 'true');
  await page.keyboard.type('2');
  await expect(field).toHaveValue('42');
  await expect(shown).not.toHaveAttribute('data-selected');
  await key('1').tap();
  await expect(field).toHaveValue('421');
  await done();

  // the pad opened and closed without a key changes nothing
  await open();
  await done();
  await expect(field).toHaveValue('421');
});

test('the camera\'s picture settings on a finger: the number pad types, "Übernehmen" sends – also a number of four digits', async ({
  page,
}) => {
  const pi = await installFakeCameraPi(page);
  await page.goto('/');
  await goTo(page, 'Einstellungen', 'Kamera');
  const card = page.getByTestId('camera-controls');
  const field = (name: string) => card.getByRole('textbox', { name, exact: true });
  const note = (name: string) =>
    card.getByTestId(`camera-control-${name}`).getByTestId('control-note');
  const pad = page.locator('[data-slot="numpad"]');
  const key = (name: string) => pad.locator(`[data-key="${name}"]`);
  // The pad takes no key for a moment after the finger that opened it has lifted (that tap may end on one): wait it out
  const openPad = async (field: Locator) => {
    await field.tap();
    await expect(pad).toBeVisible();
    await expect(field).toBeFocused();
    await page.waitForTimeout(150);
  };
  await card
    .getByTestId('camera-control-auto_exposure')
    .getByRole('combobox')
    .selectOption({ label: 'Manuell' });
  const time = field('Belichtungszeit (ms)');
  await expect(time).toBeEnabled();
  await expect(time).toHaveValue('15,7');

  // the pad comes up for the field, in its unit; nothing is sent while keys are pressed
  const writes = pi.puts.length;
  await openPad(time);
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Belichtungszeit (ms)');
  await expect(pad).toContainText('ms');
  await key('clear').tap();
  for (const k of ['1', '2', 'separator', '3']) await key(k).tap();
  await expect(time).toHaveValue('12,3');
  expect(pi.puts).toHaveLength(writes);
  // "Übernehmen" lets go of the field: that is what commits
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await expect.poll(() => pi.camera.get('exposure_time_absolute').value).toBe(123);
  await expect(time).toHaveValue('12,3');
  await expect(note('exposure_time_absolute')).toHaveCount(0);

  // four digits: the white balance by hand, the pad opened and closed without a key changes nothing
  await card.getByTestId('camera-control-white_balance_automatic').getByRole('checkbox').tap();
  const temperature = field('Farbtemperatur');
  await expect(temperature).toBeEnabled();
  await expect(temperature).toHaveValue('4600');
  const before = pi.puts.length;
  await openPad(temperature);
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await expect(temperature).toHaveValue('4600');
  await expect(note('white_balance_temperature')).toHaveCount(0);
  expect(pi.puts).toHaveLength(before);
  await openPad(temperature);
  await key('clear').tap();
  for (const k of ['5', '2', '0', '0']) await key(k).tap();
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect.poll(() => pi.camera.get('white_balance_temperature').value).toBe(5200);
  await expect(temperature).toHaveValue('5200');
  await expect(note('white_balance_temperature')).toHaveCount(0);

  // tapping elsewhere instead of "Übernehmen" lets go of the field as well – and commits
  await openPad(time);
  await key('clear').tap();
  for (const k of ['8', 'separator', '5']) await key(k).tap();
  await card.getByRole('heading', { name: 'Belichtung und Bild' }).tap();
  await expect(pad).toHaveCount(0);
  await expect.poll(() => pi.camera.get('exposure_time_absolute').value).toBe(85);
  await expect(time).toHaveValue('8,5');
});

test.describe('Safari on the iPad, not yet on the home screen', () => {
  test('shows the way to the home screen once, until dismissed', async ({ page }) => {
    await page.addInitScript(() => {
      // Safari on an iPad: has `standalone`, reports five touch points.
      Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    });
    await openApp(page);
    const hint = page.getByTestId('install-hint');
    await expect(hint).toContainText('Zum Home-Bildschirm');
    await expect(page.getByRole('button', { name: 'NOT-HALT' })).toBeInViewport();
    await hint.getByRole('button', { name: 'Ausblenden' }).click();
    await expect(hint).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('start-screen')).toBeVisible();
    await expect(hint).toHaveCount(0);
  });

  test('says nothing when started from the home screen', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    });
    await openApp(page);
    await expect(page.getByTestId('stage-canvas')).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
    await expect(page.locator('html')).toHaveClass(/standalone/);
  });
});

test.describe('upright', () => {
  test.use({ viewport: { width: 820, height: 1180 } });

  test('the picture on top, the context panel as a sheet below it, the action bar at the bottom edge', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Beispiel laden' }).click();
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const [stage, panel, bar] = [
      await box('.stage-wrap'),
      await box('.panel'),
      await box('.actionbar'),
    ];
    expect(stage.y + stage.height).toBeLessThanOrEqual(panel.y);
    expect(panel.y + panel.height).toBeLessThanOrEqual(bar.y);
    // The action bar: across the width, at the bottom, the jog button at the left. The Job with a
    // program loaded has no primary action to put at the right.
    expect(bar.y + bar.height).toBeGreaterThan(1180 - 24);
    expect(bar.y + bar.height).toBeLessThanOrEqual(1180);
    expect(bar.width).toBeGreaterThan(700);
    const jog = await box('[data-testid="jog-toggle"]');
    expect(jog.x).toBeLessThan(bar.x + 24);
    await expect(page.getByTestId('primary-action')).toHaveCount(0);
    // The steps: five targets of at least 48 px, each a number, the current one with its name.
    const steps = await page
      .locator('[data-slot="stepper-step"]')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(steps).toHaveLength(6);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(48);
    await expect(page.getByTestId('step-job')).toContainText('Job');
    // PAUSE and NOT-HALT are on screen and nothing lies over them.
    for (const button of [
      page.getByRole('button', { name: 'NOT-HALT' }),
      page.getByTestId('pause'),
    ]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      const hit = await button.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      expect(hit).toBe(true);
    }
    // The picture is worth looking at.
    const canvas = await box('[data-testid="stage-canvas"]');
    expect(canvas.height).toBeGreaterThan(300);
    // The sheet folds to its handle – by a button, not only by a gesture – and the picture grows.
    await page.locator('[data-slot="sheet-handle"]').tap();
    await expect(page.locator('.panel-body')).toBeHidden();
    await expect
      .poll(async () => (await box('[data-testid="stage-canvas"]')).height)
      .toBeGreaterThan(canvas.height + 200);
    // Going somewhere brings it back; the side areas still work from here.
    await goTo(page, 'Einstellungen');
    await expect(page.locator('.panel-body')).toBeVisible();
    await expect(page.getByRole('group', { name: /^Bereich/ })).toBeVisible();
  });

  test('a narrow window (Split View) keeps everything on screen', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 820 });
    await openApp(page);
    await page.getByRole('button', { name: 'Beispiel laden' }).click();
    await expect(page.getByRole('button', { name: 'NOT-HALT' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('pause')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('machine-state')).toBeInViewport({ ratio: 1 });
    for (const id of ['job', 'cam', 'setup', 'run', 'service', 'settings']) {
      await expect(page.getByTestId(`step-${id}`)).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByTestId('menu-button')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('jog-toggle')).toBeInViewport({ ratio: 1 });
    // Nothing sticks out sideways.
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('.app *')]
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .map((el) => el.className.toString().slice(0, 40)),
    );
    expect(overflow).toEqual([]);
  });

  test('the drawing workspace: the chrome and the table only – no sheet, no panel, no action bar – down to the bottom edge', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('step-cam').click();
    const dom = camDom(page);
    await expect(dom.tools).toBeVisible();
    await expect(page.locator('.actionbar')).toHaveCount(0);
    for (const gone of ['jog-toggle', 'tool-strip', 'live-inset']) {
      await expect(page.getByTestId(gone), gone).toHaveCount(0);
    }
    await expect(page.getByRole('group', { name: 'Ansicht der Bühne' })).toHaveCount(0);
    // Layout M has no panel and no bottom sheet in the drawing workspace: the windows lie over the picture
    await expect(page.locator('.panel')).toHaveCount(0);
    await expect(page.locator('[data-slot="sheet-handle"]')).toHaveCount(0);
    const [canvas, strip, main] = [
      (await dom.canvas.boundingBox())!,
      (await dom.strip.boundingBox())!,
      (await page.locator('main.main').boundingBox())!,
    ];
    // The picture above the strip, the strip at the bottom edge of the work area – and that reaches the window's: no band is
    // left where the action bar was
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(strip.y);
    expect(Math.abs(strip.y + strip.height - (main.y + main.height))).toBeLessThanOrEqual(2);
    const padding = await page.evaluate(
      () => parseFloat(getComputedStyle(document.querySelector('.app')!).paddingBottom) || 0,
    );
    expect(1180 - (main.y + main.height)).toBeLessThanOrEqual(padding + 1);
    // The picture is worth looking at, upright
    expect(canvas.height).toBeGreaterThan(600);
    await expect(page.getByTestId('pause')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'NOT-HALT' })).toBeInViewport({ ratio: 1 });
    // The first shape a finger can draw is there: the table is the picture.
    await tool(page, 'Rechteck').tap();
    await expect(page.getByTestId('table-view')).toHaveAttribute('data-drawing-frame', /.+/);
  });

  test('the chrome of the drawing keeps its own 44 px where the rest of the app takes the coarse pointer’s 56 – PAUSE and NOT-HALT keep their full size', async ({
    page,
  }) => {
    // 820 px upright with a finger: under 1024 px the app's `--target` is 56, and only what lies in the chrome of the drawing
    // workspace (`.cam-chrome`) has the 44 of its own token
    await openApp(page);
    await page.getByTestId('step-cam').click();
    const dom = camDom(page);
    await tool(page, 'Rechteck').tap();
    await expect(dom.bar).toHaveAttribute('data-state', 'parts');
    const top = page.getByTestId('cam-top');
    const sizes = async (piece: Locator, what: string) => {
      const controls = await piece.locator('button, select, input[type="text"]').all();
      const measured: { name: string; width: number; height: number }[] = [];
      for (const control of controls) {
        const box = await control.boundingBox();
        if (box === null || box.width === 0) continue;
        measured.push({
          name: (await control.getAttribute('aria-label')) ?? (await control.innerText()),
          width: box.width,
          height: box.height,
        });
      }
      expect(measured.length, `${what} has controls`).toBeGreaterThan(3);
      return measured;
    };
    for (const [piece, what] of [
      [dom.tools, 'the tool column'],
      [dom.strip, 'the strip'],
      [top, 'the top bar'],
    ] as const) {
      for (const m of await sizes(piece, what)) {
        expect(m.height, `${what}: ${m.name} is a target`).toBeGreaterThanOrEqual(TARGET_MIN);
        expect(m.height, `${what}: ${m.name} keeps the chrome’s 44, not the 56`).toBeLessThan(
          SAFETY_MIN,
        );
      }
    }
    // …while PAUSE and NOT-HALT keep the size the rest of the app takes (the coarse pointer's 56)
    for (const button of [
      page.getByTestId('pause'),
      page.getByRole('button', { name: 'NOT-HALT' }),
    ]) {
      const size = (await button.boundingBox())!;
      expect(size.width).toBeGreaterThanOrEqual(SAFETY_MIN);
      expect(size.height).toBeGreaterThanOrEqual(SAFETY_MIN);
    }
  });

  test('a phone only watches: state, progress, the picture, PAUSE, abort – and NOT-HALT', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('monitor')).toBeVisible();
    await expect(page.getByTestId('machine-state')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('pause')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'NOT-HALT' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('stage-canvas')).toBeVisible();
    // Nothing to set up or start from here.
    await expect(page.locator('.navrow')).toHaveCount(0);
    await expect(page.locator('.actionbar')).toHaveCount(0);
    await expect(page.locator('.panel')).toHaveCount(0);
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('.app *')]
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .map((el) => el.className.toString().slice(0, 40)),
    );
    expect(overflow).toEqual([]);
  });
});

test('a series: a finger on a blank leaves it out or takes it in, a finger that moves pans the view, the turn is a button', async ({
  page,
}) => {
  test.setTimeout(60_000);
  // The demo with the blanks of the series scene on the table.
  await openDemo(page);
  await goTo(page, 'Einstellungen', 'Verbindung');
  await page
    .getByTestId('simulator-card')
    .getByRole('button', { name: 'Rohlinge für eine Serie' })
    .click();
  await goTo(page, 'Job');
  const cam = await openCam(page);
  // (the demo's drawing goes: the list of the parts has the button that empties it)
  await openParts(page);
  await camDom(page).partsDrawer.getByRole('button', { name: 'Zeichnung leeren' }).click();
  await closeDrawers(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '30', 'Höhe (mm)': '12' });
  await (await partKind(cam, 1)).selectOption('on');
  // the series is entered from the properties window's tab for the drawing as a whole
  const entry = await openProperties(page, 'drawing');
  await entry.getByRole('button', { name: 'Serie: auf Rohlinge verteilen' }).click();
  await page.getByRole('button', { name: 'Auf dem Tisch-Bild suchen' }).click();
  await expect(page.getByTestId('series-found')).toHaveText('6 Rohlinge gefunden');

  const table = page.getByTestId('table-view');
  const blank = async (id: number) => {
    const entry = ((await table.getAttribute('data-blanks')) ?? '')
      .split(';')
      .map((e) => e.split(':'))
      .find((e) => Number(e[0]) === id)!;
    const [x, y] = entry[2]!.split(',').map(Number);
    return { state: entry[1]!, x: x!, y: y! };
  };
  const touch = await Touch.on(page);
  const row = page.getByTestId('series-blank-1');
  await page.waitForTimeout(400);

  // A tap on the second tag leaves it out: dashed on the picture, said in the list.
  const spot = await tableSpot(page, await blank(1));
  expect(await onStage(page, spot)).toBe(true);
  await touch.tap(spot.x, spot.y);
  await expect(row).toHaveAttribute('data-state', 'excluded');
  expect((await blank(1)).state).toBe('out');
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  // The picture did not move under the finger: the same place is the same blank.
  expect(await tableSpot(page, await blank(1))).toEqual(spot);
  // Another tap (not a double tap) takes it in again.
  await page.waitForTimeout(500);
  await touch.tap(spot.x, spot.y);
  await expect(row).toHaveAttribute('data-state', 'cut');
  expect((await blank(1)).state).toBe('cut');

  // A finger that comes down on a blank and moves pans the view; the blank stays as it is.
  const view = await tableGeometry(page);
  await page.waitForTimeout(500);
  await touch.start({ id: 1, x: spot.x, y: spot.y });
  await touch.move([{ id: 1, x: spot.x + 70, y: spot.y - 30 }], 8);
  await touch.end();
  await page.waitForTimeout(600);
  const panned = await tableGeometry(page);
  expect(panned.originX - view.originX).toBeGreaterThan(40);
  expect(panned.scale).toBeCloseTo(view.scale, 6);
  await expect(row).toHaveAttribute('data-state', 'cut');

  // Turning the motif is a button in the blank's row, large enough for a finger.
  const turn = row.getByRole('button', { name: 'Motiv auf Rohling 2 drehen' });
  const at = await centre(turn);
  expect(at.box.height).toBeGreaterThanOrEqual(48);
  expect(at.box.width).toBeGreaterThanOrEqual(48);
  const before = Number(await row.getAttribute('data-angle'));
  await touch.tap(at.x, at.y);
  await expect
    .poll(async () => Math.abs(Number(await row.getAttribute('data-angle')) - before))
    .toBeCloseTo(180, 0);
  // And leaving a blank out works from the list as well as on the picture.
  const tick = await centre(row.getByRole('checkbox'));
  await touch.tap(tick.x, tick.y);
  await expect(row).toHaveAttribute('data-state', 'excluded');
});

test('the quick search by touch: big rows, above the keyboard, NOT-HALT still one tap', async ({
  page,
}) => {
  await installFakeFluidNC(page);
  await openApp(page);
  await connect(page);
  const button = page.getByTestId('find-button');
  const estop = page.getByRole('button', { name: 'NOT-HALT' });
  // Reachable in the row of the tabs, a full target.
  const target = (await button.boundingBox())!;
  expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(48);
  // In the row of the tabs, below NOT-HALT: never beside it in the same row, never over it.
  const bar = (await estop.boundingBox())!;
  expect(target.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await button.tap();
  const sheet = page.getByTestId('find');
  const field = page.getByTestId('find-input');
  await expect(field).toBeFocused();
  // Typed text is at least 16 px, so Safari does not zoom into the field.
  expect(
    await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  const rows = page.getByTestId('find-list').getByRole('option');
  expect(await rows.count()).toBeGreaterThanOrEqual(5);
  for (const row of await rows.all()) {
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
  // No keyboard, no key caps.
  await expect(sheet.locator('.kbd-hint').first()).toBeHidden();
  await expect(sheet.getByRole('button', { name: 'Schließen' })).toBeVisible();

  // The on-screen keyboard comes up (the emulation has none: shrink the visible part).
  await page.evaluate(() => {
    const vv = window.visualViewport!;
    Object.defineProperty(vv, 'height', { get: () => 400, configurable: true });
    vv.dispatchEvent(new Event('resize'));
  });
  await expect(page.locator('html')).toHaveClass(/keyboard/);
  await field.fill('zwinge');
  // The sheet and its hits stay in what the keyboard leaves, under the top bar.
  await expect
    .poll(async () => {
      const box = (await sheet.boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(400);
  const top = (await rows.first().boundingBox())!;
  const stop = (await estop.boundingBox())!;
  expect(top.y).toBeGreaterThanOrEqual(stop.y + stop.height);
  expect(top.y + top.height).toBeLessThanOrEqual(400);
  await expect(rows.first()).toContainText('Spannmittel');

  // NOT-HALT is not covered: the touch itself stops, with the search open.
  const touch = await Touch.on(page);
  const at = await centre(estop);
  await touch.start({ id: 1, x: at.x, y: at.y });
  await expect.poll(() => count(page, '\u0018')).toBe(1);
  await touch.end();
  await expect(sheet).toBeVisible();

  await page.evaluate(() => {
    const vv = window.visualViewport!;
    delete (vv as unknown as Record<string, unknown>).height;
    vv.dispatchEvent(new Event('resize'));
  });
  // A tap on the row leads there; nothing else was sent on the way.
  const before = await sent(page);
  await rows.first().tap();
  await expect(sheet).toBeHidden();
  await expect(stageTool(page, 'Spannmittel')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-find="tool-clamp"]')).toHaveClass(/found/);
  expect(await sent(page)).toEqual(before);

  // A tap beside the sheet closes it.
  await button.tap();
  await expect(sheet).toBeVisible();
  const box = (await sheet.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, 800);
  await expect(sheet).toBeHidden();
});

test.describe('upright, the quick search', () => {
  test.use({ viewport: { width: 820, height: 1180 } });

  test('the button stays in the row of the steps, below NOT-HALT; the sheet has the width', async ({
    page,
  }) => {
    await openApp(page);
    const button = page.getByTestId('find-button');
    const estop = (await page.getByRole('button', { name: 'NOT-HALT' }).boundingBox())!;
    const target = (await button.boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(48);
    expect(target.y).toBeGreaterThanOrEqual(estop.y + estop.height);
    expect(target.x + target.width).toBeLessThanOrEqual(820);
    expect(estop.x + estop.width).toBeLessThanOrEqual(820);
    await button.tap();
    const sheet = (await page.getByTestId('find').boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(0);
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(820);
    expect(sheet.y).toBeGreaterThanOrEqual(estop.y + estop.height);
    await page.getByTestId('find-input').fill('wenden');
    await page.getByTestId('find-list').getByRole('option').first().tap();
    await expect(page.locator('[data-find="cam-sides"]')).toHaveClass(/found/);
    // the answer lies in the properties window (the tab of the drawing as a whole), which the search opened – and it is whole in it
    await expect(camDom(page).propsDrawer).toBeVisible();
    await expect(page.locator('[data-find="cam-sides"]')).toBeVisible();
    await expect(page.locator('[data-find="cam-sides"]')).toBeInViewport({ ratio: 1 });
  });
});

test('tabs by hand with a finger: a tap sets one, a drag moves it along the line, a tap takes it away', async ({
  page,
}) => {
  // No machine needed: the tabs belong to the drawing.
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  await drawShape(page, 'Rechteck');
  // The panel of the tabs opens on demand, in the properties window: one more tap – and the window goes away again before
  // a finger goes to the table (it takes the touches that land on it); putting tabs by hand goes on without it
  const win = await openProperties(page, 'part');
  const panel = win.getByTestId('cam-tabs');
  await win.getByTestId('cam-tabs-open').tap();
  await panel.getByRole('button', { name: 'Von Hand' }).tap();
  await panel.getByRole('button', { name: 'Stege setzen' }).tap();
  await expect(table).toHaveAttribute('data-drawing-placing', '1');
  await closeDrawers(page);
  await expect(table).toHaveAttribute('data-drawing-placing', '1');
  await restingTable(page);
  type Site = { x: number; y: number; index: number };
  const sites = async (): Promise<Site[]> =>
    JSON.parse((await table.getAttribute('data-drawing-tabs')) ?? '[]')[0]?.sites ?? [];
  await expect.poll(async () => (await sites()).length).toBe(4);

  // A tap on the lower side: a tab at the nearest place (the first tap is no double tap)
  const line = await tableSpot(page, { x: 15, y: 0 });
  expect(await onStage(page, line)).toBe(true);
  await touch.tap(line.x, line.y);
  await expect.poll(async () => (await sites()).length).toBe(5);
  const added = (await sites()).find((s) => s.index === 4)!;
  expect(added.y).toBeCloseTo(0, 6);
  expect(Math.abs(added.x - 15)).toBeLessThan(2);
  await page.waitForTimeout(400);

  // A finger on it takes it – the view stays – and carries it along the line, off the line a little
  const from = await tableSpot(page, added);
  const to = await tableSpot(page, { x: 28, y: 0 });
  expect(await onStage(page, to)).toBe(true);
  const view = await tableGeometry(page);
  await touch.start({ id: 1, x: from.x, y: from.y });
  await touch.move([{ id: 1, x: to.x, y: to.y - 12 }], 10);
  await touch.end();
  const moved = await rested(page, async () => (await sites()).find((s) => s.index === 4)!);
  expect(moved.y).toBeCloseTo(0, 6);
  // The finger went 13 mm along the line; what it moved inside the tap slop (10 px) does not count –
  // the gesture layer starts a drag where the finger left the slop – so it lands a little short
  expect(moved.x).toBeGreaterThan(added.x + 5);
  expect(moved.x).toBeLessThanOrEqual(29);
  expect(await tableGeometry(page)).toEqual(view);
  await page.waitForTimeout(400);

  // A second finger lets go of it where it is; nothing is changed or taken away
  const again = await tableSpot(page, moved);
  await touch.start({ id: 1, x: again.x, y: again.y });
  await touch.start({ id: 2, x: again.x + 120, y: again.y - 60 });
  await touch.end(1, 2);
  expect(await sites()).toHaveLength(5);
  await page.waitForTimeout(400);

  // A tap on the tab takes it away
  await touch.tap(again.x, again.y);
  await expect.poll(async () => (await sites()).length).toBe(4);
});

test('several parts by finger: a tap takes one part alone – the list takes more in –, a finger on a selected part carries the whole set, aligning is a button', async ({
  page,
}) => {
  // No machine needed: arranging a drawing works at the kitchen table too.
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const bar = camDom(page).bar;
  const undo = page.getByTestId('cam-top').getByRole('button', { name: 'Rückgängig', exact: true });
  const touch = await Touch.on(page);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  // Two plates: A 0 0 40 20 and B 100 40 130 70
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '40', 'Höhe (mm)': '20' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '40',
  });
  const view = await restingTable(page);
  await page.waitForTimeout(400);
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  // (a quarter of A's upper side: clear of its corners and of the middle of the side – handles of the selected plate –
  // and, with both plates selected, clear of the handles of the whole set)
  const onA = await spot(10, 20);
  const insideA = await spot(20, 10);

  // The second plate is selected. A tap on the first takes it – ALONE: there is no tap on the table that adds a part
  // to the selection on a finger (Shift or Ctrl is a computer's; the list and the buttons add)
  expect(await box()).toEqual([100, 40, 130, 70]);
  await touch.tap(onA.x, onA.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  await expect(bar).toHaveAttribute('data-count', '1');
  await page.waitForTimeout(400);

  // The list adds: the box in a row of the parts window is a full target, and a touch on it takes the part into the
  // selection (the window goes away again: it takes the touches that land on it)
  const list = await openParts(page);
  const pick = list.getByTestId('cam-pick').nth(1);
  const target = (await pick.boundingBox())!;
  expect(target.height).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(target.width).toBeGreaterThanOrEqual(TARGET_MIN);
  await pick.tap();
  await expect.poll(box).toEqual([0, 0, 130, 70]);
  await expect(bar).toHaveAttribute('data-count', '2');
  await closeDrawers(page);
  await cardSays(page, '2 Teile');
  await page.waitForTimeout(400);

  // A tap on a selected part – on its line, or inside its shape – leaves the selection as it is
  await touch.tap(onA.x, onA.y);
  await page.waitForTimeout(300);
  expect(await box()).toEqual([0, 0, 130, 70]);
  await page.waitForTimeout(400);
  await touch.tap(insideA.x, insideA.y);
  await page.waitForTimeout(300);
  expect(await box()).toEqual([0, 0, 130, 70]);
  await expect(bar).toHaveAttribute('data-count', '2');
  await page.waitForTimeout(400);

  // A finger on a selected part carries ALL that is selected, as one: the box keeps its size, the view rests
  await touch.start({ id: 1, x: onA.x, y: onA.y });
  await touch.move([{ id: 1, x: onA.x + 70, y: onA.y - 40 }], 10);
  const carried = await rested(page, box);
  // (the finger went 70 px right and 40 px up, less the few pixels a touch may wobble; the corner lands on whole mm)
  expect(carried[0]!).toBeGreaterThan(50 / view.scale - 0.5);
  expect(carried[0]!).toBeLessThan(72 / view.scale + 0.5);
  expect(carried[1]!).toBeGreaterThan(20 / view.scale - 0.5);
  expect(carried[1]!).toBeLessThan(42 / view.scale + 0.5);
  expect(carried[0]! % 1).toBe(0);
  expect(carried[1]! % 1).toBe(0);
  expect(carried[2]! - carried[0]!).toBeCloseTo(130, 1);
  expect(carried[3]! - carried[1]!).toBeCloseTo(70, 1);
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  await page.waitForTimeout(400);
  expect(await box()).toEqual(carried);
  // One step of undo puts both back
  await undo.tap();
  await expect.poll(box).toEqual([0, 0, 130, 70]);

  // Aligning is a symbol button of the properties window, large enough for a finger: the two plates on one left edge – one
  // step (the undo of the top bar is under the finger with the window open)
  const win = await openProperties(page, 'part');
  const left = win.getByRole('button', { name: 'Linksbündig ausrichten' });
  const leftBox = (await left.boundingBox())!;
  expect(Math.min(leftBox.width, leftBox.height)).toBeGreaterThanOrEqual(TARGET_MIN);
  await left.tap();
  await expect.poll(box).toEqual([0, 0, 40, 70]);
  await undo.tap();
  await expect.poll(box).toEqual([0, 0, 130, 70]);
  await closeDrawers(page);

  // A tap beside everything lets go of the selection; "Alles auswählen" and "Auswahl umkehren" are buttons
  // that take the parts again – full targets
  const beside = await spot(20, 50);
  await page.waitForTimeout(400);
  await touch.tap(beside.x, beside.y);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await page.waitForTimeout(400);
  // (the spot is worked out again: the view is fitted anew when the carry is released – measured step by step, scale 6.1154 and
  // origin 153.5,516.5 before, 6.0380 and 119.3,541.0 after, unchanged by the list, the windows, the undos and the align; with
  // the legend's rule of `inView` switched off the release leaves the view as it was – so the place of plate A on the screen is
  // not the one it had at the start. That is the open decision `cam-ux39`, here seen by touch.)
  const againA = await spot(10, 20);
  await touch.tap(againA.x, againA.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  const arrange = (await openProperties(page, 'part')).getByTestId('cam-arrange');
  const invert = arrange.getByRole('button', { name: 'Auswahl umkehren' });
  const all = arrange.getByRole('button', { name: 'Alles auswählen' });
  for (const button of [invert, all]) {
    const size = (await button.boundingBox())!;
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(TARGET_MIN);
  }
  await invert.tap();
  await expect.poll(box).toEqual([100, 40, 130, 70]);
  await all.tap();
  await expect.poll(box).toEqual([0, 0, 130, 70]);
  await expect(arrange.getByTestId('cam-selected')).toContainText('2 Teile');
  await expect(bar).toHaveAttribute('data-count', '2');
  // "Auswahl aufheben" is a symbol button of the same card: a finger on it lets go of both parts
  const deselect = arrange.getByRole('button', { name: 'Auswahl aufheben' });
  const deselectBox = (await deselect.boundingBox())!;
  expect(Math.min(deselectBox.width, deselectBox.height)).toBeGreaterThanOrEqual(TARGET_MIN);
  await deselect.tap();
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(bar).toHaveAttribute('data-state', 'none');
});

test('the frame by finger: one finger on empty table draws it and shows what it takes while it is down, it replaces the selection on release; a second finger or a lost touch takes nothing', async ({
  page,
}) => {
  // No machine needed: arranging a drawing works at the kitchen table too.
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const bar = camDom(page).bar;
  const touch = await Touch.on(page);
  // Three plates: A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  // Which rows of the list (in the parts window, opened for the look and put away) are ticked: the same parts the table says
  // are selected
  const ticked = () =>
    inParts(page, (list) =>
      Promise.all(
        [1, 2, 3].map((n) =>
          list.getByRole('checkbox', { name: `Kontur ${n} zur Auswahl` }).isChecked(),
        ),
      ),
    );
  const view = await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await expect(table).not.toHaveAttribute('data-drawing-marquee');

  // One finger from beside plate A: nothing moves the view – the frame is drawn, and it shows what it would take,
  // as it grows: nothing yet, plate A, then plate A and the corner of B. Nothing is selected until it lifts.
  const from = await spot(-8, -8);
  const near = await spot(-3, -3);
  const overA = await spot(20, 10);
  const to = await spot(104, 44);
  await touch.start({ id: 1, x: from.x, y: from.y });
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await touch.move([{ id: 1, x: near.x, y: near.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toEqual([]);
  expect((await frameOf(page)).outline).toBe('0');
  await touch.move([{ id: 1, x: overA.x, y: overA.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(1);
  expect((await frameOf(page)).outline).toBe('1');
  await touch.move([{ id: 1, x: to.x, y: to.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(2);
  const shown = await frameOf(page);
  expect(shown.outline).toBe('1');
  const drawn = shown.frame.split(',').map(Number);
  expect(drawn[0]!).toBeCloseTo(-8, 0);
  // (the corner is under the finger itself, not a slop behind it)
  expect(Math.abs(drawn[2]! - 104)).toBeLessThan(1.5);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  // On release it takes exactly what it showed: the two parts, and the frame and its hits are gone
  await expect.poll(box).toEqual([0, 0, 130, 70]);
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  await expect(table).not.toHaveAttribute('data-drawing-marquee-hits');
  await expect(bar).toHaveAttribute('data-count', '2');
  await cardSays(page, '2 Teile');
  expect(await ticked()).toEqual([true, true, false]);
  expect(await tableGeometry(page)).toEqual(view);

  // A frame REPLACES the selection – there is no mode that adds on a finger. It begins on the line of plate C, which
  // is not selected: that is no part to carry but the start of a frame, and plate C stays where it is.
  await page.waitForTimeout(400);
  const lineC = await spot(80, 100);
  const pastC = await spot(90, 106);
  await touch.start({ id: 1, x: lineC.x, y: lineC.y });
  await touch.move([{ id: 1, x: pastC.x, y: pastC.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(1);
  await touch.end();
  await expect.poll(box).toEqual([60, 100, 110, 110]);
  expect(await ticked()).toEqual([false, false, true]);
  await expect(bar).toHaveAttribute('data-count', '1');

  // A frame that touches nothing lets go of the selection
  await page.waitForTimeout(400);
  const free1 = await spot(-4, 80);
  const free2 = await spot(30, 95);
  await touch.start({ id: 1, x: free1.x, y: free1.y });
  await touch.move([{ id: 1, x: free2.x, y: free2.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toEqual([]);
  expect((await frameOf(page)).outline).toBe('0');
  expect(await box()).toEqual([60, 100, 110, 110]);
  await touch.end();
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  expect(await ticked()).toEqual([false, false, false]);
  await expect(table).not.toHaveAttribute('data-drawing-marquee');

  // From here on plate A is the selected one – a tap takes it – and a frame that is dropped must leave it so
  await page.waitForTimeout(400);
  const onA = await spot(10, 20);
  await touch.tap(onA.x, onA.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  await page.waitForTimeout(400);

  // A second finger that lands after the frame was started and had moved lets go of it: nothing is taken, the
  // view stays (the two fingers are no pinch any more), the selection is plate A still
  const c1 = await spot(55, 95);
  const c2 = await spot(115, 115);
  const elsewhere = await spot(30, 60);
  await touch.start({ id: 1, x: c1.x, y: c1.y });
  await touch.move([{ id: 1, x: c2.x, y: c2.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(1);
  await touch.start({ id: 2, x: elsewhere.x, y: elsewhere.y });
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  await expect(table).not.toHaveAttribute('data-drawing-marquee-hits');
  await touch.end(1, 2);
  await page.waitForTimeout(300);
  expect(await box()).toEqual([0, 0, 40, 20]);
  expect(await tableGeometry(page)).toEqual(view);

  // A touch the system takes away is no release: nothing is taken either
  await page.waitForTimeout(400);
  await touch.start({ id: 1, x: c1.x, y: c1.y });
  await touch.move([{ id: 1, x: c2.x, y: c2.y }], 8);
  await expect.poll(async () => (await frameOf(page)).hits).toHaveLength(1);
  await touch.cancel();
  await expect(table).not.toHaveAttribute('data-drawing-marquee');
  await expect(table).not.toHaveAttribute('data-drawing-marquee-hits');
  await page.waitForTimeout(300);
  expect(await box()).toEqual([0, 0, 40, 20]);
  expect(await tableGeometry(page)).toEqual(view);

  // A second finger that lands BEFORE the frame has moved makes the two a pinch of the view, as ever: they zoom
  // it, no frame is drawn, the selection stays
  await page.waitForTimeout(400);
  const left = await spot(30, 60);
  const right = await spot(80, 60);
  await touch.start({ id: 1, x: left.x, y: left.y });
  await touch.start({ id: 2, x: right.x, y: right.y });
  await touch.move([
    { id: 1, x: left.x - 60, y: left.y },
    { id: 2, x: right.x + 60, y: right.y },
  ]);
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await touch.end();
  await page.waitForTimeout(400);
  expect((await tableGeometry(page)).scale).toBeGreaterThan(view.scale * 1.2);
  expect(await box()).toEqual([0, 0, 40, 20]);

  // A tap is a tap: a tap beside everything lets go of the selection, and the next takes the part under it (alone)
  const now = await restingTable(page);
  expect(now.scale).toBeGreaterThan(0);
  const beside = await spot(110, 20);
  await touch.tap(beside.x, beside.y);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await page.waitForTimeout(400);
  const lineB = await spot(100, 55);
  await touch.tap(lineB.x, lineB.y);
  await expect.poll(box).toEqual([100, 40, 130, 70]);
});

test('the setting "Ein Finger auf leerer Fläche": set to "Ansicht schieben" one finger moves the view and draws no frame – a selected part is still carried, a tap still selects', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  // Three plates: A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');

  // The device's own choice, where the operator makes it – and a tap changes it
  await goTo(page, 'Einstellungen', 'Maschine');
  const setting = page.getByTestId('one-finger');
  const frame = setting.getByRole('button', { name: 'Rahmen ziehen' });
  const pan = setting.getByRole('button', { name: 'Ansicht schieben' });
  await expect(frame).toHaveAttribute('aria-pressed', 'true');
  await pan.tap();
  await expect(pan).toHaveAttribute('aria-pressed', 'true');
  await expect(frame).toHaveAttribute('aria-pressed', 'false');
  await goTo(page, 'CAM');
  const view = await restingTable(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  // The hint line under the picture says what one finger does now – it never claims that a drag draws a frame
  await expect(camDom(page).hint).toContainText('Ein Finger auf leerer Fläche schiebt die Ansicht');

  // A tap still selects
  const onA = await spot(10, 20);
  await touch.tap(onA.x, onA.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  await page.waitForTimeout(400);

  // One finger on empty table moves the view with the finger – no frame is drawn, nothing is selected or let go
  const empty = await spot(30, 60);
  await touch.start({ id: 1, x: empty.x, y: empty.y });
  await touch.move([{ id: 1, x: empty.x + 40, y: empty.y }], 6);
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await expect
    .poll(async () => (await tableGeometry(page)).originX)
    .toBeGreaterThan(view.originX + 15);
  await touch.move([{ id: 1, x: empty.x + 70, y: empty.y }], 6);
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await page.waitForTimeout(150);
  await touch.end();
  const panned = await restingTable(page);
  // (a finger waits out a slop before the view follows it: less than the whole way, never more)
  expect(panned.originX - view.originX).toBeGreaterThan(40);
  expect(panned.originX - view.originX).toBeLessThanOrEqual(70.5);
  expect(panned.originY).toBeCloseTo(view.originY, 0);
  expect(panned.scale).toBe(view.scale);
  expect(await box()).toEqual([0, 0, 40, 20]);

  // A finger on the line of a part that is NOT selected moves the view as well, and the part stays
  await page.waitForTimeout(400);
  const lineB = await spot(100, 55);
  await touch.start({ id: 1, x: lineB.x, y: lineB.y });
  await touch.move([{ id: 1, x: lineB.x - 30, y: lineB.y }], 6);
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await page.waitForTimeout(150);
  await touch.end();
  const again = await restingTable(page);
  expect(panned.originX - again.originX).toBeGreaterThan(10);
  expect(await box()).toEqual([0, 0, 40, 20]);
  await page.waitForTimeout(400);
  const taken = await spot(100, 55);
  await touch.tap(taken.x, taken.y);
  // (plate B lies where it was: the numbers of its own box)
  await expect.poll(box).toEqual([100, 40, 130, 70]);

  // What a finger on a SELECTED part does is the same whatever the setting says: it carries it, the view rests
  await page.waitForTimeout(400);
  // (a quarter of plate B's lower side: clear of its corners and of the middle of the side, which are handles)
  const grip = await spot(107.5, 40);
  const before = await restingTable(page);
  await touch.start({ id: 1, x: grip.x, y: grip.y });
  await touch.move([{ id: 1, x: grip.x - 50, y: grip.y + 30 }], 8);
  const carried = await rested(page, box);
  expect(carried[0]!).toBeLessThan(100);
  expect(carried[1]!).toBeLessThan(40);
  expect(carried[2]! - carried[0]!).toBeCloseTo(30, 1);
  expect(await tableGeometry(page)).toEqual(before);
  await touch.end();
  await page.waitForTimeout(400);
  expect(await box()).toEqual(carried);
});

test('the eye of a part is a full target, and a hidden part is out of reach of a finger on the table', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  await restingTable(page);
  // the eye is in the row of the part, in the parts window
  const list = await openParts(page);
  const eye = list.getByRole('button', { name: 'Teil 2 ausblenden' });
  const eyeBox = (await eye.boundingBox())!;
  expect(eyeBox.width).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(eyeBox.height).toBeGreaterThanOrEqual(TARGET_MIN);
  await eye.tap();
  await expect(table).toHaveAttribute('data-drawing-hidden', '100.0,40.0,130.0,70.0');
  await selectNoParts(page);
  await closeDrawers(page);
  await page.waitForTimeout(400);
  // a finger on the hidden plate's line and a tap inside it pick nothing
  const line = await tableSpot(page, { x: 100, y: 55 });
  const inside = await tableSpot(page, { x: 115, y: 55 });
  expect(await onStage(page, line)).toBe(true);
  expect(await onStage(page, inside)).toBe(true);
  await touch.start({ id: 1, x: line.x, y: line.y });
  await touch.end();
  await page.waitForTimeout(400);
  await touch.tap(inside.x, inside.y);
  await page.waitForTimeout(300);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  // shown again: the same tap picks it
  await openParts(page);
  await camDom(page).partsDrawer.getByRole('button', { name: 'Teil 2 einblenden' }).tap();
  await expect(table).not.toHaveAttribute('data-drawing-hidden');
  await closeDrawers(page);
  await page.waitForTimeout(400);
  await touch.tap(inside.x, inside.y);
  await expect
    .poll(async () => table.getAttribute('data-drawing-selected'))
    .toBe('100.0,40.0,130.0,70.0');
});

test('a part dragged by finger snaps to a line: guide and gaps while the finger is down, gone when it lifts, one step of undo', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const undo = page.getByTestId('cam-top').getByRole('button', { name: 'Rückgängig', exact: true });
  const touch = await Touch.on(page);
  await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  const view = await restingTable(page);
  // Three plates: A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110. A's left edge 0.8 of the threshold beside C's
  // left edge (60), closer to the line than to the grid's whole mm
  const off = Math.min((0.8 * 8) / view.scale, 1.4);
  expect(off).toBeGreaterThan(0.6);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const snap = async () => table.getAttribute('data-drawing-snap');
  // The switches are full targets and both are on: "Fangen" is a toggle in the strip, "Abstände zeigen" is in the menu
  // "Anzeigen" next to it, "Messen" is a tool of the column
  const full = async (target: Locator, what: string) => {
    const size = (await target.boundingBox())!;
    expect(size.height, what).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(size.width, what).toBeGreaterThanOrEqual(TARGET_MIN);
  };
  const snapSwitch = camDom(page).strip.getByTestId('cam-snap');
  await full(snapSwitch, 'Fangen');
  await expect(snapSwitch).toHaveAttribute('aria-pressed', 'true');
  await full(tool(page, 'Messen'), 'Messen');
  const show = page.getByTestId('cam-display-button');
  await full(show, 'Anzeigen');
  await show.tap();
  const menu = page.getByTestId('cam-display');
  await expect(menu).toBeVisible();
  await expect(page.getByTestId('cam-gaps')).toBeChecked();
  await full(menu.locator('label', { hasText: 'Abstände zeigen' }), 'Abstände zeigen');
  await show.tap();
  await expect(menu).toBeHidden();
  await page.waitForTimeout(400);
  const grip = await tableSpot(page, { x: 10, y: 0 });
  expect(await onStage(page, grip)).toBe(true);
  // A press selects nothing: the plate is taken by a tap first, and then the finger carries it
  await touch.tap(grip.x, grip.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  await page.waitForTimeout(400);
  await touch.start({ id: 1, x: grip.x, y: grip.y });
  // Past the slop first, along x: the plate then follows the finger without a lag in y
  await touch.move([{ id: 1, x: grip.x + 14, y: grip.y }], 1);
  await touch.move(
    [{ id: 1, x: grip.x + 14 + (60 + off) * view.scale, y: grip.y - 30 * view.scale }],
    10,
  );
  await expect.poll(snap).not.toBeNull();
  const guides = JSON.parse((await snap())!) as { axis: string; at: number }[];
  expect(guides.map((g) => [g.axis, g.at])).toEqual([['x', 60]]);
  const gaps = JSON.parse((await table.getAttribute('data-drawing-gaps'))!) as {
    side: string;
    gap: number;
  }[];
  expect(gaps.map((g) => [g.side, g.gap])).toEqual([
    ['right', 0],
    ['up', 50],
  ]);
  expect(await rested(page, box)).toEqual([60, 30, 100, 50]);
  // The view rests meanwhile
  expect(await tableGeometry(page)).toEqual(view);
  await touch.end();
  await expect.poll(snap).toBeNull();
  await expect(table).not.toHaveAttribute('data-drawing-gaps');
  expect(await rested(page, box)).toEqual([60, 30, 100, 50]);
  // One step of undo brings it back
  await undo.tap();
  await expect.poll(box).toEqual([0, 0, 40, 20]);

  // A touch the system takes away leaves nothing of the guides behind
  await page.waitForTimeout(400);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(table).not.toHaveAttribute('data-drawing-selected');
  await touch.tap(grip.x, grip.y);
  await expect.poll(box).toEqual([0, 0, 40, 20]);
  await page.waitForTimeout(400);
  await touch.start({ id: 1, x: grip.x, y: grip.y });
  await touch.move([{ id: 1, x: grip.x + 14, y: grip.y }], 1);
  await touch.move(
    [{ id: 1, x: grip.x + 14 + (60 + off) * view.scale, y: grip.y - 30 * view.scale }],
    10,
  );
  await expect.poll(snap).not.toBeNull();
  await touch.cancel();
  await expect.poll(snap).toBeNull();
  await expect(table).not.toHaveAttribute('data-drawing-gaps');
});

test('measuring by finger: taps set A and B on corners, a finger on a point moves it, beside it the view pans', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  const view = await restingTable(page);
  const measured = async () => {
    const text = await table.getAttribute('data-drawing-measure');
    return text === null
      ? null
      : (JSON.parse(text) as {
          a: { x: number; y: number };
          b: { x: number; y: number } | null;
        });
  };
  // "Messen" is a tool of the column – a switch that says so (`aria-pressed`) – and the result is read in the hint line
  await tool(page, 'Messen').tap();
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'true');
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  // A and B: a finger's width beside two corners – both snap to the corner
  await page.waitForTimeout(400);
  const a = await spot(1, 1);
  await touch.tap(a.x, a.y);
  await expect.poll(measured).toMatchObject({ a: { x: 0, y: 0 }, b: null });
  await page.waitForTimeout(400);
  const b = await spot(131, 71);
  await touch.tap(b.x, b.y);
  await expect.poll(async () => (await measured())?.b).toEqual({ x: 130, y: 70 });
  await expect(camDom(page).hint.getByTestId('cam-measure-distance')).toHaveText('147,65 mm');
  // Nothing was selected
  await expect(table).not.toHaveAttribute('data-drawing-selected');

  // A finger on B's point takes it and carries it to a spot beside the corner 100 40: it snaps there
  await page.waitForTimeout(400);
  const handle = await spot(130, 70);
  const target = await spot(101, 41);
  await touch.start({ id: 1, x: handle.x, y: handle.y });
  await touch.move([{ id: 1, x: handle.x + 14, y: handle.y }], 1);
  await touch.move([{ id: 1, x: target.x + 14, y: target.y }], 10);
  await touch.end();
  await expect.poll(async () => (await measured())?.b).toEqual({ x: 100, y: 40 });
  expect(await tableGeometry(page)).toEqual(view);

  // Beside the points one finger pans the view
  await page.waitForTimeout(400);
  const empty = await spot(30, 60);
  await touch.start({ id: 1, x: empty.x, y: empty.y });
  await touch.move([{ id: 1, x: empty.x + 70, y: empty.y }], 8);
  await touch.end();
  await expect
    .poll(async () => (await tableGeometry(page)).originX)
    .toBeGreaterThan(view.originX + 20);
  expect((await measured())?.b).toEqual({ x: 100, y: 40 });
  await expect(table).not.toHaveAttribute('data-drawing-selected');
});

test('measuring by finger: a double tap fits or zooms the view and takes its first tap back – the points stay', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const touch = await Touch.on(page);
  await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  const measured = async () => {
    const text = await table.getAttribute('data-drawing-measure');
    return text === null ? null : (JSON.parse(text) as { a: unknown; b: unknown });
  };
  await tool(page, 'Messen').tap();
  await expect(tool(page, 'Messen')).toHaveAttribute('aria-pressed', 'true');
  const spot = async (x: number, y: number) => {
    const at = await tableSpot(page, { x, y });
    expect(await onStage(page, at), `${x},${y} is on the stage`).toBe(true);
    return at;
  };
  await page.waitForTimeout(400);
  const a = await spot(1, 1);
  await touch.tap(a.x, a.y);
  await expect.poll(measured).toMatchObject({ a: { x: 0, y: 0 }, b: null });
  await page.waitForTimeout(400);
  const b = await spot(131, 71);
  await touch.tap(b.x, b.y);
  await expect.poll(async () => (await measured())?.b).toEqual({ x: 130, y: 70 });
  const pair = await measured();
  // The view the drawing left is the fitted one (a part that grows into the room the legend takes fits it anew), so
  // "a view that is not the whole table's" is made here: one press of the zoom-out button
  await page
    .getByTestId('view-cluster')
    .getByRole('button', { name: 'Verkleinern', exact: true })
    .tap();
  const before = await restingTable(page);

  // A double tap on a free spot is not two points: the first tap is taken back – A and B are as they were – and
  // the view answers: from a view that is not the whole table's, the whole table
  await page.waitForTimeout(400);
  const free = await spot(30, 60);
  await touch.tap(free.x, free.y);
  await touch.tap(free.x, free.y);
  await expect
    .poll(async () => Math.abs((await tableGeometry(page)).scale / before.scale - 1))
    .toBeGreaterThan(0.01);
  const whole = await restingTable(page);
  expect(await measured()).toEqual(pair);
  // …and from the whole table the next one comes closer to the spot
  await page.waitForTimeout(400);
  await touch.tap(free.x, free.y);
  await touch.tap(free.x, free.y);
  await expect
    .poll(async () => (await tableGeometry(page)).scale / whole.scale)
    .toBeCloseTo(2.5, 1);
  expect(await measured()).toEqual(pair);
});

test('the further shapes and packing by finger: the flyout, its tiles and "Verschachteln" are full targets, a tap acts, one undo takes it back', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  const table = page.getByTestId('table-view');
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  const tall = async (target: Locator, what: string) => {
    const b = (await target.boundingBox())!;
    expect(b.height, what).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(b.width, what).toBeGreaterThanOrEqual(TARGET_MIN);
  };

  // The four further shapes are a flyout of the tool column: its button is a full target, a tap opens it beside the column,
  // and so are the four buttons in it – a choice adds the shape at once and closes the flyout
  const more = tool(page, 'Weitere Formen');
  await tall(more, 'the flyout button');
  await more.tap();
  const flyout = page.getByTestId('cam-shapes-more');
  await expect(flyout).toBeVisible();
  for (const name of ['Ellipse', 'Stern', 'Zahnrad', 'Spirale']) {
    await tall(flyout.getByRole('button', { name, exact: true }), name);
  }
  await tool(page, 'Stern').tap();
  await expect(flyout).toBeHidden();
  await inParts(page, (list) => expect(list.getByRole('listitem')).toHaveCount(1));
  await more.tap();
  await tool(page, 'Ellipse').tap();
  await inParts(page, (list) => expect(list.getByRole('listitem')).toHaveCount(2));

  // The stock is entered in the Job room, as the operator does it
  await goTo(page, 'Job');
  await moreOptions(page, 'workpiece');
  const material = page.getByTestId('setup-material');
  await material.getByLabel('Länge X (mm)').fill('200');
  await material.getByLabel('Breite Y (mm)').fill('120');
  await material.getByLabel('Dicke Z (mm)').fill('18');
  await material.getByRole('button', { name: /^Maße übernehmen/ }).tap();
  await page.getByTestId('step-cam').tap();

  // "Verschachteln" is a button for a finger, in the properties window: a tap packs the two shapes onto the stock, one step of
  // undo (the undo of the top bar is not under the window)
  const win = await openProperties(page, 'part');
  await win.getByRole('button', { name: 'Alles auswählen', exact: true }).tap();
  const nest = win.getByTestId('cam-nest');
  await nest.scrollIntoViewIfNeeded();
  await tall(nest, 'Verschachteln');
  await nest.tap();
  await expect(win.getByTestId('cam-nest-result')).toContainText('2 Teile verschachtelt.');
  const packed = await box();
  // inside the stock (0…200 × 0…120), at its corner
  expect(packed[0]).toBeGreaterThanOrEqual(-0.1);
  expect(packed[1]).toBeGreaterThanOrEqual(-0.1);
  expect(packed[2]).toBeLessThanOrEqual(200.1);
  expect(packed[3]).toBeLessThanOrEqual(120.1);
  await page.getByTestId('cam-top').getByRole('button', { name: 'Rückgängig', exact: true }).tap();
  await expect(win.getByTestId('cam-nest-result')).toHaveCount(0);
  expect(await box()).not.toEqual(packed);
});

test('the cutter of a part: a full target in reach under a finger – a choice makes one program with a tool change', async ({
  page,
}) => {
  await seedTools(page);
  await openApp(page);
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await (await partKind(cam, 2)).selectOption('on');
  // (the rows of the list lie in the parts window, the part's cutter in the properties window – one window at a time: the rows
  // are measured with their window open, the choice is made in the other, and the rows are measured again)
  const heights = () =>
    inParts(page, (list) =>
      list
        .getByRole('listitem')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)),
    );
  // the cutter of a part is a field of the properties window for the one part selected: each part's, in reach of a finger
  for (const n of [1, 2]) {
    await selectPart(cam, n);
    const win = await openProperties(page, 'part');
    const select = win.getByRole('combobox', { name: `Werkzeug von Teil ${n}` });
    await select.scrollIntoViewIfNeeded();
    const where = await inReach(page, select, camScroller(page));
    expect(where.box.height, `part ${n}`).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  }
  const still = await heights();
  await selectPart(cam, 2);
  const win = await openProperties(page, 'part');
  await win.getByRole('combobox', { name: 'Werkzeug von Teil 2' }).selectOption('v1');
  // the summary of the tools is in the problems window
  await stripButton(page, 'Probleme').tap();
  await expect(page.getByTestId('cam-tools-summary')).toContainText(
    '2 Werkzeuge in einem Programm',
  );
  await closeDrawers(page);
  const after = await heights();
  expect(after).toHaveLength(still.length);
  for (const [i, h] of after.entries()) expect(Math.abs(h - still[i]!)).toBeLessThan(0.5);
  const text = await savedProgram(page);
  expect(text.split('\n').filter((l) => /^T\d+ M6$/.test(l))).toEqual(['T4 M6', 'T1 M6']);
});

test('the colours: full targets in reach under a finger – a colour gives its part a depth, and no row moves', async ({
  page,
}) => {
  await openApp(page);
  const cam = await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Rechteck', {
    'Breite (mm)': '30',
    'Höhe (mm)': '30',
    'X links (mm)': '100',
    'Y unten (mm)': '0',
  });
  // (the rows lie in the parts window, the colour in the properties window: the rows are measured with their window open, the
  // colour is chosen in the other, and the rows are measured again)
  const geometry = () =>
    inParts(page, (list) =>
      list.getByRole('listitem').evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return [r.top, r.height];
        }),
      ),
    );
  await selectPart(cam, 1);
  const win = await openProperties(page, 'part');
  const choice = win
    .getByTestId('cam-arrange')
    .getByRole('combobox', { name: 'Farbe', exact: true });
  await choice.scrollIntoViewIfNeeded();
  let where = await inReach(page, choice, camScroller(page));
  expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  const still = await geometry();
  await openProperties(page, 'part');
  await choice.selectOption('a');
  await page.waitForTimeout(150);
  await inParts(page, (list) => expect(list.getByTestId('cam-color-pill')).toHaveCount(1));
  const after = await geometry();
  expect(after).toHaveLength(still.length);
  for (const [i, [top, height]] of after.entries()) {
    expect(Math.abs(top! - still[i]![0]!), `row ${i + 1} top`).toBeLessThan(0.5);
    expect(Math.abs(height! - still[i]![1]!), `row ${i + 1} height`).toBeLessThan(0.5);
  }
  // The card of the colours, in the tab "Zeichnung" and opened with a tap: the depth, the direction and the cutter are full
  // targets in reach
  const drawing = await openProperties(page, 'drawing');
  await drawing
    .getByTestId('cam-colors')
    .getByRole('button', { name: 'Farbgruppen', exact: true })
    .tap();
  const card = page.getByTestId('cam-color-a');
  for (const control of [
    card.getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A', exact: true }),
    card.getByRole('combobox', { name: 'Laufrichtung von Farbe A', exact: true }),
    card.getByRole('combobox', { name: 'Werkzeug von Farbe A', exact: true }),
  ]) {
    await control.scrollIntoViewIfNeeded();
    where = await inReach(page, control, camScroller(page));
    expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  }
  // A finger on the depth gets the app's number pad, which knows the field's name and its unit from the label ("(mm)") – and
  // the pad does not lie over the field it fills
  const depth = card.getByRole('textbox', { name: 'Frästiefe (mm) von Farbe A', exact: true });
  const pad = page.locator('[data-slot="numpad"]');
  await expect(pad).toHaveCount(0);
  await depth.tap();
  await expect(pad).toBeVisible();
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Frästiefe (mm) von Farbe A');
  await expect(pad).toContainText('mm');
  expect(await coveredAtMiddle(depth), 'the pad covers the field it fills').toBe(false);
  // (a key tapped while the pad is just opening is ignored: the tap that opened it must not press one)
  await page.waitForTimeout(500);
  await pad.locator('[data-key="3"]').tap();
  await expect(depth).toHaveValue('3');
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  const { z } = depthsOf(await savedProgram(page));
  // (the coloured plate is cut to 3 mm, the other keeps the drawing's 6)
  expect(z).toContain(-3);
  expect(z).toContain(-6);
});

test('the face of a text on a finger: the block is full targets, a pick changes the program, one undo takes it back; the licences open with a tap', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  // (`min`: the CAM chrome's TARGET_MIN; what is not in the CAM chrome – the licence folds of Einstellungen – is held to SAFETY_MIN)
  const tall = async (target: Locator, what: string, min = TARGET_MIN) => {
    const b = (await target.boundingBox())!;
    expect(b.height, what).toBeGreaterThanOrEqual(min);
    expect(b.width, what).toBeGreaterThanOrEqual(min);
  };
  const undo = page.getByTestId('cam-top').getByRole('button', { name: 'Rückgängig', exact: true });
  await tool(page, 'Text').tap();
  // the tile puts the text on the table, opens the properties window on the tab of the part and gives the words the keyboard
  const win = camDom(page).propsDrawer;
  await expect(win).toBeVisible();
  const select = win.getByLabel('Schriftart', { exact: true });
  const words = win.getByTestId('cam-text');
  const height = win.getByLabel('Schrifthöhe (mm)', { exact: true });
  await expect(words).toBeFocused();
  // the words, the face and the height are in reach of a finger without a scroll by hand
  const reached = async (control: Locator, what: string) => {
    const at = await inReach(page, control, camScroller(page));
    expect(at.inside && at.reached, `${what}: ${JSON.stringify(at)}`).toBe(true);
  };
  await reached(words, 'the words');
  await reached(select, 'the face');
  await reached(height, 'the height');
  await tall(select, 'the face');
  await tall(words, 'the words');
  await tall(height, 'the height');
  const more = win
    .getByTestId('cam-text-more')
    .getByRole('button', { name: 'Schrift: Ausrichtung und Abstände' });
  await tall(more, 'the fold');
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(win.getByLabel('Buchstabenabstand (± %)')).toBeVisible();
  // a tap on the select is a touch on a target that takes it (the system's own picker is not drawn by the browser
  // under test: the pick is made on the select itself)
  await select.tap();
  const standard = await savedProgram(page);
  // (the program is saved on the other tab: the window is put away by it and opened again on the part's tab)
  await openProperties(page, 'part');
  await select.selectOption({ label: 'Schreibschrift' });
  const script = await savedProgram(page);
  expect(script).not.toBe(standard);
  // typing what a face lacks: the note is there and the fields stay under the finger
  await openProperties(page, 'part');
  // (the distance between the fields, not their place on the screen: the window may scroll)
  const apart = async () => (await select.boundingBox())!.y - (await words.boundingBox())!.y;
  const gap = await apart();
  await words.fill('A☺');
  await expect(win.getByTestId('cam-text-missing')).toContainText('☺');
  await reached(win.getByTestId('cam-text-missing'), 'the note');
  expect(await apart()).toBe(gap);
  await words.fill('Text');
  await undo.tap();
  await undo.tap();
  await expect(select).toHaveValue('standard');
  expect(await savedProgram(page)).toBe(standard);

  // the licences, on a finger
  await goTo(page, 'Einstellungen', 'Maschine');
  const card = page.getByTestId('licences-card');
  await card.scrollIntoViewIfNeeded();
  for (const [id, title] of [
    ['hershey', 'Lizenztext: Hershey Fonts'],
    ['ofl', 'Lizenztext: SIL Open Font License 1.1'],
  ] as const) {
    const head = page.getByTestId(`licence-text-${id}`).getByRole('button', { name: title });
    await tall(head, title, SAFETY_MIN);
    await head.tap();
    await expect(page.getByTestId(`licence-pre-${id}`)).toBeVisible();
  }
});

/**
 * VOID with Layout M (deleted, not ported): "a finger on a part of the table brings its card into view; a second finger resting
 * on the panel keeps the panel where it is" – the card, the panel that scrolled to it and the rule that decided when it did
 * (`revealDecision`, R1–R7) are gone; the bar of the selection is pinned in the top bar and the numbers are in a window the
 * operator opens. What stays of it, for a finger, is the next case: what lies over the table takes the touches that land on it.
 */
test('the windows by finger: the strip and the bar open and close them one at a time, and a window takes the touches that land on it – the selection and the view stay', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const table = page.getByTestId('table-view');
  const bar = camDom(page).bar;
  const touch = await Touch.on(page);
  const box = async () =>
    ((await table.getAttribute('data-drawing-selected')) ?? '').split(',').map(Number);
  // Three plates: A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110 – the last one drawn is the selected one
  await restingTable(page);
  const view = await restingTable(page);
  await expect(bar).toHaveAttribute('data-numbers', '3');
  const selected = await box();
  expect(selected).toEqual([60, 100, 110, 110]);

  // The three windows open by finger – the strip's buttons and the bar's "…" – and close by the same button or by their own
  // close button, which is a full target; one at a time, and each says so as its state
  const opener = {
    'cam-parts-drawer': stripButton(page, 'Teile'),
    'cam-problems-window': stripButton(page, 'Probleme'),
    'cam-props-window': page.getByTestId('cam-top-props'),
  } as const;
  for (const [id, button] of Object.entries(opener)) {
    const win = page.getByTestId(id);
    await button.tap();
    await expect(win).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    for (const other of Object.keys(opener))
      if (other !== id) await expect(page.getByTestId(other)).toBeHidden();
    const close = page.getByTestId(`${id}-close`);
    const size = (await close.boundingBox())!;
    expect(Math.min(size.width, size.height), `${id}: its close button`).toBeGreaterThanOrEqual(
      TARGET_MIN,
    );
    // the second tap on the button closes it …
    await button.tap();
    await expect(win).toBeHidden();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    // … and so does the window's own button
    await button.tap();
    await expect(win).toBeVisible();
    await close.tap();
    await expect(win).toBeHidden();
  }

  // With the properties window open a finger on it is a finger on the window: a tap on its head or on its body lets go of
  // nothing, and a drag across it draws no frame and moves neither the part nor the view – the part stays the selected one
  await page.getByTestId('cam-top-props').tap();
  const win = camDom(page).propsDrawer;
  await expect(win).toBeVisible();
  const at = (await win.boundingBox())!;
  const head = { x: at.x + at.width / 2, y: at.y + 24 };
  const body = { x: at.x + at.width * 0.7, y: at.y + at.height * 0.75 };
  expect(await onStage(page, head), 'the window head is no stage').toBe(false);
  expect(await onStage(page, body), 'the window body is no stage').toBe(false);
  // (a spot of the table under the window's body that lies beyond the drawing: a drag there is a frame once the window is gone)
  const free = await tableWork(page, body);
  expect(
    free.x > 135 || free.x < -5 || free.y > 115 || free.y < -5,
    `the spot under the window lies beyond the drawing: ${JSON.stringify(free)}`,
  ).toBe(true);
  await touch.tap(head.x, head.y);
  await page.waitForTimeout(400);
  await touch.tap(body.x, body.y);
  await page.waitForTimeout(400);
  expect(await box()).toEqual(selected);
  await touch.start({ id: 1, x: body.x, y: body.y });
  await touch.move([{ id: 1, x: body.x - 40, y: body.y - 160 }], 10);
  expect(await frameOf(page)).toEqual({ frame: '', hits: null, outline: null });
  await touch.end();
  await page.waitForTimeout(400);
  expect(await box()).toEqual(selected);
  expect(await tableGeometry(page)).toEqual(view);
  await expect(win).toBeVisible();

  // The control: the same finger, the same places, with the window gone, is a finger on the table – it draws a frame and, on
  // release, lets go of the selection (the frame touches no part)
  await page.getByTestId('cam-props-window-close').tap();
  await expect(win).toBeHidden();
  expect(await onStage(page, body)).toBe(true);
  await page.waitForTimeout(400);
  await touch.start({ id: 1, x: body.x, y: body.y });
  await touch.move([{ id: 1, x: body.x - 40, y: body.y - 160 }], 10);
  await expect.poll(async () => (await frameOf(page)).hits).toEqual([]);
  await touch.end();
  await expect(table).not.toHaveAttribute('data-drawing-selected');
});

/**
 * The bar of the selection under a finger: kind and depth are full targets in the top bar – they are not in a window, so they stay
 * in reach whatever window is open and however far it is scrolled –, the number pad that opens on the depth carries the field's own
 * name as its title and leaves the field it fills uncovered, and what is typed on it is what the program is cut with.
 * (The same case in the head row of the 800 × 600 sheet is void: there is no such screen and no sheet – decision 11.)
 */
test('the bar of the selection: kind and depth in reach under a finger, the number pad names the depth and leaves it uncovered', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  const top = page.getByTestId('cam-top');
  const bar = camDom(page).bar;
  const kind = bar.getByRole('combobox');
  const depth = bar.getByRole('textbox');
  // a finger on the name of the first row (in the parts window, which goes away again): the bar is for that part
  await inParts(page, (list) => list.getByRole('button', { name: /^1\. / }).tap());
  await expect(bar).toHaveAttribute('data-numbers', '1');
  // …with the properties window open and scrolled to its end the bar is where it was, whole targets in reach (a window never
  // holds it, and a window over the table does not cover it)
  const win = await openProperties(page, 'part');
  await camScroller(page).evaluate((el) => (el.scrollTop = el.scrollHeight));
  for (const control of [kind, depth]) {
    const where = await inReach(page, control, top);
    expect(where.box.height).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(where.inside && where.reached, JSON.stringify(where)).toBe(true);
  }
  const scrolled = await camScroller(page).evaluate((el) => el.scrollTop);
  // A finger on the depth: the pad names the field – the kind of cut, the part, the unit – and the tap scrolls nothing
  const pad = page.locator('[data-slot="numpad"]');
  await expect(pad).toHaveCount(0);
  await depth.tap();
  await expect(pad).toBeVisible();
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Frästiefe Kontur 1 (mm)');
  await expect(pad).toContainText('mm');
  await expect(depth).toBeFocused();
  expect(await camScroller(page).evaluate((el) => el.scrollTop)).toBe(scrolled);
  // The field it fills is not under the pad: a touch at its middle reaches the field
  expect(await coveredAtMiddle(depth), 'the pad covers the field it fills').toBe(false);
  // (a key tapped while the pad is just opening is ignored: the tap that opened it must not press one)
  await page.waitForTimeout(500);
  await pad.locator('[data-key="3"]').tap();
  await expect(depth).toHaveValue('3');
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await expect(win).toBeVisible();
  await inParts(page, (list) =>
    expect(list.getByRole('listitem').first()).toContainText('Außen · 3 mm tief'),
  );
  const { z, deepest } = depthsOf(await savedProgram(page));
  // (the plate is cut to 3 mm, the circle keeps the drawing's 6)
  expect(z).toContain(-3);
  expect(deepest).toBe(-6);
  // the kind is a native select: one choice is the part's kind, in one step
  await kind.selectOption('pocket');
  await inParts(page, (list) =>
    expect(list.getByRole('listitem').first()).toContainText('Tasche · 3 mm tief'),
  );
});

test('a depth typed on the number pad over an own depth replaces it; C gives the part back to the depth of the drawing', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  const bar = camDom(page).bar;
  const depth = bar.getByRole('textbox');
  const source = bar.getByTestId('cam-bar-source');
  // (what is on the screen is the short word beside the field; the sentence is what the field's description says)
  const tag = bar.locator('.cam-bar-tag');
  const pad = page.locator('[data-slot="numpad"]');
  const shown = pad.locator('[data-slot="numpad-value"]');
  const open = async () => {
    await depth.tap();
    await expect(pad).toBeVisible();
    await expect(depth).toBeFocused();
    await page.waitForTimeout(150);
  };
  const done = async () => {
    await pad.locator('[data-slot="numpad-done"]').tap();
    await expect(pad).toHaveCount(0);
  };
  const lowest = async () => depthsOf(await savedProgram(page)).deepest;

  // the part follows the drawing: no text in the field (the 6 is its placeholder), so nothing is selected
  await expect(depth).toHaveValue('');
  await expect(source).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(tag).toHaveText('Standard');
  await open();
  await expect(shown).not.toHaveAttribute('data-selected');
  await pad.locator('[data-key="8"]').tap();
  await expect(depth).toHaveValue('8');
  await done();
  await expect(source).toHaveText('Eigener Wert · die Zeichnung hat 6 mm');
  await expect(tag).toHaveText('eigener Wert');
  expect(await lowest()).toBe(-8);

  // an own 8 is text: a second tap on the field selects it, the 5 replaces it – an own 5, not 85
  await open();
  await expect(shown).toHaveText('8');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  await pad.locator('[data-key="5"]').tap();
  await expect(depth).toHaveValue('5');
  await done();
  await expect(source).toHaveText('Eigener Wert · die Zeichnung hat 6 mm');
  await inParts(page, (list) =>
    expect(list.getByRole('listitem').first()).toContainText('Außen · 5 mm tief'),
  );
  expect(await lowest()).toBe(-5);

  // C empties the field, and the part has no depth of its own again: it is cut with the drawing's 6
  await open();
  await pad.locator('[data-key="clear"]').tap();
  await expect(depth).toHaveValue('');
  await done();
  await expect(source).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(tag).toHaveText('Standard');
  expect(await lowest()).toBe(-6);
});

/**
 * A finger on a SECOND number field while the pad is open: the pad moves to it. (It used to close, because the focus that the pad
 * gives the new field ended the old field's focus first, and that closed the pad the new field was just given – the new field was
 * left with no pad and no system keyboard until a second tap.) No "Übernehmen" in between: the depth is typed in the top bar, a
 * finger comes down on the width in the properties window, and the pad is the width's – its text selected, the first key replaces
 * it – while the depth keeps what was typed and is a field with its own input mode again. The width in the top bar does the same.
 */
test('a finger on a second number field with the pad open moves the pad to it – the first field keeps what was typed', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  const top = page.getByTestId('cam-top');
  const bar = camDom(page).bar;
  const depth = bar.getByRole('textbox');
  const win = await openProperties(page, 'part');
  const width = win.getByTestId('cam-arrange').getByLabel('Breite (mm)', { exact: true });
  const pad = page.locator('[data-slot="numpad"]');
  const shown = pad.locator('[data-slot="numpad-value"]');
  const label = pad.locator('[data-slot="numpad-label"]');
  const key = (name: string) => pad.locator(`[data-key="${name}"]`).tap();

  await depth.tap();
  await expect(pad).toBeVisible();
  await expect(label).toHaveText('Frästiefe Kontur 1 (mm)');
  await expect(depth).toBeFocused();
  // (a key tapped while the pad is just opening is ignored: the tap that opened it must not press one)
  await page.waitForTimeout(500);
  await key('7');
  await expect(depth).toHaveValue('7');

  // a finger on the window's width, the pad still open on the depth
  await width.tap();
  await expect(pad).toBeVisible();
  await expect(label).toHaveText('Breite (mm)');
  await expect(width).toBeFocused();
  await expect(shown).toHaveText('60');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  expect(await coveredAtMiddle(width), 'the pad covers the width it fills').toBe(false);
  // the system keyboard stays down for the field the pad serves and is back for the one it left
  await expect(width).toHaveAttribute('inputmode', 'none');
  await expect(depth).toHaveAttribute('inputmode', 'decimal');
  await page.waitForTimeout(500);
  await key('4');
  await key('5');
  await expect(width).toHaveValue('45');
  await expect(depth).toHaveValue('7');

  // and on the width in the top bar: the pad moves again, to the field of the bar
  const barWidth = top.getByLabel('Breite Kontur 1 (mm)');
  await barWidth.tap();
  await expect(label).toHaveText('Breite Kontur 1 (mm)');
  await expect(barWidth).toBeFocused();
  await expect(shown).toHaveText('45');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  await expect(width).toHaveAttribute('inputmode', 'decimal');
  await page.waitForTimeout(500);
  await key('5');
  await key('0');
  await expect(barWidth).toHaveValue('50');
  await expect(width).toHaveValue('50');
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await expect(barWidth).toHaveAttribute('inputmode', 'decimal');
  await inParts(page, (list) =>
    expect(list.getByRole('listitem').first()).toContainText('Außen · 7 mm tief'),
  );
  const box = ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '')
    .split(',')
    .map(Number) as [number, number, number, number];
  expect(Math.round((box[2] - box[0]) * 100) / 100).toBe(50);
});

/**
 * The pad shows what the field made of a key, not the text that was asked for: 99 tips of a star are the 32 the star has at most,
 * and the field says 32 – so does the pad (it showed 99 beside a field that said 32).
 */
test('the pad shows the number the field kept: 99 tips of a star are 32 on the field and on the pad', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Stern');
  const win = await openProperties(page, 'part');
  const tips = win.getByTestId('cam-arrange').getByLabel('Spitzen', { exact: true });
  const pad = page.locator('[data-slot="numpad"]');
  const shown = pad.locator('[data-slot="numpad-value"]');
  await expect(tips).toHaveValue('5');
  await tips.tap();
  await expect(pad).toBeVisible();
  await expect(shown).toHaveText('5');
  expect(await coveredAtMiddle(tips), 'the pad covers the field it fills').toBe(false);
  await page.waitForTimeout(500);
  await pad.locator('[data-key="9"]').tap();
  await expect(tips).toHaveValue('9');
  await expect(shown).toHaveText('9');
  await pad.locator('[data-key="9"]').tap();
  await expect(tips).toHaveValue('32');
  await expect(shown).toHaveText('32');
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  await inParts(page, (list) => expect(list).toContainText('Stern mit 32 Spitzen'));
});

/**
 * A closed control says why on a real touch. The reason of a disabled control is shown by the app's `ReasonLayer` as a hint over
 * the page (in the page only while it is shown): a disabled button takes no pointer event, so the layer finds it by its box, and
 * a closed field wears a wrapper that takes the tap – a disabled <input> hands its parent no click on touch, which is why the
 * bubble of `Reason` never opened there. Real touches through the DevTools protocol; the hint is whole in the window, covers neither
 * PAUSE nor NOT-HALT, and no number pad opens on a closed field. A closed SYMBOL button of the properties window says it the same
 * way (the distributing needs three parts). The word beside the depth that says the state ("nicht gefräst", "nur lesbar") is on the
 * screen in the bar at every width. (The head row of the 800 × 600 sheet is void: there is no such screen – decision 11.)
 */
test('a closed button or field says why on a finger: a hint, whole in the window – no number pad on a closed field', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  const top = page.getByTestId('cam-top');
  const bar = camDom(page).bar;
  const touch = await Touch.on(page);
  const touchOn = async (control: Locator) => {
    const at = await centre(control);
    await touch.tap(at.x, at.y);
  };
  const pad = page.locator('[data-slot="numpad"]');
  const tag = bar.locator('.cam-bar-tag');
  // nothing drawn: undo is a closed button of no wrapper – found by its box, since the hit test skips it
  const undo = top.getByRole('button', { name: 'Rückgängig' });
  await expect(undo).toBeDisabled();
  await expect(reasonHint(page)).toHaveCount(0);
  await touchOn(undo);
  await expectReadableHint(page, 'Es gibt noch nichts rückgängig zu machen.');
  // a part with no depth of its own: the reset of the bar is closed, and says where the number comes from
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await inParts(page, (list) => list.getByRole('button', { name: /^1\. / }).tap());
  await expect(bar).toHaveAttribute('data-numbers', '1');
  const reset = bar.getByTestId('cam-bar-reset');
  await expect(reset).toBeDisabled();
  await touchOn(reset);
  await expectReadableHint(page, 'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.');
  // "Nicht fräsen": the depth is closed. A finger on it says why – and opens no number pad, no focus
  const depth = bar.getByRole('textbox');
  await bar.getByRole('combobox').selectOption('none');
  await expect(depth).toBeDisabled();
  await expect(bar.getByTestId('cam-bar-source')).toHaveText(
    'Nicht fräsen – dieses Teil hat keine Tiefe.',
  );
  await expect(tag).toBeVisible();
  await expect(tag).toHaveText('nicht gefräst');
  await touchOn(bar.locator('.cam-bar-field'));
  await expectReadableHint(page, 'Nicht fräsen – dieses Teil hat keine Tiefe.');
  await expect(pad).toHaveCount(0);
  await expect(depth).not.toBeFocused();
  // an engraving beside a cut: read-only. The long reason, whole
  await bar.getByRole('combobox').selectOption('outside');
  await inParts(page, (list) => list.getByRole('button', { name: /^2\. / }).tap());
  await bar.getByRole('combobox').selectOption('on');
  const win = await openProperties(page, 'part');
  await win.getByRole('button', { name: 'Alles auswählen' }).tap();
  await expect(bar).toHaveAttribute('data-count', '2');
  await expect(depth).toBeDisabled();
  await expect(tag).toBeVisible();
  await expect(tag).toHaveText('nur lesbar');
  await touchOn(depth.locator('xpath=ancestor::*[@data-reason][1]'));
  await expectReadableHint(
    page,
    /Gravur und Fräsen haben je eine eigene Standardtiefe.*einzeln auswählen\./,
  );
  await expect(pad).toHaveCount(0);
  // a closed symbol button of the window says why as well: with two parts the distributing is closed (it needs three)
  const spread = win.getByRole('button', { name: 'Waagerecht verteilen: gleiche Abstände' });
  await expect(spread).toBeDisabled();
  await spread.scrollIntoViewIfNeeded();
  await touchOn(spread);
  await expectReadableHint(
    page,
    'Zum Verteilen mindestens drei Teile oder Gruppen auswählen – eine Gruppe zählt als eines.',
  );
  // the hint takes no tap and goes with the next one anywhere else
  await touch.tap(5, 5);
  await expect(reasonHint(page)).toHaveCount(0);
});

/**
 * The operator's complaint about the drawing workspace as one flow, by finger (the flows of e2e/camflow.spec.ts with the mouse): a
 * finger on a part of the table, and what the hand needs next – the kind, the depth and the size, in the top bar – is in reach with
 * no scroll and no window; the depth and the width are typed on the app's own number pad, a second touch of the depth replaces the
 * number (the pad opens on it selected), the same width is then typed in the properties window's field, and the program is cut to
 * what was typed. Every touch is a real touch through the DevTools protocol and goes to the middle of a control that was measured
 * as in reach before it; a page-level listener counts the wheel turns and the finger drags that reach the page, and the window's
 * scroll position at the end is the one it opened at. (The card that came into view by itself after a tap on the table, and the
 * panel at the end of its length the hand started with, are void with Layout M: the numbers are in the bar.)
 */
test('the drawing by finger: a part on the table, then its depth and its width on the number pad – no scroll gesture, the second touch replaces the number', async ({
  page,
}) => {
  await openApp(page);
  await drawThreePlates(page);
  const top = page.getByTestId('cam-top');
  const bar = camDom(page).bar;
  const touch = await Touch.on(page);
  await restingTable(page);
  await selectNoParts(page);
  await closeDrawers(page);
  await expect(page.getByTestId('table-view')).not.toHaveAttribute('data-drawing-selected');
  await page.evaluate(() => {
    const seen = { wheel: 0, touchmove: 0 };
    (window as unknown as { __scrolled: typeof seen }).__scrolled = seen;
    addEventListener('wheel', () => (seen.wheel += 1), { capture: true, passive: true });
    addEventListener('touchmove', () => (seen.touchmove += 1), { capture: true, passive: true });
  });
  const scrolls = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __scrolled: { wheel: number; touchmove: number } })
        .__scrolled;
      return s.wheel + s.touchmove;
    });

  /** A finger on the middle of a control that has to be in reach – the hand scrolls nothing to get there */
  const reachAndTouch = async (control: Locator, what: string, container: Locator) => {
    const where = await inReach(page, control, container);
    expect(where.inside && where.reached, `${what} is out of reach: ${JSON.stringify(where)}`).toBe(
      true,
    );
    const at = await centre(control);
    await touch.tap(at.x, at.y);
    return where;
  };
  const lowest = async () => depthsOf(await savedProgram(page));

  // 1 · a finger on plate A of the table (three plates: A 0 0 40 20 · B 100 40 130 70 · C 60 100 110 110)
  const at = await tableSpot(page, { x: 20, y: 10 });
  expect(await onStage(page, at), 'plate A is on the stage').toBe(true);
  expect((await lowest()).deepest).toBe(-6);
  await touch.tap(at.x, at.y);
  await expect(bar).toHaveAttribute('data-numbers', '1');
  await cardSays(page, 'Rechteck 40 × 20');
  // kind, depth and size: full targets in the top bar, in reach with nothing open
  const kind = bar.getByRole('combobox');
  const depth = bar.getByRole('textbox');
  const barWidth = top.getByLabel('Breite Kontur 1 (mm)');
  for (const [name, control] of [
    ['the kind', kind],
    ['the depth', depth],
    ['the width', barWidth],
  ] as const) {
    const where = await inReach(page, control, top);
    expect(where.box.height, `${name} is a full target`).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(where.inside && where.reached, `${name} ${JSON.stringify(where)}`).toBe(true);
  }
  await expect(bar.getByTestId('cam-bar-source')).toHaveText('Wie die Zeichnung: 6 mm');
  await expect(bar.locator('.cam-bar-tag')).toHaveText('Standard');

  // 2 · a finger on the depth: the pad, 8 – the part is cut to 8 mm
  const pad = page.locator('[data-slot="numpad"]');
  const shown = pad.locator('[data-slot="numpad-value"]');
  const key = (name: string) => pad.locator(`[data-key="${name}"]`);
  const press = async (name: string) => {
    const at = await centre(key(name));
    await touch.tap(at.x, at.y);
  };
  const done = async () => {
    const at = await centre(pad.locator('[data-slot="numpad-done"]'));
    await touch.tap(at.x, at.y);
    await expect(pad).toHaveCount(0);
  };
  // (a key tapped while the pad is just opening is ignored: the tap that opened it must not press one)
  const open = async (control: Locator, what: string, container: Locator) => {
    await reachAndTouch(control, what, container);
    await expect(pad).toBeVisible();
    await expect(control).toBeFocused();
    await page.waitForTimeout(500);
  };
  await open(depth, 'the depth', top);
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Frästiefe Kontur 1 (mm)');
  expect(await coveredAtMiddle(depth), 'the pad covers the depth').toBe(false);
  await press('8');
  await expect(depth).toHaveValue('8');
  await done();
  expect((await lowest()).deepest).toBe(-8);

  // 3 · a second touch of the depth: the 8 is selected, the 5 replaces it – an own 5, not 85; the program is 6 deep again
  //     (A is 5, B and the plate beyond keep the drawing's 6)
  await open(depth, 'the depth again', top);
  await expect(shown).toHaveText('8');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  await press('5');
  await expect(depth).toHaveValue('5');
  await done();
  await inParts(page, (list) =>
    expect(list.getByRole('listitem').first()).toContainText('Außen · 5 mm tief'),
  );
  const program = await lowest();
  expect(program.deepest).toBe(-6);
  expect(program.z).toContain(-5);

  // 4 · a finger on the width in the top bar: the pad opens on the 40 selected, 5 and 5 – the plate is 55 wide
  const selectedBox = async () =>
    ((await page.getByTestId('table-view').getAttribute('data-drawing-selected')) ?? '')
      .split(',')
      .map(Number) as [number, number, number, number];
  const widthOf = async () => {
    const box = await selectedBox();
    return Math.round((box[2] - box[0]) * 100) / 100;
  };
  await open(barWidth, 'the width', top);
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Breite Kontur 1 (mm)');
  await expect(shown).toHaveText('40');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  await press('5');
  await press('5');
  await expect(barWidth).toHaveValue('55');
  await done();
  expect(await widthOf()).toBe(55);

  // 5 · the same number in the properties window: "…" opens it, its width says 55, the pad opens on it selected – 3 and 0
  await reachAndTouch(page.getByTestId('cam-top-props'), 'the bar’s "…"', top);
  const win = camDom(page).propsDrawer;
  await expect(win).toBeVisible();
  const scroller = camScroller(page);
  const opened = await scroller.evaluate((el) => el.scrollTop);
  const width = win.getByTestId('cam-arrange').getByLabel('Breite (mm)', { exact: true });
  await expect(width).toHaveValue('55');
  await open(width, 'the window’s width', scroller);
  await expect(pad.locator('[data-slot="numpad-label"]')).toHaveText('Breite (mm)');
  await expect(shown).toHaveText('55');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  expect(await coveredAtMiddle(width), 'the pad covers the window’s width').toBe(false);
  await press('3');
  await press('0');
  await expect(width).toHaveValue('30');
  await done();
  expect(await widthOf()).toBe(30);
  await expect(barWidth).toHaveValue('30');

  // …and in all of it no wheel turned, no finger dragged, and the window did not move
  expect(await scrolls()).toBe(0);
  expect(await scroller.evaluate((el) => el.scrollTop), 'the window stayed where it opened').toBe(
    opened,
  );
});

test('the raster by finger: every digit on the pad shows its ghosts at once, a refusal says the numbers, one tap applies it', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis');
  const arrange = (await openProperties(page, 'part')).getByTestId('cam-arrange');
  const table = page.getByTestId('table-view');
  const preview = async () => {
    const text = await table.getAttribute('data-drawing-preview');
    return text === null
      ? null
      : (JSON.parse(text) as { count: number; columns: number; rows: number });
  };
  const pad = page.locator('[data-slot="numpad"]');
  const shown = pad.locator('[data-slot="numpad-value"]');
  const press = (k: string) => pad.locator(`[data-key="${k}"]`).tap();

  await arrange.getByRole('button', { name: 'Raster', exact: true }).tap();
  // a finger on the columns: the pad opens on the 2 that stand there, selected – the first key replaces it
  const columns = arrange.getByLabel('Spalten');
  await columns.tap();
  await expect(pad).toBeVisible();
  // (the pad springs in: a key that comes down while it still moves is not taken – as in the other cases, a moment's wait)
  await page.waitForTimeout(150);
  await expect(shown).toHaveText('2');
  await expect(shown).toHaveAttribute('data-selected', 'true');
  expect(await coveredAtMiddle(columns), 'the pad covers the field it fills').toBe(false);
  await press('3');
  await expect.poll(preview).toMatchObject({ columns: 3, count: 3 });
  // …and a second digit makes 30: the ghosts follow the key, the pad is still open
  await press('0');
  await expect(columns).toHaveValue('30');
  await expect.poll(preview).toMatchObject({ columns: 30, count: 30 });
  await expect(pad).toBeVisible();
  // the rows: the pad moves to the field; 2 makes 60 pieces, 21 makes 630 – more than there may be
  const rows = arrange.getByLabel('Reihen');
  await rows.tap();
  await expect(shown).toHaveText('1');
  expect(await coveredAtMiddle(rows), 'the pad covers the field it fills').toBe(false);
  await page.waitForTimeout(150);
  await press('2');
  await expect.poll(preview).toMatchObject({ rows: 2, count: 60 });
  await press('1');
  await expect(arrange.getByTestId('cam-raster-refused')).toHaveText(
    '30 × 21 = 630 Teile, höchstens 600',
  );
  expect(await preview()).toBeNull();
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect(pad).toHaveCount(0);
  // the closed button says it on a finger too – whole, and not over PAUSE or NOT-HALT
  const apply = arrange.getByTestId('cam-raster-apply');
  await expect(apply).toBeDisabled();
  await apply.scrollIntoViewIfNeeded();
  await apply.tap({ force: true });
  await expectReadableHint(page, '30 × 21 = 630 Teile, höchstens 600');
  // 6 rows are 180 pieces: applied with one tap, nothing selected afterwards
  await arrange.getByLabel('Reihen').tap();
  await expect(pad).toBeVisible();
  await page.waitForTimeout(150);
  await press('6');
  await pad.locator('[data-slot="numpad-done"]').tap();
  await expect.poll(preview).toMatchObject({ rows: 6, count: 180 });
  await apply.scrollIntoViewIfNeeded();
  await apply.tap();
  // (the raster is ONE group: ONE folded row in the parts window, not 180 – a raster of 600 mounts one row until somebody asks)
  await inParts(page, async (list) => {
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list.getByTestId('cam-group-row')).toHaveAttribute('data-count', '180');
  });
  await expect(table).not.toHaveAttribute('data-drawing-preview', /.*/);
  await expect(table).not.toHaveAttribute('data-drawing-selected', /.*/);
  // the box of the group's row takes the whole raster into the selection by a touch (a full target: the list is the finger's way to add)
  const list = await openParts(page);
  const pick = list.getByTestId('cam-group-pick');
  const target = (await pick.boundingBox())!;
  expect(target.height).toBeGreaterThanOrEqual(TARGET_MIN);
  expect(target.width).toBeGreaterThanOrEqual(TARGET_MIN);
  await pick.tap();
  await expect(camDom(page).bar).toHaveAttribute('data-count', '180');
  // …and its chevron unfolds the pieces by a touch: the group's row and its 180 parts
  await list.getByTestId('cam-group-toggle').tap();
  await expect(list.getByRole('listitem')).toHaveCount(181);
  await closeDrawers(page);
});

/**
 * How a pocket is entered and cleared, with a finger: every choice of the fold is one tap in reach of a touch and a full target,
 * a spiral is one entry into the material where rings are several, and one choice is one step of undo.
 */
test('the way a pocket is entered and cleared is chosen with a finger: in reach, a spiral is one entry, one step of undo', async ({
  page,
}) => {
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Kreis', { 'Durchmesser (mm)': '35' });
  await inProperties(page, 'drawing', (win) =>
    win.locator('[data-find="cam-tool"] select').selectOption('t3'),
  );
  await camDom(page).bar.getByRole('combobox').selectOption('pocket');
  // how often the cutter goes down into the material from above: a ring through all depths is one each, a spiral one in all
  const entries = (text: string) => {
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
  };
  const choose = async (id: string) => {
    const win = await openProperties(page, 'part');
    const fold = win.getByTestId('cam-path');
    const head = fold.getByRole('button', { name: 'Eintauchen und Ausräumen', exact: true });
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.tap();
    const item = fold.getByTestId(id);
    await item.scrollIntoViewIfNeeded();
    const where = await inReach(page, item, camScroller(page, item));
    expect(where.inside && where.reached, `${id}: ${JSON.stringify(where)}`).toBe(true);
    expect(where.box.height, id).toBeGreaterThanOrEqual(TARGET_MIN);
    await item.tap();
    await expect(item).toHaveAttribute('aria-pressed', 'true');
  };
  // the way in is chosen by the first tap (the default, "Automatisch", is a helix: arcs), the way of clearing by the second
  const rings = await savedProgram(page);
  expect(rings).toMatch(/^G[23] /m);
  expect(entries(rings)).toBeGreaterThan(2);
  await choose('cam-strategy-spiral');
  const spiral = await savedProgram(page);
  expect(spiral).not.toBe(rings);
  expect(entries(spiral)).toBe(1);
  await choose('cam-entry-ramp');
  const ramp = await savedProgram(page);
  expect(ramp).not.toMatch(/^G[23]\b/m);
  expect(entries(ramp)).toBe(1);
  // each choice is one step: two undos take both back, and the fold says so
  const undo = page.getByTestId('cam-top').getByRole('button', { name: 'Rückgängig', exact: true });
  await undo.tap();
  await undo.tap();
  const win = await openProperties(page, 'part');
  await expect(win.getByTestId('cam-entry-auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(win.getByTestId('cam-strategy-rings')).toHaveAttribute('aria-pressed', 'true');
  await closeDrawers(page);
  expect(await savedProgram(page)).toBe(rings);
});
