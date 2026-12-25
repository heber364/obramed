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

// Despesa ligada a uma etapa (issue 105): só no Pro, com a regra no servidor.

const AGORA = new Date();
const UM_MES = 30 * 24 * 60 * 60 * 1000;
const PRO: Subscription = {
  plan: 'pro',
  status: 'ativa',
  trialEndsAt: null,
  paidUntil: new Date(AGORA.getTime() + UM_MES),
};
const GRATIS: Subscription = { plan: 'free', status: 'ativa', trialEndsAt: null, paidUntil: null };

async function obraComEtapas(assinatura: Subscription = PRO) {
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
  const obra = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  const outraObra = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Outra casa' }));
  const [fundacao, alvenaria] = (await d.forCompany(ctx, (r) =>
    r.stages.saveList(obra.id, [
      { name: 'Fundação', weight: 40 },
      { name: 'Alvenaria', weight: 60 },
    ]),
  ))!;
  const [daOutraObra] = (await d.forCompany(ctx, (r) =>
    r.stages.saveList(outraObra.id, [{ name: 'Cobertura', weight: 100 }]),
  ))!;
  d.changeSubscription(companyId, assinatura);
  const mudarPlano = (a: Subscription) => d.changeSubscription(companyId, a);
  return { d, ctx, obra, fundacao: fundacao!, alvenaria: alvenaria!, daOutraObra: daOutraObra!, mudarPlano };
}

const despesa = (obraId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
  projectId: obraId,
  type: 'despesa',
  category: 'material',
  amountCents: 1_480_00,
  date: '2026-12-10',
  ...extra,
});

describe('lançar despesa com etapa', () => {
  it('no Pro, liga a despesa a uma etapa ativa da mesma obra, ou deixa sem etapa', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    const comEtapa = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
    );
    expect(comEtapa).toMatchObject({
      ok: true,
      entry: { stageId: alvenaria.id, stageName: 'Alvenaria' },
    });
    const semEtapa = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: null }), AGORA),
    );
    expect(semEtapa).toMatchObject({ ok: true, entry: { stageId: null } });
  });

  it('no Grátis, o servidor recusa a etapa mandada à mão, e lança sem etapa normalmente', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas(GRATIS);
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
      ),
    ).toEqual({ ok: false, reason: 'etapa_so_no_pro' });
    expect(await d.forCompany(ctx, (r) => r.entries.list({ projectId: obra.id }))).toHaveLength(0);
    expect(await d.forCompany(ctx, (r) => postToActiveProject(r, despesa(obra.id), AGORA))).toMatchObject({
      ok: true,
      entry: { stageId: null },
    });
  });

  it('o Pro em teste também liga a etapa; o teste vencido não', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    mudarPlano({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(AGORA.getTime() + UM_MES),
      paidUntil: null,
    });
    expect(
      (
        await d.forCompany(ctx, (r) =>
          postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
        )
      ).ok,
    ).toBe(true);
    mudarPlano({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(AGORA.getTime() - 1000),
      paidUntil: null,
    });
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
      ),
    ).toEqual({ ok: false, reason: 'etapa_so_no_pro' });
  });

  it('recusa receita com etapa, etapa de outra obra e etapa arquivada', async () => {
    const { d, ctx, obra, fundacao, alvenaria, daOutraObra } = await obraComEtapas();
    const recusas = [
      despesa(obra.id, { type: 'receita', category: 'parcela_caixa', stageId: alvenaria.id }),
      despesa(obra.id, { stageId: daOutraObra.id }),
      despesa(obra.id, { stageId: randomUUID() }),
    ];
    for (const novo of recusas) {
      expect(await d.forCompany(ctx, (r) => postToActiveProject(r, novo, AGORA))).toEqual({
        ok: false,
        reason: 'etapa_invalida',
      });
    }
    // Etapa arquivada não aparece para despesa nova.
    await d.forCompany(ctx, (r) =>
      r.stages.saveList(obra.id, [{ id: alvenaria.id, name: 'Alvenaria', weight: 100 }]),
    );
    expect(
      await d.forCompany(ctx, (r) =>
        postToActiveProject(r, despesa(obra.id, { stageId: fundacao.id }), AGORA),
      ),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
  });
});

