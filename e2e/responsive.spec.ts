import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { reseed } from './seed';
import { PAGES, prepare } from './pages';
import { apiLogin } from './helpers';

const outDir = path.resolve(__dirname, '../evidence/ui');

test.describe('responsive', () => {
  test.beforeAll(() => { reseed(); fs.mkdirSync(outDir, { recursive: true }); });

  for (const def of PAGES) {
    test(`no horizontal scroll + screenshot: ${def.name}`, async ({ page }, info) => {
      const url = await prepare(page, def);
      await page.goto(url);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      expect(m.sw, `scrollWidth ${m.sw} vs innerWidth ${m.iw}`).toBeLessThanOrEqual(m.iw);
      await page.screenshot({ path: path.join(outDir, `${def.name}-${info.project.name}.png`), fullPage: true });
    });
  }

  test('defect-01 regression: stacked table caption is not squashed (mobile only)', async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('-mobile'), 'mobile projects only');
    await apiLogin(page, 'ta.hana');
    await page.goto('/staff/slots');
    const caption = page.locator('.table.is-stacked caption').first();
    await expect(caption).toBeAttached();
    const cb = (await caption.boundingBox())!;
    const tb = (await page.locator('.table.is-stacked').first().boundingBox())!;
    expect(cb.height, `caption height ${cb.height}`).toBeLessThan(80);
    expect(cb.width, `caption width ${cb.width} vs table ${tb.width}`).toBeGreaterThanOrEqual(tb.width * 0.8);
  });
});
