import { describe, expect, it } from 'vitest';
import { lerFormularioDeLancamento } from '@/app/(app)/obras/[id]/lancar/validacao';
import { hojeEmSaoPaulo } from '@/lib/datas';

function formulario(campos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}

const despesa = { tipo: 'despesa', categoria: 'material', valorCentavos: '148000' };

describe('formulário de lançamento', () => {
  it('aceita tipo, categoria e valor; data vira hoje e descrição fica vazia', () => {
    expect(lerFormularioDeLancamento(formulario(despesa))).toEqual({
      ok: true,
      lancamento: {
        tipo: 'despesa',
        categoria: 'material',
        valorCentavos: 148_000,
        data: hojeEmSaoPaulo(),
        descricao: null,
      },
    });
  });

  it('guarda data e descrição quando vêm preenchidas', () => {
    const r = lerFormularioDeLancamento(
      formulario({ ...despesa, data: '2026-12-10', descricao: '  Cimento e areia  ' }),
    );
    expect(r).toMatchObject({ ok: true, lancamento: { data: '2026-12-10', descricao: 'Cimento e areia' } });
  });

  it('recusa categoria que não é do tipo', () => {
    const r = lerFormularioDeLancamento(formulario({ ...despesa, categoria: 'parcela_caixa' }));
    expect(r).toEqual({ ok: false, erros: { categoria: 'Escolha uma categoria.' } });
    const receita = lerFormularioDeLancamento(
      formulario({ tipo: 'receita', categoria: 'parcela_caixa', valorCentavos: '100' }),
    );
    expect(receita.ok).toBe(true);
  });

  it('recusa tipo que não existe', () => {
    const r = lerFormularioDeLancamento(formulario({ ...despesa, tipo: 'transferencia' }));
    expect(r).toMatchObject({ ok: false, erros: { tipo: 'Escolha despesa ou receita.' } });
  });

  it('recusa valor zero, vazio, com vírgula, negativo ou acima do teto', () => {
    for (const valorCentavos of ['0', '', '14,80', '-100', '1e5']) {
      const r = lerFormularioDeLancamento(formulario({ ...despesa, valorCentavos }));
      expect(r).toEqual({ ok: false, erros: { valorCentavos: 'Digite o valor.' } });
    }
    const acima = lerFormularioDeLancamento(formulario({ ...despesa, valorCentavos: '1000000000' }));
    expect(acima).toEqual({ ok: false, erros: { valorCentavos: 'O valor vai até R$ 9.999.999,99.' } });
    const noTeto = lerFormularioDeLancamento(formulario({ ...despesa, valorCentavos: '999999999' }));
    expect(noTeto.ok).toBe(true);
  });

  it('recusa data que não existe e descrição longa', () => {
    const r = lerFormularioDeLancamento(
      formulario({ ...despesa, data: '2026-02-30', descricao: 'x'.repeat(121) }),
    );
    expect(r).toEqual({
      ok: false,
      erros: { data: 'Escolha uma data válida.', descricao: 'Use até 120 letras na descrição.' },
    });
  });
});
