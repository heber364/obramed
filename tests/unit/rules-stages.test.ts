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
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

// Listas próprias de etapas são do Pro (#75): estes testes ligam o Pro, a não
// ser quando pedem o Grátis.
async function empresaComObra(plano: 'free' | 'pro' = 'pro') {
  const d = criarDadosEmMemoria();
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
  if (plano === 'pro')
    d.mudarAssinatura(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
  const ctx = { companyId, userId };
  const obra = await d.forCompany(ctx, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-12-01' }),
  );
  return { d, ctx, obra };
}

const e = (weight: number, percentComplete: number) => ({ weight, percentComplete });

describe('percentual da obra', () => {
  it('obra sem etapas não foi medida: devolve null, não 0', () => {
    expect(projectPercent([])).toBeNull();
  });

  it('obra com etapas e nada feito está em 0%', () => {
    expect(projectPercent([e(60, 0), e(40, 0)])).toBe(0);
  });

  it('é a média ponderada pelos pesos que somam 100', () => {
    // 30×100 + 20×50 + 50×20 = 5000 → 50%
    expect(projectPercent([e(30, 100), e(20, 50), e(50, 20)])).toBe(50);
  });

  it('arredonda para baixo: 62,9 vira 62', () => {
    // 30×100 + 70×47 = 6290 → 62,9
    const etapas = [e(30, 100), e(70, 47)];
    expect(weightSum(etapas)).toBe(100);
    expect(projectPercent(etapas)).toBe(62);
  });

  it('só mostra 100% com todas as etapas prontas, mesmo com etapa de peso 0 faltando', () => {
    expect(projectPercent([e(50, 100), e(50, 100)])).toBe(100);
    expect(projectPercent([e(50, 100), e(50, 100), e(0, 0)])).toBe(99);
    expect(projectPercent([e(1, 90), e(99, 100)])).toBe(99);
  });

  it('nunca passa de 100, mesmo com pesos errados', () => {
    expect(projectPercent([e(100, 100), e(100, 100)])).toBe(100);
  });

  it('calcula o efeito de mudar uma etapa antes de salvar', () => {
    const etapas = [
      { id: 'a', ...e(88, 60) },
      { id: 'b', ...e(12, 50) },
    ];
    // Antes: 88×60 + 12×50 = 5880 → 58. Depois, b em 60: 5280 + 720 = 6000 → 60.
    expect(projectPercent(etapas)).toBe(58);
    expect(projectPercentWith(etapas, 'b', 60)).toBe(60);
  });

  it('conta as etapas prontas', () => {
    const etapas = [e(50, 100), e(30, 100), e(20, 90)];
    expect(readyStages(etapas)).toBe(2);
    expect(readyStagesText(etapas)).toBe('2 de 3 etapas prontas');
    expect(readyStagesText([e(100, 100)])).toBe('1 de 1 etapa pronta');
  });
});

describe('soma dos pesos', () => {
  it('fecha em 100', () => {
    expect(sumStatus([{ weight: 60 }, { weight: 40 }])).toEqual({ sum: 100, ok: true, notice: null });
  });

  it('diz quanto falta ou quanto passa', () => {
    expect(sumStatus([{ weight: 95 }]).notice).toBe('Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.');
    expect(sumStatus([{ weight: 99 }]).notice).toBe('Soma 99%: falta 1%. Ajuste os pesos para fechar 100%.');
    expect(sumStatus([{ weight: 60 }, { weight: 45 }]).notice).toBe(
      'Soma 105%: passam 5%. Ajuste os pesos para fechar 100%.',
    );
    expect(sumStatus([{ weight: 101 }]).notice).toBe(
      'Soma 101%: passa 1%. Ajuste os pesos para fechar 100%.',
    );
  });

  it('a lista precisa de pelo menos uma etapa e de no máximo o limite', () => {
    expect(checkStageList([])).toBe('Cadastre pelo menos uma etapa.');
    const muitas = Array.from({ length: MAX_STAGES + 1 }, (_, i) => ({ name: `Etapa ${i}`, weight: 0 }));
    expect(checkStageList(muitas)).toBe(`Use até ${MAX_STAGES} etapas.`);
    expect(checkStageList([{ name: 'Tudo', weight: 100 }])).toBeNull();
  });

  it('o modelo de casa térrea tem 12 etapas que somam 100', () => {
    expect(SINGLE_STOREY_HOUSE_TEMPLATE).toHaveLength(12);
    expect(weightSum(SINGLE_STOREY_HOUSE_TEMPLATE)).toBe(100);
    expect(checkStageList(SINGLE_STOREY_HOUSE_TEMPLATE)).toBeNull();
  });
});

describe('regras de etapas com os dados', () => {
  it('no Grátis, usa o modelo e atualiza o %, mas não grava lista própria', async () => {
    const { d, ctx, obra } = await empresaComObra('free');
    const propria = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, obra.id, [{ name: 'Tudo', weight: 100 }]),
    );
    expect(propria).toEqual({ ok: false, reason: 'so_no_pro' });
    const modelo = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, obra.id));
    expect(modelo.ok).toBe(true);
    const [primeira] = modelo.ok ? modelo.stages : [];
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, primeira!.id, 50, 0));
    expect(r).toMatchObject({ status: 'salvo' });
  });

  it('cria as etapas do modelo com 0%, uma vez só', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const r = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, obra.id));
    expect(r.ok && r.stages.map((x) => [x.name, x.weight, x.percentComplete])).toEqual(
      SINGLE_STOREY_HOUSE_TEMPLATE.map((x) => [x.name, x.weight, 0]),
    );
    const deNovo = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, obra.id));
    expect(deNovo).toEqual({ ok: false, reason: 'ja_tem_etapas' });
    expect(await d.forCompany(ctx, (repos) => repos.stages.list(obra.id))).toHaveLength(12);
  });

  it('recusa lista com soma diferente de 100 sem gravar nada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const r = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, obra.id, [
        { name: 'Fundação', weight: 40 },
        { name: 'Alvenaria', weight: 55 },
      ]),
    );
    expect(r).toEqual({
      ok: false,
      reason: 'lista',
      notice: 'Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.',
    });
    expect(await d.forCompany(ctx, (repos) => repos.stages.list(obra.id))).toEqual([]);
  });

  it('obra arquivada não recebe etapas nem atualização', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const criadas = await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, obra.id));
    const primeira = criadas.ok ? criadas.stages[0] : undefined;
    expect(primeira).toBeDefined();
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));

    expect(await d.forCompany(ctx, (repos) => createStagesFromTemplate(repos, obra.id))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
    expect(
      await d.forCompany(ctx, (repos) =>
        saveStagesOfActiveProject(repos, obra.id, [{ name: 'Tudo', weight: 100 }]),
      ),
    ).toEqual({ ok: false, reason: 'sem_obra' });
    expect(
      await d.forCompany(ctx, (repos) => updateStageProgress(repos, primeira?.id ?? '', 50, 0)),
    ).toBeUndefined();
  });

  it('atualiza o andamento e devolve o % da obra antes e depois', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const salvas = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, obra.id, [
        { name: 'Fundação', weight: 88 },
        { name: 'Revestimentos', weight: 12 },
      ]),
    );
    if (!salvas.ok) throw new Error('lista recusada');
    const [fundacao, revestimentos] = salvas.stages;
    if (!fundacao || !revestimentos) throw new Error('etapas faltando');

    await d.forCompany(ctx, (repos) => updateStageProgress(repos, fundacao.id, 60, 0));
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, revestimentos.id, 60, 0));
    expect(r).toMatchObject({ status: 'salvo', projectBefore: 52, projectAfter: 60 });
    expect(r?.stage.percentComplete).toBe(60);
  });

  it('quando outra pessoa mudou antes, não grava e devolve o valor atual', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const salvas = await d.forCompany(ctx, (repos) =>
      saveStagesOfActiveProject(repos, obra.id, [{ name: 'Tudo', weight: 100 }]),
    );
    if (!salvas.ok) throw new Error('lista recusada');
    const etapa = salvas.stages[0];
    if (!etapa) throw new Error('etapa faltando');

    await d.forCompany(ctx, (repos) => updateStageProgress(repos, etapa.id, 60, 0));
    const r = await d.forCompany(ctx, (repos) => updateStageProgress(repos, etapa.id, 30, 0));
    expect(r).toMatchObject({ status: 'mudou_antes', projectBefore: 60, projectAfter: 60 });
    expect(r?.stage.percentComplete).toBe(60);
    expect(await d.forCompany(ctx, (repos) => repos.stages.history(etapa.id))).toHaveLength(1);
  });

  it('etapa de outra empresa é igual a uma que não existe', async () => {
    const a = await empresaComObra();
    const salvas = await a.d.forCompany(a.ctx, (repos) => createStagesFromTemplate(repos, a.obra.id));
    const etapa = salvas.ok ? salvas.stages[0] : undefined;
    if (!etapa) throw new Error('etapa faltando');

    const outraEmpresa = randomUUID();
    const outroUsuario = randomUUID();
    await a.d.createAccount({
      userId: outroUsuario,
      companyId: outraEmpresa,
      email: `${outroUsuario}@teste.invalid`,
      name: 'Outra pessoa',
      passwordHash: 'hash-de-teste',
      companyName: 'Outra empresa',
    });
    const ctxB = { companyId: outraEmpresa, userId: outroUsuario };
    expect(
      await a.d.forCompany(ctxB, (repos) => updateStageProgress(repos, etapa.id, 100, 0)),
    ).toBeUndefined();
    expect(await a.d.forCompany(ctxB, (repos) => createStagesFromTemplate(repos, a.obra.id))).toEqual({
      ok: false,
      reason: 'sem_obra',
    });
  });
});

