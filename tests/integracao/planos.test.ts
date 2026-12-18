/**
 * Planos e limites no banco (#75). Conectam com o login da app
 * (DATABASE_URL); só o plano é mudado pelo dono do banco, fazendo o papel do
 * webhook. Provam que o limite de obras vale também com pedidos ao mesmo
 * tempo, que o fim do Pro não apaga nada e que a app não muda o plano.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { DIAS_DE_CARENCIA, OBRAS_ATIVAS_NO_FREE, planoVigente } from '@/dominio/regras/planos';
import { repositorioDeAssinaturas } from '@/infra/postgres/assinaturas-postgres';
import { criarBanco } from '@/infra/postgres/cliente';
import { comEmpresa, type Trx } from '@/infra/postgres/contexto';
import { ligarPro, mudarAssinatura } from './plano-de-teste';

const db = criarBanco(process.env.DATABASE_URL!);

afterAll(async () => {
  await db.destroy();
});

type Contexto = { empresaId: string; usuarioId: string };

async function novaEmpresa(): Promise<Contexto> {
  const ctx = { empresaId: randomUUID(), usuarioId: randomUUID() };
  await comEmpresa(
    ctx,
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({
          id: ctx.usuarioId,
          email: `${ctx.usuarioId}@teste.invalid`,
          nome: 'Pessoa',
          senha_hash: 'x',
        })
        .execute();
      await trx.insertInto('empresas').values({ id: ctx.empresaId, nome: 'Empresa de teste' }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: ctx.empresaId, usuario_id: ctx.usuarioId, papel: 'dono' })
        .execute();
    },
    db,
  );
  return ctx;
}

const criarObra = (trx: Trx, nome: string) =>
  trx
    .insertInto('obras')
    .values({ nome })
    .returning('id')
    .executeTakeFirstOrThrow()
    .then((o) => o.id);

async function obras(ctx: Contexto, n: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) ids.push(await comEmpresa(ctx, (trx) => criarObra(trx, `Obra ${i}`), db));
  return ids;
}

const codigoDoErro = (p: Promise<unknown>) =>
  p.then(
    () => 'sem erro',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

const arquivar = (ctx: Contexto, id: string) =>
  comEmpresa(
    ctx,
    (trx) => trx.updateTable('obras').set({ arquivada_em: new Date() }).where('id', '=', id).execute(),
    db,
  );
const desarquivar = (ctx: Contexto, id: string) =>
  comEmpresa(
    ctx,
    (trx) =>
      trx
        .updateTable('obras')
        .set({ arquivada_em: sql<Date>`null` })
        .where('id', '=', id)
        .execute(),
    db,
  );
const renomear = (ctx: Contexto, id: string) =>
  comEmpresa(
    ctx,
    (trx) => trx.updateTable('obras').set({ nome: 'Nome novo' }).where('id', '=', id).execute(),
    db,
  );
const lancar = (ctx: Contexto, obraId: string) =>
  comEmpresa(
    ctx,
    (trx) =>
      trx
        .insertInto('lancamentos')
        .values({
          obra_id: obraId,
          tipo: 'despesa',
          categoria: 'material',
          valor_centavos: 100,
          data: '2026-12-10',
        })
        .execute(),
    db,
  );

async function minhaAssinatura(ctx: Contexto) {
  return comEmpresa(ctx, (trx) => trx.selectFrom('assinaturas').selectAll().execute(), db);
}

async function planoNoBanco(ctx: Contexto) {
  return comEmpresa(
    ctx,
    async (trx) =>
      (
        await sql<{ plano: string; limite: number | null }>`
          select plano_vigente(${ctx.empresaId}::uuid) as plano, limite_de_obras(${ctx.empresaId}::uuid) as limite
        `.execute(trx)
      ).rows[0],
    db,
  );
}

describe('assinatura de cada empresa', () => {
  it('empresa nova começa no free, na mesma transação do cadastro', async () => {
    const ctx = await novaEmpresa();
    expect(await minhaAssinatura(ctx)).toMatchObject([
      { empresa_id: ctx.empresaId, plano: 'free', situacao: null },
    ]);
    expect(await planoNoBanco(ctx)).toEqual({ plano: 'free', limite: OBRAS_ATIVAS_NO_FREE });
  });

  it('a empresa A não vê a assinatura da B', async () => {
    const a = await novaEmpresa();
    const b = await novaEmpresa();
    await ligarPro(b.empresaId);
    expect((await minhaAssinatura(a)).map((s) => s.empresa_id)).toEqual([a.empresaId]);
    // Sem enxergar a linha da B, a função diz free para a B.
    expect(
      await comEmpresa(
        a,
        async (trx) =>
          (await sql<{ p: string }>`select plano_vigente(${b.empresaId}::uuid) as p`.execute(trx)).rows[0]?.p,
        db,
      ),
    ).toBe('free');
  });

  it('o login da app não cria, não muda e não apaga assinatura, nem lê eventos de cobrança', async () => {
    const ctx = await novaEmpresa();
    expect(
      await codigoDoErro(
        comEmpresa(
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
    expect(await codigoDoErro(comEmpresa(ctx, (trx) => trx.deleteFrom('assinaturas').execute(), db))).toBe(
      '42501',
    );
    expect(
      await codigoDoErro(
        comEmpresa(
          ctx,
          (trx) => trx.insertInto('assinaturas').values({ empresa_id: ctx.empresaId }).execute(),
          db,
        ),
      ),
    ).toBe('42501');
    expect(
      await codigoDoErro(comEmpresa(ctx, (trx) => sql`select * from eventos_de_cobranca`.execute(trx), db)),
    ).toBe('42501');
    expect(
      await codigoDoErro(
        comEmpresa(ctx, (trx) => sql`select 1 from assinaturas for update`.execute(trx), db),
      ),
    ).toBe('42501');
    expect(await minhaAssinatura(ctx)).toMatchObject([{ plano: 'free' }]);
  });

  it('teste vigente e pagamento dentro da carência valem Pro; vencidos voltam ao free', async () => {
    const ctx = await novaEmpresa();
    const agora = Date.now();
    const dia = 86_400_000;
    const casos: [Parameters<typeof mudarAssinatura>[1], string][] = [
      [{ plano: 'pro', situacao: 'teste', teste_ate: new Date(agora + dia).toISOString() }, 'pro'],
      [{ plano: 'pro', situacao: 'teste', teste_ate: new Date(agora - 1000).toISOString() }, 'free'],
      [
        {
          plano: 'pro',
          situacao: 'atrasada',
          pago_ate: new Date(agora - (DIAS_DE_CARENCIA - 1) * dia).toISOString(),
        },
        'pro',
      ],
      [
        {
          plano: 'pro',
          situacao: 'atrasada',
          pago_ate: new Date(agora - (DIAS_DE_CARENCIA + 1) * dia).toISOString(),
        },
        'free',
      ],
      [{ plano: 'free', situacao: 'cancelada', pago_ate: new Date(agora + 10 * dia).toISOString() }, 'free'],
    ];
    for (const [campos, esperado] of casos) {
      await mudarAssinatura(ctx.empresaId, campos);
      expect((await planoNoBanco(ctx))?.plano, JSON.stringify(campos)).toBe(esperado);
    }
  });
});

describe('limite de obras ativas', () => {
  it(`o free cria até ${OBRAS_ATIVAS_NO_FREE} obras; a seguinte é recusada pelo banco`, async () => {
    const ctx = await novaEmpresa();
    await obras(ctx, OBRAS_ATIVAS_NO_FREE);
    expect(await codigoDoErro(comEmpresa(ctx, (trx) => criarObra(trx, 'Uma a mais'), db))).toBe('OB001');
    const ativas = await comEmpresa(ctx, (trx) => trx.selectFrom('obras').select('id').execute(), db);
    expect(ativas).toHaveLength(OBRAS_ATIVAS_NO_FREE);
  });

  it('com 2 obras e limite 3, dois pedidos ao mesmo tempo criam só uma', async () => {
    const ctx = await novaEmpresa();
    await obras(ctx, 2);
    // Cada pedido segura a transação aberta depois de inserir: sem a trava da
    // assinatura, os dois contariam 2 obras e passariam.
    const pedido = (nome: string) =>
      comEmpresa(
        ctx,
        async (trx) => {
          const id = await criarObra(trx, nome);
          await sql`select pg_sleep(0.3)`.execute(trx);
          return id;
        },
        db,
      );
    const resultados = await Promise.allSettled([pedido('Pedido 1'), pedido('Pedido 2')]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const recusado = resultados.find((r) => r.status === 'rejected');
    expect((recusado as PromiseRejectedResult).reason).toMatchObject({ code: 'OB001' });
    const ativas = await comEmpresa(ctx, (trx) => trx.selectFrom('obras').select('id').execute(), db);
    expect(ativas).toHaveLength(3);
  });

  it('desarquivar também respeita o limite; arquivar libera a vaga', async () => {
    const ctx = await novaEmpresa();
    const [primeira] = await obras(ctx, 3);
    await arquivar(ctx, primeira!);
    await comEmpresa(ctx, (trx) => criarObra(trx, 'Na vaga da arquivada'), db);
    expect(await codigoDoErro(desarquivar(ctx, primeira!))).toBe('OB001');
  });

  it('no Pro (ligado pelo dono do banco), cria a 4ª obra e desarquiva sem limite', async () => {
    const ctx = await novaEmpresa();
    await ligarPro(ctx.empresaId);
    const ids = await obras(ctx, OBRAS_ATIVAS_NO_FREE + 2);
    expect(ids).toHaveLength(5);
    await arquivar(ctx, ids[0]!);
    await desarquivar(ctx, ids[0]!);
    expect(await planoNoBanco(ctx)).toEqual({ plano: 'pro', limite: null });
  });
});

describe('fim do Pro: nada é apagado, o que passa do limite fica só para consulta', () => {
  it('obras além da 3ª recusam alteração e lançamento; arquivar continua livre', async () => {
    const ctx = await novaEmpresa();
    await ligarPro(ctx.empresaId);
    const ids = await obras(ctx, 5);
    for (const id of ids) await lancar(ctx, id);
    await mudarAssinatura(ctx.empresaId, { plano: 'free', situacao: 'cancelada' });

    // Nada sumiu.
    const contagem = await comEmpresa(
      ctx,
      async (trx) => ({
        obras: (await trx.selectFrom('obras').select('id').where('arquivada_em', 'is', null).execute())
          .length,
        lancamentos: (await trx.selectFrom('lancamentos').select('id').execute()).length,
      }),
      db,
    );
    expect(contagem).toEqual({ obras: 5, lancamentos: 5 });

    // As 3 primeiras (pela ordem de criação) seguem livres.
    await renomear(ctx, ids[2]!);
    await lancar(ctx, ids[2]!);
    // A 4ª e a 5ª, só consulta.
    expect(await codigoDoErro(renomear(ctx, ids[3]!))).toBe('OB002');
    expect(await codigoDoErro(lancar(ctx, ids[4]!))).toBe('OB002');
    expect(
      await codigoDoErro(
        comEmpresa(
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
    const leitura = await comEmpresa(
      ctx,
      (trx) => trx.selectFrom('lancamentos').select('id').where('obra_id', '=', ids[4]!).execute(),
      db,
    );
    expect(leitura).toHaveLength(1);

    // Arquivar a 4ª é livre; a 5ª continua além do limite.
    await arquivar(ctx, ids[3]!);
    expect(await codigoDoErro(renomear(ctx, ids[4]!))).toBe('OB002');
    // Arquivar a 1ª abre a vaga: a 5ª vira a 3ª ativa.
    await arquivar(ctx, ids[0]!);
    await renomear(ctx, ids[4]!);
    await lancar(ctx, ids[4]!);
  });

  it('a regra do domínio e as funções do banco dão o mesmo plano e o mesmo limite', async () => {
    const DIA = 24 * 60 * 60 * 1000;
    const casos = [
      { plano: 'free' as const, situacao: null },
      { plano: 'pro' as const, situacao: 'teste', teste_ate: new Date(Date.now() + DIA).toISOString() },
      { plano: 'pro' as const, situacao: 'teste', teste_ate: new Date(Date.now() - DIA).toISOString() },
      { plano: 'pro' as const, situacao: 'ativa', pago_ate: new Date(Date.now() + 10 * DIA).toISOString() },
      { plano: 'pro' as const, situacao: 'atrasada', pago_ate: new Date(Date.now() - 2 * DIA).toISOString() },
      { plano: 'pro' as const, situacao: 'atrasada', pago_ate: new Date(Date.now() - 4 * DIA).toISOString() },
      // Migração 0011: cancelado vale até pago_ate, sem carência.
      { plano: 'pro' as const, situacao: 'cancelada', pago_ate: new Date(Date.now() + DIA).toISOString() },
      { plano: 'pro' as const, situacao: 'cancelada', pago_ate: new Date(Date.now() - DIA).toISOString() },
      // Teste com Pix vencido: os 3 dias de carência são o prazo do 1º Pix.
      {
        plano: 'pro' as const,
        situacao: 'teste',
        teste_ate: new Date(Date.now() - DIA).toISOString(),
        pago_ate: new Date(Date.now() - DIA).toISOString(),
      },
    ];
    for (const caso of casos) {
      const ctx = await novaEmpresa();
      await mudarAssinatura(ctx.empresaId, caso);
      const { doBanco, limite, assinatura } = await comEmpresa(
        ctx,
        async (trx) => {
          const { rows } = await sql<{ plano: string; limite: number | null }>`
            select plano_vigente(${ctx.empresaId}::uuid)::text as plano, limite_de_obras(${ctx.empresaId}::uuid) as limite
          `.execute(trx);
          return {
            doBanco: rows[0]!.plano,
            limite: rows[0]!.limite,
            assinatura: await repositorioDeAssinaturas(trx, ctx.empresaId).daEmpresa(),
          };
        },
        db,
      );
      const doDominio = planoVigente(assinatura, new Date());
      expect(doDominio, JSON.stringify(caso)).toBe(doBanco);
      expect(limite).toBe(doDominio === 'pro' ? null : OBRAS_ATIVAS_NO_FREE);
    }
  });
});
