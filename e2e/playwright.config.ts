import { defineConfig, devices } from '@playwright/test';
import { API_PORT, DATABASE_URL, WEB_PORT } from './env';

const viewport = { desktop: { width: 1280, height: 800 }, mobile: { width: 375, height: 812 } };
// Mobile projects use the same engine at 375x812 (Firefox does not support isMobile emulation).
const mk = (name: string, device: object, size: { width: number; height: number }) => ({ name, use: { ...device, viewport: size } });

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  globalSetup: './global-setup.ts',
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  outputDir: '../evidence/quality/test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: '../evidence/quality/playwright-report', open: 'never' }],
    ['json', { outputFile: '../evidence/quality/playwright-results.json' }],
  ],
  use: { baseURL: `http://localhost:${WEB_PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'en-US', timezoneId: 'UTC' },
  projects: [
    mk('chromium-desktop', devices['Desktop Chrome'], viewport.desktop),
    mk('chromium-mobile', devices['Desktop Chrome'], viewport.mobile),
    mk('firefox-desktop', devices['Desktop Firefox'], viewport.desktop),
    mk('firefox-mobile', devices['Desktop Firefox'], viewport.mobile),
    mk('webkit-desktop', devices['Desktop Safari'], viewport.desktop),
    mk('webkit-mobile', devices['Desktop Safari'], viewport.mobile),
  ],
  webServer: [
    {
      command: 'npm run dev -w server',
      cwd: '..',
      url: `http://localhost:${API_PORT}/api/health`,
      env: { DATABASE_URL, PORT: API_PORT },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev -w client',
      cwd: '..',
      url: `http://localhost:${WEB_PORT}`,
      env: { API_PORT, WEB_PORT },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
