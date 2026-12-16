import { sql, type Kysely, type Transaction } from 'kysely';
import { banco } from './cliente';
import type { BancoObramed } from './tipos';

export type Trx = Transaction<BancoObramed>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirUuid(valor: string, nome: string): void {
  if (!UUID.test(valor)) throw new Error(`${nome} inválido`);
}

/**
 * Roda `fn` numa transação em que o banco sabe qual empresa e qual usuário
 * estão ativos. É a ÚNICA forma permitida de ler ou gravar tabelas da empresa.
 *
 * Por que transação: set_config(..., true) vale só até o fim da transação.
 * Assim a conexão volta limpa para o pool e a próxima requisição, de outra
 * empresa, nunca herda o contexto desta.
 */
export async function comEmpresa<T>(
  ctx: { empresaId: string; usuarioId?: string },
  fn: (trx: Trx) => Promise<T>,
  db: Kysely<BancoObramed> = banco(),
): Promise<T> {
  exigirUuid(ctx.empresaId, 'empresaId');
  if (ctx.usuarioId) exigirUuid(ctx.usuarioId, 'usuarioId');
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.empresa_id', ${ctx.empresaId}, true),
                     set_config('app.usuario_id', ${ctx.usuarioId ?? ''}, true)`.execute(trx);
    return fn(trx);
  });
}

/**
 * Contexto só de usuário, sem empresa ativa. Usado no login para listar as
 * empresas de que o usuário participa (política membros_leitura).
 */
export async function comUsuario<T>(
  usuarioId: string,
  fn: (trx: Trx) => Promise<T>,
  db: Kysely<BancoObramed> = banco(),
): Promise<T> {
  exigirUuid(usuarioId, 'usuarioId');
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.usuario_id', ${usuarioId}, true)`.execute(trx);
    return fn(trx);
  });
}
