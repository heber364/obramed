import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Assinatura, NovoLancamento, TotalPorEtapa } from '@/dominio/entidades';
import {
  despesasPorEtapa,
  escolhaDaEtapa,
  linhasPorEtapa,
  ordemDosTotaisPorEtapa,
} from '@/dominio/regras/despesa-por-etapa';
import { alterarLancamentoDeObraAtiva, lancarNaObraAtiva } from '@/dominio/regras/lancamentos';
import { relatorioDaObra, resumoDasDespesas } from '@/dominio/regras/relatorio';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

// Despesa ligada a uma etapa (issue 105): só no Pro, com a regra no servidor.

const AGORA = new Date();
const UM_MES = 30 * 24 * 60 * 60 * 1000;
const PRO: Assinatura = {
  plano: 'pro',
  situacao: 'ativa',
  testeAte: null,
  pagoAte: new Date(AGORA.getTime() + UM_MES),
};
const GRATIS: Assinatura = { plano: 'free', situacao: 'ativa', testeAte: null, pagoAte: null };

async function obraComEtapas(assinatura: Assinatura = PRO) {
  const d = criarDadosEmMemoria();
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: 'Pessoa de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  });
  const ctx = { empresaId, usuarioId };
  const obra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa Teste', inicio: '2026-12-01' }));
  const outraObra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Outra casa' }));
  const [fundacao, alvenaria] = (await d.naEmpresa(ctx, (r) =>
    r.etapas.salvarLista(obra.id, [
      { nome: 'Fundação', peso: 40 },
      { nome: 'Alvenaria', peso: 60 },
    ]),
  ))!;
  const [daOutraObra] = (await d.naEmpresa(ctx, (r) =>
    r.etapas.salvarLista(outraObra.id, [{ nome: 'Cobertura', peso: 100 }]),
  ))!;
  d.mudarAssinatura(empresaId, assinatura);
  const mudarPlano = (a: Assinatura) => d.mudarAssinatura(empresaId, a);
  return { d, ctx, obra, fundacao: fundacao!, alvenaria: alvenaria!, daOutraObra: daOutraObra!, mudarPlano };
}

const despesa = (obraId: string, extra: Partial<NovoLancamento> = {}): NovoLancamento => ({
  obraId,
  tipo: 'despesa',
  categoria: 'material',
  valorCentavos: 1_480_00,
  data: '2026-12-10',
  ...extra,
});

describe('lançar despesa com etapa', () => {
  it('no Pro, liga a despesa a uma etapa ativa da mesma obra, ou deixa sem etapa', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    const comEtapa = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA),
    );
    expect(comEtapa).toMatchObject({
      ok: true,
      lancamento: { etapaId: alvenaria.id, etapaNome: 'Alvenaria' },
    });
    const semEtapa = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: null }), AGORA),
    );
    expect(semEtapa).toMatchObject({ ok: true, lancamento: { etapaId: null } });
  });

  it('no Grátis, o servidor recusa a etapa mandada à mão, e lança sem etapa normalmente', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas(GRATIS);
    expect(
      await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA)),
    ).toEqual({ ok: false, motivo: 'etapa_so_no_pro' });
    expect(await d.naEmpresa(ctx, (r) => r.lancamentos.listar({ obraId: obra.id }))).toHaveLength(0);
    expect(await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id), AGORA))).toMatchObject({
      ok: true,
      lancamento: { etapaId: null },
    });
  });

  it('o Pro em teste também liga a etapa; o teste vencido não', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    mudarPlano({
      plano: 'pro',
      situacao: 'teste',
      testeAte: new Date(AGORA.getTime() + UM_MES),
      pagoAte: null,
    });
    expect(
      (
        await d.naEmpresa(ctx, (r) =>
          lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA),
        )
      ).ok,
    ).toBe(true);
    mudarPlano({
      plano: 'pro',
      situacao: 'teste',
      testeAte: new Date(AGORA.getTime() - 1000),
      pagoAte: null,
    });
    expect(
      await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA)),
    ).toEqual({ ok: false, motivo: 'etapa_so_no_pro' });
  });

  it('recusa receita com etapa, etapa de outra obra e etapa arquivada', async () => {
    const { d, ctx, obra, fundacao, alvenaria, daOutraObra } = await obraComEtapas();
    const recusas = [
      despesa(obra.id, { tipo: 'receita', categoria: 'parcela_caixa', etapaId: alvenaria.id }),
      despesa(obra.id, { etapaId: daOutraObra.id }),
      despesa(obra.id, { etapaId: randomUUID() }),
    ];
    for (const novo of recusas) {
      expect(await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, novo, AGORA))).toEqual({
        ok: false,
        motivo: 'etapa_invalida',
      });
    }
    // Etapa arquivada não aparece para despesa nova.
    await d.naEmpresa(ctx, (r) =>
      r.etapas.salvarLista(obra.id, [{ id: alvenaria.id, nome: 'Alvenaria', peso: 100 }]),
    );
    expect(
      await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id, { etapaId: fundacao.id }), AGORA)),
    ).toEqual({ ok: false, motivo: 'etapa_invalida' });
  });
});

