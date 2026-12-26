import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Subscription, NewEntry, TotalByStage } from '@/domain/entities';
import {
  expensesByStage,
  stageChoice,
  rowsByStage,
  orderOfTotalsByStage,
} from '@/domain/rules/expense-by-stage';
import { updateEntryOfActiveProject, postToActiveProject } from '@/domain/rules/entries';
import { projectReport, expensesSummary } from '@/domain/rules/report';
import { createMemoryData } from '@/infra/memory/memory-data';

// Expense tied to a stage (issue 105): Pro only, with the rule on the server.

const NOW = new Date();
const ONE_MONTH = 30 * 24 * 60 * 60 * 1000;
const PRO: Subscription = {
  plan: 'pro',
  status: 'ativa',
  trialEndsAt: null,
  paidUntil: new Date(NOW.getTime() + ONE_MONTH),
};
const FREE: Subscription = { plan: 'free', status: 'ativa', trialEndsAt: null, paidUntil: null };

async function projectWithStages(subscription: Subscription = PRO) {
  const d = createMemoryData();
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  const ctx = { companyId, userId };
  const project = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  const otherProject = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Outra casa' }));
  const [foundation, masonry] = (await d.forCompany(ctx, (r) =>
    r.stages.saveList(project.id, [
      { name: 'Fundação', weight: 40 },
      { name: 'Alvenaria', weight: 60 },
    ]),
  ))!;
  const [ofOtherProject] = (await d.forCompany(ctx, (r) =>
    r.stages.saveList(otherProject.id, [{ name: 'Cobertura', weight: 100 }]),
  ))!;
  d.changeSubscription(companyId, subscription);
  const changePlan = (a: Subscription) => d.changeSubscription(companyId, a);
  return {
    d,
    ctx,
    project,
    foundation: foundation!,
    masonry: masonry!,
    ofOtherProject: ofOtherProject!,
    changePlan,
  };
}

const expense = (projectId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
  projectId: projectId,
  type: 'despesa',
  category: 'material',
  amountCents: 1_480_00,
  date: '2026-12-10',
  ...extra,
});

describe('record expense with a stage', () => {
  it('on Pro, ties the expense to an active stage of the same project, or leaves it without a stage', async () => {
    const { d, ctx, project, masonry } = await projectWithStages();
    const withStage = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
    );
    expect(withStage).toMatchObject({
      ok: true,
      entry: { stageId: masonry.id, stageName: 'Alvenaria' },
    });
    const withoutStage = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: null }), NOW),
    );
    expect(withoutStage).toMatchObject({ ok: true, entry: { stageId: null } });
  });

  it('on Free, the server refuses a stage sent by hand, and records without a stage normally', async () => {
    const { d, ctx, project, masonry } = await projectWithStages(FREE);
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
      ),
    ).toEqual({ ok: false, reason: 'etapa_so_no_pro' });
    expect(await d.forCompany(ctx, (r) => r.entries.list({ projectId: project.id }))).toHaveLength(0);
    expect(await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id), NOW))).toMatchObject({
      ok: true,
      entry: { stageId: null },
    });
  });

  it('a Pro in trial also ties the stage; an expired trial does not', async () => {
    const { d, ctx, project, masonry, changePlan } = await projectWithStages();
    changePlan({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(NOW.getTime() + ONE_MONTH),
      paidUntil: null,
    });
    expect(
      (
        await d.forCompany(ctx, (r) =>
          postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
        )
      ).ok,
    ).toBe(true);
    changePlan({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(NOW.getTime() - 1000),
      paidUntil: null,
    });
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
      ),
    ).toEqual({ ok: false, reason: 'etapa_so_no_pro' });
  });

  it('refuses income with a stage, a stage of another project and an archived stage', async () => {
    const { d, ctx, project, foundation, masonry, ofOtherProject } = await projectWithStages();
    const refusals = [
      expense(project.id, { type: 'receita', category: 'parcela_caixa', stageId: masonry.id }),
      expense(project.id, { stageId: ofOtherProject.id }),
      expense(project.id, { stageId: randomUUID() }),
    ];
    for (const fresh of refusals) {
      expect(await d.forCompany(ctx, (r) => postToActiveProject(r, fresh, NOW))).toEqual({
        ok: false,
        reason: 'etapa_invalida',
      });
    }
    // An archived stage does not appear for a new expense.
    await d.forCompany(ctx, (r) =>
      r.stages.saveList(project.id, [{ id: masonry.id, name: 'Alvenaria', weight: 100 }]),
    );
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, expense(project.id, { stageId: foundation.id }), NOW),
      ),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
  });
});

