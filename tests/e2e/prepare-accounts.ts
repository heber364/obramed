// Prepara o banco do teste de ponta a ponta (issue 130): duas empresas de
// teste, cada uma com uma conta, uma obra, uma despesa e um dia no diário.
// Só dados de mentira, num banco cujo nome tem "teste". Roda com:
//   npx tsx tests/e2e/prepare-accounts.ts
// e grava os e-mails e as obras em tests/e2e/.contas.json para o teste ler.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { hashPassword } from '@/auth/password';
import { criarBanco } from '@/infra/postgres/client';
import { criarDadosPostgres } from '@/infra/postgres/data-postgres';
import { todayInSaoPaulo } from '@/lib/dates';
import { CONTAS, SENHA_DE_TESTE, type ContaDeTeste } from './accounts';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url || !/teste/.test(new URL(url).pathname)) {
    throw new Error('DATABASE_URL precisa apontar para um banco de teste (nome com "teste").');
  }
  const db = criarBanco(url);
  const dados = criarDadosPostgres(db);
  const senhaHash = await hashPassword(SENHA_DE_TESTE);
  const hoje = todayInSaoPaulo();
  // Um sufixo por rodada: o mesmo banco pode receber o teste mais de uma vez.
  const rodada = randomUUID().slice(0, 8);

  const preparadas: (ContaDeTeste & { email: string; obraId: string })[] = [];
  for (const conta of CONTAS) {
    const ctx = { companyId: randomUUID(), userId: randomUUID() };
    const email = `${conta.chave}-${rodada}@teste.invalid`;
    const criada = await dados.createAccount({
      ...ctx,
      email,
      name: `Pessoa ${conta.chave}`,
      passwordHash: senhaHash,
      companyName: conta.empresa,
    });
    if (criada !== 'criada') throw new Error(`conta ${conta.chave} não foi criada: ${criada}`);
    const obraId = await dados.forCompany(ctx, async (repos) => {
      const obra = await repos.projects.create({ name: conta.obra });
      await repos.entries.create({
        projectId: obra.id,
        type: 'despesa',
        category: 'material',
        amountCents: 12_345,
        date: hoje,
        description: conta.despesa,
      });
      await repos.diary.create({
        projectId: obra.id,
        date: hoje,
        weather: 'sol',
        crewSize: 3,
        services: conta.diario,
      });
      return obra.id;
    });
    preparadas.push({ ...conta, email, obraId });
  }

  writeFileSync(path.join(__dirname, '.contas.json'), JSON.stringify(preparadas, null, 2));
  await db.destroy();
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
