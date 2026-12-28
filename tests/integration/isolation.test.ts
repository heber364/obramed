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
        .insertInto('users')
        .values({ id: userId, email: `${userId}@teste.invalid`, name: name, password_hash: 'x' })
        .execute();
      await trx.insertInto('companies').values({ id: companyId, name: name }).execute();
      await trx
        .insertInto('members')
        .values({ company_id: companyId, user_id: userId, role: 'dono' })
        .execute();
      const project = await trx
        .insertInto('projects')
        .values({ name: `Obra de ${name}` })
        .returning('id')
        .executeTakeFirstOrThrow();
      return project.id;
    },
    db,
  );
}

function testEntry(projectId: string) {
  return {
    project_id: projectId,
    kind: 'despesa' as const,
    category: 'material',
    amount_cents: 1_480_00,
    entry_date: '2026-12-10',
  };
}

beforeAll(async () => {
  projectOfA = await createCompanyWithOwner(companyA, userA, 'Empresa A');
  projectOfB = await createCompanyWithOwner(companyB, userB, 'Empresa B');
  const entry = await withCompany(
    { companyId: companyB, userId: userB },
    (trx) =>
      trx.insertInto('entries').values(testEntry(projectOfB)).returning('id').executeTakeFirstOrThrow(),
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
    const projects = await db.selectFrom('projects').selectAll().execute();
    const companies = await db.selectFrom('companies').selectAll().execute();
    expect(projects).toHaveLength(0);
    expect(companies).toHaveLength(0);
  });

  it('company A sees only its own projects, even without WHERE', async () => {
    const projects = await withCompany(ctxA, (trx) => trx.selectFrom('projects').selectAll().execute(), db);
    expect(projects.length).toBeGreaterThan(0);
    expect(projects.every((o) => o.company_id === companyA)).toBe(true);
  });

  it("company A cannot find B's project, not even by id", async () => {
    const project = await withCompany(
      ctxA,
      (trx) => trx.selectFrom('projects').selectAll().where('id', '=', projectOfB).executeTakeFirst(),
      db,
    );
    expect(project).toBeUndefined();
  });

  it('company A cannot write a project on behalf of B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('projects').values({ name: 'invasão', company_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change or delete B's project", async () => {
    const result = await withCompany(
      ctxA,
      async (trx) => {
        const changed = await trx
          .updateTable('projects')
          .set({ name: 'x' })
          .where('id', '=', projectOfB)
          .executeTakeFirst();
        const didErase = await trx.deleteFrom('projects').where('id', '=', projectOfB).executeTakeFirst();
        return { alterou: changed.numUpdatedRows, apagou: didErase.numDeletedRows };
      },
      db,
    );
    expect(result).toEqual({ alterou: 0n, apagou: 0n });
  });

  it('company A cannot move its own project to B', async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.updateTable('projects').set({ company_id: companyB }).execute(), db),
    ).rejects.toThrow(/row-level security/);
  });

  it('the context does not leak to the next transaction of the same connection', async () => {
    await withCompany(ctxA, (trx) => trx.selectFrom('projects').selectAll().execute(), db);
    const after = await sql<{ empresa: string | null }>`select current_company_id() as empresa`.execute(db);
    expect(after.rows[0]?.empresa ?? null).toBeNull();
  });

  it('the user sees their own memberships at login, and not those of others', async () => {
    const members = await withUser(userA, (trx) => trx.selectFrom('members').selectAll().execute(), db);
    expect(members.map((m) => m.company_id)).toEqual([companyA]);
  });

  it('the application cannot turn RLS off', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`set local row_security = off`.execute(trx);
        await trx.selectFrom('projects').selectAll().execute();
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('isolation of entries (income and expenses)', () => {
  it('with no company defined, no entry shows up', async () => {
    expect(await db.selectFrom('entries').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's entries, even without WHERE and by id", async () => {
    const seen = await withCompany(ctxA, (trx) => trx.selectFrom('entries').selectAll().execute(), db);
    expect(seen.every((l) => l.company_id === companyA)).toBe(true);
    expect(seen.some((l) => l.id === entryOfB)).toBe(false);
  });

  it("company A cannot record in B's project", async () => {
    // The entry stays with company A (default current_company()), but the
    // composite foreign key requires the project to belong to the same company.
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('entries').values(testEntry(projectOfB)).execute(), db),
    ).rejects.toThrow(/entries_project_in_company/);
  });

  it('company A cannot write an entry on behalf of B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('entries')
            .values({ ...testEntry(projectOfB), company_id: companyB })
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
          .updateTable('entries')
          .set({ amount_cents: 1 })
          .where('id', '=', entryOfB)
          .executeTakeFirst();
        const deleted = await trx
          .updateTable('entries')
          .set({ deleted_at: sql<Date>`now()` })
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
      withCompany(ctxB, (trx) => trx.deleteFrom('entries').where('id', '=', entryOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('deleting a project with entries gives an error, instead of taking the money along', async () => {
    const ctxB = { companyId: companyB, userId: userB };
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('projects').where('id', '=', projectOfB).execute(), db),
    ).rejects.toThrow(/entries_project_in_company/);
  });

  it('zero, negative or above-ceiling amount is refused by the database', async () => {
    for (const amount_cents of [0, -100, 1_000_000_000]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('entries')
              .values({ ...testEntry(projectOfA), amount_cents })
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
            .insertInto('entries')
            .values({ ...testEntry(projectOfA), category: 'parcela_caixa' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/entries_category_by_kind/);
  });
});

describe('isolation of stages and progress history', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let stageOfA = '';
  let stageOfB = '';

  function testStage(projectId: string, name = 'Fundação') {
    return { project_id: projectId, name: name, position: 0, weight: 10 };
  }

  beforeAll(async () => {
    stageOfA = (
      await withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('stages').values(testStage(projectOfA)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    stageOfB = await withCompany(
      ctxB,
      async (trx) => {
        const stage = await trx
          .insertInto('stages')
          .values(testStage(projectOfB))
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('stage_history')
          .values({ stage_id: stage.id, from_percent: 0, to_percent: 30 })
          .execute();
        return stage.id;
      },
      db,
    );
  });

  it('with no company defined, no stage or history shows up', async () => {
    expect(await db.selectFrom('stages').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('stage_history').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's stages or history", async () => {
    const seen = await withCompany(
      ctxA,
      async (trx) => ({
        etapas: await trx.selectFrom('stages').selectAll().execute(),
        historico: await trx.selectFrom('stage_history').selectAll().execute(),
      }),
      db,
    );
    expect(seen.etapas.some((e) => e.id === stageOfB)).toBe(false);
    expect(seen.etapas.every((e) => e.company_id === companyA)).toBe(true);
    expect(seen.historico.some((h) => h.stage_id === stageOfB)).toBe(false);
  });

  it("company A cannot create a stage in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('stages').values(testStage(projectOfB)).execute(), db),
    ).rejects.toThrow(/stages_project_in_company/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('stages')
            .values({ ...testStage(projectOfB), company_id: companyB })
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
          .updateTable('stages')
          .set({ percent_done: 100 })
          .where('id', '=', stageOfB)
          .executeTakeFirst();
        const archived = await trx
          .updateTable('stages')
          .set({ archived_at: sql<Date>`now()` })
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
          trx
            .insertInto('stage_history')
            .values({ stage_id: stageOfB, from_percent: 30, to_percent: 90 })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/stage_history_stage_in_company/);
  });

  it('the application does not delete a stage, nor change or delete history, not even its own', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('stages').where('id', '=', stageOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withCompany(ctxB, (trx) => trx.updateTable('stage_history').set({ to_percent: 99 }).execute(), db),
    ).rejects.toThrow(/permission denied/);
    await expect(withCompany(ctxB, (trx) => trx.deleteFrom('stage_history').execute(), db)).rejects.toThrow(
      /permission denied/,
    );
  });

  it('weight, percentage and change outside the rule are refused by the database', async () => {
    for (const values of [{ weight: 101 }, { weight: -1 }, { percent_done: 101 }, { name: '' }]) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('stages')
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
          trx
            .insertInto('stage_history')
            .values({ stage_id: stageOfA, from_percent: 20, to_percent: 20 })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/stage_history_changes/);
  });
});

describe('expense tied to a stage (issue 105)', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let stageOfA = '';
  let stageOfAOtherProject = '';
  let stageOfB = '';
  let expenseOfA = '';

  function stageInProject(projectId: string, name: string) {
    return { project_id: projectId, name: name, position: 0, weight: 10 };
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
          .insertInto('stages')
          .values(stageInProject(projectOfA, 'Alvenaria'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const otherProject = await trx
          .insertInto('projects')
          .values({ name: 'Outra obra da A' })
          .returning('id')
          .executeTakeFirstOrThrow();
        const otherStage = await trx
          .insertInto('stages')
          .values(stageInProject(otherProject.id, 'Cobertura'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const expense = await trx
          .insertInto('entries')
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
            .insertInto('stages')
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
          .insertInto('entries')
          .values({ ...testEntry(projectOfA), stage_id: stageOfA })
          .returning('stage_id')
          .executeTakeFirstOrThrow();
        const withoutStage = await trx
          .insertInto('entries')
          .values(testEntry(projectOfA))
          .returning('stage_id')
          .executeTakeFirstOrThrow();
        return [withStage.stage_id, withoutStage.stage_id];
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
            .insertInto('entries')
            .values({ ...testEntry(projectOfA), stage_id: stageOfB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/entries_stage_in_project/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.updateTable('entries').set({ stage_id: stageOfB }).where('id', '=', expenseOfA).execute(),
        db,
      ),
    ).rejects.toThrow(/entries_stage_in_project/);
  });

  it('the expense does not point to the stage of another project of the same company', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('entries')
            .values({ ...testEntry(projectOfA), stage_id: stageOfAOtherProject })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/entries_stage_in_project/);
  });

  it('income with a stage is refused by the database', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('entries')
            .values({
              ...testEntry(projectOfA),
              kind: 'receita',
              category: 'parcela_caixa',
              stage_id: stageOfA,
            })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/entries_stage_only_on_expense/);
  });

  it('archiving the stage does not take the stage off the expenses that already have it', async () => {
    const expenseStage = await withCompany(
      ctxA,
      async (trx) => {
        const stage = await trx
          .insertInto('stages')
          .values(stageInProject(projectOfA, 'Reboco'))
          .returning('id')
          .executeTakeFirstOrThrow();
        const expense = await trx
          .insertInto('entries')
          .values({ ...testEntry(projectOfA), stage_id: stage.id })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .updateTable('stages')
          .set({ archived_at: sql<Date>`now()` })
          .where('id', '=', stage.id)
          .execute();
        const readOne = await trx
          .selectFrom('entries')
          .select('stage_id')
          .where('id', '=', expense.id)
          .executeTakeFirstOrThrow();
        return { esperada: stage.id, lida: readOne.stage_id };
      },
      db,
    );
    expect(expenseStage.lida).toBe(expenseStage.esperada);
  });
});

