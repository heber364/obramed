// Roda uma vez antes dos testes: aplica as migrações no banco de teste.
// Os testes de integração exigem um Postgres de verdade (docker compose ou o
// serviço da CI). Sem ele, eles FALHAM de propósito: teste de isolamento que
// é pulado em silêncio não protege ninguém.
import { aplicarMigracoes } from '../scripts/migrate';

export default async function prepararBanco(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || !process.env.DATABASE_URL) {
    throw new Error(
      'Defina MIGRATION_DATABASE_URL e DATABASE_URL apontando para um banco de TESTE (veja README).',
    );
  }
  if (!/teste|test/.test(new URL(url).pathname)) {
    throw new Error('Por segurança, o nome do banco de teste precisa conter "teste".');
  }
  await aplicarMigracoes(url, process.env.DB_APP_LOGIN ?? new URL(process.env.DATABASE_URL).username);
}
