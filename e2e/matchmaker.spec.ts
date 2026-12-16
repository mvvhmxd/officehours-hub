import { expect, test } from '@playwright/test';
import { reseed } from './seed';
import { uiLogin } from './helpers';

test.describe('Project matchmaker', () => {
  test.beforeAll(() => reseed());

  test('s.ali saves a profile and sees Mona first', async ({ page }) => {
    await uiLogin(page, 's.ali');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Matchmaker' }).click();
    await expect(page).toHaveURL(/\/matchmaker$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Project matchmaker' })).toBeVisible();

    // seeded profile is loaded for the first course
    await expect(page.getByLabel('Backend')).toBeChecked();
    await page.getByLabel('Testing').check();
    await expect(page.locator('#mm-skills-count')).toHaveText('3 / 5 skills chosen');
    await page.getByLabel(/Note/).fill('I want to build a booking tool.');
    await expect(page.locator('#mm-note-count')).toHaveText('7 / 30 words');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();

    const cards = page.locator('.mm-list > li');
    await expect(cards.first()).toContainText('Mona Ezzat');
    await expect(cards.first()).toContainText('Frontend');
    await expect(page.getByText('Omar Khaled')).toHaveCount(0);
  });
});
