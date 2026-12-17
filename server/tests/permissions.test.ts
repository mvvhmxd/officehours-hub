import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { assertSlotOwner, assertSlotVisible, isAssignedToCourse, visibleSlotWhere } from '../src/permissions.js';
import { email, resetDb } from './helpers.js';

const u = (key: string) => prisma.user.findUniqueOrThrow({ where: { email: email(key) } });
const visibleIds = async (key: string) => {
  const user = await u(key);
  const slots = await prisma.slot.findMany({ where: visibleSlotWhere(user), include: { course: true, owner: true } });
  return slots;
};

beforeAll(async () => { await resetDb(); });
afterAll(async () => { await prisma.$disconnect(); });

describe('visibleSlotWhere', () => {
  it('student sees CSE362c-A open slots but not LANG101', async () => {
    const slots = await visibleIds('s.ali');
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.course.code === 'CSE362c' && s.status === 'OPEN')).toBe(true);
  });

  it('LANG101 student sees only LANG101 slots', async () => {
    const slots = await visibleIds('s.layla');
    expect(slots.map((s) => s.course.code)).toEqual(['LANG101']);
  });

  it('professor sees own slots and TA slots of own course, not LANG101', async () => {
    const slots = await visibleIds('prof.nadia');
    const owners = new Set(slots.map((s) => s.owner.email));
    expect(owners.has(email('prof.nadia'))).toBe(true);
    expect(owners.has(email('ta.hana'))).toBe(true);
    expect(slots.some((s) => s.course.code === 'LANG101')).toBe(false);
  });

  it('ta.karim (assigned, owns nothing) sees ta.hana slots; ta.lina does not', async () => {
    const karim = await visibleIds('ta.karim');
    expect(karim.some((s) => s.owner.email === email('ta.hana'))).toBe(true);
    const lina = await visibleIds('ta.lina');
    expect(lina.length).toBeGreaterThan(0);
    expect(lina.every((s) => s.course.code === 'LANG101')).toBe(true);
  });
});

describe('assertSlotVisible / assertSlotOwner / isAssignedToCourse', () => {
  it('404 for a student requesting an out-of-scope slot', async () => {
    const lang = await prisma.slot.findFirstOrThrow({ where: { course: { code: 'LANG101' } } });
    await expect(assertSlotVisible(await u('s.ali'), lang.id)).rejects.toMatchObject({ status: 404 });
  });

  it('404 for ta.lina on a CSE362c slot; ok for ta.karim', async () => {
    const slot = await prisma.slot.findFirstOrThrow({ where: { owner: { email: email('ta.hana') }, status: 'OPEN' } });
    await expect(assertSlotVisible(await u('ta.lina'), slot.id)).rejects.toMatchObject({ status: 404 });
    await expect(assertSlotVisible(await u('ta.karim'), slot.id)).resolves.toMatchObject({ id: slot.id });
  });

  it('403 when visible but not owned; passes for owner', async () => {
    const slot = await prisma.slot.findFirstOrThrow({ where: { owner: { email: email('ta.hana') } } });
    const karimUser = await u('ta.karim');
    expect(() => assertSlotOwner(karimUser, slot)).toThrowError(expect.objectContaining({ status: 403 }));
    expect(() => assertSlotOwner({ id: slot.ownerId, role: 'TA' }, slot)).not.toThrow();
  });

  it('isAssignedToCourse', async () => {
    const c = await prisma.course.findUniqueOrThrow({ where: { code: 'CSE362c' } });
    expect(await isAssignedToCourse(await u('ta.hana'), c.id)).toBe(true);
    expect(await isAssignedToCourse(await u('ta.lina'), c.id)).toBe(false);
  });
});
