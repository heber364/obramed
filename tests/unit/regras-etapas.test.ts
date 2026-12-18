import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  andarUmPasso,
  atualizarAndamentoDaEtapa,
  conferirListaDeEtapas,
  criarEtapasDoModelo,
  etapasProntas,
  lerPercentualDigitado,
  MAXIMO_DE_ETAPAS,
  MODELO_CASA_TERREA,
  PASSO_DO_ANDAMENTO,
  percentualDaObra,
  percentualDaObraCom,
  salvarEtapasDaObraAtiva,
  situacaoDaSoma,
  somaDosPesos,
  textoDasProntas,
} from '@/dominio/regras/etapas';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

// Listas próprias de etapas são do Pro (#75): estes testes ligam o Pro, a não
// ser quando pedem o Grátis.
async function empresaComObra(plano: 'free' | 'pro' = 'pro') {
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
  if (plano === 'pro')
    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'ativa',
      testeAte: null,
      pagoAte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
  const ctx = { empresaId, usuarioId };
  const obra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa Teste', inicio: '2026-12-01' }));
  return { d, ctx, obra };
}

const e = (peso: number, percentualConcluido: number) => ({ peso, percentualConcluido });

describe('percentual da obra', () => {
  it('obra sem etapas não foi medida: devolve null, não 0', () => {
    expect(percentualDaObra([])).toBeNull();
  });

  it('obra com etapas e nada feito está em 0%', () => {
    expect(percentualDaObra([e(60, 0), e(40, 0)])).toBe(0);
  });

  it('é a média ponderada pelos pesos que somam 100', () => {
    // 30×100 + 20×50 + 50×20 = 5000 → 50%
    expect(percentualDaObra([e(30, 100), e(20, 50), e(50, 20)])).toBe(50);
  });

  it('arredonda para baixo: 62,9 vira 62', () => {
    // 30×100 + 70×47 = 6290 → 62,9
    const etapas = [e(30, 100), e(70, 47)];
    expect(somaDosPesos(etapas)).toBe(100);
    expect(percentualDaObra(etapas)).toBe(62);
  });

  it('só mostra 100% com todas as etapas prontas, mesmo com etapa de peso 0 faltando', () => {
    expect(percentualDaObra([e(50, 100), e(50, 100)])).toBe(100);
    expect(percentualDaObra([e(50, 100), e(50, 100), e(0, 0)])).toBe(99);
    expect(percentualDaObra([e(1, 90), e(99, 100)])).toBe(99);
  });

  it('nunca passa de 100, mesmo com pesos errados', () => {
    expect(percentualDaObra([e(100, 100), e(100, 100)])).toBe(100);
  });

  it('calcula o efeito de mudar uma etapa antes de salvar', () => {
    const etapas = [
      { id: 'a', ...e(88, 60) },
      { id: 'b', ...e(12, 50) },
    ];
    // Antes: 88×60 + 12×50 = 5880 → 58. Depois, b em 60: 5280 + 720 = 6000 → 60.
    expect(percentualDaObra(etapas)).toBe(58);
    expect(percentualDaObraCom(etapas, 'b', 60)).toBe(60);
  });

  it('conta as etapas prontas', () => {
    const etapas = [e(50, 100), e(30, 100), e(20, 90)];
    expect(etapasProntas(etapas)).toBe(2);
    expect(textoDasProntas(etapas)).toBe('2 de 3 etapas prontas');
    expect(textoDasProntas([e(100, 100)])).toBe('1 de 1 etapa pronta');
  });
});

