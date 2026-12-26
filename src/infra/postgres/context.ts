import { sql, type Kysely, type Transaction } from 'kysely';
import { database } from './client';
import type { ObramedDatabase } from './types';

export type Trx = Transaction<ObramedDatabase>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(value: string, name: string): void {
  if (!UUID.test(value)) throw new Error(`${name} inválido`);
}

/**
 * Runs `fn` in a transaction in which the database knows which company and which
 * user are active. It is the ONLY allowed way to read or write company tables.
 *
 * Why a transaction: set_config(..., true) only lasts until the end of the
 * transaction. That way the connection goes back clean to the pool and the next
 * request, from another company, never inherits this context.
 */
export async function withCompany<T>(
  ctx: { companyId: string; userId?: string },
  fn: (trx: Trx) => Promise<T>,
  db: Kysely<ObramedDatabase> = database(),
): Promise<T> {
  requireUuid(ctx.companyId, 'empresaId');
  if (ctx.userId) requireUuid(ctx.userId, 'usuarioId');
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.empresa_id', ${ctx.companyId}, true),
                     set_config('app.usuario_id', ${ctx.userId ?? ''}, true)`.execute(trx);
    return fn(trx);
  });
}

/**
 * User-only context, with no active company. Used at login to list the companies
 * the user belongs to (policy membros_leitura).
 */
export async function withUser<T>(
  userId: string,
  fn: (trx: Trx) => Promise<T>,
  db: Kysely<ObramedDatabase> = database(),
): Promise<T> {
  requireUuid(userId, 'usuarioId');
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.usuario_id', ${userId}, true)`.execute(trx);
    return fn(trx);
  });
}
