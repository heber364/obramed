import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  stepProgress,
  updateStageProgress,
  checkStageList,
  createStagesFromTemplate,
  readyStages,
  readTypedPercent,
  MAX_STAGES,
  SINGLE_STOREY_HOUSE_TEMPLATE,
  PROGRESS_STEP,
  projectPercent,
  projectPercentWith,
  saveStagesOfActiveProject,
  sumStatus,
  weightSum,
  readyStagesText,
} from '@/domain/rules/stages';
import { createMemoryData } from '@/infra/memory/memory-data';

// Own stage lists are Pro (issue 75): these tests turn Pro on, except
// when they ask for Free.
async function companyWithProject(plan: 'free' | 'pro' = 'pro') {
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
  if (plan === 'pro')
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
  const ctx = { companyId, userId };
  const project = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  return { d, ctx, project };
}

const e = (weight: number, percentComplete: number) => ({ weight, percentComplete });

describe('project percentage', () => {
  it('a project without stages was not measured: returns null, not 0', () => {
    expect(projectPercent([])).toBeNull();
  });

  it('a project with stages and nothing done is at 0%', () => {
    expect(projectPercent([e(60, 0), e(40, 0)])).toBe(0);
  });

  it('it is the average weighted by the weights that sum to 100', () => {
    // 30×100 + 20×50 + 50×20 = 5000 → 50%
    expect(projectPercent([e(30, 100), e(20, 50), e(50, 20)])).toBe(50);
  });

  it('rounds down: 62.9 becomes 62', () => {
    // 30×100 + 70×47 = 6290 → 62,9
    const stages = [e(30, 100), e(70, 47)];
    expect(weightSum(stages)).toBe(100);
    expect(projectPercent(stages)).toBe(62);
  });

  it('only shows 100% with all stages done, even with a weight-0 stage missing', () => {
    expect(projectPercent([e(50, 100), e(50, 100)])).toBe(100);
    expect(projectPercent([e(50, 100), e(50, 100), e(0, 0)])).toBe(99);
    expect(projectPercent([e(1, 90), e(99, 100)])).toBe(99);
  });

  it('never goes past 100, even with wrong weights', () => {
    expect(projectPercent([e(100, 100), e(100, 100)])).toBe(100);
  });

  it('computes the effect of changing a stage before saving', () => {
    const stages = [
      { id: 'a', ...e(88, 60) },
      { id: 'b', ...e(12, 50) },
    ];
    // Before: 88×60 + 12×50 = 5880 → 58. After, b at 60: 5280 + 720 = 6000 → 60.
    expect(projectPercent(stages)).toBe(58);
    expect(projectPercentWith(stages, 'b', 60)).toBe(60);
  });

  it('counts the done stages', () => {
    const stages = [e(50, 100), e(30, 100), e(20, 90)];
    expect(readyStages(stages)).toBe(2);
    expect(readyStagesText(stages)).toBe('2 de 3 etapas prontas');
    expect(readyStagesText([e(100, 100)])).toBe('1 de 1 etapa pronta');
  });
});

describe('sum of the weights', () => {
  it('closes at 100', () => {
    expect(sumStatus([{ weight: 60 }, { weight: 40 }])).toEqual({ sum: 100, ok: true, notice: null });
  });

  it('says how much is missing or how much is over', () => {
    expect(sumStatus([{ weight: 95 }]).notice).toBe('Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.');
    expect(sumStatus([{ weight: 99 }]).notice).toBe('Soma 99%: falta 1%. Ajuste os pesos para fechar 100%.');
    expect(sumStatus([{ weight: 60 }, { weight: 45 }]).notice).toBe(
      'Soma 105%: passam 5%. Ajuste os pesos para fechar 100%.',
    );
    expect(sumStatus([{ weight: 101 }]).notice).toBe(
      'Soma 101%: passa 1%. Ajuste os pesos para fechar 100%.',
    );
  });

  it('the list needs at least one stage and at most the limit', () => {
    expect(checkStageList([])).toBe('Cadastre pelo menos uma etapa.');
    const many = Array.from({ length: MAX_STAGES + 1 }, (_, i) => ({ name: `Etapa ${i}`, weight: 0 }));
    expect(checkStageList(many)).toBe(`Use até ${MAX_STAGES} etapas.`);
    expect(checkStageList([{ name: 'Tudo', weight: 100 }])).toBeNull();
  });

  it('the single-story house template has 12 stages that sum to 100', () => {
    expect(SINGLE_STOREY_HOUSE_TEMPLATE).toHaveLength(12);
    expect(weightSum(SINGLE_STOREY_HOUSE_TEMPLATE)).toBe(100);
    expect(checkStageList(SINGLE_STOREY_HOUSE_TEMPLATE)).toBeNull();
  });
});