describe('change the expense stage', () => {
  it('on Pro, swaps and removes the stage; without the field, the stage stays', async () => {
    const { d, ctx, project, foundation, masonry } = await projectWithStages();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: foundation.id }), NOW),
    );
    const id = l.ok ? l.entry.id : '';
    const change = (a: Parameters<typeof updateEntryOfActiveProject>[2]) =>
      d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, a, NOW));

    expect(await change({ amountCents: 500 })).toMatchObject({
      ok: true,
      entry: { stageId: foundation.id },
    });
    expect(await change({ stageId: masonry.id })).toMatchObject({
      ok: true,
      entry: { stageId: masonry.id },
    });
    expect(await change({ stageId: null })).toMatchObject({ ok: true, entry: { stageId: null } });
  });

  it('the archived stage stays on the expense when editing another field, but does not enter as a new stage', async () => {
    const { d, ctx, project, foundation, masonry } = await projectWithStages();
    const a = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: foundation.id }), NOW),
    );
    const b = await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id), NOW));
    await d.forCompany(ctx, (r) =>
      r.stages.saveList(project.id, [{ id: masonry.id, name: 'Alvenaria', weight: 100 }]),
    );
    const idA = a.ok ? a.entry.id : '';
    const idB = b.ok ? b.entry.id : '';

    // The screen sends the same (archived) stage back: it stays as it is.
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, idA, { description: 'Concreto', stageId: foundation.id }, NOW),
      ),
    ).toMatchObject({ ok: true, entry: { description: 'Concreto', stageId: foundation.id } });
    expect(
      await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, idB, { stageId: foundation.id }, NOW)),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
  });

  it('turning into income removes the stage; income with a stage is refused', async () => {
    const { d, ctx, project, masonry } = await projectWithStages();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
    );
    const id = l.ok ? l.entry.id : '';
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(
          r,
          id,
          { type: 'receita', category: 'parcela_caixa', stageId: masonry.id },
          NOW,
        ),
      ),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, id, { type: 'receita', category: 'parcela_caixa' }, NOW),
      ),
    ).toMatchObject({ ok: true, entry: { type: 'receita', stageId: null } });
  });

  it('an entry that does not exist or of an archived project', async () => {
    const { d, ctx, project } = await projectWithStages();
    expect(
      await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, randomUUID(), { amountCents: 1 }, NOW)),
    ).toEqual({ ok: false, reason: 'sem_lancamento' });
    const l = await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id), NOW));
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, l.ok ? l.entry.id : '', { amountCents: 1 }, NOW),
      ),
    ).toEqual({ ok: false, reason: 'sem_lancamento' });
  });
});

