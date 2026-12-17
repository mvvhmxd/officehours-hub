import { expect, test } from '@playwright/test';
import { reseed } from './seed';
import { uiLogin } from './helpers';

test.describe('J1 find office hours', () => {
  test.beforeAll(() => reseed());

  test('s.ali logs in, filters, searches, resets and opens a slot', async ({ page }) => {
    await uiLogin(page, 's.ali');
    await expect(page).toHaveURL(/\/find$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Find office hours' })).toBeVisible();

    const cards = page.locator('a.slot-card');
    await expect(cards.first()).toBeVisible();
    const all = await cards.count();
    expect(all).toBeGreaterThanOrEqual(4);
    await expect(cards.first()).toContainText('CSE362c Web Design Concepts');
    await expect(page.getByText('LANG101')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'slots found' })).toHaveText(`${all} slots found`);

    // mode filter
    const online = page.getByRole('button', { name: /^(✓ )?Online$/ });
    await online.click();
    await expect(online).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/[?&]mode=online/);
    await expect(async () => {
      const n = await cards.count();
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(all);
    }).toPass();
    for (const t of await cards.allInnerTexts()) expect(t).toContain('Online');
    await online.click();
    await expect(page).not.toHaveURL(/mode=/);

    // course filter
    await page.getByLabel('Course', { exact: true }).selectOption('CSE362c');
    await expect(page).toHaveURL(/[?&]course=CSE362c/);
    await expect(cards.first()).toBeVisible();
    for (const t of await cards.allInnerTexts()) expect(t).toContain('CSE362c');

    // search
    await page.getByLabel('Search staff or course').fill('Hana');
    await expect(page).toHaveURL(/[?&]q=Hana/);
    await expect(async () => {
      const texts = await cards.allInnerTexts();
      expect(texts.length).toBeGreaterThan(0);
      for (const t of texts) expect(t).toContain('Hana Mostafa');
    }).toPass();

    // empty state + reset
    await page.getByLabel('Search staff or course').fill('zzzznomatch');
    await expect(page.getByRole('heading', { name: 'No office hours match your filters' })).toBeVisible();
    await expect(cards).toHaveCount(0);
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(page).toHaveURL(/\/find$/);
    await expect(cards).toHaveCount(all);

    // card opens detail
    await cards.first().click();
    await expect(page).toHaveURL(/\/slots\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'CSE362c office hour' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Request a time' })).toBeVisible();
  });

  test('filters are restored from the URL', async ({ page }) => {
    await uiLogin(page, 's.ali');
    await page.goto('/find?mode=online&course=CSE362c');
    await expect(page.getByRole('button', { name: /^(✓ )?Online$/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Course', { exact: true })).toHaveValue('CSE362c');
  });

  test('s.layla sees LANG101 only', async ({ page }) => {
    await uiLogin(page, 's.layla');
    await expect(page.locator('a.slot-card').first()).toBeVisible();
    await expect(page.getByText('CSE362c')).toHaveCount(0);
  });
});
