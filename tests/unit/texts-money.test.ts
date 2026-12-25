import { describe, expect, it } from 'vitest';
import {
  nomeDoTipo,
  quemEQuando,
  resumoDoLancamento,
  valorComSinal,
} from '@/app/(app)/obras/[id]/financeiro/entry-format';

describe('textos das telas de dinheiro', () => {
  it('despesa leva "−" e receita leva "+"', () => {
    expect(valorComSinal({ type: 'despesa', amountCents: 148000 })).toBe('−R$ 1.480,00');
    expect(valorComSinal({ type: 'receita', amountCents: 5000000 })).toBe('+R$ 50.000,00');
    expect(nomeDoTipo({ type: 'despesa' })).toBe('Despesa');
    expect(nomeDoTipo({ type: 'receita' })).toBe('Receita');
  });

  it('resumo do lançamento, com e sem descrição', () => {
    const base = {
      type: 'despesa',
      category: 'material',
      amountCents: 148000,
      date: '2026-12-10',
    } as const;
    expect(resumoDoLancamento({ ...base, description: 'Cimento' })).toBe(
      'R$ 1.480,00 · Material · 10/12/2026 · Cimento',
    );
    expect(resumoDoLancamento({ ...base, description: null })).toBe('R$ 1.480,00 · Material · 10/12/2026');
  });

  it('quem e quando usa a data de São Paulo', () => {
    // 01:30 em UTC do dia 17 ainda é dia 16 em São Paulo.
    const instante = new Date('2026-12-17T01:30:00Z');
    expect(quemEQuando('Ana Teste', instante)).toBe('Ana Teste, em 16/12/2026');
    expect(quemEQuando(null, instante)).toBe('Em 16/12/2026');
  });
});
