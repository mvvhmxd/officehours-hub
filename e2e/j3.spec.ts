import { expect, test } from '@playwright/test';
import { reseed } from './seed';
import { apiLogin, apiSlots, uiLogin } from './helpers';

test.describe.serial('J3 mark attendance', () => {
  test.beforeAll(() => reseed());

  test('ta.hana marks one Attended and one No-show; persists after reload', async ({ page }) => {
    await uiLogin(page, 'ta.hana');
    await expect(page).toHaveURL(/\/staff\/slots$/);
    const past = (await apiSlots(page)).filter((s) => new Date(s.endsAt).getTime() < Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    await page.locator(`a[href="/staff/slots/${past.id}/bookings"]`).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bookings and attendance' })).toBeVisible();
    await expect(page.getByRole('table', { name: /Bookings/ })).toContainText('0 of 2 marked');

    await page.getByRole('button', { name: 'Mark Mona Ezzat attended' }).click();
    await expect(page.getByRole('row', { name: /Mona Ezzat/ }).getByText('Attended', { exact: true })).toBeVisible();
    await page.getByLabel('Note for Omar Khaled (optional)').fill('Did not show');
    await page.getByRole('button', { name: 'Mark Omar Khaled no-show' }).click();
    await expect(page.getByRole('row', { name: /Omar Khaled/ }).getByText('No-show', { exact: true })).toBeVisible();
    await expect(page.getByRole('table', { name: /Bookings/ })).toContainText('2 of 2 marked');

    await page.reload();
    await expect(page.getByRole('row', { name: /Mona Ezzat/ }).getByText('Attended', { exact: true })).toBeVisible();
    await expect(page.getByRole('row', { name: /Omar Khaled/ }).getByText('No-show', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mark .* attended/ })).toHaveCount(0);
  });

  test('ta.karim (other TA) gets 403 on the same bookings page and action', async ({ page }) => {
    const csrf = await apiLogin(page, 'ta.karim');
    const past = (await apiSlots(page)).filter((s) => new Date(s.endsAt).getTime() < Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    await page.goto(`/staff/slots/${past.id}/bookings`);
    await expect(page.getByRole('alert').filter({ hasText: 'Only the owner of a slot can see its bookings' })).toBeVisible();

    const list = await page.request.get(`/api/slots/${past.id}/bookings`);
    expect(list.status()).toBe(403);
    // find a booking id via the owner's session
    const ctx = page.context();
    const hana = await ctx.browser()!.newContext({ baseURL: 'http://localhost:5174' });
    const hp = await hana.newPage();
    await apiLogin(hp, 'ta.hana');
    const bookings = (await (await hp.request.get(`/api/slots/${past.id}/bookings`)).json()).bookings as Array<{ id: string }>;
    await hana.close();
    const res = await page.request.patch(`/api/bookings/${bookings[0].id}/status`, { headers: { 'x-csrf-token': csrf }, data: { status: 'attended' } });
    expect(res.status()).toBe(403);
  });
});
