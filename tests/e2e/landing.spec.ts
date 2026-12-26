// Issue 78: the public landing page at "/". Signed out it shows the page; signed in
// it still goes to the projects. The page makes no third-party request (no tracker,
// no Google Fonts) and does not scroll sideways on a 390 px phone.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { TEST_PASSWORD, type TestAccount } from './accounts';

type Account = TestAccount & { email: string; projectId: string };

test('signed out: the landing shows one h1 and the links go to sign-up and sign-in', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sua obra na palma da mão');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();

  const start = page.getByRole('main').getByRole('link', { name: 'Começar grátis' }).first();
  await expect(start).toHaveAttribute('href', '/cadastro');
  await page.getByRole('banner').getByRole('link', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Começar grátis' }).first().click();
  await expect(page).toHaveURL(/\/cadastro$/);
});

test('signed out: only the free and Pro plans are shown, with the prices', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('R$ 79,90')).toBeVisible();
  await expect(page.getByText('ou R$ 799/ano')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Construtora' })).toHaveCount(0);
});

test('signed in: "/" still goes to the projects', async ({ page }) => {
  const accounts = JSON.parse(readFileSync(path.join(__dirname, '.contas.json'), 'utf8')) as Account[];
  const alpha = accounts.find((c) => c.key === 'alpha')!;
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(alpha.email);
  await page.getByLabel('Senha', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${alpha.projectId}$`));
  await page.goto('/');
  await expect(page).toHaveURL(/\/obras(\/|$)/);
});

test('every request of the landing is same-origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (new URL(url).origin !== origin) foreign.push(url);
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(foreign).toEqual([]);
});

test('390 px phone: no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});
