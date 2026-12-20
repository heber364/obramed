import { describe, expect, it } from 'vitest';
import type { Lancamento, TotalPorCategoria } from '@/dominio/entidades';
import {
  decimosDePercentual,
  formatarGeradoEm,
  montarRelatorio,
  resolverPeriodo,
} from '@/dominio/regras/relatorio';

const HOJE = '2026-12-16';

function lancamento(parcial: Partial<Lancamento>): Lancamento {
  return {
    id: 'id-de-teste',
    empresaId: 'empresa-de-teste',
    obraId: 'obra-de-teste',
    tipo: 'despesa',
    categoria: 'material',
    valorCentavos: 148000,
    data: '2026-12-10',
    descricao: null,
    etapaId: null,
    etapaNome: null,
    criadoPor: null,
    criadoPorNome: null,
    criadoEm: new Date('2026-12-10T12:00:00Z'),
    alteradoPor: null,
    alteradoPorNome: null,
    alteradoEm: null,
    ...parcial,
  };
}

describe('período do relatório', () => {
  it('este mês e o mês anterior, com o nome do mês', () => {
    expect(resolverPeriodo({ escolha: 'mes' }, HOJE, { inicio: null })).toEqual({
      de: '2026-12-01',
      ate: '2026-12-31',
      rotulo: 'Dezembro 2026',
      sufixoDoArquivo: '2026-12',
    });
    expect(resolverPeriodo({ escolha: 'mes-anterior' }, HOJE, { inicio: null })).toMatchObject({
      de: '2026-11-01',
      ate: '2026-11-30',
      rotulo: 'Novembro 2026',
    });
  });

  it('o mês anterior a janeiro é dezembro do ano anterior', () => {
    expect(resolverPeriodo({ escolha: 'mes-anterior' }, '2027-01-05', { inicio: null })).toMatchObject({
      de: '2026-12-01',
      rotulo: 'Dezembro 2026',
    });
  });

  it('desde o início usa a data de início da obra, ou pega tudo se ela não tiver', () => {
    expect(resolverPeriodo({ escolha: 'inicio' }, HOJE, { inicio: '2026-09-02' })).toEqual({
      de: '2026-09-02',
      ate: HOJE,
      rotulo: 'Desde 02/09/2026',
      sufixoDoArquivo: 'inicio',
    });
    const semInicio = resolverPeriodo({ escolha: 'inicio' }, HOJE, { inicio: null });
    expect(semInicio).toMatchObject({ ate: HOJE, rotulo: 'Desde o início da obra' });
    expect(semInicio).not.toHaveProperty('de', expect.anything());
  });

  it('datas escolhidas: válidas, inválidas e invertidas', () => {
    expect(
      resolverPeriodo({ escolha: 'datas', de: '2026-12-01', ate: '2026-12-16' }, HOJE, { inicio: null }),
    ).toEqual({
      de: '2026-12-01',
      ate: '2026-12-16',
      rotulo: '01/12/2026 a 16/12/2026',
      sufixoDoArquivo: '2026-12-01-a-2026-12-16',
    });
    expect(
      resolverPeriodo({ escolha: 'datas', de: '2026-02-30', ate: '2026-03-01' }, HOJE, { inicio: null }),
    ).toEqual({
      erro: 'datas-invalidas',
    });
    expect(resolverPeriodo({ escolha: 'datas', de: '2026-12-01' }, HOJE, { inicio: null })).toEqual({
      erro: 'datas-invalidas',
    });
    expect(
      resolverPeriodo({ escolha: 'datas', de: '2026-12-10', ate: '2026-12-01' }, HOJE, { inicio: null }),
    ).toEqual({
      erro: 'datas-invertidas',
    });
  });
});

describe('números do relatório', () => {
  it('percentual em décimos, arredondado, e zero quando não há total', () => {
    expect(decimosDePercentual(972000, 2472000)).toBe(393);
    expect(decimosDePercentual(1500000, 2472000)).toBe(607);
    expect(decimosDePercentual(1, 3)).toBe(333);
    expect(decimosDePercentual(0, 0)).toBe(0);
  });

  it('a hora de geração é a de São Paulo', () => {
    expect(formatarGeradoEm(new Date('2026-12-17T00:40:00Z'))).toBe('16/12/2026 às 21:40');
  });

  it('todas as categorias aparecem, com zero onde não houve lançamento', () => {
    const totais: TotalPorCategoria[] = [
      { tipo: 'despesa', categoria: 'material', quantidade: 6, totalCentavos: 972000 },
      { tipo: 'despesa', categoria: 'mao_de_obra', quantidade: 2, totalCentavos: 1500000 },
      { tipo: 'receita', categoria: 'parcela_caixa', quantidade: 1, totalCentavos: 5000000 },
    ];
    const r = montarRelatorio({
      obra: { nome: 'Casa Teste' },
      periodo: { rotulo: 'Dezembro 2026' },
      totais,
      lancamentos: [],
      geradoEm: new Date('2026-12-16T15:00:00Z'),
    });
    expect(r.resumo).toEqual({ entrouCentavos: 5000000, saiuCentavos: 2472000, saldoCentavos: 2528000 });
    expect(r.despesas.map((l) => [l.rotulo, l.quantidade, l.totalCentavos, l.decimosDePercentual])).toEqual([
      ['Material', 6, 972000, 393],
      ['Mão de obra', 2, 1500000, 607],
      ['Projeto e taxas', 0, 0, 0],
      ['Equipamento', 0, 0, 0],
      ['Outros', 0, 0, 0],
    ]);
    expect(r.totalDespesas).toEqual({ quantidade: 8, totalCentavos: 2472000 });
    expect(r.receitas.map((l) => l.rotulo)).toEqual([
      'Parcela do financiamento',
      'Recurso próprio',
      'Outros',
    ]);
    expect(r.totalReceitas).toEqual({ quantidade: 1, totalCentavos: 5000000 });
  });

  it('a lista vai do mais antigo para o mais novo, com sinal e sem nulos', () => {
    const r = montarRelatorio({
      obra: { nome: 'Casa Teste' },
      periodo: { rotulo: 'Dezembro 2026' },
      totais: [],
      // listar() devolve do mais novo para o mais antigo.
      lancamentos: [
        lancamento({
          tipo: 'receita',
          categoria: 'parcela_caixa',
          valorCentavos: 5000000,
          data: '2026-12-12',
        }),
        lancamento({ descricao: 'Cimento', criadoPorNome: 'Pessoa de teste', data: '2026-12-10' }),
      ],
      geradoEm: new Date(),
    });
    expect(r.lancamentos).toEqual([
      {
        data: '10/12/2026',
        tipo: 'Despesa',
        categoria: 'Material',
        descricao: 'Cimento',
        etapa: null,
        lancadoPor: 'Pessoa de teste',
        valorComSinalCentavos: -148000,
      },
      {
        data: '12/12/2026',
        tipo: 'Receita',
        categoria: 'Parcela do financiamento',
        descricao: '',
        etapa: null,
        lancadoPor: '',
        valorComSinalCentavos: 5000000,
      },
    ]);
  });
});
