import { expect, test, type Page } from '@playwright/test';
import { reseed } from './seed';
import { apiLogin, apiSlots } from './helpers';

/**
 * SEC-07b: stored markup is rendered as inert text in a real browser.
 *
 * SEC-07 in server/tests/security.j1j2.test.ts shows that the API stores the payload and returns it as
 * JSON text. This spec shows what the browser does with it on every screen that prints the field:
 * the text appears literally, no element or handler is created from it, nothing executes, and no
 * dialog opens. The payload has no full stop, so the one-sentence rule accepts it and the server
 * stores it verbatim.
 */
const PAYLOAD = '<img src=x onerror="__xss=1;alert(1)"><script>__xss=2</script><svg onload="__xss=3"></svg>';

const OWNER_KEY: Record<string, string> = {
  'Hana Mostafa': 'ta.hana',
  'Karim Adel': 'ta.karim',
  'Lina Samir': 'ta.lina',
  'Prof. Nadia Fouad': 'prof.nadia',
};

/** Records every dialog the page opens and dismisses it so a payload cannot block the run. */
function watchDialogs(page: Page): string[] {
  const seen: string[] = [];
  page.on('dialog', (d) => {
    seen.push(d.message());
    void d.dismiss();
  });
  return seen;
}

/** The page was not changed by the payload: no handler attributes, no injected image, no payload script, no flag set. */
async function expectInert(page: Page, dialogs: string[]) {
  expect(dialogs, 'no alert() or other dialog opened').toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss), 'payload flag never set').toBeUndefined();
  await expect(page.locator('[onerror], [onload]'), 'no element carries an event-handler attribute').toHaveCount(0);
  await expect(page.locator('img[src="x"]'), 'no image was created from the payload').toHaveCount(0);
  expect(await page.evaluate(() => [...document.scripts].some((s) => (s.textContent ?? '').includes('__xss'))), 'no script element holds the payload').toBe(false);
}

test.describe.serial('SEC-07b stored markup is inert in the browser', () => {
  test.beforeAll(() => reseed());

  test('control: the same payload injected as HTML does execute here, so the checks above can fail', async ({ page }) => {
    const dialogs = watchDialogs(page);
    await page.setContent('<div id="t"></div>');
    await page.evaluate((p) => { document.getElementById('t')!.innerHTML = p; }, PAYLOAD);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeDefined();
    await expect.poll(() => dialogs.length).toBeGreaterThan(0);
    await expect(page.locator('img[onerror]')).toHaveCount(1);
  });

  test('student: payload is accepted, stored and shown as literal text on the confirmation and My requests', async ({ page }) => {
    const dialogs = watchDialogs(page);
    await apiLogin(page, 's.layla');
    const slot = (await apiSlots(page)).find((s) => s.course.code === 'LANG101')!;
    expect(slot).toBeTruthy();
    await page.goto(`/slots/${slot.id}`);
    await page.getByLabel(/Very important/).check();
    await page.getByLabel(/Reason, one sentence/).fill(PAYLOAD);
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('region', { name: 'Request sent' })).toBeVisible();
    await expectInert(page, dialogs);

    await page.goto('/my-requests');
    const card = page.getByRole('article').filter({ hasText: 'LANG101' });
    await expect(card).toContainText(PAYLOAD);
    await expectInert(page, dialogs);

    // Remember the slot for the staff test.
    test.info().annotations.push({ type: 'slot', description: `${slot.id}|${slot.owner.name}` });
  });

  test('owner: after allocation the bookings screen prints the payload as literal text', async ({ page }) => {
    const dialogs = watchDialogs(page);
    await apiLogin(page, 's.layla');
    const slot = (await apiSlots(page)).find((s) => s.course.code === 'LANG101')!;
    const ownerKey = OWNER_KEY[slot.owner.name];
    expect(ownerKey, `owner ${slot.owner.name} is mapped to a login`).toBeTruthy();

    const csrf = await apiLogin(page, ownerKey);
    const res = await page.request.post(`/api/slots/${slot.id}/allocate`, { headers: { 'x-csrf-token': csrf }, data: {} });
    expect(res.status()).toBe(200);

    await page.goto(`/staff/slots/${slot.id}/bookings`);
    await expect(page.getByRole('heading', { level: 1, name: 'Bookings and attendance' })).toBeVisible();
    const cell = page.locator('td[data-label="Reason"]').filter({ hasText: '<img src=x' });
    await expect(cell).toHaveCount(1);
    await expect(cell).toHaveText(PAYLOAD);
    await expectInert(page, dialogs);
  });
});
