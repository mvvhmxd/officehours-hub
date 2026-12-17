import { expect, test, type Page } from '@playwright/test';
import { reseed } from './seed';
import { PASSWORD } from './env';
import { email } from './helpers';

const REASON = 'I need feedback on my essay outline before Friday.';

// WebKit on macOS only tabs to links/buttons with the Option modifier.
const TAB = (page: Page) => (page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
const SHIFT_TAB = (page: Page) => (TAB(page) === 'Alt+Tab' ? 'Alt+Shift+Tab' : 'Shift+Tab');

async function focusRing(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const cs = getComputedStyle(el);
    return { matches: el.matches(':focus-visible'), width: parseFloat(cs.outlineWidth), style: cs.outlineStyle, shadow: cs.boxShadow };
  });
}
async function expectRing(page: Page) {
  const r = await focusRing(page);
  expect(r.matches).toBe(true);
  expect(r.style).not.toBe('none');
  expect(r.width).toBeGreaterThan(0);
}
async function tabTo(page: Page, matcher: (a: { tag: string; id: string; text: string }) => boolean, max = 40, back = false) {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? SHIFT_TAB(page) : TAB(page));
    const a = await page.evaluate(() => { const e = document.activeElement as HTMLElement; return { tag: e.tagName, id: e.id, text: (e.getAttribute('aria-label') ?? e.innerText ?? '').trim() }; });
    seen.push(`${a.tag}#${a.id}:${a.text.slice(0, 30)}`);
    if (matcher(a)) return;
  }
  throw new Error('target not reached by keyboard; focus order: ' + seen.join(' > '));
}

test.describe.serial('keyboard only', () => {
  test.beforeAll(() => reseed());

  test('login, J1 filter, open slot, J2 submit; skip link focuses main', async ({ page, browserName }) => {
    // Safari/WebKit skips buttons and links in Tab order unless the OS option is enabled; use Alt+Tab semantic there.
    test.skip(browserName === 'webkit' && false, '');
    await page.goto('/login');
    await page.keyboard.press(TAB(page));
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
    await expectRing(page);
    await page.keyboard.press(TAB(page));
    await expect(page.getByLabel('University email')).toBeFocused();
    await expectRing(page);
    await page.keyboard.type(email('s.layla'));
    await page.keyboard.press(TAB(page));
    await expect(page.getByLabel('Password')).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press(TAB(page));
    const signIn = page.getByRole('button', { name: 'Sign in' });
    await expect(signIn).toBeFocused();
    await expectRing(page);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/find$/);
    await expect(page.locator('a.slot-card').first()).toBeVisible();

    // skip link on the app shell moves focus to main
    await page.goto('/find');
    await expect(page.locator('a.slot-card').first()).toBeVisible();
    await tabTo(page, (a) => /skip to main content/i.test(a.text), 15, true);
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();

    // J1 filter with keyboard: search field, then mode chip with Space
    await tabTo(page, (a) => a.id === 'f-q');
    await expectRing(page);
    await page.keyboard.type('Lina');
    await expect(page).toHaveURL(/q=Lina/);
    await expect(page.locator('a.slot-card')).toHaveCount(1);
    await tabTo(page, (a) => /in person$/i.test(a.text));
    await expectRing(page);
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: /In person$/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/mode=in_person/);

    // open the slot (card is a link) with Enter
    await tabTo(page, (a) => a.tag === 'A' && a.text.includes('LANG101'));
    await expectRing(page);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/slots\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'LANG101 office hour' })).toBeFocused();

    // J2 form by keyboard
    await tabTo(page, (a) => a.id === 'priority-red');
    await expectRing(page);
    await page.keyboard.press('Space');
    await expect(page.locator('#priority-red')).toBeChecked();
    await tabTo(page, (a) => a.id === 'reason');
    await expectRing(page);
    await page.keyboard.type(REASON);
    await expect(page.locator('#reason-count')).toContainText('words');
    await tabTo(page, (a) => a.id === 'group-toggle');
    await tabTo(page, (a) => /send request/i.test(a.text));
    await expectRing(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Request sent' })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Request sent' }).getByText('Pending')).toBeVisible();
  });
});
