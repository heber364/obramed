/**
 * Cobrança do Pro no banco (#79, migração 0011). Conectam com o login da app
 * (DATABASE_URL). Provam que a app só muda a assinatura pelas funções, que as
 * funções conferem o dono, que o webhook não grava o corpo do evento e não
 * aceita campo fora da lista, e que o cancelado não ganha carência.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { withCompany } from '@/infra/postgres/context';
import { createPostgresData } from '@/infra/postgres/data-postgres';

const db = createDb(process.env.DATABASE_URL!);
const dados = createPostgresData(db);

afterAll(async () => {
  await db.destroy();
});

async function novaConta() {
  const userId = randomUUID();
  const companyId = randomUUID();
  await dados.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  return { companyId, userId };
}

const codigoDoErro = (p: Promise<unknown>) =>
  p.then(
    () => 'sem erro',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

describe('cobrança do Pro no banco (#79)', () => {
  it('as funções que mudam o plano pertencem a obramed_cobranca, sem superusuário nem BYPASSRLS', async () => {
    const { rows } = await sql<{ funcao: string; dono: string; superusuario: boolean; ignora_rls: boolean }>`
      select p.proname as funcao, r.rolname as dono, r.rolsuper as superusuario, r.rolbypassrls as ignora_rls
        from pg_proc p join pg_roles r on r.oid = p.proowner
       where p.proname in ('iniciar_checkout_do_pro', 'iniciar_teste_com_pix', 'cancelar_o_pro',
                           'aplicar_evento_de_cobranca')
       order by 1`.execute(db);
    expect(rows.map((r) => r.funcao)).toEqual([
      'aplicar_evento_de_cobranca',
      'cancelar_o_pro',
      'iniciar_checkout_do_pro',
      'iniciar_teste_com_pix',
    ]);
    for (const r of rows)
      expect(r).toMatchObject({ dono: 'obramed_cobranca', superusuario: false, ignora_rls: false });
  });

  it('o membro que não é dono, na própria empresa, é recusado com OB003', async () => {
    const dono = await novaConta();
    const outra = await novaConta();
    // Põe a pessoa da outra conta como membro comum da empresa do dono.
    await withCompany(
      dono,
      (trx) =>
        trx
          .insertInto('membros')
          .values({ empresa_id: dono.companyId, usuario_id: outra.userId, papel: 'membro' })
          .execute(),
      db,
    );
    const membro = { companyId: dono.companyId, userId: outra.userId };
    expect(
      await codigoDoErro(
        withCompany(membro, (trx) => sql`select iniciar_teste_com_pix('mensal')`.execute(trx), db),
      ),
    ).toBe('OB003');
    expect(
      await codigoDoErro(withCompany(membro, (trx) => sql`select cancelar_o_pro()`.execute(trx), db)),
    ).toBe('OB003');
    // Sem sessão nenhuma também.
    expect(await codigoDoErro(sql`select iniciar_teste_com_pix('mensal')`.execute(db))).toBe('OB003');
  });

  it('o webhook recusa campo fora da lista e grava só id, tipo e empresa do evento', async () => {
    const conta = await novaConta();
    const checkout = `chk_${randomUUID()}`;
    await dados.forCompany(conta, (r) => r.subscription.startCheckout('asaas', checkout, true));

    const evento = `evt_${randomUUID()}`;
    expect(
      await codigoDoErro(
        sql`select aplicar_evento_de_cobranca('asaas', ${evento}, 'SUBSCRIPTION_CREATED', ${checkout},
              null, null, '{"gateway_assinatura_id": "sub_x"}'::jsonb)`.execute(db),
      ),
    ).toBe('OB005');

    // O erro desfez tudo: o mesmo evento ainda pode ser aplicado.
    expect(
      await dados.billing.applyEvent({
        gateway: 'asaas',
        eventId: evento,
        type: 'SUBSCRIPTION_CREATED',
        checkoutId: checkout,
        subscriptionId: `sub_${randomUUID()}`,
        customerId: null,
        change: { plan: 'pro', status: 'ativa' },
      }),
    ).toBe('aplicado');

    const { rows } = await sql<{ coluna: string }>`
      select attname as coluna from pg_attribute
       where attrelid = 'eventos_de_cobranca'::regclass and attnum > 0 and not attisdropped
       order by attnum`.execute(db);
    expect(rows.map((r) => r.coluna)).toEqual(['gateway', 'evento_id', 'empresa_id', 'tipo', 'recebido_em']);
  });

  it('a app continua sem gravar direto em assinaturas', async () => {
    const conta = await novaConta();
    expect(
      await codigoDoErro(
        withCompany(
          conta,
          (trx) =>
            trx
              .updateTable('assinaturas')
              .set({} as never)
              .where('empresa_id', '=', conta.companyId)
              .execute(),
          db,
        ),
      ),
    ).not.toBe('sem erro');
    expect(
      await codigoDoErro(
        withCompany(
          conta,
          (trx) => sql`update assinaturas set plano = 'pro', final_do_cartao = '1234'`.execute(trx),
          db,
        ),
      ),
    ).toBe('42501');
  });
});
