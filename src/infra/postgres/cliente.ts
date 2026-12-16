import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { BancoObramed } from './tipos';

// Um pool por processo. Em desenvolvimento o Next recarrega módulos, então
// guardamos o pool no globalThis para não abrir conexões novas a cada edição.
const globalComBanco = globalThis as unknown as { __obramedDb?: Kysely<BancoObramed> };

// Na Vercel cada instância de função tem o próprio pool. Com o pooler do Neon
// (PgBouncer em modo transação) poucas conexões por instância bastam, e
// conexões paradas são fechadas logo para não segurar vagas do pooler.
const MAX_CONEXOES = Number(process.env.DB_POOL_MAX ?? 10);

export function criarBanco(urlDoBanco: string): Kysely<BancoObramed> {
  return new Kysely<BancoObramed>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: urlDoBanco,
        max: Number.isInteger(MAX_CONEXOES) && MAX_CONEXOES > 0 ? MAX_CONEXOES : 10,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 10_000,
      }),
    }),
  });
}

export function banco(): Kysely<BancoObramed> {
  if (!globalComBanco.__obramedDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL não definida');
    globalComBanco.__obramedDb = criarBanco(url);
  }
  return globalComBanco.__obramedDb;
}
