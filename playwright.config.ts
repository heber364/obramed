import { defineConfig, devices } from '@playwright/test';

// End-to-end test in the browser (issue 130): account switch on the same
// phone and the bar staying put when switching tabs. Runs against `next start`
// (the production build), with the test database prepared by tests/e2e/prepare-accounts.ts.
// In CI it is the "End-to-end in the browser" job of ci.yml.

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:3000/entrar',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
