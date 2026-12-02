import { expect, test, type Page } from '@playwright/test';
import {
  camCard,
  camRoot,
  drawShape,
  openDemo,
  partKind,
  restingTable,
  tableGeometry,
} from './helpers';

/**
 * The rim of the drawn line over the photo of the board (`render/draw.ts` `strokeRim`, `needsRim`): in the dark theme the line is
 * light and the wood is light – 1.1 to 1.3 : 1 – so a stroke of the table's ground lies under it. Read from the canvas, as the
 * pixels across the bottom edge of a plate cut outside: how far the darkest pixel within 2 px of the line is from the wood (WCAG
 * contrast, linear luminance of the 8-bit values).
 */

const cam = (page: Page) => camRoot(page);

/** A plate with its bottom edge at 175 mm and the pixels across that edge, 40 places along it, 9 px (device) each side */
async function across(page: Page) {
  await drawShape(page, 'Rechteck', {
    'X links (mm)': '150',
    'Y unten (mm)': '175',
    'Breite (mm)': '80',
    'Höhe (mm)': '20',
  });
  await (await partKind(cam(page), 1)).selectOption('outside');
  const done = cam(page)
    .getByTestId('cam-arrange')
    .getByRole('button', { name: 'Auswahl aufheben' });
  if (await done.count()) await done.first().click();
  await restingTable(page);
  await page.waitForTimeout(400);
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const { originX, originY, scale } = await tableGeometry(page);
  return page.getByTestId('stage-canvas').evaluate(
    (canvas: HTMLCanvasElement, a) => {
      const ctx = canvas.getContext('2d')!;
      const lin = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      const lum = (r: number, g: number, b: number) =>
        0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const contrast = (p: number, q: number) => (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
      const reach = Math.round(9 * a.dpr);
      const near = Math.round(2 * a.dpr);
      const y = Math.round(a.y);
      const out: { rim: number; darkest: number; wood: number }[] = [];
      for (let k = 0; k < a.n; k++) {
        const x = Math.round(a.x + k * a.step);
        const data = ctx.getImageData(x, y - reach, 1, 2 * reach + 1).data;
        const lums: number[] = [];
        for (let i = 0; i < data.length; i += 4)
          lums.push(lum(data[i]!, data[i + 1]!, data[i + 2]!));
        const wood = [...lums.slice(0, 3), ...lums.slice(-3)].reduce((p, q) => p + q, 0) / 6;
        const darkest = Math.min(...lums.slice(reach - near, reach + near + 1));
        out.push({ rim: contrast(darkest, wood), darkest, wood });
      }
      return out;
    },
    {
      x: (originX + 160 * scale) * dpr,
      y: (originY - 175 * scale) * dpr,
      n: 40,
      // 60 mm of the 80 along it, from 10 mm in
      step: ((60 * scale) / 40) * dpr,
      dpr,
    },
  );
}

const percentile = (values: number[], q: number) =>
  [...values].sort((a, b) => a - b)[Math.floor(q * (values.length - 1))]!;

test('over the photo of the board a rim of the ground lies under the line: the dark theme’s light line is seen against the wood', async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Zeichnen / DXF' }).click();
  await expect(camCard(page)).toBeVisible();
  const columns = await across(page);
  // the darkest pixel beside the line against the wood: 3 : 1 and better in nine places of ten (measured 8.9 at the 10th
  // percentile, one device pixel to the px; without the rim 1.1)
  expect(
    percentile(
      columns.map((c) => c.rim),
      0.1,
    ),
  ).toBeGreaterThan(3);
  // and it is the ground that is there: darker than the wood by far
  expect(
    percentile(
      columns.map((c) => c.darkest),
      0.9,
    ),
  ).toBeLessThan(0.1);
});
