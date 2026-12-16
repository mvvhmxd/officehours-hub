import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATABASE_URL } from './env';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Wipes and re-seeds the dedicated e2e database (synthetic demo data, times relative to now). */
export function reseed() {
  execFileSync(path.join(root, 'node_modules/.bin/tsx'), ['prisma/seed.ts'], {
    cwd: path.join(root, 'server'),
    env: { ...process.env, DATABASE_URL },
    stdio: 'pipe',
  });
}
