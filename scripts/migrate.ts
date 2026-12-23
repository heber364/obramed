/**
 * Aplica as migrações de db/migrations em ordem, uma vez cada.
 *
 * Regras:
 * - Roda com MIGRATION_DATABASE_URL (dono das tabelas), nunca com o login da app.
 * - Cada arquivo roda numa transação: se falhar, nada dele fica pela metade.
 * - Migração aplicada nunca é editada. Para mudar algo, crie um arquivo novo.
 * - Um advisory lock impede duas execuções ao mesmo tempo (dois deploys juntos).
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client, escapeIdentifier } from 'pg';
import { conferirBancoPermitido } from './forbidden-database';

const PASTA = path.resolve(import.meta.dirname, '..', 'db', 'migrations');
const TRAVA = 4_242_001;

export async function aplicarMigracoes(url: string, loginDaApp?: string): Promise<void> {
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  try {
    await cliente.query('select pg_advisory_lock($1)', [TRAVA]);
    await cliente.query(`create table if not exists _migracoes (
      nome text primary key,
      aplicada_em timestamptz not null default now()
    )`);
    await cliente.query('revoke all on _migracoes from public');

    const aplicadas = new Set(
      (await cliente.query<{ nome: string }>('select nome from _migracoes')).rows.map((r) => r.nome),
    );
    const arquivos = (await readdir(PASTA)).filter((a) => a.endsWith('.sql')).sort();

    for (const arquivo of arquivos) {
      if (aplicadas.has(arquivo)) continue;
      const sql = await readFile(path.join(PASTA, arquivo), 'utf8');
      console.log(`aplicando ${arquivo}`);
      await cliente.query('begin');
      try {
        await cliente.query(sql);
        await cliente.query('insert into _migracoes (nome) values ($1)', [arquivo]);
        await cliente.query('commit');
      } catch (erro) {
        await cliente.query('rollback');
        throw erro;
      }
    }

    // Dá ao login da aplicação o papel obramed_app (idempotente).
    if (loginDaApp) {
      await cliente.query(`grant obramed_app to ${escapeIdentifier(loginDaApp)}`);
      console.log(`papel obramed_app concedido a ${loginDaApp}`);
    }
    console.log('migrações em dia');
  } finally {
    await cliente.query('select pg_advisory_unlock($1)', [TRAVA]).catch(() => {});
    await cliente.end();
  }
}

// Executado como script (npm run db:migrar), e não importado pelos testes.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) {
    console.error('Defina MIGRATION_DATABASE_URL');
    process.exit(1);
  }
  // Só o ambiente de teste define ENDPOINT_PROIBIDO (o endpoint de produção).
  conferirBancoPermitido(url, process.env.ENDPOINT_PROIBIDO);
  aplicarMigracoes(url, process.env.DB_APP_LOGIN).catch((erro) => {
    console.error(erro);
    process.exit(1);
  });
}
