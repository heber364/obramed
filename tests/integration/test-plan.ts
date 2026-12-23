/**
 * Liga o Pro numa empresa de teste (#75). A app não muda o plano (só lê
 * assinaturas); quem muda em produção é o webhook. Nos testes, o dono do banco
 * (MIGRATION_DATABASE_URL) faz o papel do webhook. Só para banco de TESTE.
 */
import { Client } from 'pg';

async function comDono<T>(fazer: (cliente: Client) => Promise<T>): Promise<T> {
  const cliente = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL! });
  await cliente.connect();
  try {
    return await fazer(cliente);
  } finally {
    await cliente.end();
  }
}

/** Pro pago até daqui a 30 dias. */
export function ligarPro(empresaId: string): Promise<void> {
  return comDono(async (c) => {
    await c.query(
      `update assinaturas set plano = 'pro', situacao = 'ativa', pago_ate = now() + interval '30 days',
              atualizado_em = now()
        where empresa_id = $1`,
      [empresaId],
    );
  });
}

/** Muda a assinatura à mão, como o webhook faria. */
export function mudarAssinatura(
  empresaId: string,
  campos: {
    plano: 'free' | 'pro';
    situacao: string | null;
    teste_ate?: string | null;
    pago_ate?: string | null;
  },
): Promise<void> {
  return comDono(async (c) => {
    await c.query(
      `update assinaturas set plano = $2::plano, situacao = $3::situacao_assinatura,
              teste_ate = $4::timestamptz, pago_ate = $5::timestamptz, atualizado_em = now()
        where empresa_id = $1`,
      [empresaId, campos.plano, campos.situacao, campos.teste_ate ?? null, campos.pago_ate ?? null],
    );
  });
}
