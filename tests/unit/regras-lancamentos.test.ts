import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NovoLancamento } from '@/dominio/entidades';
import {
  CATEGORIAS,
  ehCategoriaDoTipo,
  lancamentoDeObraAtiva,
  lancarNaObraAtiva,
  resumirTotais,
  rotuloDaCategoria,
  totaisDoTipo,
} from '@/dominio/regras/lancamentos';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

async function empresaComObra() {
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
  return { d, ctx, obra };
}

const despesa = (obraId: string): NovoLancamento => ({
  obraId,
  tipo: 'despesa',
  categoria: 'material',
  valorCentavos: 1_480_00,
  data: '2026-12-10',
});

describe('regras de lançamentos', () => {
  it('categorias são as da issue #12, na ordem da tela', () => {
    expect(CATEGORIAS.despesa.map((c) => c.rotulo)).toEqual([
      'Material',
      'Mão de obra',
      'Projeto e taxas',
      'Equipamento',
      'Outros',
    ]);
    expect(CATEGORIAS.receita.map((c) => c.rotulo)).toEqual([
      'Parcela do financiamento',
      'Recurso próprio',
      'Outros',
    ]);
    expect(ehCategoriaDoTipo('despesa', 'material')).toBe(true);
    expect(ehCategoriaDoTipo('despesa', 'parcela_caixa')).toBe(false);
    expect(ehCategoriaDoTipo('receita', 'outros')).toBe(true);
    expect(rotuloDaCategoria('despesa', 'mao_de_obra')).toBe('Mão de obra');
  });

  it('lançamento antigo com parcela_caixa aparece com o nome novo (issue 119)', () => {
    // Só o rótulo mudou: o código parcela_caixa continua no banco, sem migração.
    expect(rotuloDaCategoria('receita', 'parcela_caixa')).toBe('Parcela do financiamento');
    expect(CATEGORIAS.receita.map((c) => c.valor)).toContain('parcela_caixa');
  });

  it('resume entrou, saiu e saldo, que pode ficar negativo', () => {
    expect(
      resumirTotais([
        { tipo: 'despesa', categoria: 'material', quantidade: 2, totalCentavos: 900_00 },
        { tipo: 'despesa', categoria: 'outros', quantidade: 1, totalCentavos: 100_00 },
        { tipo: 'receita', categoria: 'parcela_caixa', quantidade: 1, totalCentavos: 500_00 },
      ]),
    ).toEqual({ entrouCentavos: 500_00, saiuCentavos: 1_000_00, saldoCentavos: -500_00 });
    expect(resumirTotais([])).toEqual({ entrouCentavos: 0, saiuCentavos: 0, saldoCentavos: 0 });
  });

  it('lista todas as categorias do tipo, com zero onde não houve lançamento', () => {
    const linhas = totaisDoTipo(
      [
        { tipo: 'receita', categoria: 'outros', quantidade: 1, totalCentavos: 1 },
        { tipo: 'despesa', categoria: 'outros', quantidade: 3, totalCentavos: 300 },
      ],
      'despesa',
    );
    expect(linhas.map((l) => [l.valor, l.quantidade, l.totalCentavos])).toEqual([
      ['material', 0, 0],
      ['mao_de_obra', 0, 0],
      ['projeto_e_taxas', 0, 0],
      ['equipamento', 0, 0],
      ['outros', 3, 300],
    ]);
  });

  it('lança só em obra ativa', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const lancado = await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id)));
    expect(lancado).toMatchObject({ ok: true, lancamento: { obraId: obra.id, valorCentavos: 1_480_00 } });
    const id = lancado.ok ? lancado.lancamento.id : '';

    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    expect(await d.naEmpresa(ctx, (r) => lancarNaObraAtiva(r, despesa(obra.id)))).toEqual({
      ok: false,
      motivo: 'sem_obra',
    });
    // E o lançamento antigo deixa de ser alterável pela tela.
    expect(await d.naEmpresa(ctx, (r) => lancamentoDeObraAtiva(r, id))).toBeUndefined();
  });

  it('não lança em obra de outra empresa', async () => {
    const { d, obra } = await empresaComObra();
    const usuarioId = randomUUID();
    const empresaId = randomUUID();
    await d.criarConta({
      usuarioId,
      empresaId,
      email: `${usuarioId}@teste.invalid`,
      nome: 'Outra pessoa',
      senhaHash: 'hash-de-teste',
      nomeEmpresa: 'Outra empresa',
    });
    const tentativa = await d.naEmpresa({ empresaId, usuarioId }, (r) =>
      lancarNaObraAtiva(r, despesa(obra.id)),
    );
    expect(tentativa).toEqual({ ok: false, motivo: 'sem_obra' });
  });
});
