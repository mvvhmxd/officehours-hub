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
    // DATABASE_URL_UNPOOLED too: anything the tests run through Prisma's migrate engine
    // reads it, and it must never be the deployed database.
    env: { DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, NODE_ENV: 'test', MAIL_TRANSPORT: 'silent' },
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
