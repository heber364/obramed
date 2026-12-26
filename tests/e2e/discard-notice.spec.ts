// Bug 222: the discard notice of the Post sheet is a compact card sized to its content,
// not stretched to the screen. This runs in the project browser (Chromium, Pixel 7);
// the iPhone (WebKit) case is covered by the unit test of the source and, on release, by QA.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { TEST_PASSWORD, type TestAccount } from './accounts';

type Account = TestAccount & { email: string; projectId: string };

test('the discard notice is a compact card above the sheet (bug 222)', async ({ page }) => {
  const readOnes = JSON.parse(readFileSync(path.join(__dirname, '.contas.json'), 'utf8')) as Account[];
  const alpha = readOnes.find((c) => c.key === 'alpha')!;
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(alpha.email);
  await page.getByLabel('Senha', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/obras/${alpha.projectId}$`));

  await page
    .getByRole('navigation', { name: 'Telas da obra' })
    .getByRole('link', { name: 'Lançar despesa ou receita' })
    .click();
  const sheet = page.getByRole('dialog').first();
  await sheet.getByRole('link', { name: 'Material', exact: true }).click();
  await sheet.getByRole('button', { name: '2', exact: true }).click();
  await sheet.getByRole('button', { name: 'Fechar' }).click();

  const notice = page.getByRole('alertdialog');
  await expect(notice.getByRole('heading', { name: 'Descartar este lançamento?' })).toBeVisible();
  const box = (await notice.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.height).toBeLessThan(viewport.height * 0.5);
  expect(box.y).toBeGreaterThan(0);
  const buttons = notice.getByRole('button');
  for (const i of [0, 1]) {
    const b = (await buttons.nth(i).boundingBox())!;
    expect(b.height).toBeLessThan(viewport.height * 0.15);
  }
});