describe('alterar a etapa da despesa', () => {
  it('no Pro, troca e tira a etapa; sem o campo, a etapa fica', async () => {
    const { d, ctx, obra, fundacao, alvenaria } = await obraComEtapas();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: fundacao.id }), AGORA),
    );
    const id = l.ok ? l.entry.id : '';
    const alterar = (a: Parameters<typeof updateEntryOfActiveProject>[2]) =>
      d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, a, AGORA));

    expect(await alterar({ amountCents: 500 })).toMatchObject({
      ok: true,
      entry: { stageId: fundacao.id },
    });
    expect(await alterar({ stageId: alvenaria.id })).toMatchObject({
      ok: true,
      entry: { stageId: alvenaria.id },
    });
    expect(await alterar({ stageId: null })).toMatchObject({ ok: true, entry: { stageId: null } });
  });

  it('a etapa arquivada fica na despesa ao editar outro campo, mas não entra como etapa nova', async () => {
    const { d, ctx, obra, fundacao, alvenaria } = await obraComEtapas();
    const a = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: fundacao.id }), AGORA),
    );
    const b = await d.forCompany(ctx, (r) => postToActiveProject(r, despesa(obra.id), AGORA));
    await d.forCompany(ctx, (r) =>
      r.stages.saveList(obra.id, [{ id: alvenaria.id, name: 'Alvenaria', weight: 100 }]),
    );
    const idA = a.ok ? a.entry.id : '';
    const idB = b.ok ? b.entry.id : '';

    // A tela manda a mesma etapa (arquivada) de volta: fica como está.
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, idA, { description: 'Concreto', stageId: fundacao.id }, AGORA),
      ),
    ).toMatchObject({ ok: true, entry: { description: 'Concreto', stageId: fundacao.id } });
    expect(
      await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, idB, { stageId: fundacao.id }, AGORA)),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
  });

  it('virar receita tira a etapa; receita com etapa é recusada', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
    );
    const id = l.ok ? l.entry.id : '';
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(
          r,
          id,
          { type: 'receita', category: 'parcela_caixa', stageId: alvenaria.id },
          AGORA,
        ),
      ),
    ).toEqual({ ok: false, reason: 'etapa_invalida' });
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, id, { type: 'receita', category: 'parcela_caixa' }, AGORA),
      ),
    ).toMatchObject({ ok: true, entry: { type: 'receita', stageId: null } });
  });

  it('lançamento que não existe ou de obra arquivada', async () => {
    const { d, ctx, obra } = await obraComEtapas();
    expect(
      await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, randomUUID(), { amountCents: 1 }, AGORA)),
    ).toEqual({ ok: false, reason: 'sem_lancamento' });
    const l = await d.forCompany(ctx, (r) => postToActiveProject(r, despesa(obra.id), AGORA));
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    expect(
      await d.forCompany(ctx, (r) =>
        updateEntryOfActiveProject(r, l.ok ? l.entry.id : '', { amountCents: 1 }, AGORA),
      ),
    ).toEqual({ ok: false, reason: 'sem_lancamento' });
  });
});