describe('stage rules with the data', () => {
  it('on Free, uses the template and updates the %, but does not store an own list', async () => {
    const { d, ctx, project } = await companyWithProject('free');
    const own = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, project.id, [{ name: 'Tudo', weight: 100 }]),
    );
    expect(own).toEqual({ ok: false, reason: 'so_no_pro' });
    const model = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, project.id));
    expect(model.ok).toBe(true);
    const [first] = model.ok ? model.stages : [];
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, first!.id, 50, 0));
    expect(r).toMatchObject({ status: 'salvo' });
  });

  it('creates the template stages with 0%, only once', async () => {
    const { d, ctx, project } = await companyWithProject();
    const r = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, project.id));
    expect(r.ok && r.stages.map((x) => [x.name, x.weight, x.percentComplete])).toEqual(
      SINGLE_STOREY_HOUSE_TEMPLATE.map((x) => [x.name, x.weight, 0]),
    );
    const again = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, project.id));
    expect(again).toEqual({ ok: false, reason: 'ja_tem_etapas' });
    expect(await d.forCompany(ctx, (repos) => repos.stages.list(project.id))).toHaveLength(12);
  });

  it('refuses a list with a sum different from 100 without storing anything', async () => {
    const { d, ctx, project } = await companyWithProject();
    const r = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, project.id, [
        { name: 'Fundação', weight: 40 },
        { name: 'Alvenaria', weight: 55 },
      ]),
    );
    expect(r).toEqual({
      ok: false,
      reason: 'lista',
      notice: 'Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.',
    });
    expect(await d.forCompany(ctx, (repos) => repos.stages.list(project.id))).toEqual([]);
  });

  it('an archived project receives no stages or updates', async () => {
    const { d, ctx, project } = await companyWithProject();
    const createdOnes = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, project.id));
    const first = createdOnes.ok ? createdOnes.stages[0] : undefined;
    expect(first).toBeDefined();
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));

    expect(await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, project.id))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
    expect(
      await d.forCompany(ctx, (repos) =>
        saveStagesOfActiveProject(repos, project.id, [{ name: 'Tudo', weight: 100 }]),
      ),
    ).toEqual({ ok: false, reason: 'sem_obra' });
    expect(
      await d.forCompany(ctx, (repos) => updateStageProgress(repos, first?.id ?? '', 50, 0)),
    ).toBeUndefined();
  });

  it('updates the progress and returns the project % before and after', async () => {
    const { d, ctx, project } = await companyWithProject();
    const savedOnes = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, project.id, [
        { name: 'Fundação', weight: 88 },
        { name: 'Revestimentos', weight: 12 },
      ]),
    );
    if (!savedOnes.ok) throw new Error('lista recusada');
    const [foundation, cladding] = savedOnes.stages;
    if (!foundation || !cladding) throw new Error('etapas faltando');

    await d.forCompany(ctx, (repos) => updateStageProgress(repos, foundation.id, 60, 0));
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, cladding.id, 60, 0));
    expect(r).toMatchObject({ status: 'salvo', projectBefore: 52, projectAfter: 60 });
    expect(r?.stage.percentComplete).toBe(60);
  });

  it('when another person changed first, does not save and returns the current value', async () => {
    const { d, ctx, project } = await companyWithProject();
    const savedOnes = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, project.id, [{ name: 'Tudo', weight: 100 }]),
    );
    if (!savedOnes.ok) throw new Error('lista recusada');
    const stage = savedOnes.stages[0];
    if (!stage) throw new Error('etapa faltando');

    await d.forCompany(ctx, (repos) => updateStageProgress(repos, stage.id, 60, 0));
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, stage.id, 30, 0));
    expect(r).toMatchObject({ status: 'mudou_antes', projectBefore: 60, projectAfter: 60 });
    expect(r?.stage.percentComplete).toBe(60);
    expect(await d.forCompany(ctx, (repos) => repos.stages.history(stage.id))).toHaveLength(1);
  });

  it('a stage of another company is the same as one that does not exist', async () => {
    const a = await companyWithProject();
    const savedOnes = await a.d.forCompany(a.ctx, (repos) => createStagesFromTemplate(repos, a.project.id));
    const stage = savedOnes.ok ? savedOnes.stages[0] : undefined;
    if (!stage) throw new Error('etapa faltando');

    const otherCompany = randomUUID();
    const otherUser = randomUUID();
    await a.d.createAccount({
      userId: otherUser,
      companyId: otherCompany,
      email: `${otherUser}@teste.invalid`,
      name: 'Outra pessoa',
      passwordHash: 'hash-de-teste',
      companyName: 'Outra empresa',
    });
    const ctxB = { companyId: otherCompany, userId: otherUser };
    expect(
      await a.d.forCompany(ctxB, (repos) => updateStageProgress(repos, stage.id, 100, 0)),
    ).toBeUndefined();
    expect(await a.d.forCompany(ctxB, (repos) => createStagesFromTemplate(repos, a.project.id))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
  });
});

describe('progress by 5 or typed (issue 71)', () => {
  it('the step is 5', () => {
    expect(PROGRESS_STEP).toBe(5);
  });

  it('on the grid, moves 5 whole steps each way', () => {
    expect(stepProgress(35, 1)).toBe(40);
    expect(stepProgress(35, -1)).toBe(30);
  });

  it('off the grid, goes to the nearest multiple of 5 in that direction', () => {
    expect(stepProgress(37, 1)).toBe(40);
    expect(stepProgress(37, -1)).toBe(35);
    expect(stepProgress(1, -1)).toBe(0);
    expect(stepProgress(99, 1)).toBe(100);
  });

  it('does not go past 0 or 100', () => {
    expect(stepProgress(0, -1)).toBe(0);
    expect(stepProgress(100, 1)).toBe(100);
    expect(stepProgress(95, 1)).toBe(100);
    expect(stepProgress(5, -1)).toBe(0);
  });

  it('accepts any typed integer from 0 to 100', () => {
    expect(readTypedPercent('0')).toBe(0);
    expect(readTypedPercent('37')).toBe(37);
    expect(readTypedPercent(' 100 ')).toBe(100);
    expect(readTypedPercent('007')).toBe(7);
  });

  it('refuses what is not an integer from 0 to 100', () => {
    for (const text of ['', '101', '120', '-5', '37,5', '3.5', 'abc', '1000']) {
      expect(readTypedPercent(text)).toBeNull();
    }
  });
});
