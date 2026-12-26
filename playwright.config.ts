import { defineConfig, devices } from '@playwright/test';

// Teste de ponta a ponta no navegador (issue 130): troca de conta no mesmo
// celular e a barra parada ao trocar de aba. Roda contra `next start` (o build
// de produção), com o banco de teste preparado por tests/e2e/prepare-accounts.ts.
// Na CI é o job "Ponta a ponta" do ci.yml.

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
