import type { Page } from '@playwright/test';
import { apiLogin, apiSlots } from './helpers';

export type PageDef = { name: string; user: string; path: (page: Page) => Promise<string> };

const firstCourseSlot = async (page: Page) => (await apiSlots(page)).filter((s) => s.course.code === 'CSE362c' && new Date(s.startsAt).getTime() > Date.now())[0];
const pastSlot = async (page: Page) =>
  (await apiSlots(page)).filter((s) => new Date(s.endsAt).getTime() < Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];

export const PAGES: PageDef[] = [
  { name: 'login', user: '', path: async () => '/login' },
  { name: 'find', user: 's.ali', path: async () => '/find' },
  { name: 'slot-detail', user: 's.ali', path: async (p) => `/slots/${(await firstCourseSlot(p)).id}` },
  { name: 'my-requests', user: 's.ali', path: async () => '/my-requests' },
  { name: 'matchmaker', user: 's.ali', path: async () => '/matchmaker' },
  { name: 'staff-slots', user: 'ta.hana', path: async () => '/staff/slots' },
  { name: 'staff-bookings', user: 'ta.hana', path: async (p) => `/staff/slots/${(await pastSlot(p)).id}/bookings` },
];

/** Logs in (API) when the page needs a session, then returns the path to open. */
export async function prepare(page: Page, def: PageDef) {
  if (def.user) await apiLogin(page, def.user);
  return def.path(page);
}