describe('going from Pro back to Free', () => {
  it('the links stay in the database, editing does not erase, and subscribing again shows everything again', async () => {
    const { d, ctx, project, foundation, masonry, changePlan } = await projectWithStages();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW),
    );
    const id = l.ok ? l.entry.id : '';
    const filter = { projectId: project.id, from: '2026-12-01', to: '2026-12-31' };
    const masonryTotal = async () =>
      (await d.forCompany(ctx, (r) => expensesByStage(r, filter, NOW)))?.find((x) => x.stageId === masonry.id)
        ?.totalCents;
    expect(await masonryTotal()).toBe(1_480_00);

    changePlan(FREE);
    // O vínculo continua gravado.
    expect((await d.forCompany(ctx, (r) => r.entries.find(id)))?.stageId).toBe(masonry.id);
    // Editing another field, with or without the stage in the form, keeps the link.
    for (const change of [{ description: 'Tijolos' }, { description: 'Tijolos', stageId: masonry.id }]) {
      expect(await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, change, NOW))).toMatchObject({
        ok: true,
        entry: { stageId: masonry.id },
      });
    }
    // Changing or removing the stage is Pro.
    for (const stageId of [foundation.id, null]) {
      expect(
        await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, { stageId: stageId }, NOW)),
      ).toEqual({
        ok: false,
        reason: 'etapa_so_no_pro',
      });
    }
    // The total per stage does not go out to Free.
    expect(await d.forCompany(ctx, (r) => expensesByStage(r, filter, NOW))).toBeNull();

    changePlan(PRO);
    expect(await masonryTotal()).toBe(1_480_00);
  });
});

describe('lines of the total by stage', () => {
  const t = (partial: Partial<TotalByStage>): TotalByStage => ({
    stageId: null,
    name: null,
    position: null,
    archived: false,
    count: 1,
    totalCents: 0,
    ...partial,
  });

  it('all active ones in order (with zero), archived with spending after, "Sem etapa" at the end', () => {
    const totals = [
      t({ stageId: 'b', name: 'Alvenaria', position: 1, count: 2, totalCents: 600 }),
      t({ stageId: 'x', name: 'Reboco', position: 3, archived: true, totalCents: 300 }),
      t({ totalCents: 100 }),
    ];
    const lines = rowsByStage(totals, [
      { id: 'a', name: 'Fundação' },
      { id: 'b', name: 'Alvenaria' },
    ]);
    expect(lines.map((l) => [l.name, l.archived, l.count, l.totalCents, l.tenthsOfPercent])).toEqual([
      ['Fundação', false, 0, 0, 0],
      ['Alvenaria', false, 2, 600, 600],
      ['Reboco', true, 1, 300, 300],
      ['Sem etapa', false, 1, 100, 100],
    ]);
    // No money disappears: the sum of the lines is the total.
    expect(lines.reduce((s, l) => s + l.totalCents, 0)).toBe(1000);
  });

  it('with no expense at all, the active ones and "Sem etapa" show with zero', () => {
    expect(rowsByStage([], [{ id: 'a', name: 'Fundação' }]).map((l) => [l.name, l.totalCents])).toEqual([
      ['Fundação', 0],
      ['Sem etapa', 0],
    ]);
  });

  it('the order of the repository totals', () => {
    const list = [
      t({}),
      t({ stageId: 'z', name: 'Pintura', position: 0, archived: true }),
      t({ stageId: 'b', name: 'Alvenaria', position: 1 }),
      t({ stageId: 'a', name: 'Fundação', position: 0 }),
    ].sort(orderOfTotalsByStage);
    expect(list.map((x) => x.stageId)).toEqual(['a', 'b', 'z', null]);
  });
});

describe('Stage field of the form', () => {
  it('on Pro, starts on the stage of the last expense; on the first, on "Sem etapa"', async () => {
    const { d, ctx, project, masonry } = await projectWithStages();
    expect(await d.forCompany(ctx, (r) => stageChoice(r, project.id, NOW))).toMatchObject({
      plan: 'pro',
      initial: null,
    });
    await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW));
    const choice = await d.forCompany(ctx, (r) => stageChoice(r, project.id, NOW));
    expect(choice.initial).toBe(masonry.id);
    expect(choice.stages.map((e) => e.name)).toEqual(['Fundação', 'Alvenaria']);
  });

  it('on Free, always "Sem etapa"', async () => {
    const { d, ctx, project, masonry, changePlan } = await projectWithStages();
    await d.forCompany(ctx, (r) => postToActiveProject(r, expense(project.id, { stageId: masonry.id }), NOW));
    changePlan(FREE);
    expect(await d.forCompany(ctx, (r) => stageChoice(r, project.id, NOW))).toMatchObject({
      plan: 'free',
      initial: null,
    });
  });
});

