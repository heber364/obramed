import { describe, expect, it } from 'vitest';
import type { Entry, TotalByCategory } from '@/domain/entities';
import { tenthsOfPercent, formatGeneratedAt, buildReport, resolvePeriod } from '@/domain/rules/report';

const HOJE = '2026-12-16';

function lancamento(parcial: Partial<Entry>): Entry {
  return {
    id: 'id-de-teste',
    companyId: 'empresa-de-teste',
    projectId: 'obra-de-teste',
    type: 'despesa',
    category: 'material',
    amountCents: 148000,
    date: '2026-12-10',
    description: null,
    stageId: null,
    stageName: null,
    createdBy: null,
    createdByName: null,
    createdAt: new Date('2026-12-10T12:00:00Z'),
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
    ...parcial,
  };
}

describe('período do relatório', () => {
  it('este mês e o mês anterior, com o nome do mês', () => {
    expect(resolvePeriod({ choice: 'mes' }, HOJE, { startDate: null })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      label: 'Dezembro 2026',
      fileSuffix: '2026-12',
    });
    expect(resolvePeriod({ choice: 'mes-anterior' }, HOJE, { startDate: null })).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
      label: 'Novembro 2026',
    });
  });

  it('o mês anterior a janeiro é dezembro do ano anterior', () => {
    expect(resolvePeriod({ choice: 'mes-anterior' }, '2027-01-05', { startDate: null })).toMatchObject({
      from: '2026-12-01',
      label: 'Dezembro 2026',
    });
  });

  it('desde o início usa a data de início da obra, ou pega tudo se ela não tiver', () => {
    expect(resolvePeriod({ choice: 'inicio' }, HOJE, { startDate: '2026-09-02' })).toEqual({
      from: '2026-09-02',
      to: HOJE,
      label: 'Desde 02/09/2026',
      fileSuffix: 'inicio',
    });
    const semInicio = resolvePeriod({ choice: 'inicio' }, HOJE, { startDate: null });
    expect(semInicio).toMatchObject({ to: HOJE, label: 'Desde o início da obra' });
    expect(semInicio).not.toHaveProperty('de', expect.anything());
  });

  it('datas escolhidas: válidas, inválidas e invertidas', () => {
    expect(
      resolvePeriod({ choice: 'datas', from: '2026-12-01', to: '2026-12-16' }, HOJE, { startDate: null }),
    ).toEqual({
      from: '2026-12-01',
      to: '2026-12-16',
      label: '01/12/2026 a 16/12/2026',
      fileSuffix: '2026-12-01-a-2026-12-16',
    });
    expect(
      resolvePeriod({ choice: 'datas', from: '2026-02-30', to: '2026-03-01' }, HOJE, { startDate: null }),
    ).toEqual({
      error: 'datas-invalidas',
    });
    expect(resolvePeriod({ choice: 'datas', from: '2026-12-01' }, HOJE, { startDate: null })).toEqual({
      error: 'datas-invalidas',
    });
    expect(
      resolvePeriod({ choice: 'datas', from: '2026-12-10', to: '2026-12-01' }, HOJE, { startDate: null }),
    ).toEqual({
      error: 'datas-invertidas',
    });
  });
});

describe('números do relatório', () => {
  it('percentual em décimos, arredondado, e zero quando não há total', () => {
    expect(tenthsOfPercent(972000, 2472000)).toBe(393);
    expect(tenthsOfPercent(1500000, 2472000)).toBe(607);
    expect(tenthsOfPercent(1, 3)).toBe(333);
    expect(tenthsOfPercent(0, 0)).toBe(0);
  });

  it('a hora de geração é a de São Paulo', () => {
    expect(formatGeneratedAt(new Date('2026-12-17T00:40:00Z'))).toBe('16/12/2026 às 21:40');
  });

  it('todas as categorias aparecem, com zero onde não houve lançamento', () => {
    const totais: TotalByCategory[] = [
      { type: 'despesa', category: 'material', count: 6, totalCents: 972000 },
      { type: 'despesa', category: 'mao_de_obra', count: 2, totalCents: 1500000 },
      { type: 'receita', category: 'parcela_caixa', count: 1, totalCents: 5000000 },
    ];
    const r = buildReport({
      project: { name: 'Casa Teste' },
      period: { label: 'Dezembro 2026' },
      totals: totais,
      entries: [],
      generatedAt: new Date('2026-12-16T15:00:00Z'),
    });
    expect(r.summary).toEqual({ incomeCents: 5000000, expenseCents: 2472000, balanceCents: 2528000 });
    expect(r.expenses.map((l) => [l.label, l.count, l.totalCents, l.tenthsOfPercent])).toEqual([
      ['Material', 6, 972000, 393],
      ['Mão de obra', 2, 1500000, 607],
      ['Projeto e taxas', 0, 0, 0],
      ['Equipamento', 0, 0, 0],
      ['Outros', 0, 0, 0],
    ]);
    expect(r.totalExpenses).toEqual({ count: 8, totalCents: 2472000 });
    expect(r.income.map((l) => l.label)).toEqual(['Parcela do financiamento', 'Recurso próprio', 'Outros']);
    expect(r.totalIncome).toEqual({ count: 1, totalCents: 5000000 });
  });

  it('a lista vai do mais antigo para o mais novo, com sinal e sem nulos', () => {
    const r = buildReport({
      project: { name: 'Casa Teste' },
      period: { label: 'Dezembro 2026' },
      totals: [],
      // listar() devolve do mais novo para o mais antigo.
      entries: [
        lancamento({
          type: 'receita',
          category: 'parcela_caixa',
          amountCents: 5000000,
          date: '2026-12-12',
        }),
        lancamento({ description: 'Cimento', createdByName: 'Pessoa de teste', date: '2026-12-10' }),
      ],
      generatedAt: new Date(),
    });
    expect(r.entries).toEqual([
      {
        date: '10/12/2026',
        type: 'Despesa',
        category: 'Material',
        description: 'Cimento',
        stage: null,
        postedBy: 'Pessoa de teste',
        signedAmountCents: -148000,
      },
      {
        date: '12/12/2026',
        type: 'Receita',
        category: 'Parcela do financiamento',
        description: '',
        stage: null,
        postedBy: '',
        signedAmountCents: 5000000,
      },
    ]);
  });
});
