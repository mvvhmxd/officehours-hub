import { expect, type Page } from '@playwright/test';
import { PASSWORD } from './env';

export const email = (key: string) => `${key}@demo.msa.test`;

/** Real UI login; waits for the post-login redirect. */
export async function uiLogin(page: Page, key: string) {
  await page.goto('/login');
  await page.getByLabel('University email').fill(email(key));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/(find|staff\/slots)/);
}

/** Login through the API (cookie lands in the browser context); returns the CSRF token. */
export async function apiLogin(page: Page, key: string): Promise<string> {
  const res = await page.request.post('/api/auth/login', { data: { email: email(key), password: PASSWORD } });
  expect(res.status()).toBe(200);
  return (await res.json()).csrfToken as string;
}

export async function apiSlots(page: Page) {
  const res = await page.request.get('/api/slots');
  expect(res.status()).toBe(200);
  return (await res.json()).items as Array<{ id: string; startsAt: string; endsAt: string; mode: string; course: { code: string }; owner: { name: string } }>;
}

export const safe = (s: string) => s.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');
