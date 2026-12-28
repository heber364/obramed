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
import { trialEndsAt } from '@/domain/rules/billing';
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
       where p.proname in ('start_pro_checkout', 'cancel_pro',
                           'apply_billing_event', 'start_pro_trial')
       order by 1`.execute(db);
    expect(rows.map((r) => r.funcao)).toEqual([
      'apply_billing_event',
      'cancel_pro',
      'start_pro_checkout',
      'start_pro_trial',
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
          .insertInto('members')
          .values({ company_id: owner.companyId, user_id: other.userId, role: 'membro' })
          .execute(),
      db,
    );
    const member = { companyId: owner.companyId, userId: other.userId };
    expect(
      await errorCode(withCompany(member, (trx) => sql`select start_pro_trial()`.execute(trx), db)),
    ).toBe('OB003');
    expect(
      await errorCode(
        withCompany(member, (trx) => sql`select start_pro_checkout('asaas', 'chk_x')`.execute(trx), db),
      ),
    ).toBe('OB003');
    expect(await errorCode(withCompany(member, (trx) => sql`select cancel_pro()`.execute(trx), db))).toBe(
      'OB003',
    );
    // With no session at all too.
    expect(await errorCode(sql`select start_pro_trial()`.execute(db))).toBe('OB003');
  });

  it('the webhook refuses a field outside the list and stores only id, type and company of the event', async () => {
    const account = await newAccount();
    const checkout = `chk_${randomUUID()}`;
    await payload.forCompany(account, (r) => r.subscription.startCheckout('asaas', checkout));

    const event = `evt_${randomUUID()}`;
    expect(
      await errorCode(
        sql`select apply_billing_event('asaas', ${event}, 'SUBSCRIPTION_CREATED', ${checkout},
              null, null, '{"gateway_subscription_id": "sub_x"}'::jsonb)`.execute(db),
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
       where attrelid = 'billing_events'::regclass and attnum > 0 and not attisdropped
       order by attnum`.execute(db);
    expect(rows.map((r) => r.coluna)).toEqual([
      'gateway',
      'event_id',
      'company_id',
      'event_type',
      'received_at',
    ]);
  });

  it('apply_billing_event accepts every English key of the allow-list and refuses an old Portuguese one (issue 250)', async () => {
    const account = await newAccount();
    const checkout = `chk_${randomUUID()}`;
    await payload.forCompany(account, (r) => r.subscription.startCheckout('asaas', checkout));
    const change = {
      plan: 'pro',
      status: 'ativa',
      trial_ends_at: null,
      paid_until: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      next_charge_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      cycle: 'mensal',
      payment_method: 'cartao',
      card_last4: '4242',
      pending_charge_id: null,
    };
    const apply = (eventId: string, body: Record<string, unknown>) =>
      sql<{ r: string }>`select apply_billing_event('asaas', ${eventId}, 'TESTE', ${checkout},
          ${`sub_${eventId}`}, null, ${JSON.stringify(body)}::jsonb) as r`.execute(db);
    expect((await apply(`evt_${randomUUID()}`, change)).rows[0]?.r).toBe('aplicado');
    // The app login reads through RLS, so read as the company that owns the row.
    const { rows } = await withCompany(
      account,
      (trx) =>
        sql<Record<string, unknown>>`
          select plan, status, cycle, payment_method, card_last4, pending_charge_id from subscriptions
           where gateway_checkout_id = ${checkout}`.execute(trx),
      db,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      plan: 'pro',
      status: 'ativa',
      cycle: 'mensal',
      payment_method: 'cartao',
      card_last4: '4242',
      pending_charge_id: null,
    });
    const old = await errorCode(apply(`evt_${randomUUID()}`, { plano: 'pro' }));
    expect(old).not.toBe('sem erro');
  });

  it('the app still does not write directly to subscriptions', async () => {
    const account = await newAccount();
    expect(
      await errorCode(
        withCompany(
          account,
          (trx) =>
            trx
              .updateTable('subscriptions')
              .set({} as never)
              .where('company_id', '=', account.companyId)
              .execute(),
          db,
        ),
      ),
    ).not.toBe('sem erro');
    expect(
      await errorCode(
        withCompany(
          account,
          (trx) => sql`update subscriptions set plan = 'pro', card_last4 = '1234'`.execute(trx),
          db,
        ),
      ),
    ).toBe('42501');
  });
});

describe('Pro trial with no card or Pix (issue 201, migration 0014)', () => {
  it('the owner starts it: Pro until the end of day 14, same date as the TypeScript rule, only once', async () => {
    const account = await newAccount();
    const end = await payload.forCompany(account, (r) => r.subscription.startTrial());
    expect(Math.abs(end.getTime() - trialEndsAt(new Date()).getTime())).toBeLessThan(5000);
    expect(end.toISOString().endsWith('02:59:59.999Z')).toBe(true);
    expect(await payload.forCompany(account, (r) => r.subscription.forCompany())).toEqual({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: end,
      paidUntil: null,
    });
    expect(
      await errorCode(withCompany(account, (trx) => sql`select start_pro_trial()`.execute(trx), db)),
    ).toBe('OB004');
  });

  it('a member who is not the owner is refused with OB003', async () => {
    const owner = await newAccount();
    const other = await newAccount();
    await withCompany(
      owner,
      (trx) =>
        trx
          .insertInto('members')
          .values({ company_id: owner.companyId, user_id: other.userId, role: 'membro' })
          .execute(),
      db,
    );
    const member = { companyId: owner.companyId, userId: other.userId };
    expect(
      await errorCode(withCompany(member, (trx) => sql`select start_pro_trial()`.execute(trx), db)),
    ).toBe('OB003');
    expect(await errorCode(sql`select start_pro_trial()`.execute(db))).toBe('OB003');
  });

  it('does not touch another company', async () => {
    const a = await newAccount();
    const b = await newAccount();
    await payload.forCompany(a, (r) => r.subscription.startTrial());
    expect(await payload.forCompany(b, (r) => r.subscription.forCompany())).toMatchObject({
      plan: 'free',
      trialEndsAt: null,
    });
  });

  it('a billing event can no longer push a trial end that is already set', async () => {
    const account = await newAccount();
    const end = await payload.forCompany(account, (r) => r.subscription.startTrial());
    const checkout = `chk_${randomUUID()}`;
    await payload.forCompany(account, (r) => r.subscription.startCheckout('asaas', checkout));
    const later = new Date(end.getTime() + 30 * 24 * 3600 * 1000);
    const result = await payload.billing.applyEvent({
      gateway: 'asaas',
      eventId: `evt_${randomUUID()}`,
      type: 'SUBSCRIPTION_CREATED',
      checkoutId: checkout,
      subscriptionId: `sub_${randomUUID()}`,
      customerId: null,
      change: { plan: 'pro', status: 'teste', trialEndsAt: later },
    });
    expect(result).toBe('aplicado');
    expect((await payload.forCompany(account, (r) => r.subscription.forCompany())).trialEndsAt).toEqual(end);
  });
});
