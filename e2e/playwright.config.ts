import { defineConfig } from '@playwright/test';

// Placeholder config; specs live in e2e/*.spec.ts (added by the e2e builder).
export default defineConfig({
  testDir: '.',
  use: { baseURL: 'http://localhost:5173' },
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
