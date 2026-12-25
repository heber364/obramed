/**
 * Testes que PROVAM o isolamento entre empresas. Eles conectam com o mesmo
 * login que a aplicação usa (DATABASE_URL) e usam os mesmos helpers
 * (comEmpresa/comUsuario). Se algum falhar, o PR não entra.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { withCompany, withUser } from '@/infra/postgres/context';

const db = createDb(process.env.DATABASE_URL!);

const empresaA = randomUUID();
const empresaB = randomUUID();
const usuarioA = randomUUID();
const usuarioB = randomUUID();
let obraDaA = '';
let obraDaB = '';
let lancamentoDaB = '';

async function criarEmpresaComDono(companyId: string, userId: string, nome: string): Promise<string> {
  return withCompany(
    { companyId, userId },
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({ id: userId, email: `${userId}@teste.invalid`, nome, senha_hash: 'x' })
        .execute();
      await trx.insertInto('empresas').values({ id: companyId, nome }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: companyId, usuario_id: userId, papel: 'dono' })
        .execute();
      const obra = await trx
        .insertInto('obras')
        .values({ nome: `Obra de ${nome}` })
        .returning('id')
        .executeTakeFirstOrThrow();
      return obra.id;
    },
    db,
  );
}

function lancamentoDeTeste(obraId: string) {
  return {
    obra_id: obraId,
    tipo: 'despesa' as const,
    categoria: 'material',
    valor_centavos: 1_480_00,
    data: '2026-12-10',
  };
}

beforeAll(async () => {
  obraDaA = await criarEmpresaComDono(empresaA, usuarioA, 'Empresa A');
  obraDaB = await criarEmpresaComDono(empresaB, usuarioB, 'Empresa B');
  const lancamento = await withCompany(
    { companyId: empresaB, userId: usuarioB },
    (trx) =>
      trx
        .insertInto('lancamentos')
        .values(lancamentoDeTeste(obraDaB))
        .returning('id')
        .executeTakeFirstOrThrow(),
    db,
  );
  lancamentoDaB = lancamento.id;
});

afterAll(async () => {
  await db.destroy();
});

const ctxA = { companyId: empresaA, userId: usuarioA };

describe('isolamento entre empresas', () => {
  it('sem empresa definida, o banco não devolve nada', async () => {
    const obras = await db.selectFrom('obras').selectAll().execute();
    const empresas = await db.selectFrom('empresas').selectAll().execute();
    expect(obras).toHaveLength(0);
    expect(empresas).toHaveLength(0);
  });

  it('a empresa A vê só as próprias obras, mesmo sem WHERE', async () => {
    const obras = await withCompany(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    expect(obras.length).toBeGreaterThan(0);
    expect(obras.every((o) => o.empresa_id === empresaA)).toBe(true);
  });

  it('a empresa A não acha a obra da B nem pelo id', async () => {
    const obra = await withCompany(
      ctxA,
      (trx) => trx.selectFrom('obras').selectAll().where('id', '=', obraDaB).executeTakeFirst(),
      db,
    );
    expect(obra).toBeUndefined();
  });

  it('a empresa A não grava obra em nome da B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('obras').values({ nome: 'invasão', empresa_id: empresaB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera nem apaga a obra da B', async () => {
    const resultado = await withCompany(
      ctxA,
      async (trx) => {
        const alterou = await trx
          .updateTable('obras')
          .set({ nome: 'x' })
          .where('id', '=', obraDaB)
          .executeTakeFirst();
        const apagou = await trx.deleteFrom('obras').where('id', '=', obraDaB).executeTakeFirst();
        return { alterou: alterou.numUpdatedRows, apagou: apagou.numDeletedRows };
      },
      db,
    );
    expect(resultado).toEqual({ alterou: 0n, apagou: 0n });
  });

  it('a empresa A não move a própria obra para a B', async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.updateTable('obras').set({ empresa_id: empresaB }).execute(), db),
    ).rejects.toThrow(/row-level security/);
  });

  it('o contexto não vaza para a próxima transação da mesma conexão', async () => {
    await withCompany(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    const depois = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
    expect(depois.rows[0]?.empresa ?? null).toBeNull();
  });

  it('o usuário vê as próprias filiações no login, e não as dos outros', async () => {
    const membros = await withUser(usuarioA, (trx) => trx.selectFrom('membros').selectAll().execute(), db);
    expect(membros.map((m) => m.empresa_id)).toEqual([empresaA]);
  });

  it('a aplicação não consegue desligar o RLS', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`set local row_security = off`.execute(trx);
        await trx.selectFrom('obras').selectAll().execute();
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('isolamento dos lançamentos (receitas e despesas)', () => {
  it('sem empresa definida, não aparece nenhum lançamento', async () => {
    expect(await db.selectFrom('lancamentos').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê os lançamentos da B, mesmo sem WHERE e pelo id', async () => {
    const vistos = await withCompany(ctxA, (trx) => trx.selectFrom('lancamentos').selectAll().execute(), db);
    expect(vistos.every((l) => l.empresa_id === empresaA)).toBe(true);
    expect(vistos.some((l) => l.id === lancamentoDaB)).toBe(false);
  });

  it('a empresa A não lança na obra da B', async () => {
    // O lançamento fica com a empresa A (default empresa_atual()), mas a
    // chave estrangeira composta exige que a obra seja da mesma empresa.
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('lancamentos').values(lancamentoDeTeste(obraDaB)).execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('a empresa A não grava lançamento em nome da B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaB), empresa_id: empresaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera nem exclui o lançamento da B', async () => {
    const resultado = await withCompany(
      ctxA,
      async (trx) => {
        const alterou = await trx
          .updateTable('lancamentos')
          .set({ valor_centavos: 1 })
          .where('id', '=', lancamentoDaB)
          .executeTakeFirst();
        const excluiu = await trx
          .updateTable('lancamentos')
          .set({ excluido_em: sql<Date>`now()` })
          .where('id', '=', lancamentoDaB)
          .executeTakeFirst();
        return { alterou: alterou.numUpdatedRows, excluiu: excluiu.numUpdatedRows };
      },
      db,
    );
    expect(resultado).toEqual({ alterou: 0n, excluiu: 0n });
  });

  it('a aplicação não apaga lançamento de verdade, nem o próprio', async () => {
    const ctxB = { companyId: empresaB, userId: usuarioB };
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('lancamentos').where('id', '=', lancamentoDaB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('apagar uma obra com lançamentos dá erro, em vez de levar o dinheiro junto', async () => {
    const ctxB = { companyId: empresaB, userId: usuarioB };
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('obras').where('id', '=', obraDaB).execute(), db),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('valor zero, negativo ou acima do teto é recusado pelo banco', async () => {
    for (const valor_centavos of [0, -100, 1_000_000_000]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('lancamentos')
              .values({ ...lancamentoDeTeste(obraDaA), valor_centavos })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it('categoria de receita não entra como despesa', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaA), categoria: 'parcela_caixa' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_categoria_do_tipo/);
  });
});

describe('isolamento das etapas e do histórico do andamento', () => {
  const ctxB = { companyId: empresaB, userId: usuarioB };
  let etapaDaA = '';
  let etapaDaB = '';

  function etapaDeTeste(obraId: string, nome = 'Fundação') {
    return { obra_id: obraId, nome, ordem: 0, peso: 10 };
  }

  beforeAll(async () => {
    etapaDaA = (
      await withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas').values(etapaDeTeste(obraDaA)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    etapaDaB = await withCompany(
      ctxB,
      async (trx) => {
        const etapa = await trx
          .insertInto('etapas')
          .values(etapaDeTeste(obraDaB))
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx.insertInto('etapas_historico').values({ etapa_id: etapa.id, de: 0, para: 30 }).execute();
        return etapa.id;
      },
      db,
    );
  });

  it('sem empresa definida, não aparece nenhuma etapa nem histórico', async () => {
    expect(await db.selectFrom('etapas').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('etapas_historico').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê as etapas nem o histórico da B', async () => {
    const vistos = await withCompany(
      ctxA,
      async (trx) => ({
        etapas: await trx.selectFrom('etapas').selectAll().execute(),
        historico: await trx.selectFrom('etapas_historico').selectAll().execute(),
      }),
      db,
    );
    expect(vistos.etapas.some((e) => e.id === etapaDaB)).toBe(false);
    expect(vistos.etapas.every((e) => e.empresa_id === empresaA)).toBe(true);
    expect(vistos.historico.some((h) => h.etapa_id === etapaDaB)).toBe(false);
  });

  it('a empresa A não cria etapa na obra da B, nem em nome da B', async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('etapas').values(etapaDeTeste(obraDaB)).execute(), db),
    ).rejects.toThrow(/etapas_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('etapas')
            .values({ ...etapaDeTeste(obraDaB), empresa_id: empresaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera nem arquiva a etapa da B', async () => {
    const resultado = await withCompany(
      ctxA,
      async (trx) => {
        const alterou = await trx
          .updateTable('etapas')
          .set({ percentual_concluido: 100 })
          .where('id', '=', etapaDaB)
          .executeTakeFirst();
        const arquivou = await trx
          .updateTable('etapas')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', etapaDaB)
          .executeTakeFirst();
        return { alterou: alterou.numUpdatedRows, arquivou: arquivou.numUpdatedRows };
      },
      db,
    );
    expect(resultado).toEqual({ alterou: 0n, arquivou: 0n });
  });

  it('a empresa A não grava histórico na etapa da B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas_historico').values({ etapa_id: etapaDaB, de: 30, para: 90 }).execute(),
        db,
      ),
    ).rejects.toThrow(/etapas_historico_etapa_da_empresa/);
  });

  it('a aplicação não apaga etapa, nem muda ou apaga o histórico, nem o próprio', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('etapas').where('id', '=', etapaDaB).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withCompany(ctxB, (trx) => trx.updateTable('etapas_historico').set({ para: 99 }).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('etapas_historico').execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('peso, percentual e mudança fora da regra são recusados pelo banco', async () => {
    for (const valores of [{ peso: 101 }, { peso: -1 }, { percentual_concluido: 101 }, { nome: '' }]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('etapas')
              .values({ ...etapaDeTeste(obraDaA), ...valores })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas_historico').values({ etapa_id: etapaDaA, de: 20, para: 20 }).execute(),
        db,
      ),
    ).rejects.toThrow(/etapas_historico_muda/);
  });
});

describe('despesa ligada a uma etapa (#105)', () => {
  const ctxB = { companyId: empresaB, userId: usuarioB };
  let etapaDaA = '';
  let etapaDeOutraObraDaA = '';
  let etapaDaB = '';
  let despesaDaA = '';

  function etapaNaObra(obraId: string, nome: string) {
    return { obra_id: obraId, nome, ordem: 0, peso: 10 };
  }

  beforeAll(async () => {
    ({ etapaDaA, etapaDeOutraObraDaA, despesaDaA } = await withCompany(
      ctxA,
      async (trx) => {
        const etapa = await trx
          .insertInto('etapas')
          .values(etapaNaObra(obraDaA, 'Alvenaria'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const outraObra = await trx
          .insertInto('obras')
          .values({ nome: 'Outra obra da A' })
          .returning('id')
          .executeTakeFirstOrThrow();
        const etapaDaOutra = await trx
          .insertInto('etapas')
          .values(etapaNaObra(outraObra.id, 'Cobertura'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const despesa = await trx
          .insertInto('lancamentos')
          .values(lancamentoDeTeste(obraDaA))
          .returning('id')
          .executeTakeFirstOrThrow();
        return { etapaDaA: etapa.id, etapaDeOutraObraDaA: etapaDaOutra.id, despesaDaA: despesa.id };
      },
      db,
    ));
    etapaDaB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('etapas')
            .values(etapaNaObra(obraDaB, 'Fundação'))
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  });

  it('a despesa aceita uma etapa da mesma obra, ou nenhuma', async () => {
    const gravadas = await withCompany(
      ctxA,
      async (trx) => {
        const comEtapa = await trx
          .insertInto('lancamentos')
          .values({ ...lancamentoDeTeste(obraDaA), etapa_id: etapaDaA })
          .returning('etapa_id')
          .executeTakeFirstOrThrow();
        const semEtapa = await trx
          .insertInto('lancamentos')
          .values(lancamentoDeTeste(obraDaA))
          .returning('etapa_id')
          .executeTakeFirstOrThrow();
        return [comEtapa.etapa_id, semEtapa.etapa_id];
      },
      db,
    );
    expect(gravadas).toEqual([etapaDaA, null]);
  });

  it('a despesa da A não aponta para a etapa da B, nem ao lançar nem ao editar', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaA), etapa_id: etapaDaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.updateTable('lancamentos').set({ etapa_id: etapaDaB }).where('id', '=', despesaDaA).execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
  });

  it('a despesa não aponta para a etapa de outra obra da mesma empresa', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...lancamentoDeTeste(obraDaA), etapa_id: etapaDeOutraObraDaA })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
  });

  it('receita com etapa é recusada pelo banco', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({
              ...lancamentoDeTeste(obraDaA),
              tipo: 'receita',
              categoria: 'parcela_caixa',
              etapa_id: etapaDaA,
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_so_em_despesa/);
  });

  it('arquivar a etapa não tira a etapa das despesas que ela já tem', async () => {
    const etapaDaDespesa = await withCompany(
      ctxA,
      async (trx) => {
        const etapa = await trx
          .insertInto('etapas')
          .values(etapaNaObra(obraDaA, 'Reboco'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const despesa = await trx
          .insertInto('lancamentos')
          .values({ ...lancamentoDeTeste(obraDaA), etapa_id: etapa.id })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .updateTable('etapas')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', etapa.id)
          .execute();
        const lida = await trx
          .selectFrom('lancamentos')
          .select('etapa_id')
          .where('id', '=', despesa.id)
          .executeTakeFirstOrThrow();
        return { esperada: etapa.id, lida: lida.etapa_id };
      },
      db,
    );
    expect(etapaDaDespesa.lida).toBe(etapaDaDespesa.esperada);
  });
});

describe('isolamento do diário de obra', () => {
  const ctxB = { companyId: empresaB, userId: usuarioB };
  let registroDaB = '';

  function diaDeTeste(obraId: string, data = '2026-12-15') {
    return { obra_id: obraId, data, clima: 'sol' as const, equipe: 6, servicos: 'Concretagem da laje' };
  }

  beforeAll(async () => {
    registroDaB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values(diaDeTeste(obraDaB))
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(
      ctxA,
      (trx) => trx.insertInto('diario_registros').values(diaDeTeste(obraDaA)).execute(),
      db,
    );
  });

  it('sem empresa definida, não aparece nenhum registro', async () => {
    expect(await db.selectFrom('diario_registros').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê os registros da B, mesmo sem WHERE e pelo id', async () => {
    const vistos = await withCompany(
      ctxA,
      (trx) => trx.selectFrom('diario_registros').selectAll().execute(),
      db,
    );
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.every((r) => r.empresa_id === empresaA)).toBe(true);
    expect(vistos.some((r) => r.id === registroDaB)).toBe(false);
  });

  it('a empresa A não registra na obra da B, nem em nome da B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('diario_registros').values(diaDeTeste(obraDaB, '2026-12-01')).execute(),
        db,
      ),
    ).rejects.toThrow(/diario_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values({ ...diaDeTeste(obraDaB, '2026-12-01'), empresa_id: empresaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera o registro da B, nem move o próprio para a B', async () => {
    const alterou = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('diario_registros')
          .set({ equipe: 0 })
          .where('id', '=', registroDaB)
          .executeTakeFirst(),
      db,
    );
    expect(alterou.numUpdatedRows).toBe(0n);
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.updateTable('diario_registros').set({ empresa_id: empresaB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security|diario_obra_da_empresa/);
  });

  it('a aplicação não apaga registro do diário, nem o próprio', async () => {
    await expect(
      withCompany(
        ctxB,
        (trx) => trx.deleteFrom('diario_registros').where('id', '=', registroDaB).execute(),
        db,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('o banco recusa um segundo registro da mesma obra no mesmo dia', async () => {
    await expect(
      withCompany(
        ctxB,
        (trx) => trx.insertInto('diario_registros').values(diaDeTeste(obraDaB)).execute(),
        db,
      ),
    ).rejects.toThrow(/diario_um_por_dia/);
  });

  it('clima, equipe e texto fora da regra são recusados pelo banco', async () => {
    const invalidos = [
      { clima: 'neve' as 'sol' },
      { equipe: -1 },
      { equipe: 1000 },
      { servicos: '' },
      { servicos: '   ' },
      { servicos: 'a'.repeat(501) },
    ];
    for (const [i, valores] of invalidos.entries()) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('diario_registros')
              .values({ ...diaDeTeste(obraDaA, `2026-10-${String(i + 1).padStart(2, '0')}`), ...valores })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });
});

describe('isolamento da equipe e de quem veio no dia (#73)', () => {
  const ctxB = { companyId: empresaB, userId: usuarioB };
  let pessoaDaA = '';
  let pessoaDaB = '';
  let registroDaA = '';
  let registroDaB = '';

  async function registro(ctx: typeof ctxA, obraId: string): Promise<string> {
    return (
      await withCompany(
        ctx,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values({ obra_id: obraId, data: '2026-11-20', clima: 'sol', equipe: 1, servicos: 'Reboco' })
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  }

  async function pessoa(ctx: typeof ctxA, nome: string): Promise<string> {
    return (
      await withCompany(
        ctx,
        (trx) =>
          trx
            .insertInto('equipe_pessoas')
            .values({ nome, funcao: 'Pedreiro' })
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  }

  beforeAll(async () => {
    pessoaDaA = await pessoa(ctxA, 'Pessoa da A');
    pessoaDaB = await pessoa(ctxB, 'Pessoa da B');
    registroDaA = await registro(ctxA, obraDaA);
    registroDaB = await registro(ctxB, obraDaB);
    await withCompany(
      ctxB,
      (trx) =>
        trx
          .insertInto('diario_presencas')
          .values({ registro_id: registroDaB, pessoa_id: pessoaDaB, funcao: 'Pedreiro' })
          .execute(),
      db,
    );
  });

  it('sem empresa definida, não aparece ninguém', async () => {
    expect(await db.selectFrom('equipe_pessoas').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('diario_presencas').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê a equipe nem quem veio na B, mesmo sem WHERE e pelo id', async () => {
    const vistos = await withCompany(
      ctxA,
      async (trx) => ({
        pessoas: await trx.selectFrom('equipe_pessoas').selectAll().execute(),
        presencas: await trx.selectFrom('diario_presencas').selectAll().execute(),
      }),
      db,
    );
    expect(vistos.pessoas.every((p) => p.empresa_id === empresaA)).toBe(true);
    expect(vistos.pessoas.some((p) => p.id === pessoaDaB)).toBe(false);
    expect(vistos.presencas.some((p) => p.registro_id === registroDaB)).toBe(false);
  });

  it('a empresa A não cadastra em nome da B, nem marca a pessoa da B ou no dia da B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('equipe_pessoas').values({ nome: 'X', funcao: 'Y', empresa_id: empresaB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_presencas')
            .values({ registro_id: registroDaA, pessoa_id: pessoaDaB, funcao: 'Pedreiro' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/diario_presencas_pessoa_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_presencas')
            .values({ registro_id: registroDaB, pessoa_id: pessoaDaA, funcao: 'Pedreiro' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/diario_presencas_registro_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_presencas')
            .values({
              registro_id: registroDaB,
              pessoa_id: pessoaDaB,
              funcao: 'Pedreiro',
              empresa_id: empresaB,
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não altera, não tira da equipe e não apaga quem veio na B', async () => {
    const r = await withCompany(
      ctxA,
      async (trx) => ({
        alterou: await trx
          .updateTable('equipe_pessoas')
          .set({ nome: 'Trocado', arquivada_em: new Date() })
          .where('id', '=', pessoaDaB)
          .executeTakeFirst(),
        apagou: await trx
          .deleteFrom('diario_presencas')
          .where('registro_id', '=', registroDaB)
          .executeTakeFirst(),
      }),
      db,
    );
    expect(r.alterou.numUpdatedRows).toBe(0n);
    expect(r.apagou.numDeletedRows).toBe(0n);
    const daB = await withCompany(
      ctxB,
      async (trx) => ({
        pessoa: await trx
          .selectFrom('equipe_pessoas')
          .selectAll()
          .where('id', '=', pessoaDaB)
          .executeTakeFirst(),
        presencas: await trx.selectFrom('diario_presencas').selectAll().execute(),
      }),
      db,
    );
    expect(daB.pessoa).toMatchObject({ nome: 'Pessoa da B', arquivada_em: null });
    expect(daB.presencas).toHaveLength(1);
  });

  it('a empresa A não move a própria pessoa para a B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .updateTable('equipe_pessoas')
            .set({ empresa_id: empresaB } as never)
            .execute(),
        db,
      ),
    ).rejects.toThrow(/permission denied|row-level security/);
  });

  it('a aplicação não apaga pessoa da equipe, nem a própria: tirar da equipe é arquivar', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('equipe_pessoas').where('id', '=', pessoaDaB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('nome e função vazios ou longos são recusados pelo banco', async () => {
    for (const valores of [
      { nome: '', funcao: 'Pedreiro' },
      { nome: '   ', funcao: 'Pedreiro' },
      { nome: 'a'.repeat(81), funcao: 'Pedreiro' },
      { nome: 'Ana', funcao: '' },
      { nome: 'Ana', funcao: 'f'.repeat(61) },
    ])
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('equipe_pessoas').values(valores).execute(), db),
      ).rejects.toThrow(/check constraint/);
  });
});

describe('regras do banco que protegem features futuras', () => {
  it('o login da aplicação não é superusuário, não tem BYPASSRLS e não é dono de tabelas', async () => {
    const papel = await sql<{ rolsuper: boolean; rolbypassrls: boolean }>`
      select rolsuper, rolbypassrls from pg_roles where rolname = current_user`.execute(db);
    expect(papel.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });

    const donas = await sql<{ tablename: string }>`
      select tablename from pg_tables where schemaname = 'public' and tableowner = current_user`.execute(db);
    expect(donas.rows).toEqual([]);
  });

  it('toda tabela com empresa_id tem RLS ligado e forçado', async () => {
    // Este teste pega a próxima tabela criada sem política. É ele que obriga
    // toda feature nova a seguir o padrão.
    const semRls = await sql<{ tabela: string }>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname not in ('sessoes')
        and not (c.relrowsecurity and c.relforcerowsecurity)`.execute(db);
    expect(semRls.rows).toEqual([]);
  });
});

describe('isolamento das fotos', () => {
  const ctxB = { companyId: empresaB, userId: usuarioB };
  let fotoDaB = '';

  function fotoDeTeste(obraId: string) {
    const chave = `f/${randomBytes(32).toString('base64url')}`;
    return {
      obra_id: obraId,
      chave,
      chave_miniatura: `${chave}-m`,
      tipo: 'image/jpeg' as const,
      tipo_miniatura: 'image/webp' as const,
      tamanho: 1000,
      tamanho_miniatura: 100,
      largura: 1600,
      altura: 1200,
    };
  }

  beforeAll(async () => {
    fotoDaB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx.insertInto('arquivos').values(fotoDeTeste(obraDaB)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(fotoDeTeste(obraDaA)).execute(), db);
  });

  it('sem empresa definida, não aparece nenhuma foto', async () => {
    expect(await db.selectFrom('arquivos').selectAll().execute()).toHaveLength(0);
  });

  it('a empresa A não vê as fotos da B, mesmo sem WHERE e pelo id', async () => {
    const vistas = await withCompany(ctxA, (trx) => trx.selectFrom('arquivos').selectAll().execute(), db);
    expect(vistas.length).toBeGreaterThan(0);
    expect(vistas.every((f) => f.empresa_id === empresaA)).toBe(true);
    expect(vistas.some((f) => f.id === fotoDaB)).toBe(false);
  });

  it('a empresa A não grava foto na obra da B, nem em nome da B', async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(fotoDeTeste(obraDaB)).execute(), db),
    ).rejects.toThrow(/arquivos_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('arquivos')
            .values({ ...fotoDeTeste(obraDaB), empresa_id: empresaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('a empresa A não exclui a foto da B', async () => {
    const r = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('arquivos')
          .set({ excluido_em: new Date() })
          .where('id', '=', fotoDaB)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
  });

  it('a empresa A não move a foto da B para outro dia (#72)', async () => {
    const r = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('arquivos')
          .set({ data_do_diario: '2026-01-01' })
          .where('id', '=', fotoDaB)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
  });

  it('a aplicação só muda as colunas de exclusão e o dia do diário, e não apaga a linha', async () => {
    for (const coluna of ['chave', 'obra_id', 'tipo', 'empresa_id', 'tamanho']) {
      await expect(
        withCompany(
          ctxB,
          (trx) =>
            sql`update arquivos set ${sql.ref(coluna)} = ${sql.ref(coluna)} where id = ${fotoDaB}`.execute(
              trx,
            ),
          db,
        ),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('arquivos').where('id', '=', fotoDaB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('a mesma chave não entra duas vezes, nem em outra empresa', async () => {
    const f = fotoDeTeste(obraDaA);
    await withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(f).execute(), db);
    await expect(
      withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('arquivos')
            .values({ ...f, obra_id: obraDaB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it('chave, tipo, tamanho e medidas fora da regra são recusados pelo banco', async () => {
    const invalidos = [
      { chave: 'empresa/123/foto.jpg' },
      { chave_miniatura: 'f/outra-m' },
      { tipo: 'image/svg+xml' as 'image/jpeg' },
      { tipo_miniatura: 'text/html' as 'image/webp' },
      { tamanho: 0 },
      { tamanho: 4194305 },
      { largura: 0 },
      { altura: 4097 },
    ];
    for (const valores of invalidos) {
      const base = fotoDeTeste(obraDaA);
      const linha = { ...base, ...valores };
      if (valores.chave) linha.chave_miniatura = `${valores.chave}-m`;
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(linha).execute(), db),
      ).rejects.toThrow(/check constraint/);
    }
  });
});
