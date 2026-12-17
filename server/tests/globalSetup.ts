import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

// Applies migrations to the test DB once per run (data is re-seeded per test file).
export default function setup() {
  config({ path: '../.env' });
  config({ path: '../.env.local' });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is required to run tests');
  execSync('npx prisma migrate deploy', {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    // Both, and both the test database. `migrate` reads `directUrl`, so overriding only
    // DATABASE_URL would migrate whatever DATABASE_URL_UNPOOLED points at — on a machine
    // with a pulled .env.local, that is the deployed database, not the test one.
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: 'pipe',
  });
}
