import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { reseed } from './seed';
import { PAGES, prepare } from './pages';

/**
 * Supplementary accessibility checks that the axe run does not cover. They are still automated:
 * they test WCAG 1.4.10 reflow, 1.4.4 resize (viewport equivalent), 1.4.12 text spacing and
 * page-level basics, and they save the accessibility tree each page exposes. They do not replace
 * a session with a screen reader, magnifier or voice control.
 */
const outDir = path.resolve(__dirname, '../evidence/quality/a11y-extra');
const titles = new Map<string, string>();

const overflowX = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;

const wide = () => {
  const vw = document.documentElement.clientWidth;
  const out: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > vw + 1) out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ').join('.') : ''} right=${Math.round(r.right)}`);
  }
  return out.slice(0, 6);
};

const clipped = () => {
  const out: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
    const cs = getComputedStyle(el);
    if (!(cs.overflowX === 'hidden' || cs.overflowY === 'hidden' || cs.overflowX === 'clip' || cs.overflowY === 'clip')) continue;
    if (!el.textContent?.trim() || el.clientWidth === 0 || cs.position === 'absolute') continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''}`);
  }
  return out.slice(0, 5);
};

test.describe('a11y extra (reflow, resize, text spacing, basics)', () => {
  test.beforeAll(() => { reseed(); fs.mkdirSync(outDir, { recursive: true }); });

  for (const def of PAGES) {
    test(`extra: ${def.name}`, async ({ page }, info) => {
      const url = await prepare(page, def);
      await page.goto(url);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const original = page.viewportSize()!;
      const result: Record<string, unknown> = { page: def.name, project: info.project.name };

      // Page basics: language and a title (WCAG 3.1.1, 2.4.2).
      result.lang = await page.evaluate(() => document.documentElement.lang);
      result.title = await page.title();
      expect.soft(result.lang, 'html lang is set').toBeTruthy();
      expect.soft(result.title, 'document title is set').toBeTruthy();

      // 1.4.10 reflow: 320 CSS px wide, no horizontal scrolling.
      await page.setViewportSize({ width: 320, height: 640 });
      result.overflow320 = await page.evaluate(overflowX);
      result.wideAt320 = await page.evaluate(wide);
      expect.soft(result.overflow320, 'no horizontal scroll at 320 px').toBeLessThanOrEqual(1);

      // 1.4.4 resize: the layout of a 1280 px window at 200 % zoom is a 640 px viewport.
      await page.setViewportSize({ width: 640, height: 400 });
      result.overflow200 = await page.evaluate(overflowX);
      expect.soft(result.overflow200, 'no horizontal scroll at 200 % zoom equivalent').toBeLessThanOrEqual(1);

      // 1.4.12 text spacing: apply the WCAG minimums and look for scrolling or clipped text.
      await page.setViewportSize(original);
      await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-bottom: 2em !important }' });
      result.overflowSpacing = await page.evaluate(overflowX);
      result.clippedSpacing = await page.evaluate(clipped);
      expect.soft(result.overflowSpacing, 'no horizontal scroll with text spacing').toBeLessThanOrEqual(1);
      expect.soft(result.clippedSpacing, 'no clipped text with text spacing').toEqual([]);

      // Best-practice axe rules, reported but not asserted (informational).
      const bp = await new AxeBuilder({ page }).withTags(['best-practice']).analyze();
      result.bestPractice = bp.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));

      // The accessibility tree the page exposes, saved for a reviewer to read.
      fs.writeFileSync(path.join(outDir, `${def.name}-${info.project.name}.aria.yml`), await page.locator('body').ariaSnapshot());
      fs.writeFileSync(path.join(outDir, `${def.name}-${info.project.name}.json`), JSON.stringify(result, null, 2));

      // Distinct titles across the seven pages (2.4.2), checked once per project.
      const key = `${info.project.name}|${result.title}`;
      expect.soft(titles.has(key) ? titles.get(key) : def.name, `title "${result.title}" is unique`).toBe(def.name);
      titles.set(key, def.name);
    });
  }
});
