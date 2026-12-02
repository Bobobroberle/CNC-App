import { test } from '@playwright/test';
import { camDom, drawShape, openApp, openCam, openProperties } from './helpers';

test.use({ deviceScaleFactor: 3 });
const OUT = '/tmp/claude-0/-home-user-CNC-App/1ce98923-8f91-56af-9afb-756f81efa0a2/scratchpad/stage3/f3/shots';
const THEME = process.env.ICON_THEME ?? 'dark';
const LABELS = process.env.ICON_LABELS === '1';

test('icons', async ({ page }) => {
  await page.addInitScript(
    ([theme, labels]) => {
      localStorage.setItem('lowrider-control.theme', JSON.stringify(theme));
      if (labels) localStorage.setItem('lowrider-control.camLabels', 'true');
    },
    [THEME, LABELS] as const,
  );
  await page.setViewportSize({ width: 1138, height: 1000 });
  await openApp(page);
  await openCam(page);
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
  await drawShape(page, 'Kreis', { 'X Mitte (mm)': '30', 'Y Mitte (mm)': '20' });
  await drawShape(page, 'Rechteck', { 'Breite (mm)': '20', 'Höhe (mm)': '20' });
  const win = await openProperties(page, 'part');
  await win.getByRole('button', { name: 'Alles auswählen', exact: true }).click();
  const tag = `${THEME}${LABELS ? '-labels' : ''}`;
  await camDom(page).tools.screenshot({ path: `${OUT}/column-${tag}.png` });
  for (const name of ['Teil bearbeiten', 'Drehen und spiegeln', 'Ausrichten', 'Verteilen']) {
    const grid = win.getByRole('group', { name, exact: true }).first();
    if ((await grid.count()) > 0) await grid.screenshot({ path: `${OUT}/grid-${name.replace(/ /g, '_')}-${tag}.png` });
  }
  await win.screenshot({ path: `${OUT}/window-${tag}.png` });
  console.log('GROUPS ' + JSON.stringify(await win.getByRole('group').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))));
  await win.getByRole('button', { name: 'Auswahl aufheben' }).screenshot({ path: `${OUT}/deselect-${tag}.png` });
});
