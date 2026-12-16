import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { BancoObramed } from './tipos';

// Um pool por processo. Em desenvolvimento o Next recarrega módulos, então
// guardamos o pool no globalThis para não abrir conexões novas a cada edição.
const globalComBanco = globalThis as unknown as { __obramedDb?: Kysely<BancoObramed> };

export function criarBanco(urlDoBanco: string): Kysely<BancoObramed> {
  return new Kysely<BancoObramed>({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString: urlDoBanco, max: 10 }) }),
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
