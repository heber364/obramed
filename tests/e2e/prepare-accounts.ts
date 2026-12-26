// Prepares the end-to-end test database (issue 130): two test companies,
// each with an account, a project, an expense and a diary day.
// Fake data only, in a database whose name has "teste". Run with:
//   npx tsx tests/e2e/prepare-accounts.ts
// and writes the emails and projects to tests/e2e/.contas.json for the test to read.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { hashPassword } from '@/auth/password';
import { createDb } from '@/infra/postgres/client';
import { createPostgresData } from '@/infra/postgres/data-postgres';
import { todayInSaoPaulo } from '@/lib/dates';
import { ACCOUNTS, TEST_PASSWORD, type TestAccount } from './accounts';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url || !/teste/.test(new URL(url).pathname)) {
    throw new Error('DATABASE_URL precisa apontar para um banco de teste (nome com "teste").');
  }
  const db = createDb(url);
  const payload = createPostgresData(db);
  const passwordHash = await hashPassword(TEST_PASSWORD);
  const todayValue = todayInSaoPaulo();
  // One suffix per run: the same database may receive the test more than once.
  const round = randomUUID().slice(0, 8);

  const prepared: (TestAccount & { email: string; projectId: string })[] = [];
  for (const account of ACCOUNTS) {
    const ctx = { companyId: randomUUID(), userId: randomUUID() };
    const email = `${account.key}-${round}@teste.invalid`;
    const created = await payload.createAccount({
      ...ctx,
      email,
      name: `Pessoa ${account.key}`,
      passwordHash: passwordHash,
      companyName: account.company,
    });
    if (created !== 'criada') throw new Error(`conta ${account.key} não foi criada: ${created}`);
    const projectId = await payload.forCompany(ctx, async (repos) => {
      const project = await repos.projects.create({ name: account.project });
      await repos.entries.create({
        projectId: project.id,
        type: 'despesa',
        category: 'material',
        amountCents: 12_345,
        date: todayValue,
        description: account.expense,
      });
      await repos.diary.create({
        projectId: project.id,
        date: todayValue,
        weather: 'sol',
        crewSize: 3,
        services: account.diary,
      });
      return project.id;
    });
    prepared.push({ ...account, email, projectId: projectId });
  }

  writeFileSync(path.join(__dirname, '.contas.json'), JSON.stringify(prepared, null, 2));
  await db.destroy();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