describe('alterar a etapa da despesa', () => {
  it('no Pro, troca e tira a etapa; sem o campo, a etapa fica', async () => {
    const { d, ctx, obra, fundacao, alvenaria } = await obraComEtapas();
    const l = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: fundacao.id }), AGORA),
    );
    const id = l.ok ? l.lancamento.id : '';
    const alterar = (a: Parameters<typeof alterarLancamentoDeObraAtiva>[2]) =>
      d.naEmpresa(ctx, (r) => alterarLancamentoDeObraAtiva(r, id, a, AGORA));

    expect(await alterar({ valorCentavos: 500 })).toMatchObject({
      ok: true,
      lancamento: { etapaId: fundacao.id },
    });
    expect(await alterar({ etapaId: alvenaria.id })).toMatchObject({
      ok: true,
      lancamento: { etapaId: alvenaria.id },
    });
    expect(await alterar({ etapaId: null })).toMatchObject({ ok: true, lancamento: { etapaId: null } });
  });

  it('a etapa arquivada fica na despesa ao editar outro campo, mas não entra como etapa nova', async () => {
    const { d, ctx, obra, fundacao, alvenaria } = await obraComEtapas();
    const a = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: fundacao.id }), AGORA),
    );
    const b = await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id), AGORA));
    await d.naEmpresa(ctx, (r) =>
      r.etapas.salvarLista(obra.id, [{ id: alvenaria.id, nome: 'Alvenaria', peso: 100 }]),
    );
    const idA = a.ok ? a.lancamento.id : '';
    const idB = b.ok ? b.lancamento.id : '';

    // A tela manda a mesma etapa (arquivada) de volta: fica como está.
    expect(
      await d.naEmpresa(ctx, (r) =>
        alterarLancamentoDeObraAtiva(r, idA, { descricao: 'Concreto', etapaId: fundacao.id }, AGORA),
      ),
    ).toMatchObject({ ok: true, lancamento: { descricao: 'Concreto', etapaId: fundacao.id } });
    expect(
      await d.naEmpresa(ctx, (r) => alterarLancamentoDeObraAtiva(r, idB, { etapaId: fundacao.id }, AGORA)),
    ).toEqual({ ok: false, motivo: 'etapa_invalida' });
  });

  it('virar receita tira a etapa; receita com etapa é recusada', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    const l = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA),
    );
    const id = l.ok ? l.lancamento.id : '';
    expect(
      await d.naEmpresa(ctx, (r) =>
        alterarLancamentoDeObraAtiva(
          r,
          id,
          { tipo: 'receita', categoria: 'parcela_caixa', etapaId: alvenaria.id },
          AGORA,
        ),
      ),
    ).toEqual({ ok: false, motivo: 'etapa_invalida' });
    expect(
      await d.naEmpresa(ctx, (r) =>
        alterarLancamentoDeObraAtiva(r, id, { tipo: 'receita', categoria: 'parcela_caixa' }, AGORA),
      ),
    ).toMatchObject({ ok: true, lancamento: { tipo: 'receita', etapaId: null } });
  });

  it('lançamento que não existe ou de obra arquivada', async () => {
    const { d, ctx, obra } = await obraComEtapas();
    expect(
      await d.naEmpresa(ctx, (r) =>
        alterarLancamentoDeObraAtiva(r, randomUUID(), { valorCentavos: 1 }, AGORA),
      ),
    ).toEqual({ ok: false, motivo: 'sem_lancamento' });
    const l = await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id), AGORA));
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    expect(
      await d.naEmpresa(ctx, (r) =>
        alterarLancamentoDeObraAtiva(r, l.ok ? l.lancamento.id : '', { valorCentavos: 1 }, AGORA),
      ),
    ).toEqual({ ok: false, motivo: 'sem_lancamento' });
  });
});