describe('soma dos pesos', () => {
  it('fecha em 100', () => {
    expect(situacaoDaSoma([{ peso: 60 }, { peso: 40 }])).toEqual({ soma: 100, ok: true, aviso: null });
  });

  it('diz quanto falta ou quanto passa', () => {
    expect(situacaoDaSoma([{ peso: 95 }]).aviso).toBe(
      'Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.',
    );
    expect(situacaoDaSoma([{ peso: 99 }]).aviso).toBe(
      'Soma 99%: falta 1%. Ajuste os pesos para fechar 100%.',
    );
    expect(situacaoDaSoma([{ peso: 60 }, { peso: 45 }]).aviso).toBe(
      'Soma 105%: passam 5%. Ajuste os pesos para fechar 100%.',
    );
    expect(situacaoDaSoma([{ peso: 101 }]).aviso).toBe(
      'Soma 101%: passa 1%. Ajuste os pesos para fechar 100%.',
    );
  });

  it('a lista precisa de pelo menos uma etapa e de no máximo o limite', () => {
    expect(conferirListaDeEtapas([])).toBe('Cadastre pelo menos uma etapa.');
    const muitas = Array.from({ length: MAXIMO_DE_ETAPAS + 1 }, (_, i) => ({ nome: `Etapa ${i}`, peso: 0 }));
    expect(conferirListaDeEtapas(muitas)).toBe(`Use até ${MAXIMO_DE_ETAPAS} etapas.`);
    expect(conferirListaDeEtapas([{ nome: 'Tudo', peso: 100 }])).toBeNull();
  });

  it('o modelo de casa térrea tem 12 etapas que somam 100', () => {
    expect(MODELO_CASA_TERREA).toHaveLength(12);
    expect(somaDosPesos(MODELO_CASA_TERREA)).toBe(100);
    expect(conferirListaDeEtapas(MODELO_CASA_TERREA)).toBeNull();
  });
});

describe('regras de etapas com os dados', () => {
  it('no Grátis, usa o modelo e atualiza o %, mas não grava lista própria', async () => {
    const { d, ctx, obra } = await empresaComObra('free');
    const propria = await d.naEmpresa(ctx, (repos) =>
      salvarEtapasDaObraAtiva(repos, obra.id, [{ nome: 'Tudo', peso: 100 }]),
    );
    expect(propria).toEqual({ ok: false, motivo: 'so_no_pro' });
    const modelo = await d.naEmpresa(ctx, (repos) => criarEtapasDoModelo(repos, obra.id));
    expect(modelo.ok).toBe(true);
    const [primeira] = modelo.ok ? modelo.etapas : [];
    const r = await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, primeira!.id, 50, 0));
    expect(r).toMatchObject({ situacao: 'salvo' });
  });

  it('cria as etapas do modelo com 0%, uma vez só', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const r = await d.naEmpresa(ctx, (repos) => criarEtapasDoModelo(repos, obra.id));
    expect(r.ok && r.etapas.map((x) => [x.nome, x.peso, x.percentualConcluido])).toEqual(
      MODELO_CASA_TERREA.map((x) => [x.nome, x.peso, 0]),
    );
    const deNovo = await d.naEmpresa(ctx, (repos) => criarEtapasDoModelo(repos, obra.id));
    expect(deNovo).toEqual({ ok: false, motivo: 'ja_tem_etapas' });
    expect(await d.naEmpresa(ctx, (repos) => repos.etapas.listar(obra.id))).toHaveLength(12);
  });

  it('recusa lista com soma diferente de 100 sem gravar nada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const r = await d.naEmpresa(ctx, (repos) =>
      salvarEtapasDaObraAtiva(repos, obra.id, [
        { nome: 'Fundação', peso: 40 },
        { nome: 'Alvenaria', peso: 55 },
      ]),
    );
    expect(r).toEqual({
      ok: false,
      motivo: 'lista',
      aviso: 'Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%.',
    });
    expect(await d.naEmpresa(ctx, (repos) => repos.etapas.listar(obra.id))).toEqual([]);
  });

  it('obra arquivada não recebe etapas nem atualização', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const criadas = await d.naEmpresa(ctx, (repos) => criarEtapasDoModelo(repos, obra.id));
    const primeira = criadas.ok ? criadas.etapas[0] : undefined;
    expect(primeira).toBeDefined();
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));

    expect(await d.naEmpresa(ctx, (repos) => criarEtapasDoModelo(repos, obra.id))).toEqual({
      ok: false,
      motivo: 'sem_obra',
    });
    expect(
      await d.naEmpresa(ctx, (repos) =>
        salvarEtapasDaObraAtiva(repos, obra.id, [{ nome: 'Tudo', peso: 100 }]),
      ),
    ).toEqual({ ok: false, motivo: 'sem_obra' });
    expect(
      await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, primeira?.id ?? '', 50, 0)),
    ).toBeUndefined();
  });

  it('atualiza o andamento e devolve o % da obra antes e depois', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const salvas = await d.naEmpresa(ctx, (repos) =>
      salvarEtapasDaObraAtiva(repos, obra.id, [
        { nome: 'Fundação', peso: 88 },
        { nome: 'Revestimentos', peso: 12 },
      ]),
    );
    if (!salvas.ok) throw new Error('lista recusada');
    const [fundacao, revestimentos] = salvas.etapas;
    if (!fundacao || !revestimentos) throw new Error('etapas faltando');

    await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, fundacao.id, 60, 0));
    const r = await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, revestimentos.id, 60, 0));
    expect(r).toMatchObject({ situacao: 'salvo', obraAntes: 52, obraDepois: 60 });
    expect(r?.etapa.percentualConcluido).toBe(60);
  });

  it('quando outra pessoa mudou antes, não grava e devolve o valor atual', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const salvas = await d.naEmpresa(ctx, (repos) =>
      salvarEtapasDaObraAtiva(repos, obra.id, [{ nome: 'Tudo', peso: 100 }]),
    );
    if (!salvas.ok) throw new Error('lista recusada');
    const etapa = salvas.etapas[0];
    if (!etapa) throw new Error('etapa faltando');

    await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, etapa.id, 60, 0));
    const r = await d.naEmpresa(ctx, (repos) => atualizarAndamentoDaEtapa(repos, etapa.id, 30, 0));
    expect(r).toMatchObject({ situacao: 'mudou_antes', obraAntes: 60, obraDepois: 60 });
    expect(r?.etapa.percentualConcluido).toBe(60);
    expect(await d.naEmpresa(ctx, (repos) => repos.etapas.historico(etapa.id))).toHaveLength(1);
  });

  it('etapa de outra empresa é igual a uma que não existe', async () => {
    const a = await empresaComObra();
    const salvas = await a.d.naEmpresa(a.ctx, (repos) => criarEtapasDoModelo(repos, a.obra.id));
    const etapa = salvas.ok ? salvas.etapas[0] : undefined;
    if (!etapa) throw new Error('etapa faltando');

    const outraEmpresa = randomUUID();
    const outroUsuario = randomUUID();
    await a.d.criarConta({
      usuarioId: outroUsuario,
      empresaId: outraEmpresa,
      email: `${outroUsuario}@teste.invalid`,
      nome: 'Outra pessoa',
      senhaHash: 'hash-de-teste',
      nomeEmpresa: 'Outra empresa',
    });
    const ctxB = { empresaId: outraEmpresa, usuarioId: outroUsuario };
    expect(
      await a.d.naEmpresa(ctxB, (repos) => atualizarAndamentoDaEtapa(repos, etapa.id, 100, 0)),
    ).toBeUndefined();
    expect(await a.d.naEmpresa(ctxB, (repos) => criarEtapasDoModelo(repos, a.obra.id))).toEqual({
      ok: false,
      motivo: 'sem_obra',
    });
  });
});

