// Issue 130: com as abas guardadas por 30 segundos no navegador
// (staleTimes.dynamic), sair e entrar com outra empresa no mesmo celular não
// pode mostrar nada da empresa anterior, nem pelo voltar do navegador. E o que
// a própria pessoa lança aparece na hora. Também confere a issue 128: a barra
// de baixo é o mesmo elemento em todas as abas.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { MARCA, SENHA_DE_TESTE, type ContaDeTeste } from './accounts';

type Conta = ContaDeTeste & { email: string; obraId: string };

function contas(): Record<ContaDeTeste['chave'], Conta> {
  const lidas = JSON.parse(readFileSync(path.join(__dirname, '.contas.json'), 'utf8')) as Conta[];
  return Object.fromEntries(lidas.map((c) => [c.chave, c])) as Record<ContaDeTeste['chave'], Conta>;
}

async function entrar(page: Page, conta: Conta): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(conta.email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA_DE_TESTE);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${conta.obraId}$`));
  await expect(page.getByRole('heading', { level: 1, name: conta.obra })).toBeVisible();
}

const barra = (page: Page) => page.getByRole('navigation', { name: 'Telas da obra' });

async function aba(page: Page, nome: 'Início' | 'Financeiro' | 'Diário' | 'Avanço'): Promise<void> {
  await barra(page).getByRole('link', { name: nome, exact: true }).click();
  await expect(barra(page).getByRole('link', { name: nome, exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
}

async function semNadaDe(page: Page, marca: string): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('body')).not.toContainText(marca);
}

test('a barra é o mesmo elemento em todas as abas (issue 128)', async ({ page }) => {
  const { alfa } = contas();
  await entrar(page, alfa);
  await barra(page).evaluate((nav) => {
    nav.setAttribute('data-e2e', 'a-mesma');
  });
  for (const nome of ['Financeiro', 'Diário', 'Avanço', 'Início', 'Financeiro'] as const) {
    await aba(page, nome);
    await expect(page.locator('nav[data-e2e="a-mesma"]')).toHaveCount(1);
  }
});

test('o que a pessoa lança aparece na hora no Financeiro (issue 130)', async ({ page }) => {
  const { alfa } = contas();
  await entrar(page, alfa);
  await aba(page, 'Financeiro');
  await expect(page.getByText(alfa.despesa)).toBeVisible();
  await aba(page, 'Início');

  const nova = `Brita ${MARCA.alfa} ${Date.now()}`;
  await barra(page).getByRole('link', { name: 'Lançar despesa ou receita' }).click();
  const folha = page.getByRole('dialog');
  await folha.getByRole('link', { name: 'Material', exact: true }).click();
  for (const tecla of ['4', '5', '6']) {
    await folha.getByRole('button', { name: tecla, exact: true }).click();
  }
  await folha.getByLabel('Descrição (opcional)').fill(nova);
  await folha.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${alfa.obraId}/financeiro`));
  await expect(page.getByText(nova).first()).toBeVisible();

  // A volta ao Financeiro pela barra, dentro dos 30 segundos, não mostra a
  // lista guardada antes do lançamento.
  await aba(page, 'Início');
  await aba(page, 'Financeiro');
  await expect(page.getByText(nova).first()).toBeVisible();
});

test('sair e entrar com outra empresa não mostra nada da anterior, nem pelo voltar (issue 130)', async ({
  page,
}) => {
  const { alfa, beta } = contas();
  await entrar(page, alfa);
  await aba(page, 'Financeiro');
  await expect(page.getByText(alfa.despesa)).toBeVisible();
  await aba(page, 'Diário');
  await expect(page.getByText(alfa.diario)).toBeVisible();
  await aba(page, 'Início');
  await page.getByRole('link', { name: 'Ficha da obra' }).click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await entrar(page, beta);
  await semNadaDe(page, MARCA.alfa);
  await aba(page, 'Financeiro');
  await expect(page.getByText(beta.despesa)).toBeVisible();
  await semNadaDe(page, MARCA.alfa);
  await aba(page, 'Diário');
  await semNadaDe(page, MARCA.alfa);

  // O voltar do navegador passa pelas telas que a Alfa abriu. Nenhuma pode
  // voltar da memória com os dados dela.
  for (let i = 0; i < 12; i++) {
    const antes = page.url();
    await page.goBack();
    if (page.url() === antes || page.url() === 'about:blank') break;
    await semNadaDe(page, MARCA.alfa);
  }
});
