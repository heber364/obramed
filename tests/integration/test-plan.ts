/**
 * Turns Pro on in a test company (issue 75). The app does not change the plan (it only reads
 * subscriptions); in production the webhook changes it. In the tests, the database owner
 * (MIGRATION_DATABASE_URL) plays the webhook. Only for TEST databases.
 */
import { Client } from 'pg';

async function withOwner<T>(perform: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL! });
  await client.connect();
  try {
    return await perform(client);
  } finally {
    await client.end();
  }
}

/** Pro pago até daqui a 30 dias. */
export function enablePro(companyId: string): Promise<void> {
  return withOwner(async (c) => {
    await c.query(
      `update assinaturas set plano = 'pro', situacao = 'ativa', pago_ate = now() + interval '30 days',
              atualizado_em = now()
        where empresa_id = $1`,
      [companyId],
    );
  });
}

/** Changes the subscription by hand, as the webhook would. */
export function changeSubscription(
  companyId: string,
  fields: {
    plano: 'free' | 'pro';
    situacao: string | null;
    teste_ate?: string | null;
    pago_ate?: string | null;
  },
): Promise<void> {
  return withOwner(async (c) => {
    await c.query(
      `update assinaturas set plano = $2::plano, situacao = $3::situacao_assinatura,
              teste_ate = $4::timestamptz, pago_ate = $5::timestamptz, atualizado_em = now()
        where empresa_id = $1`,
      [companyId, fields.plano, fields.situacao, fields.teste_ate ?? null, fields.pago_ate ?? null],
    );
  });
}
