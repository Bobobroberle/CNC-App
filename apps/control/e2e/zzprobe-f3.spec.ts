import { test } from '@playwright/test';
import { drawShape, openApp, openCam, openProperties } from './helpers';

for (const size of [{ width: 1138, height: 712 }, { width: 820, height: 1180 }]) {
  test(`probe drawing tab ${size.width}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'tablet', 'touch');
    await page.setViewportSize(size);
    await openApp(page);
    await openCam(page);
    await drawShape(page, 'Rechteck', { 'Breite (mm)': '60', 'Höhe (mm)': '40' });
    const win = await openProperties(page, 'drawing');
    await win.getByText('Erweitert', { exact: true }).click();
    const labels = await win.locator('.panel-body input[inputmode="decimal"]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getAttribute('aria-label')));
    const out: string[] = [];
    const pad = page.locator('[data-slot="numpad"]');
    for (const label of labels) {
      const field = win.getByLabel(label!, { exact: true }).first();
      await field.evaluate((el) => {
        const body = el.closest('.panel-body') as HTMLElement;
        const room = body.getBoundingClientRect().bottom - 6 - el.getBoundingClientRect().bottom;
        body.scrollTop = Math.max(0, body.scrollTop - room);
      });
      await field.tap();
      await page.waitForTimeout(350);
      const r = await field.evaluate((el) => {
        const f = el.getBoundingClientRect();
        const p = document.querySelector('.numpad-layer')!.getBoundingClientRect();
        const covers = !(f.right <= p.left || p.right <= f.left || f.bottom <= p.top || p.bottom <= f.top);
        return { covers, y: Math.round(f.y) };
      });
      out.push(`${label}:${r.covers ? 'COVERED' : 'ok'}`);
      await pad.locator('[data-slot="numpad-done"]').tap();
    }
    console.log('PROBE ' + size.width + ' ' + out.join(' | '));
  });
}