describe('andamento de 5 em 5 ou digitado (issue #71)', () => {
  it('o passo é 5', () => {
    expect(PASSO_DO_ANDAMENTO).toBe(5);
  });

  it('na grade, anda 5 inteiros para cada lado', () => {
    expect(andarUmPasso(35, 1)).toBe(40);
    expect(andarUmPasso(35, -1)).toBe(30);
  });

  it('fora da grade, vai ao múltiplo de 5 mais perto naquela direção', () => {
    expect(andarUmPasso(37, 1)).toBe(40);
    expect(andarUmPasso(37, -1)).toBe(35);
    expect(andarUmPasso(1, -1)).toBe(0);
    expect(andarUmPasso(99, 1)).toBe(100);
  });

  it('não passa de 0 nem de 100', () => {
    expect(andarUmPasso(0, -1)).toBe(0);
    expect(andarUmPasso(100, 1)).toBe(100);
    expect(andarUmPasso(95, 1)).toBe(100);
    expect(andarUmPasso(5, -1)).toBe(0);
  });

  it('aceita qualquer inteiro digitado de 0 a 100', () => {
    expect(lerPercentualDigitado('0')).toBe(0);
    expect(lerPercentualDigitado('37')).toBe(37);
    expect(lerPercentualDigitado(' 100 ')).toBe(100);
    expect(lerPercentualDigitado('007')).toBe(7);
  });

  it('recusa o que não é inteiro de 0 a 100', () => {
    for (const texto of ['', '101', '120', '-5', '37,5', '3.5', 'abc', '1000']) {
      expect(lerPercentualDigitado(texto)).toBeNull();
    }
  });
});
