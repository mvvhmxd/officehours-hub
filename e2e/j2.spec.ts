import { expect, test, type Page } from '@playwright/test';
import { reseed } from './seed';
import { apiLogin, apiSlots, uiLogin } from './helpers';

const REASON = 'I need feedback on my navigation structure before the deadline.';

async function openSlot(page: Page, course: string, mode?: 'online' | 'in_person') {
  const slots = (await apiSlots(page)).filter((s) => s.course.code === course && (!mode || s.mode === mode));
  expect(slots.length).toBeGreaterThan(0);
  await page.goto(`/slots/${slots[0].id}`);
  await expect(page.getByRole('heading', { name: 'Request a time' })).toBeVisible();
  return slots[0].id;
}

test.describe.serial('J2 request a slot', () => {
  test.beforeAll(() => reseed());

  test('s.layla: invalid 51-word reason shows the field error and the counter is over', async ({ page }) => {
    await apiLogin(page, 's.layla');
    await openSlot(page, 'LANG101');
    const long = Array.from({ length: 51 }, (_, i) => `word${i}`).join(' ');
    await page.getByLabel(/Reason, one sentence/).fill(long);
    await expect(page.locator('#reason-count')).toHaveText('51 / 50 words');
    await expect(page.locator('#reason-count')).toHaveClass(/is-over/);
    await page.getByLabel(/Very important/).check();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.locator('#reason-err')).toContainText('50 words');
    await expect(page.getByRole('alert').filter({ hasText: 'Fix 1 problem' })).toBeVisible();
    await expect(page.getByLabel(/Reason, one sentence/)).toBeFocused();
  });

  test('server rejects a 51-word reason with fields.reason (API)', async ({ page }) => {
    const csrf = await apiLogin(page, 's.layla');
    const slots = (await apiSlots(page)).filter((s) => s.course.code === 'LANG101');
    const long = Array.from({ length: 51 }, (_, i) => `word${i}`).join(' ');
    const res = await page.request.post('/api/requests', { headers: { 'x-csrf-token': csrf }, data: { slotId: slots[0].id, priority: 'red', reason: long } });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields.reason).toBeTruthy();
  });

  test('s.layla: valid request shows confirmation with pending status and score breakdown', async ({ page }) => {
    await apiLogin(page, 's.layla');
    await openSlot(page, 'LANG101');
    await page.getByLabel(/Very important/).check();
    await page.getByLabel(/Reason, one sentence/).fill(REASON);
    await page.getByRole('button', { name: 'Send request' }).click();
    const conf = page.getByRole('region', { name: 'Request sent' });
    await expect(conf).toBeVisible();
    await expect(conf.getByText('Pending')).toBeVisible();
    const table = conf.getByRole('table', { name: 'Score breakdown' });
    await expect(table.getByRole('row', { name: /Red/ }).first()).toBeVisible();
    await expect(table.getByRole('row', { name: /Total score/ })).toContainText('50');
    await expect(conf).toBeFocused();
  });

  test('My requests lists the new request, then withdraw works', async ({ page }) => {
    await apiLogin(page, 's.layla');
    await page.goto('/my-requests');
    const card = page.getByRole('article').filter({ hasText: 'LANG101' });
    await expect(card).toBeVisible();
    await expect(card.getByText('Pending')).toBeVisible();
    await expect(card).toContainText(REASON);
    await card.getByRole('button', { name: /^Withdraw request for LANG101/ }).click();
    const dlg = page.getByRole('dialog', { name: 'Withdraw this request?' });
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Withdraw request' }).click();
    await expect(page.getByText('Request withdrawn.')).toBeVisible();
    await expect(card.getByText('Withdrawn')).toBeVisible();
    await expect(card.getByRole('button', { name: /Withdraw request/ })).toHaveCount(0);
  });

  test('suspended s.youssef sees the SUSPENDED message', async ({ page }) => {
    await apiLogin(page, 's.youssef');
    await openSlot(page, 'CSE362c');
    await page.getByLabel(/Can be rescheduled/).check();
    await page.getByLabel(/Reason, one sentence/).fill(REASON);
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'account is suspended' })).toBeVisible();
  });

  test('s.mona group request is refused with NOT_REPRESENTATIVE', async ({ page }) => {
    await apiLogin(page, 's.mona');
    // slots in a different ISO week from the seeded scenario slot avoid the weekly-limit rule firing first
    const slots = (await apiSlots(page)).filter((s) => s.course.code === 'CSE362c');
    const id = slots[slots.length - 1].id;
    await page.goto(`/slots/${id}`);
    await page.getByLabel(/Can be rescheduled/).check();
    await page.getByLabel(/Reason, one sentence/).fill(REASON);
    await page.getByLabel('On behalf of my group').check();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Only your group representative' })).toBeVisible();
  });
});