describe('volta do Pro para o Grátis', () => {
  it('os vínculos ficam no banco, editar não apaga, e reassinar mostra tudo de novo', async () => {
    const { d, ctx, obra, fundacao, alvenaria, mudarPlano } = await obraComEtapas();
    const l = await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
    );
    const id = l.ok ? l.entry.id : '';
    const filtro = { projectId: obra.id, from: '2026-12-01', to: '2026-12-31' };
    const totalDaAlvenaria = async () =>
      (await d.forCompany(ctx, (r) => expensesByStage(r, filtro, AGORA)))?.find(
        (x) => x.stageId === alvenaria.id,
      )?.totalCents;
    expect(await totalDaAlvenaria()).toBe(1_480_00);

    mudarPlano(GRATIS);
    // O vínculo continua gravado.
    expect((await d.forCompany(ctx, (r) => r.entries.find(id)))?.stageId).toBe(alvenaria.id);
    // Editar outro campo, com ou sem a etapa no formulário, mantém o vínculo.
    for (const alteracao of [{ description: 'Tijolos' }, { description: 'Tijolos', stageId: alvenaria.id }]) {
      expect(
        await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, alteracao, AGORA)),
      ).toMatchObject({
        ok: true,
        entry: { stageId: alvenaria.id },
      });
    }
    // Trocar ou tirar a etapa é do Pro.
    for (const etapaId of [fundacao.id, null]) {
      expect(
        await d.forCompany(ctx, (r) => updateEntryOfActiveProject(r, id, { stageId: etapaId }, AGORA)),
      ).toEqual({
        ok: false,
        reason: 'etapa_so_no_pro',
      });
    }
    // O total por etapa não sai para o Grátis.
    expect(await d.forCompany(ctx, (r) => expensesByStage(r, filtro, AGORA))).toBeNull();

    mudarPlano(PRO);
    expect(await totalDaAlvenaria()).toBe(1_480_00);
  });
});

describe('linhas do total por etapa', () => {
  const t = (parcial: Partial<TotalByStage>): TotalByStage => ({
    stageId: null,
    name: null,
    position: null,
    archived: false,
    count: 1,
    totalCents: 0,
    ...parcial,
  });

  it('todas as ativas na ordem (com zero), arquivadas com gasto depois, "Sem etapa" no fim', () => {
    const totais = [
      t({ stageId: 'b', name: 'Alvenaria', position: 1, count: 2, totalCents: 600 }),
      t({ stageId: 'x', name: 'Reboco', position: 3, archived: true, totalCents: 300 }),
      t({ totalCents: 100 }),
    ];
    const linhas = rowsByStage(totais, [
      { id: 'a', name: 'Fundação' },
      { id: 'b', name: 'Alvenaria' },
    ]);
    expect(linhas.map((l) => [l.name, l.archived, l.count, l.totalCents, l.tenthsOfPercent])).toEqual([
      ['Fundação', false, 0, 0, 0],
      ['Alvenaria', false, 2, 600, 600],
      ['Reboco', true, 1, 300, 300],
      ['Sem etapa', false, 1, 100, 100],
    ]);
    // Nenhum dinheiro some: a soma das linhas é o total.
    expect(linhas.reduce((s, l) => s + l.totalCents, 0)).toBe(1000);
  });

  it('sem despesa nenhuma, as ativas e "Sem etapa" aparecem com zero', () => {
    expect(rowsByStage([], [{ id: 'a', name: 'Fundação' }]).map((l) => [l.name, l.totalCents])).toEqual([
      ['Fundação', 0],
      ['Sem etapa', 0],
    ]);
  });

  it('a ordem dos totais do repositório', () => {
    const lista = [
      t({}),
      t({ stageId: 'z', name: 'Pintura', position: 0, archived: true }),
      t({ stageId: 'b', name: 'Alvenaria', position: 1 }),
      t({ stageId: 'a', name: 'Fundação', position: 0 }),
    ].sort(orderOfTotalsByStage);
    expect(lista.map((x) => x.stageId)).toEqual(['a', 'b', 'z', null]);
  });
});

describe('campo Etapa do formulário', () => {
  it('no Pro, começa na etapa da última despesa; na primeira, em "Sem etapa"', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    expect(await d.forCompany(ctx, (r) => stageChoice(r, obra.id, AGORA))).toMatchObject({
      plan: 'pro',
      initial: null,
    });
    await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
    );
    const escolha = await d.forCompany(ctx, (r) => stageChoice(r, obra.id, AGORA));
    expect(escolha.initial).toBe(alvenaria.id);
    expect(escolha.stages.map((e) => e.name)).toEqual(['Fundação', 'Alvenaria']);
  });

  it('no Grátis, sempre "Sem etapa"', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id }), AGORA),
    );
    mudarPlano(GRATIS);
    expect(await d.forCompany(ctx, (r) => stageChoice(r, obra.id, AGORA))).toMatchObject({
      plan: 'free',
      initial: null,
    });
  });
});

