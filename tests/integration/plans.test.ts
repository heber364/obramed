/**
 * Plans and limits in the database (issue 75). They connect with the app login
 * (DATABASE_URL); only the plan is changed by the database owner, playing the role
 * of the webhook. They prove that the project limit also holds with simultaneous
 * requests, that the end of Pro deletes nothing and that the app does not change the plan.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { GRACE_DAYS, ACTIVE_PROJECTS_ON_FREE, currentPlan } from '@/domain/rules/plans';
import { subscriptionsRepository } from '@/infra/postgres/subscriptions-postgres';
import { createDb } from '@/infra/postgres/client';
import { withCompany, type Trx } from '@/infra/postgres/context';
import { enablePro, changeSubscription } from './test-plan';

const db = createDb(process.env.DATABASE_URL!);

afterAll(async () => {
  await db.destroy();
});

type Context = { companyId: string; userId: string };

async function newCompany(): Promise<Context> {
  const ctx = { companyId: randomUUID(), userId: randomUUID() };
  await withCompany(
    ctx,
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({
          id: ctx.userId,
          email: `${ctx.userId}@teste.invalid`,
          nome: 'Pessoa',
          senha_hash: 'x',
        })
        .execute();
      await trx.insertInto('empresas').values({ id: ctx.companyId, nome: 'Empresa de teste' }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: ctx.companyId, usuario_id: ctx.userId, papel: 'dono' })
        .execute();
    },
    db,
  );
  return ctx;
}

const createProject = (trx: Trx, name: string) =>
  trx
    .insertInto('obras')
    .values({ nome: name })
    .returning('id')
    .executeTakeFirstOrThrow()
    .then((o) => o.id);

async function projects(ctx: Context, n: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) ids.push(await withCompany(ctx, (trx) => createProject(trx, `Obra ${i}`), db));
  return ids;
}

const errorCode = (p: Promise<unknown>) =>
  p.then(
    () => 'sem erro',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

const archive = (ctx: Context, id: string) =>
  withCompany(
    ctx,
    (trx) => trx.updateTable('obras').set({ arquivada_em: new Date() }).where('id', '=', id).execute(),
    db,
  );
const unarchive = (ctx: Context, id: string) =>
  withCompany(
    ctx,
    (trx) =>
      trx
        .updateTable('obras')
        .set({ arquivada_em: sql<Date>`null` })
        .where('id', '=', id)
        .execute(),
    db,
  );
const rename = (ctx: Context, id: string) =>
  withCompany(
    ctx,
    (trx) => trx.updateTable('obras').set({ nome: 'Nome novo' }).where('id', '=', id).execute(),
    db,
  );
const post = (ctx: Context, projectId: string) =>
  withCompany(
    ctx,
    (trx) =>
      trx
        .insertInto('lancamentos')
        .values({
          obra_id: projectId,
          tipo: 'despesa',
          categoria: 'material',
          valor_centavos: 100,
          data: '2026-12-10',
        })
        .execute(),
    db,
  );

async function mySubscription(ctx: Context) {
  return withCompany(ctx, (trx) => trx.selectFrom('assinaturas').selectAll().execute(), db);
}

async function planInDatabase(ctx: Context) {
  return withCompany(
    ctx,
    async (trx) =>
      (
        await sql<{ plano: string; limite: number | null }>`
          select plano_vigente(${ctx.companyId}::uuid) as plano, limite_de_obras(${ctx.companyId}::uuid) as limite
        `.execute(trx)
      ).rows[0],
    db,
  );
}

describe('subscription of each company', () => {
  it('a new company starts on free, in the same transaction as the sign-up', async () => {
    const ctx = await newCompany();
    expect(await mySubscription(ctx)).toMatchObject([
      { empresa_id: ctx.companyId, plano: 'free', situacao: null },
    ]);
    expect(await planInDatabase(ctx)).toEqual({ plano: 'free', limite: ACTIVE_PROJECTS_ON_FREE });
  });

  it("company A does not see B's subscription", async () => {
    const a = await newCompany();
    const b = await newCompany();
    await enablePro(b.companyId);
    expect((await mySubscription(a)).map((s) => s.empresa_id)).toEqual([a.companyId]);
    // Without seeing B's row, the function says free for B.
    expect(
      await withCompany(
        a,
        async (trx) =>
          (await sql<{ p: string }>`select plano_vigente(${b.companyId}::uuid) as p`.execute(trx)).rows[0]?.p,
        db,
      ),
    ).toBe('free');
  });

  it('the app login does not create, change or delete a subscription, nor read billing events', async () => {
    const ctx = await newCompany();
    expect(
      await errorCode(
        withCompany(
          ctx,
          (trx) =>
            trx
              .updateTable('assinaturas')
              .set({ plano: sql<never>`'pro'` })
              .execute(),
          db,
        ),
      ),
    ).toBe('42501');
    expect(await errorCode(withCompany(ctx, (trx) => trx.deleteFrom('assinaturas').execute(), db))).toBe(
      '42501',
    );
    expect(
      await errorCode(
        withCompany(
          ctx,
          (trx) => trx.insertInto('assinaturas').values({ empresa_id: ctx.companyId }).execute(),
          db,
        ),
      ),
    ).toBe('42501');
    expect(
      await errorCode(withCompany(ctx, (trx) => sql`select * from eventos_de_cobranca`.execute(trx), db)),
    ).toBe('42501');
    expect(
      await errorCode(withCompany(ctx, (trx) => sql`select 1 from assinaturas for update`.execute(trx), db)),
    ).toBe('42501');
    expect(await mySubscription(ctx)).toMatchObject([{ plano: 'free' }]);
  });

  it('a current trial and payment within the grace period count as Pro; expired ones go back to free', async () => {
    const ctx = await newCompany();
    const now = Date.now();
    const day = 86_400_000;
    const cases: [Parameters<typeof changeSubscription>[1], string][] = [
      [{ plano: 'pro', situacao: 'teste', teste_ate: new Date(now + day).toISOString() }, 'pro'],
      [{ plano: 'pro', situacao: 'teste', teste_ate: new Date(now - 1000).toISOString() }, 'free'],
      [
        {
          plano: 'pro',
          situacao: 'atrasada',
          pago_ate: new Date(now - (GRACE_DAYS - 1) * day).toISOString(),
        },
        'pro',
      ],
      [
        {
          plano: 'pro',
          situacao: 'atrasada',
          pago_ate: new Date(now - (GRACE_DAYS + 1) * day).toISOString(),
        },
        'free',
      ],
      [{ plano: 'free', situacao: 'cancelada', pago_ate: new Date(now + 10 * day).toISOString() }, 'free'],
    ];
    for (const [fields, expected] of cases) {
      await changeSubscription(ctx.companyId, fields);
      expect((await planInDatabase(ctx))?.plano, JSON.stringify(fields)).toBe(expected);
    }
  });
});

describe('limit of active projects', () => {
  it(`free creates up to ${ACTIVE_PROJECTS_ON_FREE} projects; the next one is refused by the database`, async () => {
    const ctx = await newCompany();
    await projects(ctx, ACTIVE_PROJECTS_ON_FREE);
    expect(await errorCode(withCompany(ctx, (trx) => createProject(trx, 'Uma a mais'), db))).toBe('OB001');
    const activeOnes = await withCompany(ctx, (trx) => trx.selectFrom('obras').select('id').execute(), db);
    expect(activeOnes).toHaveLength(ACTIVE_PROJECTS_ON_FREE);
  });

  it('with 2 projects and limit 3, two simultaneous requests create only one', async () => {
    const ctx = await newCompany();
    await projects(ctx, 2);
    // Each request holds the transaction open after inserting: without the subscription
    // lock, both would count 2 projects and pass.
    const request = (name: string) =>
      withCompany(
        ctx,
        async (trx) => {
          const id = await createProject(trx, name);
          await sql`select pg_sleep(0.3)`.execute(trx);
          return id;
        },
        db,
      );
    const results = await Promise.allSettled([request('Pedido 1'), request('Pedido 2')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected');
    expect((refused as PromiseRejectedResult).reason).toMatchObject({ code: 'OB001' });
    const activeOnes = await withCompany(ctx, (trx) => trx.selectFrom('obras').select('id').execute(), db);
    expect(activeOnes).toHaveLength(3);
  });

  it('unarchiving also respects the limit; archiving frees the slot', async () => {
    const ctx = await newCompany();
    const [first] = await projects(ctx, 3);
    await archive(ctx, first!);
    await withCompany(ctx, (trx) => createProject(trx, 'Na vaga da arquivada'), db);
    expect(await errorCode(unarchive(ctx, first!))).toBe('OB001');
  });

  it('on Pro (turned on by the database owner), creates the 4th project and unarchives with no limit', async () => {
    const ctx = await newCompany();
    await enablePro(ctx.companyId);
    const ids = await projects(ctx, ACTIVE_PROJECTS_ON_FREE + 2);
    expect(ids).toHaveLength(5);
    await archive(ctx, ids[0]!);
    await unarchive(ctx, ids[0]!);
    expect(await planInDatabase(ctx)).toEqual({ plano: 'pro', limite: null });
  });
});

describe('end of Pro: nothing is deleted, what is over the limit becomes view only', () => {
  it('projects beyond the 3rd refuse changes and entries; archiving stays free', async () => {
    const ctx = await newCompany();
    await enablePro(ctx.companyId);
    const ids = await projects(ctx, 5);
    for (const id of ids) await post(ctx, id);
    await changeSubscription(ctx.companyId, { plano: 'free', situacao: 'cancelada' });

    // Nada sumiu.
    const count = await withCompany(
      ctx,
      async (trx) => ({
        obras: (await trx.selectFrom('obras').select('id').where('arquivada_em', 'is', null).execute())
          .length,
        lancamentos: (await trx.selectFrom('lancamentos').select('id').execute()).length,
      }),
      db,
    );
    expect(count).toEqual({ obras: 5, lancamentos: 5 });

    // The first 3 (by creation order) stay free.
    await rename(ctx, ids[2]!);
    await post(ctx, ids[2]!);
    // A 4ª e a 5ª, só consulta.
    expect(await errorCode(rename(ctx, ids[3]!))).toBe('OB002');
    expect(await errorCode(post(ctx, ids[4]!))).toBe('OB002');
    expect(
      await errorCode(
        withCompany(
          ctx,
          (trx) =>
            trx
              .updateTable('lancamentos')
              .set({ excluido_em: new Date() })
              .where('obra_id', '=', ids[3]!)
              .execute(),
          db,
        ),
      ),
    ).toBe('OB002');
    const reading = await withCompany(
      ctx,
      (trx) => trx.selectFrom('lancamentos').select('id').where('obra_id', '=', ids[4]!).execute(),
      db,
    );
    expect(reading).toHaveLength(1);

    // Archiving the 4th is free; the 5th is still beyond the limit.
    await archive(ctx, ids[3]!);
    expect(await errorCode(rename(ctx, ids[4]!))).toBe('OB002');
    // Arquivar a 1ª abre a vaga: a 5ª vira a 3ª ativa.
    await archive(ctx, ids[0]!);
    await rename(ctx, ids[4]!);
    await post(ctx, ids[4]!);
  });

  it('the domain rule and the database functions give the same plan and the same limit', async () => {
    const DAY = 24 * 60 * 60 * 1000;
    const cases = [
      { plano: 'free' as const, situacao: null },
      { plano: 'pro' as const, situacao: 'teste', teste_ate: new Date(Date.now() + DAY).toISOString() },
      { plano: 'pro' as const, situacao: 'teste', teste_ate: new Date(Date.now() - DAY).toISOString() },
      { plano: 'pro' as const, situacao: 'ativa', pago_ate: new Date(Date.now() + 10 * DAY).toISOString() },
      { plano: 'pro' as const, situacao: 'atrasada', pago_ate: new Date(Date.now() - 2 * DAY).toISOString() },
      { plano: 'pro' as const, situacao: 'atrasada', pago_ate: new Date(Date.now() - 4 * DAY).toISOString() },
      // Migration 0011: cancelled is valid until pago_ate, with no grace.
      { plano: 'pro' as const, situacao: 'cancelada', pago_ate: new Date(Date.now() + DAY).toISOString() },
      { plano: 'pro' as const, situacao: 'cancelada', pago_ate: new Date(Date.now() - DAY).toISOString() },
      // Expired Pix trial: the 3 grace days are the deadline of the 1st Pix.
      {
        plano: 'pro' as const,
        situacao: 'teste',
        teste_ate: new Date(Date.now() - DAY).toISOString(),
        pago_ate: new Date(Date.now() - DAY).toISOString(),
      },
    ];
    for (const scenarioCase of cases) {
      const ctx = await newCompany();
      await changeSubscription(ctx.companyId, scenarioCase);
      const { fromDatabase, limite, assinatura } = await withCompany(
        ctx,
        async (trx) => {
          const { rows } = await sql<{ plano: string; limite: number | null }>`
            select plano_vigente(${ctx.companyId}::uuid)::text as plano, limite_de_obras(${ctx.companyId}::uuid) as limite
          `.execute(trx);
          return {
            fromDatabase: rows[0]!.plano,
            limite: rows[0]!.limite,
            assinatura: await subscriptionsRepository(trx, ctx.companyId).forCompany(),
          };
        },
        db,
      );
      const ofDomain = currentPlan(assinatura, new Date());
      expect(ofDomain, JSON.stringify(scenarioCase)).toBe(fromDatabase);
      expect(limite).toBe(ofDomain === 'pro' ? null : ACTIVE_PROJECTS_ON_FREE);
    }
  });
});
