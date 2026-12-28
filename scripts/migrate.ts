/**
 * Applies the migrations in db/migrations in order, once each.
 *
 * Rules:
 * - Runs with MIGRATION_DATABASE_URL (table owner), never with the app login.
 * - Each file runs in a transaction: if it fails, nothing of it is left half done.
 * - An applied migration is never edited. To change something, create a new file.
 * - An advisory lock prevents two runs at the same time (two deploys together).
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client, escapeIdentifier } from 'pg';
import { checkDatabaseAllowed } from './forbidden-database';

const FOLDER = path.resolve(import.meta.dirname, '..', 'db', 'migrations');
const LOCK = 4_242_001;

export async function applyMigrations(url: string, appLogin?: string): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK]);
    await client.query(`create table if not exists _migracoes (
      nome text primary key,
      aplicada_em timestamptz not null default now()
    )`);
    await client.query('revoke all on _migracoes from public');

    const applied = new Set(
      (await client.query<{ nome: string }>('select nome from _migracoes')).rows.map((r) => r.nome),
    );
    const files = (await readdir(FOLDER)).filter((a) => a.endsWith('.sql')).sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(FOLDER, file), 'utf8');
      console.log(`aplicando ${file}`);
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query('insert into _migracoes (nome) values ($1)', [file]);
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      }
    }

    // Gives the app login the obramed_app role (idempotent).
    if (appLogin) {
      await client.query(`grant obramed_app to ${escapeIdentifier(appLogin)}`);
      console.log(`obramed_app role granted to ${appLogin}`);
    }
    console.log('migrations up to date');
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => {});
    await client.end();
  }
}

// Run as a script (npm run db:migrate), not imported by the tests.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) {
    console.error('Set MIGRATION_DATABASE_URL');
    process.exit(1);
  }
  // Only the test environment sets FORBIDDEN_ENDPOINT (the production endpoint).
  checkDatabaseAllowed(url, process.env.FORBIDDEN_ENDPOINT);
  applyMigrations(url, process.env.DB_APP_LOGIN).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
