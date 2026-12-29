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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/sua obra\s*no bolso\./i);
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
  await expect(page.getByText('/mês ou R$ 799/ano')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Construtora' })).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Testar o Pro' }).click();
  await expect(page).toHaveURL(/\/cadastro$/);
});

test('390 px phone: sections in the order of the board', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const headings = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
  expect(headings).toEqual([
    'Três telas, a obra inteira.',
    'Feita para o canteiro',
    'Planos',
    'Perguntas',
    'Comece sua primeira obra hoje.',
  ]);
});

test('390 px phone: four screens with alt text, only the first loads eagerly, all load', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const images = page.getByRole('img');
  await expect(images).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    expect(((await images.nth(i).getAttribute('alt')) ?? '').length).toBeGreaterThan(10);
  }
  expect(await images.first().getAttribute('loading')).not.toBe('lazy');
  for (let i = 0; i < 4; i++) {
    await images.nth(i).scrollIntoViewIfNeeded();
    await expect
      .poll(() => images.nth(i).evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  }
});

test('390 px phone: only the screens row scrolls sideways, and a keyboard can reach it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const row = page.getByRole('region', { name: 'Telas do app' });
  await expect(row).toHaveAttribute('tabindex', '0');
  const sizes = await row.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // The next card peeks at the edge, so people see they can swipe.
  const second = await row.getByRole('listitem').nth(1).boundingBox();
  expect(second!.x).toBeLessThan(390);
  await row.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test('390 px phone: links are at least 48 px tall and buttons at least 56 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const tall = async (selector: string, min: number) => {
    const items = page.locator(selector);
    const count = await items.count();
    for (let i = 0; i < count; i++) {
      const box = await items.nth(i).boundingBox();
      expect(box!.height, `${selector} #${i}`).toBeGreaterThanOrEqual(min - 0.5);
    }
  };
  await tall('.landing__bar a, .landing__footer a', 48);
  await tall('.landing .botao', 56);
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