describe('volta do Pro para o Grátis', () => {
  it('os vínculos ficam no banco, editar não apaga, e reassinar mostra tudo de novo', async () => {
    const { d, ctx, obra, fundacao, alvenaria, mudarPlano } = await obraComEtapas();
    const l = await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA),
    );
    const id = l.ok ? l.lancamento.id : '';
    const filtro = { obraId: obra.id, de: '2026-12-01', ate: '2026-12-31' };
    const totalDaAlvenaria = async () =>
      (await d.naEmpresa(ctx, (r) => despesasPorEtapa(r, filtro, AGORA)))?.find(
        (x) => x.etapaId === alvenaria.id,
      )?.totalCentavos;
    expect(await totalDaAlvenaria()).toBe(1_480_00);

    mudarPlano(GRATIS);
    // O vínculo continua gravado.
    expect((await d.naEmpresa(ctx, (r) => r.lancamentos.buscar(id)))?.etapaId).toBe(alvenaria.id);
    // Editar outro campo, com ou sem a etapa no formulário, mantém o vínculo.
    for (const alteracao of [{ descricao: 'Tijolos' }, { descricao: 'Tijolos', etapaId: alvenaria.id }]) {
      expect(
        await d.naEmpresa(ctx, (r) => alterarLancamentoDeObraAtiva(r, id, alteracao, AGORA)),
      ).toMatchObject({
        ok: true,
        lancamento: { etapaId: alvenaria.id },
      });
    }
    // Trocar ou tirar a etapa é do Pro.
    for (const etapaId of [fundacao.id, null]) {
      expect(await d.naEmpresa(ctx, (r) => alterarLancamentoDeObraAtiva(r, id, { etapaId }, AGORA))).toEqual({
        ok: false,
        motivo: 'etapa_so_no_pro',
      });
    }
    // O total por etapa não sai para o Grátis.
    expect(await d.naEmpresa(ctx, (r) => despesasPorEtapa(r, filtro, AGORA))).toBeNull();

    mudarPlano(PRO);
    expect(await totalDaAlvenaria()).toBe(1_480_00);
  });
});

describe('linhas do total por etapa', () => {
  const t = (parcial: Partial<TotalPorEtapa>): TotalPorEtapa => ({
    etapaId: null,
    nome: null,
    ordem: null,
    arquivada: false,
    quantidade: 1,
    totalCentavos: 0,
    ...parcial,
  });

  it('todas as ativas na ordem (com zero), arquivadas com gasto depois, "Sem etapa" no fim', () => {
    const totais = [
      t({ etapaId: 'b', nome: 'Alvenaria', ordem: 1, quantidade: 2, totalCentavos: 600 }),
      t({ etapaId: 'x', nome: 'Reboco', ordem: 3, arquivada: true, totalCentavos: 300 }),
      t({ totalCentavos: 100 }),
    ];
    const linhas = linhasPorEtapa(totais, [
      { id: 'a', nome: 'Fundação' },
      { id: 'b', nome: 'Alvenaria' },
    ]);
    expect(
      linhas.map((l) => [l.nome, l.arquivada, l.quantidade, l.totalCentavos, l.decimosDePercentual]),
    ).toEqual([
      ['Fundação', false, 0, 0, 0],
      ['Alvenaria', false, 2, 600, 600],
      ['Reboco', true, 1, 300, 300],
      ['Sem etapa', false, 1, 100, 100],
    ]);
    // Nenhum dinheiro some: a soma das linhas é o total.
    expect(linhas.reduce((s, l) => s + l.totalCentavos, 0)).toBe(1000);
  });

  it('sem despesa nenhuma, as ativas e "Sem etapa" aparecem com zero', () => {
    expect(linhasPorEtapa([], [{ id: 'a', nome: 'Fundação' }]).map((l) => [l.nome, l.totalCentavos])).toEqual(
      [
        ['Fundação', 0],
        ['Sem etapa', 0],
      ],
    );
  });

  it('a ordem dos totais do repositório', () => {
    const lista = [
      t({}),
      t({ etapaId: 'z', nome: 'Pintura', ordem: 0, arquivada: true }),
      t({ etapaId: 'b', nome: 'Alvenaria', ordem: 1 }),
      t({ etapaId: 'a', nome: 'Fundação', ordem: 0 }),
    ].sort(ordemDosTotaisPorEtapa);
    expect(lista.map((x) => x.etapaId)).toEqual(['a', 'b', 'z', null]);
  });
});

