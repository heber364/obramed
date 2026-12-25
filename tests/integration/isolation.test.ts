/**
 * Tests that PROVE isolation between companies. They connect with the same
 * login the application uses (DATABASE_URL) and use the same helpers
 * (withCompany/withUser). If any fails, the PR does not get in.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { withCompany, withUser } from '@/infra/postgres/context';

const db = createDb(process.env.DATABASE_URL!);

const companyA = randomUUID();
const companyB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();
let projectOfA = '';
let projectOfB = '';
let entryOfB = '';

async function createCompanyWithOwner(companyId: string, userId: string, name: string): Promise<string> {
  return withCompany(
    { companyId, userId },
    async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({ id: userId, email: `${userId}@teste.invalid`, nome: name, senha_hash: 'x' })
        .execute();
      await trx.insertInto('empresas').values({ id: companyId, nome: name }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: companyId, usuario_id: userId, papel: 'dono' })
        .execute();
      const project = await trx
        .insertInto('obras')
        .values({ nome: `Obra de ${name}` })
        .returning('id')
        .executeTakeFirstOrThrow();
      return project.id;
    },
    db,
  );
}

function testEntry(projectId: string) {
  return {
    obra_id: projectId,
    tipo: 'despesa' as const,
    categoria: 'material',
    valor_centavos: 1_480_00,
    data: '2026-12-10',
  };
}

beforeAll(async () => {
  projectOfA = await createCompanyWithOwner(companyA, userA, 'Empresa A');
  projectOfB = await createCompanyWithOwner(companyB, userB, 'Empresa B');
  const entry = await withCompany(
    { companyId: companyB, userId: userB },
    (trx) =>
      trx.insertInto('lancamentos').values(testEntry(projectOfB)).returning('id').executeTakeFirstOrThrow(),
    db,
  );
  entryOfB = entry.id;
});

afterAll(async () => {
  await db.destroy();
});

const ctxA = { companyId: companyA, userId: userA };

describe('isolation between companies', () => {
  it('with no company defined, the database returns nothing', async () => {
    const projects = await db.selectFrom('obras').selectAll().execute();
    const companies = await db.selectFrom('empresas').selectAll().execute();
    expect(projects).toHaveLength(0);
    expect(companies).toHaveLength(0);
  });

  it('company A sees only its own projects, even without WHERE', async () => {
    const projects = await withCompany(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    expect(projects.length).toBeGreaterThan(0);
    expect(projects.every((o) => o.empresa_id === companyA)).toBe(true);
  });

  it("company A cannot find B's project, not even by id", async () => {
    const project = await withCompany(
      ctxA,
      (trx) => trx.selectFrom('obras').selectAll().where('id', '=', projectOfB).executeTakeFirst(),
      db,
    );
    expect(project).toBeUndefined();
  });

  it('company A cannot write a project on behalf of B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('obras').values({ nome: 'invasão', empresa_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change or delete B's project", async () => {
    const result = await withCompany(
      ctxA,
      async (trx) => {
        const changed = await trx
          .updateTable('obras')
          .set({ nome: 'x' })
          .where('id', '=', projectOfB)
          .executeTakeFirst();
        const didErase = await trx.deleteFrom('obras').where('id', '=', projectOfB).executeTakeFirst();
        return { alterou: changed.numUpdatedRows, apagou: didErase.numDeletedRows };
      },
      db,
    );
    expect(result).toEqual({ alterou: 0n, apagou: 0n });
  });

  it('company A cannot move its own project to B', async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.updateTable('obras').set({ empresa_id: companyB }).execute(), db),
    ).rejects.toThrow(/row-level security/);
  });

  it('the context does not leak to the next transaction of the same connection', async () => {
    await withCompany(ctxA, (trx) => trx.selectFrom('obras').selectAll().execute(), db);
    const after = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
    expect(after.rows[0]?.empresa ?? null).toBeNull();
  });

  it('the user sees their own memberships at login, and not those of others', async () => {
    const members = await withUser(userA, (trx) => trx.selectFrom('membros').selectAll().execute(), db);
    expect(members.map((m) => m.empresa_id)).toEqual([companyA]);
  });

  it('the application cannot turn RLS off', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`set local row_security = off`.execute(trx);
        await trx.selectFrom('obras').selectAll().execute();
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('isolation of entries (income and expenses)', () => {
  it('with no company defined, no entry shows up', async () => {
    expect(await db.selectFrom('lancamentos').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's entries, even without WHERE and by id", async () => {
    const seen = await withCompany(ctxA, (trx) => trx.selectFrom('lancamentos').selectAll().execute(), db);
    expect(seen.every((l) => l.empresa_id === companyA)).toBe(true);
    expect(seen.some((l) => l.id === entryOfB)).toBe(false);
  });

  it("company A cannot record in B's project", async () => {
    // The entry stays with company A (default current_company()), but the
    // composite foreign key requires the project to belong to the same company.
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('lancamentos').values(testEntry(projectOfB)).execute(), db),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('company A cannot write an entry on behalf of B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...testEntry(projectOfB), empresa_id: companyB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change or delete B's entry", async () => {
    const result = await withCompany(
      ctxA,
      async (trx) => {
        const changed = await trx
          .updateTable('lancamentos')
          .set({ valor_centavos: 1 })
          .where('id', '=', entryOfB)
          .executeTakeFirst();
        const deleted = await trx
          .updateTable('lancamentos')
          .set({ excluido_em: sql<Date>`now()` })
          .where('id', '=', entryOfB)
          .executeTakeFirst();
        return { alterou: changed.numUpdatedRows, excluiu: deleted.numUpdatedRows };
      },
      db,
    );
    expect(result).toEqual({ alterou: 0n, excluiu: 0n });
  });

  it('the application does not really delete an entry, not even its own', async () => {
    const ctxB = { companyId: companyB, userId: userB };
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('lancamentos').where('id', '=', entryOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('deleting a project with entries gives an error, instead of taking the money along', async () => {
    const ctxB = { companyId: companyB, userId: userB };
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('obras').where('id', '=', projectOfB).execute(), db),
    ).rejects.toThrow(/lancamentos_obra_da_empresa/);
  });

  it('zero, negative or above-ceiling amount is refused by the database', async () => {
    for (const valor_centavos of [0, -100, 1_000_000_000]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('lancamentos')
              .values({ ...testEntry(projectOfA), valor_centavos })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it('an income category does not enter as an expense', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...testEntry(projectOfA), categoria: 'parcela_caixa' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_categoria_do_tipo/);
  });
});

describe('isolation of stages and progress history', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let stageOfA = '';
  let stageOfB = '';

  function testStage(projectId: string, name = 'Fundação') {
    return { obra_id: projectId, nome: name, ordem: 0, peso: 10 };
  }

  beforeAll(async () => {
    stageOfA = (
      await withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas').values(testStage(projectOfA)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    stageOfB = await withCompany(
      ctxB,
      async (trx) => {
        const stage = await trx
          .insertInto('etapas')
          .values(testStage(projectOfB))
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx.insertInto('etapas_historico').values({ etapa_id: stage.id, de: 0, para: 30 }).execute();
        return stage.id;
      },
      db,
    );
  });

  it('with no company defined, no stage or history shows up', async () => {
    expect(await db.selectFrom('etapas').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('etapas_historico').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's stages or history", async () => {
    const seen = await withCompany(
      ctxA,
      async (trx) => ({
        etapas: await trx.selectFrom('etapas').selectAll().execute(),
        historico: await trx.selectFrom('etapas_historico').selectAll().execute(),
      }),
      db,
    );
    expect(seen.etapas.some((e) => e.id === stageOfB)).toBe(false);
    expect(seen.etapas.every((e) => e.empresa_id === companyA)).toBe(true);
    expect(seen.historico.some((h) => h.etapa_id === stageOfB)).toBe(false);
  });

  it("company A cannot create a stage in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('etapas').values(testStage(projectOfB)).execute(), db),
    ).rejects.toThrow(/etapas_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('etapas')
            .values({ ...testStage(projectOfB), empresa_id: companyB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change or archive B's stage", async () => {
    const result = await withCompany(
      ctxA,
      async (trx) => {
        const changed = await trx
          .updateTable('etapas')
          .set({ percentual_concluido: 100 })
          .where('id', '=', stageOfB)
          .executeTakeFirst();
        const archived = await trx
          .updateTable('etapas')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', stageOfB)
          .executeTakeFirst();
        return { alterou: changed.numUpdatedRows, arquivou: archived.numUpdatedRows };
      },
      db,
    );
    expect(result).toEqual({ alterou: 0n, arquivou: 0n });
  });

  it("company A cannot write history on B's stage", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas_historico').values({ etapa_id: stageOfB, de: 30, para: 90 }).execute(),
        db,
      ),
    ).rejects.toThrow(/etapas_historico_etapa_da_empresa/);
  });

  it('the application does not delete a stage, nor change or delete history, not even its own', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('etapas').where('id', '=', stageOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withCompany(ctxB, (trx) => trx.updateTable('etapas_historico').set({ para: 99 }).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('etapas_historico').execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('weight, percentage and change outside the rule are refused by the database', async () => {
    for (const values of [{ peso: 101 }, { peso: -1 }, { percentual_concluido: 101 }, { nome: '' }]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('etapas')
              .values({ ...testStage(projectOfA), ...values })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('etapas_historico').values({ etapa_id: stageOfA, de: 20, para: 20 }).execute(),
        db,
      ),
    ).rejects.toThrow(/etapas_historico_muda/);
  });
});

describe('expense tied to a stage (issue 105)', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let stageOfA = '';
  let stageOfAOtherProject = '';
  let stageOfB = '';
  let expenseOfA = '';

  function stageInProject(projectId: string, name: string) {
    return { obra_id: projectId, nome: name, ordem: 0, peso: 10 };
  }

  beforeAll(async () => {
    ({
      etapaDaA: stageOfA,
      etapaDeOutraObraDaA: stageOfAOtherProject,
      despesaDaA: expenseOfA,
    } = await withCompany(
      ctxA,
      async (trx) => {
        const stage = await trx
          .insertInto('etapas')
          .values(stageInProject(projectOfA, 'Alvenaria'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const otherProject = await trx
          .insertInto('obras')
          .values({ nome: 'Outra obra da A' })
          .returning('id')
          .executeTakeFirstOrThrow();
        const otherStage = await trx
          .insertInto('etapas')
          .values(stageInProject(otherProject.id, 'Cobertura'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const expense = await trx
          .insertInto('lancamentos')
          .values(testEntry(projectOfA))
          .returning('id')
          .executeTakeFirstOrThrow();
        return { etapaDaA: stage.id, etapaDeOutraObraDaA: otherStage.id, despesaDaA: expense.id };
      },
      db,
    ));
    stageOfB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('etapas')
            .values(stageInProject(projectOfB, 'Fundação'))
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  });

  it('the expense accepts a stage of the same project, or none', async () => {
    const saved = await withCompany(
      ctxA,
      async (trx) => {
        const withStage = await trx
          .insertInto('lancamentos')
          .values({ ...testEntry(projectOfA), etapa_id: stageOfA })
          .returning('etapa_id')
          .executeTakeFirstOrThrow();
        const withoutStage = await trx
          .insertInto('lancamentos')
          .values(testEntry(projectOfA))
          .returning('etapa_id')
          .executeTakeFirstOrThrow();
        return [withStage.etapa_id, withoutStage.etapa_id];
      },
      db,
    );
    expect(saved).toEqual([stageOfA, null]);
  });

  it("A's expense does not point to B's stage, neither when recording nor when editing", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...testEntry(projectOfA), etapa_id: stageOfB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.updateTable('lancamentos').set({ etapa_id: stageOfB }).where('id', '=', expenseOfA).execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
  });

  it('the expense does not point to the stage of another project of the same company', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({ ...testEntry(projectOfA), etapa_id: stageOfAOtherProject })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_da_obra/);
  });

  it('income with a stage is refused by the database', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('lancamentos')
            .values({
              ...testEntry(projectOfA),
              tipo: 'receita',
              categoria: 'parcela_caixa',
              etapa_id: stageOfA,
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/lancamentos_etapa_so_em_despesa/);
  });

  it('archiving the stage does not take the stage off the expenses that already have it', async () => {
    const expenseStage = await withCompany(
      ctxA,
      async (trx) => {
        const stage = await trx
          .insertInto('etapas')
          .values(stageInProject(projectOfA, 'Reboco'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const expense = await trx
          .insertInto('lancamentos')
          .values({ ...testEntry(projectOfA), etapa_id: stage.id })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .updateTable('etapas')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', stage.id)
          .execute();
        const readOne = await trx
          .selectFrom('lancamentos')
          .select('etapa_id')
          .where('id', '=', expense.id)
          .executeTakeFirstOrThrow();
        return { esperada: stage.id, lida: readOne.etapa_id };
      },
      db,
    );
    expect(expenseStage.lida).toBe(expenseStage.esperada);
  });
});

describe('isolation of the project diary', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let recordOfB = '';

  function testDay(projectId: string, data = '2026-12-15') {
    return { obra_id: projectId, data, clima: 'sol' as const, equipe: 6, servicos: 'Concretagem da laje' };
  }

  beforeAll(async () => {
    recordOfB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values(testDay(projectOfB))
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(
      ctxA,
      (trx) => trx.insertInto('diario_registros').values(testDay(projectOfA)).execute(),
      db,
    );
  });

  it('with no company defined, no entry shows up', async () => {
    expect(await db.selectFrom('diario_registros').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's entries, even without WHERE and by id", async () => {
    const seen = await withCompany(
      ctxA,
      (trx) => trx.selectFrom('diario_registros').selectAll().execute(),
      db,
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.empresa_id === companyA)).toBe(true);
    expect(seen.some((r) => r.id === recordOfB)).toBe(false);
  });

  it("company A cannot record in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('diario_registros').values(testDay(projectOfB, '2026-12-01')).execute(),
        db,
      ),
    ).rejects.toThrow(/diario_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values({ ...testDay(projectOfB, '2026-12-01'), empresa_id: companyB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change B's entry, nor move its own to B", async () => {
    const changed = await withCompany(
      ctxA,
      (trx) =>
        trx.updateTable('diario_registros').set({ equipe: 0 }).where('id', '=', recordOfB).executeTakeFirst(),
      db,
    );
    expect(changed.numUpdatedRows).toBe(0n);
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.updateTable('diario_registros').set({ empresa_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security|diario_obra_da_empresa/);
  });

  it('the application does not delete a diary entry, not even its own', async () => {
    await expect(
      withCompany(
        ctxB,
        (trx) => trx.deleteFrom('diario_registros').where('id', '=', recordOfB).execute(),
        db,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('the database refuses a second entry of the same project on the same day', async () => {
    await expect(
      withCompany(
        ctxB,
        (trx) => trx.insertInto('diario_registros').values(testDay(projectOfB)).execute(),
        db,
      ),
    ).rejects.toThrow(/diario_um_por_dia/);
  });

  it('weather, crew and text outside the rule are refused by the database', async () => {
    const invalid = [
      { clima: 'neve' as 'sol' },
      { equipe: -1 },
      { equipe: 1000 },
      { servicos: '' },
      { servicos: '   ' },
      { servicos: 'a'.repeat(501) },
    ];
    for (const [i, values] of invalid.entries()) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('diario_registros')
              .values({ ...testDay(projectOfA, `2026-10-${String(i + 1).padStart(2, '0')}`), ...values })
              .execute(),
          db,
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });
});

describe('isolation of the crew and who came on the day (issue 73)', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let personOfA = '';
  let personOfB = '';
  let recordOfA = '';
  let recordOfB = '';

  async function diaryEntry(ctx: typeof ctxA, projectId: string): Promise<string> {
    return (
      await withCompany(
        ctx,
        (trx) =>
          trx
            .insertInto('diario_registros')
            .values({ obra_id: projectId, data: '2026-11-20', clima: 'sol', equipe: 1, servicos: 'Reboco' })
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  }

  async function person(ctx: typeof ctxA, name: string): Promise<string> {
    return (
      await withCompany(
        ctx,
        (trx) =>
          trx
            .insertInto('equipe_pessoas')
            .values({ nome: name, funcao: 'Pedreiro' })
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
  }

  beforeAll(async () => {
    personOfA = await person(ctxA, 'Pessoa da A');
    personOfB = await person(ctxB, 'Pessoa da B');
    recordOfA = await diaryEntry(ctxA, projectOfA);
    recordOfB = await diaryEntry(ctxB, projectOfB);
    await withCompany(
      ctxB,
      (trx) =>
        trx
          .insertInto('diario_presencas')
          .values({ registro_id: recordOfB, pessoa_id: personOfB, funcao: 'Pedreiro' })
          .execute(),
      db,
    );
  });

  it('with no company defined, nobody shows up', async () => {
    expect(await db.selectFrom('equipe_pessoas').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('diario_presencas').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's crew or who came, even without WHERE and by id", async () => {
    const seen = await withCompany(
      ctxA,
      async (trx) => ({
        pessoas: await trx.selectFrom('equipe_pessoas').selectAll().execute(),
        presencas: await trx.selectFrom('diario_presencas').selectAll().execute(),
      }),
      db,
    );
    expect(seen.pessoas.every((p) => p.empresa_id === companyA)).toBe(true);
    expect(seen.pessoas.some((p) => p.id === personOfB)).toBe(false);
    expect(seen.presencas.some((p) => p.registro_id === recordOfB)).toBe(false);
  });

  it("company A cannot register on behalf of B, nor mark B's person or on B's day", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('equipe_pessoas').values({ nome: 'X', funcao: 'Y', empresa_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diario_presencas')
            .values({ registro_id: recordOfA, pessoa_id: personOfB, funcao: 'Pedreiro' })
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
            .values({ registro_id: recordOfB, pessoa_id: personOfA, funcao: 'Pedreiro' })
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
              registro_id: recordOfB,
              pessoa_id: personOfB,
              funcao: 'Pedreiro',
              empresa_id: companyB,
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('company A cannot change, remove from the crew or delete who came at B', async () => {
    const r = await withCompany(
      ctxA,
      async (trx) => ({
        alterou: await trx
          .updateTable('equipe_pessoas')
          .set({ nome: 'Trocado', arquivada_em: new Date() })
          .where('id', '=', personOfB)
          .executeTakeFirst(),
        apagou: await trx
          .deleteFrom('diario_presencas')
          .where('registro_id', '=', recordOfB)
          .executeTakeFirst(),
      }),
      db,
    );
    expect(r.alterou.numUpdatedRows).toBe(0n);
    expect(r.apagou.numDeletedRows).toBe(0n);
    const ofB = await withCompany(
      ctxB,
      async (trx) => ({
        pessoa: await trx
          .selectFrom('equipe_pessoas')
          .selectAll()
          .where('id', '=', personOfB)
          .executeTakeFirst(),
        presencas: await trx.selectFrom('diario_presencas').selectAll().execute(),
      }),
      db,
    );
    expect(ofB.pessoa).toMatchObject({ nome: 'Pessoa da B', arquivada_em: null });
    expect(ofB.presencas).toHaveLength(1);
  });

  it('company A cannot move its own person to B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .updateTable('equipe_pessoas')
            .set({ empresa_id: companyB } as never)
            .execute(),
        db,
      ),
    ).rejects.toThrow(/permission denied|row-level security/);
  });

  it('the application does not delete a crew person, not even its own: removing from the crew is archiving', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('equipe_pessoas').where('id', '=', personOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('empty or long name and role are refused by the database', async () => {
    for (const values of [
      { nome: '', funcao: 'Pedreiro' },
      { nome: '   ', funcao: 'Pedreiro' },
      { nome: 'a'.repeat(81), funcao: 'Pedreiro' },
      { nome: 'Ana', funcao: '' },
      { nome: 'Ana', funcao: 'f'.repeat(61) },
    ])
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('equipe_pessoas').values(values).execute(), db),
      ).rejects.toThrow(/check constraint/);
  });
});

describe('database rules that protect future features', () => {
  it('the application login is not a superuser, has no BYPASSRLS and does not own tables', async () => {
    const dbRole = await sql<{ rolsuper: boolean; rolbypassrls: boolean }>`
      select rolsuper, rolbypassrls from pg_roles where rolname = current_user`.execute(db);
    expect(dbRole.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });

    const ownersF = await sql<{ tablename: string }>`
      select tablename from pg_tables where schemaname = 'public' and tableowner = current_user`.execute(db);
    expect(ownersF.rows).toEqual([]);
  });

  it('every table with empresa_id has RLS on and forced', async () => {
    // This test catches the next table created without a policy. It is what forces
    // every new feature to follow the pattern.
    const withoutRls = await sql<{ tabela: string }>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname not in ('sessoes')
        and not (c.relrowsecurity and c.relforcerowsecurity)`.execute(db);
    expect(withoutRls.rows).toEqual([]);
  });
});

describe('isolation of photos', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let photoOfB = '';

  function testPhoto(projectId: string) {
    const key = `f/${randomBytes(32).toString('base64url')}`;
    return {
      obra_id: projectId,
      chave: key,
      chave_miniatura: `${key}-m`,
      tipo: 'image/jpeg' as const,
      tipo_miniatura: 'image/webp' as const,
      tamanho: 1000,
      tamanho_miniatura: 100,
      largura: 1600,
      altura: 1200,
    };
  }

  beforeAll(async () => {
    photoOfB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx.insertInto('arquivos').values(testPhoto(projectOfB)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(testPhoto(projectOfA)).execute(), db);
  });

  it('with no company defined, no photo shows up', async () => {
    expect(await db.selectFrom('arquivos').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's photos, even without WHERE and by id", async () => {
    const views = await withCompany(ctxA, (trx) => trx.selectFrom('arquivos').selectAll().execute(), db);
    expect(views.length).toBeGreaterThan(0);
    expect(views.every((f) => f.empresa_id === companyA)).toBe(true);
    expect(views.some((f) => f.id === photoOfB)).toBe(false);
  });

  it("company A cannot write a photo in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(testPhoto(projectOfB)).execute(), db),
    ).rejects.toThrow(/arquivos_obra_da_empresa/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('arquivos')
            .values({ ...testPhoto(projectOfB), empresa_id: companyB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot delete B's photo", async () => {
    const r = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('arquivos')
          .set({ excluido_em: new Date() })
          .where('id', '=', photoOfB)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
  });

  it("company A cannot move B's photo to another day (issue 72)", async () => {
    const r = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('arquivos')
          .set({ data_do_diario: '2026-01-01' })
          .where('id', '=', photoOfB)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
  });

  it('the application only changes the deletion columns and the diary day, and does not delete the row', async () => {
    for (const column of ['chave', 'obra_id', 'tipo', 'empresa_id', 'tamanho']) {
      await expect(
        withCompany(
          ctxB,
          (trx) =>
            sql`update arquivos set ${sql.ref(column)} = ${sql.ref(column)} where id = ${photoOfB}`.execute(
              trx,
            ),
          db,
        ),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('arquivos').where('id', '=', photoOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('the same key does not enter twice, not even in another company', async () => {
    const f = testPhoto(projectOfA);
    await withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(f).execute(), db);
    await expect(
      withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('arquivos')
            .values({ ...f, obra_id: projectOfB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it('key, type, size and measures outside the rule are refused by the database', async () => {
    const invalid = [
      { chave: 'empresa/123/foto.jpg' },
      { chave_miniatura: 'f/outra-m' },
      { tipo: 'image/svg+xml' as 'image/jpeg' },
      { tipo_miniatura: 'text/html' as 'image/webp' },
      { tamanho: 0 },
      { tamanho: 4194305 },
      { largura: 0 },
      { altura: 4097 },
    ];
    for (const values of invalid) {
      const base = testPhoto(projectOfA);
      const row = { ...base, ...values };
      if (values.chave) row.chave_miniatura = `${values.chave}-m`;
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('arquivos').values(row).execute(), db),
      ).rejects.toThrow(/check constraint/);
    }
  });
});