describe('isolation of the project diary', () => {
  const ctxB = { companyId: companyB, userId: userB };
  let recordOfB = '';

  function testDay(projectId: string, entryDate = '2026-12-15') {
    return {
      project_id: projectId,
      entry_date: entryDate,
      weather: 'sol' as const,
      crew_count: 6,
      work_done: 'Concretagem da laje',
    };
  }

  beforeAll(async () => {
    recordOfB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('diary_entries')
            .values(testDay(projectOfB))
            .returning('id')
            .executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(
      ctxA,
      (trx) => trx.insertInto('diary_entries').values(testDay(projectOfA)).execute(),
      db,
    );
  });

  it('with no company defined, no entry shows up', async () => {
    expect(await db.selectFrom('diary_entries').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's entries, even without WHERE and by id", async () => {
    const seen = await withCompany(ctxA, (trx) => trx.selectFrom('diary_entries').selectAll().execute(), db);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.company_id === companyA)).toBe(true);
    expect(seen.some((r) => r.id === recordOfB)).toBe(false);
  });

  it("company A cannot record in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.insertInto('diary_entries').values(testDay(projectOfB, '2026-12-01')).execute(),
        db,
      ),
    ).rejects.toThrow(/diary_entries_project_in_company/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diary_entries')
            .values({ ...testDay(projectOfB, '2026-12-01'), company_id: companyB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("company A cannot change B's entry, nor move its own to B", async () => {
    const changed = await withCompany(
      ctxA,
      (trx) =>
        trx
          .updateTable('diary_entries')
          .set({ crew_count: 0 })
          .where('id', '=', recordOfB)
          .executeTakeFirst(),
      db,
    );
    expect(changed.numUpdatedRows).toBe(0n);
    await expect(
      withCompany(
        ctxA,
        (trx) => trx.updateTable('diary_entries').set({ company_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security|diary_entries_project_in_company/);
  });

  it('the application does not delete a diary entry, not even its own', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('diary_entries').where('id', '=', recordOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('the database refuses a second entry of the same project on the same day', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.insertInto('diary_entries').values(testDay(projectOfB)).execute(), db),
    ).rejects.toThrow(/diary_one_per_day/);
  });

  it('weather, crew and text outside the rule are refused by the database', async () => {
    const invalid = [
      { weather: 'neve' as 'sol' },
      { crew_count: -1 },
      { crew_count: 1000 },
      { work_done: '' },
      { work_done: '   ' },
      { work_done: 'a'.repeat(501) },
    ];
    for (const [i, values] of invalid.entries()) {
      await expect(
        withCompany(
          ctxA,
          (trx) =>
            trx
              .insertInto('diary_entries')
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
            .insertInto('diary_entries')
            .values({
              project_id: projectId,
              entry_date: '2026-11-20',
              weather: 'sol',
              crew_count: 1,
              work_done: 'Reboco',
            })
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
            .insertInto('crew_members')
            .values({ name: name, job_role: 'Pedreiro' })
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
          .insertInto('diary_attendance')
          .values({ diary_entry_id: recordOfB, crew_member_id: personOfB, job_role: 'Pedreiro' })
          .execute(),
      db,
    );
  });

  it('with no company defined, nobody shows up', async () => {
    expect(await db.selectFrom('crew_members').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('diary_attendance').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's crew or who came, even without WHERE and by id", async () => {
    const seen = await withCompany(
      ctxA,
      async (trx) => ({
        pessoas: await trx.selectFrom('crew_members').selectAll().execute(),
        presencas: await trx.selectFrom('diary_attendance').selectAll().execute(),
      }),
      db,
    );
    expect(seen.pessoas.every((p) => p.company_id === companyA)).toBe(true);
    expect(seen.pessoas.some((p) => p.id === personOfB)).toBe(false);
    expect(seen.presencas.some((p) => p.diary_entry_id === recordOfB)).toBe(false);
  });

  it("company A cannot register on behalf of B, nor mark B's person or on B's day", async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx.insertInto('crew_members').values({ name: 'X', job_role: 'Y', company_id: companyB }).execute(),
        db,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diary_attendance')
            .values({ diary_entry_id: recordOfA, crew_member_id: personOfB, job_role: 'Pedreiro' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/diary_attendance_member_in_company/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diary_attendance')
            .values({ diary_entry_id: recordOfB, crew_member_id: personOfA, job_role: 'Pedreiro' })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/diary_attendance_entry_in_company/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('diary_attendance')
            .values({
              diary_entry_id: recordOfB,
              crew_member_id: personOfB,
              job_role: 'Pedreiro',
              company_id: companyB,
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
          .updateTable('crew_members')
          .set({ name: 'Trocado', archived_at: new Date() })
          .where('id', '=', personOfB)
          .executeTakeFirst(),
        apagou: await trx
          .deleteFrom('diary_attendance')
          .where('diary_entry_id', '=', recordOfB)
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
          .selectFrom('crew_members')
          .selectAll()
          .where('id', '=', personOfB)
          .executeTakeFirst(),
        presencas: await trx.selectFrom('diary_attendance').selectAll().execute(),
      }),
      db,
    );
    expect(ofB.pessoa).toMatchObject({ name: 'Pessoa da B', archived_at: null });
    expect(ofB.presencas).toHaveLength(1);
  });

  it('company A cannot move its own person to B', async () => {
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .updateTable('crew_members')
            .set({ company_id: companyB } as never)
            .execute(),
        db,
      ),
    ).rejects.toThrow(/permission denied|row-level security/);
  });

  it('the application does not delete a crew person, not even its own: removing from the crew is archiving', async () => {
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('crew_members').where('id', '=', personOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('empty or long name and role are refused by the database', async () => {
    for (const values of [
      { name: '', job_role: 'Pedreiro' },
      { name: '   ', job_role: 'Pedreiro' },
      { name: 'a'.repeat(81), job_role: 'Pedreiro' },
      { name: 'Ana', job_role: '' },
      { name: 'Ana', job_role: 'f'.repeat(61) },
    ])
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('crew_members').values(values).execute(), db),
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

  it('every table with company_id has RLS on and forced', async () => {
    // This test catches the next table created without a policy. It is what forces
    // every new feature to follow the pattern.
    const withoutRls = await sql<{ tabela: string }>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'company_id' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname not in ('sessions')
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
      project_id: projectId,
      blob_key: key,
      thumbnail_key: `${key}-m`,
      content_type: 'image/jpeg' as const,
      thumbnail_content_type: 'image/webp' as const,
      size_bytes: 1000,
      thumbnail_size_bytes: 100,
      width: 1600,
      height: 1200,
    };
  }

  beforeAll(async () => {
    photoOfB = (
      await withCompany(
        ctxB,
        (trx) =>
          trx.insertInto('files').values(testPhoto(projectOfB)).returning('id').executeTakeFirstOrThrow(),
        db,
      )
    ).id;
    await withCompany(ctxA, (trx) => trx.insertInto('files').values(testPhoto(projectOfA)).execute(), db);
  });

  it('with no company defined, no photo shows up', async () => {
    expect(await db.selectFrom('files').selectAll().execute()).toHaveLength(0);
  });

  it("company A does not see B's photos, even without WHERE and by id", async () => {
    const views = await withCompany(ctxA, (trx) => trx.selectFrom('files').selectAll().execute(), db);
    expect(views.length).toBeGreaterThan(0);
    expect(views.every((f) => f.company_id === companyA)).toBe(true);
    expect(views.some((f) => f.id === photoOfB)).toBe(false);
  });

  it("company A cannot write a photo in B's project, nor on behalf of B", async () => {
    await expect(
      withCompany(ctxA, (trx) => trx.insertInto('files').values(testPhoto(projectOfB)).execute(), db),
    ).rejects.toThrow(/files_project_in_company/);
    await expect(
      withCompany(
        ctxA,
        (trx) =>
          trx
            .insertInto('files')
            .values({ ...testPhoto(projectOfB), company_id: companyB })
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
          .updateTable('files')
          .set({ deleted_at: new Date() })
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
          .updateTable('files')
          .set({ diary_date: '2026-01-01' })
          .where('id', '=', photoOfB)
          .executeTakeFirst(),
      db,
    );
    expect(r.numUpdatedRows).toBe(0n);
  });

  it('the application only changes the deletion columns and the diary day, and does not delete the row', async () => {
    for (const column of ['blob_key', 'project_id', 'content_type', 'company_id', 'size_bytes']) {
      await expect(
        withCompany(
          ctxB,
          (trx) =>
            sql`update files set ${sql.ref(column)} = ${sql.ref(column)} where id = ${photoOfB}`.execute(trx),
          db,
        ),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(
      withCompany(ctxB, (trx) => trx.deleteFrom('files').where('id', '=', photoOfB).execute(), db),
    ).rejects.toThrow(/permission denied/);
  });

  it('the same key does not enter twice, not even in another company', async () => {
    const f = testPhoto(projectOfA);
    await withCompany(ctxA, (trx) => trx.insertInto('files').values(f).execute(), db);
    await expect(
      withCompany(
        ctxB,
        (trx) =>
          trx
            .insertInto('files')
            .values({ ...f, project_id: projectOfB })
            .execute(),
        db,
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it('key, type, size and measures outside the rule are refused by the database', async () => {
    const invalid = [
      { blob_key: 'empresa/123/foto.jpg' },
      { thumbnail_key: 'f/outra-m' },
      { content_type: 'image/svg+xml' as 'image/jpeg' },
      { thumbnail_content_type: 'text/html' as 'image/webp' },
      { size_bytes: 0 },
      { size_bytes: 4194305 },
      { width: 0 },
      { height: 4097 },
    ];
    for (const values of invalid) {
      const base = testPhoto(projectOfA);
      const row = { ...base, ...values };
      if (values.blob_key) row.thumbnail_key = `${values.blob_key}-m`;
      await expect(
        withCompany(ctxA, (trx) => trx.insertInto('files').values(row).execute(), db),
      ).rejects.toThrow(/check constraint/);
    }
  });
});