describe('campo Etapa do formulário', () => {
  it('no Pro, começa na etapa da última despesa; na primeira, em "Sem etapa"', async () => {
    const { d, ctx, obra, alvenaria } = await obraComEtapas();
    expect(await d.naEmpresa(ctx, (r) => escolhaDaEtapa(r, obra.id, AGORA))).toMatchObject({
      plano: 'pro',
      inicial: null,
    });
    await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA));
    const escolha = await d.naEmpresa(ctx, (r) => escolhaDaEtapa(r, obra.id, AGORA));
    expect(escolha.inicial).toBe(alvenaria.id);
    expect(escolha.etapas.map((e) => e.nome)).toEqual(['Fundação', 'Alvenaria']);
  });

  it('no Grátis, sempre "Sem etapa"', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id }), AGORA));
    mudarPlano(GRATIS);
    expect(await d.naEmpresa(ctx, (r) => escolhaDaEtapa(r, obra.id, AGORA))).toMatchObject({
      plano: 'free',
      inicial: null,
    });
  });
});

describe('relatório financeiro por etapa', () => {
  it('no Pro, traz o total por etapa e a coluna Etapa; no Grátis, nenhum dos dois', async () => {
    const { d, ctx, obra, fundacao, mudarPlano } = await obraComEtapas();
    await d.naEmpresa(ctx, async (r) => {
      await lancarNaObraAtiva(r, despesa(obra.id, { etapaId: fundacao.id, valorCentavos: 300 }), AGORA);
      await lancarNaObraAtiva(r, despesa(obra.id, { valorCentavos: 100 }), AGORA);
      await lancarNaObraAtiva(r, despesa(obra.id, { tipo: 'receita', categoria: 'parcela_caixa' }), AGORA);
    });
    const pedir = () =>
      d.naEmpresa(ctx, (r) =>
        relatorioDaObra(
          r,
          obra.id,
          { escolha: 'datas', de: '2026-12-01', ate: '2026-12-31' },
          '2026-12-18',
          AGORA,
        ),
      );

    const pro = await pedir();
    if (!pro || 'erro' in pro) throw new Error('relatório não saiu');
    expect(
      pro.relatorio.despesasPorEtapa?.map((l) => [l.nome, l.totalCentavos, l.decimosDePercentual]),
    ).toEqual([
      ['Fundação', 300, 750],
      ['Alvenaria', 0, 0],
      ['Sem etapa', 100, 250],
    ]);
    expect(pro.relatorio.lancamentos.map((l) => l.etapa).sort()).toEqual(['Fundação', 'Sem etapa', '—']);

    mudarPlano(GRATIS);
    const gratis = await pedir();
    if (!gratis || 'erro' in gratis) throw new Error('relatório não saiu');
    expect(gratis.relatorio.despesasPorEtapa).toBeNull();
    expect(gratis.relatorio.lancamentos.every((l) => l.etapa === null)).toBe(true);
  });
});

describe('resumo das despesas na tela do relatório', () => {
  it('por categoria para todos; por etapa só no Pro', async () => {
    const { d, ctx, obra, alvenaria, mudarPlano } = await obraComEtapas();
    await d.naEmpresa(ctx, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id, { etapaId: alvenaria.id, valorCentavos: 300 }), AGORA),
    );
    const pedir = () =>
      d.naEmpresa(ctx, (r) =>
        resumoDasDespesas(
          r,
          obra.id,
          { escolha: 'datas', de: '2026-12-01', ate: '2026-12-31' },
          '2026-12-18',
          AGORA,
        ),
      );
    const pro = await pedir();
    if (!pro || 'erro' in pro) throw new Error('resumo não saiu');
    expect(pro).toMatchObject({ quantidade: 1, totalCentavos: 300 });
    expect(pro.porCategoria.find((l) => l.valor === 'material')?.totalCentavos).toBe(300);
    expect(pro.porEtapa?.find((l) => l.etapaId === alvenaria.id)?.totalCentavos).toBe(300);

    mudarPlano(GRATIS);
    const gratis = await pedir();
    if (!gratis || 'erro' in gratis) throw new Error('resumo não saiu');
    expect(gratis.porCategoria.find((l) => l.valor === 'material')?.totalCentavos).toBe(300);
    expect(gratis.porEtapa).toBeNull();
  });

  it('obra que não existe e período impossível', async () => {
    const { d, ctx, obra } = await obraComEtapas();
    expect(
      await d.naEmpresa(ctx, (r) =>
        resumoDasDespesas(r, randomUUID(), { escolha: 'mes' }, '2026-12-18', AGORA),
      ),
    ).toBeUndefined();
    expect(
      await d.naEmpresa(ctx, (r) =>
        resumoDasDespesas(
          r,
          obra.id,
          { escolha: 'datas', de: '2026-12-10', ate: '2026-12-01' },
          '2026-12-18',
          AGORA,
        ),
      ),
    ).toEqual({ erro: 'datas-invertidas' });
  });
});
