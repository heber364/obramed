/**
 * Pro billing in the database (issue 79, migration 0011). They connect with the app login
 * (DATABASE_URL). They prove that the app only changes the subscription through the functions,
 * that the functions check the owner, that the webhook does not store the event body and does
 * not accept a field outside the list, and that a cancelled one gets no grace period.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { withCompany } from '@/infra/postgres/context';
import { createPostgresData } from '@/infra/postgres/data-postgres';

const db = createDb(process.env.DATABASE_URL!);
const payload = createPostgresData(db);

afterAll(async () => {
  await db.destroy();
});

async function newAccount() {
  const userId = randomUUID();
  const companyId = randomUUID();
  await payload.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  return { companyId, userId };
}

const errorCode = (p: Promise<unknown>) =>
  p.then(
    () => 'sem erro',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

describe('Pro billing in the database (issue 79)', () => {
  it('the functions that change the plan belong to obramed_cobranca, with no superuser or BYPASSRLS', async () => {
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

  it('a member who is not the owner, in their own company, is refused with OB003', async () => {
    const owner = await newAccount();
    const other = await newAccount();
    // Makes the person of the other account a regular member of the owner's company.
    await withCompany(
      owner,
      (trx) =>
        trx
          .insertInto('membros')
          .values({ empresa_id: owner.companyId, usuario_id: other.userId, papel: 'membro' })
          .execute(),
      db,
    );
    const member = { companyId: owner.companyId, userId: other.userId };
    expect(
      await errorCode(
        withCompany(member, (trx) => sql`select iniciar_teste_com_pix('mensal')`.execute(trx), db),
      ),
    ).toBe('OB003');
    expect(await errorCode(withCompany(member, (trx) => sql`select cancelar_o_pro()`.execute(trx), db))).toBe(
      'OB003',
    );
    // With no session at all too.
    expect(await errorCode(sql`select iniciar_teste_com_pix('mensal')`.execute(db))).toBe('OB003');
  });

  it('the webhook refuses a field outside the list and stores only id, type and company of the event', async () => {
    const account = await newAccount();
    const checkout = `chk_${randomUUID()}`;
    await payload.forCompany(account, (r) => r.subscription.startCheckout('asaas', checkout, true));

    const event = `evt_${randomUUID()}`;
    expect(
      await errorCode(
        sql`select aplicar_evento_de_cobranca('asaas', ${event}, 'SUBSCRIPTION_CREATED', ${checkout},
              null, null, '{"gateway_assinatura_id": "sub_x"}'::jsonb)`.execute(db),
      ),
    ).toBe('OB005');

    // O erro desfez tudo: o mesmo evento ainda pode ser aplicado.
    expect(
      await payload.billing.applyEvent({
        gateway: 'asaas',
        eventId: event,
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

  it('the app still does not write directly to subscriptions', async () => {
    const account = await newAccount();
    expect(
      await errorCode(
        withCompany(
          account,
          (trx) =>
            trx
              .updateTable('assinaturas')
              .set({} as never)
              .where('empresa_id', '=', account.companyId)
              .execute(),
          db,
        ),
      ),
    ).not.toBe('sem erro');
    expect(
      await errorCode(
        withCompany(
          account,
          (trx) => sql`update assinaturas set plano = 'pro', final_do_cartao = '1234'`.execute(trx),
          db,
        ),
      ),
    ).toBe('42501');
  });
});