describe('relatório financeiro por etapa', () => {
  it('no Pro, traz o total por etapa e a coluna Etapa; no Grátis, nenhum dos dois', async () => {
    const { d, ctx, obra, fundacao, mudarPlano } = await obraComEtapas();
    await d.forCompany(ctx, async (r) => {
      await postToActiveProject(r, despesa(obra.id, { stageId: fundacao.id, amountCents: 300 }), AGORA);
      await postToActiveProject(r, despesa(obra.id, { amountCents: 100 }), AGORA);
      await postToActiveProject(r, despesa(obra.id, { type: 'receita', category: 'parcela_caixa' }), AGORA);
    });
    const pedir = () =>
      d.forCompany(ctx, (r) =>
        projectReport(
          r,
          obra.id,
          { choice: 'datas', from: '2026-12-01', to: '2026-12-31' },
          '2026-12-18',
          AGORA,
        ),
      );

    const pro = await pedir();
    if (!pro || 'error' in pro) throw new Error('relatório não saiu');
    expect(pro.report.expensesByStage?.map((l) => [l.name, l.totalCents, l.tenthsOfPercent])).toEqual([
      ['Fundação', 300, 750],
      ['Alvenaria', 0, 0],
      ['Sem etapa', 100, 250],
    ]);
    expect(pro.report.entries.map((l) => l.stage).sort()).toEqual(['Fundação', 'Sem etapa', '—']);

    mudarPlano(GRATIS);
    const gratis = await pedir();
    if (!gratis || 'error' in gratis) throw new Error('relatório não saiu');
    expect(gratis.report.expensesByStage).toBeNull();
    expect(gratis.report.entries.every((l) => l.stage === null)).toBe(true);
  });
});

describe('resumo das despesas na tela do relatório', () => {
  it('por categoria para todos; por etapa só no Pro', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    await d.forCompany(ctx, (r) =>
      postToActiveProject(r, despesa(obra.id, { stageId: alvenaria.id, amountCents: 300 }), AGORA),
    );
    const pedir = () =>
      d.forCompany(ctx, (r) =>
        expensesSummary(
          r,
          obra.id,
          { choice: 'datas', from: '2026-12-01', to: '2026-12-31' },
          '2026-12-18',
          AGORA,
        ),
      );
    const pro = await pedir();
    if (!pro || 'error' in pro) throw new Error('resumo não saiu');
    expect(pro).toMatchObject({ count: 1, totalCents: 300 });
    expect(pro.byCategory.find((l) => l.value === 'material')?.totalCents).toBe(300);
    expect(pro.byStage?.find((l) => l.stageId === alvenaria.id)?.totalCents).toBe(300);

    mudarPlano(GRATIS);
    const gratis = await pedir();
    if (!gratis || 'error' in gratis) throw new Error('resumo não saiu');
    expect(gratis.byCategory.find((l) => l.value === 'material')?.totalCents).toBe(300);
    expect(gratis.byStage).toBeNull();
  });

  it('obra que não existe e período impossível', async () => {
    const { d, ctx, obra } = await obraComEtapas();
    expect(
      await d.forCompany(ctx, (r) =>
        expensesSummary(r, randomUUID(), { choice: 'mes' }, '2026-12-18', AGORA),
      ),
    ).toBeUndefined();
    expect(
      await d.forCompany(ctx, (r) =>
        expensesSummary(
          r,
          obra.id,
          { choice: 'datas', from: '2026-12-10', to: '2026-12-01' },
          '2026-12-18',
          AGORA,
        ),
      ),
    ).toEqual({ error: 'datas-invertidas' });
  });
});
