import { prisma } from '../db.js';
import type { Exec } from './deadlineDigest.js';

/** The API process already holds a Prisma client; the job's SQL runs through it. */
export const prismaExec: Exec = (sql, params) =>
  prisma.$queryRawUnsafe<Record<string, unknown>[]>(sql, ...params);
