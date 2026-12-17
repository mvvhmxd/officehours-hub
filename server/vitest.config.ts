import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

// Both files: `.env` for a hand-written setup, `.env.local` for what `neon env pull` writes.
config({ path: '../.env' });
config({ path: '../.env.local' });
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is required to run tests');

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    globalSetup: ['tests/globalSetup.ts'],
    env: { DATABASE_URL: url, NODE_ENV: 'test', MAIL_TRANSPORT: 'silent' },
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