describe('andamento de 5 em 5 ou digitado (issue #71)', () => {
  it('o passo é 5', () => {
    expect(PROGRESS_STEP).toBe(5);
  });

  it('na grade, anda 5 inteiros para cada lado', () => {
    expect(stepProgress(35, 1)).toBe(40);
    expect(stepProgress(35, -1)).toBe(30);
  });

  it('fora da grade, vai ao múltiplo de 5 mais perto naquela direção', () => {
    expect(stepProgress(37, 1)).toBe(40);
    expect(stepProgress(37, -1)).toBe(35);
    expect(stepProgress(1, -1)).toBe(0);
    expect(stepProgress(99, 1)).toBe(100);
  });

  it('não passa de 0 nem de 100', () => {
    expect(stepProgress(0, -1)).toBe(0);
    expect(stepProgress(100, 1)).toBe(100);
    expect(stepProgress(95, 1)).toBe(100);
    expect(stepProgress(5, -1)).toBe(0);
  });

  it('aceita qualquer inteiro digitado de 0 a 100', () => {
    expect(readTypedPercent('0')).toBe(0);
    expect(readTypedPercent('37')).toBe(37);
    expect(readTypedPercent(' 100 ')).toBe(100);
    expect(readTypedPercent('007')).toBe(7);
  });

  it('recusa o que não é inteiro de 0 a 100', () => {
    for (const texto of ['', '101', '120', '-5', '37,5', '3.5', 'abc', '1000']) {
      expect(readTypedPercent(texto)).toBeNull();
    }
  });
});
