// Issue 130: with tabs kept for 30 seconds in the browser
// (staleTimes.dynamic), signing out and in with another company on the same phone
// must not show anything from the previous company, not even through the browser back
// button. And what the person themself enters shows up right away. It also checks issue 128:
// the bottom bar is the same element in every tab.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { BRAND, TEST_PASSWORD, type TestAccount } from './accounts';

type Account = TestAccount & { email: string; projectId: string };

function accounts(): Record<TestAccount['key'], Account> {
  const readOnes = JSON.parse(readFileSync(path.join(__dirname, '.contas.json'), 'utf8')) as Account[];
  return Object.fromEntries(readOnes.map((c) => [c.key, c])) as Record<TestAccount['key'], Account>;
}

async function signInAction(page: Page, account: Account): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${account.projectId}$`));
  await expect(page.getByRole('heading', { level: 1, name: account.project })).toBeVisible();
}

const bar = (page: Page) => page.getByRole('navigation', { name: 'Telas da obra' });

async function tab(page: Page, name: 'Início' | 'Financeiro' | 'Diário' | 'Avanço'): Promise<void> {
  await bar(page).getByRole('link', { name: name, exact: true }).click();
  await expect(bar(page).getByRole('link', { name: name, exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
}

async function withoutAnyOf(page: Page, brand: string): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('body')).not.toContainText(brand);
}

test('the bar is the same element in every tab (issue 128)', async ({ page }) => {
  const { alpha } = accounts();
  await signInAction(page, alpha);
  await bar(page).evaluate((nav) => {
    nav.setAttribute('data-e2e', 'a-mesma');
  });
  for (const name of ['Financeiro', 'Diário', 'Avanço', 'Início', 'Financeiro'] as const) {
    await tab(page, name);
    await expect(page.locator('nav[data-e2e="a-mesma"]')).toHaveCount(1);
  }
});

test('what the person enters shows up right away in Finance (issue 130)', async ({ page }) => {
  const { alpha } = accounts();
  await signInAction(page, alpha);
  await tab(page, 'Financeiro');
  await expect(page.getByText(alpha.expense)).toBeVisible();
  await tab(page, 'Início');

  const newOne = `Brita ${BRAND.alpha} ${Date.now()}`;
  await bar(page).getByRole('link', { name: 'Lançar despesa ou receita' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('link', { name: 'Material', exact: true }).click();
  for (const key of ['4', '5', '6']) {
    await sheet.getByRole('button', { name: key, exact: true }).click();
  }
  await sheet.getByLabel('Descrição (opcional)').fill(newOne);
  await sheet.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${alpha.projectId}/financeiro`));
  await expect(page.getByText(newOne).first()).toBeVisible();

  // Going back to Finance through the bar, within the 30 seconds, does not show the
  // list kept before the entry.
  await tab(page, 'Início');
  await tab(page, 'Financeiro');
  await expect(page.getByText(newOne).first()).toBeVisible();
});

test('signing out and in with another company shows nothing of the previous one, not even through back (issue 130)', async ({
  page,
}) => {
  const { alpha, beta } = accounts();
  await signInAction(page, alpha);
  await tab(page, 'Financeiro');
  await expect(page.getByText(alpha.expense)).toBeVisible();
  await tab(page, 'Diário');
  await expect(page.getByText(alpha.diary)).toBeVisible();
  await tab(page, 'Início');
  await page.getByRole('link', { name: 'Ficha da obra' }).click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await signInAction(page, beta);
  await withoutAnyOf(page, BRAND.alpha);
  await tab(page, 'Financeiro');
  await expect(page.getByText(beta.expense)).toBeVisible();
  await withoutAnyOf(page, BRAND.alpha);
  await tab(page, 'Diário');
  await withoutAnyOf(page, BRAND.alpha);

  // The browser back button goes through the screens Alfa opened. None of them can
  // come back from memory with its data.
  for (let i = 0; i < 12; i++) {
    const before = page.url();
    await page.goBack();
    if (page.url() === before || page.url() === 'about:blank') break;
    await withoutAnyOf(page, BRAND.alpha);
  }
});
