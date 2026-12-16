import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { reseed } from './seed';
import { PAGES, prepare } from './pages';

const outDir = path.resolve(__dirname, '../evidence/quality/axe');

test.describe('a11y (axe wcag2a/aa, 2.1, 2.2 aa)', () => {
  test.beforeAll(() => { reseed(); fs.mkdirSync(outDir, { recursive: true }); });

  for (const def of PAGES) {
    test(`axe: ${def.name}`, async ({ page }, info) => {
      const url = await prepare(page, def);
      await page.goto(url);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const summary = {
        page: def.name, url, project: info.project.name,
        counts: results.violations.reduce<Record<string, number>>((a, v) => ((a[v.impact ?? 'unknown'] = (a[v.impact ?? 'unknown'] ?? 0) + 1), a), {}),
        violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) })),
      };
      fs.writeFileSync(path.join(outDir, `${def.name}-${info.project.name}.json`), JSON.stringify(summary, null, 2));
      const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    });
  }
});