describe('financial report by stage', () => {
  it('on Pro, brings the total by stage and the Stage column; on Free, neither', async () => {
    const { d, ctx, project, foundation, changePlan } = await projectWithStages();
    await d.forCompany(ctx, async (r) => {
      await postToActiveProject(r, expense(project.id, { stageId: foundation.id, amountCents: 300 }), NOW);
      await postToActiveProject(r, expense(project.id, { amountCents: 100 }), NOW);
      await postToActiveProject(r, expense(project.id, { type: 'receita', category: 'parcela_caixa' }), NOW);
    });
    const ask = () =>
      d.forCompany(ctx, (r) =>
        projectReport(
          r,
          project.id,
          { choice: 'datas', from: '2026-12-01', to: '2026-12-31' },
          '2026-12-18',
          NOW,
        ),
      );

    const pro = await ask();
    if (!pro || 'error' in pro) throw new Error('relatório não saiu');
    expect(pro.report.expensesByStage?.map((l) => [l.name, l.totalCents, l.tenthsOfPercent])).toEqual([
      ['Fundação', 300, 750],
      ['Alvenaria', 0, 0],
      ['Sem etapa', 100, 250],
    ]);
    expect(pro.report.entries.map((l) => l.stage).sort()).toEqual(['Fundação', 'Sem etapa', '—']);

    changePlan(FREE);
    const free = await ask();
    if (!free || 'error' in free) throw new Error('relatório não saiu');
    expect(free.report.expensesByStage).toBeNull();
    expect(free.report.entries.every((l) => l.stage === null)).toBe(true);
  });
});

describe('expense summary on the report screen', () => {
  it('by category for everyone; by stage only on Pro', async () => {
    const { d, ctx, project, masonry, changePlan } = await projectWithStages();
    await d.forCompany(ctx, (r) =>
      postToActiveProject(r, expense(project.id, { stageId: masonry.id, amountCents: 300 }), NOW),
    );
    const ask = () =>
      d.forCompany(ctx, (r) =>
        expensesSummary(
          r,
          project.id,
          { choice: 'datas', from: '2026-12-01', to: '2026-12-31' },
          '2026-12-18',
          NOW,
        ),
      );
    const pro = await ask();
    if (!pro || 'error' in pro) throw new Error('resumo não saiu');
    expect(pro).toMatchObject({ count: 1, totalCents: 300 });
    expect(pro.byCategory.find((l) => l.value === 'material')?.totalCents).toBe(300);
    expect(pro.byStage?.find((l) => l.stageId === masonry.id)?.totalCents).toBe(300);

    changePlan(FREE);
    const free = await ask();
    if (!free || 'error' in free) throw new Error('resumo não saiu');
    expect(free.byCategory.find((l) => l.value === 'material')?.totalCents).toBe(300);
    expect(free.byStage).toBeNull();
  });

  it('a project that does not exist and an impossible period', async () => {
    const { d, ctx, project } = await projectWithStages();
    expect(
      await d.forCompany(ctx, (r) => expensesSummary(r, randomUUID(), { choice: 'mes' }, '2026-12-18', NOW)),
    ).toBeUndefined();
    expect(
      await d.forCompany(ctx, (r) =>
        expensesSummary(
          r,
          project.id,
          { choice: 'datas', from: '2026-12-10', to: '2026-12-01' },
          '2026-12-18',
          NOW,
        ),
      ),
    ).toEqual({ error: 'datas-invertidas' });
  });
});
