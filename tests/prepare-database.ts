// Runs once before the tests: applies the migrations to the test database.
// The integration tests require a real Postgres (docker compose or the CI
// service). Without it, they FAIL on purpose: an isolation test that is
// silently skipped protects no one.
import { applyMigrations } from '../scripts/migrate';

export default async function prepareDatabase(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || !process.env.DATABASE_URL) {
    throw new Error(
      'Defina MIGRATION_DATABASE_URL e DATABASE_URL apontando para um banco de TESTE (veja README).',
    );
  }
  if (!/teste|test/.test(new URL(url).pathname)) {
    throw new Error('Por segurança, o nome do banco de teste precisa conter "teste".');
  }
  await applyMigrations(url, process.env.DB_APP_LOGIN ?? new URL(process.env.DATABASE_URL).username);
}
